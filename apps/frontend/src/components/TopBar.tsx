import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../lib/auth';
import { ThemeToggle } from './ThemeToggle';

function initials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((s) => s[0]?.toUpperCase())
    .join('');
}

function colorFor(id: string): string {
  let hash = 0;
  for (const ch of id) hash = (hash * 31 + ch.charCodeAt(0)) | 0;
  return `hsl(${Math.abs(hash) % 360} 65% 50%)`;
}

export function TopBar({ right }: { right?: ReactNode }) {
  const { user, logout } = useAuth();

  return (
    <header className="topbar">
      <Link to="/" className="brand">
        <span className="brand-dot" />
        Realtime Collab
      </Link>
      <div className="right">
        {right}
        <ThemeToggle />
        {user && (
          <div className="user-chip">
            <div className="avatar" style={{ background: colorFor(user.id) }}>
              {initials(user.name)}
            </div>
            <span>{user.name}</span>
          </div>
        )}
        {user && (
          <button className="danger" onClick={logout}>
            Log out
          </button>
        )}
      </div>
    </header>
  );
}
