'use client';

import { useState } from 'react';

/**
 * QueryPlanViewer — PRD Section 8.3
 * Shows step-by-step breakdown of how a multi-step query was built.
 */
export default function QueryPlanViewer({ plan, soqlLog }) {
    const [expanded, setExpanded] = useState(false);

    if (!soqlLog || soqlLog.length === 0) return null;

    const formatSOQL = (soql) => {
        if (!soql) return '';
        const keywords = ['SELECT', 'FROM', 'WHERE', 'AND', 'OR', 'NOT', 'LIKE', 'IN', 'NOT IN', 'LIMIT', 'ORDER BY', 'GROUP BY', 'HAVING', 'COUNT', 'SUM', 'AVG', 'MAX', 'MIN', 'ASC', 'DESC', 'NULL', 'TRUE', 'FALSE'];
        let formatted = soql;
        keywords.forEach(kw => {
            formatted = formatted.replace(
                new RegExp(`\\b${kw}\\b`, 'g'),
                `<span class="keyword">${kw}</span>`
            );
        });
        return formatted;
    };

    return (
        <div style={{ marginBottom: '16px' }} className="animate-fade-in">
            <button
                onClick={() => setExpanded(!expanded)}
                style={{
                    background: 'none',
                    border: 'none',
                    color: 'var(--text-muted)',
                    cursor: 'pointer',
                    fontSize: '12px',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                    padding: '4px 0',
                    fontFamily: 'inherit',
                }}
            >
                <span style={{
                    transform: expanded ? 'rotate(90deg)' : 'rotate(0)',
                    transition: 'transform 0.2s ease',
                    display: 'inline-block',
                }}>▶</span>
                How Kriyo built this
                <span style={{
                    background: 'rgba(6, 182, 212, 0.15)',
                    color: 'var(--accent-cyan)',
                    padding: '2px 8px',
                    borderRadius: '10px',
                    fontSize: '11px',
                }}>
                    {soqlLog.length} {soqlLog.length === 1 ? 'query' : 'queries'}
                </span>
            </button>

            {expanded && (
                <div style={{ marginTop: '12px' }} className="animate-fade-in">
                    {soqlLog.map((log, idx) => (
                        <div key={idx} style={{
                            marginBottom: '12px',
                            background: 'var(--bg-primary)',
                            border: '1px solid var(--border-color)',
                            borderRadius: '8px',
                            overflow: 'hidden',
                        }}>
                            <div style={{
                                padding: '8px 12px',
                                background: 'rgba(6, 182, 212, 0.05)',
                                borderBottom: '1px solid var(--border-color)',
                                display: 'flex',
                                alignItems: 'center',
                                gap: '8px',
                            }}>
                                <span style={{
                                    width: '20px',
                                    height: '20px',
                                    borderRadius: '50%',
                                    background: 'var(--accent-gradient)',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    fontSize: '11px',
                                    color: 'white',
                                    fontWeight: '700',
                                    flexShrink: 0,
                                }}>
                                    {idx + 1}
                                </span>
                                <span style={{ fontSize: '13px', color: 'var(--text-secondary)', fontWeight: '500' }}>
                                    {log.stepName || `Step ${idx + 1}`}
                                </span>
                                {log.count != null && (
                                    <span style={{
                                        marginLeft: 'auto',
                                        fontSize: '11px',
                                        color: 'var(--text-muted)',
                                    }}>
                                        {log.count} records
                                    </span>
                                )}
                                {log.error && (
                                    <span style={{ color: '#f87171', fontSize: '11px', marginLeft: 'auto' }}>
                                        ⚠ Error: {log.error.substring(0, 50)}
                                    </span>
                                )}
                            </div>
                            <div style={{ padding: '12px', position: 'relative' }}>
                                <button
                                    onClick={() => navigator.clipboard.writeText(log.soql)}
                                    style={{
                                        position: 'absolute',
                                        top: '8px',
                                        right: '8px',
                                        background: 'rgba(255,255,255,0.1)',
                                        border: 'none',
                                        color: 'var(--text-muted)',
                                        padding: '3px 8px',
                                        borderRadius: '4px',
                                        cursor: 'pointer',
                                        fontSize: '11px',
                                    }}
                                >
                                    📋
                                </button>
                                <code style={{
                                    display: 'block',
                                    fontFamily: 'var(--font-mono, monospace)',
                                    fontSize: '12px',
                                    color: 'var(--text-primary)',
                                    lineHeight: '1.6',
                                    whiteSpace: 'pre-wrap',
                                    wordBreak: 'break-word',
                                }}
                                    dangerouslySetInnerHTML={{ __html: formatSOQL(log.soql) }}
                                />
                            </div>
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
}
