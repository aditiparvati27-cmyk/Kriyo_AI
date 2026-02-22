/**
 * Per-Group Ranking — PRD Section 5.5
 *
 * Implements top-N per parent group, max/min per group.
 * Records must be pre-sorted by the relevant field (via ORDER BY in SOQL).
 */

/**
 * Keep only the top N records per group.
 * Records must be pre-sorted by the sort field (SOQL ORDER BY handles this).
 *
 * @param {Array}  records    - Flat array of records, already sorted by sort field
 * @param {string} groupField - Field to group by (e.g. 'AccountId')
 * @param {number} n          - Max records per group
 * @returns {Array}           - Filtered records, top N per group
 */
export function topNPerGroup(records, groupField, n) {
    const groups = {};
    const result = [];

    for (const record of records) {
        const key = record[groupField];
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
 * @param {Array}  records    - Flat array, pre-sorted
 * @param {string} groupField - Field to group by
 * @returns {Array}           - One record per group
 */
export function maxMinPerGroup(records, groupField) {
    const seen = new Set();
    return records.filter(r => {
        const key = r[groupField];
        if (key == null || seen.has(key)) return false;
        seen.add(key);
        return true;
    });
}

/**
 * Apply ranking to records based on the step's rankMode.
 *
 * @param {Array}  records  - Records from Salesforce
 * @param {Object} step     - Query plan step with rankMode, rankN, linkages
 * @returns {Array}         - Ranked records
 */
export function applyRanking(records, step) {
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
