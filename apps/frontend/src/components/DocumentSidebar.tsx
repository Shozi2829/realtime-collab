import { useEffect, useState } from 'react';
import type { DocRole } from 'shared';
import {
  api,
  ApiError,
  type AttachmentDTO,
  type CommentDTO,
  type VersionSummary,
} from '../lib/api';

type Tab = 'versions' | 'comments' | 'attachments';

export function DocumentSidebar({
  docId,
  role,
  currentUserId,
}: {
  docId: string;
  role: DocRole;
  currentUserId: string | null;
}) {
  const [tab, setTab] = useState<Tab>('comments');
  const canEdit = role === 'OWNER' || role === 'EDITOR';

  return (
    <aside className="side">
      <div className="side-card">
        <div className="side-tabs">
          <button className={tab === 'comments' ? 'active' : ''} onClick={() => setTab('comments')}>
            Comments
          </button>
          <button className={tab === 'versions' ? 'active' : ''} onClick={() => setTab('versions')}>
            Versions
          </button>
          <button className={tab === 'attachments' ? 'active' : ''} onClick={() => setTab('attachments')}>
            Files
          </button>
        </div>
        <div className="side-body">
          {tab === 'comments' && (
            <CommentsPanel docId={docId} currentUserId={currentUserId} role={role} />
          )}
          {tab === 'versions' && <VersionsPanel docId={docId} canEdit={canEdit} />}
          {tab === 'attachments' && (
            <AttachmentsPanel docId={docId} canEdit={canEdit} currentUserId={currentUserId} role={role} />
          )}
        </div>
      </div>
    </aside>
  );
}

function CommentsPanel({
  docId,
  currentUserId,
  role,
}: {
  docId: string;
  currentUserId: string | null;
  role: DocRole;
}) {
  const [items, setItems] = useState<CommentDTO[]>([]);
  const [body, setBody] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const refresh = async () => {
    try {
      setItems(await api.listComments(docId));
    } catch {
      /* ignore */
    }
  };

  useEffect(() => {
    refresh();
    const t = setInterval(refresh, 5000);
    return () => clearInterval(t);
  }, [docId]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = body.trim();
    if (!text) return;
    setBusy(true);
    setErr(null);
    try {
      const c = await api.addComment(docId, text);
      setItems((prev) => [...prev, c]);
      setBody('');
    } catch (e) {
      setErr(e instanceof ApiError ? `Error (${e.status})` : 'Error');
    } finally {
      setBusy(false);
    }
  };

  const onDelete = async (id: string) => {
    try {
      await api.deleteComment(docId, id);
      setItems((prev) => prev.filter((c) => c.id !== id));
    } catch {
      /* ignore */
    }
  };

  return (
    <>
      {items.length === 0 && <p style={{ color: 'var(--text-soft)', fontSize: '0.8125rem' }}>No comments yet.</p>}
      {items.map((c) => {
        const canDelete = c.authorId === currentUserId || role === 'OWNER';
        return (
          <div key={c.id} className="comment">
            <div className="head">
              <span>{c.authorName ?? 'Someone'} · {timeAgo(c.createdAt)}</span>
              {canDelete && (
                <button className="delete" onClick={() => onDelete(c.id)} title="Delete">
                  ✕
                </button>
              )}
            </div>
            <div className="body">{c.body}</div>
          </div>
        );
      })}
      <form className="comment-form" onSubmit={submit} style={{ marginTop: '0.75rem' }}>
        <textarea
          value={body}
          onChange={(e) => setBody(e.target.value)}
          placeholder="Add a comment…"
        />
        {err && <div style={{ color: 'var(--danger)', fontSize: '0.75rem', marginTop: '0.25rem' }}>{err}</div>}
        <button type="submit" disabled={busy || !body.trim()} style={{ marginTop: '0.5rem', width: '100%' }}>
          {busy ? '…' : 'Post'}
        </button>
      </form>
    </>
  );
}

