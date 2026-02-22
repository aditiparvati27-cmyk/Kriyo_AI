/**
 * Main Query Route — PRD v2.1
 *
 * Full pipeline:
 * 1. Load/bootstrap schema from cache
 * 2. Build targeted schema context
 * 3. Classify intent
 * 4. Answer schema questions directly (no SF query)
 * 5. Single-step: generate SOQL, execute, return
 * 6. Multi-step: generate Query Plan, execute, stitch, return
 */

import { NextResponse } from 'next/server';
import { getOrgSchema } from '@/lib/schema';
import { buildSchemaContext, answerSchemaQuestion } from '@/lib/schema-context';
import { classifyIntent } from '@/lib/intent';
import { generateSOQL, generateQueryPlan, convertToSOQL } from '@/lib/claude';
import { executeQueryPlan } from '@/lib/query-engine';
import { stitchResults } from '@/lib/stitch';
import { selectDisplayColumns } from '@/lib/column-selector';
import { executeSFQuery, describeSFObject, getConnection } from '@/lib/salesforce';

export async function POST(request) {
    try {
        const { query, object } = await request.json();

        if (!query || query.trim().length === 0) {
            return NextResponse.json({ error: 'Query is required' }, { status: 400 });
        }

        // Step 1: Get active SF connection
        const sfConn = await getConnection();

        // Step 2: Load/bootstrap org schema
        let schemaMap = null;
        let graph = null;
        
        try {
            const orgSchema = await getOrgSchema(sfConn);
            schemaMap = orgSchema.schemaMap;
            graph = orgSchema.graph;
        } catch (schemaErr) {
            console.warn('Schema bootstrap failed, falling back to single-object describe:', schemaErr.message);
        }

        // Step 3: Build targeted schema context for this query
        let schemaContext = null;
        if (schemaMap && graph) {
            schemaContext = await buildSchemaContext(query, schemaMap, graph);
        } else {
            // Fallback: describe just the detected object
            const sfObject = object || detectObject(query);
            const singleSchema = await describeSFObject(sfObject);
            schemaContext = { [sfObject]: singleSchema };
        }

        // Step 4: Classify intent
        const intent = await classifyIntent(query, schemaContext);

        // Step 4a: Schema question — no Salesforce query needed
        if (intent.type === 'schema-question' && schemaMap) {
            const answer = answerSchemaQuestion(query, schemaMap, graph);
            return NextResponse.json({
                mode: 'schema-info',
                displayMode: 'schema-info',
                answer,
                naturalSummary: `Schema information from your Salesforce org`,
                soqlLog: [],
                count: 0,
            });
        }

        // Step 5: Execute based on query structure
        if (intent.queryStructure === 'multi-step' && schemaMap) {
            // Multi-step: generate Query Plan, execute, stitch
            try {
                const plan = await generateQueryPlan(query, schemaContext, graph, intent);

                // If plan has a fallback SOQL (plan generation failed), use single-step
                if (plan._fallbackSoql) {
                    return await executeSingleStep(plan._fallbackSoql, query, intent, sfConn);
                }

                const { stepResults, soqlLog } = await executeQueryPlan(plan, sfConn);
                const stitched = stitchResults(plan, stepResults);

                const allRecords = stitched[0]?.records || [];
                const columns = selectDisplayColumns(allRecords, query, intent);

                return NextResponse.json({
                    mode: 'multi-step',
                    displayMode: plan.displayMode || intent.displayMode || 'table',
                    plan,
                    soqlLog,
                    results: stitched,
                    records: allRecords,
                    count: allRecords.length,
                    columns,
                    naturalSummary: plan.naturalSummary || `Results for: ${query}`,
                });
            } catch (multiErr) {
                console.warn('Multi-step failed, falling back to single-step:', multiErr.message);
                // Fall through to single-step
                intent.queryStructure = 'single-step';
            }
        }

        // Step 5b: Single-step query
        const sfObject = object || detectObject(query);

        // Get or use existing single-object schema
        let schema = null;
        if (schemaMap && schemaMap[sfObject]) {
            schema = schemaMap[sfObject];
            schema.name = sfObject;
        } else {
            schema = await describeSFObject(sfObject);
        }

        let soql;
        try {
            soql = await generateSOQL(query, schemaContext || schema, intent);
        } catch (aiErr) {
            // Last resort: use legacy convertToSOQL
            console.warn('generateSOQL failed, using legacy convertToSOQL:', aiErr.message);
            soql = await convertToSOQL(query, schema);
        }

        let results;
        try {
            results = await executeSFQuery(soql);
        } catch (execError) {
            // INVALID_FIELD: strip bad fields and retry
            if (execError.errorCode === 'INVALID_FIELD' || execError.message?.includes('INVALID_FIELD')) {
                console.warn('SOQL field error, auto-fixing:', execError.message?.substring(0, 80));
                const validFields = new Set((schema.fields || []).map(f => f.name));
                const selectMatch = soql.match(/SELECT\s+(.+?)\s+FROM/i);

                if (selectMatch) {
                    const fields = selectMatch[1].split(',').map(f => f.trim());
                    const fixedFields = fields.filter(f =>
                        validFields.has(f) || f === 'Id' || f.includes('(') || f.includes('.')
                    );
                    if (fixedFields.length > 0) {
                        if (!fixedFields.includes('Id')) fixedFields.unshift('Id');
                        if (validFields.has('Name') && !fixedFields.includes('Name')) fixedFields.push('Name');
                        soql = soql.replace(selectMatch[1], fixedFields.join(', '));
                        results = await executeSFQuery(soql);
                    } else {
                        throw execError;
                    }
                } else {
                    throw execError;
                }
            } else if (execError.errorCode === 'MALFORMED_QUERY' || execError.message?.includes('MALFORMED_QUERY') || execError.message?.includes('unexpected token') || execError.message?.includes('JOIN')) {
                // Generate a hardcoded simple fallback SOQL based on object + basic filters
                console.warn('Malformed SOQL, generating simple fallback for:', sfObject);
                const fallbackFields = getFallbackFields(sfObject);
                soql = `SELECT ${fallbackFields} FROM ${sfObject} ORDER BY CreatedDate DESC LIMIT 200`;
                results = await executeSFQuery(soql);
            } else {
                throw execError;
            }
        }

        const columns = selectDisplayColumns(results.records, query, intent);

        return NextResponse.json({
            mode: 'single-step',
            displayMode: intent.displayMode || 'table',
            soql,
            soqlLog: [{ stepName: 'Query', soql }],
            results: [{ stepName: 'Results', records: results.records, mode: 'flat' }],
            records: results.records,
            count: results.totalSize,
            object: sfObject,
            columns,
            naturalSummary: generateNaturalSummary(intent, results.totalSize, query),
        });

    } catch (error) {
        console.error('Query route error:', error);
        return NextResponse.json(
            { error: error.message || 'An unexpected error occurred' },
            { status: 500 }
        );
    }
}

