/**
 * Multi-Step Query Engine — PRD Section 5.4
 *
 * Executes a Query Plan: a coordinated pipeline of SOQL queries
 * with results stitched together via IN/NOT IN filters.
 */

import { applyRanking } from './ranking';

// Salesforce IN clause limit — split into chunks if larger
const SF_IN_LIMIT = 900;

/**
 * Split a large IN list into multiple WHERE clauses joined with OR.
 * Salesforce has a ~1000 item limit on IN clauses.
 */
function buildInFilter(field, ids, polarity) {
    if (ids.length === 0) return null;

    const op = polarity === 'does-not-match' ? 'NOT IN' : 'IN';

    if (ids.length <= SF_IN_LIMIT) {
        const idList = ids.map(id => `'${id}'`).join(',');
        return `${field} ${op} (${idList})`;
    }

    // Chunk large lists
    const chunks = [];
    for (let i = 0; i < ids.length; i += SF_IN_LIMIT) {
        const chunk = ids.slice(i, i + SF_IN_LIMIT);
        const idList = chunk.map(id => `'${id}'`).join(',');
        chunks.push(`${field} ${op} (${idList})`);
    }

    // For NOT IN, join chunks with AND; for IN, join with OR
    return polarity === 'does-not-match'
        ? '(' + chunks.join(' AND ') + ')'
        : '(' + chunks.join(' OR ') + ')';
}

/**
 * Build and execute a SOQL query for a single plan step.
 *
 * @param {Object} step        - Plan step definition
 * @param {Object} stepResults - Results from prior steps { stepId: records[] }
 * @param {Object} sfConnection - Active Salesforce connection
 * @returns {Array}            - Records from this step
 */
async function executeStep(step, stepResults, sfConnection) {
    const whereParts = step.filters ? [step.filters] : [];

    // Add IN / NOT IN filters from linked prior steps
    for (const link of (step.linkages || [])) {
        const priorRecords = stepResults[link.toStep] || [];
        const linkedIds = [...new Set(
            priorRecords.map(r => r[link.toField]).filter(v => v != null)
        )];

        // Short-circuit: no matches in prior step and we need matches → no results
        if (linkedIds.length === 0 && link.polarity !== 'does-not-match') {
            return []; // Short-circuit early
        }

        if (linkedIds.length > 0 || link.polarity === 'does-not-match') {
            const filter = buildInFilter(link.fromField, linkedIds, link.polarity);
            if (filter) whereParts.push(filter);
        }
    }

    // Build SOQL
    const fields = [...new Set(['Id', ...(step.fields || ['Id', 'Name'])])];
    let soql = `SELECT ${fields.join(', ')} FROM ${step.object}`;
    if (whereParts.length) soql += ` WHERE ${whereParts.join(' AND ')}`;
    if (step.sortBy) soql += ` ORDER BY ${step.sortBy}`;

    // LIMIT: skip if rankMode is set (we need all records to rank correctly)
    if (step.rankMode) {
        soql += ' LIMIT 2000'; // Still cap to avoid timeouts
    } else if (step.limit) {
        soql += ` LIMIT ${step.limit}`;
    } else {
        soql += ' LIMIT 2000';
    }

    // Execute
    try {
        const result = await sfConnection.query(soql);
        const records = (result.records || []).map(r => {
            const clean = { ...r };
            delete clean.attributes;
            return clean;
        });

        // Apply per-parent ranking if needed
        return applyRanking(records, step);
    } catch (err) {
        console.error(`Step ${step.stepId} failed:`, err.message);
        throw new Error(`Query step "${step.stepName}" failed: ${err.message}`);
    }

    return soql; // returned for logging
}

/**
 * Execute a full Query Plan.
 *
 * @param {Object} plan         - Query plan from Claude (with .steps array)
 * @param {Object} sfConnection - Active Salesforce connection
 * @returns {{ stepResults, soqlLog }} - Results per step + SOQL for debugging
 */
export async function executeQueryPlan(plan, sfConnection) {
    const stepResults = {};
    const soqlLog = [];

    for (const step of plan.steps) {
        const whereParts = step.filters ? [step.filters] : [];

        // Add linkage filters
        for (const link of (step.linkages || [])) {
            const priorRecords = stepResults[link.toStep] || [];
            const linkedIds = [...new Set(
                priorRecords.map(r => r[link.toField]).filter(v => v != null)
            )];

            if (linkedIds.length === 0 && link.polarity !== 'does-not-match') {
                stepResults[step.stepId] = [];
                soqlLog.push({
                    stepName: step.stepName,
                    soql: `-- Short-circuited: no results from ${link.toStep}`,
                    count: 0,
                });
                continue;
            }

            if (linkedIds.length > 0 || link.polarity === 'does-not-match') {
                const filter = buildInFilter(link.fromField, linkedIds, link.polarity);
                if (filter) whereParts.push(filter);
            }
        }

        // Build the SOQL for this step
        const fields = [...new Set(['Id', ...(step.fields || ['Id', 'Name'])])];
        let soql = `SELECT ${fields.join(', ')} FROM ${step.object}`;
        if (whereParts.length) soql += ` WHERE ${whereParts.join(' AND ')}`;
        if (step.sortBy) soql += ` ORDER BY ${step.sortBy}`;

        if (step.rankMode) {
            soql += ' LIMIT 2000';
        } else if (step.limit) {
            soql += ` LIMIT ${step.limit}`;
        } else {
            soql += ' LIMIT 2000';
        }

        // Check if this step was short-circuited already
        if (stepResults[step.stepId] !== undefined) {
            continue;
        }

        soqlLog.push({ stepName: step.stepName, soql });

        try {
            const result = await sfConnection.query(soql);
            let records = (result.records || []).map(r => {
                const clean = { ...r };
                delete clean.attributes;
                return clean;
            });

            // Apply per-parent ranking
            records = applyRanking(records, step);

            stepResults[step.stepId] = records;
        } catch (err) {
            console.error(`Step ${step.stepId} failed:`, err.message);
            // Don't fail the whole plan — return empty results for this step
            stepResults[step.stepId] = [];
            soqlLog[soqlLog.length - 1].error = err.message;
        }
    }

    return { stepResults, soqlLog };
}
