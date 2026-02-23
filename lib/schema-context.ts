/**
 * Smart Schema Context Builder — PRD Section 4.4
 *
 * The full schema is 2-5MB. Claude's context window can't take that every query.
 * This builds a targeted ~20-60KB subset relevant to the user's query.
 */

import { expandViaGraph } from './schema-graph';
import type { SchemaMap, RelationshipGraph, SchemaAnswer, SFField } from '@/types';

// Common business terms mapped to Salesforce objects
const OBJECT_KEYWORDS: Record<string, string[]> = {
  Lead: ['lead', 'leads', 'prospect', 'prospects', 'signup', 'signups', 'inbound'],
  Contact: ['contact', 'contacts', 'person', 'people', 'individual'],
  Account: [
    'account',
    'accounts',
    'company',
    'companies',
    'organization',
    'client',
    'customers',
    'partner',
    'partners',
  ],
  Opportunity: [
    'opportunity',
    'opportunities',
    'deal',
    'deals',
    'pipeline',
    'revenue',
    'sale',
    'sales',
    'close',
    'won',
    'lost',
  ],
  Task: ['task', 'tasks', 'activity', 'activities', 'todo', 'follow-up', 'followup'],
  Event: ['event', 'events', 'meeting', 'meetings', 'call', 'calendar', 'appointment'],
  Case: ['case', 'cases', 'support', 'ticket', 'tickets', 'issue', 'complaint'],
  Campaign: ['campaign', 'campaigns', 'marketing', 'webinar', 'email blast', 'outreach'],
  CampaignMember: ['campaign member', 'attendee', 'attendees', 'responded', 'registered'],
  OpportunityLineItem: ['line item', 'product', 'products', 'sku', 'item'],
  User: ['user', 'users', 'owner', 'rep', 'salesperson', 'ae', 'sdR'],
};

/**
 * Identify which Salesforce objects are relevant to the user's query.
 * Uses keyword matching against object names and labels.
 */
function identifyMentionedObjects(userQuery: string, schemaMap: SchemaMap): string[] {
  const q = userQuery.toLowerCase();
  const mentioned = new Set<string>();

  // Check predefined keyword map
  for (const [objName, keywords] of Object.entries(OBJECT_KEYWORDS)) {
    if (keywords.some((kw) => q.includes(kw.toLowerCase()))) {
      if (schemaMap[objName]) {
        mentioned.add(objName);
      }
    }
  }

  // Also scan all object labels for matches
  for (const [objName, schema] of Object.entries(schemaMap)) {
    const label = (schema.label || '').toLowerCase();
    const objLower = objName.toLowerCase();
    if (q.includes(label) || q.includes(objLower)) {
      mentioned.add(objName);
    }
  }

  // Default to Lead if nothing identified
  if (mentioned.size === 0) {
    mentioned.add('Lead');
  }

  return [...mentioned];
}

/**
 * Score a field's relevance to the user query.
 * Higher score = more likely to be shown.
 */
function fieldRelevanceScore(field: SFField, userQuery: string): number {
  const q = userQuery.toLowerCase();
  const name = field.name.toLowerCase();
  const label = (field.label || '').toLowerCase();
  let score = 0;

  // Direct mention in query
  if (q.includes(name) || q.includes(label)) score += 10;

  // Important system fields always included
  const alwaysInclude = new Set([
    'Id',
    'Name',
    'FirstName',
    'LastName',
    'Email',
    'Phone',
    'Company',
    'Title',
    'Status',
    'Type',
    'OwnerId',
    'CreatedDate',
    'LastActivityDate',
    'LastModifiedDate',
    'Amount',
    'StageName',
    'CloseDate',
    'IsClosed',
    'IsWon',
    'LeadSource',
    'AccountId',
    'ContactId',
    'OpportunityId',
    'Rating',
    'NumberOfEmployees',
    'AnnualRevenue',
    'IsConverted',
  ]);
  if (alwaysInclude.has(field.name)) score += 5;

  // Custom fields are often org-specific and important
  if (field.custom) score += 2;

  // Picklist fields are useful for filtering
  if (field.type === 'picklist' || field.type === 'multipicklist') score += 1;

  // Date fields are commonly used for filtering
  if (field.type === 'date' || field.type === 'datetime') score += 1;

  return score;
}

/**
 * Build targeted schema context for a user query.
 * Returns a compact JSON object (~20-60KB) with only relevant objects/fields.
 *
 * @param userQuery - The user's natural language query
 * @param schemaMap - Full org schema
 * @param graph     - Relationship graph
 * @returns         - Targeted schema subset
 */