/**
 * Execute a single-step query with a known SOQL string.
 */
async function executeSingleStep(soql, query, intent, sfConn) {
    const results = await executeSFQuery(soql);
    const columns = selectDisplayColumns(results.records, query, intent);

    return NextResponse.json({
        mode: 'single-step',
        displayMode: intent.displayMode || 'table',
        soql,
        soqlLog: [{ stepName: 'Query', soql }],
        results: [{ stepName: 'Results', records: results.records, mode: 'flat' }],
        records: results.records,
        count: results.totalSize,
        columns,
        naturalSummary: generateNaturalSummary(intent, results.totalSize, query),
    });
}

/**
 * Auto-detect Salesforce object from natural language query.
 */
function detectObject(query) {
    const q = query.toLowerCase();
    if (q.includes('opportunit') || q.includes('deal') || q.includes('pipeline')) return 'Opportunity';
    if (q.includes('account') || q.includes('company') || q.includes('compan')) return 'Account';
    if (q.includes('contact')) return 'Contact';
    if (q.includes('task') || q.includes('activit')) return 'Task';
    if (q.includes('event') || q.includes('meeting') || q.includes('calendar')) return 'Event';
    if (q.includes('case') || q.includes('support') || q.includes('ticket')) return 'Case';
    if (q.includes('campaign')) return 'Campaign';
    return 'Lead';
}

/**
 * Generate a natural language summary of results.
 */
function generateNaturalSummary(intent, count, query) {
    const summaries = {
        'count': `Found ${count} matching records`,
        'compare': `Comparison results ready`,
        'rank': `Top records ranked by value`,
        'find-missing': `Found ${count} records with missing activity`,
        'find': `Found ${count} matching records`,
        'summary': `Overview of your data`,
    };
    return summaries[intent?.type] || `Found ${count} records`;
}

/**
 * Get default fields for a Salesforce object (fallback when AI fails).
 */
function getFallbackFields(objectName) {
    const defaults = {
        Lead: 'Id, FirstName, LastName, Email, Company, Status, LeadSource, CreatedDate',
        Contact: 'Id, FirstName, LastName, Email, Phone, AccountId, CreatedDate',
        Account: 'Id, Name, Type, Industry, AnnualRevenue, LastActivityDate, CreatedDate',
        Opportunity: 'Id, Name, AccountId, Amount, StageName, CloseDate, IsClosed, IsWon',
        Task: 'Id, Subject, Status, Priority, ActivityDate, WhoId, WhatId',
        Event: 'Id, Subject, StartDateTime, EndDateTime, WhoId, WhatId',
        Case: 'Id, Subject, Status, Priority, AccountId, CreatedDate',
        Campaign: 'Id, Name, Type, Status, StartDate, EndDate, NumberOfLeads',
    };
    return defaults[objectName] || 'Id, Name, CreatedDate';
}
