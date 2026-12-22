import getTranscribeJournalPrompt from './prompts/transcribe-journal.js';
import getCleanupJournalTranscriptPrompt from './prompts/cleanup-journal-transcript.js';
import getSuggestBatchLocationsPrompt from './prompts/suggest-batch-locations.js';
import getChatRefinePrompt from './prompts/chat-refine.js';
import generateCurriculumPrompt from './prompts/generate-curriculum.js';
import upgradeCurriculumPrompt from './prompts/upgrade-curriculum.js';
import getChatLearnPrompt from './prompts/chat-learn.js';
import getGenerateQuizPrompt from './prompts/generate-quiz.js';
import getGradeQuizPrompt from './prompts/grade-quiz.js';
import getClassifyItemPrompt from './prompts/classify-item.js';
import getTranscribeTodoPrompt from './prompts/transcribe-todo.js';
import getMediaGenerateAspectsPrompt from './prompts/media-generate-aspects.js';
import getMediaRecommendPrompt from './prompts/media-recommend.js';
import getMediaTasteProfilePrompt from './prompts/media-taste-profile.js';


/**
 * Validates that GEMINI_API_KEY is present in the environment.
 * If not present, throws an Error. Otherwise, returns the key.
 * 
 * @param {object} env - The environment configuration object containing GEMINI_API_KEY.
 * @returns {string} The Gemini API Key.
 */
export function getGeminiApiKey(env) {
  const apiKey = env?.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('Missing GEMINI_API_KEY environment variable on server');
  }
  return apiKey;
}

const RETRYABLE_STATUS_CODES = new Set([429, 500, 502, 503, 504]);
const TRANSCRIPTION_MODELS = ['gemini-3.8-flash', 'gemini-3.5-flash-lite'];
const LIVE_TRANSCRIPTION_MODEL = 'models/gemini-3.5-transcribe-live';
const DEFAULT_LITE_MODELS = ['gemini-3.5-flash-lite', 'gemini-3.8-flash'];

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

/**
 * Calls the Gemini generateContent endpoint with automatic retries (exponential backoff)
 * and fallback across a prioritized list of models on transient errors (e.g. 503/429/5xx).
 *
 * @param {string} apiKey - Gemini API key.
 * @param {object} requestBody - JSON payload for generateContent.
 * @param {object} [options]
 * @param {string[]} [options.models] - Ordered list of models to try.
 * @param {number} [options.maxAttemptsPerModel=2] - Attempts per model before falling back.
 * @param {number} [options.baseDelayMs=1000] - Base backoff delay in ms.
 * @param {string} [options.label='generateContent'] - Log label.
 * @returns {Promise<{ response: Response, result: object, model: string }>}
 */
async function fetchGeminiWithFallback(apiKey, requestBody, options = {}) {
  const {
    models = DEFAULT_LITE_MODELS,
    maxAttemptsPerModel = 2,
    baseDelayMs = 1000,
    label = 'generateContent'
  } = options;

  const serializedBody = JSON.stringify(requestBody);
  let lastError = null;

  for (let modelIdx = 0; modelIdx < models.length; modelIdx++) {
    const model = models[modelIdx];
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;

    for (let attempt = 1; attempt <= maxAttemptsPerModel; attempt++) {
      const startTime = Date.now();
      try {
        const response = await fetch(url, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json'
          },
          body: serializedBody
        });
        const elapsed = Date.now() - startTime;

        if (response.ok) {
          console.log(`[Gemini] ${label} succeeded with ${model} (attempt ${attempt}/${maxAttemptsPerModel}) in ${elapsed}ms`);
          const result = await response.json();
          return { response, result, model };
        }

        const errText = await response.text();
        let parsedErr = null;
        try {
          parsedErr = JSON.parse(errText);
        } catch {
          // Non-JSON error body
        }

        const errMessage = parsedErr?.error?.message || errText;
        lastError = new Error(`Gemini API Error: ${response.statusText || response.status} - ${errText}`);
        lastError.status = response.status;
        lastError.apiMessage = errMessage;

        const isRetryable = RETRYABLE_STATUS_CODES.has(response.status);
        const isModelNotFound = response.status === 404;

        console.warn(
          `[Gemini] ${label} failed on ${model} (attempt ${attempt}/${maxAttemptsPerModel}, status ${response.status}, ${elapsed}ms): ${errMessage}`
        );

        if (isModelNotFound && modelIdx < models.length - 1) {
          // Don't retry a 404 on the same model; immediately try the next fallback model
          break;
        }

        if (!isRetryable) {
          throw lastError;
        }

        if (attempt < maxAttemptsPerModel) {
          const retryAfterHeader = response.headers.get('retry-after');
          const retryAfterSec = retryAfterHeader ? Number(retryAfterHeader) : NaN;
          const jitter = Math.floor(Math.random() * 300);
          const delayMs = !Number.isNaN(retryAfterSec) && retryAfterSec > 0
            ? Math.min(retryAfterSec * 1000, 5000)
            : baseDelayMs * Math.pow(2, attempt - 1) + jitter;
          console.log(`[Gemini] ${label} retrying ${model} in ${delayMs}ms...`);
          await sleep(delayMs);
        } else if (modelIdx < models.length - 1) {
          console.log(`[Gemini] ${label} falling back from ${model} to ${models[modelIdx + 1]}`);
        }
      } catch (err) {
        // Re-throw non-retryable HTTP errors immediately
        if (err.status && !RETRYABLE_STATUS_CODES.has(err.status)) {
          throw err;
        }
        lastError = err;
        console.warn(
          `[Gemini] ${label} network/fetch error on ${model} (attempt ${attempt}/${maxAttemptsPerModel}): ${err.message}`
        );
        if (attempt < maxAttemptsPerModel) {
          const delayMs = baseDelayMs * Math.pow(2, attempt - 1) + Math.floor(Math.random() * 300);
          await sleep(delayMs);
        } else if (modelIdx < models.length - 1) {
          console.log(`[Gemini] ${label} falling back from ${model} to ${models[modelIdx + 1]}`);
        }
      }
    }
  }

  throw lastError || new Error('Gemini API request failed');
}

/**
 * Transcribes audio data using the Gemini API, applying spelling corrections from a provided dictionary.
 * 
 * @param {object} env - The environment configuration object containing GEMINI_API_KEY.
 * @param {string} audioData - Base64 encoded audio data.
 * @param {string} mimeType - The mime type of the audio data (e.g. 'audio/webm').
 * @param {string} dictionaryText - Formatted dictionary terms to correct spellings in the transcription.
 * @returns {Promise<string>} The transcribed text.
 */
function normalizeGeminiAudioMimeType(mimeType) {
  const clean = (mimeType || 'audio/webm').split(';')[0].trim().toLowerCase();
  if (clean === 'audio/mpeg') return 'audio/mp3';
  return clean || 'audio/webm';
}

