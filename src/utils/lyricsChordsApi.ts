import { TimeSignature } from '../types';

export const PLACEHOLDER_CHORDPRO_MARKER = 'cribe aquí tu letra con';

export function isPlaceholderOrEmptyChordPro(chordPro?: string): boolean {
  const trimmed = (chordPro ?? '').trim();
  if (!trimmed) return true;
  return trimmed.includes(PLACEHOLDER_CHORDPRO_MARKER);
}

export interface RealLyricsChordsResult {
  found: boolean;
  hasChords: boolean;
  chordPro: string;
  originalKey?: string;
  bpm?: number;
  timeSignature?: TimeSignature;
  artist?: string;
  sourceName?: string;
  sourceUrl?: string;
}

function normalizeCompare(str: string): string {
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

async function fetchClientLrclibFallback(
  title: string,
  artist?: string,
  signal?: AbortSignal
): Promise<RealLyricsChordsResult> {
  try {
    const query = [title.trim(), artist?.trim()].filter(Boolean).join(' ');
    const res = await fetch(
      `https://lrclib.net/api/search?q=${encodeURIComponent(query)}`,
      { signal }
    );
    if (!res.ok) return { found: false, hasChords: false, chordPro: '' };

    const items = (await res.json()) as Array<{
      trackName?: string;
      artistName?: string;
      plainLyrics?: string;
    }>;

    const withLyrics = items.filter(
      (item) => typeof item.plainLyrics === 'string' && item.plainLyrics.trim().length > 40
    );
    if (withLyrics.length === 0) {
      return { found: false, hasChords: false, chordPro: '' };
    }

    const titleNorm = normalizeCompare(title);
    const artistNorm = artist ? normalizeCompare(artist) : '';
    let best = withLyrics[0];
    let bestScore = -1;

    for (let i = 0; i < withLyrics.length; i++) {
      const it = withLyrics[i];
      const tNorm = normalizeCompare(it.trackName ?? '');
      const aNorm = normalizeCompare(it.artistName ?? '');
      let score = Math.max(0, 10 - i);
      if (tNorm === titleNorm) score += 100;
      else if (tNorm.includes(titleNorm) || titleNorm.includes(tNorm)) score += 50;
      if (artistNorm && (aNorm.includes(artistNorm) || artistNorm.includes(aNorm))) score += 60;
      if (score > bestScore) {
        bestScore = score;
        best = it;
      }
    }

    const paragraphs = (best.plainLyrics ?? '')
      .trim()
      .split(/\n{2,}/)
      .map((p) => p.trim())
      .filter(Boolean);

    const formatted = paragraphs
      .map((p, idx) => `${idx === 0 ? '[Verso 1]' : idx === 1 ? '[Coro]' : `[Estrofa ${idx + 1}]`}\n${p}`)
      .join('\n\n');

    return {
      found: true,
      hasChords: false,
      chordPro: formatted,
      artist: best.artistName?.trim() || artist,
      sourceName: 'LRCLIB (Letra oficial)',
    };
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw err;
    }
    return { found: false, hasChords: false, chordPro: '' };
  }
}

export async function fetchRealLyricsAndChords(
  title: string,
  artist?: string,
  signal?: AbortSignal
): Promise<RealLyricsChordsResult> {
  const cleanTitle = title.trim();
  const cleanArtist = artist?.trim() || '';
  if (cleanTitle.length < 2) {
    return { found: false, hasChords: false, chordPro: '' };
  }

  const res = await fetch('/api/songs/fetch-lyrics-chords', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      title: cleanTitle,
      artist: cleanArtist || undefined,
    }),
    signal,
  });

  if (res.ok) {
    const data = (await res.json()) as {
      ok?: boolean;
      result?: RealLyricsChordsResult;
    };
    if (data.ok && data.result) {
      return data.result;
    }
  } else if (res.status === 404 || res.status === 502 || res.status === 503) {
    return fetchClientLrclibFallback(cleanTitle, cleanArtist, signal);
  }

  return { found: false, hasChords: false, chordPro: '' };
}
