import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import {
  cleanSongTitleForSearch,
  extractTrackMetaFromLink,
  FetchedLyricsChordsResult,
  fetchChordsFromLaCuerda,
  fetchLaCuerdaDirectUrl,
  fetchRealLyricsFromLrclib,
} from './src/server/lyricsChordsFetcher.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ALLOWED_KEYS = new Set([
  'C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B',
  'Cm', 'C#m', 'Dm', 'Ebm', 'Em', 'Fm', 'F#m', 'Gm', 'G#m', 'Am', 'Bbm', 'Bm',
]);

const ALLOWED_TIME_SIGS = new Set(['4/4', '6/8', '3/4', '2/4']);

const ALLOWED_TAGS = new Set([
  'Adoración',
  'Júbilo',
  'Ministración',
  'Santa Cena',
  'Bolero / Balada',
  'Pop / Rock',
  'Latino / Bailable',
  'Acústico',
  'Esperanza / Social',
]);

const ALLOWED_DYNAMICS = new Set(['pp', 'p', 'mp', 'mf', 'f', 'ff', '']);
const ALLOWED_NAVIGATIONS = new Set(['', 'D.S. al Coda', 'D.C. al Fine', 'To Coda', 'Fine']);

function isPrivateOrRestrictedHost(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (!host) return true;

  if (
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host === 'metadata.google.internal' ||
    host === 'metadata'
  ) {
    return true;
  }

  // Reject pure integer or hex IP encodings
  if (/^\d+$/.test(host) || /^0x[0-9a-f]+$/i.test(host)) {
    return true;
  }

  // IPv4 checks
  const ipv4Match = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4Match) {
    const octets = ipv4Match.slice(1).map((n) => Number(n));
    if (octets.some((n) => Number.isNaN(n) || n < 0 || n > 255)) return true;
    const [a, b] = octets;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    if (a >= 224) return true;
    return false;
  }

  // IPv6 loopback / private / link-local checks
  if (host.includes(':')) {
    if (
      host === '::1' ||
      host === '::' ||
      host.startsWith('fe80:') ||
      host.startsWith('fc') ||
      host.startsWith('fd') ||
      host.startsWith('::ffff:127.') ||
      host.startsWith('::ffff:10.') ||
      host.startsWith('::ffff:192.168.') ||
      host.startsWith('::ffff:169.254.')
    ) {
      return true;
    }
  }

  return false;
}

function validateExternalHttpUrl(raw: string): { ok: true; url: string } | { ok: false; error: string } {
  const trimmed = raw.trim();
  if (!trimmed) return { ok: false, error: 'El enlace está vacío.' };
  if (trimmed.length > 1000) return { ok: false, error: 'El enlace supera la longitud permitida.' };

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, error: 'Ingresa un enlace válido que comience con https:// o http://.' };
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return { ok: false, error: 'Solo se permiten enlaces públicos con protocolo http o https.' };
  }

  if (parsed.username || parsed.password) {
    return { ok: false, error: 'No se permiten credenciales dentro del enlace.' };
  }

  if (isPrivateOrRestrictedHost(parsed.hostname)) {
    return {
      ok: false,
      error: 'Por seguridad no se permiten direcciones locales o privadas. Usa un enlace público de YouTube, Spotify, CifraClub o similar.',
    };
  }

  return { ok: true, url: parsed.toString() };
}

function normalizeMusicalKey(raw: unknown): string {
  if (typeof raw !== 'string') return 'C';
  const cleaned = raw
    .trim()
    .replace(/\s*(mayor|major|maj)\b/i, '')
    .replace(/\s*(menor|minor|min)\b/i, 'm')
    .replace(/♯/g, '#')
    .replace(/♭/g, 'b');

  const enharmonicMap: Record<string, string> = {
    'C#': 'Db',
    'D#': 'Eb',
    'Gb': 'F#',
    'G#': 'Ab',
    'A#': 'Bb',
    'Dbm': 'C#m',
    'D#m': 'Ebm',
    'Gbm': 'F#m',
    'Abm': 'G#m',
    'A#m': 'Bbm',
  };

  const mapped = enharmonicMap[cleaned] ?? cleaned;
  if (ALLOWED_KEYS.has(mapped)) return mapped;
  return 'C';
}

function extractJsonObject(text: string): Record<string, unknown> | null {
  const trimmed = text.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;

  try {
    const parsed = JSON.parse(candidate);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
  } catch {
    // Fallback: slice from first { to last }
  }

  const firstBrace = candidate.indexOf('{');
  const lastBrace = candidate.lastIndexOf('}');
  if (firstBrace >= 0 && lastBrace > firstBrace) {
    try {
      const sliced = JSON.parse(candidate.slice(firstBrace, lastBrace + 1));
      if (sliced && typeof sliced === 'object' && !Array.isArray(sliced)) {
        return sliced as Record<string, unknown>;
      }
    } catch {
      return null;
    }
  }

  return null;
}

