import React, { useEffect, useRef, useState } from 'react';
import { Camera, Check, RotateCcw, ZoomIn, ZoomOut } from 'lucide-react';

interface PhotoCropperProps {
  onPhotoReady: (payload: { dataUrl: string; fileName: string; mimeType: string; width: number; height: number } | null) => void;
  existingPreview?: string | null;
}

export const PhotoCropper: React.FC<PhotoCropperProps> = ({ onPhotoReady, existingPreview }) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [imgEl, setImgEl] = useState<HTMLImageElement | null>(null);
  const [fileName, setFileName] = useState<string>('student-photo.jpg');
  const [zoom, setZoom] = useState<number>(1);
  const [offsetX, setOffsetX] = useState<number>(0);
  const [offsetY, setOffsetY] = useState<number>(0);
  const [error, setError] = useState<string | null>(null);
  const [confirmedUrl, setConfirmedUrl] = useState<string | null>(existingPreview || null);

  useEffect(() => {
    if (!imgEl || !canvasRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const size = 600;
    canvas.width = size;
    canvas.height = size;
    ctx.fillStyle = '#F5F5F4';
    ctx.fillRect(0, 0, size, size);

    const minDim = Math.min(imgEl.naturalWidth, imgEl.naturalHeight);
    const scale = (size / minDim) * zoom;
    const drawW = imgEl.naturalWidth * scale;
    const drawH = imgEl.naturalHeight * scale;
    const dx = (size - drawW) / 2 + offsetX;
    const dy = (size - drawH) / 2 + offsetY;
    ctx.drawImage(imgEl, dx, dy, drawW, drawH);

    // Subtle centering guide in canvas preview only? Better keep canvas clean for export!
  }, [imgEl, zoom, offsetX, offsetY]);

  const handleFile = (file?: File) => {
    if (!file) return;
    setError(null);
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setError('Please upload a JPEG, PNG, or WebP photograph.');
      return;
    }
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      if (img.naturalWidth < 600 || img.naturalHeight < 600) {
        URL.revokeObjectURL(url);
        setError(
          `Image is ${img.naturalWidth} × ${img.naturalHeight} px. Formal student photographs must be at least 600 × 600 pixels.`,
        );
        return;
      }
      setFileName(file.name.replace(/\.[^.]+$/, '') + '-600x600.jpg');
      setImgEl(img);
      setZoom(1);
      setOffsetX(0);
      setOffsetY(0);
      setConfirmedUrl(null);
      onPhotoReady(null);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      setError('Could not decode image file. Please select a valid photograph.');
    };
    img.src = url;
  };

  const confirmCrop = () => {
    if (!canvasRef.current) return;
    const dataUrl = canvasRef.current.toDataURL('image/jpeg', 0.92);
    setConfirmedUrl(dataUrl);
    onPhotoReady({ dataUrl, fileName, mimeType: 'image/jpeg', width: 600, height: 600 });
  };

  const reset = () => {
    setImgEl(null);
    setConfirmedUrl(null);
    setError(null);
    setZoom(1);
    setOffsetX(0);
    setOffsetY(0);
    onPhotoReady(null);
  };

  return (
    <div
      className="rounded-xl p-5 space-y-4"
      style={{
        backgroundColor: 'var(--brand-surface-alt)',
        border: '1px solid var(--brand-border)',
      }}
    >
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
        <div>
          <h4 className="text-sm font-semibold" style={{ color: 'var(--brand-text)' }}>
            Formal student photograph (600 × 600 px square)
          </h4>
          <p className="text-xs mt-1 leading-relaxed" style={{ color: 'var(--brand-text-muted)' }}>
            Clear, centered face · Neutral background · Natural lighting · No filters or distortion.
          </p>
        </div>
        {(imgEl || confirmedUrl) && (
          <button
            type="button"
            onClick={reset}
            className="inline-flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-lg border cursor-pointer whitespace-nowrap shrink-0"
            style={{ borderColor: 'var(--brand-border)', backgroundColor: 'var(--brand-surface)', color: 'var(--brand-text)' }}
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Replace photo
          </button>
        )}
      </div>

      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="hidden"
        onChange={(e) => handleFile(e.target.files?.[0])}
      />

      {error && (
        <div className="text-xs px-3 py-2 rounded-lg bg-red-50 border border-red-200 text-red-800">
          {error}
        </div>
      )}

      {!imgEl && !confirmedUrl && (
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          className="w-full py-10 px-6 rounded-xl border border-dashed flex flex-col items-center justify-center gap-2 cursor-pointer transition-colors"
          style={{
            borderColor: 'var(--brand-border)',
            backgroundColor: 'var(--brand-surface)',
            color: 'var(--brand-text)',
          }}
        >
          <Camera className="w-6 h-6" style={{ color: 'var(--brand-primary)' }} />
          <span className="text-sm font-semibold">Select formal photograph</span>
          <span className="text-xs" style={{ color: 'var(--brand-text-muted)' }}>
            Minimum 600 × 600 pixels · JPEG, PNG, or WebP
          </span>
        </button>
      )}

      {imgEl && !confirmedUrl && (
        <div className="grid grid-cols-1 md:grid-cols-[240px_1fr] gap-5 items-start">
          <div className="relative w-full max-w-[240px] aspect-square rounded-lg overflow-hidden border" style={{ borderColor: 'var(--brand-border)' }}>
            <canvas ref={canvasRef} className="w-full h-full block" />
            <div
              className="pointer-events-none absolute inset-[14%] rounded-full border border-dashed border-white/80"
              aria-hidden="true"
            />
          </div>
          <div className="space-y-4">
            <div>
              <label className="flex items-center justify-between text-xs font-medium mb-1" style={{ color: 'var(--brand-text)' }}>
                <span className="inline-flex items-center gap-1.5">
                  <ZoomIn className="w-3.5 h-3.5" /> Zoom
                </span>
                <span className="tabular-nums">{zoom.toFixed(2)}×</span>
              </label>
              <div className="flex items-center gap-2">
                <ZoomOut className="w-3.5 h-3.5" style={{ color: 'var(--brand-text-muted)' }} />
                <input
                  type="range"
                  min={1}
                  max={2.4}
                  step={0.02}
                  value={zoom}
                  onChange={(e) => setZoom(Number(e.target.value))}
                  className="w-full accent-[var(--brand-primary)]"
                />
                <ZoomIn className="w-3.5 h-3.5" style={{ color: 'var(--brand-text-muted)' }} />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-medium mb-1 block" style={{ color: 'var(--brand-text)' }}>
                  Horizontal position
                </label>
                <input
                  type="range"
                  min={-220}
                  max={220}
                  value={offsetX}
                  onChange={(e) => setOffsetX(Number(e.target.value))}
                  className="w-full accent-[var(--brand-primary)]"
                />
              </div>
              <div>
                <label className="text-xs font-medium mb-1 block" style={{ color: 'var(--brand-text)' }}>
                  Vertical position
                </label>
                <input
                  type="range"
                  min={-220}
                  max={220}
                  value={offsetY}
                  onChange={(e) => setOffsetY(Number(e.target.value))}
                  className="w-full accent-[var(--brand-primary)]"
                />
              </div>
            </div>
            <button
              type="button"
              onClick={confirmCrop}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-semibold text-white cursor-pointer"
              style={{ backgroundColor: 'var(--brand-primary)' }}
            >
              <Check className="w-4 h-4" />
              Confirm 600 × 600 square crop
            </button>
          </div>
        </div>
      )}

      {confirmedUrl && (
        <div className="flex items-center gap-4">
          <img
            src={confirmedUrl}
            alt="Confirmed formal student portrait"
            className="w-24 h-24 rounded-lg object-cover border"
            style={{ borderColor: 'var(--brand-border)' }}
          />
          <div className="text-xs space-y-1">
            <div className="font-semibold text-emerald-800 inline-flex items-center gap-1.5">
              <Check className="w-4 h-4" /> Ready for verification
            </div>
            <div style={{ color: 'var(--brand-text-muted)' }}>
              Exported at exactly 600 × 600 px JPEG with neutral framing.
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
