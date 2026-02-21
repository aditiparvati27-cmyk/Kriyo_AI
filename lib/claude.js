/**
 * Claude API Client — NL to SOQL Conversion
 * 
 * PRD Section 5.2: Uses Claude for high-accuracy structured query generation.
 * Current implementation: gemma-3-27b-it via Google AI (drop-in swap to Claude
 * by adding ANTHROPIC_API_KEY and uncommenting the Anthropic client below).
 */

import { GoogleGenerativeAI } from '@google/generative-ai';
import { SOQL_SYSTEM_PROMPT } from './prompts';

// ─── Model setup (gemma-3-27b-it as Claude stand-in) ───
const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
const model = genAI.getGenerativeModel({ model: 'gemma-3-27b-it' });

// ─── Uncomment below to switch to Claude Opus 4.5 ───
// import Anthropic from '@anthropic-ai/sdk';
// const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

/**
 * Convert a natural language question into a valid SOQL query.
 * Uses the object schema for field name accuracy.
 */
export async function convertToSOQL(userQuery, schemaContext) {
    const objectName = schemaContext?.name || 'Lead';

    // Build field list for prompt (only real field names)
    const fieldList = schemaContext?.fields
        ?.filter(f => f.createable || f.name === 'Id')
        ?.map(f => `${f.name} (${f.label}, ${f.type})`)
        ?.join(', ') || '';

    const prompt = SOQL_SYSTEM_PROMPT
        .replace('{SCHEMA}', fieldList)
        .replace('{QUESTION}', userQuery)
        .replace('{OBJECT}', objectName);

    // ─── Claude path (uncomment when ANTHROPIC_API_KEY available) ───
    // const response = await client.messages.create({
    //     model: 'claude-opus-4-5',
    //     max_tokens: 500,
    //     messages: [{ role: 'user', content: prompt }]
    // });
    // return response.content[0].text.trim();

    // ─── Gemma path (current) ───
    const result = await model.generateContent(prompt);
    const text = result.response.text().trim();
    // Strip any markdown formatting the model might add
    return text.replace(/```sql\n?|```soql\n?|```\n?/g, '').trim();
}
