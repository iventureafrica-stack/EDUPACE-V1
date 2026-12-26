import React, { useRef, useState } from 'react';
import { FileText, RotateCcw, Upload, X } from 'lucide-react';
import { uploadFileWithProgress } from '../lib/api';
import { fileToDataUrl, formatBytes } from '../lib/format';

export interface UploadedItem {
  id: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
}

interface PendingUpload {
  localId: string;
  file: File;
  progress: number;
  status: 'uploading' | 'done' | 'error' | 'cancelled';
  error?: string;
  uploaded?: UploadedItem;
  previewUrl?: string;
  abortController?: AbortController;
}

interface FileDropzoneProps {
  category:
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
  label: string;
  helperText?: string;
  multiple?: boolean;
  uploadedFiles: UploadedItem[];
  onFilesChange: (files: UploadedItem[]) => void;
  disabled?: boolean;
}

const MAX_BYTES = 5 * 1024 * 1024;
const ALLOWED_EXT_HINT = 'PDF, DOC, DOCX, PPT, PPTX, TXT, CSV, JPEG, PNG, WebP, MP3, MP4 (max 5 MB)';
const ALLOWED_MIMES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'audio/mpeg',
  'audio/wav',
  'video/mp4',
  'video/webm',
  'text/plain',
  'text/csv',
]);

