/**
 * Gemini Client — Email Drafts & Result Summarization
 * 
 * PRD Section 6.1: Uses Gemini for fast bulk content generation.
 * Current implementation: gemma-3-27b-it (swap to gemini-2.5-flash
 * when API quota resets by changing model name below).
 */

import { GoogleGenerativeAI } from '@google/generative-ai';
import { EMAIL_DRAFT_PROMPT, SUMMARIZE_PROMPT } from './prompts';

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
const model = genAI.getGenerativeModel({ model: 'gemma-3-27b-it' });

/**
 * Draft personalized follow-up emails for selected leads.
 * Returns JSON array: [{ leadId, firstName, emailSubject, emailBody }]
 */
export async function draftFollowUpEmails(leads) {
    try {
        const prompt = EMAIL_DRAFT_PROMPT.replace('{LEADS}', JSON.stringify(leads));
        const result = await model.generateContent(prompt);
        const text = result.response.text();
        return JSON.parse(text.replace(/```json|```/g, '').trim());
    } catch (error) {
        console.warn('Gemini email drafting failed:', error.message?.substring(0, 60));
        // Fallback: generate template emails
        return leads.map(lead => ({
            leadId: lead.Id,
            firstName: lead.FirstName || lead.Name || 'there',
            emailSubject: `Quick follow-up — ${lead.Company || 'your inquiry'}`,
            emailBody: `Hi ${lead.FirstName || 'there'},\n\nI wanted to reach out and see if you have any questions about what we discussed. I'd love to help you find the right solution.\n\nWould you be available for a quick call this week?\n\nBest regards`,
        }));
    }
}

/**
 * Summarize query results with actionable insights.
 * Returns JSON: { summary, insights: [], nextQuery }
 */
export async function summarizeResults(data) {
    try {
        const prompt = SUMMARIZE_PROMPT.replace('{DATA}', JSON.stringify(data));
        const result = await model.generateContent(prompt);
        const text = result.response.text();
        return JSON.parse(text.replace(/```json|```/g, '').trim());
    } catch (error) {
        console.warn('Gemini summarization failed:', error.message?.substring(0, 60));
        const count = Array.isArray(data) ? data.length : 0;
        return {
            summary: `Query returned ${count} records. Review the data above for details.`,
            insights: [
                `${count} records matched your criteria`,
                count > 10 ? 'Consider narrowing your query for more specific results' : 'Small result set — you may want to broaden your search',
            ],
            nextQuery: 'Show me all leads from this month',
        };
    }
}