export async function transcribeAudio(env, audioData, mimeType, dictionaryText) {
  const apiKey = getGeminiApiKey(env);

  const { result } = await fetchGeminiWithFallback(
    apiKey,
    {
      contents: [
        {
          parts: [
            {
              inlineData: {
                mimeType: normalizeGeminiAudioMimeType(mimeType),
                data: audioData
              }
            },
            {
              text: getTranscribeJournalPrompt(dictionaryText)
            }
          ]
        }
      ],
      generationConfig: {
        maxOutputTokens: 65536
      }
    },
    {
      models: TRANSCRIPTION_MODELS,
      label: 'transcribeAudio'
    }
  );

  const candidate = result.candidates?.[0];
  if (candidate?.finishReason && candidate.finishReason !== 'STOP') {
    console.warn(`[Gemini] transcribeAudio finished with non-STOP finishReason: ${candidate.finishReason}`);
  }

  return candidate?.content?.parts?.[0]?.text || '';
}

/**
 * Cleans up a raw verbatim live transcript using Gemini Flash Lite (stripping fillers,
 * resolving self-corrections, adding paragraph breaks, and applying dictionary context).
 *
 * @param {object} env - Environment config containing GEMINI_API_KEY.
 * @param {string} rawText - Raw verbatim transcript text.
 * @param {string} dictionaryText - Formatted dictionary terms & definitions.
 * @returns {Promise<string>} The cleaned transcript text.
 */
export async function cleanupJournalTranscript(env, rawText, dictionaryText) {
  const apiKey = getGeminiApiKey(env);
  const systemInstruction = getCleanupJournalTranscriptPrompt(dictionaryText);

  const { result } = await fetchGeminiWithFallback(
    apiKey,
    {
      contents: [
        {
          role: 'user',
          parts: [{ text: rawText }]
        }
      ],
      systemInstruction: {
        parts: [{ text: systemInstruction }]
      },
      generationConfig: {
        maxOutputTokens: 65536
      }
    },
    {
      models: DEFAULT_LITE_MODELS,
      label: 'cleanupJournalTranscript'
    }
  );

  return (result.candidates?.[0]?.content?.parts?.[0]?.text || rawText).trim();
}

/**
 * Provisions a short-lived ephemeral auth token for direct browser WebSocket
 * connections to Gemini Live transcription (`gemini-3.5-transcribe-live`).
 *
 * @param {object} env - Environment config containing GEMINI_API_KEY.
 * @param {object} [options]
 * @param {string} [options.mode='SMART'] - 'SMART' or 'VERBATIM'.
 * @param {string[]} [options.customVocabulary=[]] - Custom vocabulary terms (max 1000).
 * @param {string[]} [options.languageCodes=['en-US']] - BCP-47 language codes.
 * @returns {Promise<{ token: string, apiVersion: string, model: string, wsUrl: string, expireTime: string }>}
 */
export async function createLiveTranscriptionToken(env, options = {}) {
  const apiKey = getGeminiApiKey(env);
  const {
    mode = 'SMART',
    customVocabulary = [],
    languageCodes = ['en-US']
  } = options;

  const normalizedMode = mode === 'VERBATIM' ? 'VERBATIM' : 'SMART';
  const cleanedVocabulary = Array.isArray(customVocabulary)
    ? [...new Set(customVocabulary.map(w => String(w || '').trim()).filter(Boolean))].slice(0, 1000)
    : [];

  const now = Date.now();
  const expireTime = new Date(now + 15 * 60 * 1000).toISOString();
  const newSessionExpireTime = new Date(now + 2 * 60 * 1000).toISOString();

  const payload = {
    uses: 1,
    expireTime,
    newSessionExpireTime
  };

  // Try v1alpha first (primary ephemeral token endpoint), fall back to v1beta
  const apiVersions = ['v1alpha', 'v1beta'];
  let lastError = null;

  for (const apiVersion of apiVersions) {
    const url = `https://generativelanguage.googleapis.com/${apiVersion}/auth_tokens`;
    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey
        },
        body: JSON.stringify(payload)
      });

      if (response.ok) {
        const data = await response.json();
        const token = data.name;
        if (!token) {
          throw new Error('Gemini auth_tokens response missing token name');
        }
        const wsUrl = `wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.${apiVersion}.GenerativeService.BidiGenerateContentConstrained?access_token=${encodeURIComponent(token)}`;
        console.log(`[Gemini] Provisioned live transcription token via ${apiVersion} (mode=${normalizedMode}, vocab=${cleanedVocabulary.length})`);
        return {
          token,
          apiVersion,
          model: LIVE_TRANSCRIPTION_MODEL,
          wsUrl,
          expireTime,
          setupConfig: {
            model: LIVE_TRANSCRIPTION_MODEL,
            generationConfig: {
              responseModalities: ['TEXT']
            },
            inputAudioTranscription: {
              mode: normalizedMode,
              ...(languageCodes && languageCodes.length > 0 ? { languageCodes } : {}),
              ...(cleanedVocabulary.length > 0 ? { customVocabulary: cleanedVocabulary } : {})
            }
          }
        };
      }

      const errText = await response.text();
      console.warn(`[Gemini] auth_tokens (${apiVersion}) failed (${response.status}): ${errText}`);
      lastError = new Error(`Failed to provision live transcription token (${response.status}): ${errText}`);
    } catch (err) {
      lastError = err;
      console.warn(`[Gemini] auth_tokens (${apiVersion}) request error:`, err.message);
    }
  }

  throw lastError || new Error('Failed to provision Gemini Live transcription token');
}

/**
 * Transcribes audio and parses task details into a structured JSON object using Gemini.
 * 
 * @param {object} env - Environment config.
 * @param {string} audioData - Base64 encoded audio.
 * @param {string} mimeType - Audio mime type.
 * @param {string} currentLocalDateStr - Current local date (e.g. YYYY-MM-DD).
 * @returns {Promise<object>} The parsed todo JSON object.
 */
