/**
 * Relationship Graph Builder — PRD Section 4.3
 *
 * Builds a bidirectional graph of Salesforce object relationships
 * so Claude knows how to join objects without being told explicitly.
 */

/**
 * Build the relationship graph from the full schema map.
 *
 * @param {Object} schemaMap - { ObjectName: { fields, childRelationships, ... } }
 * @returns {Object} graph - { ObjectName: { parents: [], children: [] } }
 */
export function buildRelationshipGraph(schemaMap) {
    const graph = {};

    for (const [objName, schema] of Object.entries(schemaMap)) {
        graph[objName] = graph[objName] || { parents: [], children: [] };

        // Parent lookups: fields ON this object that point to other objects
        for (const field of (schema.fields || [])) {
            if (field.type === 'reference' && field.referenceTo && field.referenceTo.length > 0) {
                for (const parentObj of field.referenceTo) {
                    // Avoid self-referential loops (e.g. ParentId on Account)
                    if (parentObj !== objName) {
                        graph[objName].parents.push({
                            object: parentObj,
                            via: field.name,           // 'AccountId'
                            relationship: field.relationshipName || field.name.replace('Id', ''),
                            label: field.label,
                        });
                    }
                }
            }
        }

        // Children: objects that have lookups pointing TO this object
        for (const child of (schema.childRelationships || [])) {
            if (child.relationshipName && child.childObject !== objName) {
                graph[objName].children.push({
                    object: child.childObject,
                    via: child.field,
                    relationship: child.relationshipName,
                });
            }
        }
    }

    return graph;
}

/**
 * Find a join path between two objects using BFS.
 * Returns the shortest path through the relationship graph.
 *
 * @param {string} fromObj - Starting object (e.g. 'Account')
 * @param {string} toObj   - Target object (e.g. 'Opportunity')
 * @param {Object} graph   - Relationship graph
 * @param {number} maxHops - Maximum relationship hops to search
 * @returns {Array|null}   - Path array or null if not found
 */
export function findJoinPath(fromObj, toObj, graph, maxHops = 3) {
    if (fromObj === toObj) return [];

    const queue = [{ obj: fromObj, path: [] }];
    const visited = new Set([fromObj]);

    while (queue.length > 0) {
        const { obj, path } = queue.shift();
        if (path.length >= maxHops) continue;

        const node = graph[obj] || { parents: [], children: [] };
        const neighbors = [
            ...node.parents.map(p => ({ obj: p.object, edge: { ...p, direction: 'parent' } })),
            ...node.children.map(c => ({ obj: c.object, edge: { ...c, direction: 'child' } })),
        ];

        for (const { obj: neighbor, edge } of neighbors) {
            if (neighbor === toObj) {
                return [...path, edge];
            }
            if (!visited.has(neighbor)) {
                visited.add(neighbor);
                queue.push({ obj: neighbor, path: [...path, edge] });
            }
        }
    }

    return null;
}

/**
 * Get all objects reachable within N hops from seed objects.
 * Used to build schema context for a query.
 */
export function expandViaGraph(seedObjects, graph, maxHops = 2) {
    const result = new Set(seedObjects);
    const queue = seedObjects.map(o => ({ obj: o, hops: 0 }));

    while (queue.length > 0) {
        const { obj, hops } = queue.shift();
        if (hops >= maxHops) continue;

        const node = graph[obj] || { parents: [], children: [] };
        const neighbors = [
            ...node.parents.map(p => p.object),
            ...node.children.map(c => c.object),
        ];

        for (const neighbor of neighbors) {
            if (!result.has(neighbor)) {
                result.add(neighbor);
                queue.push({ obj: neighbor, hops: hops + 1 });
            }
        }
    }

    return [...result];
}
