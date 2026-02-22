'use client';

/**
 * ResultContextBar — PRD Section 6.3
 * Shows plain English description of what Kriyo found above results.
 */
export default function ResultContextBar({ count, naturalSummary, displayMode, soqlLog, onShowPlan }) {
    return (
        <div style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            padding: '10px 16px',
            background: 'rgba(59, 130, 246, 0.06)',
            border: '1px solid rgba(59, 130, 246, 0.15)',
            borderRadius: '10px',
            marginBottom: '12px',
        }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <span style={{ fontSize: '14px', color: 'var(--accent-blue-light)' }}>✦</span>
                <span style={{ fontSize: '13px', color: 'var(--text-secondary)' }}>
                    {naturalSummary || `Found ${count?.toLocaleString() || 0} records`}
                </span>
                {count != null && (
                    <span style={{
                        background: 'rgba(59, 130, 246, 0.15)',
                        color: 'var(--accent-blue-light)',
                        padding: '2px 8px',
                        borderRadius: '10px',
                        fontSize: '11px',
                    }}>
                        {count.toLocaleString()} {count === 1 ? 'record' : 'records'}
                    </span>
                )}
            </div>
            <div style={{ display: 'flex', gap: '8px' }}>
                {soqlLog && soqlLog.length > 0 && onShowPlan && (
                    <button
                        onClick={onShowPlan}
                        style={{
                            background: 'none',
                            border: '1px solid var(--border-color)',
                            color: 'var(--text-muted)',
                            padding: '3px 10px',
                            borderRadius: '6px',
                            cursor: 'pointer',
                            fontSize: '11px',
                            fontFamily: 'inherit',
                        }}
                    >
                        How was this built?
                    </button>
                )}
            </div>
        </div>
    );
}
