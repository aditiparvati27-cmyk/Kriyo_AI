import { GoogleGenerativeAI } from '@google/generative-ai';
import { SOQL_SYSTEM_PROMPT, EMAIL_DRAFT_PROMPT, SUMMARIZE_PROMPT } from './prompts';

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
const model = genAI.getGenerativeModel({ model: 'gemini-2.0-flash' });

// ─── Rule-based SOQL fallback when Gemini is unavailable ───
function fallbackSOQL(userQuery, schemaContext) {
    const q = userQuery.toLowerCase();
    const fields = schemaContext?.fields || [];

    // Pick useful display fields (max 8)
    const goodFields = fields
        .filter(f => ['string', 'email', 'phone', 'date', 'datetime', 'currency', 'double', 'boolean', 'picklist']
            .includes(f.type) && !f.name.endsWith('__c') || f.name === 'Id')
        .slice(0, 8)
        .map(f => f.name);

    // Always include Id
    if (!goodFields.includes('Id')) goodFields.unshift('Id');

    // Common field sets per object
    const objectName = schemaContext?.name || 'Lead';
    let selectFields;

    switch (objectName) {
        case 'Lead':
            selectFields = ['Id', 'FirstName', 'LastName', 'Email', 'Phone', 'Company', 'Status', 'LeadSource', 'CreatedDate'];
            break;
        case 'Contact':
            selectFields = ['Id', 'FirstName', 'LastName', 'Email', 'Phone', 'Account.Name', 'CreatedDate'];
            break;
        case 'Account':
            selectFields = ['Id', 'Name', 'Industry', 'Phone', 'Website', 'AnnualRevenue', 'CreatedDate'];
            break;
        case 'Opportunity':
            selectFields = ['Id', 'Name', 'StageName', 'Amount', 'CloseDate', 'Account.Name', 'CreatedDate'];
            break;
        default:
            selectFields = goodFields;
    }

    // Validate fields exist in schema
    const validFieldNames = new Set(fields.map(f => f.name));
    selectFields = selectFields.filter(f => validFieldNames.has(f) || f.includes('.'));
    if (selectFields.length === 0) selectFields = ['Id', 'Name'];

    let where = '';
    let orderBy = 'ORDER BY CreatedDate DESC';
    let limit = 'LIMIT 200';

    // Date filters
    if (q.includes('this week') || q.includes('from this week')) {
        where = 'WHERE CreatedDate = THIS_WEEK';
    } else if (q.includes('today')) {
        where = 'WHERE CreatedDate = TODAY';
    } else if (q.includes('this month')) {
        where = 'WHERE CreatedDate = THIS_MONTH';
    } else if (q.includes('last week')) {
        where = 'WHERE CreatedDate = LAST_WEEK';
    } else if (q.includes('last month')) {
        where = 'WHERE CreatedDate = LAST_MONTH';
    } else if (q.includes('last 7 days') || q.includes('past week')) {
        where = 'WHERE CreatedDate = LAST_N_DAYS:7';
    } else if (q.includes('last 30 days') || q.includes('past month')) {
        where = 'WHERE CreatedDate = LAST_N_DAYS:30';
    } else if (q.includes('last 90 days')) {
        where = 'WHERE CreatedDate = LAST_N_DAYS:90';
    }

    // Status/activity filters
    if (q.includes('no follow') || q.includes('no activity') || q.includes('inactive')) {
        const actWhere = 'LastActivityDate = NULL';
        where = where ? `${where} AND ${actWhere}` : `WHERE ${actWhere}`;
    }
    if (q.includes('open') && objectName === 'Opportunity') {
        const openWhere = "IsClosed = false";
        where = where ? `${where} AND ${openWhere}` : `WHERE ${openWhere}`;
    }
    if (q.includes('new') && objectName === 'Lead') {
        const newWhere = "Status = 'New'";
        where = where ? `${where} AND ${newWhere}` : `WHERE ${newWhere}`;
    }

    // Amount filters for Opportunities
    const amountMatch = q.match(/over \$?([\d,]+)/);
    if (amountMatch && objectName === 'Opportunity') {
        const amt = amountMatch[1].replace(/,/g, '');
        const amtWhere = `Amount > ${amt}`;
        where = where ? `${where} AND ${amtWhere}` : `WHERE ${amtWhere}`;
    }

    // Count queries
    if (q.includes('how many') || q.includes('count')) {
        return `SELECT COUNT(Id) cnt FROM ${objectName} ${where}`.trim();
    }

    // Limit overrides
    const limitMatch = q.match(/(?:top|first|limit)\s+(\d+)/i);
    if (limitMatch) {
        limit = `LIMIT ${limitMatch[1]}`;
    }

    return `SELECT ${selectFields.join(', ')} FROM ${objectName} ${where} ${orderBy} ${limit}`.replace(/\s+/g, ' ').trim();
}

function fallbackSummary(data) {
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

function fallbackEmails(leads) {
    return leads.map(lead => ({
        leadId: lead.Id,
        firstName: lead.FirstName || lead.Name || 'there',
        emailSubject: `Quick follow-up — ${lead.Company || 'your inquiry'}`,
        emailBody: `Hi ${lead.FirstName || 'there'},\n\nI wanted to reach out and see if you have any questions about what we discussed. I'd love to help you find the right solution.\n\nWould you be available for a quick call this week?\n\nBest regards`,
    }));
}

// ─── Public API (tries Gemini first, falls back to rules) ───

export async function convertToSOQL(userQuery, schemaContext) {
    try {
        const prompt = SOQL_SYSTEM_PROMPT
            .replace('{SCHEMA}', JSON.stringify(schemaContext))
            .replace('{QUESTION}', userQuery);
        const result = await model.generateContent(prompt);
        const text = result.response.text().trim();
        return text.replace(/```sql\n?|```soql\n?|```\n?/g, '').trim();
    } catch (error) {
        console.warn('Gemini unavailable, using SOQL fallback:', error.message?.substring(0, 60));
        return fallbackSOQL(userQuery, schemaContext);
    }
}

export async function draftFollowUpEmails(leads) {
    try {
        const prompt = EMAIL_DRAFT_PROMPT.replace('{LEADS}', JSON.stringify(leads));
        const result = await model.generateContent(prompt);
        const text = result.response.text();
        return JSON.parse(text.replace(/```json|```/g, '').trim());
    } catch (error) {
        console.warn('Gemini unavailable for emails, using fallback');
        return fallbackEmails(leads);
    }
}

export async function summarizeResults(data) {
    try {
        const prompt = SUMMARIZE_PROMPT.replace('{DATA}', JSON.stringify(data));
        const result = await model.generateContent(prompt);
        const text = result.response.text();
        return JSON.parse(text.replace(/```json|```/g, '').trim());
    } catch (error) {
        console.warn('Gemini unavailable for summary, using fallback');
        return fallbackSummary(data);
    }
}