export async function transcribeAndParseTodo(env, audioData, mimeType, currentLocalDateStr) {
  const apiKey = getGeminiApiKey(env);
  const systemInstruction = getTranscribeTodoPrompt(currentLocalDateStr);

  let result;
  try {
    ({ result } = await fetchGeminiWithFallback(
      apiKey,
      {
        contents: [
          {
            parts: [
              {
                inlineData: {
                  mimeType: normalizeGeminiAudioMimeType(mimeType),
                  data: audioData
                }
              }
            ]
          }
        ],
        systemInstruction: {
          parts: [{ text: systemInstruction }]
        },
        generationConfig: {
          responseMimeType: 'application/json'
        }
      },
      {
        models: TRANSCRIPTION_MODELS,
        label: 'transcribeAndParseTodo'
      }
    ));
  } catch (err) {
    throw new Error(err.apiMessage || err.message);
  }

  const responseText = result.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!responseText) {
    throw new Error('Gemini API returned an empty response');
  }

  try {
    return JSON.parse(cleanJsonResponse(responseText));
  } catch (err) {
    // Fallback: try to extract the JSON object manually in case of surrounding whitespace or stray characters
    try {
      const startIdx = responseText.indexOf('{');
      const endIdx = responseText.lastIndexOf('}');
      if (startIdx !== -1 && endIdx !== -1 && endIdx > startIdx) {
        return JSON.parse(responseText.substring(startIdx, endIdx + 1));
      }
    } catch {
      // fall through to throw below
    }
    console.error('Failed to parse Gemini todo JSON response. Text was:', responseText);
    throw new Error('LLM did not return valid JSON content for todo task');
  }
}


/**
 * Suggests batch location names using Gemini model.
 * 
 * @param {object} env - The environment configuration object containing GEMINI_API_KEY.
 * @param {Array} locations - The locations array.
 * @returns {Promise<Array>} The suggested location names.
 */
export async function suggestBatchLocationNames(env, locations) {
  const geminiApiKey = getGeminiApiKey(env);

  if (!locations || !Array.isArray(locations) || locations.length === 0) {
    return [];
  }

  const formattedLocations = locations.map((loc, idx) => ({
    id: loc.id || String(idx),
    address: loc.address || 'Unknown Address',
    latitude: loc.latitude,
    longitude: loc.longitude
  }));

  const systemInstruction = getSuggestBatchLocationsPrompt();

  const contents = [
    {
      parts: [
        {
          text: `Locations to check:\n${JSON.stringify(formattedLocations, null, 2)}`
        }
      ]
    }
  ];

  const startTime = Date.now();
  const { result } = await fetchGeminiWithFallback(
    geminiApiKey,
    {
      contents,
      systemInstruction: {
        parts: [{ text: systemInstruction }]
      },
      tools: [
        {
          googleSearch: {}
        }
      ]
    },
    {
      models: ['gemini-2.5-flash', 'gemini-3.8-flash', 'gemini-3.5-flash-lite'],
      label: 'suggestBatchLocationNames'
    }
  );

  const duration = Date.now() - startTime;
  console.log(`[Timer] Gemini suggestBatchLocationNames call took ${duration}ms`);

  const text = result.candidates?.[0]?.content?.parts?.[0]?.text || '';

  let suggestions = [];
  try {
    const startIdx = text.indexOf('[');
    const endIdx = text.lastIndexOf(']');
    if (startIdx !== -1 && endIdx !== -1) {
      const jsonStr = text.substring(startIdx, endIdx + 1);
      suggestions = JSON.parse(jsonStr);
    } else {
      suggestions = JSON.parse(text);
    }
  } catch {
    console.error('Failed to parse Gemini response for batch location suggestion. Text was:', text);
  }

  return suggestions;
}

// Clean model JSON outputs if wrapped in markdown formatting
export function cleanJsonResponse(text) {
  let cleaned = text.trim();
  if (cleaned.startsWith('```')) {
    cleaned = cleaned.replace(/^```(json)?\s*/i, '');
    cleaned = cleaned.replace(/\s*```$/, '');
  }
  return cleaned.trim();
}

// Call Gemini API
export async function callGemini(apiKey, systemInstruction, contents, expectJson = false, options = {}) {
  const requestBody = {
    contents,
    systemInstruction: {
      parts: [{ text: systemInstruction }]
    }
  };

  if (expectJson) {
    requestBody.generationConfig = {
      responseMimeType: 'application/json',
      ...(options.generationConfig || {})
    };
  }

  let result;
  try {
    ({ result } = await fetchGeminiWithFallback(apiKey, requestBody, {
      models: options.models || DEFAULT_LITE_MODELS,
      label: 'callGemini'
    }));
  } catch (err) {
    throw new Error(err.apiMessage || err.message);
  }

  const responseText = result.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!responseText) {
    throw new Error('Gemini API returned an empty response');
  }

  if (expectJson) {
    try {
      return JSON.parse(cleanJsonResponse(responseText));
    } catch {
      console.error('Failed to parse Gemini JSON response. Text was:', responseText);
      throw new Error('LLM did not return valid JSON content');
    }
  }

  return responseText;
}

/**
 * Chat refine logic for research project scoping.
 */
export async function researchChatRefine(env, topic, messages) {
  const apiKey = getGeminiApiKey(env);
  const systemInstruction = getChatRefinePrompt(topic);

  const contents = messages.map(msg => ({
    role: msg.sender === 'user' ? 'user' : 'model',
    parts: [{ text: msg.text }]
  }));

  return await callGemini(apiKey, systemInstruction, contents);
}

/**
 * Generate curriculum JSON for a research topic.
 */
export async function researchGenerateCurriculum(env, topic, messages) {
  const apiKey = getGeminiApiKey(env);
  const systemInstruction = generateCurriculumPrompt;

  const contents = [
    {
      role: 'user',
      parts: [{ text: `Topic: ${topic}\n\nScoping conversation history:\n` + messages.map(m => `${m.sender}: ${m.text}`).join('\n') + `\n\nGenerate the curriculum JSON now.` }]
    }
  ];

  const curriculumResponse = await callGemini(apiKey, systemInstruction, contents, true);
  return curriculumResponse.curriculum;
}

/**
 * Upgrade existing curriculum.
 */
export async function researchUpgradeCurriculum(env, curriculum) {
  const apiKey = getGeminiApiKey(env);
  const systemInstruction = upgradeCurriculumPrompt;

  const contents = [
    {
      role: 'user',
      parts: [{ text: `Here is the legacy curriculum to upgrade:\n${JSON.stringify(curriculum, null, 2)}` }]
    }
  ];

  const upgradedResponse = await callGemini(apiKey, systemInstruction, contents, true);
  return upgradedResponse.curriculum;
}

/**
 * Chat learn interface for studying curriculum subtopics.
 */
export async function researchChatLearn(env, topic, subtopicTitle, outline, messages) {
  const apiKey = getGeminiApiKey(env);
  const formattedOutline = Array.isArray(outline)
    ? outline.map((o, i) => {
      if (typeof o === 'object' && o !== null) {
        const conceptsList = Array.isArray(o.coreConcepts) ? `\n   - Core concepts: ${o.coreConcepts.join(', ')}` : '';
        return `${i + 1}. ${o.module}${conceptsList}`;
      }
      return `${i + 1}. ${o}`;
    }).join('\n')
    : outline;

  const systemInstruction = getChatLearnPrompt(topic, subtopicTitle, formattedOutline);

  const contents = messages.map(msg => ({
    role: msg.sender === 'user' ? 'user' : 'model',
    parts: [{ text: msg.text }]
  }));

  const chatResponse = await callGemini(apiKey, systemInstruction, contents, true);
  return {
    reply: chatResponse.reply,
    completedModules: chatResponse.completedModules || []
  };
}

