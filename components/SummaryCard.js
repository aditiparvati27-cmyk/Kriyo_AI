'use client';

/**
 * SummaryCard — PRD Section 6.1 "summary" display mode
 * Shows AI-generated overview of open-ended queries.
 */
export default function SummaryCard({ records, aiSummary, naturalSummary }) {
    const summary = aiSummary;

    return (
        <div className="glass-card animate-fade-in" style={{ padding: '24px' }}>
            {/* AI Summary header */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '16px' }}>
                <span style={{ fontSize: '20px' }}>🧠</span>
                <div>
                    <strong style={{ fontSize: '15px', color: 'var(--text-primary)' }}>AI Overview</strong>
                    {naturalSummary && (
                        <p style={{ fontSize: '13px', color: 'var(--text-muted)', margin: '2px 0 0 0' }}>
                            {naturalSummary}
                        </p>
                    )}
                </div>
            </div>

            {summary ? (
                <div>
                    {/* Main summary */}
                    <p style={{ 
                        fontSize: '15px', 
                        color: 'var(--text-primary)', 
                        lineHeight: '1.7',
                        margin: '0 0 16px 0',
                        padding: '12px 16px',
                        background: 'rgba(59,130,246,0.05)',
                        borderLeft: '3px solid var(--accent-blue)',
                        borderRadius: '0 8px 8px 0',
                    }}>
                        {summary.summary}
                    </p>

                    {/* Key number */}
                    {summary.keyNumber && (
                        <div style={{ 
                            display: 'inline-block',
                            background: 'var(--accent-gradient)',
                            borderRadius: '8px',
                            padding: '8px 16px',
                            marginBottom: '16px',
                        }}>
                            <span style={{ fontSize: '13px', color: 'white', fontWeight: '600' }}>
                                Key Metric: {summary.keyNumber}
                            </span>
                        </div>
                    )}

                    {/* Insights + Red flags in grid */}
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px', marginBottom: '16px' }}>
                        {summary.insights?.length > 0 && (
                            <div>
                                <div style={{ fontSize: '11px', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: '8px' }}>
                                    Key Insights
                                </div>
                                {summary.insights.map((ins, i) => (
                                    <div key={i} style={{ 
                                        display: 'flex', gap: '8px', marginBottom: '6px',
                                        fontSize: '13px', color: 'var(--text-secondary)',
                                    }}>
                                        <span style={{ color: '#34d399', flexShrink: 0 }}>✓</span>
                                        {ins}
                                    </div>
                                ))}
                            </div>
                        )}
                        {summary.redFlags?.length > 0 && (
                            <div>
                                <div style={{ fontSize: '11px', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: '8px' }}>
                                    Attention Needed
                                </div>
                                {summary.redFlags.map((flag, i) => (
                                    <div key={i} style={{
                                        display: 'flex', gap: '8px', marginBottom: '6px',
                                        fontSize: '13px', color: '#fbbf24',
                                    }}>
                                        <span style={{ flexShrink: 0 }}>⚠</span>
                                        {flag}
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>

                    {/* Next query suggestion */}
                    {summary.nextQuery && (
                        <div style={{
                            background: 'rgba(6, 182, 212, 0.08)',
                            padding: '10px 14px',
                            borderRadius: '8px',
                            fontSize: '13px',
                            color: 'var(--accent-cyan)',
                        }}>
                            💡 Try next: &quot;{summary.nextQuery}&quot;
                        </div>
                    )}
                </div>
            ) : (
                <div>
                    <p style={{ color: 'var(--text-secondary)', fontSize: '14px', marginBottom: '16px' }}>
                        {naturalSummary || 'Query results loaded. Click "Summarize Results" for AI analysis.'}
                    </p>
                    {records && records.length > 0 && (
                        <div style={{ fontSize: '13px', color: 'var(--text-muted)' }}>
                            {records.length} records available · Use the Summarize button above for AI insights
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}
