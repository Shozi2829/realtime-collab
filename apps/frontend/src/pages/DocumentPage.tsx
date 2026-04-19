import Collaboration from '@tiptap/extension-collaboration';
import CollaborationCaret from '@tiptap/extension-collaboration-caret';
import Image from '@tiptap/extension-image';
import { EditorContent, useEditor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import { useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import type { Awareness } from 'y-protocols/awareness';
import { DocumentSidebar } from '../components/DocumentSidebar';
import { EditorToolbar } from '../components/EditorToolbar';
import { PresenceList } from '../components/PresenceList';
import { ShareModal } from '../components/ShareModal';
import { TopBar } from '../components/TopBar';
import { useAwareness } from '../hooks/useAwareness';
import { useDocTitle } from '../hooks/useDocTitle';
import { useSocket } from '../hooks/useSocket';
import { useYDoc } from '../hooks/useYDoc';
import { useAuth } from '../lib/auth';

const BACKEND_URL = 'http://localhost:3000';
const TYPING_IDLE_MS = 1200;

function colorForUser(id: string): string {
  let hash = 0;
  for (const ch of id) hash = (hash * 31 + ch.charCodeAt(0)) | 0;
  return `hsl(${Math.abs(hash) % 360} 65% 50%)`;
}

export function DocumentPage() {
  const { id: docId } = useParams<{ id: string }>();
  const { token, user } = useAuth();
  const { socket, status } = useSocket(BACKEND_URL, token);
  const { doc, status: syncStatus, role, error } = useYDoc(socket.current, docId);
  const { awareness, peers } = useAwareness(doc, socket.current, docId, user);
  const [title, setTitle] = useDocTitle(doc);
  const [shareOpen, setShareOpen] = useState(false);

  const connState =
    status === 'connected' ? 'good' : status === 'connecting' ? 'pending' : 'bad';
  const syncState = syncStatus === 'synced' ? 'good' : 'pending';

  const canEdit = role === 'OWNER' || role === 'EDITOR';
  const isOwner = role === 'OWNER';

  if (error) {
    return (
      <>
        <TopBar />
        <main style={{ maxWidth: 600, margin: '6rem auto', padding: '0 1.5rem', textAlign: 'center' }}>
          <div className="card" style={{ padding: '2.5rem' }}>
            <h1>Can't open this document</h1>
            <p style={{ color: 'var(--text-muted)', marginTop: '0.75rem' }}>{error}</p>
            <a href="/" style={{ display: 'inline-block', marginTop: '1.25rem' }}>← Back home</a>
          </div>
        </main>
      </>
    );
  }

  return (
    <>
      <TopBar
        right={
          <>
            <span className={`status-dot ${connState}`} title={`Socket: ${status}`}>
              {status === 'connected' ? 'Online' : status === 'connecting' ? 'Connecting…' : 'Offline'}
            </span>
            <span className={`status-dot ${syncState}`} title={`Sync: ${syncStatus}`}>
              {syncStatus === 'synced' ? 'Synced' : 'Syncing…'}
            </span>
          </>
        }
      />
      <main
        style={{
          maxWidth: 1200,
          margin: '2rem auto',
          padding: '0 1.5rem',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'flex-end',
            justifyContent: 'space-between',
            gap: '1rem',
            marginBottom: '1rem',
            flexWrap: 'wrap',
          }}
        >
          <div style={{ flex: 1, minWidth: 0 }}>
            <input
              className="title-input"
              value={title}
              placeholder="Untitled document"
              onChange={(e) => setTitle(e.target.value)}
              disabled={!doc || !canEdit}
            />
            <p
              style={{
                fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
                fontSize: '0.75rem',
                color: 'var(--text-soft)',
                marginTop: '0.25rem',
              }}
            >
              {docId}
              {role && (
                <span className={`role-pill role-${role.toLowerCase()}`} style={{ marginLeft: '0.5rem' }}>
                  {role}
                </span>
              )}
            </p>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <PresenceList peers={peers} />
            {isOwner && (
              <button onClick={() => setShareOpen(true)}>Share</button>
            )}
          </div>
        </div>

        <div className="doc-layout">
          {doc ? (
            <Editor
              doc={doc}
              awareness={awareness}
              user={user}
              docId={docId}
              title={title}
              canEdit={canEdit}
            />
          ) : (
            <div
              className="card"
              style={{ padding: '3rem', textAlign: 'center', color: 'var(--text-muted)' }}
            >
              Initializing…
            </div>
          )}
          {docId && role && (
            <DocumentSidebar docId={docId} role={role} currentUserId={user?.id ?? null} />
          )}
        </div>
      </main>

      {shareOpen && docId && (
        <ShareModal docId={docId} onClose={() => setShareOpen(false)} canEdit={isOwner} />
      )}
    </>
  );
}

function Editor({
  doc,
  awareness,
  user,
  docId,
  title,
  canEdit,
}: {
  doc: import('yjs').Doc;
  awareness: Awareness | null;
  user: { id: string; name: string } | null;
  docId: string | undefined;
  title: string;
  canEdit: boolean;
}) {
  const typingTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const editor = useEditor(
    {
      editable: canEdit,
      extensions: [
        StarterKit.configure({ undoRedo: false }),
        Image.configure({ allowBase64: true }),
        Collaboration.configure({ document: doc }),
        ...(awareness && user
          ? [
              CollaborationCaret.configure({
                provider: { awareness },
                user: { name: user.name, color: colorForUser(user.id) },
              }),
            ]
          : []),
      ],
      onUpdate: () => {
        if (!awareness) return;
        const state = awareness.getLocalState();
        if (!state?.typing) {
          awareness.setLocalStateField('typing', true);
        }
        if (typingTimer.current) clearTimeout(typingTimer.current);
        typingTimer.current = setTimeout(() => {
          awareness.setLocalStateField('typing', false);
        }, TYPING_IDLE_MS);
      },
    },
    [doc, awareness, canEdit],
  );

  useEffect(() => {
    editor?.setEditable(canEdit);
  }, [editor, canEdit]);

  return (
    <div>
      <EditorToolbar editor={editor} docId={docId} title={title} canEdit={canEdit} />
      <div className="paper">
        <EditorContent editor={editor} />
      </div>
    </div>
  );
}
