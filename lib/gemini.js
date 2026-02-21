import { GoogleGenerativeAI } from '@google/generative-ai';
import { SOQL_SYSTEM_PROMPT, EMAIL_DRAFT_PROMPT, SUMMARIZE_PROMPT } from './prompts';

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
const model = genAI.getGenerativeModel({ model: 'gemini-2.0-flash' });

export async function convertToSOQL(userQuery, schemaContext) {
    const prompt = SOQL_SYSTEM_PROMPT
        .replace('{SCHEMA}', JSON.stringify(schemaContext))
        .replace('{QUESTION}', userQuery);

    const result = await model.generateContent(prompt);
    const text = result.response.text().trim();
    // Clean any backticks or markdown formatting the model might return
    return text.replace(/```sql\n?|```soql\n?|```\n?/g, '').trim();
}

export async function draftFollowUpEmails(leads) {
    const prompt = EMAIL_DRAFT_PROMPT.replace('{LEADS}', JSON.stringify(leads));
    const result = await model.generateContent(prompt);
    const text = result.response.text();
    return JSON.parse(text.replace(/```json|```/g, '').trim());
}

export async function summarizeResults(data) {
    const prompt = SUMMARIZE_PROMPT.replace('{DATA}', JSON.stringify(data));
    const result = await model.generateContent(prompt);
    const text = result.response.text();
    return JSON.parse(text.replace(/```json|```/g, '').trim());
}
