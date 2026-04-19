import { useEffect, useState } from 'react';
import type * as Y from 'yjs';

export function useDocTitle(doc: Y.Doc | null) {
  const [title, setTitle] = useState<string>('');

  useEffect(() => {
    if (!doc) return;
    const meta = doc.getMap<string>('meta');
    const read = () => setTitle((meta.get('title') as string | undefined) ?? '');
    read();
    meta.observe(read);
    return () => meta.unobserve(read);
  }, [doc]);

  const updateTitle = (next: string) => {
    if (!doc) return;
    const meta = doc.getMap<string>('meta');
    meta.set('title', next);
  };

  return [title, updateTitle] as const;
}
