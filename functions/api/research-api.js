import { handleOnRequest } from './_api-utils.js';
import {
  researchChatRefine,
  researchGenerateCurriculum,
  researchUpgradeCurriculum,
  researchChatLearn,
  researchGenerateQuiz,
  researchGradeQuiz
} from '../gemini-utils.js';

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

async function handleGetProjects(body, env, pool, headers) {
  const projects = await getProjects(pool);
  return new Response(JSON.stringify({ projects }), { status: 200, headers });
}

async function handleSaveProject(body, env, pool, headers) {
  const { data } = body;
  if (!data?.project) {
    return new Response(JSON.stringify({ error: 'Missing project data' }), { status: 400, headers });
  }
  const project = await saveProject(pool, data.project);
  return new Response(JSON.stringify({ project }), { status: 200, headers });
}

async function handleDeleteProject(body, env, pool, headers) {
  const { data } = body;
  if (!data?.id) {
    return new Response(JSON.stringify({ error: 'Missing project ID' }), { status: 400, headers });
  }
  const success = await deleteProject(pool, data.id);
  return new Response(JSON.stringify({ success }), { status: 200, headers });
}

async function handleChatRefine(body, env, pool, headers) {
  const { data } = body;
  const { topic, messages } = data || {};
  const reply = await researchChatRefine(env, topic, messages);
  return new Response(JSON.stringify({ reply }), { status: 200, headers });
}

async function handleGenerateCurriculum(body, env, pool, headers) {
  const { data } = body;
  const { topic, messages } = data || {};
  const curriculum = await researchGenerateCurriculum(env, topic, messages);
  return new Response(JSON.stringify({ curriculum }), { status: 200, headers });
}

async function handleUpgradeCurriculum(body, env, pool, headers) {
  const { data } = body;
  const { curriculum } = data || {};
  const upgradedCurriculum = await researchUpgradeCurriculum(env, curriculum);
  return new Response(JSON.stringify({ curriculum: upgradedCurriculum }), { status: 200, headers });
}

async function handleChatLearn(body, env, pool, headers) {
  const { data } = body;
  const { topic, subtopicTitle, outline, messages } = data || {};
  const { reply, completedModules } = await researchChatLearn(env, topic, subtopicTitle, outline, messages);
  return new Response(JSON.stringify({
    reply,
    completedModules
  }), { status: 200, headers });
}

async function handleGenerateQuiz(body, env, pool, headers) {
  const { data } = body;
  const { subtopicTitle, outline, count = 5 } = data || {};
  const questions = await researchGenerateQuiz(env, subtopicTitle, outline, count);
  return new Response(JSON.stringify({ questions }), { status: 200, headers });
}

async function handleGradeQuiz(body, env, pool, headers) {
  const { data } = body;
  const { subtopicTitle, outline, questions, answers } = data || {};
  const gradeReport = await researchGradeQuiz(env, subtopicTitle, outline, questions, answers);
  return new Response(JSON.stringify({ gradeReport }), { status: 200, headers });
}

export async function onRequest(context) {
  return handleOnRequest(context, {
    postActions: {
      'get-projects': handleGetProjects,
      'save-project': handleSaveProject,
      'delete-project': handleDeleteProject,
      'chat-refine': handleChatRefine,
      'generate-curriculum': handleGenerateCurriculum,
      'upgrade-curriculum': handleUpgradeCurriculum,
      'chat-learn': handleChatLearn,
      'generate-quiz': handleGenerateQuiz,
      'grade-quiz': handleGradeQuiz
    }
  });
}
