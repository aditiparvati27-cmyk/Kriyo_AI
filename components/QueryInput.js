'use client';

import { useState } from 'react';

const STARTER_QUERIES = [
    "Show me all leads from this week",
    "Find leads with no follow-up activity in 30 days",
    "List open opportunities over $10,000",
    "How many leads came from our website this month?",
];

export default function QueryInput({ onSubmit, loading }) {
    const [query, setQuery] = useState('');

    const handleSubmit = (e) => {
        e.preventDefault();
        if (query.trim() && !loading) {
            onSubmit(query.trim());
        }
    };

    const handleKeyDown = (e) => {
        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            handleSubmit(e);
        }
    };

    return (
        <div className="animate-fade-in">
            <form onSubmit={handleSubmit}>
                <div className="relative">
                    <div className="glass-card p-1" style={{
                        background: loading
                            ? 'linear-gradient(135deg, rgba(59, 130, 246, 0.15), rgba(6, 182, 212, 0.15))'
                            : 'var(--bg-card)'
                    }}>
                        <div className="flex items-center gap-3 px-4 py-2">
                            <div className="text-xl">
                                {loading ? (
                                    <div className="animate-pulse-glow">⚡</div>
                                ) : (
                                    <span style={{ opacity: 0.5 }}>🔍</span>
                                )}
                            </div>
                            <textarea
                                value={query}
                                onChange={(e) => setQuery(e.target.value)}
                                onKeyDown={handleKeyDown}
                                placeholder="Ask about your Salesforce data in plain English..."
                                disabled={loading}
                                rows={1}
                                style={{
                                    flex: 1,
                                    background: 'transparent',
                                    border: 'none',
                                    outline: 'none',
                                    color: 'var(--text-primary)',
                                    fontSize: '15px',
                                    fontFamily: 'inherit',
                                    resize: 'none',
                                    lineHeight: '1.5',
                                }}
                            />
                            <button
                                type="submit"
                                disabled={!query.trim() || loading}
                                className="btn-glow"
                                style={{ flexShrink: 0 }}
                            >
                                {loading ? (
                                    <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                                        <span className="loading-dot" />
                                        <span className="loading-dot" />
                                        <span className="loading-dot" />
                                    </span>
                                ) : (
                                    'Ask Kriyo'
                                )}
                            </button>
                        </div>
                    </div>
                </div>
            </form>

            {!loading && (
                <div style={{ marginTop: '16px', display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                    {STARTER_QUERIES.map((sq, i) => (
                        <button
                            key={i}
                            className="chip"
                            onClick={() => {
                                setQuery(sq);
                                onSubmit(sq);
                            }}
                        >
                            <span style={{ fontSize: '14px' }}>💡</span>
                            {sq}
                        </button>
                    ))}
                </div>
            )}
        </div>
    );
}
