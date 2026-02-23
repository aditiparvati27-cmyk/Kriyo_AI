/**
 * Smart Column Selection — PRD Section 6.2
 *
 * Selects which columns to display based on what the user asked about.
 * Hides internal Salesforce system fields, prioritizes relevant fields.
 */

import type { SalesforceRecord, Intent } from '@/types';

// Fields that are always hidden from display (but kept in data for actions)
const ALWAYS_HIDE: Set<string> = new Set([
  'IsDeleted',
  'MasterRecordId',
  'SystemModstamp',
  'LastModifiedById',
  'CreatedById',
  'LastViewedDate',
  'LastReferencedDate',
  'CurrencyIsoCode',
  'RecordTypeId',
]);

// Priority fields per object type (detected from field names)
const PRIORITY_FIELD_PATTERNS: Record<string, string[]> = {
  Lead: [
    'FirstName',
    'LastName',
    'Email',
    'Company',
    'Status',
    'LeadSource',
    'CreatedDate',
    'Rating',
  ],
  Contact: ['FirstName', 'LastName', 'Email', 'Phone', 'AccountId', 'Title', 'CreatedDate'],
  Account: [
    'Name',
    'Type',
    'Industry',
    'AnnualRevenue',
    'NumberOfEmployees',
    'BillingCity',
    'OwnerId',
  ],
  Opportunity: ['Name', 'AccountId', 'Amount', 'StageName', 'CloseDate', 'Probability', 'OwnerId'],
  Task: ['Subject', 'Status', 'Priority', 'ActivityDate', 'WhoId', 'WhatId', 'OwnerId'],
  Event: ['Subject', 'StartDateTime', 'EndDateTime', 'WhoId', 'WhatId', 'OwnerId'],
  Case: ['Subject', 'Status', 'Priority', 'AccountId', 'CreatedDate', 'IsEscalated'],
  Campaign: ['Name', 'Type', 'Status', 'StartDate', 'EndDate', 'NumberOfLeads'],
};

/**
 * Detect the likely Salesforce object type from field names.
 */
function detectObjectType(fields: string[]): string | null {
  for (const [objType, priorityFields] of Object.entries(PRIORITY_FIELD_PATTERNS)) {
    const matches = priorityFields.filter((pf) => fields.includes(pf)).length;
    if (matches >= 3) return objType;
  }
  return null;
}

/**
 * Extract field names mentioned in the user's query.
 */
function extractMentionedFields(userQuery: string, allFields: string[]): Set<string> {
  if (!userQuery) return new Set();
  const q = userQuery.toLowerCase();
  const mentioned = new Set<string>();

  for (const field of allFields) {
    const fieldLower = field.toLowerCase();
    // Check if field name appears in query (partial match)
    if (q.includes(fieldLower.replace('__c', '').replace('_', ' '))) {
      mentioned.add(field);
    }
  }
  return mentioned;
}

/**
 * Select which columns to display from a result set.
 *
 * @param records   - Array of result records
 * @param userQuery - Original user query
 * @param intent    - Classified intent
 * @param maxCols   - Maximum columns to show (default 8)
 * @returns          - Array of column names to display
 */
export function selectDisplayColumns(
  records: SalesforceRecord[],
  userQuery: string = '',
  _intent: Partial<Intent> = {},
  maxCols: number = 8
): string[] {
  if (!records || records.length === 0) return [];

  const allFields = Object.keys(records[0]);
  const mentionedFields = extractMentionedFields(userQuery, allFields);
  const objType = detectObjectType(allFields);
  const priorityFields = objType ? PRIORITY_FIELD_PATTERNS[objType] || [] : [];

  interface ScoredField {
    field: string;
    score: number;
  }

  // Score each field
  const scored = allFields
    .filter((f) => !ALWAYS_HIDE.has(f))
    .map((f): ScoredField => {
      let score = 0;

      // Fields mentioned in user query get highest priority
      if (mentionedFields.has(f)) score += 10;

      // Priority fields for this object type
      const priorityIdx = priorityFields.indexOf(f);
      if (priorityIdx !== -1) score += priorityFields.length - priorityIdx;

      // Id is kept in state but hidden visually
      if (f === 'Id') score = -100;

      // Internal-looking step prefixed fields (from multi-step stitching)
      if (f.includes('_Id') && f !== 'AccountId' && f !== 'ContactId' && f !== 'OwnerId')
        score -= 5;
      if (f.startsWith('step') || f.startsWith('_')) score -= 20;

      // Custom fields are often relevant
      if (f.endsWith('__c')) score += 2;

      // Date fields frequently useful
      if (f.includes('Date') || f.includes('DateTime')) score += 1;

      return { field: f, score };
    })
    .sort((a, b) => b.score - a.score);

  // Return top N fields, always excluding Id from display
  return scored
    .slice(0, maxCols)
    .map((s) => s.field)
    .filter((f) => f !== 'Id');
}

/**
 * Get a human-readable label for a field name.
 * Converts CamelCase and __c fields to readable labels.
 */
export function fieldToLabel(fieldName: string): string {
  return fieldName
    .replace(/__c$/, '') // Remove __c suffix
    .replace(/([A-Z])/g, ' $1') // Add spaces before capitals
    .replace(/^Id$/, 'ID')
    .replace(/Id$/, ' ID')
    .replace(/^\s/, '') // Remove leading space
    .trim();
}