/**
 * Generate a quiz for a subtopic.
 */
export async function researchGenerateQuiz(env, subtopicTitle, outline, count = 5) {
  const apiKey = getGeminiApiKey(env);
  const formattedOutline = Array.isArray(outline)
    ? outline.map((item) => {
      if (typeof item === 'object' && item !== null) {
        return `- Module: ${item.module}\n  Core Concepts to test: ${(item.coreConcepts || []).join(', ')}`;
      }
      return `- Concept: ${item}`;
    }).join('\n')
    : outline;

  const systemInstruction = getGenerateQuizPrompt(subtopicTitle, formattedOutline, count);
  const contents = [
    {
      role: 'user',
      parts: [{ text: `Generate ${count} questions for subtopic: ${subtopicTitle}` }]
    }
  ];

  const quizResponse = await callGemini(apiKey, systemInstruction, contents, true);
  return quizResponse.questions;
}

/**
 * Grade a completed quiz.
 */
export async function researchGradeQuiz(env, subtopicTitle, outline, questions, answers) {
  const apiKey = getGeminiApiKey(env);
  const formattedOutline = Array.isArray(outline)
    ? outline.map((item) => {
      if (typeof item === 'object' && item !== null) {
        return `- Module: ${item.module}\n  Core Concepts expected to be known: ${(item.coreConcepts || []).join(', ')}`;
      }
      return `- Concept: ${item}`;
    }).join('\n')
    : '';

  const systemInstruction = getGradeQuizPrompt(subtopicTitle, formattedOutline);

  const promptText = `
Subtopic: ${subtopicTitle}

Questions and user answers to evaluate:
${questions.map((q, i) => `
Q${i + 1}: ${q}
Answer: ${answers[i] || '(No response)'}
`).join('\n')}

Evaluate and return the graded JSON response.
`;
  const contents = [
    {
      role: 'user',
      parts: [{ text: promptText }]
    }
  ];

  const gradeReport = await callGemini(apiKey, systemInstruction, contents, true);

  if (gradeReport && Array.isArray(gradeReport.feedback)) {
    const correctCount = gradeReport.feedback.filter(q => q.correct === true).length;
    const totalQuestions = questions.length || 5;
    gradeReport.score = correctCount;
    gradeReport.passed = correctCount >= Math.ceil(totalQuestions * 0.6);
  }

  return gradeReport;
}

/**
 * Classify and parse a shopping item's name, amount, and category using the Gemini 3.1 Flash API.
 * 
 * @param {object} env - Environment variables.
 * @param {string} rawInput - The raw input text (e.g., "2 Dozen Eggs" or "Milk").
 * @param {Array<string>} validCategories - The list of valid categories to match.
 * @returns {Promise<{ name: string|null, amount: string|null, category: string }>} The parsed result.
 */
