import type { Editor } from '@tiptap/react';
import { useEffect, useRef, useState } from 'react';
import { api, ApiError } from '../lib/api';

const MAX_IMAGE_MB = 5;

interface Props {
  editor: Editor | null;
  docId: string | undefined;
  title: string;
  canEdit?: boolean;
}

export function EditorToolbar({ editor, docId, title, canEdit = true }: Props) {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [copied, setCopied] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [downloading, setDownloading] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const onClick = (e: MouseEvent) => {
      if (!menuRef.current?.contains(e.target as Node)) setMenuOpen(false);
    };
    window.addEventListener('mousedown', onClick);
    return () => window.removeEventListener('mousedown', onClick);
  }, [menuOpen]);

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      setErr('Copy failed');
    }
  };

  const onFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !editor) return;
    if (!file.type.startsWith('image/')) {
      setErr('Only images are supported right now');
      return;
    }
    if (file.size > MAX_IMAGE_MB * 1024 * 1024) {
      setErr(`Image must be under ${MAX_IMAGE_MB}MB`);
      return;
    }
    const dataUrl = await readAsDataUrl(file);
    editor.chain().focus().setImage({ src: dataUrl, alt: file.name }).run();
    setErr(null);
  };

  const safeTitle = (title.trim() || 'Untitled document').slice(0, 80);
  const fname = slugify(safeTitle);

  const downloadTxt = () => {
    if (!editor) return;
    triggerDownload(editor.getText(), 'text/plain', `${fname}.txt`);
    setMenuOpen(false);
  };

  const downloadDocx = async () => {
    if (!editor || !docId) return;
    setDownloading(true);
    setErr(null);
    try {
      const blob = await api.exportDocx(docId, editor.getHTML(), safeTitle);
      triggerBlobDownload(blob, `${fname}.docx`);
    } catch (e) {
      setErr(e instanceof ApiError ? `Export failed (${e.status})` : 'Export failed');
    } finally {
      setDownloading(false);
      setMenuOpen(false);
    }
  };

  const downloadPdf = () => {
    if (!editor) return;
    printToPdf(editor.getHTML(), safeTitle);
    setMenuOpen(false);
  };

  const isActive = (name: string, attrs?: Record<string, unknown>) =>
    editor?.isActive(name, attrs) ?? false;

  return (
    <div className="toolbar">
      <TBtn
        active={isActive('bold')}
        onClick={() => editor?.chain().focus().toggleBold().run()}
        disabled={!editor || !canEdit}
        title="Bold (Ctrl+B)"
      >
        <b>B</b>
      </TBtn>
      <TBtn
        active={isActive('italic')}
        onClick={() => editor?.chain().focus().toggleItalic().run()}
        disabled={!editor || !canEdit}
        title="Italic (Ctrl+I)"
      >
        <i>I</i>
      </TBtn>
      <TBtn
        active={isActive('strike')}
        onClick={() => editor?.chain().focus().toggleStrike().run()}
        disabled={!editor || !canEdit}
        title="Strikethrough"
      >
        <s>S</s>
      </TBtn>
      <span className="sep" />
      <TBtn
        active={isActive('heading', { level: 1 })}
        onClick={() => editor?.chain().focus().toggleHeading({ level: 1 }).run()}
        disabled={!editor || !canEdit}
        title="Heading 1"
      >
        H1
      </TBtn>
      <TBtn
        active={isActive('heading', { level: 2 })}
        onClick={() => editor?.chain().focus().toggleHeading({ level: 2 }).run()}
        disabled={!editor || !canEdit}
        title="Heading 2"
      >
        H2
      </TBtn>
      <TBtn
        active={isActive('bulletList')}
        onClick={() => editor?.chain().focus().toggleBulletList().run()}
        disabled={!editor || !canEdit}
        title="Bullet list"
      >
        • List
      </TBtn>
      <TBtn
        active={isActive('orderedList')}
        onClick={() => editor?.chain().focus().toggleOrderedList().run()}
        disabled={!editor || !canEdit}
        title="Numbered list"
      >
        1. List
      </TBtn>
      <TBtn
        active={isActive('blockquote')}
        onClick={() => editor?.chain().focus().toggleBlockquote().run()}
        disabled={!editor || !canEdit}
        title="Quote"
      >
        ❝
      </TBtn>
      <TBtn
        active={isActive('codeBlock')}
        onClick={() => editor?.chain().focus().toggleCodeBlock().run()}
        disabled={!editor || !canEdit}
        title="Code block"
      >
        {'</>'}
      </TBtn>

      <span className="sep" />
      <TBtn onClick={copyLink} title="Copy document link">
        {copied ? '✓ Copied' : '🔗 Copy link'}
      </TBtn>
      <TBtn onClick={() => fileRef.current?.click()} disabled={!editor || !canEdit} title="Upload image">
        🖼 Image
      </TBtn>
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        style={{ display: 'none' }}
        onChange={onFileChange}
      />

      <span className="sep" />
      <div ref={menuRef} style={{ position: 'relative' }}>
        <TBtn
          onClick={() => setMenuOpen((v) => !v)}
          disabled={!editor || downloading}
          title="Download"
        >
          {downloading ? '…' : '⬇ Download'} ▾
        </TBtn>
        {menuOpen && (
          <div className="dropdown">
            <button className="ditem" onClick={downloadDocx}>
              <span>Word</span>
              <span className="ext">.docx</span>
            </button>
            <button className="ditem" onClick={downloadPdf}>
              <span>PDF</span>
              <span className="ext">.pdf</span>
            </button>
            <button className="ditem" onClick={downloadTxt}>
              <span>Plain text</span>
              <span className="ext">.txt</span>
            </button>
          </div>
        )}
      </div>

      {err && <span className="hint err">{err}</span>}
    </div>
  );
}