export const FileDropzone: React.FC<FileDropzoneProps> = ({
  category,
  label,
  helperText,
  multiple = true,
  uploadedFiles,
  onFilesChange,
  disabled = false,
}) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [items, setItems] = useState<PendingUpload[]>([]);

  const processUpload = async (item: PendingUpload) => {
    const mimeType = item.file.type || 'application/octet-stream';
    if (!ALLOWED_MIMES.has(mimeType)) {
      setItems((prev) =>
        prev.map((x) =>
          x.localId === item.localId
            ? { ...x, status: 'error', error: `Unsupported file type. Use ${ALLOWED_EXT_HINT}.` }
            : x,
        ),
      );
      return;
    }
    if (item.file.size > MAX_BYTES || item.file.size === 0) {
      setItems((prev) =>
        prev.map((x) =>
          x.localId === item.localId
            ? { ...x, status: 'error', error: 'File must be between 1 byte and 5 MB.' }
            : x,
        ),
      );
      return;
    }

    const controller = new AbortController();
    setItems((prev) =>
      prev.map((x) =>
        x.localId === item.localId
          ? { ...x, status: 'uploading', progress: 5, error: undefined, abortController: controller }
          : x,
      ),
    );

    try {
      const base64Data = await fileToDataUrl(item.file);
      const uploaded = await uploadFileWithProgress(
        {
          category,
          originalName: item.file.name,
          mimeType,
          base64Data,
        },
        (pct) => {
          setItems((prev) =>
            prev.map((x) => (x.localId === item.localId ? { ...x, progress: pct } : x)),
          );
        },
        controller.signal,
      );
      setItems((prev) =>
        prev.map((x) =>
          x.localId === item.localId ? { ...x, status: 'done', progress: 100, uploaded } : x,
        ),
      );
      onFilesChange([...uploadedFiles.filter((f) => f.id !== uploaded.id), uploaded]);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Upload failed';
      const cancelled = msg.toLowerCase().includes('cancelled');
      setItems((prev) =>
        prev.map((x) =>
          x.localId === item.localId
            ? { ...x, status: cancelled ? 'cancelled' : 'error', error: cancelled ? 'Cancelled' : msg }
            : x,
        ),
      );
    }
  };

  const handleFiles = (fileList: FileList | null) => {
    if (!fileList || disabled) return;
    const selected = Array.from(fileList).slice(0, multiple ? 8 : 1);
    const created: PendingUpload[] = selected.map((file) => ({
      localId: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
      file,
      progress: 0,
      status: 'uploading',
      previewUrl: file.type.startsWith('image/') ? URL.createObjectURL(file) : undefined,
    }));
    setItems((prev) => [...created, ...prev]);
    created.forEach((it) => {
      void processUpload(it);
    });
    if (inputRef.current) inputRef.current.value = '';
  };

  const cancelItem = (localId: string) => {
    const found = items.find((i) => i.localId === localId);
    found?.abortController?.abort();
  };

  const retryItem = (item: PendingUpload) => {
    void processUpload(item);
  };

  const removeUploaded = (id: string) => {
    onFilesChange(uploadedFiles.filter((f) => f.id !== id));
    setItems((prev) => prev.filter((x) => x.uploaded?.id !== id));
  };

  return (
    <div className="space-y-3">
      <div className="text-xs font-semibold" style={{ color: 'var(--brand-text)' }}>
        {label}
      </div>
      <div
        onDragOver={(e) => {
          e.preventDefault();
          if (!disabled) setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          handleFiles(e.dataTransfer.files);
        }}
        className="rounded-xl p-6 text-center transition-colors border border-dashed"
        style={{
          borderColor: dragging ? 'var(--brand-primary)' : 'var(--brand-border)',
          backgroundColor: dragging ? 'var(--brand-primary-soft)' : 'var(--brand-surface-alt)',
        }}
      >
        <input
          ref={inputRef}
          type="file"
          multiple={multiple}
          className="hidden"
          onChange={(e) => handleFiles(e.target.files)}
          disabled={disabled}
        />
        <Upload className="w-5 h-5 mx-auto mb-2" style={{ color: 'var(--brand-primary)' }} />
        <p className="text-sm font-medium mb-1" style={{ color: 'var(--brand-text)' }}>
          Drag and drop files here, or{' '}
          <button
            type="button"
            disabled={disabled}
            onClick={() => inputRef.current?.click()}
            className="underline font-semibold cursor-pointer disabled:opacity-50"
            style={{ color: 'var(--brand-primary)' }}
          >
            browse your device
          </button>
        </p>
        <p className="text-xs" style={{ color: 'var(--brand-text-muted)' }}>
          {helperText || ALLOWED_EXT_HINT}
        </p>
      </div>

      {items.length > 0 && (
        <div className="space-y-2">
          {items.map((it) => (
            <div
              key={it.localId}
              className="flex items-center gap-3 p-3 rounded-lg text-xs"
              style={{
                backgroundColor: 'var(--brand-surface)',
                border: '1px solid var(--brand-border)',
              }}
            >
              {it.previewUrl ? (
                <img
                  src={it.previewUrl}
                  alt={it.file.name}
                  className="w-9 h-9 rounded object-cover shrink-0 border border-black/10"
                />
              ) : (
                <FileText className="w-5 h-5 shrink-0" style={{ color: 'var(--brand-primary)' }} />
              )}
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium truncate" style={{ color: 'var(--brand-text)' }}>
                    {it.file.name}
                  </span>
                  <span className="tabular-nums shrink-0" style={{ color: 'var(--brand-text-muted)' }}>
                    {formatBytes(it.file.size)} ·{' '}
                    {it.status === 'uploading'
                      ? `${it.progress}%`
                      : it.status === 'done'
                        ? 'Uploaded'
                        : it.status === 'cancelled'
                          ? 'Cancelled'
                          : 'Failed'}
                  </span>
                </div>
                {it.status === 'uploading' && (
                  <div className="mt-1.5 h-1.5 rounded-full overflow-hidden" style={{ backgroundColor: 'var(--brand-surface-alt)' }}>
                    <div
                      className="h-full transition-all duration-150"
                      style={{ width: `${it.progress}%`, backgroundColor: 'var(--brand-primary)' }}
                    />
                  </div>
                )}
                {it.error && <div className="mt-1 text-red-700">{it.error}</div>}
              </div>
              {it.status === 'uploading' && (
                <button
                  type="button"
                  onClick={() => cancelItem(it.localId)}
                  className="p-1.5 rounded hover:bg-black/5 cursor-pointer"
                  aria-label="Cancel upload"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
              {(it.status === 'error' || it.status === 'cancelled') && (
                <button
                  type="button"
                  onClick={() => retryItem(it)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded font-medium cursor-pointer"
                  style={{ backgroundColor: 'var(--brand-primary-soft)', color: 'var(--brand-primary)' }}
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Retry
                </button>
              )}
              {it.status === 'done' && it.uploaded && (
                <button
                  type="button"
                  onClick={() => removeUploaded(it.uploaded!.id)}
                  className="p-1.5 rounded hover:bg-black/5 cursor-pointer"
                  aria-label="Remove uploaded file"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
