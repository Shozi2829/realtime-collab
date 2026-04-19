import type { DocRole } from 'shared';

const BASE = 'http://localhost:3000';

export interface AuthResponse {
  token: string;
  user: { id: string; email: string; name: string };
}

export interface DocSummary {
  id: string;
  title: string;
  updatedAt: string;
  createdAt: string;
}

export interface OwnedDoc extends DocSummary {}
export interface SharedDoc extends DocSummary {
  ownerName: string | null;
  role: DocRole;
}

export interface DocMeta extends DocSummary {
  ownerId: string | null;
  role: DocRole;
}

export interface VersionSummary {
  id: string;
  label: string | null;
  createdAt: string;
  authorName: string | null;
}

export interface CommentDTO {
  id: string;
  body: string;
  createdAt: string;
  authorId: string;
  authorName: string | null;
}

export interface AttachmentDTO {
  id: string;
  filename: string;
  mimeType: string;
  size: number;
  createdAt: string;
  uploaderName: string | null;
}

export interface PermissionDTO {
  id: string;
  userId: string;
  email: string;
  name: string;
  role: 'EDITOR' | 'VIEWER';
}

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

function authHeaders(extra: HeadersInit = {}): HeadersInit {
  const token = localStorage.getItem('token');
  const h = new Headers(extra);
  if (token) h.set('Authorization', `Bearer ${token}`);
  return h;
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (!headers.has('Content-Type') && init.body && !(init.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json');
  }
  const token = localStorage.getItem('token');
  if (token) headers.set('Authorization', `Bearer ${token}`);

  const res = await fetch(`${BASE}${path}`, { ...init, headers });
  if (!res.ok) {
    const body = await res.text();
    throw new ApiError(res.status, body || res.statusText);
  }
  if (res.status === 204) return undefined as T;
  const ct = res.headers.get('content-type') || '';
  if (ct.includes('application/json')) return res.json() as Promise<T>;
  return (await res.text()) as unknown as T;
}

export const api = {
  signup: (body: { email: string; name: string; password: string }) =>
    request<AuthResponse>('/auth/signup', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  login: (body: { email: string; password: string }) =>
    request<AuthResponse>('/auth/login', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  listDocuments: () =>
    request<{ owned: OwnedDoc[]; shared: SharedDoc[] }>('/documents'),
  createDocument: () => request<{ id: string }>('/documents', { method: 'POST' }),
  getDocument: (id: string) => request<DocMeta>(`/documents/${id}`),
  deleteDocument: (id: string) =>
    request<void>(`/documents/${id}`, { method: 'DELETE' }),

  listPermissions: (id: string) =>
    request<PermissionDTO[]>(`/documents/${id}/permissions`),
  share: (id: string, email: string, role: 'EDITOR' | 'VIEWER') =>
    request<{ ok: true }>(`/documents/${id}/share`, {
      method: 'POST',
      body: JSON.stringify({ email, role }),
    }),
  unshare: (id: string, userId: string) =>
    request<void>(`/documents/${id}/share/${userId}`, { method: 'DELETE' }),

  listVersions: (id: string) =>
    request<VersionSummary[]>(`/documents/${id}/versions`),
  saveVersion: (id: string, label?: string) =>
    request<VersionSummary>(`/documents/${id}/versions`, {
      method: 'POST',
      body: JSON.stringify({ label: label ?? null }),
    }),
  restoreVersion: (id: string, versionId: string) =>
    request<{ ok: boolean }>(
      `/documents/${id}/versions/${versionId}/restore`,
      { method: 'POST' },
    ),

  listComments: (id: string) =>
    request<CommentDTO[]>(`/documents/${id}/comments`),
  addComment: (id: string, body: string) =>
    request<CommentDTO>(`/documents/${id}/comments`, {
      method: 'POST',
      body: JSON.stringify({ body }),
    }),
  deleteComment: (id: string, commentId: string) =>
    request<void>(`/documents/${id}/comments/${commentId}`, { method: 'DELETE' }),

  listAttachments: (id: string) =>
    request<AttachmentDTO[]>(`/documents/${id}/attachments`),
  uploadAttachment: async (id: string, file: File): Promise<AttachmentDTO> => {
    const form = new FormData();
    form.append('file', file);
    const res = await fetch(`${BASE}/documents/${id}/attachments`, {
      method: 'POST',
      headers: authHeaders(),
      body: form,
    });
    if (!res.ok) throw new ApiError(res.status, (await res.text()) || res.statusText);
    return res.json() as Promise<AttachmentDTO>;
  },
  attachmentDownloadUrl: (attachmentId: string) =>
    `${BASE}/attachments/${attachmentId}/download`,
  deleteAttachment: (attachmentId: string) =>
    request<void>(`/attachments/${attachmentId}`, { method: 'DELETE' }),

  exportDocx: async (id: string, html: string, title: string): Promise<Blob> => {
    const res = await fetch(`${BASE}/documents/${id}/export/docx`, {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ html, title }),
    });
    if (!res.ok) throw new ApiError(res.status, (await res.text()) || res.statusText);
    return res.blob();
  },
};
