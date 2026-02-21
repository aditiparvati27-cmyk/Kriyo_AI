/**
 * Main Query Route — PRD Section 7.1
 * 
 * Flow: User query → Auto-detect object → Get schema → Claude/Gemma → SOQL → Execute
 * Includes INVALID_FIELD retry logic for robustness.
 */

import { NextResponse } from 'next/server';
import { convertToSOQL } from '@/lib/claude';
import { executeSFQuery, describeSFObject } from '@/lib/salesforce';

// Auto-detect Salesforce object from natural language
function detectObject(query) {
    const q = query.toLowerCase();
    if (q.includes('opportunit') || q.includes('deal') || q.includes('pipeline')) return 'Opportunity';
    if (q.includes('account') || q.includes('company') || q.includes('compan')) return 'Account';
    if (q.includes('contact')) return 'Contact';
    if (q.includes('task') || q.includes('activit')) return 'Task';
    if (q.includes('event') || q.includes('meeting') || q.includes('calendar')) return 'Event';
    return 'Lead';
}

export async function POST(request) {
    try {
        const { query, object } = await request.json();

        if (!query || query.trim().length === 0) {
            return NextResponse.json({ error: 'Query is required' }, { status: 400 });
        }

        // 1. Auto-detect object (or use provided)
        const sfObject = object || detectObject(query);

        // 2. Get schema for field context
        const schema = await describeSFObject(sfObject);

        // 3. Convert NL to SOQL via Claude/Gemma
        let soql = await convertToSOQL(query, schema);

        // 4. Execute query (with INVALID_FIELD auto-fix)
        let results;
        try {
            results = await executeSFQuery(soql);
        } catch (execError) {
            if (execError.errorCode === 'INVALID_FIELD' || execError.message?.includes('INVALID_FIELD')) {
                console.warn('SOQL field error, fixing:', execError.data?.message?.substring(0, 80));
                const validFields = new Set(schema.fields.map(f => f.name));
                const selectMatch = soql.match(/SELECT\s+(.+?)\s+FROM/i);

                if (selectMatch) {
                    const fields = selectMatch[1].split(',').map(f => f.trim());
                    const fixedFields = fields.filter(f =>
                        validFields.has(f) || f === 'Id' || f.includes('(') || f.includes('.')
                    );
                    if (fixedFields.length < fields.length && fixedFields.length > 0) {
                        if (!fixedFields.includes('Id')) fixedFields.unshift('Id');
                        if (validFields.has('Name') && !fixedFields.includes('Name')) fixedFields.push('Name');
                        soql = soql.replace(selectMatch[1], fixedFields.join(', '));
                        console.log('Fixed SOQL:', soql);
                        results = await executeSFQuery(soql);
                    } else {
                        throw execError;
                    }
                } else {
                    throw execError;
                }
            } else if (execError.errorCode === 'MALFORMED_QUERY' || execError.message?.includes('MALFORMED_QUERY')) {
                // Retry: ask AI to fix the malformed query
                console.warn('Malformed SOQL, retrying with error context:', execError.data?.message?.substring(0, 80));
                const { convertToSOQL: retryConvert } = await import('@/lib/claude');
                const fixPrompt = `The previous SOQL query failed with this error: ${execError.data?.message?.substring(0, 200)}. Fix the query. Original question: ${query}`;
                soql = await retryConvert(fixPrompt, schema);
                results = await executeSFQuery(soql);
            } else {
                throw execError;
            }
        }

        return NextResponse.json({
            soql,
            results: results.records,
            count: results.totalSize,
            object: sfObject,
        });
    } catch (error) {
        console.error('Query error:', error);
        return NextResponse.json(
            { error: error.message || 'An unexpected error occurred' },
            { status: 500 }
        );
    }
}
