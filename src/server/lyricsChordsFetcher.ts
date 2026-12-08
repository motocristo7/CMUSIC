export interface FetchedLyricsChordsResult {
  found: boolean;
  hasChords: boolean;
  chordPro: string;
  originalKey?: string;
  bpm?: number;
  timeSignature?: '4/4' | '6/8' | '3/4' | '2/4';
  artist?: string;
  title?: string;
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

function stripAccents(str: string): string {
  return str.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

function slugifyLaCuerda(str: string): string {
  return stripAccents(str)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

export function normalizeCompare(str: string): string {
  return stripAccents(str)
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function cleanSongTitleForSearch(raw: string): string {
  return raw
    .replace(/[\(\[\{][^)\]\}]{1,45}[\)\]\}]/g, ' ')
    .replace(/\b(?:official\s*(?:music\s*)?video|video\s*oficial|audio\s*oficial|lyric\s*video|con\s*letra|en\s*vivo|live|hd|4k|acordes|chords|letra|feat\.?.*|ft\.?.*)$/gi, ' ')
    .replace(/[|•·]+.*$/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function cleanArtistForSearch(raw?: string): string {
  if (!raw) return '';
  const cleaned = raw
    .replace(/[\(\[\{][^)\]\}]{1,45}[\)\]\}]/g, ' ')
    .replace(/\b(?:feat\.?|ft\.?|&|y|,|\/).*$/i, '')
    .replace(/\b(?:official|oficial|topic|vevo|music|música)\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (cleaned.toLowerCase() === 'autor desconocido') return '';
  return cleaned;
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

  const slashParts = cleaned.split('/');
  if (slashParts.length > 2) return null;

  const convertPart = (part: string, isBass: boolean): string | null => {
    if (!part) return null;
    let root = '';
    let rest = '';

    for (const [re, american] of SOLFEGE_MAP) {
      const m = part.match(re);
      if (m) {
        root = american;
        rest = part.slice(m[0].length);
        break;
      }
    }

    if (!root) {
      const m = part.match(/^([A-G])(#|b)?(.*)$/);
      if (!m) return null;
      root = m[1];
      rest = (m[2] ?? '') + (m[3] ?? '');
    }

    let accidental = '';
    if (rest.startsWith('#') || rest.startsWith('b')) {
      accidental = rest[0];
      rest = rest.slice(1);
    }

    rest = rest
      .replace(/^men(or)?/i, 'm')
      .replace(/^may(or)?/i, 'maj')
      .replace(/^dis(m)?/i, 'dim')
      .replace(/^aum/i, 'aug')
      .replace(/^\(([^)]+)\)$/, '$1');

    if (isBass) {
      if (rest.length > 0) return null;
      return `${root}${accidental}`;
    }

    if (
      rest.length > 0 &&
      !/^(?:m|min|maj|M|dim|aug|sus|add|º|°|\+|-|\d|#\d|b\d|\((?:add|sus|#\d|b\d|\d)+\))*$/i.test(
        rest
      )
    ) {
      return null;
    }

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
    if (/^[|/:xX0-9()-]+$/.test(raw)) continue;
    const american = convertChordTokenToAmerican(raw);
    if (american) {
      results.push({ col: m.index, chord: american });
    }
  }
  return results;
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
      const rest = cleaned.slice(m[0].length).replace(/[\s():xX0-9-]/g, '');
      if (rest.length <= 4) {
        const num = m[1] ? ` ${m[1]}` : '';
        return `[${label}${num}]`;
      }
    }
  }
  return null;
}

function isLikelyChordLine(plainLine: string, hadLaCuerdaMarker: boolean): boolean {
  const trimmed = plainLine.trim();
  if (!trimmed) return false;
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

  if (chordCount >= 1 && chordCount / tokens.length >= 0.75) {
    const allShortWords = tokens.every((t) => /^(a|e|mi|la|si|do|re|fa|sol)$/i.test(t));
    if (allShortWords && !hadLaCuerdaMarker) return false;
    return true;
  }

  return false;
}

function mergeChordsIntoLyricLine(
  chords: Array<{ col: number; chord: string }>,
  lyricLine: string
): string {
  const lyric = lyricLine.replace(/\s+$/, '');
  if (!lyric.trim()) {
    return chords.map((c) => `[${c.chord}]`).join('  ');
  }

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

  return output.replace(/^\s+/, '');
}

