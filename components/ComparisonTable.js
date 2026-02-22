'use client';

/**
 * ComparisonTable — PRD Section 6.1 "comparison" display mode
 * Shows side-by-side comparison (e.g. 2023 vs 2024 revenue).
 */
export default function ComparisonTable({ results }) {
    if (!results || results.length === 0) {
        return (
            <div className="glass-card" style={{ padding: '48px 24px', textAlign: 'center' }}>
                <p style={{ color: 'var(--text-secondary)' }}>No comparison data available</p>
            </div>
        );
    }

    // If we have multiple result blocks (one per time period), merge them
    // If single block with prefixed columns, render directly
    const allRecords = results[0]?.records || results;
    
    if (!allRecords || allRecords.length === 0) {
        return (
            <div className="glass-card" style={{ padding: '48px 24px', textAlign: 'center' }}>
                <p style={{ color: 'var(--text-secondary)' }}>No records to compare</p>
            </div>
        );
    }

    const columns = Object.keys(allRecords[0]).filter(k => k !== 'Id' && !k.startsWith('_'));
    
    // Try to detect comparison columns (step2_ vs step3_ pattern)
    const step1Cols = columns.filter(c => c.startsWith('step1_')).map(c => c.replace('step1_', ''));
    const step2Cols = columns.filter(c => c.startsWith('step2_')).map(c => c.replace('step2_', ''));
    const step3Cols = columns.filter(c => c.startsWith('step3_')).map(c => c.replace('step3_', ''));

    const hasStepCols = step1Cols.length > 0;

    if (!hasStepCols) {
        // Render as regular table
        return (
            <div className="glass-card animate-fade-in" style={{ overflow: 'hidden' }}>
                <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--border-color)' }}>
                    <span style={{ fontSize: '13px', color: 'var(--text-secondary)' }}>
                        Comparison results · <strong style={{ color: 'var(--accent-blue-light)' }}>{allRecords.length}</strong> rows
                    </span>
                </div>
                <div style={{ overflowX: 'auto', maxHeight: '400px', overflowY: 'auto' }}>
                    <table className="results-table">
                        <thead>
                            <tr>
                                {columns.map(c => <th key={c}>{c.replace(/([A-Z])/g, ' $1').trim()}</th>)}
                            </tr>
                        </thead>
                        <tbody>
                            {allRecords.map((row, i) => (
                                <tr key={i}>
                                    {columns.map(c => (
                                        <td key={c}>
                                            {row[c] == null ? '—' : 
                                             typeof row[c] === 'number' ? row[c].toLocaleString() : 
                                             String(row[c])}
                                        </td>
                                    ))}
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </div>
        );
    }

    // Step-prefixed comparison layout
    const sharedCols = step1Cols.filter(c => c === 'Name' || c === 'Id');
    const period1Cols = step2Cols.filter(c => typeof allRecords[0][`step2_${c}`] === 'number');
    const period2Cols = step3Cols.filter(c => typeof allRecords[0][`step3_${c}`] === 'number');

    return (
        <div className="glass-card animate-fade-in" style={{ overflow: 'hidden' }}>
            <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--border-color)' }}>
                <span style={{ fontSize: '13px', color: 'var(--text-secondary)' }}>
                    Side-by-side comparison · <strong style={{ color: 'var(--accent-blue-light)' }}>{allRecords.length}</strong> rows
                </span>
            </div>
            <div style={{ overflowX: 'auto', maxHeight: '400px', overflowY: 'auto' }}>
                <table className="results-table">
                    <thead>
                        <tr>
                            <th>Name</th>
                            {period1Cols.map(c => <th key={`p1_${c}`} style={{ color: '#60a5fa' }}>Period 1 · {c}</th>)}
                            {period2Cols.map(c => <th key={`p2_${c}`} style={{ color: '#34d399' }}>Period 2 · {c}</th>)}
                            {period1Cols.length > 0 && period2Cols.length > 0 && <th>Change</th>}
                        </tr>
                    </thead>
                    <tbody>
                        {allRecords.map((row, i) => {
                            const name = row['step1_Name'] || row['step1_Id'] || '—';
                            
                            // Compute delta for first numeric field
                            const p1Val = period1Cols.length > 0 ? row[`step2_${period1Cols[0]}`] : null;
                            const p2Val = period2Cols.length > 0 ? row[`step3_${period2Cols[0]}`] : null;
                            const delta = p1Val != null && p2Val != null && p1Val !== 0
                                ? Math.round(((p2Val - p1Val) / Math.abs(p1Val)) * 100)
                                : null;

                            return (
                                <tr key={i}>
                                    <td>{name}</td>
                                    {period1Cols.map(c => (
                                        <td key={`p1_${c}`}>
                                            {row[`step2_${c}`] != null ? row[`step2_${c}`].toLocaleString() : '—'}
                                        </td>
                                    ))}
                                    {period2Cols.map(c => (
                                        <td key={`p2_${c}`}>
                                            {row[`step3_${c}`] != null ? row[`step3_${c}`].toLocaleString() : '—'}
                                        </td>
                                    ))}
                                    {delta != null && (
                                        <td style={{ 
                                            color: delta > 0 ? '#34d399' : delta < 0 ? '#f87171' : 'var(--text-muted)',
                                            fontWeight: '600',
                                        }}>
                                            {delta > 0 ? '+' : ''}{delta}%
                                        </td>
                                    )}
                                </tr>
                            );
                        })}
                    </tbody>
                </table>
            </div>
        </div>
    );
}