interface SanitizedMeasure {
  id: string;
  chords: string[];
  cue?: string;
  volta?: '1' | '2' | '';
}

interface SanitizedSection {
  id: string;
  name: string;
  rehearsalMark: string;
  repeatCount: number;
  repeatBarlines: boolean;
  dynamic: 'pp' | 'p' | 'mp' | 'mf' | 'f' | 'ff' | '';
  navigation: '' | 'D.S. al Coda' | 'D.C. al Fine' | 'To Coda' | 'Fine';
  bars: SanitizedMeasure[];
}

function sanitizeChartSections(raw: unknown): SanitizedSection[] {
  if (!Array.isArray(raw)) return [];
  const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  const sections: SanitizedSection[] = [];

  for (let i = 0; i < Math.min(raw.length, 16); i++) {
    const item = raw[i];
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const rawBars = Array.isArray(obj.bars) ? obj.bars : [];
    const bars: SanitizedMeasure[] = [];

    for (let j = 0; j < Math.min(rawBars.length, 24); j++) {
      const b = rawBars[j];
      if (!b || typeof b !== 'object') continue;
      const bObj = b as Record<string, unknown>;
      const rawChords = Array.isArray(bObj.chords)
        ? bObj.chords.filter((c): c is string => typeof c === 'string' && c.trim().length > 0).map((c) => c.trim().slice(0, 18))
        : [];
      const chords = rawChords.length > 0 ? rawChords.slice(0, 4) : ['%'];
      const voltaRaw = typeof bObj.volta === 'string' ? bObj.volta.trim() : '';
      const volta: '1' | '2' | '' = voltaRaw === '1' || voltaRaw === '2' ? voltaRaw : '';
      const cue = typeof bObj.cue === 'string' ? bObj.cue.trim().slice(0, 28) : '';

      bars.push({
        id: `bar-${i + 1}-${j + 1}-${Date.now()}`,
        chords,
        ...(cue ? { cue } : {}),
        ...(volta ? { volta } : {}),
      });
    }

    if (bars.length === 0) continue;

    const repeatCount = Math.max(1, Math.min(8, Math.round(Number(obj.repeatCount) || 1)));
    const repeatBarlines = Boolean(obj.repeatBarlines ?? repeatCount > 1);
    const dynamicRaw = typeof obj.dynamic === 'string' ? obj.dynamic.trim() : '';
    const navRaw = typeof obj.navigation === 'string' ? obj.navigation.trim() : '';

    sections.push({
      id: `sec-${i + 1}-${Date.now()}`,
      name: typeof obj.name === 'string' && obj.name.trim() ? obj.name.trim().slice(0, 32) : `Sección ${i + 1}`,
      rehearsalMark:
        typeof obj.rehearsalMark === 'string' && obj.rehearsalMark.trim()
          ? obj.rehearsalMark.trim().slice(0, 3).toUpperCase()
          : letters[i % letters.length],
      repeatCount,
      repeatBarlines,
      dynamic: (ALLOWED_DYNAMICS.has(dynamicRaw) ? dynamicRaw : '') as SanitizedSection['dynamic'],
      navigation: (ALLOWED_NAVIGATIONS.has(navRaw) ? navRaw : '') as SanitizedSection['navigation'],
      bars,
    });
  }

  return sections;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  // Live Official BCV (Banco Central de Venezuela) USD -> VES exchange rate cache (15 min)
  let bcvCache: {
    rate: number;
    updatedAt: string;
    fetchedAtMs: number;
  } | null = null;

  app.get('/api/bcv-rate', async (req, res) => {
    const force = req.query.force === '1';
    const now = Date.now();
    const cacheMaxAgeMs = 15 * 60 * 1000;

    if (!force && bcvCache && now - bcvCache.fetchedAtMs < cacheMaxAgeMs) {
      res.json({
        ok: true,
        rate: bcvCache.rate,
        updatedAt: bcvCache.updatedAt,
        source: 'Banco Central de Venezuela (BCV Oficial)',
        cached: true,
      });
      return;
    }

    try {
      const upstream = await fetch('https://ve.dolarapi.com/v1/dolares/oficial', {
        headers: { Accept: 'application/json', 'User-Agent': 'cmusic-bcv-sync/1.0' },
        signal: AbortSignal.timeout(6000),
      });

      if (!upstream.ok) {
        throw new Error(`HTTP ${upstream.status}`);
      }

      const payload = (await upstream.json()) as {
        promedio?: unknown;
        fechaActualizacion?: unknown;
      };

      const rate = Number(payload.promedio);
      if (!Number.isFinite(rate) || rate <= 0) {
        throw new Error('Respuesta inválida de tasa BCV');
      }

      const updatedAt =
        typeof payload.fechaActualizacion === 'string' && payload.fechaActualizacion.trim()
          ? payload.fechaActualizacion
          : new Date().toISOString();

      bcvCache = {
        rate: Number(rate.toFixed(4)),
        updatedAt,
        fetchedAtMs: now,
      };

      res.json({
        ok: true,
        rate: bcvCache.rate,
        updatedAt: bcvCache.updatedAt,
        source: 'Banco Central de Venezuela (BCV Oficial)',
        cached: false,
      });
    } catch (err) {
      console.error('[bcv-rate] upstream error:', err instanceof Error ? err.message : err);
      if (bcvCache) {
        res.json({
          ok: true,
          rate: bcvCache.rate,
          updatedAt: bcvCache.updatedAt,
          source: 'Banco Central de Venezuela (última tasa en caché)',
          stale: true,
        });
        return;
      }
      res.status(502).json({
        ok: false,
        error:
          'No se pudo consultar la tasa oficial del BCV en este momento. El administrador puede reintentar o ingresar la tasa manualmente.',
      });
    }
  });

  function mapItunesGenreToSpanish(
    rawGenre: string,
    collectionName = ''
  ): { genre: string; tags: string[] } {
    const lower = `${rawGenre} ${collectionName}`.toLowerCase();
    if (
      lower.includes('christian') ||
      lower.includes('cristian') ||
      lower.includes('gospel') ||
      lower.includes('worship') ||
      lower.includes('adoraci') ||
      lower.includes('alabanza') ||
      lower.includes('inspirational') ||
      lower.includes('inspiraci') ||
      lower.includes('religios')
    ) {
      return { genre: 'Adoración / Cristiana', tags: ['Adoración'] };
    }
    const gLower = rawGenre.toLowerCase();
    if (gLower.includes('bolero') || gLower.includes('balada')) {
      return { genre: 'Bolero / Balada', tags: ['Bolero / Balada'] };
    }
    if (gLower.includes('salsa') || gLower.includes('tropical') || gLower.includes('merengue') || gLower.includes('bachata')) {
      return { genre: 'Salsa / Tropical', tags: ['Latino / Bailable'] };
    }
    if (gLower.includes('rock')) {
      return { genre: gLower.includes('latin') || gLower.includes('español') ? 'Rock en Español' : 'Rock', tags: ['Pop / Rock'] };
    }
    if (gLower.includes('pop')) {
      return { genre: gLower.includes('latin') || gLower.includes('spanish') ? 'Pop Latino' : 'Pop', tags: ['Pop / Rock'] };
    }
    if (gLower.includes('latin') || gLower.includes('urbano') || gLower.includes('mexicana') || gLower.includes('reggaeton')) {
      return { genre: 'Música Latina', tags: ['Latino / Bailable'] };
    }
    if (gLower.includes('jazz') || gLower.includes('blues') || gLower.includes('singer') || gLower.includes('acoustic') || gLower.includes('folk')) {
      return { genre: rawGenre, tags: ['Acústico'] };
    }
    if (gLower.includes('classical') || gLower.includes('clásica')) {
      return { genre: 'Clásica', tags: ['Acústico'] };
    }
    return { genre: rawGenre, tags: [] };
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

  // Fast Song Title -> Author & Genre auto-lookup (in-memory cache + iTunes Catalog + Gemini fallback)
  const titleLookupCache = new Map<
    string,
    { found: boolean; artist: string; genre: string; tags: string[] }
  >();

  app.post('/api/songs/lookup-title', async (req, res) => {
    const rawTitle = typeof req.body?.title === 'string' ? req.body.title.trim().slice(0, 140) : '';
    if (rawTitle.length < 3) {
      res.status(400).json({ ok: false, error: 'Ingresa al menos 3 caracteres del título.' });
      return;
    }

    const cacheKey = rawTitle.toLowerCase();
    const cached = titleLookupCache.get(cacheKey);
    if (cached) {
      res.json({ ok: true, result: cached, cached: true });
      return;
    }

    // 1. Primary fast catalog lookup: Apple iTunes Search API (real global music catalog)
    try {
      const itunesUrl = `https://itunes.apple.com/search?term=${encodeURIComponent(rawTitle)}&entity=song&limit=8&lang=es_es`;
      const itunesRes = await fetch(itunesUrl, {
        headers: { Accept: 'application/json', 'User-Agent': 'cmusic-catalog/1.0' },
        signal: AbortSignal.timeout(5000),
      });

      if (itunesRes.ok) {
        const itunesData = (await itunesRes.json()) as {
          results?: Array<{
            trackName?: string;
            artistName?: string;
            collectionName?: string;
            primaryGenreName?: string;
          }>;
        };

        const items = itunesData.results ?? [];
        if (items.length > 0) {
          const targetNorm = normalizeCompare(rawTitle);
          // Pick the closest trackName match (exact > startsWith > includes > top popularity)
          let best = items[0];
          let bestScore = -1;
          for (let i = 0; i < items.length; i++) {
            const candidate = items[i];
            if (!candidate.artistName) continue;
            const trackNorm = normalizeCompare(candidate.trackName ?? '');
            let score = Math.max(0, 10 - i);
            if (trackNorm === targetNorm) score += 100;
            else if (trackNorm.startsWith(targetNorm) || targetNorm.startsWith(trackNorm)) score += 60;
            else if (trackNorm.includes(targetNorm)) score += 35;
            if (score > bestScore) {
              bestScore = score;
              best = candidate;
            }
          }

          if (best?.artistName) {
            const mapped = best.primaryGenreName
              ? mapItunesGenreToSpanish(best.primaryGenreName, best.collectionName ?? '')
              : { genre: '', tags: [] as string[] };
            const result = {
              found: true,
              artist: best.artistName.trim().slice(0, 100),
              genre: mapped.genre.slice(0, 60),
              tags: mapped.tags,
            };

            if (titleLookupCache.size >= 200) {
              const oldestKey = titleLookupCache.keys().next().value;
              if (oldestKey) titleLookupCache.delete(oldestKey);
            }
            titleLookupCache.set(cacheKey, result);
            res.json({ ok: true, result });
            return;
          }
        }
      }
    } catch (err) {
      console.error('[lookup-title] iTunes lookup error:', err instanceof Error ? err.message : err);
    }

    // 2. Fallback: Gemini gemini-4-hydrogen (for hymns or songs not indexed in iTunes)
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      res.json({ ok: true, result: { found: false, artist: '', genre: '', tags: [] } });
      return;
    }

    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: { 'User-Agent': 'aistudio-build' },
        },
      });

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Identifica el autor/artista principal y el género musical en español de la canción titulada: "${rawTitle}".
Prioriza canciones muy conocidas en el repertorio hispanohablante, cristiano/adoración y música latina/popular/clásica.
Si el título corresponde claramente a una canción conocida, devuelve found=true con el artista principal y un género breve en español.
Elige también 1 o 2 etiquetas coincidentes SOLO de: "Adoración", "Júbilo", "Ministración", "Santa Cena", "Bolero / Balada", "Pop / Rock", "Latino / Bailable", "Acústico", "Esperanza / Social".
Si el texto no parece corresponder a ninguna canción reconocible, devuelve found=false con cadenas vacías.`,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              found: { type: Type.BOOLEAN },
              artist: { type: Type.STRING },
              genre: { type: Type.STRING },
              tags: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
            },
            required: ['found', 'artist', 'genre', 'tags'],
          },
        },
      });

      const parsed = extractJsonObject(response.text ?? '');
      if (!parsed || !parsed.found) {
        res.json({ ok: true, result: { found: false, artist: '', genre: '', tags: [] } });
        return;
      }

      const artist = typeof parsed.artist === 'string' ? parsed.artist.trim().slice(0, 100) : '';
      const genre = typeof parsed.genre === 'string' ? parsed.genre.trim().slice(0, 60) : '';
      const tags = Array.isArray(parsed.tags)
        ? parsed.tags
            .filter((t): t is string => typeof t === 'string' && ALLOWED_TAGS.has(t))
            .slice(0, 2)
        : [];

      const result = {
        found: Boolean(artist || genre),
        artist,
        genre,
        tags,
      };

      if (result.found) {
        if (titleLookupCache.size >= 200) {
          const oldestKey = titleLookupCache.keys().next().value;
          if (oldestKey) titleLookupCache.delete(oldestKey);
        }
        titleLookupCache.set(cacheKey, result);
      }

      res.json({ ok: true, result });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Error consultando metadatos del tema.';
      console.error('[lookup-title] Gemini fallback error:', msg);
      res.status(502).json({
        ok: false,
        error: 'No se pudo consultar automáticamente el autor y género en este momento.',
      });
    }
  });

  // Real Lyrics & Real Chords auto-fetcher (Tier 1: LaCuerda.net real chord sheets, Tier 2: Gemini Search, Tier 3: LRCLIB official lyrics)
  const lyricsChordsCache = new Map<string, FetchedLyricsChordsResult>();

  app.post('/api/songs/fetch-lyrics-chords', async (req, res) => {
    const rawTitle = typeof req.body?.title === 'string' ? req.body.title.trim().slice(0, 140) : '';
    const rawArtist = typeof req.body?.artist === 'string' ? req.body.artist.trim().slice(0, 120) : '';

    if (rawTitle.length < 2) {
      res.status(400).json({ ok: false, error: 'Ingresa el título de la canción para buscar su letra y acordes.' });
      return;
    }

    const cacheKey = `${normalizeCompare(rawTitle)}::${normalizeCompare(rawArtist)}`;
    const cached = lyricsChordsCache.get(cacheKey);
    if (cached) {
      res.json({ ok: true, result: cached, cached: true });
      return;
    }

    const storeInCache = (result: FetchedLyricsChordsResult) => {
      if (lyricsChordsCache.size >= 150) {
        const oldestKey = lyricsChordsCache.keys().next().value;
        if (oldestKey) lyricsChordsCache.delete(oldestKey);
      }
      lyricsChordsCache.set(cacheKey, result);
    };

    // Tier 1: Real verified guitar/piano chord sheets from LaCuerda.net (American notation converted + syllable alignment)
    try {
      const laCuerdaResult = await fetchChordsFromLaCuerda(rawTitle, rawArtist || undefined);
      if (laCuerdaResult?.found && laCuerdaResult.hasChords) {
        storeInCache(laCuerdaResult);
        res.json({ ok: true, result: laCuerdaResult });
        return;
      }
    } catch (err) {
      console.error('[fetch-lyrics-chords] LaCuerda error:', err instanceof Error ? err.message : err);
    }

    // Tier 2: Gemini gemini-4-hydrogen with Google Search grounding (when GEMINI_API_KEY is available & active)
    const apiKey = process.env.GEMINI_API_KEY;
    if (apiKey) {
      try {
        const ai = new GoogleGenAI({
          apiKey,
          httpOptions: {
            headers: { 'User-Agent': 'aistudio-build' },
          },
        });

        const response = await ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: `Busca en la web la letra REAL y los acordes REALES en notación americana (C, D, Em7, G/B, etc.) de la canción:
Título: "${rawTitle}"${rawArtist ? `\nArtista/Autor: "${rawArtist}"` : ''}

Devuelve EXCLUSIVAMENTE un objeto JSON válido con esta estructura:
{
  "found": true,
  "originalKey": "G",
  "bpm": 84,
  "timeSignature": "4/4",
  "artist": "Artista real",
  "chordPro": "[Intro]\\n[G]  [D]  [Em7]  [C]\\n\\n[Verso 1]\\n[G]Letra real con [D]acordes reales..."
}
Reglas estrictas:
- Usa secciones claras entre corchetes ([Intro], [Verso 1], [Coro], [Puente], etc.).
- Coloca los acordes reales en notación americana justo sobre la sílaba correspondiente entre corchetes, por ejemplo: [G]Tu fideli[Em7]dad es [C]grande.
- Si NO encuentras la letra y acordes reales, devuelve {"found": false, "chordPro": ""}.`,
          config: {
            tools: [{ googleSearch: {} }],
          },
        });

        const parsed = extractJsonObject(response.text ?? '');
        if (parsed && parsed.found && typeof parsed.chordPro === 'string') {
          const chordProText = parsed.chordPro.trim();
          const chordMatches = chordProText.match(/\[[A-G][#b]?(?:m|min|maj|dim|aug|sus|add|\d|\/[A-G][#b]?)*\]/g);
          if (chordProText.length > 40 && chordMatches && chordMatches.length >= 3) {
            const rawBpm = Number(parsed.bpm);
            const bpm =
              Number.isFinite(rawBpm) && rawBpm >= 40 && rawBpm <= 220
                ? Math.round(rawBpm)
                : undefined;
            const tsRaw = typeof parsed.timeSignature === 'string' ? parsed.timeSignature.trim() : '';
            const timeSignature = ALLOWED_TIME_SIGS.has(tsRaw)
              ? (tsRaw as '4/4' | '6/8' | '3/4' | '2/4')
              : undefined;
            const originalKey =
              typeof parsed.originalKey === 'string' && parsed.originalKey.trim()
                ? normalizeMusicalKey(parsed.originalKey)
                : undefined;

            const geminiResult: FetchedLyricsChordsResult = {
              found: true,
              hasChords: true,
              chordPro: chordProText,
              originalKey,
              bpm,
              timeSignature,
              artist:
                typeof parsed.artist === 'string' && parsed.artist.trim()
                  ? parsed.artist.trim().slice(0, 100)
                  : rawArtist || undefined,
              sourceName: 'Búsqueda Web (Acordes reales)',
            };
            storeInCache(geminiResult);
            res.json({ ok: true, result: geminiResult });
            return;
          }
        }
      } catch (err) {
        console.error('[fetch-lyrics-chords] Gemini fallback error:', err instanceof Error ? err.message : err);
      }
    }

    // Tier 3: Real official lyrics fallback via LRCLIB (when no chord sheet exists online)
    try {
      const lrcResult = await fetchRealLyricsFromLrclib(rawTitle, rawArtist || undefined);
      if (lrcResult?.found) {
        storeInCache(lrcResult);
        res.json({ ok: true, result: lrcResult });
        return;
      }
    } catch (err) {
      console.error('[fetch-lyrics-chords] LRCLIB fallback error:', err instanceof Error ? err.message : err);
    }

    res.json({
      ok: true,
      result: {
        found: false,
        hasChords: false,
        chordPro: '',
      },
    });
  });

  app.post('/api/songs/analyze-link', async (req, res) => {
    const rawUrl = typeof req.body?.url === 'string' ? req.body.url.trim() : '';
    const rawQuery = typeof req.body?.query === 'string' ? req.body.query.trim().slice(0, 200) : '';

    if (!rawUrl && !rawQuery) {
      res.status(400).json({
        ok: false,
        error: 'Pega un enlace de la canción (YouTube, Spotify, CifraClub, LaCuerda) o escribe el título y artista para buscarla.',
      });
      return;
    }

    let validatedUrl: string | null = null;
    if (rawUrl) {
      const check = validateExternalHttpUrl(rawUrl);
      if (!check.ok) {
        res.status(400).json({ ok: false, error: check.error });
        return;
      }
      validatedUrl = check.url;
    }

    // Fast reliable path (works even without Gemini): LaCuerda direct URL, YouTube/Spotify/SoundCloud oEmbed, iTunes, LaCuerda search & LRCLIB
    try {
      let resolvedTitle = '';
      let resolvedArtist = '';
      let resolvedGenre = '';
      let resolvedTags: string[] = [];
      let lyricsRes: FetchedLyricsChordsResult | null = null;
      const detectedSources: { title: string; uri: string }[] = [];

      if (validatedUrl && validatedUrl.toLowerCase().includes('lacuerda.net')) {
        lyricsRes = await fetchLaCuerdaDirectUrl(validatedUrl);
        if (lyricsRes) {
          resolvedTitle = lyricsRes.title ?? '';
          resolvedArtist = lyricsRes.artist ?? '';
          detectedSources.push({ title: 'LaCuerda.net', uri: validatedUrl });
        }
      }

      if (!lyricsRes && validatedUrl) {
        const oembed = await extractTrackMetaFromLink(validatedUrl);
        if (oembed) {
          resolvedTitle = oembed.title;
          resolvedArtist = oembed.artist;
          detectedSources.push({
            title: new URL(validatedUrl).hostname.replace(/^www\./, ''),
            uri: validatedUrl,
          });
        }
      }

      if (!resolvedTitle && rawQuery) {
        const dashParts = rawQuery.split(/\s+[-–—]\s+/);
        if (dashParts.length >= 2) {
          resolvedTitle = cleanSongTitleForSearch(dashParts[0]) || dashParts[0].trim();
          resolvedArtist = dashParts.slice(1).join(' - ').trim();
        } else {
          resolvedTitle = cleanSongTitleForSearch(rawQuery) || rawQuery;
        }
      }

      if (resolvedTitle) {
        // Look up artist & genre in Apple iTunes Search API
        try {
          const itunesQ = [resolvedTitle, resolvedArtist].filter(Boolean).join(' ');
          const itunesRes = await fetch(
            `https://itunes.apple.com/search?term=${encodeURIComponent(itunesQ)}&entity=song&limit=5&lang=es_es`,
            {
              headers: { Accept: 'application/json', 'User-Agent': 'cmusic-catalog/1.0' },
              signal: AbortSignal.timeout(4500),
            }
          );
          if (itunesRes.ok) {
            const itunesData = (await itunesRes.json()) as {
              results?: Array<{
                trackName?: string;
                artistName?: string;
                collectionName?: string;
                primaryGenreName?: string;
              }>;
            };
            const top = itunesData.results?.[0];
            if (top) {
              if (!resolvedArtist && top.artistName) resolvedArtist = top.artistName.trim();
              if (top.primaryGenreName) {
                const mapped = mapItunesGenreToSpanish(top.primaryGenreName, top.collectionName ?? '');
                resolvedGenre = mapped.genre;
                resolvedTags = mapped.tags;
              }
            }
          }
        } catch {
          // Ignore iTunes errors
        }

        if (!lyricsRes) {
          lyricsRes = await fetchChordsFromLaCuerda(resolvedTitle, resolvedArtist || undefined);
          if (!lyricsRes) {
            lyricsRes = await fetchRealLyricsFromLrclib(resolvedTitle, resolvedArtist || undefined);
          }
        }

        if (lyricsRes?.found) {
          if (lyricsRes.sourceUrl) {
            detectedSources.push({
              title: lyricsRes.sourceName || 'Fuente de acordes',
              uri: lyricsRes.sourceUrl,
            });
          }
          res.status(200).json({
            ok: true,
            result: {
              found: true,
              lyricsAvailable: true,
              reason: '',
              title: resolvedTitle || lyricsRes.title || '',
              artist: resolvedArtist || lyricsRes.artist || '',
              genre: resolvedGenre,
              originalKey: lyricsRes.originalKey || 'G',
              bpm: lyricsRes.bpm || 84,
              timeSignature: lyricsRes.timeSignature || '4/4',
              tags: resolvedTags.length > 0 ? resolvedTags : ['Acústico'],
              chordPro: lyricsRes.chordPro,
              chartSections: [],
            },
            sources: detectedSources,
          });
          return;
        }
      }
    } catch (err) {
      console.error('[analyze-link] direct resolver error:', err instanceof Error ? err.message : err);
    }

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      res.status(200).json({
        ok: true,
        result: {
          found: false,
          lyricsAvailable: false,
          reason:
            'No encontramos un cifrado público directo para ese enlace. Escribe el título y autor de la canción abajo y pulsa "Buscar letra y acordes reales", o construye tu pentagrama manualmente.',
        },
        sources: [],
      });
      return;
    }

    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: { 'User-Agent': 'aistudio-build' },
        },
      });

      const prompt = `Eres un director musical y arreglista experto. Analiza la canción proporcionada para músicos en vivo.
${validatedUrl ? `Enlace de referencia: ${validatedUrl}` : ''}
${rawQuery ? `Búsqueda / Título y artista indicado por el músico: ${rawQuery}` : ''}

Usa búsqueda web (y el contexto de la URL si aplica) para identificar con precisión:
1. Título oficial y Artista/Autor.
2. Tonalidad original (usa notación americana estándar: C, Db, D, Eb, E, F, F#, G, Ab, A, Bb, B o sus menores Cm, C#m, Dm, Ebm, Em, Fm, F#m, Gm, G#m, Am, Bbm, Bm).
3. Tempo exacto en BPM (entero entre 40 y 220).
4. Compás musical (solo uno de: "4/4", "6/8", "3/4", "2/4").
5. Etiquetas de estilo que encajen (elige 1 a 3 SOLO de esta lista exacta: "Adoración", "Júbilo", "Ministración", "Santa Cena", "Bolero / Balada", "Pop / Rock", "Latino / Bailable", "Acústico", "Esperanza / Social").
6. Letra con acordes en formato ChordPro con secciones entre corchetes ([Intro], [Verso 1], [Pre-Coro], [Coro], [Puente], [Final]) y acordes sobre las sílabas (ej. [G], [D/F#], [Em7], [Cadd9]). Si por restricciones o falta de disponibilidad no encuentras la letra completa exacta, entrega una guía de estructura completa con cifrado armónico claro por secciones y marca "lyricsAvailable": false.
7. Estructura armónica por compases para el pentagrama preliminar ("chartSections") con secciones, marcas de ensayo ("A", "B", "C"...), repeticiones ("repeatCount", "repeatBarlines"), dinámica ("pp", "p", "mp", "mf", "f", "ff"), navegación ("", "D.S. al Coda", "D.C. al Fine", "To Coda", "Fine") y compases ("bars": [{"chords": ["G"], "cue": "opcional", "volta": ""}]). Si hay dos acordes en un mismo compás usa ["G", "D/F#"].

Si definitivamente NO puedes identificar la canción ni encontrar información musical fiable del enlace, devuelve "found": false y explica brevemente en "reason" para que el músico pueda construir la hoja manualmente.

Responde EXCLUSIVAMENTE con un objeto JSON válido sin texto adicional fuera del bloque JSON, con esta estructura exacta:
{
  "found": true,
  "lyricsAvailable": true,
  "reason": "",
  "title": "Nombre de la canción",
  "artist": "Artista",
  "genre": "Género musical (ej. Adoración / Worship, Bolero, Pop / Rock, Salsa)",
  "originalKey": "G",
  "bpm": 84,
  "timeSignature": "4/4",
  "tags": ["Adoración"],
  "chordPro": "[Intro]\\n[G]  [D]  [Em7]  [C]\\n\\n[Verso 1]\\n...",
  "chartSections": [
    {
      "name": "Intro",
      "rehearsalMark": "A",
      "repeatCount": 2,
      "repeatBarlines": true,
      "dynamic": "mp",
      "navigation": "",
      "bars": [
        { "chords": ["G"] },
        { "chords": ["D/F#"] },
        { "chords": ["Em7"] },
        { "chords": ["Cadd9"] }
      ]
    }
  ]
}`;

      const tools = validatedUrl
        ? [{ googleSearch: {} }, { urlContext: {} }]
        : [{ googleSearch: {} }];

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          tools,
        },
      });

      const rawText = response.text ?? '';
      const parsed = extractJsonObject(rawText);

      // Extract verified http/https grounding sources
      const chunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
      const seenUris = new Set<string>();
      const sources: { title: string; uri: string }[] = [];
      for (const chunk of chunks) {
        const uri = chunk?.web?.uri;
        if (!uri || seenUris.has(uri)) continue;
        const checked = validateExternalHttpUrl(uri);
        if (!checked.ok) continue;
        seenUris.add(checked.url);
        sources.push({
          title: (chunk?.web?.title || new URL(checked.url).hostname).slice(0, 120),
          uri: checked.url,
        });
        if (sources.length >= 6) break;
      }

      if (!parsed) {
        res.status(200).json({
          ok: true,
          result: {
            found: false,
            lyricsAvailable: false,
            reason:
              'No se pudo extraer un cifrado estructurado desde ese enlace. Puedes construir la hoja preliminar y el pentagrama manualmente.',
          },
          sources,
        });
        return;
      }

      const found = Boolean(parsed.found);
      if (!found) {
        res.status(200).json({
          ok: true,
          result: {
            found: false,
            lyricsAvailable: false,
            reason:
              typeof parsed.reason === 'string' && parsed.reason.trim()
                ? parsed.reason.trim()
                : 'No encontramos acordes o partitura pública para este enlace. Puedes construir la hoja preliminar en el editor de pentagrama.',
            title: typeof parsed.title === 'string' ? parsed.title.trim().slice(0, 120) : '',
            artist: typeof parsed.artist === 'string' ? parsed.artist.trim().slice(0, 120) : '',
          },
          sources,
        });
        return;
      }

      const rawBpm = Number(parsed.bpm);
      const bpm = Number.isFinite(rawBpm) ? Math.max(40, Math.min(220, Math.round(rawBpm))) : 84;
      const tsRaw = typeof parsed.timeSignature === 'string' ? parsed.timeSignature.trim() : '4/4';
      const timeSignature = ALLOWED_TIME_SIGS.has(tsRaw) ? tsRaw : '4/4';
      const originalKey = normalizeMusicalKey(parsed.originalKey);

      const tags = Array.isArray(parsed.tags)
        ? parsed.tags
            .filter((t): t is string => typeof t === 'string' && ALLOWED_TAGS.has(t))
            .slice(0, 3)
        : [];

      const chartSections = sanitizeChartSections(parsed.chartSections);

      res.status(200).json({
        ok: true,
        result: {
          found: true,
          lyricsAvailable: parsed.lyricsAvailable !== false,
          reason: typeof parsed.reason === 'string' ? parsed.reason.trim() : '',
          title: typeof parsed.title === 'string' ? parsed.title.trim().slice(0, 120) : '',
          artist: typeof parsed.artist === 'string' ? parsed.artist.trim().slice(0, 120) : '',
          genre: typeof parsed.genre === 'string' ? parsed.genre.trim().slice(0, 60) : '',
          originalKey,
          bpm,
          timeSignature,
          tags: tags.length > 0 ? tags : ['Acústico'],
          chordPro: typeof parsed.chordPro === 'string' ? parsed.chordPro.trim() : '',
          chartSections,
        },
        sources,
      });
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Ocurrió un error al consultar el análisis musical.';
      console.error('[analyze-link] error:', msg);
      res.status(502).json({
        ok: false,
        error:
          'No se pudo completar el análisis automático en este momento. Puedes continuar creando la hoja y el pentagrama manualmente.',
      });
    }
  });

  // Mount Vite in dev, static dist in production
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR === 'true' ? false : undefined,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`CMUSIC server listening on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