function parseLaCuerdaPreToChordPro(rawPreHtml: string): {
  chordPro: string;
  chordCount: number;
  originalKey?: string;
  bpm?: number;
  timeSignature?: '4/4' | '6/8' | '3/4' | '2/4';
} {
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

    let plain = rawLine
      .replace(/<div><\/div>/gi, '')
      .replace(/<em[^>]*>[\s\S]*?<\/em>/gi, '')
      .replace(/<\/?a\b[^>]*>/gi, '')
      .replace(/<[^>]+>/g, '');
    plain = decodeHtmlEntities(plain);

    const trimmed = plain.trim();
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
        i++;
      } else {
        outputLines.push(cur.chords.map((c) => `[${c.chord}]`).join('  '));
      }
      continue;
    }

    outputLines.push(trimmed);
  }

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

async function fetchLaCuerdaPageByUrl(url: string): Promise<{ html: string; url: string } | null> {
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

export async function fetchLaCuerdaDirectUrl(
  rawUrl: string
): Promise<FetchedLyricsChordsResult | null> {
  try {
    const parsed = new URL(rawUrl);
    if (!parsed.hostname.toLowerCase().endsWith('lacuerda.net')) return null;
    const page = await fetchLaCuerdaPageByUrl(parsed.toString());
    if (!page) return null;
    const preMatch = page.html.match(/<div\s+id=["']?t_body["']?\s*><pre>([\s\S]*?)<\/pre>/i);
    if (!preMatch) return null;
    const result = parseLaCuerdaPreToChordPro(preMatch[1]);
    if (result.chordCount < 2 || result.chordPro.split('\n').length < 3) return null;

    const titleMatch = page.html.match(/<title>([^<]+)<\/title>/i);
    const titleParts = titleMatch
      ? decodeHtmlEntities(titleMatch[1])
          .replace(/acordes\s+de\s+/i, '')
          .split(/[:,|-]/)
          .map((s) => s.trim())
          .filter(Boolean)
      : [];

    return {
      found: true,
      hasChords: true,
      chordPro: result.chordPro,
      originalKey: result.originalKey,
      bpm: result.bpm,
      timeSignature: result.timeSignature,
      title: titleParts[0] || undefined,
      artist: titleParts[1] || undefined,
      sourceName: 'LaCuerda.net',
      sourceUrl: page.url,
    };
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

async function queryLaCuerdaSearch(
  asciiQuery: string,
  titleNorm: string,
  artistNorm: string,
  seen: Set<string>
): Promise<LaCuerdaCandidate[]> {
  const found: LaCuerdaCandidate[] = [];
  if (asciiQuery.length < 2) return found;

  try {
    const searchUrl = `https://acordes.lacuerda.net/busca.php?canc=1&exp=${encodeURIComponent(asciiQuery)}`;
    const res = await fetch(searchUrl, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        Accept: 'text/html',
      },
      signal: AbortSignal.timeout(5500),
    });
    if (!res.ok) return found;
    const buf = await res.arrayBuffer();
    const utf8 = new TextDecoder('utf-8').decode(buf);
    const html = /charset\s*=\s*utf-8/i.test(utf8)
      ? utf8
      : new TextDecoder('latin1').decode(buf);

    const blockRe =
      /<a\s+href="\/([a-z0-9_]+)\/">([^<]+)<\/a>[\s\S]*?<ul\s+class=b_main[^>]*>([\s\S]*?)<\/ul>/gi;
    let blockMatch: RegExpExecArray | null;
    const queryWords = titleNorm.split(' ').filter((w) => w.length >= 2);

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

        if (songCandNorm === titleNorm) {
          score += 140;
        } else if (songCandNorm.startsWith(titleNorm) || titleNorm.startsWith(songCandNorm)) {
          score += 85;
        } else if (songCandNorm.includes(titleNorm) || titleNorm.includes(songCandNorm)) {
          score += 55;
        } else {
          // Word overlap check for queries that contain artist name or minor phrasing differences
          const songWords = songCandNorm.split(' ').filter((w) => w.length >= 2);
          const matchedWords = songWords.filter((w) => queryWords.includes(w));
          const overlapRatio = songWords.length > 0 ? matchedWords.length / songWords.length : 0;
          if (matchedWords.length >= 2 && overlapRatio >= 0.65) {
            score += Math.round(overlapRatio * 60);
          } else {
            continue;
          }
        }

        // Boost if artist name appears either in explicit artist parameter or inside the user's combined query
        if (artistNorm) {
          if (artistCandNorm === artistNorm) score += 110;
          else if (artistCandNorm.includes(artistNorm) || artistNorm.includes(artistCandNorm)) score += 70;
        } else if (artistCandNorm.length >= 4 && titleNorm.includes(artistCandNorm)) {
          score += 90;
        }

        found.push({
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

  return found;
}

async function searchLaCuerdaCandidates(
  title: string,
  artist?: string
): Promise<LaCuerdaCandidate[]> {
  const cleanedTitle = cleanSongTitleForSearch(title) || title.trim();
  const cleanedArtist = cleanArtistForSearch(artist);
  const titleNorm = normalizeCompare(cleanedTitle);
  const artistNorm = cleanedArtist ? normalizeCompare(cleanedArtist) : '';

  const candidates: LaCuerdaCandidate[] = [];
  const seen = new Set<string>();

  if (cleanedArtist.length >= 2) {
    const aSlug = slugifyLaCuerda(cleanedArtist);
    const sSlug = slugifyLaCuerda(cleanedTitle);
    if (aSlug && sSlug) {
      seen.add(`${aSlug}/${sSlug}`);
      candidates.push({
        artistSlug: aSlug,
        artistName: cleanedArtist,
        songTitle: cleanedTitle,
        songSlug: sSlug,
        score: 1000,
      });
    }
  }

  // IMPORTANT: LaCuerda's busca.php expects Latin-1/ASCII — send accent-stripped query!
  const asciiQuery = stripAccents(cleanedTitle).replace(/[^a-zA-Z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
  const primaryResults = await queryLaCuerdaSearch(asciiQuery, titleNorm, artistNorm, seen);
  candidates.push(...primaryResults);

  // If the user typed "Title Artist" together (e.g. "Tu Fidelidad Marcos Witt"), retry with shorter prefix
  const words = asciiQuery.split(' ').filter(Boolean);
  if (primaryResults.length === 0 && words.length >= 3) {
    const shorterQuery = words.slice(0, Math.min(3, words.length - 1)).join(' ');
    const retryResults = await queryLaCuerdaSearch(shorterQuery, titleNorm, artistNorm, seen);
    candidates.push(...retryResults);

    if (retryResults.length === 0 && words.length >= 4) {
      const twoWordQuery = words.slice(0, 2).join(' ');
      const retryTwo = await queryLaCuerdaSearch(twoWordQuery, titleNorm, artistNorm, seen);
      candidates.push(...retryTwo);
    }
  }

  return candidates.sort((a, b) => b.score - a.score);
}

export async function fetchChordsFromLaCuerda(
  title: string,
  artist?: string
): Promise<FetchedLyricsChordsResult | null> {
  const tryCandidates = async (
    candidates: LaCuerdaCandidate[]
  ): Promise<FetchedLyricsChordsResult | null> => {
    for (const cand of candidates.slice(0, 5)) {
      const url = `https://acordes.lacuerda.net/${cand.artistSlug}/${cand.songSlug}.shtml`;
      const page = await fetchLaCuerdaPageByUrl(url);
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
          title: cand.songTitle,
          sourceName: 'LaCuerda.net',
          sourceUrl: page.url,
        };
      }
    }
    return null;
  };

  const candidates = await searchLaCuerdaCandidates(title, artist);
  const firstHit = await tryCandidates(candidates);
  if (firstHit) return firstHit;

  // If no artist was supplied (or initial lookup missed due to ñ/accents in LaCuerda search),
  // look up top artists on Apple iTunes and test their direct LaCuerda slugs.
  if (!cleanArtistForSearch(artist)) {
    try {
      const cleanedTitle = cleanSongTitleForSearch(title) || title.trim();
      const sSlug = slugifyLaCuerda(cleanedTitle);
      const itunesRes = await fetch(
        `https://itunes.apple.com/search?term=${encodeURIComponent(cleanedTitle)}&entity=song&limit=5&lang=es_es`,
        {
          headers: { Accept: 'application/json', 'User-Agent': 'cmusic-catalog/1.0' },
          signal: AbortSignal.timeout(4000),
        }
      );
      if (itunesRes.ok && sSlug) {
        const data = (await itunesRes.json()) as {
          results?: Array<{ artistName?: string; trackName?: string }>;
        };
        const seenArtists = new Set<string>();
        const slugCands: LaCuerdaCandidate[] = [];
        for (const item of data.results ?? []) {
          const cleanArt = cleanArtistForSearch(item.artistName);
          const aSlug = slugifyLaCuerda(cleanArt);
          if (!aSlug || seenArtists.has(aSlug)) continue;
          seenArtists.add(aSlug);
          slugCands.push({
            artistSlug: aSlug,
            artistName: cleanArt,
            songTitle: cleanedTitle,
            songSlug: sSlug,
            score: 500,
          });
        }
        const itunesHit = await tryCandidates(slugCands);
        if (itunesHit) return itunesHit;
      }
    } catch {
      // Ignore iTunes assist timeout
    }
  }

  return null;
}

function formatPlainLyricsToChordPro(plainLyrics: string): string {
  const paragraphs = plainLyrics
    .replace(/\r\n/g, '\n')
    .trim()
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);

  return paragraphs
    .map((p, idx) => `${idx === 0 ? '[Verso 1]' : idx === 1 ? '[Coro]' : `[Estrofa ${idx + 1}]`}\n${p}`)
    .join('\n\n');
}

export async function fetchRealLyricsFromLrclib(
  title: string,
  artist?: string
): Promise<FetchedLyricsChordsResult | null> {
  const cleanedTitle = cleanSongTitleForSearch(title) || title.trim();
  const cleanedArtist = cleanArtistForSearch(artist);

  const queries = [
    [cleanedTitle, cleanedArtist].filter(Boolean).join(' '),
    cleanedTitle,
  ].filter((q, idx, arr) => q.length >= 2 && arr.indexOf(q) === idx);

  for (const query of queries) {
    try {
      const res = await fetch(
        `https://lrclib.net/api/search?q=${encodeURIComponent(query)}`,
        {
          headers: { Accept: 'application/json', 'User-Agent': 'cmusic-lyrics/1.0' },
          signal: AbortSignal.timeout(5000),
        }
      );
      if (!res.ok) continue;

      const items = (await res.json()) as Array<{
        trackName?: string;
        artistName?: string;
        plainLyrics?: string;
      }>;

      const titleNorm = normalizeCompare(cleanedTitle);
      const artistNorm = cleanedArtist ? normalizeCompare(cleanedArtist) : '';

      const withLyrics = items.filter(
        (item) => typeof item.plainLyrics === 'string' && item.plainLyrics.trim().length > 40
      );
      if (withLyrics.length === 0) continue;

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
        chordPro: formatPlainLyricsToChordPro(best.plainLyrics ?? ''),
        artist: best.artistName?.trim() || artist,
        title: best.trackName?.trim() || cleanedTitle,
        sourceName: 'LRCLIB (Letra oficial)',
      };
    } catch (err) {
      console.error('[lrclib] error:', err instanceof Error ? err.message : err);
    }
  }

  // Secondary official lyrics fallback: lyrics.ovh (requires artist + title)
  if (cleanedArtist && cleanedTitle) {
    try {
      const res = await fetch(
        `https://api.lyrics.ovh/v1/${encodeURIComponent(cleanedArtist)}/${encodeURIComponent(cleanedTitle)}`,
        {
          headers: { Accept: 'application/json' },
          signal: AbortSignal.timeout(4500),
        }
      );
      if (res.ok) {
        const data = (await res.json()) as { lyrics?: string };
        if (typeof data.lyrics === 'string' && data.lyrics.trim().length > 40) {
          return {
            found: true,
            hasChords: false,
            chordPro: formatPlainLyricsToChordPro(data.lyrics),
            artist: cleanedArtist,
            title: cleanedTitle,
            sourceName: 'Lyrics.ovh (Letra oficial)',
          };
        }
      }
    } catch {
      // Ignore fallback timeout
    }
  }

  return null;
}

/**
 * Extracts song title & artist from YouTube / Spotify / SoundCloud links via official public oEmbed endpoints.
 */
export async function extractTrackMetaFromLink(
  rawUrl: string
): Promise<{ title: string; artist: string } | null> {
  try {
    const parsed = new URL(rawUrl);
    const host = parsed.hostname.toLowerCase();

    let oembedUrl: string | null = null;
    if (host.includes('youtube.com') || host === 'youtu.be') {
      oembedUrl = `https://www.youtube.com/oembed?url=${encodeURIComponent(rawUrl)}&format=json`;
    } else if (host.includes('spotify.com')) {
      oembedUrl = `https://open.spotify.com/oembed?url=${encodeURIComponent(rawUrl)}`;
    } else if (host.includes('soundcloud.com')) {
      oembedUrl = `https://soundcloud.com/oembed?format=json&url=${encodeURIComponent(rawUrl)}`;
    }

    if (!oembedUrl) return null;

    const res = await fetch(oembedUrl, {
      headers: { Accept: 'application/json', 'User-Agent': 'cmusic-oembed/1.0' },
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { title?: string; author_name?: string };
    const rawTitle = (data.title ?? '').trim();
    const rawAuthor = (data.author_name ?? '').trim();
    if (!rawTitle) return null;

    // Split common "Artist - Song Title" format from YouTube/SoundCloud titles
    const dashParts = rawTitle.split(/\s+[-–—]\s+/);
    if (dashParts.length >= 2) {
      const left = cleanArtistForSearch(dashParts[0]);
      const right = cleanSongTitleForSearch(dashParts.slice(1).join(' - '));
      if (right.length >= 2) {
        return {
          title: right,
          artist: left || cleanArtistForSearch(rawAuthor),
        };
      }
    }

    return {
      title: cleanSongTitleForSearch(rawTitle) || rawTitle,
      artist: cleanArtistForSearch(rawAuthor),
    };
  } catch {
    return null;
  }
}
