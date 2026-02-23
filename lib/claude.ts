/**
 * Claude/Gemini API Client — NL to SOQL + Query Plan Generation
 *
 * PRD v2.1: Two modes:
 *   - generateSOQL: single-step query (returns SOQL string)
 *   - generateQueryPlan: multi-step query (returns Query Plan JSON)
 *
 * Uses Gemini gemma-3-27b-it. Swap to Claude by setting ANTHROPIC_API_KEY.
 */

import { GoogleGenerativeAI } from '@google/generative-ai';
import {
  SINGLE_STEP_PROMPT,
  MULTI_STEP_PROMPT,
  MASTER_SYSTEM_PROMPT,
  VALIDATION_PROMPT,
  buildPrompt,
} from './prompts';
import type { SchemaMap, RelationshipGraph, QueryPlan, Intent, SFObjectSchema } from '@/types';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const genAI: any = new GoogleGenerativeAI(process.env.GEMINI_API_KEY || '');
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const model: any = genAI.getGenerativeModel({ model: 'gemma-3-27b-it' });

/**
 * Call the AI model with a prompt string.
 * Includes retry with exponential backoff for rate limit errors.
 */
async function callAI(prompt: string, retries: number = 2): Promise<string> {
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const result = await model.generateContent(prompt);
      return result.response.text().trim();
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : String(err);
      const isRateLimit =
        errorMessage.includes('429') ||
        errorMessage.includes('quota') ||
        errorMessage.includes('RESOURCE_EXHAUSTED');

      if (isRateLimit && attempt < retries) {
        const delay = (attempt + 1) * 4000;
        console.warn(`AI rate limit, retrying in ${delay}ms (attempt ${attempt + 1}/${retries})`);
        await new Promise((resolve) => setTimeout(resolve, delay));
        continue;
      }
      throw err;
    }
  }
  // Should never reach here, but TypeScript needs a return
  return '';
}

/**
 * Post-process SOQL to fix common model mistakes.
 */
