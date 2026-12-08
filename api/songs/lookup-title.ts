import { normalizeCompare } from '../../src/server/lyricsChordsFetcher.ts';

interface ApiReq {
  method?: string;
  body?: Record<string, unknown> | string;
}

interface ApiRes {
  status: (code: number) => ApiRes;
  json: (payload: unknown) => void;
  setHeader: (name: string, value: string) => void;
}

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
  return { genre: rawGenre, tags: [] };
}

export default async function handler(req: ApiReq, res: ApiRes) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  if (req.method !== 'POST') {
    res.status(405).json({ ok: false, error: 'Method not allowed' });
    return;
  }

  let bodyObj: Record<string, unknown> = {};
  if (typeof req.body === 'string') {
    try {
      bodyObj = JSON.parse(req.body) as Record<string, unknown>;
    } catch {
      bodyObj = {};
    }
  } else if (req.body && typeof req.body === 'object') {
    bodyObj = req.body;
  }

  const rawTitle = typeof bodyObj.title === 'string' ? bodyObj.title.trim().slice(0, 140) : '';
  if (rawTitle.length < 3) {
    res.status(400).json({ ok: false, error: 'Ingresa al menos 3 caracteres del título.' });
    return;
  }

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
        let best = items[0];
        let bestScore = -1;
        for (let i = 0; i < items.length; i++) {
          const cand = items[i];
          if (!cand.artistName) continue;
          const trackNorm = normalizeCompare(cand.trackName ?? '');
          let score = Math.max(0, 10 - i);
          if (trackNorm === targetNorm) score += 100;
          else if (trackNorm.startsWith(targetNorm) || targetNorm.startsWith(trackNorm)) score += 60;
          else if (trackNorm.includes(targetNorm)) score += 35;
          if (score > bestScore) {
            bestScore = score;
            best = cand;
          }
        }
        if (best?.artistName) {
          const mapped = best.primaryGenreName
            ? mapItunesGenreToSpanish(best.primaryGenreName, best.collectionName ?? '')
            : { genre: '', tags: [] as string[] };
          res.status(200).json({
            ok: true,
            result: {
              found: true,
              artist: best.artistName.trim().slice(0, 100),
              genre: mapped.genre.slice(0, 60),
              tags: mapped.tags,
            },
          });
          return;
        }
      }
    }

    res.status(200).json({ ok: true, result: { found: false, artist: '', genre: '', tags: [] } });
  } catch (err) {
    console.error('[api/songs/lookup-title] error:', err);
    res.status(502).json({ ok: false, error: 'Error consultando metadatos.' });
  }
}