function TBtn({
  children,
  onClick,
  disabled,
  active,
  title,
}: {
  children: React.ReactNode;
  onClick: () => void;
  disabled?: boolean;
  active?: boolean;
  title?: string;
}) {
  return (
    <button
      type="button"
      className={`tbtn${active ? ' active' : ''}`}
      onClick={onClick}
      disabled={disabled}
      title={title}
    >
      {children}
    </button>
  );
}

function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

function triggerDownload(content: string, mime: string, filename: string) {
  triggerBlobDownload(new Blob([content], { type: mime }), filename);
}

function triggerBlobDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function slugify(s: string) {
  return (
    s
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 60) || 'document'
  );
}

function printToPdf(html: string, title: string) {
  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '-10000px';
  iframe.style.width = '0';
  iframe.style.height = '0';
  document.body.appendChild(iframe);
  const win = iframe.contentWindow;
  const doc = iframe.contentDocument;
  if (!win || !doc) return;

  doc.open();
  doc.write(`<!doctype html><html><head><meta charset="utf-8"><title>${escapeHtml(title)}</title>
<style>
  body{font-family:'Inter',system-ui,sans-serif;color:#111;line-height:1.6;padding:40px;max-width:800px;margin:0 auto;}
  h1{font-size:1.8em;margin:0 0 0.5em;}
  h2{font-size:1.4em;margin:1em 0 0.4em;}
  p{margin:0.6em 0;}
  img{max-width:100%;height:auto;}
  code{font-family:ui-monospace,Menlo,monospace;background:#f2f2f4;padding:2px 5px;border-radius:3px;}
  pre{background:#0f172a;color:#e2e8f0;padding:12px 16px;border-radius:6px;overflow-x:auto;}
  blockquote{border-left:3px solid #d4d4d8;margin:1em 0;padding-left:12px;color:#555;}
  ul,ol{padding-left:1.4em;}
  @page{margin:18mm;}
</style></head><body><h1>${escapeHtml(title)}</h1>${html}</body></html>`);
  doc.close();

  // Wait a tick so images/fonts load, then print
  setTimeout(() => {
    win.focus();
    win.print();
    setTimeout(() => iframe.remove(), 1000);
  }, 250);
}

function escapeHtml(s: string) {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
