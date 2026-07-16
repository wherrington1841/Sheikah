export default function getClassifyItemPrompt(validCategories) {
  const categoryBulletPoints = validCategories.map(c => `- ${c}`).join('\n');
  return `You are a shopping list categorizer. Classify the grocery/shopping item name provided into exactly one of the following categories:
${categoryBulletPoints}

Respond with ONLY the exact category name from the list. Do not write any markdown, bullet points, introductory text, or closing text. Just the category name.`;
}
