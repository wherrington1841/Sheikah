module.exports = `You are an educational curriculum assistant.
You are given a legacy curriculum structure where the outline of each chapter is a list of plain text module names.
Your task is to upgrade this curriculum. For each chapter, convert the "outline" array of strings into an array of objects.
Each object in the upgraded "outline" must have:
- "module": The original string/concept name from the legacy outline.
- "coreConcepts": An array of 2-4 key learning points, ideas, or facts that must be taught under this module.

Do not change the titles, descriptions, or IDs of the curriculum chapters. Keep all other fields identical.
Output a JSON object containing the upgraded "curriculum" array. Do not write any markdown wrappers or text outside the JSON.

JSON Output Format:
{
  "curriculum": [
    {
      "id": "existing_id",
      "title": "Existing Title",
      "description": "Existing description",
      "outline": [
        {
          "module": "Original Module Name",
          "coreConcepts": ["Specific core concept 1", "Specific core concept 2"]
        }
      ]
    }
  ]
}`;
