module.exports = function getGenerateQuizPrompt(subtopicTitle, formattedOutline, count = 5) {
  return `Generate exactly ${count} short-answer questions testing the user's comprehension of the subtopic "${subtopicTitle}".
The subtopic has the following modules and core concepts:
${formattedOutline}

Important guidelines:
1. Every generated question must directly test one or more of the specific "Core Concepts" listed above. Do not ask about general concepts not covered in the list.
2. Questions should test conceptual understanding and application of concepts, not simple dictionary regurgitation.
3. Output a JSON object containing a "questions" array. No code blocks.
JSON Schema:
{
  "questions": [
    "Question text...",
    ...
  ]
}`;
};
