/**
 * Intent Classification — PRD Section 2.1
 *
 * Classifies user queries into intent types that drive:
 * - Query structure (single vs multi-step)
 * - Display mode (table, stat, comparison, ranked-table, summary, schema-info)
 * - Result rendering
 */

import type { Intent, SchemaMap } from '@/types';

interface IntentPattern {
  type: string;
  displayMode: Intent['displayMode'];
  queryStructure: Intent['queryStructure'];
  keywords: string[];
}

// Intent type definitions with keyword patterns
const INTENT_PATTERNS: IntentPattern[] = [
  {
    type: 'schema-question',
    displayMode: 'schema-info',
    queryStructure: 'schema-lookup',
    keywords: [
      'what fields',
      'which fields',
      'show fields',
      'list fields',
      'what custom',
      'which custom',
      'what objects',
      'what are the stages',
      'what are the picklist',
      'what are the values',
      'what are the status',
      'what picklist',
      'what is the field',
      "what's the field",
      'do we track',
      'do we have a field',
      'is there a field',
      'what does account connect',
      'what does lead connect',
      'show me account fields',
      'show me lead fields',
      'lead status picklist',
      'lead source picklist',
      'opportunity stages',
      'pipeline stages',
      'what stages',
      'picklist values',
      'status values',
      'stage values',
      'org schema',
      'org fields',
      'field for',
    ],
  },
  {
    type: 'count',
    displayMode: 'stat',
    queryStructure: 'single-step',
    keywords: [
      'how many',
      'count',
      'total number',
      'number of',
      'how much',
      'what is the total',
      "what's the total",
      'breakdown by',
      'by source',
      'by stage',
      'by owner',
      'group by',
      'aggregate',
      'sum of',
      'average',
    ],
  },
  {
    type: 'compare',
    displayMode: 'comparison',
    queryStructure: 'multi-step',
    keywords: [
      ' vs ',
      ' versus ',
      'compare',
      'comparison',
      '2023 vs 2024',
      '2024 vs 2025',
      'year over year',
      'yoy',
      'this year vs last year',
      'this month vs last month',
      'this quarter vs last quarter',
      'q1 vs q2',
      'q2 vs q3',
      'side by side',
      'side-by-side',
    ],
  },
  {
    type: 'rank',
    displayMode: 'ranked-table',
    queryStructure: 'multi-step',
    keywords: [
      'top 3',
      'top 5',
      'top 10',
      'top n',
      'top three',
      'top five',
      'top ten',
      'highest',
      'biggest',
      'largest',
      'most valuable',
      'best',
      'worst',
      'lowest',
      'smallest',
      'per account',
      'per company',
      'per owner',
      'per rep',
      'for each account',
      'for each company',
      'most recent per',
      'latest per',
    ],
  },
  {
    type: 'find-missing',
    displayMode: 'table',
    queryStructure: 'multi-step',
    keywords: [
      "haven't",
      'have not',
      'no activity',
      'no follow',
      'no response',
      'no reply',
      'not responded',
      'never contacted',
      'never called',
      'not in campaign',
      "haven't donated",
      'not donated',
      "haven't bought",
      'without a deal',
      'without open',
      'with no open',
      'missing',
      'gap',
      'absent',
    ],
  },
  {
    type: 'find-overlap',
    displayMode: 'table',
    queryStructure: 'multi-step',
    keywords: [
      'both',
      'in both campaigns',
      'in both lists',
      'overlap',
      'intersection',
      'also in',
      'and also',
      'who are also',
    ],
  },
  {
    type: 'find-gap',
    displayMode: 'table',
    queryStructure: 'multi-step',
    keywords: [
      'not in campaign',
      'not in list',
      'not in',
      'outside of',
      'excluded from',
      'not part of',
      'never in',
    ],
  },
  {
    type: 'summary',
    displayMode: 'summary',
    queryStructure: 'single-step',
    keywords: [
      'overview',
      'summary',
      'summarize',
      'what does our',
      'how does our',
      'give me an overview',
      'big picture',
      'overall',
      'status of',
      'state of',
      'health of',
      'pipeline look like',
      'leads look like',
    ],
  },
  {
    type: 'find',
    displayMode: 'table',
    queryStructure: 'single-step',
    keywords: [
      'show me',
      'find',
      'list',
      'get',
      'which',
      'what are',
      'display',
      'fetch',
      'pull',
      'give me',
      'see',
    ],
  },
];

/**
 * Classify the user's intent from their query.
 *
 * @param userQuery - Natural language query
 * @param schemaContext - Relevant schema subset (optional)
 * @returns intent classification result
 */
export async function classifyIntent(
  userQuery: string,
  _schemaContext: SchemaMap | null = null
): Promise<Intent> {
  const q = userQuery.toLowerCase();

  // Find the best matching intent (first match wins, ordered by specificity)
  for (const pattern of INTENT_PATTERNS) {
    if (pattern.keywords.some((kw) => q.includes(kw.toLowerCase()))) {
      return {
        type: pattern.type,
        displayMode: pattern.displayMode,
        queryStructure: pattern.queryStructure,
        confidence: 'high',
      };
    }
  }

  // Default: find/filter with table display
  return {
    type: 'find',
    displayMode: 'table',
    queryStructure: 'single-step',
    confidence: 'default',
  };
}

/**
 * Check if a query needs multi-step execution based on intent and structure.
 */
export function needsMultiStep(intent: Intent): boolean {
  return intent.queryStructure === 'multi-step';
}

/**
 * Get a natural language description of what the query is doing.
 * Used in the context bar above results.
 */
export function getIntentDescription(intent: Intent, resultCount: number = 0): string {
  const countStr = resultCount > 0 ? `${resultCount} ` : '';

  const descriptions: Record<string, string> = {
    'schema-question': 'Schema information from your org',
    count: `Count across your Salesforce data`,
    compare: `Side-by-side comparison`,
    rank: `Top records ranked by value`,
    'find-missing': `${countStr}records with missing or no activity`,
    'find-overlap': `${countStr}records matching multiple conditions`,
    'find-gap': `${countStr}records not in the specified set`,
    summary: `Overview of your Salesforce data`,
    find: `${countStr}records matching your criteria`,
  };

  return descriptions[intent.type] || `${countStr}records found`;
}
