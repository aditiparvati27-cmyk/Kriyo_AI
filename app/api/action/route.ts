import { NextResponse } from 'next/server';
import { bulkUpdateRecords } from '@/lib/salesforce';
import { draftFollowUpEmails, summarizeResults } from '@/lib/gemini';
import type { SalesforceRecord, EmailDraft, AISummary } from '@/types';

type ActionType = 'bulk_update' | 'draft_emails' | 'summarize';

interface ActionRequestBody {
  action: ActionType;
  object?: string;
  records?: SalesforceRecord[];
  data?: SalesforceRecord[];
}

interface BulkUpdateResponse {
  success: true;
  results: unknown;
}

interface DraftEmailsResponse {
  success: true;
  emails: EmailDraft[];
}

interface SummarizeResponse {
  success: true;
  summary: AISummary;
}

interface ErrorResponse {
  error: string;
}

export async function POST(
  request: Request
): Promise<
  NextResponse<BulkUpdateResponse | DraftEmailsResponse | SummarizeResponse | ErrorResponse>
> {
  try {
    const { action, object = 'Lead', records, data } = (await request.json()) as ActionRequestBody;

    switch (action) {
      case 'bulk_update': {
        if (!records || records.length === 0) {
          return NextResponse.json({ error: 'No records provided' } as ErrorResponse, {
            status: 400,
          });
        }
        const results = await bulkUpdateRecords(object, records);
        return NextResponse.json({ success: true, results } as BulkUpdateResponse);
      }

      case 'draft_emails': {
        if (!records || records.length === 0) {
          return NextResponse.json({ error: 'No records provided' } as ErrorResponse, {
            status: 400,
          });
        }
        const emails = await draftFollowUpEmails(records);
        return NextResponse.json({ success: true, emails } as DraftEmailsResponse);
      }

      case 'summarize': {
        if (!data || data.length === 0) {
          return NextResponse.json({ error: 'No data provided' } as ErrorResponse, { status: 400 });
        }
        const summary = await summarizeResults(data);
        return NextResponse.json({ success: true, summary } as SummarizeResponse);
      }

      default:
        return NextResponse.json({ error: `Unknown action: ${action}` } as ErrorResponse, {
          status: 400,
        });
    }
  } catch (error) {
    console.error('Action error:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Action failed' } as ErrorResponse,
      { status: 500 }
    );
  }
}