function sanitizeSOQL(soql: string): string {
  let fixed = soql;

  // Strip markdown code fences
  fixed = fixed.replace(/```sql\n?|```soql\n?|```\n?/g, '').trim();

  // Fix invalid date literals: LAST_7_DAYS → LAST_N_DAYS:7
  fixed = fixed.replace(/LAST_(\d+)_DAYS/g, 'LAST_N_DAYS:$1');
  fixed = fixed.replace(/NEXT_(\d+)_DAYS/g, 'NEXT_N_DAYS:$1');

  // Fix "= LAST_N_DAYS:N" → ">= LAST_N_DAYS:N"
  fixed = fixed.replace(/(\w+)\s*=\s*(LAST_N_DAYS:\d+)/g, '$1 >= $2');

  // Fix "TODAY + N" patterns
  fixed = fixed.replace(/TODAY\s*\+\s*(\d+)/g, 'NEXT_N_DAYS:$1');
  fixed = fixed.replace(/TODAY\s*-\s*(\d+)/g, 'LAST_N_DAYS:$1');

  // Ensure LIMIT exists (unless aggregate)
  if (!/LIMIT\s+\d+/i.test(fixed) && !/GROUP\s+BY/i.test(fixed)) {
    fixed = fixed.replace(/\s*$/, ' LIMIT 200');
  }

  return fixed;
}

/**
 * Check if SOQL contains invalid SQL patterns (JOINs, etc).
 * Returns true if the query looks invalid for SOQL.
 */
function isInvalidSOQL(soql: string): boolean {
  if (!soql || !soql.toUpperCase().trim().startsWith('SELECT')) return true;
  // SQL-style JOINs are not valid in SOQL
  if (/\b(INNER|LEFT|RIGHT|OUTER|CROSS)\s+JOIN\b/i.test(soql)) return true;
  // Multiple SELECT statements (WITH, UNION)
  if (/\bUNION\b/i.test(soql)) return true;
  return false;
}

/**
 * Parse JSON from AI response, handling markdown fences.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function parseJSON(text: string): any {
  // Strip markdown code fences
  let cleaned = text.replace(/```json\n?|```\n?/g, '').trim();

  // Find JSON object boundaries
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  if (start !== -1 && end !== -1) {
    cleaned = cleaned.slice(start, end + 1);
  }

  return JSON.parse(cleaned);
}

/**
 * Generate a single SOQL query from natural language.
 * Uses the SINGLE_STEP_PROMPT with schema context.
 *
 * @param userQuery    - Natural language question
 * @param schemaContext - Relevant org schema subset
 * @param intent       - Classified intent
 * @param currentUserId - Salesforce User ID (optional)
 * @returns            - SOQL query string
 */
export async function generateSOQL(
  userQuery: string,
  schemaContext: SchemaMap | SFObjectSchema,
  intent: Partial<Intent> = {},
  currentUserId: string | null = null
): Promise<string> {
  // Compact schema for prompt injection
  const schemaStr = formatSchemaForPrompt(schemaContext);

  const prompt = buildPrompt(SINGLE_STEP_PROMPT, {
    SCHEMA_CONTEXT: schemaStr,
    INTENT: intent.type || 'find',
    USER_QUERY: userQuery,
    CURRENT_USER_ID: currentUserId || 'CURRENT_USER',
  });

  const rawSoql = sanitizeSOQL(await callAI(prompt));

  // Detect SQL-style JOINs and retry with a stronger no-join instruction
  if (isInvalidSOQL(rawSoql)) {
    console.warn('Invalid SOQL detected (JOINs/UNION), retrying with explicit SOQL-only prompt');
    const retryPrompt = buildPrompt(SINGLE_STEP_PROMPT, {
      SCHEMA_CONTEXT: schemaStr,
      INTENT: intent.type || 'find',
      USER_QUERY: `${userQuery} (IMPORTANT: Use SOQL only — no JOIN, no UNION, no SQL. Use standard WHERE filters. Return ONLY the SELECT statement.)`,
      CURRENT_USER_ID: currentUserId || 'CURRENT_USER',
    });
    const retrySoql = sanitizeSOQL(await callAI(retryPrompt));
    return await validateSOQL(retrySoql);
  }

  // Validate and auto-fix
  return await validateSOQL(rawSoql);
}

/**
 * Generate a multi-step Query Plan from natural language.
 * Uses the MULTI_STEP_PROMPT with full schema + graph context.
 *
 * @param userQuery    - Natural language question
 * @param schemaContext - Relevant org schema subset
 * @param graph        - Relationship graph
 * @param intent       - Classified intent
 * @returns            - Query Plan JSON
 */
export async function generateQueryPlan(
  userQuery: string,
  schemaContext: SchemaMap,
  graph: RelationshipGraph,
  intent: Partial<Intent> = {}
): Promise<QueryPlan> {
  const schemaStr = formatSchemaForPrompt(schemaContext);
  const graphStr = formatGraphForPrompt(graph, schemaContext);

  const prompt = buildPrompt(MULTI_STEP_PROMPT, {
    SCHEMA_CONTEXT: schemaStr,
    GRAPH_CONTEXT: graphStr,
    INTENT: intent.type || 'find',
    USER_QUERY: userQuery,
  });

  const raw = await callAI(prompt);

  try {
    const plan = parseJSON(raw) as QueryPlan;

    // Validate the plan has required structure
    if (!plan.steps || !Array.isArray(plan.steps) || plan.steps.length === 0) {
      throw new Error('Invalid plan: missing steps array');
    }

    // Ensure displayMode from intent if not set
    if (!plan.displayMode) {
      plan.displayMode = (intent.displayMode || 'table') as QueryPlan['displayMode'];
    }

    return plan;
  } catch (err) {
    console.error(
      'Query plan parse error:',
      err instanceof Error ? err.message : String(err),
      '\nRaw:',
      raw.substring(0, 200)
    );

    // Fallback: treat as single-step by generating SOQL
    const soql = sanitizeSOQL(
      raw.includes('SELECT') ? raw : await generateSOQL(userQuery, schemaContext, intent)
    );
    return {
      queryType: 'single-step',
      displayMode: (intent.displayMode || 'table') as QueryPlan['displayMode'],
      naturalSummary: `Results for: ${userQuery}`,
      steps: [
        {
          stepId: 'step1',
          stepName: 'Query Results',
          object: detectObjectFromQuery(userQuery),
          fields: ['Id', 'Name'],
          filters: null,
          limit: 200,
          sortBy: 'CreatedDate DESC',
          rankMode: null,
          rankN: null,
          linkages: [],
          _soql: soql, // Fallback SOQL
        },
      ],
      outputMode: 'flat',
      _fallbackSoql: soql,
    };
  }
}

/**
 * Legacy function — generate SOQL using the master prompt (v1 behavior).
 * Kept for backward compatibility.
 */
export async function convertToSOQL(
  userQuery: string,
  schemaContext: SFObjectSchema,
  currentUserId: string | null = null
): Promise<string> {
  // SFObjectSchema doesn't include name (it's the key in SchemaMap)
  // Use label or default to 'Lead'
  const objectName = 'Lead';

  const fieldList =
    schemaContext?.fields
      ?.filter(
        (f) =>
          f.createable ||
          f.name === 'Id' ||
          f.name === 'CreatedDate' ||
          f.name === 'LastModifiedDate' ||
          f.name === 'LastActivityDate' ||
          f.name === 'IsConverted' ||
          f.name === 'IsClosed' ||
          f.name === 'IsWon'
      )
      ?.map((f) => `${f.name} (${f.label}, ${f.type})`)
      ?.join(', ') || '';

  const schemaInfo = `Object: ${objectName}\nFields: ${fieldList}`;

  const prompt = buildPrompt(MASTER_SYSTEM_PROMPT, {
    SCHEMA_CONTEXT: schemaInfo,
    USER_QUERY: userQuery,
    CURRENT_USER_ID: currentUserId || 'CURRENT_USER',
  });

  const raw = sanitizeSOQL(await callAI(prompt));
  return await validateSOQL(raw);
}

/**
 * Validate and auto-fix a SOQL query.
 */
export async function validateSOQL(soql: string): Promise<string> {
  const prompt = buildPrompt(VALIDATION_PROMPT, { SOQL_QUERY: soql });

  const result = await callAI(prompt);
  const validationResult = result.replace(/```sql\n?|```soql\n?|```\n?/g, '').trim();

  if (validationResult.toUpperCase().startsWith('VALID')) {
    return soql;
  }

  const corrected = sanitizeSOQL(validationResult);
  if (corrected.toUpperCase().startsWith('SELECT')) {
    return corrected;
  }

  return soql;
}

