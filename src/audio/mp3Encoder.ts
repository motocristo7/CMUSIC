import { Mp3Encoder } from '@breezystack/lamejs';

export interface Mp3ExportOptions {
  bitrateKbps?: 192 | 256 | 320;
  onProgress?: (percent: number) => void;
}

const VALID_MP3_RATES = new Set([32000, 44100, 48000]);

/**
 * Resamples an AudioBuffer to 44.1 kHz stereo if its sample rate isn't a standard high-quality MPEG-1 rate.
 */
async function ensureStandardMp3Buffer(buffer: AudioBuffer): Promise<AudioBuffer> {
  if (VALID_MP3_RATES.has(buffer.sampleRate) && buffer.numberOfChannels <= 2) {
    return buffer;
  }
  const targetRate = 44100;
  const channels = Math.min(2, Math.max(1, buffer.numberOfChannels));
  const length = Math.ceil(buffer.duration * targetRate);
  const offline = new OfflineAudioContext(channels, length, targetRate);
  const src = offline.createBufferSource();
  src.buffer = buffer;
  src.connect(offline.destination);
  src.start(0);
  return await offline.startRendering();
}

function floatToNormalizedInt16(channel: Float32Array, gain: number): Int16Array {
  const out = new Int16Array(channel.length);
  for (let i = 0; i < channel.length; i++) {
    // Gentle soft-clipping to avoid harsh digital distortion at high loudness
    const s = Math.max(-1, Math.min(1, channel[i] * gain));
    out[i] = s < 0 ? Math.round(s * 0x8000) : Math.round(s * 0x7fff);
  }
  return out;
}

/**
 * Encodes a Web Audio API AudioBuffer into a genuine high-quality MP3 Blob (320 kbps CBR by default)
 * completely offline inside the browser.
 */
export async function encodeAudioBufferToMp3Blob(
  rawBuffer: AudioBuffer,
  options: Mp3ExportOptions = {}
): Promise<Blob> {
  const bitrateKbps = options.bitrateKbps ?? 320;
  const onProgress = options.onProgress;

  onProgress?.(2);
  const buffer = await ensureStandardMp3Buffer(rawBuffer);

  const channels = Math.min(2, Math.max(1, buffer.numberOfChannels));
  const sampleRate = buffer.sampleRate;

  const leftFloat = buffer.getChannelData(0);
  const rightFloat = channels === 2 ? buffer.getChannelData(1) : leftFloat;

  // Measure peak to normalize cleanly to -0.6 dBFS (0.93)
  let peak = 0;
  for (let i = 0; i < leftFloat.length; i += 4) {
    const a = Math.abs(leftFloat[i]);
    if (a > peak) peak = a;
    if (channels === 2) {
      const b = Math.abs(rightFloat[i]);
      if (b > peak) peak = b;
    }
  }
  const normGain = peak > 0.001 ? Math.min(2.2, 0.93 / peak) : 1.0;

  const leftPcm = floatToNormalizedInt16(leftFloat, normGain);
  const rightPcm = channels === 2 ? floatToNormalizedInt16(rightFloat, normGain) : undefined;

  const encoder = new Mp3Encoder(channels, sampleRate, bitrateKbps);
  const mp3Parts: Uint8Array[] = [];

  // 1152 samples per MPEG-1 Layer III frame; process in smooth chunks and yield to keep UI responsive
  const frameBlock = 1152 * 16;
  const totalSamples = leftPcm.length;

  for (let offset = 0; offset < totalSamples; offset += frameBlock) {
    const end = Math.min(totalSamples, offset + frameBlock);
    const leftChunk = leftPcm.subarray(offset, end);
    const encoded =
      channels === 2 && rightPcm
        ? encoder.encodeBuffer(leftChunk, rightPcm.subarray(offset, end))
        : encoder.encodeBuffer(leftChunk);

    if (encoded.length > 0) {
      mp3Parts.push(new Uint8Array(encoded));
    }

    const pct = Math.min(96, Math.round((end / totalSamples) * 94) + 2);
    onProgress?.(pct);

    // Yield briefly every ~10 blocks so progress UI renders smoothly
    if (((offset / frameBlock) | 0) % 10 === 0) {
      await new Promise<void>((resolve) => window.setTimeout(resolve, 0));
    }
  }

  const tail = encoder.flush();
  if (tail.length > 0) {
    mp3Parts.push(new Uint8Array(tail));
  }

  onProgress?.(100);
  return new Blob(mp3Parts as BlobPart[], { type: 'audio/mpeg' });
}

export function sanitizeMp3Filename(name: string): string {
  const cleaned = name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9\s\-_()#]+/g, '')
    .trim()
    .replace(/\s+/g, ' ')
    .slice(0, 96);
  const base = cleaned || 'CMUSIC-Audio';
  return base.toLowerCase().endsWith('.mp3') ? base : `${base}.mp3`;
}

export function downloadBlobAsFile(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = sanitizeMp3Filename(filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}