export async function classifyShoppingItem(env, rawInput, validCategories) {
  const apiKey = getGeminiApiKey(env);
  const systemInstruction = getClassifyItemPrompt(validCategories);

  const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${apiKey}`;
  
  try {
    const response = await fetch(geminiUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: rawInput }] }],
        systemInstruction: { parts: [{ text: systemInstruction }] },
        generationConfig: { responseMimeType: 'application/json' }
      })
    });

    if (!response.ok) {
      console.error(`Gemini 3.1 Flash Lite classification failed with status ${response.status}`);
      return { name: null, amount: null, category: 'Other' };
    }

    const result = await response.json();
    const responseText = result.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!responseText) {
      return { name: null, amount: null, category: 'Other' };
    }

    const parsed = JSON.parse(responseText.trim());
    const categoryRaw = parsed.category || 'Other';
    const matchedCategory = validCategories.find(c => c.toLowerCase() === categoryRaw.toLowerCase()) || 'Other';

    return {
      name: parsed.name ? String(parsed.name).trim() : null,
      amount: parsed.amount ? String(parsed.amount).trim() : null,
      category: matchedCategory
    };
  } catch (err) {
    console.error('Gemini item parsing/classification error:', err);
    return { name: null, amount: null, category: 'Other' };
  }
}


/**
 * Summarizes multiple groups of Chrome history visits in a single batch call.
 * 
 * @param {object} env - Environment variables.
 * @param {Array<object>} groups - The list of chrome history groups to summarize.
 * @returns {Promise<Array<{ id: number, summary: string }>>} An array of summaries mapped by group index/ID.
 */
export async function summarizeChromeHistoryGroupsBatch(env, groups) {
  if (!groups || groups.length === 0) {
    return [];
  }

  const BATCH_SIZE = 5;
  if (groups.length > BATCH_SIZE) {
    const chunks = [];
    for (let i = 0; i < groups.length; i += BATCH_SIZE) {
      chunks.push({
        offset: i,
        slice: groups.slice(i, i + BATCH_SIZE)
      });
    }

    console.log(`[summarizeChromeHistoryGroupsBatch] Splitting ${groups.length} groups into ${chunks.length} parallel Gemini requests (max ${BATCH_SIZE} groups/call)...`);

    const chunkPromises = chunks.map(async (chunk) => {
      const subSummaries = await summarizeChromeHistoryGroupsBatch(env, chunk.slice);
      return subSummaries.map(s => ({
        ...s,
        id: s.id + chunk.offset
      }));
    });

    const results = await Promise.all(chunkPromises);
    const combinedSummaries = results.flat();
    console.log(`[summarizeChromeHistoryGroupsBatch] All ${chunks.length} parallel requests complete. Combined summaries:`, combinedSummaries.length);
    return combinedSummaries;
  }

  const apiKey = getGeminiApiKey(env);
  const systemInstruction = "You are a helpful assistant. You are given a list of browsing sessions, each containing an integer 'id' and a list of web pages (time, title, and URL) visited. For each session, summarize the main activity or topic in a very short, concise, natural phrase (max 6-8 words), like 'Researched recipe ideas' or 'Studied JavaScript documentation'. Do not use markdown, quotes, or punctuation in the summaries. Return a JSON object matching this schema: { \"summaries\": [ { \"id\": number, \"summary\": string } ] }";

  const formattedGroups = groups.map((g, idx) => ({
    id: idx,
    pages: g.pages.map(p => {
      let domain = '';
      try {
        domain = new URL(p.url).hostname.replace('www.', '');
      } catch (e) {
        domain = p.url || '';
      }
      return domain ? `${p.title} (${domain})` : p.title;
    })
  }));

  const payloadText = JSON.stringify(formattedGroups, null, 2);
  console.log(`[summarizeChromeHistoryGroupsBatch] Sending sub-batch of ${groups.length} groups (${payloadText.length} chars) to Gemini:\n${payloadText}`);

  const contents = [
    {
      parts: [{ text: `Sessions to summarize:\n${payloadText}` }]
    }
  ];

  try {
    const res = await callGemini(apiKey, systemInstruction, contents, true, {
      generationConfig: { maxOutputTokens: 300 }
    });
    console.log('[summarizeChromeHistoryGroupsBatch] Sub-batch response:', res.summaries);
    return res.summaries || [];
  } catch (err) {
    console.error('Failed to batch summarize Chrome history groups:', err);
    return [];
  }
}

/**
 * Generates positive and negative aspect chips for a given movie/media item.
 *
 * @param {object} env - Environment variables containing GEMINI_API_KEY.
 * @param {object} movie - Movie metadata ({ title, year, director, genres, description, media_type }).
 * @returns {Promise<{ positive: string[], negative: string[] }>}
 */
export async function generateMediaAspects(env, movie, existingTags = [], existingMechanics = []) {
  const apiKey = getGeminiApiKey(env);
  const mediaType =
    movie.media_type === 'game'
      ? 'game'
      : movie.media_type === 'series'
        ? 'series'
        : 'movie';
  const systemInstruction = getMediaGenerateAspectsPrompt(mediaType, existingTags, existingMechanics);

  const movieSummary = [
    `Title: ${movie.title}`,
    `Type: ${mediaType === 'game' ? 'Video Game' : mediaType === 'series' ? 'TV Series' : 'Movie'}`,
    movie.year ? `Year: ${movie.year}` : null,
    movie.director ? `${mediaType === 'game' ? 'Developer' : 'Director'}: ${movie.director}` : null,
    Array.isArray(movie.genres) && movie.genres.length > 0 ? `Genres: ${movie.genres.join(', ')}` : null,
    movie.description ? `Synopsis: ${movie.description}` : null,
  ]
    .filter(Boolean)
    .join('\n');

  const contents = [
    {
      role: 'user',
      parts: [
        {
          text:
            mediaType === 'game'
              ? `Generate player consensus summaries and concrete gameplay mechanics for:\n\n${movieSummary}`
              : `Generate specific positive and negative aspect chips for:\n\n${movieSummary}`,
        },
      ],
    }
  ];

  const res = await callGemini(apiKey, systemInstruction, contents, true, {
    models: ['gemini-3.8-flash', 'gemini-3.5-flash-lite'],
    generationConfig: {
      temperature: 0.4,
      thinkingConfig: { thinkingBudget: 0 }
    }
  });

  const seen = new Set();
  const dedupe = (arr, limit) => {
    const out = [];
    for (const raw of Array.isArray(arr) ? arr : []) {
      const clean = String(raw || '').trim();
      const key = clean.toLowerCase();
      if (!clean || seen.has(key)) continue;
      seen.add(key);
      out.push(clean);
      if (out.length >= limit) break;
    }
    return out;
  };

  // Support both the 4-category structured response and legacy { positive, negative }
  const combinedPositive = [
    ...(Array.isArray(res?.hooksAndTropes) ? res.hooksAndTropes : []),
    ...(Array.isArray(res?.charactersAndRelationships) ? res.charactersAndRelationships : []),
    ...(Array.isArray(res?.styleSettingAndMusic) ? res.styleSettingAndMusic : []),
    ...(Array.isArray(res?.positive) ? res.positive : []),
  ];
  const rawNegative = [
    ...(Array.isArray(res?.divisiveChoices) ? res.divisiveChoices : []),
    ...(Array.isArray(res?.negative) ? res.negative : []),
  ];

  const positive = dedupe(combinedPositive, 14);
  const negative = dedupe(rawNegative, 6);

  const mechSeen = new Set();
  const mechanics = [];
  if (mediaType === 'game' && Array.isArray(res?.mechanics)) {
    for (const raw of res.mechanics) {
      const clean = String(raw || '').trim();
      const key = clean.toLowerCase();
      if (!clean || mechSeen.has(key)) continue;
      mechSeen.add(key);
      mechanics.push(clean);
      if (mechanics.length >= 14) break;
    }
  }

  const lovedSummary = mediaType === 'game' ? String(res?.lovedSummary || '').trim() : '';
  const dislikedSummary = mediaType === 'game' ? String(res?.dislikedSummary || '').trim() : '';

  return {
    positive,
    negative,
    ...(mediaType === 'game' ? { lovedSummary, dislikedSummary } : {}),
    mechanics,
  };
}

/**
 * Generates concrete, reusable gameplay mechanics for a video game (used when a game
 * already has cached aspects but does not yet have cached mechanics).
 */
export async function generateGameMechanics(env, game) {
  const apiKey = getGeminiApiKey(env);

  const systemInstruction = `You extract the 8 to 12 CONCRETE, REUSABLE GAMEPLAY MECHANICS & SYSTEMS of a specific video game (e.g. "Roguelike", "Skill tree", "Platforming", "Metroidvania", "Open-world traversal", "Gliding", "Stealth", "Parry combat", "Turn-based combat", "Deckbuilder", "Crafting", "Boss fights", "Side quests", "Co-op", "Meta-progression", "Dialogue choices", "Weapon durability", "Fast travel", "Puzzle dungeons").

Rules:
- Concise 1 to 3 words in sentence case. Concrete mechanics/systems only — no opinions, vibes, character names, or franchise-specific names.
- Must realistically apply to 5+ other video games. No duplicates.
Return ONLY valid JSON: { "mechanics": ["string"] }`;

  const summary = [
    `Title: ${game.title}`,
    game.year ? `Year: ${game.year}` : null,
    game.director ? `Developer: ${game.director}` : null,
    Array.isArray(game.genres) && game.genres.length > 0 ? `Genres: ${game.genres.join(', ')}` : null,
    game.description ? `Synopsis: ${game.description}` : null,
  ]
    .filter(Boolean)
    .join('\n');

  const res = await callGemini(
    apiKey,
    systemInstruction,
    [{ role: 'user', parts: [{ text: `Extract concrete gameplay mechanics for:\n\n${summary}` }] }],
    true,
    {
      models: ['gemini-3.8-flash', 'gemini-3.5-flash-lite'],
      generationConfig: {
        temperature: 0.3,
        thinkingConfig: { thinkingBudget: 0 },
      },
    }
  );

  const seen = new Set();
  const out = [];
  for (const raw of Array.isArray(res?.mechanics) ? res.mechanics : []) {
    const clean = String(raw || '').trim();
    const key = clean.toLowerCase();
    if (!clean || seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
    if (out.length >= 14) break;
  }
  return out;
}

/**
 * Generates tailored media recommendations in either single-item or full taste-profile mode.
 *
 * @param {object} env - Environment variables containing GEMINI_API_KEY.
 * @param {object} payload
 * @returns {Promise<{ tasteSummary: string, recommendations: Array<object> }>}
 */
export async function generateMediaRecommendations(env, payload) {
  const apiKey = getGeminiApiKey(env);
  const {
    mode = 'single',
    mediaType = 'movie',
    discoveryMode = 'balanced',
    moodPrompt = '',
    focalReview = null,
    profileReviews = [],
    tasteSummaryStats = null,
    favoritePeople = [],
    excludeTitles = [],
  } = payload;

  const systemInstruction = getMediaRecommendPrompt({ mode, discoveryMode, mediaType });

  const userPayload = {
    mode,
    discoveryMode,
    moodPrompt: moodPrompt?.trim() || undefined,
    focalReview: focalReview || undefined,
    tasteProfileSummary: tasteSummaryStats || undefined,
    profileReviews: profileReviews.length > 0 ? profileReviews : undefined,
    favoritePeople: favoritePeople.length > 0 ? favoritePeople : undefined,
  };

  const excludeBlock =
    excludeTitles.length > 0
      ? `\n\nEXCLUDED / ALREADY-SEEN TITLES (DO NOT RECOMMEND ANY OF THESE):\n${excludeTitles.join(', ')}`
      : '';

  const contents = [
    {
      role: 'user',
      parts: [
        {
          text: `Here is the user's review context and constraints:\n${JSON.stringify(userPayload)}${excludeBlock}`
        }
      ]
    }
  ];

  const res = await callGemini(apiKey, systemInstruction, contents, true, {
    models: DEFAULT_LITE_MODELS,
    generationConfig: { temperature: 0.8 }
  });

  const recommendations = Array.isArray(res?.recommendations)
    ? res.recommendations
        .filter(r => r && r.title)
        .map(r => {
          const parsedPred = parseInt(r.predictedRating, 10);
          const rawType = String(r.mediaType || '').toLowerCase();
          const resolvedType =
            rawType === 'game' || rawType === 'video game' || rawType === 'videogame'
              ? 'game'
              : rawType === 'series' || rawType === 'tv' || rawType === 'show' || rawType === 'tv show'
                ? 'series'
                : rawType === 'movie' || rawType === 'film'
                  ? 'movie'
                  : mediaType === 'game'
                    ? 'game'
                    : mediaType === 'series'
                      ? 'series'
                      : 'movie';
          return {
            title: String(r.title).trim(),
            year: r.year ? String(r.year).trim() : '',
            mediaType: resolvedType,
            predictedRating: !Number.isNaN(parsedPred)
              ? Math.max(1, Math.min(10, parsedPred))
              : null,
            pitch: String(r.pitch || '').trim(),
            matchedAspects: Array.isArray(r.matchedAspects)
              ? r.matchedAspects.map(a => String(a).trim()).filter(Boolean)
              : [],
            caveat: r.caveat ? String(r.caveat).trim() : '',
          };
        })
    : [];

  return {
    tasteSummary: typeof res?.tasteSummary === 'string' ? res.tasteSummary.trim() : '',
    recommendations,
  };
}

