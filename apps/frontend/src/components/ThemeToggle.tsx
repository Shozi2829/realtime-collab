import { useTheme } from '../lib/theme';

export function ThemeToggle() {
  const { resolved, toggle } = useTheme();
  return (
    <button
      className="ghost"
      onClick={toggle}
      title={`Switch to ${resolved === 'dark' ? 'light' : 'dark'} mode`}
      style={{ padding: '0.4rem 0.6rem', fontSize: '1rem', lineHeight: 1 }}
    >
      {resolved === 'dark' ? '☀' : '☾'}
    </button>
  );
}
