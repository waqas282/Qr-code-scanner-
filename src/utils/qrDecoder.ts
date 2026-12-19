import jsQR from 'jsqr';
import QRCode from 'qrcode';

export type PayloadKind = 'url' | 'number' | 'wifi' | 'email' | 'phone' | 'text';

export interface WifiDetails {
  ssid: string;
  password: string;
  security: string;
}

export interface ClassifiedPayload {
  kind: PayloadKind;
  label: string;
  detail: string;
  href?: string;
  wifi?: WifiDetails;
}

export interface ScanRecord {
  id: string;
  data: string;
  kind: PayloadKind;
  label: string;
  source: 'upload' | 'camera';
  scannedAt: number;
}

export async function generateQRDataUrl(text: string): Promise<string> {
  const payload = text.trim() || '1234567890';
  return QRCode.toDataURL(payload, {
    width: 600,
    margin: 4,
    errorCorrectionLevel: 'H',
    color: {
      dark: '#040406',
      light: '#ffffff',
    },
  });
}

export async function dataUrlToFile(dataUrl: string, filename: string): Promise<File> {
  const response = await fetch(dataUrl);
  const blob = await response.blob();
  return new File([blob], filename, { type: blob.type || 'image/png' });
}

export async function downloadQRDataUrl(dataUrl: string, filename: string): Promise<void> {
  const response = await fetch(dataUrl);
  const blob = await response.blob();
  const blobUrl = URL.createObjectURL(blob);

  const link = document.createElement('a');
  link.href = blobUrl;
  link.download = filename;
  link.rel = 'noopener';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);

  window.setTimeout(() => {
    URL.revokeObjectURL(blobUrl);
  }, 1500);
}

export function decodeQRFromImageElement(img: HTMLImageElement): string | null {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;

  const maxDimension = 1800;
  let width = img.naturalWidth || img.width;
  let height = img.naturalHeight || img.height;

  if (width === 0 || height === 0) return null;

  if (Math.max(width, height) > maxDimension) {
    const scale = maxDimension / Math.max(width, height);
    width = Math.round(width * scale);
    height = Math.round(height * scale);
  }

  canvas.width = width;
  canvas.height = height;
  ctx.drawImage(img, 0, 0, width, height);

  const imageData = ctx.getImageData(0, 0, width, height);
  const code = jsQR(imageData.data, imageData.width, imageData.height, {
    inversionAttempts: 'attemptBoth',
  });

  if (code && code.data) {
    return code.data;
  }

  // Fallback pass on full native resolution if scaled down
  const nativeW = img.naturalWidth || img.width;
  const nativeH = img.naturalHeight || img.height;
  if (nativeW !== width || nativeH !== height) {
    canvas.width = nativeW;
    canvas.height = nativeH;
    ctx.drawImage(img, 0, 0, nativeW, nativeH);
    const nativeData = ctx.getImageData(0, 0, nativeW, nativeH);
    const nativeCode = jsQR(nativeData.data, nativeData.width, nativeData.height, {
      inversionAttempts: 'attemptBoth',
    });
    if (nativeCode && nativeCode.data) {
      return nativeCode.data;
    }
  }

  return null;
}

export function decodeQRFromVideoFrame(
  video: HTMLVideoElement,
  canvas: HTMLCanvasElement
): string | null {
  if (video.readyState < video.HAVE_CURRENT_DATA) return null;
  if (video.videoWidth === 0 || video.videoHeight === 0) return null;

  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;

  const maxScanWidth = 640;
  const scale = video.videoWidth > maxScanWidth ? maxScanWidth / video.videoWidth : 1;
  const targetWidth = Math.round(video.videoWidth * scale);
  const targetHeight = Math.round(video.videoHeight * scale);

  if (canvas.width !== targetWidth || canvas.height !== targetHeight) {
    canvas.width = targetWidth;
    canvas.height = targetHeight;
  }

  ctx.drawImage(video, 0, 0, targetWidth, targetHeight);

  const imageData = ctx.getImageData(0, 0, targetWidth, targetHeight);
  const code = jsQR(imageData.data, imageData.width, imageData.height, {
    inversionAttempts: 'attemptBoth',
  });

  return code && code.data ? code.data : null;
}

function parseWifiString(raw: string): WifiDetails | undefined {
  if (!raw.toUpperCase().startsWith('WIFI:')) return undefined;
  const body = raw.slice(5);
  const extract = (key: string) => {
    const match = body.match(new RegExp(`${key}:([^;]*)`, 'i'));
    return match ? match[1].replace(/\\([\\;,:])/g, '$1') : '';
  };
  const ssid = extract('S');
  const password = extract('P');
  const security = extract('T') || 'Open';
  if (!ssid && !password) return undefined;
  return { ssid, password, security };
}

export function classifyQRPayload(raw: string): ClassifiedPayload {
  const trimmed = raw.trim();

  if (/^https?:\/\//i.test(trimmed)) {
    let hostname = '';
    try {
      hostname = new URL(trimmed).hostname;
    } catch {
      hostname = 'Web address';
    }
    return {
      kind: 'url',
      label: 'Web Link',
      detail: hostname,
      href: trimmed,
    };
  }

  const wifi = parseWifiString(trimmed);
  if (wifi) {
    return {
      kind: 'wifi',
      label: 'Wi-Fi Network',
      detail: wifi.ssid || 'Wireless credentials',
      wifi,
    };
  }

  if (/^\d+$/.test(trimmed)) {
    return {
      kind: 'number',
      label: 'Numeric Code',
      detail: `${trimmed.length} ${trimmed.length === 1 ? 'digit' : 'digits'}`,
    };
  }

  if (/^mailto:/i.test(trimmed) || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
    const address = trimmed.replace(/^mailto:/i, '').split('?')[0];
    return {
      kind: 'email',
      label: 'Email Address',
      detail: address,
      href: /^mailto:/i.test(trimmed) ? trimmed : `mailto:${trimmed}`,
    };
  }

  if (/^tel:/i.test(trimmed) || /^\+?[\d\s\-()]{7,18}$/.test(trimmed)) {
    const cleanPhone = trimmed.replace(/^tel:/i, '').trim();
    return {
      kind: 'phone',
      label: 'Phone Number',
      detail: cleanPhone,
      href: `tel:${cleanPhone.replace(/\s+/g, '')}`,
    };
  }

  return {
    kind: 'text',
    label: 'Text Code',
    detail: `${trimmed.length} ${trimmed.length === 1 ? 'character' : 'characters'}`,
  };
}
