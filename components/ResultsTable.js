'use client';

import { useState } from 'react';

export default function ResultsTable({ results, selectedRows, onSelectRows }) {
    const [sortConfig, setSortConfig] = useState({ key: null, direction: 'asc' });

    if (!results || results.length === 0) {
        return (
            <div className="glass-card animate-fade-in" style={{
                padding: '48px 24px',
                textAlign: 'center',
            }}>
                <div style={{ fontSize: '48px', marginBottom: '16px' }}>📊</div>
                <p style={{ color: 'var(--text-secondary)', fontSize: '15px' }}>
                    No results yet. Try asking a question above!
                </p>
            </div>
        );
    }

    // Get columns (exclude Id from display, keep in data)
    const allColumns = Object.keys(results[0]);
    const displayColumns = allColumns.filter(c => c !== 'Id');

    // Sorting
    const sortedResults = [...results].sort((a, b) => {
        if (!sortConfig.key) return 0;
        const aVal = a[sortConfig.key] ?? '';
        const bVal = b[sortConfig.key] ?? '';
        const comparison = String(aVal).localeCompare(String(bVal), undefined, { numeric: true });
        return sortConfig.direction === 'asc' ? comparison : -comparison;
    });

    const handleSort = (key) => {
        setSortConfig(prev => ({
            key,
            direction: prev.key === key && prev.direction === 'asc' ? 'desc' : 'asc',
        }));
    };

    const isAllSelected = selectedRows.length === results.length;

    const toggleAll = () => {
        if (isAllSelected) {
            onSelectRows([]);
        } else {
            onSelectRows(results.map((_, i) => i));
        }
    };

    const toggleRow = (idx) => {
        if (selectedRows.includes(idx)) {
            onSelectRows(selectedRows.filter(i => i !== idx));
        } else {
            onSelectRows([...selectedRows, idx]);
        }
    };

    return (
        <div className="glass-card animate-fade-in" style={{ overflow: 'hidden' }}>
            <div style={{
                padding: '16px 20px',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                borderBottom: '1px solid var(--border-color)',
            }}>
                <span style={{ fontSize: '13px', color: 'var(--text-secondary)' }}>
                    Showing <strong style={{ color: 'var(--accent-blue-light)' }}>{results.length}</strong> results
                    {selectedRows.length > 0 && (
                        <span> · <strong style={{ color: 'var(--accent-cyan)' }}>{selectedRows.length}</strong> selected</span>
                    )}
                </span>
            </div>

            <div style={{ overflowX: 'auto', maxHeight: '400px', overflowY: 'auto' }}>
                <table className="results-table">
                    <thead>
                        <tr>
                            <th style={{ width: '40px' }}>
                                <input
                                    type="checkbox"
                                    className="custom-checkbox"
                                    checked={isAllSelected}
                                    onChange={toggleAll}
                                />
                            </th>
                            {displayColumns.map(col => (
                                <th
                                    key={col}
                                    onClick={() => handleSort(col)}
                                    style={{ cursor: 'pointer', userSelect: 'none' }}
                                >
                                    {col}
                                    {sortConfig.key === col && (
                                        <span style={{ marginLeft: '4px' }}>
                                            {sortConfig.direction === 'asc' ? '↑' : '↓'}
                                        </span>
                                    )}
                                </th>
                            ))}
                        </tr>
                    </thead>
                    <tbody>
                        {sortedResults.map((row, idx) => (
                            <tr key={idx} style={{
                                background: selectedRows.includes(idx) ? 'rgba(59, 130, 246, 0.08)' : undefined,
                            }}>
                                <td>
                                    <input
                                        type="checkbox"
                                        className="custom-checkbox"
                                        checked={selectedRows.includes(idx)}
                                        onChange={() => toggleRow(idx)}
                                    />
                                </td>
                                {displayColumns.map(col => (
                                    <td key={col} title={String(row[col] ?? '')}>
                                        {row[col] === null || row[col] === undefined ? (
                                            <span style={{ color: 'var(--text-muted)', fontStyle: 'italic' }}>—</span>
                                        ) : typeof row[col] === 'boolean' ? (
                                            row[col] ? '✅' : '❌'
                                        ) : typeof row[col] === 'object' ? (
                                            row[col].Name || row[col].name || JSON.stringify(row[col])
                                        ) : (
                                            String(row[col])
                                        )}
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
