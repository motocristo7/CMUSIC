import {
  cleanSongTitleForSearch,
  extractTrackMetaFromLink,
  FetchedLyricsChordsResult,
  fetchChordsFromLaCuerda,
  fetchLaCuerdaDirectUrl,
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

  const rawUrl = typeof bodyObj.url === 'string' ? bodyObj.url.trim() : '';
  const rawQuery = typeof bodyObj.query === 'string' ? bodyObj.query.trim().slice(0, 200) : '';

  if (!rawUrl && !rawQuery) {
    res.status(400).json({
      ok: false,
      error: 'Pega un enlace de YouTube, Spotify, LaCuerda o escribe el título de la canción.',
    });
    return;
  }

  try {
    let resolvedTitle = '';
    let resolvedArtist = '';
    let lyricsRes: FetchedLyricsChordsResult | null = null;
    const sources: { title: string; uri: string }[] = [];

    if (rawUrl && /^https?:\/\//i.test(rawUrl)) {
      if (rawUrl.toLowerCase().includes('lacuerda.net')) {
        lyricsRes = await fetchLaCuerdaDirectUrl(rawUrl);
        if (lyricsRes) {
          resolvedTitle = lyricsRes.title ?? '';
          resolvedArtist = lyricsRes.artist ?? '';
          sources.push({ title: 'LaCuerda.net', uri: rawUrl });
        }
      } else {
        const oembed = await extractTrackMetaFromLink(rawUrl);
        if (oembed) {
          resolvedTitle = oembed.title;
          resolvedArtist = oembed.artist;
          sources.push({
            title: new URL(rawUrl).hostname.replace(/^www\./, ''),
            uri: rawUrl,
          });
        }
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

    if (resolvedTitle && !lyricsRes) {
      lyricsRes = await fetchChordsFromLaCuerda(resolvedTitle, resolvedArtist || undefined);
      if (!lyricsRes) {
        lyricsRes = await fetchRealLyricsFromLrclib(resolvedTitle, resolvedArtist || undefined);
      }
    }

    if (lyricsRes?.found) {
      if (lyricsRes.sourceUrl) {
        sources.push({ title: lyricsRes.sourceName || 'Fuente', uri: lyricsRes.sourceUrl });
      }
      res.status(200).json({
        ok: true,
        result: {
          found: true,
          lyricsAvailable: true,
          reason: '',
          title: resolvedTitle || lyricsRes.title || '',
          artist: resolvedArtist || lyricsRes.artist || '',
          genre: '',
          originalKey: lyricsRes.originalKey || 'G',
          bpm: lyricsRes.bpm || 84,
          timeSignature: lyricsRes.timeSignature || '4/4',
          tags: ['Acústico'],
          chordPro: lyricsRes.chordPro,
          chartSections: [],
        },
        sources,
      });
      return;
    }

    res.status(200).json({
      ok: true,
      result: {
        found: false,
        lyricsAvailable: false,
        reason:
          'No encontramos un cifrado público para ese enlace. Escribe el título de la canción y pulsa "Buscar letra y acordes reales".',
      },
      sources,
    });
  } catch (err) {
    console.error('[api/songs/analyze-link] error:', err);
    res.status(502).json({ ok: false, error: 'Error analizando enlace.' });
  }
}
