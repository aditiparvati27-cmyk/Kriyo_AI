/**
 * Result Stitching — PRD Section 5.6
 *
 * Joins results from multiple query steps into a unified output.
 * Supports: grouped, flat, column-blocks, separate output modes.
 */

import type { QueryPlan, StepResult, SalesforceRecord } from '@/types';

/**
 * Prefix all keys in an object with a step identifier.
 * Used to avoid key collisions when merging parent + child records.
 */
function prefixKeys(obj: SalesforceRecord, prefix: string): SalesforceRecord {
  const result: SalesforceRecord = {};
  for (const [key, val] of Object.entries(obj)) {
    result[`${prefix}_${key}`] = val;
  }
  return result;
}

/**
 * Main stitch function. Takes a query plan and step results,
 * returns an array of result blocks ready for display.
 *
 * @param plan        - Query plan from Claude
 * @param stepResults - { stepId: records[] } map
 * @returns            - [{ stepName, records, mode }]
 */
export function stitchResults(
  plan: QueryPlan,
  stepResults: Record<string, SalesforceRecord[]>
): StepResult[] {
  if (!plan || !plan.steps || plan.steps.length === 0) {
    return [{ stepName: 'Results', records: [], mode: 'flat' }];
  }

  // Single-step: just return the records directly
  if (plan.queryType === 'single-step' || plan.steps.length === 1) {
    const step = plan.steps[0];
    return [
      {
        stepName: step.stepName || 'Results',
        records: stepResults[step.stepId] || [],
        mode: 'flat',
        object: step.object,
      },
    ];
  }

  // Multi-step: stitch based on outputMode
  const outputMode = plan.outputMode || 'grouped';

  // 'separate': each step as its own independent table
  if (outputMode === 'separate') {
    return plan.steps.map((step) => ({
      stepName: step.stepName || step.stepId,
      records: stepResults[step.stepId] || [],
      mode: 'flat',
      object: step.object,
    }));
  }

  // 'grouped' or 'flat': join parent + children
  const anchor = plan.steps[0];
  const anchorRecords = stepResults[anchor.stepId] || [];

  if (outputMode === 'grouped' || outputMode === 'flat') {
    const rows: SalesforceRecord[] = [];

    for (const parent of anchorRecords) {
      const childSteps = plan.steps.slice(1);
      let childExpansions: SalesforceRecord[] = [{}];

      for (const step of childSteps) {
        const link = (step.linkages || []).find((l) => l.toStep === anchor.stepId);
        if (!link) continue;

        const children = (stepResults[step.stepId] || []).filter(
          (c) => c[link.fromField] === parent[link.toField]
        );

        if (children.length === 0) {
          // Left join: keep parent even with no children (mark as empty)
          childExpansions = childExpansions.map((r) => ({
            ...r,
            [`_${step.stepId}_empty`]: true,
          }));
        } else {
          // Expand: one row per child
          childExpansions = childExpansions.flatMap((r) =>
            children.map((c) => ({ ...r, ...prefixKeys(c, step.stepId) }))
          );
        }
      }

      for (const childRow of childExpansions) {
        rows.push({
          ...prefixKeys(parent, anchor.stepId),
          ...childRow,
          // Keep top-level Id for row actions
          _parentId: parent.Id || parent[`${anchor.stepId}_Id`],
        });
      }
    }

    return [{ stepName: 'Results', records: rows, mode: outputMode }];
  }

  // 'column-blocks': each step becomes columns on the parent row
  if (outputMode === 'column-blocks') {
    const anchor = plan.steps[0];
    const anchorRecords = stepResults[anchor.stepId] || [];
    const rows: SalesforceRecord[] = [];

    for (const parent of anchorRecords) {
      const row: SalesforceRecord = { ...prefixKeys(parent, anchor.stepId) };

      for (const step of plan.steps.slice(1)) {
        const link = (step.linkages || []).find((l) => l.toStep === anchor.stepId);
        if (!link) continue;

        const children = (stepResults[step.stepId] || []).filter(
          (c) => c[link.fromField] === parent[link.toField]
        );

        // For column-blocks, aggregate into summary values
        if (children.length > 0) {
          // Try to find numeric fields to sum
          const numericFields = Object.keys(children[0]).filter(
            (k) => typeof children[0][k] === 'number'
          );
          for (const field of numericFields) {
            const sum = children.reduce((acc, c) => acc + ((c[field] as number) || 0), 0);
            row[`${step.stepId}_${field}`] = sum;
          }
          row[`${step.stepId}_count`] = children.length;
        } else {
          row[`${step.stepId}_count`] = 0;
        }
      }

      rows.push(row);
    }

    return [{ stepName: 'Results', records: rows, mode: 'column-blocks' }];
  }

  // Fallback: return all steps separately
  return plan.steps.map((step) => ({
    stepName: step.stepName || step.stepId,
    records: stepResults[step.stepId] || [],
    mode: 'flat',
    object: step.object,
  }));
}

/**
 * Group records by a parent field for ranked-table display.
 * Returns an object: { parentId: { parentRecord, children: [] } }
 */
export function groupByParent(
  records: SalesforceRecord[],
  parentField: string,
  parentStepPrefix: string,
  childStepPrefix: string
): Record<string, { parentRecord: SalesforceRecord; children: SalesforceRecord[] }> {
  const groups: Record<string, { parentRecord: SalesforceRecord; children: SalesforceRecord[] }> =
    {};

  for (const record of records) {
    const parentId = record[`${parentStepPrefix}_Id`] || record[parentField] || record._parentId;
    if (!parentId) continue;

    const parentIdStr = String(parentId);

    if (!groups[parentIdStr]) {
      // Extract parent fields (those with parent step prefix)
      const parentData: SalesforceRecord = {};
      for (const [key, val] of Object.entries(record)) {
        if (key.startsWith(parentStepPrefix + '_')) {
          parentData[key.replace(parentStepPrefix + '_', '')] = val;
        }
      }
      groups[parentIdStr] = { parentRecord: parentData, children: [] };
    }

    // Extract child fields
    const childData: SalesforceRecord = {};
    for (const [key, val] of Object.entries(record)) {
      if (key.startsWith(childStepPrefix + '_')) {
        childData[key.replace(childStepPrefix + '_', '')] = val;
      } else if (!key.startsWith(parentStepPrefix + '_') && key !== '_parentId') {
        childData[key] = val;
      }
    }

    if (Object.keys(childData).length > 0) {
      groups[parentIdStr].children.push(childData);
    }
  }

  return groups;
}
