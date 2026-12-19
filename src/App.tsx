import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AlertCircle } from 'lucide-react';
import { CreateQRPanel } from './components/CreateQRPanel';
import { ResultPanel } from './components/ResultPanel';
import { ScannerViewport, type ScanMode } from './components/ScannerViewport';
import {
  classifyQRPayload,
  dataUrlToFile,
  decodeQRFromImageElement,
  decodeQRFromVideoFrame,
  downloadQRDataUrl,
  generateQRDataUrl,
  type ScanRecord,
} from './utils/qrDecoder';

const HISTORY_STORAGE_KEY = 'qr_scanner_pro_history_v1';
const DEFAULT_QR_TEXT = '9842105573';

function loadStoredHistory(): ScanRecord[] {
  try {
    const raw = localStorage.getItem(HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export default function App() {
  const [mode, setMode] = useState<ScanMode>('upload');
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [activeResult, setActiveResult] = useState<string | null>(null);
  const [activeSource, setActiveSource] = useState<'upload' | 'camera' | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [history, setHistory] = useState<ScanRecord[]>(loadStoredHistory);

  const [qrInput, setQrInput] = useState<string>(DEFAULT_QR_TEXT);
  const [generatedQrUrl, setGeneratedQrUrl] = useState<string | null>(null);
  const [downloadedRecently, setDownloadedRecently] = useState(false);

  const [cameraActive, setCameraActive] = useState(false);
  const [cameraStarting, setCameraStarting] = useState(false);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const scanCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const lastScanRunRef = useRef<number>(0);
  const lastCameraScanRef = useRef<{ value: string; timestamp: number } | null>(null);
  const previewObjectUrlRef = useRef<string | null>(null);

  useEffect(() => {
    if (mode !== 'create') return;
    let cancelled = false;
    if (!qrInput.trim()) {
      setGeneratedQrUrl(null);
      return;
    }
    const timer = window.setTimeout(() => {
      generateQRDataUrl(qrInput)
        .then((url) => {
          if (!cancelled) {
            setGeneratedQrUrl(url);
          }
        })
        .catch(() => {
          if (!cancelled) {
            setGeneratedQrUrl(null);
          }
        });
    }, 120);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [mode, qrInput]);

  const persistHistory = useCallback((next: ScanRecord[]) => {
    setHistory(next);
    try {
      localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota errors
    }
  }, []);

  const recordScan = useCallback((data: string, source: 'upload' | 'camera') => {
    const classified = classifyQRPayload(data);
    setActiveResult(data);
    setActiveSource(source);
    setErrorMsg(null);

    setHistory((prev) => {
      const filtered = prev.filter((item) => item.data !== data);
      const entry: ScanRecord = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        data,
        kind: classified.kind,
        label: classified.label,
        source,
        scannedAt: Date.now(),
      };
      const next = [entry, ...filtered].slice(0, 12);
      try {
        localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage quota errors
      }
      return next;
    });
  }, []);

  const stopCamera = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
    setCameraStarting(false);
  }, []);

  const scanFrameLoop = useCallback(() => {
    const video = videoRef.current;
    if (!video || !streamRef.current) return;

    const now = performance.now();
    if (now - lastScanRunRef.current >= 180) {
      lastScanRunRef.current = now;

      if (!scanCanvasRef.current) {
        scanCanvasRef.current = document.createElement('canvas');
      }

      const decoded = decodeQRFromVideoFrame(video, scanCanvasRef.current);
      if (decoded) {
        const wallNow = Date.now();
        const last = lastCameraScanRef.current;
        const isDuplicateBurst = last && last.value === decoded && wallNow - last.timestamp < 2500;
        if (!isDuplicateBurst) {
          lastCameraScanRef.current = { value: decoded, timestamp: wallNow };
          recordScan(decoded, 'camera');
        }
      }
    }

    rafRef.current = requestAnimationFrame(scanFrameLoop);
  }, [recordScan]);

  const startCamera = useCallback(
    async (requestedFacing: 'environment' | 'user' = facingMode) => {
      stopCamera();
      setErrorMsg(null);
      setCameraStarting(true);

      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setCameraStarting(false);
        setErrorMsg(
          'Live camera requires a secure HTTPS browser context. Use "Upload Image" or open the app link directly in Chrome/Safari.'
        );
        return;
      }

      try {
        let stream: MediaStream;
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: {
              facingMode: { ideal: requestedFacing },
              width: { ideal: 1280 },
              height: { ideal: 720 },
            },
            audio: false,
          });
        } catch (constraintErr) {
          if (
            constraintErr instanceof DOMException &&
            (constraintErr.name === 'NotAllowedError' || constraintErr.name === 'PermissionDeniedError')
          ) {
            throw constraintErr;
          }
          stream = await navigator.mediaDevices.getUserMedia({
            video: true,
            audio: false,
          });
        }

        streamRef.current = stream;
        setCameraActive(true);
        setCameraStarting(false);

        const video = videoRef.current;
        if (video) {
          video.srcObject = stream;
          try {
            await video.play();
          } catch {
            video.onloadedmetadata = () => {
              video.play().catch(() => {});
            };
          }
        }

        rafRef.current = requestAnimationFrame(scanFrameLoop);
      } catch (err) {
        stopCamera();
        const errName = err instanceof DOMException ? err.name : '';
        if (errName === 'NotAllowedError' || errName === 'PermissionDeniedError') {
          setErrorMsg(
            'Camera permission was blocked by the browser or preview frame. Allow camera access in site settings, open the app URL directly in your mobile browser, or use "Upload Image".'
          );
        } else if (errName === 'NotFoundError' || errName === 'DevicesNotFoundError') {
          setErrorMsg('No camera hardware was detected on this device. Use "Upload Image" instead.');
        } else {
          setErrorMsg(
            'Could not start the camera stream. Close other camera apps or use "Upload Image".'
          );
        }
      }
    },
    [facingMode, scanFrameLoop, stopCamera]
  );

  const handleModeSwitch = (nextMode: ScanMode) => {
    setErrorMsg(null);

    if (nextMode === 'upload') {
      stopCamera();
      setMode('upload');
      // Open gallery immediately on Upload Image tap so users only tap once
      fileInputRef.current?.click();
      return;
    }

    if (nextMode === mode) return;
    setMode(nextMode);

    if (nextMode === 'camera') {
      startCamera(facingMode);
    } else {
      stopCamera();
    }
  };

  const handleOpenGallery = useCallback(() => {
    fileInputRef.current?.click();
  }, []);

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      handleImageFile(file);
    }
    e.target.value = '';
  };

  const handleFlipCamera = () => {
    const nextFacing = facingMode === 'environment' ? 'user' : 'environment';
    setFacingMode(nextFacing);
    if (cameraActive || mode === 'camera') {
      startCamera(nextFacing);
    }
  };

  const handleImageFile = useCallback(
    (file: File) => {
      if (!file.type.startsWith('image/')) {
        setErrorMsg('Please select a valid image file (PNG, JPG, WebP).');
        return;
      }

      setErrorMsg(null);

      if (previewObjectUrlRef.current) {
        URL.revokeObjectURL(previewObjectUrlRef.current);
      }
      const nextUrl = URL.createObjectURL(file);
      previewObjectUrlRef.current = nextUrl;
      setPreviewUrl(nextUrl);

      const img = new Image();
      img.onload = () => {
        const decoded = decodeQRFromImageElement(img);
        if (decoded) {
          recordScan(decoded, 'upload');
        } else {
          setActiveResult(null);
          setActiveSource(null);
          setErrorMsg('No QR code detected in this image. Please try a clearer photo.');
        }
      };
      img.onerror = () => {
        setErrorMsg('Unable to read this image file. Please try another photo.');
      };
      img.src = nextUrl;
    },
    [recordScan]
  );

  const handleDownloadGenerated = async () => {
    if (!generatedQrUrl) return;
    try {
      await downloadQRDataUrl(generatedQrUrl, `mr-waqas-qr-${Date.now()}.png`);
      setDownloadedRecently(true);
      window.setTimeout(() => setDownloadedRecently(false), 2000);
    } catch {
      setErrorMsg('Unable to download QR image. Try long-pressing the QR code to save it.');
    }
  };

  const handleTestGenerated = async () => {
    if (!generatedQrUrl) return;
    stopCamera();
    setMode('upload');
    const file = await dataUrlToFile(generatedQrUrl, 'generated-test-qr.png');
    handleImageFile(file);
  };

  useEffect(() => {
    const handlePaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const item of Array.from(items)) {
        if (item.type.startsWith('image/')) {
          const file = item.getAsFile();
          if (file) {
            if (mode !== 'upload') {
              stopCamera();
              setMode('upload');
            }
            handleImageFile(file);
            break;
          }
        }
      }
    };
    window.addEventListener('paste', handlePaste);
    return () => window.removeEventListener('paste', handlePaste);
  }, [handleImageFile, mode, stopCamera]);

  useEffect(() => {
    return () => {
      stopCamera();
      if (previewObjectUrlRef.current) {
        URL.revokeObjectURL(previewObjectUrlRef.current);
      }
    };
  }, [stopCamera]);

  const handleSelectHistory = (record: ScanRecord) => {
    setActiveResult(record.data);
    setActiveSource(record.source);
    setErrorMsg(null);
  };

  const handleClearHistory = () => {
    persistHistory([]);
  };

  return (
    <div className="fullscreen-app-surface flex flex-col">
      {/* Lightweight 4px GPU RGB Mobile Edge Lights (Red, Green, Blue) */}
      <div className="edge-rgb-frame" aria-hidden="true">
        <div className="edge-strip edge-strip-top">
          <div className="edge-track-h edge-anim-right" />
        </div>
        <div className="edge-strip edge-strip-right">
          <div className="edge-track-v edge-anim-down" />
        </div>
        <div className="edge-strip edge-strip-bottom">
          <div className="edge-track-h edge-anim-left" />
        </div>
        <div className="edge-strip edge-strip-left">
          <div className="edge-track-v edge-anim-up" />
        </div>
      </div>

      <main className="flex flex-1 flex-col justify-start px-4 py-5 sm:px-6 sm:py-8">
        <div className="mx-auto flex w-full max-w-[460px] flex-1 flex-col justify-center">
        {/* Centered Header with Large Blue Owner Title */}
        <header className="mb-5 text-center">
          <p className="owner-blue-text text-lg font-bold tracking-tight sm:text-xl text-balance leading-snug">
            Create this app by Mr Waqas Gujjar owner
          </p>

          <h1 className="neon-gradient-text mt-2 text-2xl font-bold tracking-tight sm:text-[1.7rem] text-balance">
            QR Code Scanner Pro
          </h1>
          <p className="mt-1 text-xs sm:text-sm text-sky-200/75">
            Scan QR images or camera, or create &amp; download codes
          </p>
        </header>

        {/* Mode Switcher Tabs */}
        <div
          role="tablist"
          aria-label="Scanner mode"
          className="mb-5 grid grid-cols-3 gap-1.5 rounded-2xl border border-sky-300/20 bg-[#040c22]/90 p-1.5"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'upload'}
            onClick={() => handleModeSwitch('upload')}
            className={`min-h-[44px] cursor-pointer rounded-xl px-2 py-2 text-xs sm:text-sm font-semibold transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#38bdf8] whitespace-nowrap ${
              mode === 'upload'
                ? 'border border-[#7dd3fc] bg-gradient-to-r from-[#2563eb] via-[#0ea5e9] to-[#38bdf8] text-white shadow-[0_0_14px_rgba(56,189,248,0.4)]'
                : 'border border-transparent text-sky-200/75 hover:bg-sky-900/35 hover:text-white'
            }`}
          >
            Upload Image
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'camera'}
            onClick={() => handleModeSwitch('camera')}
            className={`min-h-[44px] cursor-pointer rounded-xl px-2 py-2 text-xs sm:text-sm font-semibold transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#38bdf8] whitespace-nowrap ${
              mode === 'camera'
                ? 'border border-[#7dd3fc] bg-gradient-to-r from-[#2563eb] via-[#0ea5e9] to-[#38bdf8] text-white shadow-[0_0_14px_rgba(56,189,248,0.4)]'
                : 'border border-transparent text-sky-200/75 hover:bg-sky-900/35 hover:text-white'
            }`}
          >
            Live Camera
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'create'}
            onClick={() => handleModeSwitch('create')}
            className={`min-h-[44px] cursor-pointer rounded-xl px-2 py-2 text-xs sm:text-sm font-semibold transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#38bdf8] whitespace-nowrap ${
              mode === 'create'
                ? 'border border-[#7dd3fc] bg-gradient-to-r from-[#2563eb] via-[#0ea5e9] to-[#38bdf8] text-white shadow-[0_0_14px_rgba(56,189,248,0.4)]'
                : 'border border-transparent text-sky-200/75 hover:bg-sky-900/35 hover:text-white'
            }`}
          >
            Create QR
          </button>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          onChange={handleFileInputChange}
          className="hidden"
          aria-hidden="true"
        />

        {/* Glowing Blue Rounded Scanner / Generator Viewport */}
        <ScannerViewport
          mode={mode}
          previewUrl={previewUrl}
          generatedQrUrl={generatedQrUrl}
          cameraActive={cameraActive}
          cameraStarting={cameraStarting}
          facingMode={facingMode}
          videoRef={videoRef}
          onOpenGallery={handleOpenGallery}
          onFileSelected={handleImageFile}
          onStartCamera={() => startCamera(facingMode)}
          onStopCamera={stopCamera}
          onFlipCamera={handleFlipCamera}
        />

        {/* Inline Error Message */}
        {errorMsg && (
          <div
            role="alert"
            className="mt-4 flex items-start gap-2.5 rounded-xl border border-rose-400/30 bg-rose-500/15 px-3.5 py-2.5 text-xs leading-relaxed text-rose-200"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-300" aria-hidden="true" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Inline Below-Frame Content: Create QR inputs+download OR Scanned Result Card */}
        {mode === 'create' ? (
          <CreateQRPanel
            qrInput={qrInput}
            hasQrImage={Boolean(generatedQrUrl)}
            downloadedRecently={downloadedRecently}
            onChangeInput={setQrInput}
            onDownloadGenerated={handleDownloadGenerated}
            onTestGenerated={handleTestGenerated}
          />
        ) : (
          <ResultPanel
            activeResult={activeResult}
            activeSource={activeSource}
            history={history}
            onClearActive={() => {
              setActiveResult(null);
              setActiveSource(null);
            }}
            onSelectHistory={handleSelectHistory}
            onClearHistory={handleClearHistory}
          />
        )}
        </div>
      </main>
    </div>
  );
}
