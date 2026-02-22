'use client';

import { useState } from 'react';

/**
 * RankedGroupTable — PRD Section 6.1 "ranked-table" display mode
 * Shows parent groups with ranked children inside each group.
 * Used for: "Top 3 deals per account", "Best contacts per company"
 */
export default function RankedGroupTable({ results, plan }) {
    const [expandedGroups, setExpandedGroups] = useState({});

    if (!results || results.length === 0) {
        return (
            <div className="glass-card" style={{ padding: '48px 24px', textAlign: 'center' }}>
                <p style={{ color: 'var(--text-secondary)' }}>No results to display</p>
            </div>
        );
    }

    const records = results[0]?.records || results;
    
    // Try to detect parent/child structure from plan or field names
    let parentField = null;
    let parentNameField = null;

    if (plan?.steps?.length >= 2) {
        const childStep = plan.steps[1];
        const link = childStep?.linkages?.[0];
        if (link) {
            parentField = link.fromField; // e.g. 'AccountId'
            parentNameField = parentField.replace('Id', 'Name'); // e.g. 'AccountName'
        }
    }

    // Group records by parent
    const groups = {};
    for (const record of records) {
        // Look for step1_ prefixed fields (from stitching)
        const parentId = record['step1_Id'] || record[parentField] || 'unknown';
        const parentName = record['step1_Name'] || record[parentNameField] || parentId;

        if (!groups[parentId]) {
            groups[parentId] = {
                id: parentId,
                name: parentName,
                children: [],
                // Capture any parent-level numeric totals
                total: 0,
            };
        }
        groups[parentId].children.push(record);
    }

    // Calculate totals
    for (const group of Object.values(groups)) {
        group.total = group.children.reduce((acc, c) => {
            const amount = c.step2_Amount || c.Amount || c.amount || 0;
            return acc + (typeof amount === 'number' ? amount : 0);
        }, 0);
    }

    const groupList = Object.values(groups);
    const allExpanded = Object.keys(expandedGroups).length === 0; // Default: all expanded

    const toggleGroup = (id) => {
        setExpandedGroups(prev => ({
            ...prev,
            [id]: !prev[id],
        }));
    };

    // Get child fields to display (exclude step-prefixed parent fields)
    const sampleChild = records[0] ? Object.keys(records[0])
        .filter(k => !k.startsWith('step1_') && k !== '_parentId' && k !== 'Id')
        .slice(0, 5) : [];

    return (
        <div className="glass-card animate-fade-in" style={{ overflow: 'hidden' }}>
            <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--border-color)' }}>
                <span style={{ fontSize: '13px', color: 'var(--text-secondary)' }}>
                    <strong style={{ color: 'var(--accent-blue-light)' }}>{groupList.length}</strong> groups
                    · <strong style={{ color: 'var(--accent-blue-light)' }}>{records.length}</strong> total records
                </span>
            </div>

            <div style={{ maxHeight: '500px', overflowY: 'auto' }}>
                {groupList.map((group, gIdx) => {
                    const isExpanded = !(expandedGroups[group.id] === false);

                    return (
                        <div key={group.id} style={{
                            borderBottom: '1px solid var(--border-color)',
                        }}>
                            {/* Group header */}
                            <div
                                onClick={() => toggleGroup(group.id)}
                                style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: '12px',
                                    padding: '12px 20px',
                                    cursor: 'pointer',
                                    background: 'rgba(59, 130, 246, 0.04)',
                                }}
                            >
                                <span style={{
                                    transform: isExpanded ? 'rotate(90deg)' : 'rotate(0)',
                                    transition: 'transform 0.15s',
                                    color: 'var(--text-muted)',
                                    fontSize: '12px',
                                }}>▶</span>
                                <strong style={{ color: 'var(--text-primary)', fontSize: '14px' }}>
                                    {group.name}
                                </strong>
                                <span style={{ marginLeft: 'auto', fontSize: '12px', color: 'var(--text-muted)' }}>
                                    {group.children.length} records
                                    {group.total > 0 && (
                                        <span style={{ marginLeft: '12px', color: 'var(--accent-blue-light)' }}>
                                            ${group.total.toLocaleString()}
                                        </span>
                                    )}
                                </span>
                            </div>

                            {/* Child records */}
                            {isExpanded && (
                                <div style={{ padding: '0 20px 12px 40px' }}>
                                    {group.children.map((child, cIdx) => (
                                        <div key={cIdx} style={{
                                            display: 'flex',
                                            alignItems: 'center',
                                            gap: '12px',
                                            padding: '8px 0',
                                            borderBottom: cIdx < group.children.length - 1
                                                ? '1px solid rgba(255,255,255,0.03)' : 'none',
                                        }}>
                                            <span style={{
                                                width: '20px',
                                                height: '20px',
                                                borderRadius: '50%',
                                                background: cIdx === 0 ? 'rgba(251,191,36,0.2)'
                                                    : cIdx === 1 ? 'rgba(156,163,175,0.2)'
                                                    : 'rgba(180,83,9,0.2)',
                                                color: cIdx === 0 ? '#fbbf24' : cIdx === 1 ? '#9ca3af' : '#b45309',
                                                display: 'flex',
                                                alignItems: 'center',
                                                justifyContent: 'center',
                                                fontSize: '11px',
                                                fontWeight: '700',
                                                flexShrink: 0,
                                            }}>
                                                {cIdx + 1}
                                            </span>
                                            <div style={{ flex: 1, fontSize: '13px' }}>
                                                {Object.entries(child)
                                                    .filter(([k]) => !k.startsWith('step1_') && k !== '_parentId' && k !== 'Id')
                                                    .slice(0, 4)
                                                    .map(([k, v]) => (
                                                        <span key={k} style={{ marginRight: '16px', color: 'var(--text-secondary)' }}>
                                                            <span style={{ color: 'var(--text-muted)', marginRight: '4px' }}>
                                                                {k.replace('step2_', '').replace(/([A-Z])/g, ' $1').trim()}:
                                                            </span>
                                                            {typeof v === 'number' 
                                                                ? k.toLowerCase().includes('amount') || k.toLowerCase().includes('revenue')
                                                                    ? `$${v.toLocaleString()}`
                                                                    : v.toLocaleString()
                                                                : v == null ? '—' : String(v)}
                                                        </span>
                                                    ))
                                                }
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    );
                })}
            </div>
        </div>
    );
}
