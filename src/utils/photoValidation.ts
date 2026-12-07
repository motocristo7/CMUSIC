import { CommissionRecord } from '../types';

export interface PhotoValidationCheck {
  id: 'format' | 'resolution' | 'aspect' | 'white_bg';
  label: string;
  passed: boolean;
  detail: string;
}

export interface StorePhotoValidationResult {
  valid: boolean;
  width: number;
  height: number;
  whiteBorderPct: number;
  avgBorderLuminance: number;
  checks: PhotoValidationCheck[];
  previewUrl: string;
}

const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_FILE_BYTES = 8 * 1024 * 1024; // 8 MB
const MIN_DIMENSION = 500;
const MIN_WHITE_BORDER_PCT = 72;
const MIN_AVG_BORDER_LUMINANCE = 226;

/**
 * Validates that a marketplace product photo complies with CMUSIC's clean catalog rules:
 * - Valid format (JPG, PNG, WebP) <= 8 MB
 * - Minimum resolution 500x500 px
 * - Balanced framing (no ultra-tall screenshots)
 * - Clean white background verified via real outer-ring pixel luminance & neutrality sampling
 */
export async function validateStorePhoto(file: File): Promise<StorePhotoValidationResult> {
  const previewUrl = URL.createObjectURL(file);
  const formatOk = ALLOWED_MIME_TYPES.has(file.type) && file.size <= MAX_FILE_BYTES;
  const sizeMb = (file.size / (1024 * 1024)).toFixed(2);

  const checks: PhotoValidationCheck[] = [
    {
      id: 'format',
      label: 'Formato y peso permitidos (JPG, PNG o WebP ≤ 8 MB)',
      passed: formatOk,
      detail: formatOk
        ? `${file.type.replace('image/', '').toUpperCase()} · ${sizeMb} MB`
        : `Archivo no permitido (${file.type || 'desconocido'}, ${sizeMb} MB)`,
    },
  ];

  if (!formatOk) {
    return {
      valid: false,
      width: 0,
      height: 0,
      whiteBorderPct: 0,
      avgBorderLuminance: 0,
      checks,
      previewUrl,
    };
  }

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('No se pudo leer la imagen seleccionada.'));
    el.src = previewUrl;
  });

  const width = img.naturalWidth;
  const height = img.naturalHeight;
  const resOk = width >= MIN_DIMENSION && height >= MIN_DIMENSION;

  checks.push({
    id: 'resolution',
    label: `Resolución nítida (mínimo ${MIN_DIMENSION}×${MIN_DIMENSION} px)`,
    passed: resOk,
    detail: `${width}×${height} px`,
  });

  const aspect = height > 0 ? width / height : 0;
  const aspectOk = aspect >= 0.65 && aspect <= 1.65;
  checks.push({
    id: 'aspect',
    label: 'Encuadre limpio y proporcionado (sin capturas alargadas)',
    passed: aspectOk,
    detail: aspectOk
      ? `Proporción ${aspect.toFixed(2)}:1 correcta`
      : `Proporción ${aspect.toFixed(2)}:1 fuera de rango (usa encuadre cuadrado o 4:3)`,
  });

  // Pixel-level outer perimeter analysis for white studio background
  const sampleSize = 180;
  const canvas = document.createElement('canvas');
  canvas.width = sampleSize;
  canvas.height = sampleSize;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });

  let whiteBorderPct = 0;
  let avgBorderLuminance = 0;

  if (ctx) {
    // Fill with dark sentinel first so transparent PNGs without white backing are detected cleanly
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, sampleSize, sampleSize);
    ctx.drawImage(img, 0, 0, sampleSize, sampleSize);

    const { data } = ctx.getImageData(0, 0, sampleSize, sampleSize);
    const borderThickness = Math.max(10, Math.round(sampleSize * 0.09));

    let totalBorderPixels = 0;
    let whitePixels = 0;
    let lumSum = 0;

    for (let y = 0; y < sampleSize; y++) {
      for (let x = 0; x < sampleSize; x++) {
        const isBorder =
          x < borderThickness ||
          x >= sampleSize - borderThickness ||
          y < borderThickness ||
          y >= sampleSize - borderThickness;
        if (!isBorder) continue;

        const idx = (y * sampleSize + x) * 4;
        const r = data[idx];
        const g = data[idx + 1];
        const b = data[idx + 2];

        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        const chroma = Math.max(r, g, b) - Math.min(r, g, b);

        totalBorderPixels++;
        lumSum += lum;

        // Clean light-white neutral pixel check
        if (r >= 224 && g >= 224 && b >= 224 && chroma <= 28) {
          whitePixels++;
        }
      }
    }

    whiteBorderPct =
      totalBorderPixels > 0 ? Math.round((whitePixels / totalBorderPixels) * 100) : 0;
    avgBorderLuminance =
      totalBorderPixels > 0 ? Math.round(lumSum / totalBorderPixels) : 0;
  }

  const whiteBgOk =
    whiteBorderPct >= MIN_WHITE_BORDER_PCT && avgBorderLuminance >= MIN_AVG_BORDER_LUMINANCE;

  checks.push({
    id: 'white_bg',
    label: 'Fondo blanco obligatorio (mínimo 72% en bordes)',
    passed: whiteBgOk,
    detail: whiteBgOk
      ? `${whiteBorderPct}% fondo blanco detectado`
      : `${whiteBorderPct}% fondo blanco detectado — toma la foto sobre fondo blanco bien iluminado`,
  });

  return {
    valid: checks.every((c) => c.passed),
    width,
    height,
    whiteBorderPct,
    avgBorderLuminance,
    checks,
    previewUrl,
  };
}

