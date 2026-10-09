import getTranscribeJournalPrompt from './prompts/transcribe-journal.js';
import getSuggestBatchLocationsPrompt from './prompts/suggest-batch-locations.js';
import getChatRefinePrompt from './prompts/chat-refine.js';
import generateCurriculumPrompt from './prompts/generate-curriculum.js';
import upgradeCurriculumPrompt from './prompts/upgrade-curriculum.js';
import getChatLearnPrompt from './prompts/chat-learn.js';
import getGenerateQuizPrompt from './prompts/generate-quiz.js';
import getGradeQuizPrompt from './prompts/grade-quiz.js';
import getClassifyItemPrompt from './prompts/classify-item.js';
import getTranscribeTodoPrompt from './prompts/transcribe-todo.js';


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

/**
 * Transcribes audio data using the Gemini API, applying spelling corrections from a provided dictionary.
 * 
 * @param {object} env - The environment configuration object containing GEMINI_API_KEY.
 * @param {string} audioData - Base64 encoded audio data.
 * @param {string} mimeType - The mime type of the audio data (e.g. 'audio/webm').
 * @param {string} dictionaryText - Formatted dictionary terms to correct spellings in the transcription.
 * @returns {Promise<string>} The transcribed text.
 */
export async function transcribeAudio(env, audioData, mimeType, dictionaryText) {
  const apiKey = getGeminiApiKey(env);

  const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${apiKey}`;
  const startTime = Date.now();
  const geminiRes = await fetch(geminiUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      contents: [
        {
          parts: [
            {
              inlineData: {
                mimeType: mimeType || 'audio/webm',
                data: audioData
              }
            },
            {
              text: getTranscribeJournalPrompt(dictionaryText)
            }
          ]
        }
      ]
    })
  });
  console.log(`[Gemini] transcribeAudio took ${Date.now() - startTime}ms`);

  if (!geminiRes.ok) {
    const errText = await geminiRes.text();
    throw new Error(`Gemini API Error: ${geminiRes.statusText} - ${errText}`);
  }

  const result = await geminiRes.json();
  return result.candidates?.[0]?.content?.parts?.[0]?.text || '';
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

  const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${apiKey}`;
  const startTime = Date.now();
  const response = await fetch(geminiUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      contents: [
        {
          parts: [
            {
              inlineData: {
                mimeType: mimeType || 'audio/webm',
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
    })
  });
  console.log(`[Gemini] transcribeAndParseTodo took ${Date.now() - startTime}ms`);

  const result = await response.json();

  if (!response.ok) {
    throw new Error(result.error?.message || `Gemini API error (${response.status})`);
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

  const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${geminiApiKey}`;
  const startTime = Date.now();
  const geminiRes = await fetch(geminiUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      contents,
      systemInstruction: {
        parts: [{ text: systemInstruction }]
      },
      tools: [
        {
          googleSearch: {}
        }
      ]
    })
  });

  const duration = Date.now() - startTime;
  console.log(`[Timer] Gemini suggestBatchLocationNames call took ${duration}ms`);

  if (!geminiRes.ok) {
    const errText = await geminiRes.text();
    throw new Error(`Gemini API Error: ${geminiRes.statusText} - ${errText}`);
  }

  const result = await geminiRes.json();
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
  const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${apiKey}`;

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

  const startTime = Date.now();
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(requestBody)
  });
  console.log(`[Gemini] callGemini took ${Date.now() - startTime}ms`);

  const result = await response.json();

  if (!response.ok) {
    throw new Error(result.error?.message || `Gemini API error (${response.status})`);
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


