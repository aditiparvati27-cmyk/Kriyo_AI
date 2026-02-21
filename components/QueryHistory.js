'use client';

export default function QueryHistory({ history, savedWorkflows, onSelectQuery, onDeleteWorkflow }) {
    return (
        <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
            {/* Saved Workflows */}
            {savedWorkflows.length > 0 && (
                <div style={{ marginBottom: '24px' }}>
                    <div style={{
                        fontSize: '11px',
                        fontWeight: '700',
                        color: 'var(--text-muted)',
                        textTransform: 'uppercase',
                        letterSpacing: '0.1em',
                        marginBottom: '10px',
                        paddingLeft: '4px',
                    }}>
                        ⚡ Saved Workflows
                    </div>
                    {savedWorkflows.map((wf, i) => (
                        <div
                            key={i}
                            className="sidebar-item"
                            style={{ justifyContent: 'space-between' }}
                        >
                            <span
                                onClick={() => onSelectQuery(wf.query)}
                                style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
                                title={wf.query}
                            >
                                {wf.name || wf.query}
                            </span>
                            <button
                                onClick={() => onDeleteWorkflow(i)}
                                style={{
                                    background: 'none',
                                    border: 'none',
                                    color: 'var(--text-muted)',
                                    cursor: 'pointer',
                                    fontSize: '14px',
                                    padding: '0 4px',
                                    flexShrink: 0,
                                }}
                                title="Remove"
                            >
                                ×
                            </button>
                        </div>
                    ))}
                </div>
            )}

            {/* Query History */}
            <div>
                <div style={{
                    fontSize: '11px',
                    fontWeight: '700',
                    color: 'var(--text-muted)',
                    textTransform: 'uppercase',
                    letterSpacing: '0.1em',
                    marginBottom: '10px',
                    paddingLeft: '4px',
                }}>
                    🕐 Recent Queries
                </div>
                {history.length === 0 ? (
                    <p style={{
                        fontSize: '12px',
                        color: 'var(--text-muted)',
                        paddingLeft: '4px',
                        fontStyle: 'italic',
                    }}>
                        No queries yet
                    </p>
                ) : (
                    history.map((item, i) => (
                        <div
                            key={i}
                            className="sidebar-item"
                            onClick={() => onSelectQuery(item.query)}
                            title={item.query}
                        >
                            <span style={{ fontSize: '12px' }}>🔍</span>
                            <span style={{
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                                whiteSpace: 'nowrap',
                            }}>
                                {item.query}
                            </span>
                        </div>
                    ))
                )}
            </div>
        </div>
    );
}
