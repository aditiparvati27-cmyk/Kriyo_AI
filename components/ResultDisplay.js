'use client';

import ResultsTable from './ResultsTable';
import StatDisplay from './StatDisplay';
import ComparisonTable from './ComparisonTable';
import RankedGroupTable from './RankedGroupTable';
import SummaryCard from './SummaryCard';
import SchemaInfoDisplay from './SchemaInfoDisplay';

/**
 * ResultDisplay Router — PRD Section 8.3
 * Routes to the correct display component based on displayMode.
 */
export default function ResultDisplay({
    response,
    selectedRows,
    onSelectRows,
    aiSummary,
    columns,
}) {
    if (!response) return null;

    const { displayMode, records, results, answer } = response;

    // Resolve the records to display
    const displayRecords = records ||
        (results && results[0]?.records) ||
        [];

    switch (displayMode) {
        case 'stat':
            return <StatDisplay
                records={displayRecords}
                naturalSummary={response.naturalSummary}
                summary={aiSummary}
            />;

        case 'comparison':
            return <ComparisonTable results={results || [{ records: displayRecords }]} />;

        case 'ranked-table':
            return <RankedGroupTable results={results || [{ records: displayRecords }]} plan={response.plan} />;

        case 'summary':
            return <SummaryCard
                records={displayRecords}
                aiSummary={aiSummary}
                naturalSummary={response.naturalSummary}
            />;

        case 'schema-info':
            return <SchemaInfoDisplay answer={answer} />;

        case 'table':
        default:
            return <ResultsTable
                results={displayRecords}
                selectedRows={selectedRows}
                onSelectRows={onSelectRows}
                displayColumns={columns}
            />;
    }
}