export async function buildSchemaContext(
  userQuery: string,
  schemaMap: SchemaMap,
  graph: RelationshipGraph
): Promise<SchemaMap> {
  // 1. Identify objects mentioned/implied in the query
  const seedObjects = identifyMentionedObjects(userQuery, schemaMap);

  // 2. Expand 1-2 hops via relationship graph
  const allRelevant = expandViaGraph(seedObjects, graph, 2);

  // 3. Cap at 8 objects to keep context small
  const topObjects = allRelevant.slice(0, 8);

  // 4. Build compact context — only relevant objects and trimmed field lists
  const context: SchemaMap = {};

  for (const objName of topObjects) {
    const schema = schemaMap[objName];
    if (!schema) continue;

    // Score and sort fields by relevance
    const scoredFields = schema.fields
      .map((f) => ({ ...f, score: fieldRelevanceScore(f, userQuery) }))
      .sort((a, b) => b.score - a.score)
      .slice(0, 60); // cap at 60 fields per object

    context[objName] = {
      label: schema.label,
      custom: schema.custom,
      fields: scoredFields.map((f) => ({
        name: f.name,
        label: f.label,
        type: f.type,
        createable: f.createable,
        updateable: f.updateable,
        referenceTo: f.referenceTo || [],
        relationshipName: f.relationshipName || null,
        picklistValues: (f.picklistValues || []).slice(0, 20), // cap picklist values
        nillable: f.nillable,
        custom: f.custom,
      })),
      childRelationships: (graph[objName]?.children || []).slice(0, 10).map((edge) => ({
        childObject: edge.object,
        field: edge.via,
        relationshipName: edge.relationship || edge.via,
      })),
    };
  }

  return context;
}

/**
 * Answer a schema question directly from cache (no Salesforce query needed).
 *
 * @param userQuery - The user's question about org schema
 * @param schemaMap - Full org schema
 * @param graph     - Relationship graph
 * @returns         - Answer with type and data
 */
export function answerSchemaQuestion(
  userQuery: string,
  schemaMap: SchemaMap,
  graph: RelationshipGraph
): SchemaAnswer {
  const q = userQuery.toLowerCase();

  // "What custom fields do we have on Lead?"
  const customFieldMatch =
    q.match(/custom fields?.+?on\s+(\w+)/i) || q.match(/(\w+)\s+custom fields?/i);
  if (customFieldMatch) {
    const objName = findObjectByLabel(customFieldMatch[1], schemaMap);
    if (objName && schemaMap[objName]) {
      const customFields = schemaMap[objName].fields.filter((f) => f.custom);
      return { type: 'custom-fields', object: objName, fields: customFields };
    }
  }

  // "What are the stages in our pipeline?" / "Opportunity.StageName values"
  const _picklistMatch = q.match(/(?:stages?|picklist|values?).+?(\w+)/i);
  if (
    (q.includes('stage') || q.includes('picklist') || q.includes('status')) &&
    q.includes('opportunit')
  ) {
    const obj = schemaMap['Opportunity'];
    if (obj) {
      const field = obj.fields.find((f) => f.name === 'StageName');
      if (field)
        return {
          type: 'picklist-values',
          object: 'Opportunity',
          field: 'StageName',
          values: field.picklistValues,
        };
    }
  }

  // "What are the lead status values?"
  if (q.includes('lead') && (q.includes('status') || q.includes('stage'))) {
    const obj = schemaMap['Lead'];
    if (obj) {
      const field = obj.fields.find((f) => f.name === 'Status');
      if (field)
        return {
          type: 'picklist-values',
          object: 'Lead',
          field: 'Status',
          values: field.picklistValues,
        };
    }
  }

  // "What objects does Account connect to?"
  const relMatch = q.match(/what\s+(?:objects?|things?)\s+does\s+(\w+)\s+connect/i);
  if (relMatch) {
    const objName = findObjectByLabel(relMatch[1], schemaMap);
    if (objName && graph[objName]) {
      return { type: 'relationships', object: objName, graph: graph[objName] };
    }
  }

  // "What fields do we have on Account?" / "Show me Account fields"
  const fieldsMatch =
    q.match(/(?:what\s+)?fields?.+?on\s+(\w+)/i) ||
    q.match(/show\s+me\s+(\w+)\s+fields?/i) ||
    q.match(/(\w+)\s+fields?/i);
  if (fieldsMatch) {
    const objName = findObjectByLabel(fieldsMatch[1], schemaMap);
    if (objName && schemaMap[objName]) {
      return { type: 'all-fields', object: objName, fields: schemaMap[objName].fields };
    }
  }

  // Generic: identify objects mentioned and return their field lists
  const seedObjects = identifyMentionedObjects(userQuery, schemaMap);
  if (seedObjects.length > 0) {
    const obj = seedObjects[0];
    return {
      type: 'all-fields',
      object: obj,
      fields: schemaMap[obj]?.fields || [],
    };
  }

  return {
    type: 'not-found',
    message: 'Could not determine which object or field you are asking about.',
  };
}

/**
 * Find an object name by label or partial name match.
 */
function findObjectByLabel(term: string, schemaMap: SchemaMap): string | null {
  if (!term) return null;
  const lower = term.toLowerCase();

  // Exact match
  if (schemaMap[term]) return term;

  // Case-insensitive match
  for (const [name, schema] of Object.entries(schemaMap)) {
    if (name.toLowerCase() === lower) return name;
    if ((schema.label || '').toLowerCase() === lower) return name;
  }

  // Partial match
  for (const [name, schema] of Object.entries(schemaMap)) {
    if (name.toLowerCase().includes(lower)) return name;
    if ((schema.label || '').toLowerCase().includes(lower)) return name;
  }

  return null;
}