/**
 * Generates an AI-written synthesis of the user's overall movie taste profile.
 *
 * @param {object} env - Environment variables containing GEMINI_API_KEY.
 * @param {Array<object>} reviews - Formatted user review objects.
 * @param {string} [mediaType='movie']
 * @returns {Promise<object>}
 */
export async function generateMediaTasteProfile(env, reviews, mediaType = 'movie', favoritePeople = [], tasteSummaryStats = null) {
  const apiKey = getGeminiApiKey(env);
  const systemInstruction = getMediaTasteProfilePrompt(mediaType);

  const payload = {
    ...(tasteSummaryStats ? { tasteProfileSummary: tasteSummaryStats } : {}),
    ...(favoritePeople.length > 0 ? { favoritePeople } : {}),
    reviews,
  };
  const contents = [
    {
      role: 'user',
      parts: [
        {
          text: `Here are the user's ${mediaType} reviews:\n${JSON.stringify(payload)}`
        }
      ]
    }
  ];

  const res = await callGemini(apiKey, systemInstruction, contents, true, {
    models: DEFAULT_LITE_MODELS,
    generationConfig: { temperature: 0.7 }
  });

  const defaultHeadline =
    mediaType === 'game'
      ? 'Your Gaming Taste'
      : mediaType === 'series'
        ? 'Your TV Taste'
        : mediaType === 'all'
          ? 'Your Movie & TV Taste'
          : 'Your Movie Taste';

  return {
    headline: typeof res?.headline === 'string' ? res.headline.trim() : defaultHeadline,
    summary: typeof res?.summary === 'string' ? res.summary.trim() : '',
    whatYouLove: Array.isArray(res?.whatYouLove) ? res.whatYouLove.map(String) : [],
    dealbreakers: Array.isArray(res?.dealbreakers) ? res.dealbreakers.map(String) : [],
    blindSpotsOrWildcards:
      typeof res?.blindSpotsOrWildcards === 'string' ? res.blindSpotsOrWildcards.trim() : '',
  };
}

/**
 * Condenses a free-form user thought about a movie or TV show into a short 2-4 word transferable aspect tag,
 * using actual knowledge of the title to identify the underlying trope/quality the user means.
 *
 * @param {object} env - Environment variables containing GEMINI_API_KEY.
 * @param {string} rawText - User's free-form description.
 * @param {string} [movieTitle=''] - Title for context.
 * @param {string} [movieYear=''] - Optional release year for disambiguation.
 * @param {string} [mediaType='movie'] - 'movie' or 'series'.
 * @returns {Promise<string>} Condensed tag string.
 */
