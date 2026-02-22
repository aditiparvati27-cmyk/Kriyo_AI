'use client';

import { useState } from 'react';

export default function ResultsTable({ results, selectedRows, onSelectRows, displayColumns }) {
    const [sortConfig, setSortConfig] = useState({ key: null, direction: 'asc' });
    const [showAllColumns, setShowAllColumns] = useState(false);

    if (!results || results.length === 0) {
        return (
            <div className="glass-card animate-fade-in" style={{
                padding: '48px 24px',
                textAlign: 'center',
            }}>
                <div style={{ fontSize: '48px', marginBottom: '16px' }}>📊</div>
                <p style={{ color: 'var(--text-secondary)', fontSize: '15px' }}>
                    No results found. Try adjusting your query.
                </p>
            </div>
        );
    }

    // Determine which columns to show
    const allColumns = Object.keys(results[0]);
    const hiddenSystem = new Set(['IsDeleted', 'MasterRecordId', 'SystemModstamp', 'LastModifiedById', 'CreatedById', 'LastViewedDate', 'LastReferencedDate']);
    
    let displayCols;
    if (showAllColumns) {
        displayCols = allColumns.filter(c => c !== 'Id' && !hiddenSystem.has(c));
    } else if (displayColumns && displayColumns.length > 0) {
        displayCols = displayColumns.filter(c => c !== 'Id');
    } else {
        // Fallback: show up to 8 non-system fields
        displayCols = allColumns
            .filter(c => c !== 'Id' && !hiddenSystem.has(c))
            .slice(0, 8);
    }

    const hasMoreColumns = allColumns.filter(c => c !== 'Id' && !hiddenSystem.has(c)).length > displayCols.length;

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

    const isAllSelected = selectedRows && selectedRows.length === results.length;

    const toggleAll = () => {
        if (!onSelectRows) return;
        if (isAllSelected) {
            onSelectRows([]);
        } else {
            onSelectRows(results.map((_, i) => i));
        }
    };

    const toggleRow = (idx) => {
        if (!onSelectRows) return;
        if (selectedRows.includes(idx)) {
            onSelectRows(selectedRows.filter(i => i !== idx));
        } else {
            onSelectRows([...selectedRows, idx]);
        }
    };

    // Format cell value
    const formatCell = (val, col) => {
        if (val === null || val === undefined) {
            return <span style={{ color: 'var(--text-muted)', fontStyle: 'italic' }}>—</span>;
        }
        if (typeof val === 'boolean') return val ? '✅' : '❌';
        if (typeof val === 'object') return val.Name || val.name || JSON.stringify(val);
        
        // Format dates
        if (typeof val === 'string' && val.match(/^\d{4}-\d{2}-\d{2}T/)) {
            return new Date(val).toLocaleDateString();
        }
        
        // Format amounts
        if (typeof val === 'number' && (col.toLowerCase().includes('amount') || col.toLowerCase().includes('revenue'))) {
            return `$${val.toLocaleString()}`;
        }
        
        return String(val);
    };

    return (
        <div className="glass-card animate-fade-in" style={{ overflow: 'hidden' }}>
            <div style={{
                padding: '12px 20px',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                borderBottom: '1px solid var(--border-color)',
            }}>
                <span style={{ fontSize: '13px', color: 'var(--text-secondary)' }}>
                    Showing <strong style={{ color: 'var(--accent-blue-light)' }}>{results.length}</strong> records
                    {selectedRows && selectedRows.length > 0 && (
                        <span> · <strong style={{ color: 'var(--accent-cyan)' }}>{selectedRows.length}</strong> selected</span>
                    )}
                </span>
                {hasMoreColumns && (
                    <button
                        onClick={() => setShowAllColumns(!showAllColumns)}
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
                        {showAllColumns ? 'Show fewer columns' : `Show all columns (${allColumns.filter(c => c !== 'Id' && !hiddenSystem.has(c)).length})`}
                    </button>
                )}
            </div>

            <div style={{ overflowX: 'auto', maxHeight: '450px', overflowY: 'auto' }}>
                <table className="results-table">
                    <thead>
                        <tr>
                            {onSelectRows && (
                                <th style={{ width: '40px' }}>
                                    <input
                                        type="checkbox"
                                        className="custom-checkbox"
                                        checked={isAllSelected}
                                        onChange={toggleAll}
                                    />
                                </th>
                            )}
                            {displayCols.map(col => (
                                <th
                                    key={col}
                                    onClick={() => handleSort(col)}
                                    style={{ cursor: 'pointer', userSelect: 'none' }}
                                >
                                    {col.replace(/([A-Z])/g, ' $1').replace(/__c$/, '').trim()}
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
                                background: selectedRows && selectedRows.includes(idx)
                                    ? 'rgba(59, 130, 246, 0.08)' : undefined,
                            }}>
                                {onSelectRows && (
                                    <td>
                                        <input
                                            type="checkbox"
                                            className="custom-checkbox"
                                            checked={selectedRows ? selectedRows.includes(idx) : false}
                                            onChange={() => toggleRow(idx)}
                                        />
                                    </td>
                                )}
                                {displayCols.map(col => (
                                    <td key={col} title={String(row[col] ?? '')}>
                                        {formatCell(row[col], col)}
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
