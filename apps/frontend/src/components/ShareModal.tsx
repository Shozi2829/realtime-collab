import { useEffect, useState } from 'react';
import { api, ApiError, type PermissionDTO } from '../lib/api';

export function ShareModal({
  docId,
  onClose,
  canEdit,
}: {
  docId: string;
  onClose: () => void;
  canEdit: boolean;
}) {
  const [perms, setPerms] = useState<PermissionDTO[]>([]);
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<'EDITOR' | 'VIEWER'>('EDITOR');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const refresh = async () => {
    try {
      setPerms(await api.listPermissions(docId));
    } catch {
      /* ignore */
    }
  };

  useEffect(() => {
    refresh();
  }, [docId]);

  const invite = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = email.trim();
    if (!trimmed) return;
    setBusy(true);
    setErr(null);
    setMsg(null);
    try {
      await api.share(docId, trimmed, role);
      setEmail('');
      setMsg(`Shared with ${trimmed}`);
      await refresh();
      setTimeout(() => setMsg(null), 2000);
    } catch (e) {
      setErr(
        e instanceof ApiError
          ? e.status === 404
            ? 'No user with that email'
            : `Error (${e.status})`
          : 'Error',
      );
    } finally {
      setBusy(false);
    }
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setMsg('Link copied');
      setTimeout(() => setMsg(null), 1500);
    } catch {
      /* ignore */
    }
  };

  const remove = async (userId: string) => {
    try {
      await api.unshare(docId, userId);
      await refresh();
    } catch {
      /* ignore */
    }
  };

  return (
    <div className="modal-backdrop" onMouseDown={onClose}>
      <div className="modal" onMouseDown={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h2>Share document</h2>
          <button className="ghost" onClick={onClose} style={{ padding: '0.3rem 0.6rem' }}>
            ✕
          </button>
        </div>
        {canEdit ? (
          <form onSubmit={invite} style={{ marginTop: '0.5rem' }}>
            <div style={{ display: 'flex', gap: '0.5rem' }}>
              <input
                type="email"
                placeholder="person@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                style={{ flex: 1 }}
              />
              <select
                value={role}
                onChange={(e) => setRole(e.target.value as 'EDITOR' | 'VIEWER')}
                style={{
                  padding: '0.55rem 0.6rem',
                  border: '1px solid var(--border-strong)',
                  borderRadius: 'var(--r-sm)',
                  background: 'var(--bg-card)',
                  color: 'var(--text)',
                  fontFamily: 'inherit',
                  fontSize: '0.875rem',
                }}
              >
                <option value="EDITOR">Can edit</option>
                <option value="VIEWER">Can view</option>
              </select>
              <button type="submit" disabled={busy}>
                {busy ? '…' : 'Invite'}
              </button>
            </div>
            {msg && <p style={{ color: 'var(--success)', fontSize: '0.8125rem', marginTop: '0.5rem' }}>{msg}</p>}
            {err && <p style={{ color: 'var(--danger)', fontSize: '0.8125rem', marginTop: '0.5rem' }}>{err}</p>}
          </form>
        ) : (
          <p style={{ color: 'var(--text-muted)', fontSize: '0.875rem' }}>
            Only the document owner can invite people.
          </p>
        )}

        <div style={{ marginTop: '1rem', paddingTop: '1rem', borderTop: '1px solid var(--border)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
            <h3>People with access</h3>
            <button className="ghost" onClick={copy} style={{ padding: '0.3rem 0.6rem', fontSize: '0.8125rem' }}>
              🔗 Copy link
            </button>
          </div>
          {perms.length === 0 && (
            <p style={{ color: 'var(--text-soft)', fontSize: '0.8125rem' }}>Only you right now.</p>
          )}
          {perms.map((p) => (
            <div key={p.id} className="side-row" style={{ marginBottom: '0.35rem' }}>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontWeight: 500, fontSize: '0.875rem' }}>{p.name}</div>
                <div className="meta">{p.email}</div>
              </div>
              <div className="actions">
                <span className={`role-pill role-${p.role.toLowerCase()}`}>{p.role}</span>
                {canEdit && (
                  <button className="danger" onClick={() => remove(p.userId)}>
                    ✕
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
