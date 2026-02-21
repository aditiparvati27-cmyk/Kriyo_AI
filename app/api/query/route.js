import { NextResponse } from 'next/server';
import { convertToSOQL } from '@/lib/gemini';
import { executeSFQuery, describeSFObject } from '@/lib/salesforce';

// Detect which Salesforce object the user is asking about
function detectObject(query) {
    const q = query.toLowerCase();
    if (q.includes('opportunit') || q.includes('deal') || q.includes('pipeline')) return 'Opportunity';
    if (q.includes('account') || q.includes('company') || q.includes('compan')) return 'Account';
    if (q.includes('contact')) return 'Contact';
    if (q.includes('task') || q.includes('activit')) return 'Task';
    if (q.includes('event') || q.includes('meeting') || q.includes('calendar')) return 'Event';
    return 'Lead'; // Default
}

export async function POST(request) {
    try {
        const { query } = await request.json();

        if (!query || query.trim().length === 0) {
            return NextResponse.json({ error: 'Query is required' }, { status: 400 });
        }

        // 1. Auto-detect object from question
        const object = detectObject(query);

        // 2. Get schema for context
        const schema = await describeSFObject(object);

        // 3. Convert NL to SOQL via Gemini
        const soql = await convertToSOQL(query, schema);

        // 4. Execute via Salesforce
        const results = await executeSFQuery(soql);

        return NextResponse.json({
            soql,
            results: results.records,
            count: results.totalSize,
            object,
        });
    } catch (error) {
        console.error('Query error:', error);
        return NextResponse.json(
            { error: error.message || 'An unexpected error occurred' },
            { status: 500 }
        );
    }
}