/**
 * Format schema context for prompt injection.
 * Produces a compact, readable format.
 */
function formatSchemaForPrompt(schemaContext: SchemaMap | SFObjectSchema): string {
  if (!schemaContext || typeof schemaContext !== 'object') return 'No schema available';

  // If it's a flat single-object schema (legacy format)
  // Check for 'fields' at root and no nested object structure
  if ('fields' in schemaContext && Array.isArray(schemaContext.fields)) {
    const objSchema = schemaContext as unknown as SFObjectSchema;
    const fields = objSchema.fields.map((f) => `  ${f.name} (${f.label}, ${f.type})`).join('\n');
    return `Object: ${objSchema.label}\nFields:\n${fields}`;
  }

  // Multi-object schema context
  const schemaMap = schemaContext as SchemaMap;
  const parts: string[] = [];
  for (const [objName, schema] of Object.entries(schemaMap)) {
    const fields = (schema.fields || [])
      .map((f) => {
        let fieldStr = `  ${f.name} (${f.label || f.name}, ${f.type})`;
        if (f.picklistValues && f.picklistValues.length > 0) {
          const vals = f.picklistValues.slice(0, 10).join(' | ');
          fieldStr += ` [values: ${vals}]`;
        }
        if (f.type === 'reference' && f.referenceTo && f.referenceTo.length > 0) {
          fieldStr += ` -> ${f.referenceTo.join(', ')}`;
        }
        return fieldStr;
      })
      .slice(0, 40)
      .join('\n');

    parts.push(`Object: ${objName} (${schema.label || objName})\nFields:\n${fields}`);
  }

  return parts.join('\n\n');
}

/**
 * Format relationship graph for prompt injection.
 */
function formatGraphForPrompt(graph: RelationshipGraph, schemaContext: SchemaMap): string {
  if (!graph || !schemaContext) return 'No relationship graph available';

  const parts: string[] = [];
  for (const objName of Object.keys(schemaContext)) {
    const node = graph[objName];
    if (!node) continue;

    const parents = (node.parents || [])
      .slice(0, 5)
      .map((p) => `  -> ${p.object} via ${p.via}`)
      .join('\n');
    const children = (node.children || [])
      .slice(0, 5)
      .map((c) => `  <- ${c.object} via ${c.via}`)
      .join('\n');

    if (parents || children) {
      parts.push(`${objName}:\n${parents}\n${children}`.trim());
    }
  }

  return parts.join('\n\n') || 'No relationships found';
}

/**
 * Detect Salesforce object from query text (simple heuristic).
 */
function detectObjectFromQuery(query: string): string {
  const q = query.toLowerCase();
  if (q.includes('opportunit') || q.includes('deal') || q.includes('pipeline'))
    return 'Opportunity';
  if (q.includes('account') || q.includes('company')) return 'Account';
  if (q.includes('contact')) return 'Contact';
  if (q.includes('task') || q.includes('activit')) return 'Task';
  if (q.includes('event') || q.includes('meeting')) return 'Event';
  if (q.includes('case')) return 'Case';
  if (q.includes('campaign')) return 'Campaign';
  return 'Lead';
}
