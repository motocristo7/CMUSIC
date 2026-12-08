import {
  fetchChordsFromLaCuerda,
  fetchRealLyricsFromLrclib,
} from '../../src/server/lyricsChordsFetcher.ts';

interface ApiReq {
  method?: string;
  body?: Record<string, unknown> | string;
}

interface ApiRes {
  status: (code: number) => ApiRes;
  json: (payload: unknown) => void;
  setHeader: (name: string, value: string) => void;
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
  const rawArtist = typeof bodyObj.artist === 'string' ? bodyObj.artist.trim().slice(0, 120) : '';

  if (rawTitle.length < 2) {
    res.status(400).json({ ok: false, error: 'Ingresa el título de la canción.' });
    return;
  }

  try {
    const laCuerda = await fetchChordsFromLaCuerda(rawTitle, rawArtist || undefined);
    if (laCuerda?.found && laCuerda.hasChords) {
      res.status(200).json({ ok: true, result: laCuerda });
      return;
    }

    const lrc = await fetchRealLyricsFromLrclib(rawTitle, rawArtist || undefined);
    if (lrc?.found) {
      res.status(200).json({ ok: true, result: lrc });
      return;
    }

    res.status(200).json({
      ok: true,
      result: { found: false, hasChords: false, chordPro: '' },
    });
  } catch (err) {
    console.error('[api/songs/fetch-lyrics-chords] error:', err);
    res.status(502).json({ ok: false, error: 'Error consultando letra y acordes.' });
  }
}
