import React, { useState } from 'react';
import {
  Camera,
  QrCode,
  RefreshCw,
  SwitchCamera,
  Upload,
  VideoOff,
} from 'lucide-react';

export type ScanMode = 'upload' | 'camera' | 'create';

interface ScannerViewportProps {
  mode: ScanMode;
  previewUrl: string | null;
  generatedQrUrl: string | null;
  cameraActive: boolean;
  cameraStarting: boolean;
  facingMode: 'environment' | 'user';
  videoRef: React.RefObject<HTMLVideoElement | null>;
  onOpenGallery: () => void;
  onFileSelected: (file: File) => void;
  onStartCamera: () => void;
  onStopCamera: () => void;
  onFlipCamera: () => void;
}

export function ScannerViewport({
  mode,
  previewUrl,
  generatedQrUrl,
  cameraActive,
  cameraStarting,
  facingMode,
  videoRef,
  onOpenGallery,
  onFileSelected,
  onStartCamera,
  onStopCamera,
  onFlipCamera,
}: ScannerViewportProps) {
  const [isDragging, setIsDragging] = useState(false);

  const handleBoxClick = () => {
    if (mode === 'upload') {
      onOpenGallery();
    }
  };

  const handleBoxKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (mode === 'upload' && (e.key === 'Enter' || e.key === ' ')) {
      e.preventDefault();
      onOpenGallery();
    }
  };

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    if (mode !== 'upload') return;
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = () => {
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    if (mode !== 'upload') return;
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file && file.type.startsWith('image/')) {
      onFileSelected(file);
    }
  };

  return (
    <div className="flex flex-col">
      {/* Pure Blue Glowing Rounded Frame */}
      <div className="led-frame">
        <div
          role={mode === 'upload' ? 'button' : undefined}
          tabIndex={mode === 'upload' ? 0 : undefined}
          aria-label={
            mode === 'upload'
              ? previewUrl
                ? 'Choose another QR image from gallery'
                : 'Open gallery to choose QR image'
              : mode === 'camera'
                ? 'Live camera QR viewfinder'
                : 'Generated QR code preview'
          }
          onClick={handleBoxClick}
          onKeyDown={handleBoxKeyDown}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          className={`black-scanner-box flex flex-col items-center justify-center transition-opacity focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#38bdf8] ${
            mode === 'upload' ? 'cursor-pointer' : 'cursor-default'
          } ${isDragging ? 'ring-2 ring-[#38bdf8]' : ''}`}
        >
          {/* Animated Laser Scan Line (upload or active live camera) */}
          {(mode === 'upload' || (mode === 'camera' && cameraActive)) && (
            <div className="laser-track" aria-hidden="true">
              <div className="laser-carrier">
                <div className="laser-line" />
              </div>
            </div>
          )}

          {/* Upload Mode View */}
          {mode === 'upload' && !previewUrl && (
            <div className="relative z-10 flex flex-col items-center px-6 text-center select-none">
              <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-sky-400/30 bg-sky-500/15 text-[#38bdf8]">
                <Upload className="h-6 w-6" aria-hidden="true" />
              </div>
              <h2 className="text-base font-semibold text-slate-100">
                {isDragging ? 'Drop QR image here' : 'Tap to Open Gallery'}
              </h2>
              <p className="mt-1.5 text-xs text-sky-200/75">
                Pick a QR photo (PNG, JPG, WebP) to decode instantly
              </p>
            </div>
          )}

          {mode === 'upload' && previewUrl && (
            <div className="relative h-full w-full p-3">
              <img
                src={previewUrl}
                alt="Uploaded QR code preview"
                referrerPolicy="no-referrer"
                className="h-full w-full rounded-[12px] object-contain"
              />
              <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-center justify-center bg-gradient-to-t from-black/85 via-black/45 to-transparent pb-3 pt-8">
                <span className="text-xs font-medium text-sky-100">
                  Tap photo to pick another
                </span>
              </div>
            </div>
          )}

          {/* Create QR Mode View — perfectly concentric rounded card */}
          {mode === 'create' && (
            <div className="relative z-10 flex h-full w-full items-center justify-center p-3.5">
              {generatedQrUrl ? (
                <div className="flex h-full w-full items-center justify-center overflow-hidden rounded-[12px] bg-white p-2.5 shadow-xl">
                  <img
                    src={generatedQrUrl}
                    alt="Generated QR code ready to download or scan"
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-contain"
                  />
                </div>
              ) : (
                <div className="flex flex-col items-center text-center">
                  <QrCode className="h-10 w-10 text-sky-400/60" aria-hidden="true" />
                  <p className="mt-2 text-xs text-sky-200/75">
                    Type a number or link below to create QR
                  </p>
                </div>
              )}
            </div>
          )}

          {/* Camera Video Element: Kept mounted without display:none so mobile browsers allow play() */}
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted
            className={`absolute inset-0 h-full w-full rounded-[22px] object-cover transition-opacity duration-200 ${
              mode === 'camera' && cameraActive
                ? 'opacity-100 pointer-events-auto'
                : 'opacity-0 pointer-events-none'
            } ${facingMode === 'user' ? 'scale-x-[-1]' : ''}`}
          />

          {mode === 'camera' && !cameraActive && (
            <div className="relative z-10 flex flex-col items-center px-6 text-center">
              <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-sky-400/30 bg-sky-500/15 text-[#38bdf8]">
                <Camera className="h-6 w-6" aria-hidden="true" />
              </div>
              <h2 className="text-base font-semibold text-slate-100">
                {cameraStarting ? 'Starting camera...' : 'Camera Ready'}
              </h2>
              <p className="mt-1.5 text-xs text-sky-200/75">
                Point your lens at any QR code to decode automatically
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Action Controls Below Scanner Frame for Upload & Camera modes */}
      {mode === 'upload' && (
        <div className="mx-auto mt-4 flex w-full max-w-[400px] items-center gap-3">
          <button
            type="button"
            onClick={onOpenGallery}
            className="flex min-h-[44px] flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#38bdf8] via-[#0ea5e9] to-[#2563eb] px-4 py-2.5 text-sm font-semibold text-white shadow-[0_6px_20px_rgba(14,165,233,0.35)] transition-transform duration-150 hover:brightness-110 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#38bdf8] whitespace-nowrap"
          >
            <Upload className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{previewUrl ? 'Pick Another Image' : 'Open Gallery'}</span>
          </button>
        </div>
      )}

      {mode === 'camera' && (
        <div className="mx-auto mt-4 flex w-full max-w-[400px] items-center gap-3">
          {cameraActive ? (
            <button
              type="button"
              onClick={onStopCamera}
              className="flex min-h-[44px] flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl border border-sky-300/20 bg-sky-950/60 px-4 py-2.5 text-sm font-semibold text-white transition-transform duration-150 hover:bg-sky-900/60 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#38bdf8] whitespace-nowrap"
            >
              <VideoOff className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Stop Camera</span>
            </button>
          ) : (
            <button
              type="button"
              disabled={cameraStarting}
              onClick={onStartCamera}
              className="flex min-h-[44px] flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#38bdf8] via-[#0ea5e9] to-[#2563eb] px-4 py-2.5 text-sm font-semibold text-white shadow-[0_6px_20px_rgba(14,165,233,0.35)] transition-transform duration-150 hover:brightness-110 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#38bdf8] whitespace-nowrap"
            >
              {cameraStarting ? (
                <RefreshCw className="h-4 w-4 shrink-0 animate-spin" aria-hidden="true" />
              ) : (
                <Camera className="h-4 w-4 shrink-0" aria-hidden="true" />
              )}
              <span>{cameraStarting ? 'Starting...' : 'Start Camera'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={onFlipCamera}
            className="flex min-h-[44px] flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl border border-sky-300/20 bg-sky-950/60 px-4 py-2.5 text-sm font-semibold text-white transition-transform duration-150 hover:bg-sky-900/60 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#38bdf8] whitespace-nowrap"
          >
            <SwitchCamera className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Flip Camera</span>
          </button>
        </div>
      )}
    </div>
  );
}
