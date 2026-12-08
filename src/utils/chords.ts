const SHARP_NOTES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'] as const;
const FLAT_NOTES = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'] as const;

const NOTE_TO_INDEX: Record<string, number> = {
  C: 0,
  'B#': 0,
  'C#': 1,
  Db: 1,
  D: 2,
  'D#': 3,
  Eb: 3,
  E: 4,
  Fb: 4,
  F: 5,
  'E#': 5,
  'F#': 6,
  Gb: 6,
  G: 7,
  'G#': 8,
  Ab: 8,
  A: 9,
  'A#': 10,
  Bb: 10,
  B: 11,
  Cb: 11,
};

const FLAT_PREFERRED_KEYS = new Set([
  'F', 'Bb', 'Eb', 'Ab', 'Db', 'Gb', 'Dm', 'Gm', 'Cm', 'Fm', 'Bbm', 'Ebm',
]);

export const ALL_MUSICAL_KEYS = [
  'C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B',
  'Cm', 'C#m', 'Dm', 'Ebm', 'Em', 'Fm', 'F#m', 'Gm', 'G#m', 'Am', 'Bbm', 'Bm',
];

export function noteToSemitone(note: string): number {
  const match = note.trim().match(/^([A-G][#b]?)/);
  if (!match) return 0;
  return NOTE_TO_INDEX[match[1]] ?? 0;
}

export function shouldUseFlats(key: string): boolean {
  return FLAT_PREFERRED_KEYS.has(key.trim()) || key.includes('b');
}

export function transposeNote(note: string, semitones: number, preferFlats = false): string {
  const idx = NOTE_TO_INDEX[note];
  if (idx === undefined) return note;
  const nextIdx = ((idx + semitones) % 12 + 12) % 12;
  return preferFlats ? FLAT_NOTES[nextIdx] : SHARP_NOTES[nextIdx];
}

export function transposeKey(key: string, semitones: number, forceFlats?: boolean): string {
  const match = key.trim().match(/^([A-G][#b]?)(.*)$/);
  if (!match) return key;
  const [, root, suffix] = match;
  const useFlats =
    forceFlats !== undefined
      ? forceFlats
      : shouldUseFlats(transposeNote(root, semitones, false) + suffix);
  const targetSharp = transposeNote(root, semitones, false) + suffix;
  const targetFlat = transposeNote(root, semitones, true) + suffix;
  if (forceFlats === true) return targetFlat;
  if (forceFlats === false) return targetSharp;
  if (FLAT_PREFERRED_KEYS.has(targetFlat)) return targetFlat;
  return useFlats ? targetFlat : targetSharp;
}

export function semitonesBetweenKeys(fromKey: string, toKey: string): number {
  const a = noteToSemitone(fromKey);
  const b = noteToSemitone(toKey);
  let diff = (b - a) % 12;
  if (diff > 6) diff -= 12;
  if (diff < -6) diff += 12;
  return diff;
}

export function transposeChord(chord: string, semitones: number, preferFlats = false): string {
  if (semitones === 0) return chord;
  const parts = chord.split('/');
  return parts
    .map((part) => {
      const match = part.trim().match(/^([A-G][#b]?)(.*)$/);
      if (!match) return part;
      const [, root, quality] = match;
      return `${transposeNote(root, semitones, preferFlats)}${quality}`;
    })
    .join('/');
}

export interface ChordSegment {
  chord?: string;
  text: string;
}

export interface WordChordBlock {
  /** Monospace-aligned chord row strictly above this unbroken word */
  chordLine: string;
  /** Unbroken word (plus trailing space if any) */
  word: string;
}

export type ParsedChordLine =
  | { type: 'empty' }
  | { type: 'section'; label: string }
  | { type: 'comment'; text: string }
  | { type: 'chords_only'; chords: string[] }
  | {
      type: 'lyric';
      segments: ChordSegment[];
      wordBlocks: WordChordBlock[];
      hasChords: boolean;
    };

const SECTION_REGEX = /^\[([^\]]+)\]$/;

export function isChordToken(token: string): boolean {
  const cleaned = token.trim().replace(/^[(-]+|[),.;:]+$/g, '');
  if (!cleaned || cleaned.length > 22) return false;
  return /^[A-G][#b]?(?:m|maj|min|dim|aug|sus|add|M|°|º|\+|-|#\d|b\d|\d|\((?:add|sus|maj|min|#\d|b\d|\d)+\))*(?:\/[A-G][#b]?)?$/.test(
    cleaned
  );
}

/**
 * Groups an inline ChordPro line into unbroken word blocks where chords sit on a
 * dedicated row strictly ABOVE their exact syllable position without ever splitting words.
 */
function buildWordChordBlocks(
  lyric: string,
  chordAnchors: Array<{ col: number; chord: string }>
): WordChordBlock[] {
  if (!lyric) return [];

  const words: Array<{ start: number; end: number; text: string }> = [];
  const wordRe = /\S+\s*/g;
  let m: RegExpExecArray | null;
  while ((m = wordRe.exec(lyric)) !== null) {
    words.push({
      start: m.index,
      end: m.index + m[0].length,
      text: m[0],
    });
  }

  if (words.length === 0) {
    return [{ chordLine: chordAnchors.map((c) => c.chord).join(' '), word: lyric }];
  }

  return words.map((w, idx) => {
    const isLast = idx === words.length - 1;
    const anchors = chordAnchors.filter((a) =>
      isLast ? a.col >= w.start : a.col >= w.start && a.col < w.end
    );

    if (anchors.length === 0) {
      return { chordLine: '', word: w.text };
    }

    let top = '';
    for (const anchor of anchors) {
      const relCol = Math.max(0, anchor.col - w.start);
      const pad = Math.max(relCol - top.length, top.length > 0 ? 1 : 0);
      top += ' '.repeat(pad) + anchor.chord;
    }

    return {
      chordLine: top,
      word: w.text,
    };
  });
}

export function parseChordPro(
  chordPro: string,
  semitones = 0,
  preferFlats = false
): ParsedChordLine[] {
  const lines = chordPro.replace(/\r\n/g, '\n').split('\n');
  return lines.map((rawLine): ParsedChordLine => {
    const trimmed = rawLine.trim();
    if (!trimmed) return { type: 'empty' };

    // Section headers like [Verso 1], [Coro], [Puente] (not a pure chord)
    const sectionMatch = trimmed.match(SECTION_REGEX);
    if (sectionMatch && !isChordToken(sectionMatch[1])) {
      return { type: 'section', label: sectionMatch[1] };
    }

    // Directives like # note
    if (trimmed.startsWith('#')) {
      return { type: 'comment', text: trimmed.slice(1).trim() };
    }

    const segments: ChordSegment[] = [];
    const chordAnchors: Array<{ col: number; chord: string }> = [];
    const regex = /\[([^\]]+)\]/g;
    let lastIndex = 0;
    let match: RegExpExecArray | null;
    let hasChords = false;
    let plainLyric = '';

    while ((match = regex.exec(rawLine)) !== null) {
      const chordRaw = match[1].trim();
      const textBefore = rawLine.slice(lastIndex, match.index);

      if (textBefore.length > 0) {
        plainLyric += textBefore;
        if (segments.length > 0 && segments[segments.length - 1].text === '') {
          segments[segments.length - 1].text = textBefore;
        } else {
          segments.push({ text: textBefore });
        }
      }

      hasChords = true;
      const transposed = isChordToken(chordRaw)
        ? transposeChord(chordRaw, semitones, preferFlats)
        : chordRaw;
      chordAnchors.push({ col: plainLyric.length, chord: transposed });
      segments.push({ chord: transposed, text: '' });
      lastIndex = regex.lastIndex;
    }

    const remaining = rawLine.slice(lastIndex);
    if (remaining.length > 0) {
      plainLyric += remaining;
      if (segments.length > 0 && segments[segments.length - 1].text === '') {
        segments[segments.length - 1].text = remaining;
      } else {
        segments.push({ text: remaining });
      }
    }

    if (segments.length === 0) {
      return { type: 'empty' };
    }

    // Pure instrumental chord line (only chords + whitespace/barlines)
    if (hasChords && !plainLyric.replace(/[|/:()\-.\s]/g, '')) {
      return {
        type: 'chords_only',
        chords: chordAnchors.map((a) => a.chord),
      };
    }

    const trimmedLyric = plainLyric.replace(/^\s+/, '');
    const leadingTrimmed = plainLyric.length - trimmedLyric.length;
    const adjustedAnchors = chordAnchors.map((a) => ({
      col: Math.max(0, a.col - leadingTrimmed),
      chord: a.chord,
    }));

    return {
      type: 'lyric',
      segments,
      wordBlocks: buildWordChordBlocks(trimmedLyric, adjustedAnchors),
      hasChords,
    };
  });
}

/**
 * Converts internal ChordPro format (`[G]Tu fideli[Em7]dad`) into musician-friendly
 * two-line Chord-Over-Lyric format where chords sit strictly ABOVE the lyrics:
 *
 *   G        Em7
 *   Tu fidelidad
 */
export function chordProToOverLyric(chordPro: string): string {
  const lines = chordPro.replace(/\r\n/g, '\n').split('\n');
  const out: string[] = [];

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed) {
      out.push('');
      continue;
    }

    const sectionMatch = trimmed.match(SECTION_REGEX);
    if (sectionMatch && !isChordToken(sectionMatch[1])) {
      out.push(trimmed);
      continue;
    }

    if (trimmed.startsWith('#') || !rawLine.includes('[')) {
      out.push(rawLine);
      continue;
    }

    const anchors: Array<{ col: number; chord: string }> = [];
    const regex = /\[([^\]]+)\]/g;
    let lastIndex = 0;
    let match: RegExpExecArray | null;
    let lyric = '';

    while ((match = regex.exec(rawLine)) !== null) {
      const inner = match[1].trim();
      lyric += rawLine.slice(lastIndex, match.index);
      if (isChordToken(inner)) {
        anchors.push({ col: lyric.length, chord: inner });
      } else {
        lyric += match[0];
      }
      lastIndex = regex.lastIndex;
    }
    lyric += rawLine.slice(lastIndex);

    if (anchors.length === 0) {
      out.push(rawLine);
      continue;
    }

    if (!lyric.replace(/[|/:()\-.\s]/g, '')) {
      out.push(anchors.map((a) => a.chord).join('    '));
      continue;
    }

    let chordLine = '';
    for (const a of anchors) {
      const pad = Math.max(a.col - chordLine.length, chordLine.length > 0 ? 1 : 0);
      chordLine += ' '.repeat(pad) + a.chord;
    }
    out.push(chordLine.trimEnd());
    out.push(lyric);
  }

  return out.join('\n');
}

function isPlainOverLyricChordLine(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed || trimmed.startsWith('[') || trimmed.startsWith('#')) return false;

  const tokens = trimmed.split(/\s+/).filter((t) => !/^[|/:()xX0-9-]+$/.test(t));
  if (tokens.length === 0) return false;

  let chordCount = 0;
  for (const tok of tokens) {
    if (isChordToken(tok)) chordCount++;
  }

  if (chordCount === tokens.length) {
    // Guard against single-letter Spanish/English words like "A" or "E" alone on a line
    if (tokens.length === 1 && /^[AE]$/.test(tokens[0]) && line === trimmed) {
      return false;
    }
    return true;
  }

  return false;
}

/**
 * Converts musician-edited two-line Chord-Over-Lyric text back into canonical ChordPro
 * so transposition, Pentagrama sync, and Live Mode stay 100% accurate.
 * Already-ChordPro lines (`[G]...`) are preserved safely.
 */
export function overLyricToChordPro(text: string): string {
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  const out: string[] = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      out.push('');
      continue;
    }

    // Preserve section headers or already-inline ChordPro lines
    if (/^\[[^\]]+\]$/.test(trimmed) || /\[[A-G][#b]?[^\]]*\]/.test(line)) {
      out.push(line);
      continue;
    }

    if (isPlainOverLyricChordLine(line)) {
      const chords: Array<{ col: number; chord: string }> = [];
      const tokenRe = /\S+/g;
      let m: RegExpExecArray | null;
      while ((m = tokenRe.exec(line)) !== null) {
        if (isChordToken(m[0])) {
          chords.push({ col: m.index, chord: m[0] });
        }
      }

      const next = lines[i + 1];
      const nextTrimmed = next?.trim() ?? '';
      const nextIsLyric =
        next !== undefined &&
        nextTrimmed.length > 0 &&
        !nextTrimmed.startsWith('[') &&
        !nextTrimmed.startsWith('#') &&
        !isPlainOverLyricChordLine(next) &&
        !/\[[A-G][#b]?[^\]]*\]/.test(next);

      if (nextIsLyric && chords.length > 0) {
        const lyric = next.replace(/\s+$/, '');
        let merged = '';
        let cursor = 0;
        for (const item of chords) {
          const targetCol = Math.min(Math.max(item.col, cursor), lyric.length);
          if (targetCol > cursor) {
            merged += lyric.slice(cursor, targetCol);
            cursor = targetCol;
          } else if (item.col > lyric.length && merged.length > 0 && !merged.endsWith(' ')) {
            merged += ' ';
          }
          merged += `[${item.chord}]`;
        }
        if (cursor < lyric.length) {
          merged += lyric.slice(cursor);
        }
        out.push(merged);
        i++;
      } else {
        out.push(chords.map((c) => `[${c.chord}]`).join('  '));
      }
      continue;
    }

    out.push(line);
  }

  return out.join('\n');
}

export function formatSemitoneOffset(offset: number): string {
  if (offset === 0) return '0';
  return offset > 0 ? `+${offset}` : `${offset}`;
}

export function transposeChordPro(
  chordPro: string,
  semitones: number,
  preferFlats = false
): string {
  if (semitones === 0) return chordPro;
  return chordPro.replace(/\[([^\]]+)\]/g, (full, inner: string) => {
    const token = inner.trim();
    if (!isChordToken(token)) return full;
    return `[${transposeChord(token, semitones, preferFlats)}]`;
  });
}

export function isSafeHttpUrl(raw?: string | null): boolean {
  if (!raw) return false;
  try {
    const parsed = new URL(raw.trim());
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}
