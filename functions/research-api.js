import pg from 'pg';
import getChatRefinePrompt from './prompts/chat-refine.js';
import generateCurriculumPrompt from './prompts/generate-curriculum.js';
import upgradeCurriculumPrompt from './prompts/upgrade-curriculum.js';
import getChatLearnPrompt from './prompts/chat-learn.js';
import getGenerateQuizPrompt from './prompts/generate-quiz.js';
import getGradeQuizPrompt from './prompts/grade-quiz.js';

const { Client } = pg;

function getClient(env) {
  return new Client({
    connectionString: env.DATABASE_URL
  });
}

// Check if tables exist, if not create them
async function initializeDatabase(pool) {
  const client = await pool.connect();
  try {
    // 1. Create research_projects table
    await client.query(`
      CREATE TABLE IF NOT EXISTS research_projects (
        id VARCHAR(50) PRIMARY KEY,
        topic VARCHAR(255) NOT NULL,
        status VARCHAR(50) NOT NULL,
        created_date VARCHAR(50) NOT NULL,
        last_active_date VARCHAR(50) NOT NULL,
        scoping_messages JSONB
      );
    `);

    // 2. Create research_chapters table
    await client.query(`
      CREATE TABLE IF NOT EXISTS research_chapters (
        project_id VARCHAR(50) REFERENCES research_projects(id) ON DELETE CASCADE,
        chapter_id VARCHAR(50) NOT NULL,
        index INTEGER NOT NULL,
        title VARCHAR(255) NOT NULL,
        description TEXT,
        status VARCHAR(50) NOT NULL,
        outline JSONB,
        conversation JSONB,
        quiz JSONB,
        quiz_answers JSONB,
        quiz_grade JSONB,
        PRIMARY KEY (project_id, chapter_id)
      );
    `);
    console.log('PostgreSQL database initialized successfully.');
  } catch (error) {
    console.error('Error initializing PostgreSQL database:', error);
    throw error;
  } finally {
    client.release();
  }
}

// Fetch all research projects
async function getProjects(pool) {
  const client = await pool.connect();
  try {
    // Get all projects
    const projectsResult = await client.query('SELECT * FROM research_projects ORDER BY last_active_date DESC');
    const projects = projectsResult.rows;

    if (projects.length === 0) return [];

    // Get all chapters
    const chaptersResult = await client.query('SELECT * FROM research_chapters ORDER BY project_id, index ASC');
    const chapters = chaptersResult.rows;

    // Group chapters by project_id
    const chaptersByProjectId = {};
    for (const chapter of chapters) {
      if (!chaptersByProjectId[chapter.project_id]) {
        chaptersByProjectId[chapter.project_id] = [];
      }
      chaptersByProjectId[chapter.project_id].push({
        id: chapter.chapter_id,
        title: chapter.title,
        description: chapter.description,
        status: chapter.status,
        outline: chapter.outline,
        conversation: chapter.conversation,
        quiz: chapter.quiz,
        quizAnswers: chapter.quiz_answers,
        quizGrade: chapter.quiz_grade
      });
    }

    // Map rows back to project structure
    return projects.map(p => ({
      id: p.id,
      topic: p.topic,
      status: p.status,
      createdDate: p.created_date,
      lastActiveDate: p.last_active_date,
      messages: p.scoping_messages || [],
      curriculum: chaptersByProjectId[p.id] || []
    }));
  } catch (error) {
    console.error('Error fetching projects from Postgres:', error);
    return [];
  } finally {
    client.release();
  }
}

