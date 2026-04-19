import type { PresenceEntry } from '../hooks/useAwareness';

function initials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((s) => s[0]?.toUpperCase())
    .join('');
}

export function PresenceList({ peers }: { peers: PresenceEntry[] }) {
  if (peers.length === 0) {
    return <span className="empty">No one else is here yet</span>;
  }
  return (
    <div className="presence">
      {peers.map((p) => (
        <div key={p.clientId} className="pill" title={p.user.name}>
          <span className="swatch" style={{ background: p.user.color }}>
            {initials(p.user.name)}
          </span>
          <span>{p.user.name}</span>
          {p.user.typing && <em className="typing">typing…</em>}
        </div>
      ))}
    </div>
  );
}
