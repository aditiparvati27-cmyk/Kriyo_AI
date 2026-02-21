'use client';

import { useState, useEffect } from 'react';
import QueryInput from '@/components/QueryInput';
import ResultsTable from '@/components/ResultsTable';
import ActionBar from '@/components/ActionBar';
import QueryHistory from '@/components/QueryHistory';

export default function Home() {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState(null);
  const [loading, setLoading] = useState(false);
  const [soqlGenerated, setSoqlGenerated] = useState('');
  const [queryHistory, setQueryHistory] = useState([]);
  const [savedWorkflows, setSavedWorkflows] = useState([]);
  const [selectedRows, setSelectedRows] = useState([]);
  const [error, setError] = useState(null);
  const [aiSummary, setAiSummary] = useState(null);
  const [emailDrafts, setEmailDrafts] = useState([]);
  const [showSoql, setShowSoql] = useState(false);
  const [loadingAction, setLoadingAction] = useState(null);
  const [resultCount, setResultCount] = useState(0);

  // Load saved workflows from localStorage
  useEffect(() => {
    try {
      const saved = localStorage.getItem('kriyo-workflows');
      if (saved) setSavedWorkflows(JSON.parse(saved));
      const hist = localStorage.getItem('kriyo-history');
      if (hist) setQueryHistory(JSON.parse(hist));
    } catch (e) { /* ignore */ }
  }, []);

  const handleQuery = async (queryText) => {
    setQuery(queryText);
    setLoading(true);
    setError(null);
    setResults(null);
    setSoqlGenerated('');
    setSelectedRows([]);
    setAiSummary(null);
    setEmailDrafts([]);

    try {
      const res = await fetch('/api/query', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: queryText }),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || 'Query failed');
      }

      setResults(data.results);
      setSoqlGenerated(data.soql);
      setResultCount(data.count);

      // Update history
      const newHistory = [
        { query: queryText, timestamp: new Date().toISOString() },
        ...queryHistory.filter(h => h.query !== queryText),
      ].slice(0, 10);
      setQueryHistory(newHistory);
      localStorage.setItem('kriyo-history', JSON.stringify(newHistory));
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleSummarize = async () => {
    if (!results || results.length === 0) return;
    setLoadingAction('summarize');
    try {
      const res = await fetch('/api/action', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'summarize', data: results }),
      });
      const data = await res.json();
      if (data.success) {
        setAiSummary(data.summary);
      } else {
        setError(data.error || 'Summarization failed');
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoadingAction(null);
    }
  };

  const handleDraftEmails = async (records) => {
    setLoadingAction('emails');
    try {
      const res = await fetch('/api/action', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'draft_emails', records }),
      });
      const data = await res.json();
      if (data.success) {
        setEmailDrafts(data.emails);
      } else {
        setError(data.error || 'Email drafting failed');
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoadingAction(null);
    }
  };

  const handleBulkUpdate = async (records) => {
    setLoadingAction('update');
    try {
      const updates = records.map(r => ({
        Id: r.Id,
        Status: 'Contacted',
      }));
      const res = await fetch('/api/action', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'bulk_update', object: 'Lead', records: updates }),
      });
      const data = await res.json();
      if (data.success) {
        setError(null);
        // Re-run query to refresh
        handleQuery(query);
      } else {
        setError(data.error || 'Bulk update failed');
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoadingAction(null);
    }
  };

  const handleSaveWorkflow = () => {
    const name = prompt('Name this workflow:');
    if (!name) return;
    const newWorkflows = [...savedWorkflows, { name, query }];
    setSavedWorkflows(newWorkflows);
    localStorage.setItem('kriyo-workflows', JSON.stringify(newWorkflows));
  };

  const handleDeleteWorkflow = (idx) => {
    const newWorkflows = savedWorkflows.filter((_, i) => i !== idx);
    setSavedWorkflows(newWorkflows);
    localStorage.setItem('kriyo-workflows', JSON.stringify(newWorkflows));
  };

  // Highlight SOQL keywords
  const formatSoql = (soql) => {
    if (!soql) return '';
    const keywords = ['SELECT', 'FROM', 'WHERE', 'AND', 'OR', 'NOT', 'LIKE', 'IN', 'LIMIT', 'ORDER BY', 'GROUP BY', 'HAVING', 'COUNT', 'ASC', 'DESC', 'NULL', 'TRUE', 'FALSE', 'IS'];
    let formatted = soql;
    keywords.forEach(kw => {
      formatted = formatted.replace(
        new RegExp(`\\b${kw}\\b`, 'gi'),
        `<span class="keyword">${kw}</span>`
      );
    });
    return formatted;
  };

  return (
    <div style={{ display: 'flex', minHeight: '100vh', position: 'relative', zIndex: 1 }}>
      {/* Sidebar */}
      <aside style={{
        width: '280px',
        flexShrink: 0,
        borderRight: '1px solid var(--border-color)',
        padding: '24px 16px',
        background: 'rgba(15, 23, 42, 0.8)',
        backdropFilter: 'blur(12px)',
        overflowY: 'auto',
      }}>
        {/* Logo */}
        <div style={{ marginBottom: '32px', paddingLeft: '4px' }}>
          <div style={{
            display: 'flex',
            alignItems: 'center',
            gap: '10px',
            marginBottom: '4px',
          }}>
            <div style={{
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
            }}>
              K
            </div>
            <span style={{
              fontSize: '18px',
              fontWeight: '700',
              background: 'var(--accent-gradient)',
              WebkitBackgroundClip: 'text',
              WebkitTextFillColor: 'transparent',
            }}>
              Kriyo AI
            </span>
          </div>
          <p style={{
            fontSize: '11px',
            color: 'var(--text-muted)',
            margin: 0,
            paddingLeft: '42px',
          }}>
            Salesforce Query Tool
          </p>
        </div>

        <QueryHistory
          history={queryHistory}
          savedWorkflows={savedWorkflows}
          onSelectQuery={handleQuery}
          onDeleteWorkflow={handleDeleteWorkflow}
        />
      </aside>

      {/* Main Content */}
      <main style={{ flex: 1, padding: '32px 40px', maxWidth: '900px', margin: '0 auto' }}>
        {/* Header */}
        <div style={{ marginBottom: '32px' }}>
          <h1 style={{
            fontSize: '28px',
            fontWeight: '700',
            marginBottom: '8px',
            background: 'linear-gradient(135deg, #f1f5f9, #94a3b8)',
            WebkitBackgroundClip: 'text',
            WebkitTextFillColor: 'transparent',
          }}>
            Ask your CRM anything
          </h1>
          <p style={{ color: 'var(--text-muted)', fontSize: '14px', margin: 0 }}>
            Query Salesforce data in plain English. No SOQL required.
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

        {/* SOQL Viewer */}
        {soqlGenerated && (
          <div style={{ marginBottom: '16px' }} className="animate-fade-in">
            <button
              onClick={() => setShowSoql(!showSoql)}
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
                transform: showSoql ? 'rotate(90deg)' : 'rotate(0)',
                transition: 'transform 0.2s ease',
                display: 'inline-block',
              }}>
                ▶
              </span>
              Generated SOQL
              {resultCount > 0 && (
                <span style={{
                  background: 'rgba(59, 130, 246, 0.15)',
                  color: 'var(--accent-blue-light)',
                  padding: '2px 8px',
                  borderRadius: '10px',
                  fontSize: '11px',
                }}>
                  {resultCount} results
                </span>
              )}
            </button>
            {showSoql && (
              <div className="soql-block animate-fade-in" style={{ marginTop: '8px' }}>
                <button
                  onClick={() => navigator.clipboard.writeText(soqlGenerated)}
                  style={{
                    position: 'absolute',
                    top: '8px',
                    right: '8px',
                    background: 'rgba(255,255,255,0.1)',
                    border: 'none',
                    color: 'var(--text-muted)',
                    padding: '4px 8px',
                    borderRadius: '4px',
                    cursor: 'pointer',
                    fontSize: '11px',
                  }}
                >
                  📋 Copy
                </button>
                <code dangerouslySetInnerHTML={{ __html: formatSoql(soqlGenerated) }} />
              </div>
            )}
          </div>
        )}

        {/* Action Bar */}
        {results && results.length > 0 && (
          <div style={{ marginBottom: '16px' }}>
            <ActionBar
              results={results}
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

        {/* Results Table */}
        {(results || loading) && (
          <div>
            {loading ? (
              <div className="glass-card" style={{
                padding: '48px 24px',
                textAlign: 'center',
              }}>
                <div style={{
                  display: 'flex',
                  justifyContent: 'center',
                  gap: '4px',
                  marginBottom: '16px',
                }}>
                  <span className="loading-dot" />
                  <span className="loading-dot" />
                  <span className="loading-dot" />
                </div>
                <p style={{ color: 'var(--text-secondary)', fontSize: '14px', margin: 0 }}>
                  Understanding your question and querying Salesforce...
                </p>
              </div>
            ) : (
              <ResultsTable
                results={results}
                selectedRows={selectedRows}
                onSelectRows={setSelectedRows}
              />
            )}
          </div>
        )}

        {/* Empty state */}
        {!results && !loading && !error && (
          <div style={{
            textAlign: 'center',
            padding: '64px 24px',
            color: 'var(--text-muted)',
          }}>
            <div style={{ fontSize: '64px', marginBottom: '16px', opacity: 0.3 }}>⚡</div>
            <p style={{ fontSize: '15px', marginBottom: '8px' }}>
              Type a question or click a starter query above
            </p>
            <p style={{ fontSize: '13px' }}>
              Examples: &quot;Show me leads from this week&quot; · &quot;Find duplicate leads&quot; · &quot;Open opportunities over $50K&quot;
            </p>
          </div>
        )}
      </main>
    </div>
  );
}
