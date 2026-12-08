import { TimeSignature } from '../types';

export const PLACEHOLDER_CHORDPRO_MARKER = 'cribe aquí tu letra con';

export function isPlaceholderOrEmptyChordPro(chordPro?: string): boolean {
  const trimmed = (chordPro ?? '').trim();
  if (!trimmed || trimmed.length < 18) return true;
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
  title?: string;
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

function cleanTitle(raw: string): string {
  return raw
    .replace(/[\(\[\{][^)\]\}]{1,45}[\)\]\}]/g, ' ')
    .replace(/\b(?:en\s*vivo|live|official\s*video|video\s*oficial|letra|acordes)\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function formatPlainLyrics(plain: string): string {
  const paragraphs = plain
    .replace(/\r\n/g, '\n')
    .trim()
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);

  return paragraphs
    .map((p, idx) => `${idx === 0 ? '[Verso 1]' : idx === 1 ? '[Coro]' : `[Estrofa ${idx + 1}]`}\n${p}`)
    .join('\n\n');
}

async function fetchClientLyricsFallback(
  title: string,
  artist?: string,
  signal?: AbortSignal
): Promise<RealLyricsChordsResult> {
  const cleanedTitle = cleanTitle(title) || title.trim();
  const cleanArtist =
    artist && artist.trim().toLowerCase() !== 'autor desconocido' ? artist.trim() : '';

  // 1. LRCLIB public CORS API (try title+artist, then title only)
  const queries = [
    [cleanedTitle, cleanArtist].filter(Boolean).join(' '),
    cleanedTitle,
  ].filter((q, idx, arr) => q.length >= 2 && arr.indexOf(q) === idx);

  for (const query of queries) {
    try {
      const res = await fetch(
        `https://lrclib.net/api/search?q=${encodeURIComponent(query)}`,
        { signal }
      );
      if (!res.ok) continue;

      const items = (await res.json()) as Array<{
        trackName?: string;
        artistName?: string;
        plainLyrics?: string;
      }>;

      const withLyrics = items.filter(
        (item) => typeof item.plainLyrics === 'string' && item.plainLyrics.trim().length > 40
      );
      if (withLyrics.length === 0) continue;

      const titleNorm = normalizeCompare(cleanedTitle);
      const artistNorm = cleanArtist ? normalizeCompare(cleanArtist) : '';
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

      return {
        found: true,
        hasChords: false,
        chordPro: formatPlainLyrics(best.plainLyrics ?? ''),
        artist: best.artistName?.trim() || cleanArtist || undefined,
        title: best.trackName?.trim() || cleanedTitle,
        sourceName: 'LRCLIB (Letra oficial)',
      };
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        throw err;
      }
    }
  }

  // 2. Lyrics.ovh public CORS API backup
  if (cleanArtist && cleanedTitle) {
    try {
      const res = await fetch(
        `https://api.lyrics.ovh/v1/${encodeURIComponent(cleanArtist)}/${encodeURIComponent(cleanedTitle)}`,
        { signal }
      );
      if (res.ok) {
        const data = (await res.json()) as { lyrics?: string };
        if (typeof data.lyrics === 'string' && data.lyrics.trim().length > 40) {
          return {
            found: true,
            hasChords: false,
            chordPro: formatPlainLyrics(data.lyrics),
            artist: cleanArtist,
            title: cleanedTitle,
            sourceName: 'Lyrics.ovh (Letra oficial)',
          };
        }
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        throw err;
      }
    }
  }

  return { found: false, hasChords: false, chordPro: '' };
}

export async function fetchRealLyricsAndChords(
  title: string,
  artist?: string,
  signal?: AbortSignal
): Promise<RealLyricsChordsResult> {
  const cleanTitleInput = title.trim();
  const cleanArtistInput =
    artist && artist.trim().toLowerCase() !== 'autor desconocido' ? artist.trim() : '';

  if (cleanTitleInput.length < 2) {
    return { found: false, hasChords: false, chordPro: '' };
  }

  // Try backend API (Express on AI Studio OR Vercel Serverless Function at /api/songs/fetch-lyrics-chords)
  try {
    const res = await fetch('/api/songs/fetch-lyrics-chords', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: cleanTitleInput,
        artist: cleanArtistInput || undefined,
      }),
      signal,
    });

    const contentType = res.headers.get('content-type') || '';
    if (res.ok && contentType.includes('application/json')) {
      const data = (await res.json()) as {
        ok?: boolean;
        result?: RealLyricsChordsResult;
      };
      if (data.ok && data.result?.found && data.result.chordPro.trim()) {
        return data.result;
      }
    }
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw err;
    }
    // Fall through to client CORS fallback below
  }

  // Always fall back to direct CORS-enabled official lyrics APIs if backend unavailable (e.g., static deploy / 405 / HTML fallback)
  return fetchClientLyricsFallback(cleanTitleInput, cleanArtistInput, signal);
}