// Save or update research project
async function saveProject(pool, project) {
  // Prune scoping messages if curriculum is already generated to save space
  if (project.status !== 'defining' && project.messages) {
    project.messages = [];
  }

  // Keep only the last 15 messages of each subtopic's study conversation to save space
  if (project.curriculum && Array.isArray(project.curriculum)) {
    project.curriculum = project.curriculum.map(ch => {
      if (ch.conversation && Array.isArray(ch.conversation) && ch.conversation.length > 15) {
        return {
          ...ch,
          conversation: ch.conversation.slice(-15)
        };
      }
      return ch;
    });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // 1. Insert/Update project
    await client.query(`
      INSERT INTO research_projects (id, topic, status, created_date, last_active_date, scoping_messages)
      VALUES ($1, $2, $3, $4, $5, $6)
      ON CONFLICT (id)
      DO UPDATE SET
        topic = EXCLUDED.topic,
        status = EXCLUDED.status,
        created_date = EXCLUDED.created_date,
        last_active_date = EXCLUDED.last_active_date,
        scoping_messages = EXCLUDED.scoping_messages;
    `, [
      project.id,
      project.topic,
      project.status,
      project.createdDate,
      project.lastActiveDate,
      JSON.stringify(project.messages || [])
    ]);

    // 2. Delete existing chapters for this project
    await client.query('DELETE FROM research_chapters WHERE project_id = $1', [project.id]);

    // 3. Insert chapters
    if (project.curriculum && Array.isArray(project.curriculum)) {
      for (let i = 0; i < project.curriculum.length; i++) {
        const ch = project.curriculum[i];
        await client.query(`
          INSERT INTO research_chapters (
            project_id, chapter_id, index, title, description, status,
            outline, conversation, quiz, quiz_answers, quiz_grade
          ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
        `, [
          project.id,
          ch.id || `ch_${i + 1}`,
          i,
          ch.title || '',
          ch.description || '',
          ch.status || 'locked',
          JSON.stringify(ch.outline || []),
          JSON.stringify(ch.conversation || []),
          JSON.stringify(ch.quiz || null),
          JSON.stringify(ch.quizAnswers || []),
          JSON.stringify(ch.quizGrade || null)
        ]);
      }
    }

    await client.query('COMMIT');
    return project;
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Error saving project to Postgres:', error);
    throw error;
  } finally {
    client.release();
  }
}

// Delete research project
async function deleteProject(pool, id) {
  const client = await pool.connect();
  try {
    const result = await client.query('DELETE FROM research_projects WHERE id = $1', [id]);
    return result.rowCount > 0;
  } catch (error) {
    console.error('Error deleting project from Postgres:', error);
    throw error;
  } finally {
    client.release();
  }
}

// Clean model JSON outputs if wrapped in markdown formatting
function cleanJsonResponse(text) {
  let cleaned = text.trim();
  if (cleaned.startsWith('```')) {
    cleaned = cleaned.replace(/^```(json)?\s*/i, '');
    cleaned = cleaned.replace(/\s*```$/, '');
  }
  return cleaned.trim();
}