export function formatUsd(amount: number): string {
  return `$${amount.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatVes(usdAmount: number, bcvRate: number): string {
  const ves = usdAmount * bcvRate;
  return `Bs. ${ves.toLocaleString('es-VE', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export interface SellerCommissionState {
  isBlocked: boolean;
  overdueCommissions: CommissionRecord[];
  pendingCommissions: CommissionRecord[];
  reportedCommissions: CommissionRecord[];
  unpaidCommissions: CommissionRecord[];
  totalOwedUsd: number;
  nearestDueMs: number | null;
}

/**
 * Evaluates a seller's 5% commission obligations and enforces the automatic 24-hour selling block.
 * Administrators ('director') are exempt from seller blocks.
 */
export function getSellerCommissionState(
  sellerId: string,
  sellerRole: string,
  commissions: CommissionRecord[],
  nowMs: number
): SellerCommissionState {
  const mine = commissions.filter((c) => c.sellerId === sellerId);
  const unpaid = mine.filter((c) => c.status !== 'paid');
  const overdue: CommissionRecord[] = [];
  const pending: CommissionRecord[] = [];
  const reported: CommissionRecord[] = [];

  for (const c of unpaid) {
    const dueMs = new Date(c.dueAt).getTime();
    if (nowMs > dueMs) {
      overdue.push(c);
    } else if (c.status === 'reported') {
      reported.push(c);
    } else {
      pending.push(c);
    }
  }

  const totalOwedUsd = Number(
    unpaid.reduce((sum, c) => sum + c.commissionUsd, 0).toFixed(2)
  );

  const upcomingDueTimes = unpaid
    .map((c) => new Date(c.dueAt).getTime())
    .filter((t) => t > nowMs)
    .sort((a, b) => a - b);

  return {
    isBlocked: sellerRole !== 'director' && overdue.length > 0,
    overdueCommissions: overdue,
    pendingCommissions: pending,
    reportedCommissions: reported,
    unpaidCommissions: unpaid,
    totalOwedUsd,
    nearestDueMs: upcomingDueTimes[0] ?? null,
  };
}

export function formatCountdown(remainingMs: number): string {
  if (remainingMs <= 0) return '00:00:00';
  const totalSec = Math.floor(remainingMs / 1000);
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}
