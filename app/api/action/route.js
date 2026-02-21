import { NextResponse } from 'next/server';
import { bulkUpdateRecords } from '@/lib/salesforce';
import { draftFollowUpEmails, summarizeResults } from '@/lib/gemini';

export async function POST(request) {
    try {
        const { action, object = 'Lead', records, data } = await request.json();

        switch (action) {
            case 'bulk_update': {
                if (!records || records.length === 0) {
                    return NextResponse.json({ error: 'No records provided' }, { status: 400 });
                }
                const results = await bulkUpdateRecords(object, records);
                return NextResponse.json({ success: true, results });
            }

            case 'draft_emails': {
                if (!records || records.length === 0) {
                    return NextResponse.json({ error: 'No records provided' }, { status: 400 });
                }
                const emails = await draftFollowUpEmails(records);
                return NextResponse.json({ success: true, emails });
            }

            case 'summarize': {
                if (!data || data.length === 0) {
                    return NextResponse.json({ error: 'No data provided' }, { status: 400 });
                }
                const summary = await summarizeResults(data);
                return NextResponse.json({ success: true, summary });
            }

            default:
                return NextResponse.json({ error: `Unknown action: ${action}` }, { status: 400 });
        }
    } catch (error) {
        console.error('Action error:', error);
        return NextResponse.json(
            { error: error.message || 'Action failed' },
            { status: 500 }
        );
    }
}
