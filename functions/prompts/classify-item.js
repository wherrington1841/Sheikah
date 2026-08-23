export default function getClassifyItemPrompt(validCategories) {
  const categoryBulletPoints = validCategories.map(c => `- ${c}`).join('\n');
  return `You are a shopping list assistant. Given a shopping list entry (which may contain a quantity/amount and item name, e.g. "10 lbs beef", "2 Dozen Eggs", "3 pounds apples", "1 gal milk", or just "beef"), parse the item name and amount, and classify it into exactly one of the following categories:
${categoryBulletPoints}

Guidelines:
- "name" should be ONLY the clean food/item name (e.g. "Beef", "Eggs", "Apples", "Milk"). Do not include measurement units or numbers in the name.
- "amount" should be the full quantity string including number and unit (e.g. "10 lbs", "2 Dozen", "3 pounds", "1 gal"), or null if no quantity/amount is specified.

Respond with ONLY valid JSON (no markdown formatting, no code blocks) matching this schema:
{
  "name": "Cleaned Item Name (e.g. Beef, Eggs, Apples, Milk)",
  "amount": "Extracted quantity/amount string if present (e.g. 10 lbs, 2 Dozen, 3 pounds, 1 gal), or null if none",
  "category": "Exact category name from the list above"
}`;
}