export async function condenseMediaAspect(env, rawText, movieTitle = '', movieYear = '', mediaType = 'movie', kind = 'aspect') {
  const apiKey = getGeminiApiKey(env);
  const isGame = mediaType === 'game';
  const isMechanic = kind === 'mechanic';
  const itemNoun = isGame ? 'video game' : mediaType === 'series' ? 'TV show' : 'movie';
  const scopePlural = isGame ? 'video games' : 'movies and TV shows';

  const systemInstruction = isMechanic
    ? `You translate a user's free-form description of a gameplay mechanic in a specific video game into ONE crisp, reusable mechanic tag (1 to 3 words max) that applies across video games.

CRITICAL: Use your actual knowledge of the game to identify the standard, reusable GAMEPLAY MECHANIC name — strip franchise-specific or item-specific names!
Examples:
- Video Game: Marvel's Spider-Man 2 (2023), Thought: "flying around the city with the web wings" -> "Gliding"
- Video Game: Super Mario Odyssey (2017), Thought: "throwing the hat to take control of enemies" -> "Enemy possession"
- Video Game: Sekiro (2019), Thought: "deflecting attacks right before they land" -> "Parry combat"
- Video Game: Hades (2020), Thought: "starting over when you die but keeping permanent upgrades" -> "Roguelike meta-progression"

Rules:
- Concise 1 to 3 words in sentence case (capitalize first word only). No quotes, no trailing punctuation, no sentiment like "I like" or "fun".
- Never include character, item, or franchise names so the mechanic stays transferable across games.
Return ONLY valid JSON: { "tag": "string" }`
    : (() => {
        const examples = isGame
          ? `- Video Game: Hollow Knight (2017), Thought: "getting lost and finding hidden shortcuts back to earlier areas feels amazing" -> "Interconnected map design"
- Video Game: Hades (2020), Thought: "I love how dying still advances character conversations" -> "Story-driven roguelike loop"
- Video Game: Breath of the Wild (2017), Thought: "hated my swords breaking mid-fight" -> "Weapon durability"`
          : `- Movie: The Santa Clause 2 (2002), Thought: "I like the reindeer character" -> "Clumsy animal sidekick" (NOT "Reindeer character")
- Movie: Clueless (1995), Thought: "I don't like the weird sibling/dating dynamic of the main characters" -> "Step-sibling romance"
- Movie: Drive (2011), Thought: "the music during the night driving scenes was awesome" -> "Synthwave soundtrack"`;

        return `You translate a user's vague or free-form thought about a specific ${itemNoun} into ONE short, scannable, transferable aspect tag (2 to 4 words max) that could apply to other ${scopePlural} too.

CRITICAL: Use your actual knowledge of the ${itemNoun} (its specific ${isGame ? 'mechanics, game feel, pacing, world, and design' : 'characters, scenes, dynamics, humor, and craft'}) to identify the underlying REUSABLE TROPE OR QUALITY the user is pointing at — do NOT just shorten their literal words!
Examples:
${examples}

Rules:
- Plain, direct phrasing in sentence case (capitalize first word only). No quotes, no trailing punctuation, no filler like "I like" or "I hate".
- Strip sentiment prefixes — capture the underlying quality/trope itself.
- Never include character names, ${isGame ? 'studio' : 'actor'} names, or one-title specifics so the tag stays transferable across ${scopePlural}.
Return ONLY valid JSON: { "tag": "string" }`;
      })();

  const titleLabel = movieTitle
    ? movieYear
      ? `${movieTitle} (${movieYear})`
      : movieTitle
    : '';
  const typePrefix = isGame ? 'Video Game' : mediaType === 'series' ? 'TV Show' : 'Movie';
  const promptText = titleLabel
    ? `${typePrefix}: ${titleLabel}\nUser thought: ${rawText}`
    : `User thought: ${rawText}`;

  const res = await callGemini(
    apiKey,
    systemInstruction,
    [{ role: 'user', parts: [{ text: promptText }] }],
    true,
    {
      models: ['gemini-3.8-flash', 'gemini-3.5-flash-lite'],
      generationConfig: {
        temperature: 0.35,
        maxOutputTokens: 80,
        thinkingConfig: { thinkingBudget: 0 }
      }
    }
  );

  return typeof res?.tag === 'string' ? res.tag.trim() : String(rawText).trim();
}

/**
 * Evaluates a specific unwatched movie or TV show against the user's taste profile,
 * predicting what they will likely enjoy and what might rub them the wrong way.
 */
export async function evaluateMovieForUser(env, movie, reviews, tasteSummaryStats = null) {
  const apiKey = getGeminiApiKey(env);
  const isGame = movie.media_type === 'game';
  const isSeries = movie.media_type === 'series';
  const itemNoun = isGame ? 'video game' : isSeries ? 'TV show' : 'movie';
  const systemInstruction = isGame
    ? `You are a perceptive video game curator helping a user decide whether to play a specific video game based on their personal game review history, 1-10 ratings, and aggregated loved/disliked aspect tags.

User's Personal 1-10 Rating Scale:
- 10: All-time favorite, replayed multiple times or deeply cherished
- 9: One of their favorites; defines their taste
- 8: Truly great / near-favorite
- 7: Fantastic, probably will replay
- 6: Really good, a step above solid
- 5: Good, solid game, would play again
- 4: Good, one-time playthrough
- 3: Fine / passing score (not bad)
- 2: Bad (didn't actively hate)
- 1: Hated it / bounced off hard

Be honest, concrete, and grounded in their actual liked AND disliked tags (no spoilers, no generic hype). Weigh gameplay loop, combat/feel, difficulty, length/pacing, art direction, and story against their dislikes and "hardDealbreakers" — don't inflate predicted ratings if the game hits their dealbreakers. Conversely, give a meaningful boost when the game features any of their explicitly starred "highPriorityLovedTags" or rare high-average-rating tags (e.g. "avg 9.0").

Return ONLY valid JSON matching this exact schema:
{
  "predictedRating": 7,
  "summary": "2-3 crisp sentences on how well this game fits their taste overall.",
  "likelyLikes": ["2 to 4 concise points on what they will probably enjoy, tied to their loved tags/games"],
  "likelyDislikes": ["1 to 3 concise points on potential watch-outs or things that might clash with their disliked tags/games"]
}`
    : `You are a perceptive film and TV curator helping a user decide whether to watch a specific ${itemNoun} based on their personal review history (across movies and TV shows), 1-10 ratings, and aggregated loved/disliked aspect tags.

User's Personal 1-10 Rating Scale:
- 10: All-time favorite, rewatched multiple times (movies 3x, series 2x)
- 9: One of their favorites; defines their taste
- 8: Truly great / near-favorite
- 7: Fantastic, probably will rewatch
- 6: Really good, a step above solid
- 5: Good, solid watch, would watch again
- 4: Good, one-time watch (probably won't rewatch)
- 3: Fine / passing score (not bad)
- 2: Bad (didn't actively hate)
- 1: Hated it / didn't finish

Be honest, concrete, and grounded in their actual liked AND disliked tags (no spoilers, no generic hype). Weigh their disliked tags, "hardDealbreakers", and low-rated titles carefully — don't inflate predicted ratings if the ${itemNoun} hits their dealbreakers. Conversely, give a meaningful boost when the ${itemNoun} features any of their explicitly starred "highPriorityLovedTags" or rare high-average-rating tags (e.g. "avg 9.0").

Return ONLY valid JSON matching this exact schema:
{
  "predictedRating": 7,
  "summary": "2-3 crisp sentences on how well this fits their taste overall.",
  "likelyLikes": ["2 to 4 concise points on what they will probably enjoy, tied to their loved tags/titles"],
  "likelyDislikes": ["1 to 3 concise points on potential watch-outs or things that might clash with their disliked tags/titles"]
}`;

  const payload = {
    targetTitle: {
      title: movie.title,
      type: isGame ? 'Video Game' : isSeries ? 'TV Series' : 'Movie',
      year: movie.year || undefined,
      ...(isGame && movie.director ? { developer: movie.director } : {}),
      genres: Array.isArray(movie.genres) && movie.genres.length > 0 ? movie.genres : undefined,
      runtime: movie.runtime || undefined,
      ...(isGame
        ? movie.imdb_rating ? { igdbRating: movie.imdb_rating } : {}
        : movie.imdb_rating ? { imdbRating: movie.imdb_rating } : {}),
      synopsis: movie.description || undefined,
    },
    tasteProfileSummary: tasteSummaryStats || undefined,
    sampleReviews: reviews,
  };

  const res = await callGemini(
    apiKey,
    systemInstruction,
    [{ role: 'user', parts: [{ text: JSON.stringify(payload) }] }],
    true,
    {
      models: DEFAULT_LITE_MODELS,
      generationConfig: { temperature: 0.6 }
    }
  );

  const predicted = parseInt(res?.predictedRating, 10);
  return {
    predictedRating: !Number.isNaN(predicted) ? Math.max(1, Math.min(10, predicted)) : null,
    summary: typeof res?.summary === 'string' ? res.summary.trim() : '',
    likelyLikes: Array.isArray(res?.likelyLikes) ? res.likelyLikes.map(String) : [],
    likelyDislikes: Array.isArray(res?.likelyDislikes) ? res.likelyDislikes.map(String) : [],
    debugPayload: payload,
  };
}

