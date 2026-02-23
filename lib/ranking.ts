/**
 * Per-Group Ranking — PRD Section 5.5
 *
 * Implements top-N per parent group, max/min per group.
 * Records must be pre-sorted by the relevant field (via ORDER BY in SOQL).
 */

import type { SalesforceRecord, PlanStep } from '@/types';

/**
 * Keep only the top N records per group.
 * Records must be pre-sorted by the sort field (SOQL ORDER BY handles this).
 *
 * @param records    - Flat array of records, already sorted by sort field
 * @param groupField - Field to group by (e.g. 'AccountId')
 * @param n          - Max records per group
 * @returns           - Filtered records, top N per group
 */
export function topNPerGroup(
  records: SalesforceRecord[],
  groupField: string,
  n: number
): SalesforceRecord[] {
  const groups: Record<string, number> = {};
  const result: SalesforceRecord[] = [];

  for (const record of records) {
    const key = record[groupField] as string | undefined;
    if (key == null) continue;

    if (!groups[key]) groups[key] = 0;
    if (groups[key] < n) {
      groups[key]++;
      result.push(record);
    }
  }

  return result;
}

/**
 * Keep exactly one record per group — the first one (max or min based on ORDER BY).
 * Records must be pre-sorted.
 *
 * @param records    - Flat array, pre-sorted
 * @param groupField - Field to group by
 * @returns           - One record per group
 */
export function maxMinPerGroup(
  records: SalesforceRecord[],
  groupField: string
): SalesforceRecord[] {
  const seen = new Set<string>();
  return records.filter((r) => {
    const key = r[groupField] as string | undefined;
    if (key == null || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/**
 * Apply ranking to records based on the step's rankMode.
 *
 * @param records  - Records from Salesforce
 * @param step     - Query plan step with rankMode, rankN, linkages
 * @returns         - Ranked records
 */
export function applyRanking(records: SalesforceRecord[], step: PlanStep): SalesforceRecord[] {
  if (!step.rankMode || !step.linkages || step.linkages.length === 0) {
    return records;
  }

  const groupField = step.linkages[0].fromField;

  if (step.rankMode === 'top-n') {
    return topNPerGroup(records, groupField, step.rankN || 3);
  }

  if (step.rankMode === 'max' || step.rankMode === 'min') {
    return maxMinPerGroup(records, groupField);
  }

  return records;
}
