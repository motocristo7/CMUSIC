export interface FetchedLyricsChordsResult {
  found: boolean;
  hasChords: boolean;
  chordPro: string;
  originalKey?: string;
  bpm?: number;
  timeSignature?: '4/4' | '6/8' | '3/4' | '2/4';
  artist?: string;
  sourceName?: string;
  sourceUrl?: string;
}

const VALID_KEYS = new Set([
  'C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B',
  'Cm', 'C#m', 'Dm', 'Ebm', 'Em', 'Fm', 'F#m', 'Gm', 'G#m', 'Am', 'Bbm', 'Bm',
]);

const ENHARMONIC_KEYS: Record<string, string> = {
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

const SOLFEGE_MAP: Array<[RegExp, string]> = [
  [/^SOL/i, 'G'],
  [/^DO/i, 'C'],
  [/^RE/i, 'D'],
  [/^MI/i, 'E'],
  [/^FA/i, 'F'],
  [/^LA/i, 'A'],
  [/^SI/i, 'B'],
];

function slugifyLaCuerda(str: string): string {
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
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

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&aacute;/g, 'á')
    .replace(/&eacute;/g, 'é')
    .replace(/&iacute;/g, 'í')
    .replace(/&oacute;/g, 'ó')
    .replace(/&uacute;/g, 'ú')
    .replace(/&ntilde;/g, 'ñ')
    .replace(/&Aacute;/g, 'Á')
    .replace(/&Eacute;/g, 'É')
    .replace(/&Iacute;/g, 'Í')
    .replace(/&Oacute;/g, 'Ó')
    .replace(/&Uacute;/g, 'Ú')
    .replace(/&Ntilde;/g, 'Ñ')
    .replace(/&uuml;/g, 'ü')
    .replace(/&iquest;/g, '¿')
    .replace(/&iexcl;/g, '¡')
    .replace(/&#(\d+);/g, (_m, dec) => String.fromCharCode(Number(dec)));
}

/**
 * Converts a single chord token (Latin solfège like "SIm7", "SOL/LA", "MIb", "DO#m7"
 * OR American notation like "Bm7", "G/A", "Eb", "C#m7") into clean American notation.
 * Returns null if the token is not a valid musical chord.
 */
function convertChordTokenToAmerican(rawToken: string): string | null {
  let cleaned = rawToken
    .trim()
    .replace(/^[[\]{-]+|[[\]}.,;:*]+$/g, '')
    .replace(/♯/g, '#')
    .replace(/♭/g, 'b');

  // Strip balanced or stray outer parentheses without breaking inline extensions like G(add9)
  while (cleaned.startsWith('(') && !cleaned.includes(')')) {
    cleaned = cleaned.slice(1);
  }
  while (cleaned.startsWith('(') && cleaned.endsWith(')')) {
    const inner = cleaned.slice(1, -1);
    const openCount = (inner.match(/\(/g) ?? []).length;
    const closeCount = (inner.match(/\)/g) ?? []).length;
    if (openCount === closeCount) {
      cleaned = inner;
    } else {
      break;
    }
  }
  while (cleaned.startsWith('(')) {
    const openCount = (cleaned.match(/\(/g) ?? []).length;
    const closeCount = (cleaned.match(/\)/g) ?? []).length;
    if (openCount > closeCount) cleaned = cleaned.slice(1);
    else break;
  }
  while (cleaned.endsWith(')')) {
    const openCount = (cleaned.match(/\(/g) ?? []).length;
    const closeCount = (cleaned.match(/\)/g) ?? []).length;
    if (closeCount > openCount) cleaned = cleaned.slice(0, -1);
    else break;
  }

  if (!cleaned || cleaned.length > 22) return null;

  // Split optional slash bass note (e.g. LA/DO# or G/B)
  const slashParts = cleaned.split('/');
  if (slashParts.length > 2) return null;

  const convertPart = (part: string, isBass: boolean): string | null => {
    if (!part) return null;
    let root = '';
    let rest = '';

    // Check Latin solfège first (SOL, DO, RE, MI, FA, LA, SI)
    for (const [re, american] of SOLFEGE_MAP) {
      const m = part.match(re);
      if (m) {
        root = american;
        rest = part.slice(m[0].length);
        break;
      }
    }

    // Otherwise check standard American letter root (A-G)
    if (!root) {
      const m = part.match(/^([A-G])(#|b)?(.*)$/);
      if (!m) return null;
      root = m[1];
      rest = (m[2] ?? '') + (m[3] ?? '');
    }

    // Extract accidental (# or b) right after root
    let accidental = '';
    if (rest.startsWith('#') || rest.startsWith('b')) {
      accidental = rest[0];
      rest = rest.slice(1);
    }

    // Normalize common Spanish quality abbreviations
    rest = rest
      .replace(/^men(or)?/i, 'm')
      .replace(/^may(or)?/i, 'maj')
      .replace(/^dis(m)?/i, 'dim')
      .replace(/^aum/i, 'aug')
      .replace(/^\(([^)]+)\)$/, '$1');

    if (isBass) {
      // Bass note should only be root + optional accidental
      if (rest.length > 0) return null;
      return `${root}${accidental}`;
    }

    // Validate chord quality suffix (m, min, maj, dim, aug, sus, add, 2-13, #, b, +, -, °, etc.)
    if (
      rest.length > 0 &&
      !/^(?:m|min|maj|M|dim|aug|sus|add|º|°|\+|-|\d|#\d|b\d|\((?:add|sus|#\d|b\d|\d)+\))*$/i.test(
        rest
      )
    ) {
      return null;
    }

    // Guard against Spanish words like "MI", "LA", "SI", "SOL", "DO", "FA", "RE", "A", "E" when lowercase
    // Only accept single-letter or solfege tokens when properly cased (uppercase root or known chord)
    return `${root}${accidental}${rest}`;
  };

  const mainChord = convertPart(slashParts[0], false);
  if (!mainChord) return null;

  if (slashParts.length === 2) {
    const bass = convertPart(slashParts[1], true);
    if (!bass) return null;
    return `${mainChord}/${bass}`;
  }

  return mainChord;
}

function normalizeDetectedKey(rawChord: string): string | undefined {
  const american = convertChordTokenToAmerican(rawChord);
  if (!american) return undefined;
  const base = american.split('/')[0];
  const m = base.match(/^([A-G][#b]?)(m(?!aj))?/);
  if (!m) return undefined;
  const candidate = `${m[1]}${m[2] ? 'm' : ''}`;
  const mapped = ENHARMONIC_KEYS[candidate] ?? candidate;
  return VALID_KEYS.has(mapped) ? mapped : undefined;
}

function extractChordMatchesWithColumns(line: string): Array<{ col: number; chord: string }> {
  const results: Array<{ col: number; chord: string }> = [];
  const tokenRe = /\S+/g;
  let m: RegExpExecArray | null;
  while ((m = tokenRe.exec(line)) !== null) {
    const raw = m[0];
    // Skip barlines or repeat markers
    if (/^[|/:xX0-9()-]+$/.test(raw)) continue;
    const american = convertChordTokenToAmerican(raw);
    if (american) {
      results.push({ col: m.index, chord: american });
    }
  }
  return results;
}

function isLikelyChordLine(plainLine: string, hadLaCuerdaMarker: boolean): boolean {
  const trimmed = plainLine.trim();
  if (!trimmed) return false;
  // Section headers are NOT chord lines
  if (formatSectionHeader(trimmed)) return false;

  const tokens = trimmed.split(/\s+/).filter((t) => !/^[|/:()xX0-9-]+$/.test(t));
  if (tokens.length === 0) return false;

  let chordCount = 0;
  for (const tok of tokens) {
    if (convertChordTokenToAmerican(tok)) {
      chordCount++;
    }
  }

  if (hadLaCuerdaMarker && chordCount >= 1 && chordCount / tokens.length >= 0.5) {
    return true;
  }

  // Without explicit <div></div> marker, require high ratio of chords and avoid plain Spanish prose
  if (chordCount >= 1 && chordCount / tokens.length >= 0.75) {
    // Reject lines that are just Spanish words like "A LA", "SI MI", "A E"
    const allShortWords = tokens.every((t) => /^(a|e|mi|la|si|do|re|fa|sol)$/i.test(t));
    if (allShortWords && !hadLaCuerdaMarker) return false;
    return true;
  }

  return false;
}

function formatSectionHeader(rawLine: string): string | null {
  const cleaned = rawLine
    .trim()
    .replace(/^[\[\(\-=*•:\s]+|[\]\)\-=*•:\s]+$/g, '')
    .trim();
  if (!cleaned || cleaned.length > 36) return null;

  const patterns: Array<[RegExp, string]> = [
    [/^(?:intro(?:ducci[oó]n)?)\b/i, 'Intro'],
    [/^(?:pre[\s-]*coro|pre[\s-]*chorus|pre[\s-]*estribillo)\b/i, 'Pre-Coro'],
    [/^(?:coro|chorus|estribillo)(?:\s*(\d+))?/i, 'Coro'],
    [/^(?:verso|estrofa|verse)(?:\s*(\d+))?/i, 'Verso'],
    [/^(?:puente|bridge)(?:\s*(\d+))?/i, 'Puente'],
    [/^(?:interludio|interlude|instrumental|solo)\b/i, 'Instrumental'],
    [/^(?:final|outro|coda|cierre)\b/i, 'Final'],
  ];

  for (const [re, label] of patterns) {
    const m = cleaned.match(re);
    if (m) {
      // Make sure the rest of the line isn't an actual lyric sentence
      const rest = cleaned.slice(m[0].length).replace(/[\s():xX0-9-]/g, '');
      if (rest.length <= 4) {
        const num = m[1] ? ` ${m[1]}` : '';
        return `[${label}${num}]`;
      }
    }
  }
  return null;
}

function mergeChordsIntoLyricLine(
  chords: Array<{ col: number; chord: string }>,
  lyricLine: string
): string {
  // Trim trailing whitespace from lyric line while keeping leading indentation alignment intact
  const lyric = lyricLine.replace(/\s+$/, '');
  if (!lyric.trim()) {
    return chords.map((c) => `[${c.chord}]`).join('  ');
  }

  // Sort chords descending by column so inserting doesn't shift earlier offsets
  const sorted = [...chords].sort((a, b) => a.col - b.col);
  let output = '';
  let cursor = 0;

  for (const item of sorted) {
    const targetCol = Math.min(Math.max(item.col, cursor), lyric.length);
    if (targetCol > cursor) {
      output += lyric.slice(cursor, targetCol);
      cursor = targetCol;
    } else if (item.col > lyric.length && output.length > 0 && !output.endsWith(' ')) {
      output += ' ';
    }
    output += `[${item.chord}]`;
  }

  if (cursor < lyric.length) {
    output += lyric.slice(cursor);
  }

  // Trim excessive leading spaces while keeping inline chord spacing clean
  return output.replace(/^\s+/, '');
}

function parseLaCuerdaPreToChordPro(rawPreHtml: string): {
  chordPro: string;
  chordCount: number;
  originalKey?: string;
  bpm?: number;
  timeSignature?: '4/4' | '6/8' | '3/4' | '2/4';
} {
  // Extract optional metadata from header lines before stripping
  let detectedKey: string | undefined;
  let detectedBpm: number | undefined;
  let detectedTimeSig: '4/4' | '6/8' | '3/4' | '2/4' | undefined;

  const plainForMeta = decodeHtmlEntities(rawPreHtml.replace(/<[^>]+>/g, ''));
  const bpmMatch = plainForMeta.match(/(?:tiempo|tempo|bpm)\s*[:=]\s*(\d{2,3})/i);
  if (bpmMatch) {
    const val = Number(bpmMatch[1]);
    if (val >= 40 && val <= 220) detectedBpm = val;
  }
  const tsMatch = plainForMeta.match(/(?:comp[aá]s|time\s*signature)\s*[:=]\s*(4\/4|6\/8|3\/4|2\/4)/i);
  if (tsMatch) {
    detectedTimeSig = tsMatch[1] as '4/4' | '6/8' | '3/4' | '2/4';
  }
  const keyMatch = plainForMeta.match(
    /(?:escala|tono|tonalidad|key|tom)\s*[:=]\s*([A-G][#b]?m?|(?:DO|RE|MI|FA|SOL|LA|SI)[#b]?m?)/i
  );
  if (keyMatch) {
    detectedKey = normalizeDetectedKey(keyMatch[1]);
  }

  // Split by newlines, preserving whether each line had LaCuerda's <div></div> or <A> chord tags
  const normalizedHtml = rawPreHtml.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const rawLines = normalizedHtml.split('\n');

  interface ParsedLine {
    text: string;
    isChordLine: boolean;
    chords: Array<{ col: number; chord: string }>;
  }

  const lines: ParsedLine[] = [];

  for (const rawLine of rawLines) {
    const hadChordMarker =
      /<div><\/div>/i.test(rawLine) || /<a\b[^>]*>[^<]+<\/a>/i.test(rawLine);

    // Strip HTML tags cleanly without distorting column spacing (remove <div></div> and <A></A>)
    let plain = rawLine
      .replace(/<div><\/div>/gi, '')
      .replace(/<em[^>]*>[\s\S]*?<\/em>/gi, '')
      .replace(/<\/?a\b[^>]*>/gi, '')
      .replace(/<[^>]+>/g, '');
    plain = decodeHtmlEntities(plain);

    const trimmed = plain.trim();
    // Skip pure metadata/comment preamble lines at top
    if (
      /^(?:tiempo|tempo|bpm|comp[aá]s|escala|tono|tonalidad|afinaci[oó]n|capo|traste|autor|artista|correcci[oó]n|p\.d\.|transcrip)/i.test(
        trimmed
      ) ||
      /^[-=_*]{4,}$/.test(trimmed) ||
      /^\(acordes\s+originales/i.test(trimmed)
    ) {
      continue;
    }

    const chordLine = isLikelyChordLine(plain, hadChordMarker);
    lines.push({
      text: plain,
      isChordLine: chordLine,
      chords: chordLine ? extractChordMatchesWithColumns(plain) : [],
    });
  }

  // Build ChordPro output merging chord lines with following lyric lines
  const outputLines: string[] = [];
  let totalChords = 0;
  let firstChordDetected: string | undefined;
  let lastChordDetected: string | undefined;
  let hasAnySection = false;

  for (let i = 0; i < lines.length; i++) {
    const cur = lines[i];
    const trimmed = cur.text.trim();

    if (!trimmed) {
      if (outputLines.length > 0 && outputLines[outputLines.length - 1] !== '') {
        outputLines.push('');
      }
      continue;
    }

    const section = formatSectionHeader(trimmed);
    if (section) {
      hasAnySection = true;
      if (outputLines.length > 0 && outputLines[outputLines.length - 1] !== '') {
        outputLines.push('');
      }
      outputLines.push(section);
      continue;
    }

    if (cur.isChordLine && cur.chords.length > 0) {
      totalChords += cur.chords.length;
      if (!firstChordDetected) firstChordDetected = cur.chords[0].chord;
      lastChordDetected = cur.chords[cur.chords.length - 1].chord;

      const next = lines[i + 1];
      const nextTrimmed = next?.text.trim() ?? '';
      const nextIsLyric =
        Boolean(next) &&
        Boolean(nextTrimmed) &&
        !next.isChordLine &&
        !formatSectionHeader(nextTrimmed);

      if (nextIsLyric) {
        outputLines.push(mergeChordsIntoLyricLine(cur.chords, next.text));
        i++; // consumed next lyric line
      } else {
        // Standalone instrumental chord progression line
        outputLines.push(cur.chords.map((c) => `[${c.chord}]`).join('  '));
      }
      continue;
    }

    // Plain lyric line
    outputLines.push(trimmed);
  }

  // Trim leading/trailing blank lines
  while (outputLines.length > 0 && outputLines[0] === '') outputLines.shift();
  while (outputLines.length > 0 && outputLines[outputLines.length - 1] === '') outputLines.pop();

  if (!hasAnySection && outputLines.length > 0) {
    outputLines.unshift('[Verso 1]');
  }

  if (!detectedKey) {
    detectedKey =
      (firstChordDetected ? normalizeDetectedKey(firstChordDetected) : undefined) ??
      (lastChordDetected ? normalizeDetectedKey(lastChordDetected) : undefined);
  }

  return {
    chordPro: outputLines.join('\n'),
    chordCount: totalChords,
    originalKey: detectedKey,
    bpm: detectedBpm,
    timeSignature: detectedTimeSig,
  };
}

async function fetchLaCuerdaPage(
  host: string,
  artistSlug: string,
  songSlug: string
): Promise<{ html: string; url: string } | null> {
  const url = `https://${host}/${artistSlug}/${songSlug}.shtml`;
  try {
    const res = await fetch(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        Accept: 'text/html,application/xhtml+xml',
      },
      signal: AbortSignal.timeout(5500),
    });
    if (!res.ok) return null;
    const buf = await res.arrayBuffer();
    const utf8 = new TextDecoder('utf-8').decode(buf);
    const html = /charset\s*=\s*utf-8/i.test(utf8)
      ? utf8
      : new TextDecoder('latin1').decode(buf);
    if (!/<div\s+id=["']?t_body["']?\s*><pre>/i.test(html)) return null;
    return { html, url };
  } catch {
    return null;
  }
}

interface LaCuerdaCandidate {
  artistSlug: string;
  artistName: string;
  songTitle: string;
  songSlug: string;
  score: number;
}

async function searchLaCuerdaCandidates(
  title: string,
  artist?: string
): Promise<LaCuerdaCandidate[]> {
  const candidates: LaCuerdaCandidate[] = [];
  const titleNorm = normalizeCompare(title);
  const artistNorm = artist ? normalizeCompare(artist) : '';

  // Direct slug attempt first if artist is known (highest priority)
  if (artist && artist.trim().length >= 2) {
    candidates.push({
      artistSlug: slugifyLaCuerda(artist),
      artistName: artist.trim(),
      songTitle: title.trim(),
      songSlug: slugifyLaCuerda(title),
      score: 1000,
    });
  }

  try {
    const searchUrl = `https://acordes.lacuerda.net/busca.php?canc=1&exp=${encodeURIComponent(title.trim())}`;
    const res = await fetch(searchUrl, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        Accept: 'text/html',
      },
      signal: AbortSignal.timeout(5500),
    });
    if (!res.ok) return candidates;
    const buf = await res.arrayBuffer();
    const utf8 = new TextDecoder('utf-8').decode(buf);
    const html = /charset\s*=\s*utf-8/i.test(utf8)
      ? utf8
      : new TextDecoder('latin1').decode(buf);

    const blockRe =
      /<a\s+href="\/([a-z0-9_]+)\/">([^<]+)<\/a>[\s\S]*?<ul\s+class=b_main[^>]*>([\s\S]*?)<\/ul>/gi;
    let blockMatch: RegExpExecArray | null;
    const seen = new Set<string>(candidates.map((c) => `${c.artistSlug}/${c.songSlug}`));

    while ((blockMatch = blockRe.exec(html)) !== null) {
      const artistSlug = blockMatch[1];
      const artistName = decodeHtmlEntities(blockMatch[2]).trim();
      const artistCandNorm = normalizeCompare(artistName);
      const ulHtml = blockMatch[3];
      const liRe = /<a\s+href="javascript:">([^<]+)<\/a>/gi;
      let liMatch: RegExpExecArray | null;

      while ((liMatch = liRe.exec(ulHtml)) !== null) {
        const songTitle = decodeHtmlEntities(liMatch[1]).trim();
        const songSlug = slugifyLaCuerda(songTitle);
        const key = `${artistSlug}/${songSlug}`;
        if (seen.has(key) || !songSlug) continue;
        seen.add(key);

        const songCandNorm = normalizeCompare(songTitle);
        let score = 0;

        if (songCandNorm === titleNorm) score += 120;
        else if (songCandNorm.startsWith(titleNorm) || titleNorm.startsWith(songCandNorm)) score += 75;
        else if (songCandNorm.includes(titleNorm)) score += 40;
        else continue; // Ignore unrelated titles

        if (artistNorm) {
          if (artistCandNorm === artistNorm) score += 100;
          else if (artistCandNorm.includes(artistNorm) || artistNorm.includes(artistCandNorm)) score += 65;
        }

        candidates.push({
          artistSlug,
          artistName,
          songTitle,
          songSlug,
          score,
        });
      }
    }
  } catch (err) {
    console.error('[lacuerda-search] error:', err instanceof Error ? err.message : err);
  }

  return candidates.sort((a, b) => b.score - a.score);
}

export async function fetchChordsFromLaCuerda(
  title: string,
  artist?: string
): Promise<FetchedLyricsChordsResult | null> {
  const candidates = await searchLaCuerdaCandidates(title, artist);

  for (const cand of candidates.slice(0, 4)) {
    const page = await fetchLaCuerdaPage('acordes.lacuerda.net', cand.artistSlug, cand.songSlug);
    if (!page) continue;

    const preMatch = page.html.match(/<div\s+id=["']?t_body["']?\s*><pre>([\s\S]*?)<\/pre>/i);
    if (!preMatch) continue;

    const parsed = parseLaCuerdaPreToChordPro(preMatch[1]);
    if (parsed.chordCount >= 3 && parsed.chordPro.split('\n').length >= 4) {
      return {
        found: true,
        hasChords: true,
        chordPro: parsed.chordPro,
        originalKey: parsed.originalKey,
        bpm: parsed.bpm,
        timeSignature: parsed.timeSignature,
        artist: cand.artistName,
        sourceName: 'LaCuerda.net',
        sourceUrl: page.url,
      };
    }
  }

  return null;
}

export async function fetchRealLyricsFromLrclib(
  title: string,
  artist?: string
): Promise<FetchedLyricsChordsResult | null> {
  try {
    const query = [title.trim(), artist?.trim()].filter(Boolean).join(' ');
    const res = await fetch(
      `https://lrclib.net/api/search?q=${encodeURIComponent(query)}`,
      {
        headers: { Accept: 'application/json', 'User-Agent': 'cmusic-lyrics/1.0' },
        signal: AbortSignal.timeout(5000),
      }
    );
    if (!res.ok) return null;

    const items = (await res.json()) as Array<{
      trackName?: string;
      artistName?: string;
      plainLyrics?: string;
    }>;

    const titleNorm = normalizeCompare(title);
    const artistNorm = artist ? normalizeCompare(artist) : '';

    const withLyrics = items.filter(
      (item) => typeof item.plainLyrics === 'string' && item.plainLyrics.trim().length > 40
    );
    if (withLyrics.length === 0) return null;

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

    // Format paragraphs cleanly with section labels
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
    console.error('[lrclib] error:', err instanceof Error ? err.message : err);
    return null;
  }
}
