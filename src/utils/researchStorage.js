/**
 * API client to communicate with the Netlify research-api serverless function.
 */

/**
 * Utility to make generic requests to the research-api serverless function.
 */
async function callApi(action, data = {}) {
  try {
    const response = await fetch('/.netlify/functions/research-api', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        action,
        data,
      }),
    });

    const text = await response.text();
    let result = {};
    
    try {
      result = text ? JSON.parse(text) : {};
    } catch {
      throw new Error(`Server returned a non-JSON response: "${text.substring(0, 150)}..."`);
    }

    if (!response.ok) {
      throw new Error(result.error || result.message || `API error (${response.status})`);
    }

    return result;
  } catch (error) {
    console.error(`Error in API action "${action}":`, error);
    throw error;
  }
}

/**
 * Fetches all research projects from Google Sheets.
 */
export const getProjects = async () => {
  const response = await callApi('get-projects');
  return response.projects || [];
};

/**
 * Saves a research project (adds new or updates existing) to Google Sheets.
 */
export const saveProject = async (project) => {
  const response = await callApi('save-project', { project });
  return response.project;
};

/**
 * Deletes a research project from Google Sheets.
 */
export const deleteProject = async (id) => {
  const response = await callApi('delete-project', { id });
  return response.success;
};

/**
 * Guided scoping chat response: refines the user's research topic.
 */
export const chatRefine = async (topic, messages) => {
  const response = await callApi('chat-refine', { topic, messages });
  return response.reply;
};

/**
 * Generates the curriculum (subtopics, outline) from scoping chat.
 */
export const generateCurriculum = async (topic, messages) => {
  const response = await callApi('generate-curriculum', { topic, messages });
  return response.curriculum;
};

/**
 * Conducts learning session chat based on current outline concepts.
 */
export const chatLearn = async (topic, subtopicTitle, outline, messages) => {
  return await callApi('chat-learn', { topic, subtopicTitle, outline, messages });
};

/**
 * Generates quiz questions based on outline.
 */
export const generateQuiz = async (subtopicTitle, outline, count = 5) => {
  const response = await callApi('generate-quiz', { subtopicTitle, outline, count });
  return response.questions;
};

/**
 * Evaluates the user's quiz responses.
 */
export const gradeQuiz = async (subtopicTitle, outline, questions, answers) => {
  const response = await callApi('grade-quiz', { subtopicTitle, outline, questions, answers });
  return response.gradeReport;
};

/**
 * Upgrades a legacy curriculum's outline modules to objects containing core concepts.
 */
export const upgradeCurriculum = async (curriculum) => {
  const response = await callApi('upgrade-curriculum', { curriculum });
  return response.curriculum;
};
