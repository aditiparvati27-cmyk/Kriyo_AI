'use client';

/**
 * StatDisplay — PRD Section 6.1 "stat" display mode
 * Used for count/measure queries: "How many leads from LinkedIn?"
 */
export default function StatDisplay({ records, summary, naturalSummary }) {
    // Try to extract aggregate data from records
    const firstRecord = records && records.length > 0 ? records[0] : null;
    
    // Find the count/number field
    let mainNumber = null;
    let mainLabel = null;
    
    if (firstRecord) {
        const numericFields = Object.entries(firstRecord).filter(([k, v]) => 
            typeof v === 'number' && k !== 'Id'
        );
        
        if (numericFields.length > 0) {
            // Use the first numeric field as the main stat
            const [key, val] = numericFields[0];
            mainNumber = val;
            mainLabel = key.replace(/([A-Z])/g, ' $1').trim();
        }
    }

    // If multiple records, show a breakdown
    const hasBreakdown = records && records.length > 1;
    const totalCount = records ? records.reduce((acc, r) => {
        const numVal = Object.values(r).find(v => typeof v === 'number');
        return acc + (numVal || 0);
    }, 0) : 0;

    return (
        <div className="glass-card animate-fade-in" style={{ padding: '32px' }}>
            {/* Main stat */}
            <div style={{ textAlign: 'center', marginBottom: hasBreakdown ? '32px' : '0' }}>
                <div style={{
                    fontSize: '64px',
                    fontWeight: '800',
                    background: 'var(--accent-gradient)',
                    WebkitBackgroundClip: 'text',
                    WebkitTextFillColor: 'transparent',
                    lineHeight: 1.1,
                    marginBottom: '8px',
                }}>
                    {hasBreakdown 
                        ? totalCount.toLocaleString()
                        : (mainNumber != null ? mainNumber.toLocaleString() : (records?.length || 0))}
                </div>
                <div style={{ color: 'var(--text-secondary)', fontSize: '16px', marginBottom: '8px' }}>
                    {naturalSummary || mainLabel || 'Total'}
                </div>
                {summary?.keyNumber && (
                    <div style={{
                        display: 'inline-block',
                        background: 'rgba(59,130,246,0.1)',
                        color: 'var(--accent-blue-light)',
                        padding: '4px 16px',
                        borderRadius: '20px',
                        fontSize: '13px',
                    }}>
                        {summary.keyNumber}
                    </div>
                )}
            </div>

            {/* Breakdown table */}
            {hasBreakdown && (
                <div style={{ overflowX: 'auto' }}>
                    <table className="results-table">
                        <thead>
                            <tr>
                                {Object.keys(records[0]).filter(k => k !== 'Id').map(col => (
                                    <th key={col}>{col.replace(/([A-Z])/g, ' $1').trim()}</th>
                                ))}
                            </tr>
                        </thead>
                        <tbody>
                            {records.map((row, idx) => (
                                <tr key={idx}>
                                    {Object.entries(row).filter(([k]) => k !== 'Id').map(([k, v]) => (
                                        <td key={k}>
                                            {v == null ? '—' : typeof v === 'number' 
                                                ? v.toLocaleString() 
                                                : String(v)}
                                        </td>
                                    ))}
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}
        </div>
    );
}
