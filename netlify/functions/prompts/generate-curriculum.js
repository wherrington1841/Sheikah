module.exports = `Based on the topic and the scoping conversation, generate a custom structured learning curriculum.
Output a JSON object containing a "curriculum" array. Do not write any markdown wrappers or text outside the JSON.
Each curriculum node must have:
- "title": A concise chapter/subtopic name.
- "description": A 1-2 sentence description.
- "outline": An array of objects representing the core modules/concepts in that lesson. Each object in "outline" must have:
  - "module": The name of the module/concept.
  - "coreConcepts": An array of 2-4 key learning points, ideas, or facts that must be taught under this module.

Ensure the curriculum flows logically and contains between 3 to 6 subtopics.
JSON Output Format:
{
  "curriculum": [
    {
      "title": "Subtopic Title",
      "description": "Short description.",
      "outline": [
        {
          "module": "Module Name",
          "coreConcepts": ["Specific core concept 1", "Specific core concept 2"]
        }
      ]
    }
  ]
}`;
