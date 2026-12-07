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

const FLAT_PREFERRED_KEYS = new Set(['F', 'Bb', 'Eb', 'Ab', 'Db', 'Gb', 'Dm', 'Gm', 'Cm', 'Fm', 'Bbm', 'Ebm']);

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
  const useFlats = forceFlats !== undefined ? forceFlats : shouldUseFlats(transposeNote(root, semitones, false) + suffix);
  // Check whether target root naturally prefers flats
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

export type ParsedChordLine =
  | { type: 'empty' }
  | { type: 'section'; label: string }
  | { type: 'comment'; text: string }
  | { type: 'lyric'; segments: ChordSegment[]; hasChords: boolean };

const SECTION_REGEX = /^\[([^\]]+)\]$/;

function isChordToken(token: string): boolean {
  return /^[A-G][#b]?(?:m|maj|min|dim|aug|sus|add|M|\d)*(?:\/[A-G][#b]?)?$/.test(token.trim());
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

    // Directives like {comment: ...} or # note
    if (trimmed.startsWith('#')) {
      return { type: 'comment', text: trimmed.slice(1).trim() };
    }

    const segments: ChordSegment[] = [];
    const regex = /\[([^\]]+)\]/g;
    let lastIndex = 0;
    let match: RegExpExecArray | null;
    let hasChords = false;

    while ((match = regex.exec(rawLine)) !== null) {
      const chordRaw = match[1].trim();
      const textBefore = rawLine.slice(lastIndex, match.index);

      if (textBefore.length > 0) {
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
      segments.push({ chord: transposed, text: '' });
      lastIndex = regex.lastIndex;
    }

    const remaining = rawLine.slice(lastIndex);
    if (remaining.length > 0) {
      if (segments.length > 0 && segments[segments.length - 1].text === '') {
        segments[segments.length - 1].text = remaining;
      } else {
        segments.push({ text: remaining });
      }
    }

    if (segments.length === 0) {
      return { type: 'empty' };
    }

    return { type: 'lyric', segments, hasChords };
  });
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

