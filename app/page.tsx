'use client';

import { useState, useEffect } from 'react';
import QueryInput from '@/components/QueryInput';
import ResultDisplay from '@/components/ResultDisplay';
import ActionBar from '@/components/ActionBar';
import QueryHistory from '@/components/QueryHistory';
import ResultContextBar from '@/components/ResultContextBar';
import QueryPlanViewer from '@/components/QueryPlanViewer';
import type {
  QueryResponse,
  HistoryItem,
  SavedWorkflow,
  SalesforceRecord,
  AISummary,
  EmailDraft,
} from '@/types';

type SchemaStatus = null | 'indexing' | 'ready' | 'error';

export default function Home() {
  const [query, setQuery] = useState<string>('');
  const [response, setResponse] = useState<QueryResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [queryHistory, setQueryHistory] = useState<HistoryItem[]>([]);
  const [savedWorkflows, setSavedWorkflows] = useState<SavedWorkflow[]>([]);
  const [selectedRows, setSelectedRows] = useState<number[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [aiSummary, setAiSummary] = useState<AISummary | null>(null);
  const [emailDrafts, setEmailDrafts] = useState<EmailDraft[]>([]);
  const [loadingAction, setLoadingAction] = useState<string | null>(null);
  const [showPlan, setShowPlan] = useState<boolean>(false);
  const [schemaStatus, setSchemaStatus] = useState<SchemaStatus>(null);

  // Load saved state from localStorage
  useEffect(() => {
    try {
      const saved = localStorage.getItem('kriyo-workflows');
      if (saved) setSavedWorkflows(JSON.parse(saved) as SavedWorkflow[]);
      const hist = localStorage.getItem('kriyo-history');
      if (hist) setQueryHistory(JSON.parse(hist) as HistoryItem[]);
    } catch {
      /* ignore */
    }
  }, []);

  // Handle a query submission
  const handleQuery = async (queryText: string): Promise<void> => {
    setQuery(queryText);
    setLoading(true);
    setError(null);
    setResponse(null);
    setSelectedRows([]);
    setAiSummary(null);
    setEmailDrafts([]);
    setShowPlan(false);

    try {
      const res = await fetch('/api/query', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: queryText }),
      });

      const data = (await res.json()) as QueryResponse;

      if (!res.ok) {
        throw new Error((data as { error?: string }).error || 'Query failed');
      }

      setResponse(data);

      // Add to history
      const newHistory: HistoryItem[] = [
        { query: queryText, timestamp: new Date().toISOString() },
        ...queryHistory.filter((h) => h.query !== queryText),
      ].slice(0, 10);
      setQueryHistory(newHistory);
      localStorage.setItem('kriyo-history', JSON.stringify(newHistory));

      // Auto-summarize for summary display mode
      if (data.displayMode === 'summary' && data.records?.length > 0) {
        handleSummarize(data.records);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  };

  const handleSummarize = async (recordsOverride?: SalesforceRecord[]): Promise<void> => {
    const records = recordsOverride || response?.records || [];
    if (!records || records.length === 0) return;
    setLoadingAction('summarize');
    try {
      const res = await fetch('/api/action', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'summarize', data: records.slice(0, 50) }),
      });
      const data = (await res.json()) as { success?: boolean; summary?: AISummary; error?: string };
      if (data.success) {
        setAiSummary(data.summary || null);
      } else {
        setError(data.error || 'Summarization failed');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoadingAction(null);
    }
  };

  const handleDraftEmails = async (records: SalesforceRecord[]): Promise<void> => {
    setLoadingAction('emails');
    try {
      const res = await fetch('/api/action', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'draft_emails', records }),
      });
      const data = (await res.json()) as {
        success?: boolean;
        emails?: EmailDraft[];
        error?: string;
      };
      if (data.success) {
        setEmailDrafts(data.emails || []);
      } else {
        setError(data.error || 'Email drafting failed');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoadingAction(null);
    }
  };

  const handleBulkUpdate = async (records: SalesforceRecord[]): Promise<void> => {
    setLoadingAction('update');
    try {
      const updates = records.map((r) => ({
        Id: r.Id,
        Status: 'Working - Contacted',
      }));
      const res = await fetch('/api/action', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'bulk_update', object: 'Lead', records: updates }),
      });
      const data = (await res.json()) as { success?: boolean; error?: string };
      if (data.success) {
        setError(null);
        handleQuery(query); // Refresh
      } else {
        setError(data.error || 'Bulk update failed');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoadingAction(null);
    }
  };

  const handleSaveWorkflow = (): void => {
    const name = prompt('Name this workflow:');
    if (!name) return;
    const newWorkflows: SavedWorkflow[] = [...savedWorkflows, { name, query }];
    setSavedWorkflows(newWorkflows);
    localStorage.setItem('kriyo-workflows', JSON.stringify(newWorkflows));
  };

  const handleDeleteWorkflow = (idx: number): void => {
    const newWorkflows = savedWorkflows.filter((_, i) => i !== idx);
    setSavedWorkflows(newWorkflows);
    localStorage.setItem('kriyo-workflows', JSON.stringify(newWorkflows));
  };

  const handleReindexSchema = async (): Promise<void> => {
    setSchemaStatus('indexing');
    try {
      const res = await fetch('/api/schema/refresh', { method: 'POST' });
      const data = (await res.json()) as { success?: boolean };
      if (data.success) {
        setSchemaStatus('ready');
        setTimeout(() => setSchemaStatus(null), 3000);
      } else {
        setSchemaStatus('error');
      }
    } catch {
      setSchemaStatus('error');
    }
  };

  // Get records from response for action bar
  const records: SalesforceRecord[] = response?.records || response?.results?.[0]?.records || [];
  const _selectedRecords = selectedRows
    .map((i) => records[i])
    .filter(Boolean) as SalesforceRecord[];

  return (
    <div style={{ display: 'flex', minHeight: '100vh', position: 'relative', zIndex: 1 }}>
      {/* Sidebar */}
      <aside
        style={{
          width: '280px',
          flexShrink: 0,
          borderRight: '1px solid var(--border-color)',
          padding: '24px 16px',
          background: 'rgba(15, 23, 42, 0.8)',
          backdropFilter: 'blur(12px)',
          overflowY: 'auto',
          display: 'flex',
          flexDirection: 'column',
        }}
      >
        {/* Logo */}
        <div style={{ marginBottom: '32px', paddingLeft: '4px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '4px' }}>
            <div
              style={{
                width: '32px',
                height: '32px',
                borderRadius: '8px',
                background: 'var(--accent-gradient)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '16px',
                fontWeight: '800',
                color: 'white',
              }}
            >
              K
            </div>
            <span
              style={{
                fontSize: '18px',
                fontWeight: '700',
                background: 'var(--accent-gradient)',
                WebkitBackgroundClip: 'text',
                WebkitTextFillColor: 'transparent',
              }}
            >
              Kriyo AI
            </span>
          </div>
          <p
            style={{ fontSize: '11px', color: 'var(--text-muted)', margin: 0, paddingLeft: '42px' }}
          >
            Salesforce Query Intelligence
          </p>
        </div>

        <QueryHistory
          history={queryHistory}
          savedWorkflows={savedWorkflows}
          onSelectQuery={handleQuery}
          onDeleteWorkflow={handleDeleteWorkflow}
        />

        {/* Schema re-index button at bottom of sidebar */}
        <div
          style={{
            marginTop: 'auto',
            paddingTop: '16px',
            borderTop: '1px solid var(--border-color)',
          }}
        >
          <button
            onClick={handleReindexSchema}
            disabled={schemaStatus === 'indexing'}
            style={{
              width: '100%',
              background: 'none',
              border: '1px solid var(--border-color)',
              color:
                schemaStatus === 'ready'
                  ? '#34d399'
                  : schemaStatus === 'error'
                    ? '#f87171'
                    : 'var(--text-muted)',
              padding: '8px 12px',
              borderRadius: '8px',
              cursor: schemaStatus === 'indexing' ? 'wait' : 'pointer',
              fontSize: '12px',
              fontFamily: 'inherit',
              textAlign: 'left',
            }}
          >
            {schemaStatus === 'indexing'
              ? '⏳ Re-indexing schema...'
              : schemaStatus === 'ready'
                ? '✅ Schema re-indexed!'
                : schemaStatus === 'error'
                  ? '❌ Re-index failed'
                  : '🔄 Re-index schema'}
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main
        style={{
          flex: 1,
          padding: '32px 40px',
          maxWidth: '1000px',
          margin: '0 auto',
          width: '100%',
        }}
      >
        {/* Header */}
        <div style={{ marginBottom: '32px' }}>
          <h1
            style={{
              fontSize: '28px',
              fontWeight: '700',
              marginBottom: '8px',
              background: 'linear-gradient(135deg, #f1f5f9, #94a3b8)',
              WebkitBackgroundClip: 'text',
              WebkitTextFillColor: 'transparent',
            }}
          >
            Ask your CRM anything
          </h1>
          <p style={{ color: 'var(--text-muted)', fontSize: '14px', margin: 0 }}>
            Natural language queries · Multi-object joins · Schema-aware · No SOQL required
          </p>
        </div>

        {/* Query Input */}
        <div style={{ marginBottom: '24px' }}>
          <QueryInput onSubmit={handleQuery} loading={loading} />
        </div>

        {/* Error */}
        {error && (
          <div className="toast-error animate-fade-in" style={{ marginBottom: '16px' }}>
            ⚠️ {error}
          </div>
        )}

        {/* Results area */}
        {(response || loading) && (
          <div>
            {loading ? (
              <div className="glass-card" style={{ padding: '48px 24px', textAlign: 'center' }}>
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'center',
                    gap: '4px',
                    marginBottom: '16px',
                  }}
                >
                  <span className="loading-dot" />
                  <span className="loading-dot" />
                  <span className="loading-dot" />
                </div>
                <p style={{ color: 'var(--text-secondary)', fontSize: '14px', margin: 0 }}>
                  Understanding your question and querying Salesforce...
                </p>
                <p style={{ color: 'var(--text-muted)', fontSize: '12px', margin: '8px 0 0 0' }}>
                  First query bootstraps org schema (takes ~30s). Subsequent queries are fast.
                </p>
              </div>
            ) : (
              response && (
                <div className="animate-fade-in">
                  {/* Context bar */}
                  {response.displayMode !== 'schema-info' && (
                    <ResultContextBar
                      count={response.count ?? null}
                      naturalSummary={response.naturalSummary ?? ''}
                      displayMode={response.displayMode}
                      soqlLog={response.soqlLog ?? []}
                      onShowPlan={() => setShowPlan(!showPlan)}
                    />
                  )}

                  {/* Action bar (only for table results) */}
                  {records.length > 0 && response.displayMode !== 'schema-info' && (
                    <div style={{ marginBottom: '16px' }}>
                      <ActionBar
                        results={records}
                        selectedRows={selectedRows}
                        query={query}
                        onSummarize={handleSummarize}
                        onDraftEmails={handleDraftEmails}
                        onBulkUpdate={handleBulkUpdate}
                        onSaveWorkflow={handleSaveWorkflow}
                        aiSummary={aiSummary}
                        emailDrafts={emailDrafts}
                        loadingAction={loadingAction}
                      />
                    </div>
                  )}

                  {/* Query plan viewer (collapsible) */}
                  {showPlan && response.soqlLog && response.soqlLog.length > 0 && (
                    <QueryPlanViewer plan={response.plan ?? undefined} soqlLog={response.soqlLog} />
                  )}

                  {/* Main result display — routes to correct component */}
                  <ResultDisplay
                    response={response}
                    selectedRows={selectedRows}
                    onSelectRows={setSelectedRows}
                    aiSummary={aiSummary}
                    columns={response.columns}
                  />

                  {/* Zero results hint */}
                  {response.count === 0 && response.displayMode !== 'schema-info' && (
                    <div
                      style={{
                        marginTop: '16px',
                        padding: '12px 16px',
                        background: 'rgba(251,191,36,0.05)',
                        border: '1px solid rgba(251,191,36,0.15)',
                        borderRadius: '8px',
                        fontSize: '13px',
                        color: 'var(--text-muted)',
                      }}
                    >
                      💡 No records found. Try broadening your date range or removing a filter.
                    </div>
                  )}
                </div>
              )
            )}
          </div>
        )}

        {/* Empty state */}
        {!response && !loading && !error && (
          <div style={{ textAlign: 'center', padding: '64px 24px', color: 'var(--text-muted)' }}>
            <div style={{ fontSize: '64px', marginBottom: '16px', opacity: 0.3 }}>⚡</div>
            <p style={{ fontSize: '15px', marginBottom: '8px' }}>
              Type a question or click a starter query above
            </p>
            <p style={{ fontSize: '13px' }}>
              Examples: &quot;Show me leads from this week&quot; · &quot;Top 3 deals per
              account&quot; · &quot;What fields do we have on Lead?&quot;
            </p>
          </div>
        )}
      </main>
    </div>
  );
}
