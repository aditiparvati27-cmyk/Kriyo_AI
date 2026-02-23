'use client';

import { useState } from 'react';
import type { SalesforceRecord, AISummary, EmailDraft } from '@/types';

interface ActionBarProps {
  results: SalesforceRecord[];
  selectedRows: number[];
  onSummarize: () => void;
  onDraftEmails: (records: SalesforceRecord[]) => void;
  onBulkUpdate: (records: SalesforceRecord[]) => void;
  onSaveWorkflow: () => void;
  query: string;
  aiSummary: AISummary | null;
  emailDrafts: EmailDraft[];
  loadingAction: string | null;
}

export default function ActionBar({
  results,
  selectedRows,
  onSummarize,
  onDraftEmails,
  onBulkUpdate,
  onSaveWorkflow,
  query,
  aiSummary,
  emailDrafts,
  loadingAction,
}: ActionBarProps) {
  const [showEmails, setShowEmails] = useState(false);

  if (!results || results.length === 0) return null;

  const selectedRecords = selectedRows.map((i) => results[i]).filter(Boolean);

  const handleExportCSV = (): void => {
    const cols = Object.keys(results[0]);
    const header = cols.join(',');
    const rows = results.map((r) =>
      cols
        .map((c) => {
          const val = r[c] ?? '';
          return `"${String(val).replace(/"/g, '""')}"`;
        })
        .join(',')
    );
    const csv = [header, ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `kriyo-results-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="animate-fade-in">
      {/* Action buttons */}
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          gap: '8px',
          marginBottom: '16px',
        }}
      >
        <button className="btn-secondary" onClick={handleExportCSV}>
          📥 Export CSV
        </button>
        <button className="btn-secondary" onClick={onSaveWorkflow} disabled={!query}>
          💾 Save Workflow
        </button>
        <button
          className="btn-secondary"
          onClick={onSummarize}
          disabled={loadingAction === 'summarize'}
        >
          {loadingAction === 'summarize' ? '⏳ Summarizing...' : '🧠 Summarize Results'}
        </button>
        {selectedRecords.length > 0 && (
          <>
            <button
              className="btn-secondary"
              onClick={() => onDraftEmails(selectedRecords)}
              disabled={loadingAction === 'emails'}
            >
              {loadingAction === 'emails'
                ? '⏳ Drafting...'
                : `✉️ Draft Emails (${selectedRecords.length})`}
            </button>
            <button
              className="btn-secondary"
              onClick={() => onBulkUpdate(selectedRecords)}
              disabled={loadingAction === 'update'}
            >
              {loadingAction === 'update'
                ? '⏳ Updating...'
                : `📝 Mark as Contacted (${selectedRecords.length})`}
            </button>
          </>
        )}
      </div>

      {/* AI Summary */}
      {aiSummary && (
        <div className="summary-card animate-fade-in" style={{ marginBottom: '16px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '12px' }}>
            <span style={{ fontSize: '18px' }}>🧠</span>
            <strong style={{ fontSize: '14px' }}>AI Summary</strong>
          </div>
          <p
            style={{
              color: 'var(--text-primary)',
              fontSize: '14px',
              margin: '0 0 12px 0',
              lineHeight: '1.6',
            }}
          >
            {aiSummary.summary}
          </p>
          {aiSummary.insights && aiSummary.insights.length > 0 && (
            <div style={{ marginBottom: '12px' }}>
              <strong
                style={{
                  fontSize: '12px',
                  color: 'var(--text-secondary)',
                  textTransform: 'uppercase',
                  letterSpacing: '0.05em',
                }}
              >
                Key Insights
              </strong>
              <ul
                style={{
                  margin: '8px 0 0 0',
                  paddingLeft: '18px',
                  color: 'var(--text-primary)',
                  fontSize: '13px',
                }}
              >
                {aiSummary.insights.map((ins, i) => (
                  <li key={i} style={{ marginBottom: '4px' }}>
                    {ins}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {aiSummary.nextQuery && (
            <div
              style={{
                background: 'rgba(6, 182, 212, 0.1)',
                padding: '8px 12px',
                borderRadius: '8px',
                fontSize: '13px',
                color: 'var(--accent-cyan)',
              }}
            >
              💡 Try next: &quot;{aiSummary.nextQuery}&quot;
            </div>
          )}
        </div>
      )}

      {/* Email Drafts */}
      {emailDrafts && emailDrafts.length > 0 && (
        <div
          className="glass-card animate-fade-in"
          style={{ padding: '20px', marginBottom: '16px' }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              marginBottom: '16px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span style={{ fontSize: '18px' }}>✉️</span>
              <strong style={{ fontSize: '14px' }}>Draft Emails ({emailDrafts.length})</strong>
            </div>
            <button className="btn-secondary" onClick={() => setShowEmails(!showEmails)}>
              {showEmails ? 'Collapse' : 'Expand'}
            </button>
          </div>
          {showEmails &&
            emailDrafts.map((draft, i) => (
              <div
                key={i}
                style={{
                  background: 'var(--bg-primary)',
                  border: '1px solid var(--border-color)',
                  borderRadius: '10px',
                  padding: '16px',
                  marginBottom: '12px',
                }}
              >
                <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginBottom: '4px' }}>
                  To: {draft.firstName}
                </div>
                <div
                  style={{
                    fontSize: '14px',
                    fontWeight: '600',
                    color: 'var(--accent-blue-light)',
                    marginBottom: '8px',
                  }}
                >
                  {draft.emailSubject}
                </div>
                <p
                  style={{
                    fontSize: '13px',
                    color: 'var(--text-secondary)',
                    lineHeight: '1.6',
                    margin: 0,
                  }}
                >
                  {draft.emailBody}
                </p>
              </div>
            ))}
        </div>
      )}
    </div>
  );
}