// Call Gemini API
async function callGemini(apiKey, systemInstruction, contents, expectJson = false) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.1-flash-lite:generateContent?key=${apiKey}`;

  const requestBody = {
    contents,
    systemInstruction: {
      parts: [{ text: systemInstruction }]
    }
  };

  if (expectJson) {
    requestBody.generationConfig = {
      responseMimeType: 'application/json'
    };
  }

  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(requestBody)
  });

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
    } catch (e) {
      console.error('Failed to parse Gemini JSON response. Text was:', responseText);
      throw new Error('LLM did not return valid JSON content');
    }
  }

  return responseText;
}

// Main Cloudflare Pages Request Handler
export async function onRequest(context) {
  const { request, env } = context;

  const headers = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
    'Content-Type': 'application/json',
  };

  if (request.method === 'OPTIONS') {
    return new Response('', { status: 200, headers });
  }

  if (request.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Method not allowed. Use POST.' }), {
      status: 405,
      headers,
    });
  }

  let pool;
  let dbClient;
  try {
    const bodyText = await request.text();
    const body = JSON.parse(bodyText);
    const { action, data } = body;

    // 1. Resolve API Key (from Cloudflare environment bindings)
    const geminiApiKey = env.GEMINI_API_KEY;

    // Check if key is available for actions that require Gemini
    const needsGemini = ['chat-refine', 'generate-curriculum', 'upgrade-curriculum', 'chat-learn', 'generate-quiz', 'grade-quiz'].includes(action);
    if (needsGemini && !geminiApiKey) {
      return new Response(JSON.stringify({
        error: 'Missing Gemini API Key',
        message: 'Gemini API Key is not set. Please add GEMINI_API_KEY to environment variables.'
      }), {
        status: 401,
        headers,
      });
    }

    // Initialize Postgres Connection (if configured)
    if (['get-projects', 'save-project', 'delete-project'].includes(action)) {
      if (!env.DATABASE_URL) {
        return new Response(JSON.stringify({
          error: 'Database not configured',
          message: 'DATABASE_URL environment variable is missing on the server. Project data cannot be persisted.',
        }), {
          status: 500,
          headers,
        });
      }
      dbClient = getClient(env);
      await dbClient.connect();
      pool = {
        connect: async () => ({
          query: (sql, params) => dbClient.query(sql, params),
          release: () => {}
        })
      };
      await initializeDatabase(pool);
    }

    // 2. Route actions
    switch (action) {
      // ================= DATA ACTIONS =================
      case 'get-projects': {
        const projects = await getProjects(pool);
        return new Response(JSON.stringify({ projects }), { status: 200, headers });
      }

      case 'save-project': {
        if (!data?.project) {
          return new Response(JSON.stringify({ error: 'Missing project data' }), { status: 400, headers });
        }
        const project = await saveProject(pool, data.project);
        return new Response(JSON.stringify({ project }), { status: 200, headers });
      }

      case 'delete-project': {
        if (!data?.id) {
          return new Response(JSON.stringify({ error: 'Missing project ID' }), { status: 400, headers });
        }
        const success = await deleteProject(pool, data.id);
        return new Response(JSON.stringify({ success }), { status: 200, headers });
      }

      // ================= AI ACTIONS =================
      case 'chat-refine': {
        const { topic, messages } = data;
        const systemInstruction = getChatRefinePrompt(topic);

        const contents = messages.map(msg => ({
          role: msg.sender === 'user' ? 'user' : 'model',
          parts: [{ text: msg.text }]
        }));

        const reply = await callGemini(geminiApiKey, systemInstruction, contents);
        return new Response(JSON.stringify({ reply }), { status: 200, headers });
      }

      case 'generate-curriculum': {
        const { topic, messages } = data;
        const systemInstruction = generateCurriculumPrompt;

        // Convert logs
        const contents = [
          {
            role: 'user',
            parts: [{ text: `Topic: ${topic}\n\nScoping conversation history:\n` + messages.map(m => `${m.sender}: ${m.text}`).join('\n') + `\n\nGenerate the curriculum JSON now.` }]
          }
        ];

        const curriculumResponse = await callGemini(geminiApiKey, systemInstruction, contents, true);
        return new Response(JSON.stringify({ curriculum: curriculumResponse.curriculum }), { status: 200, headers });
      }

      case 'upgrade-curriculum': {
        const { curriculum } = data;
        const systemInstruction = upgradeCurriculumPrompt;

        const contents = [
          {
            role: 'user',
            parts: [{ text: `Here is the legacy curriculum to upgrade:\n${JSON.stringify(curriculum, null, 2)}` }]
          }
        ];

        const upgradedResponse = await callGemini(geminiApiKey, systemInstruction, contents, true);
        return new Response(JSON.stringify({ curriculum: upgradedResponse.curriculum }), { status: 200, headers });
      }

      case 'chat-learn': {
        const { topic, subtopicTitle, outline, messages } = data;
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

        const chatResponse = await callGemini(geminiApiKey, systemInstruction, contents, true);
        return new Response(JSON.stringify({
          reply: chatResponse.reply,
          completedModules: chatResponse.completedModules || []
        }), { status: 200, headers });
      }

      case 'generate-quiz': {
        const { subtopicTitle, outline, count = 5 } = data;
        const formattedOutline = Array.isArray(outline)
          ? outline.map((item, i) => {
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

        const quizResponse = await callGemini(geminiApiKey, systemInstruction, contents, true);
        return new Response(JSON.stringify({ questions: quizResponse.questions }), { status: 200, headers });
      }

      case 'grade-quiz': {
        const { subtopicTitle, outline, questions, answers } = data;
        const formattedOutline = Array.isArray(outline)
          ? outline.map((item, i) => {
              if (typeof item === 'object' && item !== null) {
                return `- Module: ${item.module}\n  Core Concepts expected to be known: ${(item.coreConcepts || []).join(', ')}`;
              }
              return `- Concept: ${item}`;
            }).join('\n')
          : '';

        const systemInstruction = getGradeQuizPrompt(subtopicTitle, formattedOutline);

        // Format evaluation inputs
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

        const gradeReport = await callGemini(geminiApiKey, systemInstruction, contents, true);
        
        if (gradeReport && Array.isArray(gradeReport.feedback)) {
          const correctCount = gradeReport.feedback.filter(q => q.correct === true).length;
          const totalQuestions = questions.length || 5;
          gradeReport.score = correctCount;
          gradeReport.passed = correctCount >= Math.ceil(totalQuestions * 0.6);
        }

        return new Response(JSON.stringify({ gradeReport }), { status: 200, headers });
      }

      default:
        return new Response(JSON.stringify({ error: `Unknown action: ${action}` }), { status: 400, headers });
    }
  } catch (error) {
    console.error('API execution failed:', error);
    return new Response(JSON.stringify({
      error: 'Server error',
      message: error.message,
    }), {
      status: 500,
      headers,
    });
  } finally {
    if (dbClient) {
      await dbClient.end().catch(() => {});
    }
  }
}
