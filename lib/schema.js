/**
 * Schema Bootstrap — PRD Section 4.2
 *
 * Calls describeSObjects on all queryable objects in the org,
 * builds the relationship graph, and caches everything.
 *
 * Runs once on first login, then every 24h via the cache TTL.
 */

import { cacheSchema, loadSchemaCache } from './schema-cache';
import { buildRelationshipGraph } from './schema-graph';

/**
 * Split an array into chunks of size n.
 */
function chunk(arr, n) {
    const chunks = [];
    for (let i = 0; i < arr.length; i += n) {
        chunks.push(arr.slice(i, i + n));
    }
    return chunks;
}

/**
 * Bootstrap the full org schema.
 * Priority objects get described first for fast first-response.
 */
export async function bootstrapOrgSchema(sfConnection) {
    console.log('Bootstrapping org schema...');
    const start = Date.now();

    // Step 1: Get all queryable objects
    const global = await sfConnection.describeGlobal();
    const queryableObjects = global.sobjects
        .filter(o => o.queryable && !o.deprecatedAndHidden)
        .map(o => ({ name: o.name, label: o.label, custom: o.custom }));

    console.log(`Found ${queryableObjects.length} queryable objects`);

    // Step 2: Prioritize common CRM objects so schema is fast for typical queries
    const PRIORITY_OBJECTS = [
        'Lead', 'Contact', 'Account', 'Opportunity', 'Task', 'Event',
        'Case', 'Campaign', 'CampaignMember', 'OpportunityLineItem',
        'OpportunityContactRole', 'AccountTeamMember', 'Contact',
        'ContentDocument', 'User',
    ];

    const prioritized = [
        ...queryableObjects.filter(o => PRIORITY_OBJECTS.includes(o.name)),
        ...queryableObjects.filter(o => !PRIORITY_OBJECTS.includes(o.name)),
    ];

    // Step 3: Describe all objects in batches of 50 (Salesforce API limit)
    const schemaMap = {};
    let described = 0;

    for (const batch of chunk(prioritized.map(o => o.name), 50)) {
        try {
            // jsforce describes one at a time — we parallelize with Promise.all
            const results = await Promise.all(
                batch.map(name =>
                    sfConnection.sobject(name).describe().catch(err => {
                        console.warn(`Failed to describe ${name}:`, err.message?.substring(0, 50));
                        return null;
                    })
                )
            );

            for (const obj of results) {
                if (!obj) continue;
                schemaMap[obj.name] = {
                    label: obj.label,
                    custom: obj.custom,
                    fields: obj.fields.map(f => ({
                        name: f.name,
                        label: f.label,
                        type: f.type,
                        referenceTo: f.referenceTo || [],
                        relationshipName: f.relationshipName || null,
                        picklistValues: (f.picklistValues || []).map(p => p.value),
                        nillable: f.nillable,
                        custom: f.custom,
                        createable: f.createable,
                        updateable: f.updateable,
                    })),
                    childRelationships: (obj.childRelationships || [])
                        .filter(r => r.relationshipName)
                        .map(r => ({
                            childObject: r.childSObject,
                            field: r.field,
                            relationshipName: r.relationshipName,
                        })),
                };
                described++;
            }
        } catch (err) {
            console.warn('Batch describe error:', err.message?.substring(0, 80));
        }
    }

    console.log(`Described ${described} objects in ${Date.now() - start}ms`);

    // Step 4: Build relationship graph
    const graph = buildRelationshipGraph(schemaMap);

    // Step 5: Cache everything
    const cacheData = { schemaMap, graph, cachedAt: Date.now() };
    await cacheSchema(cacheData);

    return { schemaMap, graph };
}

/**
 * Get the schema and graph, bootstrapping if needed.
 * Returns from cache if available and fresh.
 */
export async function getOrgSchema(sfConnection) {
    // Try cache first
    const cached = await loadSchemaCache();
    if (cached) {
        return cached;
    }

    // Bootstrap from Salesforce
    return await bootstrapOrgSchema(sfConnection);
}
