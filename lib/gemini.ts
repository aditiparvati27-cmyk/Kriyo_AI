/**
 * Gemini Client — Email Drafts & Result Summarization
 *
 * PRD Section 6.1: Uses Gemini for fast bulk content generation.
 * Current implementation: gemma-3-27b-it (swap to gemini-2.5-flash
 * when API quota resets by changing model name below).
 */

import { GoogleGenerativeAI } from '@google/generative-ai';
import { EMAIL_DRAFT_PROMPT, SUMMARIZE_PROMPT, ANOMALY_PROMPT, buildPrompt } from './prompts';
import type { SalesforceRecord, EmailDraft, AISummary, AnomalyResult } from '@/types';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const genAI: any = new GoogleGenerativeAI(process.env.GEMINI_API_KEY || '');
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const model: any = genAI.getGenerativeModel({ model: 'gemma-3-27b-it' });

/**
 * Draft personalized follow-up emails for selected leads.
 * Returns JSON array: [{ leadId, firstName, emailSubject, emailBody }]
 */
export async function draftFollowUpEmails(leads: SalesforceRecord[]): Promise<EmailDraft[]> {
  try {
    const prompt = buildPrompt(EMAIL_DRAFT_PROMPT, { LEADS_DATA: leads });
    const result = await model.generateContent(prompt);
    const text = result.response.text();
    return JSON.parse(text.replace(/```json|```/g, '').trim()) as EmailDraft[];
  } catch (err) {
    console.warn(
      'Gemini email drafting failed:',
      err instanceof Error ? err.message?.substring(0, 60) : String(err)
    );
    return leads.map((lead) => ({
      leadId: String(lead.Id),
      firstName: String(lead.FirstName || lead.Name || 'there'),
      emailSubject: `Quick follow-up — ${lead.Company || 'your inquiry'}`,
      emailBody: `Hi ${lead.FirstName || 'there'},\n\nI wanted to reach out and see if you have any questions about what we discussed. I'd love to help you find the right solution.\n\nWould you be available for a quick call this week?\n\nBest regards`,
    }));
  }
}

/**
 * Summarize query results with actionable insights.
 * Returns JSON: { summary, keyNumber, insights, redFlags, nextQuery, suggestedAction }
 */
export async function summarizeResults(data: SalesforceRecord[]): Promise<AISummary> {
  try {
    const prompt = buildPrompt(SUMMARIZE_PROMPT, { RESULTS_DATA: data });
    const result = await model.generateContent(prompt);
    const text = result.response.text();
    return JSON.parse(text.replace(/```json|```/g, '').trim()) as AISummary;
  } catch (err) {
    console.warn(
      'Gemini summarization failed:',
      err instanceof Error ? err.message?.substring(0, 60) : String(err)
    );
    const count = Array.isArray(data) ? data.length : 0;
    return {
      summary: `Query returned ${count} records. Review the data above for details.`,
      keyNumber: `${count} records`,
      insights: [
        `${count} records matched your criteria`,
        count > 10
          ? 'Consider narrowing your query for more specific results'
          : 'Small result set — you may want to broaden your search',
      ],
      redFlags: [],
      nextQuery: 'Show me all leads from this month',
      suggestedAction: 'Review the results and take action on high-priority items.',
    };
  }
}

/**
 * Detect anomalies in query results.
 * Returns JSON: { hasAnomalies, anomalies: [...] }
 */
export async function detectAnomalies(records: SalesforceRecord[]): Promise<AnomalyResult> {
  try {
    const prompt = buildPrompt(ANOMALY_PROMPT, { RECORDS_DATA: records });
    const result = await model.generateContent(prompt);
    const text = result.response.text();
    return JSON.parse(text.replace(/```json|```/g, '').trim()) as AnomalyResult;
  } catch (err) {
    console.warn(
      'Anomaly detection failed:',
      err instanceof Error ? err.message?.substring(0, 60) : String(err)
    );
    return { hasAnomalies: false };
  }
}