function VersionsPanel({ docId, canEdit }: { docId: string; canEdit: boolean }) {
  const [items, setItems] = useState<VersionSummary[]>([]);
  const [label, setLabel] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const refresh = async () => {
    try {
      setItems(await api.listVersions(docId));
    } catch {
      /* ignore */
    }
  };

  useEffect(() => {
    refresh();
  }, [docId]);

  const save = async () => {
    setBusy(true);
    setMsg(null);
    try {
      await api.saveVersion(docId, label.trim() || undefined);
      setLabel('');
      await refresh();
      setMsg('Saved');
      setTimeout(() => setMsg(null), 1500);
    } catch (e) {
      setMsg(e instanceof ApiError ? `Error (${e.status})` : 'Error');
    } finally {
      setBusy(false);
    }
  };

  const restore = async (id: string) => {
    if (!confirm('Restore this version? Current content will be replaced.')) return;
    try {
      await api.restoreVersion(docId, id);
      setMsg('Restored');
      setTimeout(() => window.location.reload(), 500);
    } catch (e) {
      setMsg(e instanceof ApiError ? `Error (${e.status})` : 'Error');
    }
  };

  return (
    <>
      {canEdit && (
        <div style={{ marginBottom: '0.75rem' }}>
          <input
            type="text"
            placeholder="Optional label"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            style={{ marginBottom: '0.4rem' }}
          />
          <button type="button" onClick={save} disabled={busy} style={{ width: '100%' }}>
            {busy ? '…' : 'Save version'}
          </button>
          {msg && <div style={{ fontSize: '0.75rem', marginTop: '0.3rem', color: 'var(--text-muted)' }}>{msg}</div>}
        </div>
      )}
      {items.length === 0 && <p style={{ color: 'var(--text-soft)', fontSize: '0.8125rem' }}>No saved versions yet.</p>}
      {items.map((v) => (
        <div key={v.id} className="side-row">
          <div style={{ minWidth: 0 }}>
            <div style={{ fontWeight: 500, fontSize: '0.875rem' }}>
              {v.label || 'Version'}
            </div>
            <div className="meta">
              {new Date(v.createdAt).toLocaleString()}
              {v.authorName ? ` · ${v.authorName}` : ''}
            </div>
          </div>
          {canEdit && (
            <div className="actions">
              <button className="subtle" onClick={() => restore(v.id)}>Restore</button>
            </div>
          )}
        </div>
      ))}
    </>
  );
}

function AttachmentsPanel({
  docId,
  canEdit,
  currentUserId,
  role,
}: {
  docId: string;
  canEdit: boolean;
  currentUserId: string | null;
  role: DocRole;
}) {
  const [items, setItems] = useState<AttachmentDTO[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const refresh = async () => {
    try {
      setItems(await api.listAttachments(docId));
    } catch {
      /* ignore */
    }
  };

  useEffect(() => {
    refresh();
  }, [docId]);

  const onFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBusy(true);
    setErr(null);
    try {
      await api.uploadAttachment(docId, file);
      await refresh();
    } catch (e) {
      setErr(e instanceof ApiError ? `Upload failed (${e.status})` : 'Upload failed');
    } finally {
      setBusy(false);
    }
  };

  const onDelete = async (att: AttachmentDTO) => {
    if (!confirm(`Delete "${att.filename}"?`)) return;
    try {
      await api.deleteAttachment(att.id);
      setItems((prev) => prev.filter((a) => a.id !== att.id));
    } catch {
      /* ignore */
    }
  };

  return (
    <>
      {canEdit && (
        <label
          className="attach-upload"
          style={{
            display: 'block',
            marginBottom: '0.75rem',
            padding: '0.55rem 0.7rem',
            border: '1px dashed var(--border-strong)',
            borderRadius: 'var(--r-sm)',
            textAlign: 'center',
            cursor: busy ? 'wait' : 'pointer',
            fontSize: '0.875rem',
            color: 'var(--text-muted)',
          }}
        >
          {busy ? 'Uploading…' : 'Click to upload a file'}
          <input type="file" style={{ display: 'none' }} onChange={onFile} disabled={busy} />
        </label>
      )}
      {err && <div style={{ color: 'var(--danger)', fontSize: '0.75rem', marginBottom: '0.5rem' }}>{err}</div>}
      {items.length === 0 && <p style={{ color: 'var(--text-soft)', fontSize: '0.8125rem' }}>No files attached.</p>}
      {items.map((a) => {
        const canDelete = role === 'OWNER' || canEdit;
        void currentUserId;
        return (
          <div key={a.id} className="side-row">
            <div style={{ minWidth: 0, flex: 1 }}>
              <div style={{ fontWeight: 500, fontSize: '0.875rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {a.filename}
              </div>
              <div className="meta">
                {formatSize(a.size)}
                {a.uploaderName ? ` · by ${a.uploaderName}` : ''}
              </div>
            </div>
            <div className="actions">
              <a
                className="subtle"
                href={api.attachmentDownloadUrl(a.id)}
                target="_blank"
                rel="noreferrer"
                onClick={(ev) => handleAuthedDownload(ev, a.id, a.filename)}
                style={{ padding: '0.25rem 0.5rem', fontSize: '0.75rem', border: '1px solid var(--border)', borderRadius: 'var(--r-sm)', background: 'var(--bg-soft)', color: 'var(--text)' }}
              >
                ⬇
              </a>
              {canDelete && (
                <button className="danger" onClick={() => onDelete(a)}>✕</button>
              )}
            </div>
          </div>
        );
      })}
    </>
  );
}

async function handleAuthedDownload(
  e: React.MouseEvent<HTMLAnchorElement>,
  attachmentId: string,
  filename: string,
) {
  e.preventDefault();
  const token = localStorage.getItem('token');
  if (!token) return;
  const res = await fetch(api.attachmentDownloadUrl(attachmentId), {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) return;
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function timeAgo(iso: string): string {
  const t = new Date(iso).getTime();
  const s = Math.floor((Date.now() - t) / 1000);
  if (s < 60) return 'just now';
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  return new Date(iso).toLocaleDateString();
}

function formatSize(n: number) {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(2)} MB`;
}
