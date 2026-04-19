import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { TopBar } from '../components/TopBar';
import { api, ApiError, type OwnedDoc, type SharedDoc } from '../lib/api';

export function LandingPage() {
  const navigate = useNavigate();
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [joinId, setJoinId] = useState('');
  const [owned, setOwned] = useState<OwnedDoc[]>([]);
  const [shared, setShared] = useState<SharedDoc[]>([]);
  const [loading, setLoading] = useState(true);

  const refresh = async () => {
    try {
      const r = await api.listDocuments();
      setOwned(r.owned);
      setShared(r.shared);
    } catch {
      /* ignore transient */
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    refresh();
  }, []);

  const onCreate = async () => {
    setBusy(true);
    setErr(null);
    try {
      const { id } = await api.createDocument();
      navigate(`/doc/${id}`);
    } catch (e) {
      setErr(e instanceof ApiError ? `Failed (${e.status})` : 'Failed to create');
    } finally {
      setBusy(false);
    }
  };

  const onDelete = async (id: string) => {
    if (!confirm('Delete this document? This cannot be undone.')) return;
    try {
      await api.deleteDocument(id);
      await refresh();
    } catch (e) {
      alert(e instanceof ApiError ? `Failed (${e.status})` : 'Failed to delete');
    }
  };

  const onJoin = (e: React.FormEvent) => {
    e.preventDefault();
    const id = extractDocId(joinId);
    if (id) navigate(`/doc/${id}`);
  };

  return (
    <>
      <TopBar />
      <main style={{ maxWidth: 960, margin: '2.5rem auto', padding: '0 1.5rem' }}>
        <div className="card" style={{ padding: '2rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '1rem', flexWrap: 'wrap' }}>
            <div>
              <h1>Your documents</h1>
              <p style={{ color: 'var(--text-muted)', marginTop: '0.35rem' }}>
                Create a new doc or pick one you own or were shared on.
              </p>
            </div>
            <button onClick={onCreate} disabled={busy}>
              {busy ? 'Creating…' : '+ New document'}
            </button>
          </div>
          {err && <p style={{ color: 'var(--danger)', marginTop: '0.75rem' }}>{err}</p>}

          <section style={{ marginTop: '1.75rem' }}>
            <h3 style={{ marginBottom: '0.5rem' }}>Owned by you</h3>
            <DocList
              loading={loading}
              docs={owned.map((d) => ({ ...d, role: 'OWNER' as const }))}
              onOpen={(id) => navigate(`/doc/${id}`)}
              onDelete={onDelete}
            />
          </section>

          <section style={{ marginTop: '1.5rem' }}>
            <h3 style={{ marginBottom: '0.5rem' }}>Shared with you</h3>
            <DocList
              loading={loading}
              docs={shared.map((d) => ({
                id: d.id,
                title: d.title,
                updatedAt: d.updatedAt,
                createdAt: d.createdAt,
                role: d.role,
                ownerName: d.ownerName,
              }))}
              onOpen={(id) => navigate(`/doc/${id}`)}
            />
          </section>

          <section style={{ marginTop: '2rem', paddingTop: '1.5rem', borderTop: '1px solid var(--border)' }}>
            <h3 style={{ marginBottom: '0.5rem' }}>Open by link or ID</h3>
            <form onSubmit={onJoin} style={{ display: 'flex', gap: '0.5rem' }}>
              <input
                type="text"
                placeholder="Paste a document link or ID"
                value={joinId}
                onChange={(e) => setJoinId(e.target.value)}
              />
              <button className="subtle" type="submit" disabled={!joinId.trim()}>
                Open
              </button>
            </form>
          </section>
        </div>
      </main>
    </>
  );
}

interface DocRow {
  id: string;
  title: string;
  updatedAt: string;
  role: 'OWNER' | 'EDITOR' | 'VIEWER';
  ownerName?: string | null;
}

function DocList({
  loading,
  docs,
  onOpen,
  onDelete,
}: {
  loading: boolean;
  docs: DocRow[];
  onOpen: (id: string) => void;
  onDelete?: (id: string) => void;
}) {
  if (loading) {
    return <p style={{ color: 'var(--text-soft)' }}>Loading…</p>;
  }
  if (docs.length === 0) {
    return <p style={{ color: 'var(--text-soft)', fontStyle: 'italic' }}>Nothing here yet.</p>;
  }
  return (
    <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'grid', gap: '0.5rem' }}>
      {docs.map((d) => (
        <li key={d.id} className="doc-row">
          <button
            type="button"
            className="doc-main"
            onClick={() => onOpen(d.id)}
          >
            <div>
              <div className="doc-title">{d.title || 'Untitled document'}</div>
              <div className="doc-meta">
                {formatDate(d.updatedAt)}
                {d.ownerName ? ` · by ${d.ownerName}` : ''}
              </div>
            </div>
            <span className={`role-pill role-${d.role.toLowerCase()}`}>{d.role}</span>
          </button>
          {onDelete && (
            <button className="danger doc-delete" onClick={() => onDelete(d.id)} title="Delete">
              ✕
            </button>
          )}
        </li>
      ))}
    </ul>
  );
}

function extractDocId(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;
  const match = trimmed.match(/\/doc\/([^/?#]+)/);
  if (match) return match[1];
  return trimmed;
}

function formatDate(iso: string) {
  const d = new Date(iso);
  const now = new Date();
  const sameDay = d.toDateString() === now.toDateString();
  if (sameDay) return `Today ${d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
  return d.toLocaleDateString([], { month: 'short', day: 'numeric', year: d.getFullYear() !== now.getFullYear() ? 'numeric' : undefined });
}