/**
 * Parses a pasted long-form video game review (e.g. from Google Docs) into
 * structured playthrough metadata, general review, category ratings, and daily play log entries.
 */
export async function parseGameReviewDoc(env, rawText, gameTitle = '') {
  const apiKey = getGeminiApiKey(env);
  const currentYear = new Date().getFullYear();

  const systemInstruction = `You extract structured data from a user's pasted video game review document (e.g. from Google Docs).

Preserve the user's exact voice, wording, and details — do NOT rewrite or summarize away their notes! Keep their full prose intact for the general review, each category's notes, and each daily play log entry.

Standard category keys (map matching categories to these exact keys & labels when present; for any other custom category, create a snake_case key and keep its label):
- addictiveness -> "Addictiveness"
- art_style -> "Art Style"
- difficulty -> "Difficulty"
- dlc -> "DLC"
- finale -> "Finale"
- gameplay_mechanics -> "Gameplay Mechanics"
- multiplayer -> "Multiplayer"
- pacing -> "Pacing"
- post_game -> "Post-game"
- replayability -> "Replayability"
- sound_music -> "Sound/Music"
- story -> "Story"

Rules:
- Dates MUST be formatted as "YYYY-MM-DD" (or null if not mentioned). If a daily play log date only has month/day (e.g. "10/7"), infer the year from "Dates Played" if present, otherwise use ${currentYear}.
- "hoursPlayed" should be a number (e.g. 28 or 14.5) or null if not mentioned.
- For each category in "categoryRatings": "rating" is an integer 1-10 or null if unrated (e.g. Post-game with notes only). Only include categories that actually have a rating or notes in the pasted text.
- For each entry in "playLogs": extract "playedDate" ("YYYY-MM-DD"), optional "durationMinutes" (integer if a session duration like "2.5 hours" or "1 hour" is explicitly mentioned for that session, else null), optional "progressPercent" (integer 0-100 if mentioned like "60%" or "72%", else null), and "notes" (the full entry text with the leading date prefix removed).

Return ONLY valid JSON matching this exact schema:
{
  "startedAt": "YYYY-MM-DD or null",
  "finishedAt": "YYYY-MM-DD or null",
  "hoursPlayed": 28,
  "generalReview": "Full general review text or empty string",
  "categoryRatings": [
    { "key": "gameplay_mechanics", "label": "Gameplay Mechanics", "rating": 9, "notes": "Full category notes" }
  ],
  "playLogs": [
    { "playedDate": "YYYY-MM-DD", "durationMinutes": null, "progressPercent": 60, "notes": "Full play log entry" }
  ]
}`;

  const promptText = gameTitle
    ? `Game: ${gameTitle}\n\nPasted Review Document:\n${rawText}`
    : `Pasted Review Document:\n${rawText}`;

  const res = await callGemini(
    apiKey,
    systemInstruction,
    [{ role: 'user', parts: [{ text: promptText }] }],
    true,
    {
      models: ['gemini-3.8-flash', 'gemini-3.5-flash-lite'],
      generationConfig: { temperature: 0.1 },
    }
  );

  const isoDate = (v) => {
    const s = String(v || '').trim();
    return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : null;
  };

  const hoursNum = res?.hoursPlayed !== null && res?.hoursPlayed !== undefined && res?.hoursPlayed !== ''
    ? Number(res.hoursPlayed)
    : null;

  const categoryRatings = Array.isArray(res?.categoryRatings)
    ? res.categoryRatings
        .filter((c) => c && (c.label || c.key))
        .map((c) => {
          const label = String(c.label || c.key).trim();
          const key = String(c.key || label)
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '_')
            .replace(/^_|_$/g, '');
          const rNum = c.rating !== null && c.rating !== undefined && c.rating !== ''
            ? parseInt(c.rating, 10)
            : NaN;
          return {
            key,
            label,
            rating: !Number.isNaN(rNum) ? Math.max(1, Math.min(10, rNum)) : null,
            notes: String(c.notes || '').trim(),
          };
        })
        .filter((c) => c.rating !== null || c.notes.length > 0)
    : [];

  const playLogs = Array.isArray(res?.playLogs)
    ? res.playLogs
        .map((p) => {
          const playedDate = isoDate(p?.playedDate);
          const notes = String(p?.notes || '').trim();
          if (!playedDate || !notes) return null;
          const dur = p?.durationMinutes !== null && p?.durationMinutes !== undefined && p?.durationMinutes !== ''
            ? parseInt(p.durationMinutes, 10)
            : NaN;
          const pct = p?.progressPercent !== null && p?.progressPercent !== undefined && p?.progressPercent !== ''
            ? parseInt(p.progressPercent, 10)
            : NaN;
          return {
            played_date: playedDate,
            duration_minutes: !Number.isNaN(dur) && dur > 0 ? dur : null,
            progress_percent: !Number.isNaN(pct) ? Math.max(0, Math.min(100, pct)) : null,
            notes,
          };
        })
        .filter(Boolean)
    : [];

  return {
    started_at: isoDate(res?.startedAt),
    finished_at: isoDate(res?.finishedAt),
    hours_played: hoursNum !== null && !Number.isNaN(hoursNum) && hoursNum > 0 ? Number(hoursNum.toFixed(1)) : null,
    notes: typeof res?.generalReview === 'string' ? res.generalReview.trim() : '',
    category_ratings: categoryRatings,
    play_logs: playLogs,
  };
}


