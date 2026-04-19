import { useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { api, ApiError } from '../lib/api';
import { useAuth } from '../lib/auth';

export function LoginPage() {
  const { token, setAuth } = useAuth();
  const nav = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (token) return <Navigate to="/" replace />;

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErr(null);
    setBusy(true);
    try {
      const res = await api.login({ email, password });
      setAuth(res.token, res.user);
      nav('/', { replace: true });
    } catch (e) {
      setErr(e instanceof ApiError ? `Login failed (${e.status})` : 'Login failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell title="Welcome back" subtitle="Log in to continue" onSubmit={onSubmit} busy={busy} error={err} submitLabel="Log in">
      <Field label="Email" type="email" value={email} onChange={setEmail} autoFocus />
      <Field label="Password" type="password" value={password} onChange={setPassword} />
      <p style={{ marginTop: '1.25rem', fontSize: '0.875rem', color: 'var(--text-muted)' }}>
        No account? <Link to="/signup">Sign up</Link>
      </p>
    </AuthShell>
  );
}

export function SignupPage() {
  const { token, setAuth } = useAuth();
  const nav = useNavigate();
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (token) return <Navigate to="/" replace />;

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErr(null);
    setBusy(true);
    try {
      const res = await api.signup({ email, name, password });
      setAuth(res.token, res.user);
      nav('/', { replace: true });
    } catch (e) {
      setErr(e instanceof ApiError ? `Signup failed (${e.status})` : 'Signup failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell title="Create an account" subtitle="Start collaborating in seconds" onSubmit={onSubmit} busy={busy} error={err} submitLabel="Sign up">
      <Field label="Name" type="text" value={name} onChange={setName} autoFocus />
      <Field label="Email" type="email" value={email} onChange={setEmail} />
      <Field label="Password" type="password" value={password} onChange={setPassword} hint="At least 8 characters" />
      <p style={{ marginTop: '1.25rem', fontSize: '0.875rem', color: 'var(--text-muted)' }}>
        Have an account? <Link to="/login">Log in</Link>
      </p>
    </AuthShell>
  );
}

function AuthShell({
  title,
  subtitle,
  onSubmit,
  children,
  busy,
  error,
  submitLabel,
}: {
  title: string;
  subtitle: string;
  onSubmit: (e: FormEvent) => void;
  children: React.ReactNode;
  busy: boolean;
  error: string | null;
  submitLabel: string;
}) {
  return (
    <main
      style={{
        minHeight: '100vh',
        display: 'grid',
        placeItems: 'center',
        padding: '2rem 1rem',
      }}
    >
      <div className="card" style={{ width: '100%', maxWidth: 420, padding: '2.25rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', marginBottom: '1.5rem' }}>
          <span className="brand-dot" />
          <strong>Realtime Collab</strong>
        </div>
        <h1 style={{ fontSize: '1.5rem' }}>{title}</h1>
        <p style={{ color: 'var(--text-muted)', marginTop: '0.35rem' }}>{subtitle}</p>
        <form onSubmit={onSubmit} style={{ marginTop: '1.75rem' }}>
          {children}
          {error && <p style={{ color: 'var(--danger)', marginTop: '0.75rem', fontSize: '0.875rem' }}>{error}</p>}
          <button type="submit" disabled={busy} style={{ marginTop: '1.25rem', width: '100%' }}>
            {busy ? '…' : submitLabel}
          </button>
        </form>
      </div>
    </main>
  );
}

function Field({
  label,
  type,
  value,
  onChange,
  hint,
  autoFocus,
}: {
  label: string;
  type: string;
  value: string;
  onChange: (v: string) => void;
  hint?: string;
  autoFocus?: boolean;
}) {
  return (
    <label style={{ display: 'block', marginTop: '0.875rem' }}>
      <div style={{ fontSize: '0.8125rem', marginBottom: '0.35rem', color: 'var(--text-muted)', fontWeight: 500 }}>
        {label}
      </div>
      <input
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        required
        autoFocus={autoFocus}
      />
      {hint && <div style={{ fontSize: '0.75rem', color: 'var(--text-soft)', marginTop: '0.25rem' }}>{hint}</div>}
    </label>
  );
}
