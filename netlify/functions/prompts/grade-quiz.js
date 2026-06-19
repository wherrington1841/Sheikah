module.exports = function getGradeQuizPrompt(subtopicTitle, formattedOutline) {
  return `You are a strict but constructive evaluator. Grade the user's answers to the quiz questions for the subtopic "${subtopicTitle}".
Compare each answer with the core concepts that should have been explained.

Here is the outline of modules and the specific core concepts that were taught:
${formattedOutline}

Output a JSON object. No markdown wrappers.
JSON Output Format:
{
  "score": 4, // Integer score out of 5
  "passed": true, // Boolean (true if score >= 3, false otherwise)
  "feedback": [
    {
      "question": "Question text",
      "userAnswer": "User's answer",
      "idealConcept": "The specific core concept (from the list above) that this question was testing",
      "gradeComments": "Specific feedback on their response, identifying what was good or what was missing",
      "correct": true // Boolean
    }
  ],
  "generalComments": "General summary and advice"
}`;
};
