let inMemoryToken: string | null = null;

export function setAuthToken(token: string | null): void {
  inMemoryToken = token;
}

export function getAuthToken(): string | null {
  return inMemoryToken;
}

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export async function apiRequest<T = unknown>(
  url: string,
  options: RequestInit = {},
): Promise<T> {
  const headers = new Headers(options.headers);
  if (inMemoryToken && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${inMemoryToken}`);
  }
  if (typeof options.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  const response = await fetch(url, { ...options, headers });
  const contentType = response.headers.get('content-type') || '';
  if (!response.ok) {
    let message = `Request failed (${response.status})`;
    if (contentType.includes('application/json')) {
      const data = (await response.json().catch(() => null)) as { error?: string } | null;
      if (data?.error) message = data.error;
    }
    throw new ApiError(message, response.status);
  }
  if (contentType.includes('application/json')) {
    return (await response.json()) as T;
  }
  return (await response.text()) as T;
}

export async function uploadFileWithProgress(
  payload: {
    category:
      | 'student_photo'
      | 'academic_document'
      | 'identity_document'
      | 'lesson_attachment'
      | 'assignment_submission'
      | 'course_material'
      | 'message_attachment'
      | 'notebook_attachment'
      | 'payment_evidence'
      | 'form_attachment'
      | 'cms_media';
    originalName: string;
    mimeType: string;
    base64Data: string;
    isPrivateSensitive?: boolean;
    relatedEntityId?: string;
    uploadToken?: string;
  },
  onProgress: (pct: number) => void,
  signal?: AbortSignal,
): Promise<{ id: string; originalName: string; mimeType: string; sizeBytes: number }> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/api/files/upload');
    xhr.setRequestHeader('Content-Type', 'application/json');
    if (inMemoryToken) {
      xhr.setRequestHeader('Authorization', `Bearer ${inMemoryToken}`);
    }
    xhr.upload.onprogress = (ev) => {
      if (ev.lengthComputable) {
        onProgress(Math.min(95, Math.round((ev.loaded / ev.total) * 100)));
      }
    };
    xhr.onload = () => {
      try {
        const body = JSON.parse(xhr.responseText || '{}');
        if (xhr.status >= 200 && xhr.status < 300) {
          onProgress(100);
          resolve(body.file);
        } else {
          reject(new ApiError(body.error || 'Upload failed', xhr.status));
        }
      } catch {
        reject(new ApiError('Invalid server response during upload', xhr.status));
      }
    };
    xhr.onerror = () => reject(new ApiError('Network error during file upload', 0));
    xhr.onabort = () => reject(new ApiError('Upload cancelled', 0));
    if (signal) {
      signal.addEventListener('abort', () => xhr.abort(), { once: true });
    }
    xhr.send(JSON.stringify(payload));
  });
}

export async function downloadAuthorizedFile(fileId: string, fallbackName: string): Promise<void> {
  const headers = new Headers();
  if (inMemoryToken) {
    headers.set('Authorization', `Bearer ${inMemoryToken}`);
  }
  const res = await fetch(`/api/files/${encodeURIComponent(fileId)}`, { headers });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new ApiError(data.error || 'Unable to download file', res.status);
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fallbackName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export async function fetchAuthorizedFileBlobUrl(fileId: string): Promise<string> {
  const headers = new Headers();
  if (inMemoryToken) {
    headers.set('Authorization', `Bearer ${inMemoryToken}`);
  }
  const res = await fetch(`/api/files/${encodeURIComponent(fileId)}`, { headers });
  if (!res.ok) {
    throw new ApiError('Unable to load file preview', res.status);
  }
  const blob = await res.blob();
  return URL.createObjectURL(blob);
}
