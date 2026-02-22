'use client';

/**
 * SchemaInfoDisplay — PRD Section 6.1 "schema-info" display mode
 * Shows schema question answers directly from cache.
 */
export default function SchemaInfoDisplay({ answer }) {
    if (!answer) return null;

    const renderFields = (fields) => {
        if (!fields || fields.length === 0) return <p style={{ color: 'var(--text-muted)', fontSize: '13px' }}>No fields found.</p>;
        
        return (
            <div style={{ overflowX: 'auto' }}>
                <table className="results-table">
                    <thead>
                        <tr>
                            <th>API Name</th>
                            <th>Label</th>
                            <th>Type</th>
                            <th>Custom</th>
                            <th>Values / Reference</th>
                        </tr>
                    </thead>
                    <tbody>
                        {fields.map((f, i) => (
                            <tr key={i}>
                                <td style={{ fontFamily: 'monospace', fontSize: '12px', color: 'var(--accent-blue-light)' }}>
                                    {f.name}
                                </td>
                                <td style={{ color: 'var(--text-primary)' }}>{f.label}</td>
                                <td style={{ color: 'var(--text-muted)', fontSize: '12px' }}>{f.type}</td>
                                <td>{f.custom ? <span style={{ color: '#fbbf24' }}>Custom</span> : <span style={{ color: 'var(--text-muted)' }}>Standard</span>}</td>
                                <td style={{ fontSize: '12px', color: 'var(--text-muted)', maxWidth: '200px' }}>
                                    {f.picklistValues?.length > 0 
                                        ? f.picklistValues.slice(0, 5).join(' · ') + (f.picklistValues.length > 5 ? '...' : '')
                                        : f.referenceTo?.length > 0
                                            ? `→ ${f.referenceTo.join(', ')}`
                                            : '—'}
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
        );
    };

    return (
        <div className="glass-card animate-fade-in" style={{ padding: '24px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '20px' }}>
                <span style={{ fontSize: '20px' }}>🗂️</span>
                <div>
                    <strong style={{ fontSize: '15px', color: 'var(--text-primary)' }}>
                        Schema Information
                    </strong>
                    {answer.object && (
                        <p style={{ 
                            fontSize: '12px', 
                            color: 'var(--accent-blue-light)', 
                            margin: '2px 0 0 0',
                            fontFamily: 'monospace',
                        }}>
                            {answer.object}
                        </p>
                    )}
                </div>
            </div>

            {answer.type === 'all-fields' && renderFields(answer.fields)}
            {answer.type === 'custom-fields' && (
                <div>
                    <div style={{ 
                        fontSize: '12px', 
                        color: 'var(--text-muted)', 
                        marginBottom: '12px',
                        background: 'rgba(251,191,36,0.08)',
                        padding: '6px 12px',
                        borderRadius: '6px',
                        display: 'inline-block',
                    }}>
                        {answer.fields?.length || 0} custom fields found
                    </div>
                    {renderFields(answer.fields)}
                </div>
            )}
            {answer.type === 'picklist-values' && (
                <div>
                    <div style={{ marginBottom: '8px', fontSize: '13px', color: 'var(--text-secondary)' }}>
                        <span style={{ color: 'var(--text-muted)' }}>Field: </span>
                        <span style={{ fontFamily: 'monospace', color: 'var(--accent-blue-light)' }}>{answer.field}</span>
                    </div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                        {(answer.values || []).map((val, i) => (
                            <span key={i} style={{
                                background: 'rgba(59,130,246,0.1)',
                                color: 'var(--text-primary)',
                                padding: '4px 12px',
                                borderRadius: '20px',
                                fontSize: '13px',
                                border: '1px solid rgba(59,130,246,0.2)',
                            }}>
                                {val}
                            </span>
                        ))}
                    </div>
                </div>
            )}
            {answer.type === 'relationships' && (
                <div>
                    {answer.graph?.parents?.length > 0 && (
                        <div style={{ marginBottom: '16px' }}>
                            <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginBottom: '8px', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Parent Objects (lookup to)</div>
                            {answer.graph.parents.map((p, i) => (
                                <div key={i} style={{ fontSize: '13px', color: 'var(--text-secondary)', padding: '4px 0' }}>
                                    <span style={{ color: 'var(--accent-cyan)' }}>→ {p.object}</span>
                                    <span style={{ color: 'var(--text-muted)', fontSize: '12px', marginLeft: '8px' }}>via {p.via}</span>
                                </div>
                            ))}
                        </div>
                    )}
                    {answer.graph?.children?.length > 0 && (
                        <div>
                            <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginBottom: '8px', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Child Objects (linked from)</div>
                            {answer.graph.children.map((c, i) => (
                                <div key={i} style={{ fontSize: '13px', color: 'var(--text-secondary)', padding: '4px 0' }}>
                                    <span style={{ color: '#34d399' }}>← {c.object}</span>
                                    <span style={{ color: 'var(--text-muted)', fontSize: '12px', marginLeft: '8px' }}>via {c.via}</span>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            )}
            {answer.type === 'not-found' && (
                <p style={{ color: 'var(--text-muted)', fontSize: '14px' }}>{answer.message}</p>
            )}
        </div>
    );
}
