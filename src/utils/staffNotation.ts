import { ChartMeasure, ChartSection, TimeSignature } from '../types';
import {
  noteToSemitone,
  parseChordPro,
  shouldUseFlats,
  transposeChord,
  transposeKey,
} from './chords';

/**
 * Staff vertical step system (Treble Clef):
 * Step 0 = Bottom line (E4)
 * Step 1 = Space 1 (F4)
 * Step 2 = Line 2 (G4)
 * Step 3 = Space 2 (A4)
 * Step 4 = Line 3 (B4)
 * Step 5 = Space 3 (C5)
 * Step 6 = Line 4 (D5)
 * Step 7 = Space 4 (E5)
 * Step 8 = Top line (F5)
 * Step -1 = D4 (below bottom line)
 * Step -2 = C4 (middle C, needs ledger line)
 */
export interface KeySignatureInfo {
  type: 'sharp' | 'flat' | 'none';
  count: number;
  /** Staff steps in Treble Clef where each accidental is drawn */
  steps: number[];
  /** Set of diatonic note letters altered by this key signature */
  alteredNotes: Partial<Record<string, '#' | 'b'>>;
}

const SHARP_ORDER = ['F', 'C', 'G', 'D', 'A', 'E', 'B'] as const;
const SHARP_STEPS_TREBLE = [8, 5, 9, 6, 3, 7, 4]; // F5, C5, G5, D5, A4, E5, B4

const FLAT_ORDER = ['B', 'E', 'A', 'D', 'G', 'C', 'F'] as const;
const FLAT_STEPS_TREBLE = [4, 7, 3, 6, 2, 5, 1]; // B4, E5, A4, D5, G4, C5, F4

// Number of sharps (>0) or flats (<0) for each musical key
const KEY_ACCIDENTAL_COUNT: Record<string, number> = {
  C: 0,
  Am: 0,
  G: 1,
  Em: 1,
  D: 2,
  Bm: 2,
  A: 3,
  'F#m': 3,
  E: 4,
  'C#m': 4,
  B: 5,
  'G#m': 5,
  'F#': 6,
  'D#m': 6,
  'Ebm': -6,
  Gb: -6,
  Db: -5,
  Bbm: -5,
  Ab: -4,
  Fm: -4,
  Eb: -3,
  Cm: -3,
  Bb: -2,
  Gm: -2,
  F: -1,
  Dm: -1,
};

export function getKeySignatureInfo(key: string): KeySignatureInfo {
  const count = KEY_ACCIDENTAL_COUNT[key.trim()] ?? 0;
  const alteredNotes: Record<string, '#' | 'b'> = {};

  if (count > 0) {
    const steps = SHARP_STEPS_TREBLE.slice(0, count);
    for (let i = 0; i < count; i++) {
      alteredNotes[SHARP_ORDER[i]] = '#';
    }
    return { type: 'sharp', count, steps, alteredNotes };
  }

  if (count < 0) {
    const abs = Math.abs(count);
    const steps = FLAT_STEPS_TREBLE.slice(0, abs);
    for (let i = 0; i < abs; i++) {
      alteredNotes[FLAT_ORDER[i]] = 'b';
    }
    return { type: 'flat', count: abs, steps, alteredNotes };
  }

  return { type: 'none', count: 0, steps: [], alteredNotes };
}

const LETTER_TO_TREBLE_STEP: Record<string, number> = {
  C: -2, // Middle C4 (with ledger line) or C5 (step 5)
  D: -1, // D4
  E: 0,  // E4 (line 1)
  F: 1,  // F4 (space 1)
  G: 2,  // G4 (line 2)
  A: 3,  // A4 (space 2)
  B: 4,  // B4 (line 3)
};

export interface StaffNotePosition {
  step: number;
  needsLedgerBelow: boolean;
  needsLedgerAbove: boolean;
  accidental: '#' | 'b' | '♮' | '';
  isRest: boolean;
}

/**
 * Computes the Treble Clef staff position for the root note of a chord symbol,
 * plus whether an accidental (sharp, flat, or natural) should be drawn relative to the key signature.
 */
export function chordToStaffNote(
  chord: string,
  keyInfo: KeySignatureInfo
): StaffNotePosition {
  const trimmed = chord.trim();
  if (!trimmed || trimmed === '%' || trimmed.toUpperCase() === 'N.C.' || trimmed === '-') {
    return {
      step: 4,
      needsLedgerBelow: false,
      needsLedgerAbove: false,
      accidental: '',
      isRest: trimmed.toUpperCase() === 'N.C.' || trimmed === '-',
    };
  }

  const match = trimmed.match(/^([A-G])([#b]?)/);
  if (!match) {
    return {
      step: 4,
      needsLedgerBelow: false,
      needsLedgerAbove: false,
      accidental: '',
      isRest: false,
    };
  }

  const [, letter, accRaw] = match;
  // Place C on C5 (step 5) or C4 (step -2); C4 looks great and clearly distinguishes low C root,
  // while keeping most guide notes nicely inside/around the 5-line staff.
  const step = LETTER_TO_TREBLE_STEP[letter] ?? 2;
  const keyAlt = keyInfo.alteredNotes[letter] ?? '';

  let accidental: '#' | 'b' | '♮' | '' = '';
  if (accRaw === '#' && keyAlt !== '#') {
    accidental = '#';
  } else if (accRaw === 'b' && keyAlt !== 'b') {
    accidental = 'b';
  } else if (accRaw === '' && keyAlt !== '') {
    accidental = '♮';
  }

  return {
    step,
    needsLedgerBelow: step <= -2,
    needsLedgerAbove: step >= 10,
    accidental,
    isRest: false,
  };
}

export function getBeatsPerMeasure(ts: TimeSignature): number {
  switch (ts) {
    case '6/8':
      return 6;
    case '3/4':
      return 3;
    case '2/4':
      return 2;
    default:
      return 4;
  }
}

export function getSlashCountForTimeSig(ts: TimeSignature): number {
  switch (ts) {
    case '6/8':
      return 6;
    case '3/4':
      return 3;
    case '2/4':
      return 2;
    default:
      return 4;
  }
}

export function createMeasure(chords: string[], cue = '', volta: '1' | '2' | '' = ''): ChartMeasure {
  return {
    id: `m-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    chords: chords.length > 0 ? chords : ['%'],
    ...(cue ? { cue } : {}),
    ...(volta ? { volta } : {}),
  };
}

/**
 * Generates a musical starter lead-sheet in the chosen key when a song is not found online
 * or the musician wants to compose/arrange from scratch.
 */
export function buildStarterChartSections(originalKey: string): ChartSection[] {
  const isMinor = originalKey.endsWith('m');
  const preferFlats = shouldUseFlats(originalKey);
  const offset = noteToSemitone(originalKey);

  // Relative diatonic chords starting from C or Am, transposed into originalKey
  const rel = (baseChord: string) => {
    const baseRootOffset = isMinor ? 9 : 0; // A=9, C=0
    const diff = ((offset - baseRootOffset) % 12 + 12) % 12;
    const normalizedDiff = diff > 6 ? diff - 12 : diff;
    return transposeChord(baseChord, normalizedDiff, preferFlats);
  };

  if (isMinor) {
    const i = rel('Am');
    const bVII = rel('G');
    const bVI = rel('Fmaj7');
    const V = rel('E7');
    const iv = rel('Dm7');
    const bIII = rel('C');

    return [
      {
        id: `sec-intro-${Date.now()}`,
        name: 'Intro',
        rehearsalMark: 'A',
        repeatCount: 2,
        repeatBarlines: true,
        dynamic: 'mp',
        navigation: '',
        bars: [createMeasure([i]), createMeasure([bVI]), createMeasure([bIII]), createMeasure([bVII])],
      },
      {
        id: `sec-verso-${Date.now() + 1}`,
        name: 'Verso 1',
        rehearsalMark: 'B',
        repeatCount: 1,
        repeatBarlines: false,
        dynamic: 'mf',
        navigation: '',
        bars: [
          createMeasure([i]),
          createMeasure([iv]),
          createMeasure([bVI]),
          createMeasure([V]),
          createMeasure([i]),
          createMeasure([bVII]),
          createMeasure([bVI]),
          createMeasure([V], 'Cresc.'),
        ],
      },
      {
        id: `sec-coro-${Date.now() + 2}`,
        name: 'Coro',
        rehearsalMark: 'C',
        repeatCount: 2,
        repeatBarlines: true,
        dynamic: 'f',
        navigation: '',
        bars: [
          createMeasure([bVI]),
          createMeasure([bVII]),
          createMeasure([i]),
          createMeasure([bIII, bVII]),
          createMeasure([iv]),
          createMeasure([i]),
          createMeasure([bVI], '', '1'),
          createMeasure([V], 'Fine', '2'),
        ],
      },
    ];
  }

  const I = rel('C');
  const V = rel('G');
  const vi = rel('Am7');
  const IV = rel('F');
  const ii = rel('Dm7');
  const VSlash = `${V}/${transposeChord('B', ((offset) % 12 + 12) % 12, preferFlats)}`;

  return [
    {
      id: `sec-intro-${Date.now()}`,
      name: 'Intro',
      rehearsalMark: 'A',
      repeatCount: 2,
      repeatBarlines: true,
      dynamic: 'mp',
      navigation: '',
      bars: [createMeasure([I]), createMeasure([VSlash]), createMeasure([vi]), createMeasure([IV])],
    },
    {
      id: `sec-verso-${Date.now() + 1}`,
      name: 'Verso 1',
      rehearsalMark: 'B',
      repeatCount: 1,
      repeatBarlines: false,
      dynamic: 'mf',
      navigation: '',
      bars: [
        createMeasure([I]),
        createMeasure([V]),
        createMeasure([vi]),
        createMeasure([IV]),
        createMeasure([I]),
        createMeasure([V]),
        createMeasure([ii]),
        createMeasure([V], 'Build'),
      ],
    },
    {
      id: `sec-coro-${Date.now() + 2}`,
      name: 'Coro',
      rehearsalMark: 'C',
      repeatCount: 2,
      repeatBarlines: true,
      dynamic: 'f',
      navigation: 'Fine',
      bars: [
        createMeasure([IV]),
        createMeasure([I]),
        createMeasure([V]),
        createMeasure([vi]),
        createMeasure([IV]),
        createMeasure([I, V]),
        createMeasure([ii], '', '1'),
        createMeasure([I], 'Fermata', '2'),
      ],
    },
  ];
}

/**
 * Automatically parses any ChordPro sheet into structured musical staff sections
 * with rehearsal letters, repeats, dynamics, and measures.
 */
export function buildChartSectionsFromChordPro(
  chordPro: string,
  originalKey: string
): ChartSection[] {
  const parsed = parseChordPro(chordPro, 0, shouldUseFlats(originalKey));
  const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

  const rawGroups: { name: string; chords: string[] }[] = [];
  let current: { name: string; chords: string[] } | null = null;

  for (const line of parsed) {
    if (line.type === 'section') {
      if (current && current.chords.length > 0) {
        rawGroups.push(current);
      }
      current = { name: line.label, chords: [] };
    } else if (line.type === 'lyric' && line.hasChords) {
      if (!current) {
        current = { name: 'Sección A', chords: [] };
      }
      for (const seg of line.segments) {
        if (seg.chord) {
          current.chords.push(seg.chord);
        }
      }
    }
  }

  if (current && current.chords.length > 0) {
    rawGroups.push(current);
  }

  if (rawGroups.length === 0) {
    return buildStarterChartSections(originalKey);
  }

  return rawGroups.map((group, idx) => {
    const lower = group.name.toLowerCase();
    const isIntro = lower.includes('intro') || lower.includes('instrumental');
    const isCoro = lower.includes('coro') || lower.includes('chorus') || lower.includes('estribillo');
    const isPuente = lower.includes('puente') || lower.includes('bridge') || lower.includes('solo');
    const isFinal = lower.includes('final') || lower.includes('outro');

    const bars: ChartMeasure[] = group.chords.slice(0, 16).map((ch, bIdx) => ({
      id: `auto-bar-${idx}-${bIdx}`,
      chords: [ch],
    }));

    // Pad to even multiple of 4 when close for clean 4-bar phrasing
    if (bars.length < 4) {
      while (bars.length < 4) {
        bars.push({
          id: `auto-pad-${idx}-${bars.length}`,
          chords: [bars[bars.length - 1]?.chords[0] ?? originalKey],
        });
      }
    }

    return {
      id: `auto-sec-${idx}`,
      name: group.name,
      rehearsalMark: letters[idx % letters.length],
      repeatCount: isCoro || isIntro ? 2 : 1,
      repeatBarlines: isCoro || isIntro,
      dynamic: isIntro ? 'mp' : isCoro ? 'f' : isPuente ? 'ff' : isFinal ? 'p' : 'mf',
      navigation: isFinal ? 'Fine' : '',
      bars,
    };
  });
}

export function transposeChartSections(
  sections: ChartSection[],
  semitones: number,
  preferFlats: boolean
): ChartSection[] {
  if (semitones === 0) return sections;
  return sections.map((sec) => ({
    ...sec,
    bars: sec.bars.map((bar) => ({
      ...bar,
      chords: bar.chords.map((ch) =>
        ch === '%' || ch.toUpperCase() === 'N.C.' || ch === '-'
          ? ch
          : transposeChord(ch, semitones, preferFlats)
      ),
    })),
  }));
}

/**
 * Generates a standalone printable SVG string (for Fullscreen Modal & Attachment Export)
 * matching the engraved 5-line musical staff notation.
 */
export function buildStaffChartSvgDataUrl(params: {
  title: string;
  artist: string;
  originalKey: string;
  semitones: number;
  forceFlats?: boolean;
  bpm: number;
  timeSignature: TimeSignature;
  sections: ChartSection[];
  paperMode?: boolean;
}): string {
  const {
    title,
    artist,
    originalKey,
    semitones,
    forceFlats,
    bpm,
    timeSignature,
    sections,
    paperMode = true,
  } = params;

  const esc = (s: string) =>
    s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

  const displayKey = transposeKey(originalKey, semitones, forceFlats);
  const preferFlats = forceFlats !== undefined ? forceFlats : shouldUseFlats(displayKey);
  const keyInfo = getKeySignatureInfo(displayKey);
  const slashCount = getSlashCountForTimeSig(timeSignature);
  const [tsTop, tsBottom] = timeSignature.split('/');

  const bg = paperMode ? '#ffffff' : '#09090b';
  const border = paperMode ? '#e2e8f0' : '#27272a';
  const ink = paperMode ? '#0f172a' : '#f4f4f5';
  const muted = paperMode ? '#475569' : '#a1a1aa';
  const staffLine = paperMode ? '#94a3b8' : '#3f3f46';
  const chordColor = paperMode ? '#b45309' : '#fbbf24';
  const sectionBg = paperMode ? '#1e3a8a' : '#2563eb';
  const noteFill = paperMode ? '#1e293b' : '#e4e4e7';
  const slashColor = paperMode ? '#64748b' : '#71717a';

  const width = 920;
  const marginX = 44;
  const staffGap = 9; // distance between two staff lines (5 lines = 36px height)
  const systemHeight = 128;

  let cursorY = 148;
  const markupParts: string[] = [];

  sections.forEach((sec, secIdx) => {
    const isLastSection = secIdx === sections.length - 1;
    // Section header
    markupParts.push(`
      <g>
        <rect x="${marginX}" y="${cursorY - 17}" width="24" height="22" rx="4" fill="${sectionBg}" />
        <text x="${marginX + 12}" y="${cursorY - 2}" text-anchor="middle" font-family="monospace" font-size="13" font-weight="700" fill="#ffffff">${esc(sec.rehearsalMark || 'A')}</text>
        <text x="${marginX + 34}" y="${cursorY - 2}" font-family="sans-serif" font-size="14" font-weight="700" fill="${ink}">${esc(sec.name.toUpperCase())}</text>
        ${sec.dynamic ? `<text x="${marginX + 210}" y="${cursorY - 2}" font-family="serif" font-style="italic" font-size="15" font-weight="700" fill="${chordColor}">${esc(sec.dynamic)}</text>` : ''}
        ${sec.repeatCount > 1 ? `<text x="${width - marginX}" y="${cursorY - 2}" text-anchor="end" font-family="monospace" font-size="12" font-weight="700" fill="${muted}">Repetir x${sec.repeatCount}</text>` : ''}
      </g>
    `);
    cursorY += 16;

    // Split bars into rows of 4 measures
    for (let rowStart = 0; rowStart < sec.bars.length; rowStart += 4) {
      const rowBars = sec.bars.slice(rowStart, rowStart + 4);
      const isFirstSystemOfSong = secIdx === 0 && rowStart === 0;
      const isFirstRowOfSection = rowStart === 0;
      const isLastRowOfSection = rowStart + 4 >= sec.bars.length;

      const staffTop = cursorY + 34;
      const staffBottom = staffTop + staffGap * 4;
      const lineRight = width - marginX;

      // 5 staff lines
      for (let l = 0; l < 5; l++) {
        const ly = staffTop + l * staffGap;
        markupParts.push(
          `<line x1="${marginX}" y1="${ly}" x2="${lineRight}" y2="${ly}" stroke="${staffLine}" stroke-width="1.1" />`
        );
      }

      // Left barline
      markupParts.push(
        `<line x1="${marginX}" y1="${staffTop}" x2="${marginX}" y2="${staffBottom}" stroke="${ink}" stroke-width="1.8" />`
      );

      // Treble Clef
      markupParts.push(
        `<text x="${marginX + 7}" y="${staffBottom - 1}" font-family="serif" font-size="44" fill="${ink}">&#119070;</text>`
      );

      let headerOffset = 40;

      // Key signature accidentals
      if (keyInfo.count > 0) {
        keyInfo.steps.forEach((step, aIdx) => {
          const ay = staffBottom - step * (staffGap / 2) + 4;
          const ax = marginX + headerOffset + aIdx * 9;
          const sym = keyInfo.type === 'sharp' ? '♯' : '♭';
          markupParts.push(
            `<text x="${ax}" y="${ay}" font-family="serif" font-size="15" font-weight="700" fill="${ink}">${sym}</text>`
          );
        });
        headerOffset += keyInfo.count * 9 + 8;
      }

      // Time signature on first system
      if (isFirstSystemOfSong) {
        markupParts.push(
          `<text x="${marginX + headerOffset + 6}" y="${staffTop + staffGap * 1.85}" text-anchor="middle" font-family="serif" font-size="20" font-weight="700" fill="${ink}">${esc(tsTop)}</text>`,
          `<text x="${marginX + headerOffset + 6}" y="${staffTop + staffGap * 3.85}" text-anchor="middle" font-family="serif" font-size="20" font-weight="700" fill="${ink}">${esc(tsBottom)}</text>`
        );
        headerOffset += 26;
      }

      // Start repeat barline
      const barsStartX = marginX + headerOffset + 6;
      if (sec.repeatBarlines && isFirstRowOfSection) {
        markupParts.push(
          `<line x1="${barsStartX}" y1="${staffTop}" x2="${barsStartX}" y2="${staffBottom}" stroke="${ink}" stroke-width="3.2" />`,
          `<line x1="${barsStartX + 5}" y1="${staffTop}" x2="${barsStartX + 5}" y2="${staffBottom}" stroke="${ink}" stroke-width="1.2" />`,
          `<circle cx="${barsStartX + 10}" cy="${staffTop + staffGap * 1.5}" r="2" fill="${ink}" />`,
          `<circle cx="${barsStartX + 10}" cy="${staffTop + staffGap * 2.5}" r="2" fill="${ink}" />`
        );
      }

      const usableWidth = lineRight - (barsStartX + 14);
      const barWidth = usableWidth / 4;

      rowBars.forEach((bar, colIdx) => {
        const bx = barsStartX + 14 + colIdx * barWidth;
        const bEnd = bx + barWidth;
        const isLastBarOfSection = isLastRowOfSection && colIdx === rowBars.length - 1;

        // Volta bracket 1. / 2.
        if (bar.volta === '1' || bar.volta === '2') {
          markupParts.push(
            `<path d="M ${bx + 2} ${staffTop - 22} L ${bx + 2} ${staffTop - 32} L ${bEnd - 4} ${staffTop - 32}" fill="none" stroke="${muted}" stroke-width="1.2" />`,
            `<text x="${bx + 7}" y="${staffTop - 21}" font-family="monospace" font-size="10" font-weight="700" fill="${muted}">${bar.volta}.</text>`
          );
        }

        // Cue below staff
        if (bar.cue) {
          markupParts.push(
            `<text x="${bx + 8}" y="${staffBottom + 20}" font-family="sans-serif" font-style="italic" font-size="11" font-weight="600" fill="${muted}">${esc(bar.cue)}</text>`
          );
        }

        // Chords & Guide Noteheads
        const transposedChords = bar.chords.map((c) =>
          c === '%' || c.toUpperCase() === 'N.C.' || c === '-'
            ? c
            : transposeChord(c, semitones, preferFlats)
        );
        const slotWidth = (barWidth - 16) / transposedChords.length;

        transposedChords.forEach((chord, cIdx) => {
          const cx = bx + 10 + cIdx * slotWidth;
          // Chord symbol above staff
          markupParts.push(
            `<text x="${cx}" y="${staffTop - 10}" font-family="monospace" font-size="15" font-weight="700" fill="${chordColor}">${esc(chord)}</text>`
          );

          // Guide notehead on staff
          const notePos = chordToStaffNote(chord, keyInfo);
          if (!notePos.isRest && chord !== '%') {
            const ny = staffBottom - notePos.step * (staffGap / 2);
            const nx = cx + 10;
            if (notePos.needsLedgerBelow) {
              markupParts.push(
                `<line x1="${nx - 9}" y1="${staffBottom + staffGap}" x2="${nx + 9}" y2="${staffBottom + staffGap}" stroke="${ink}" stroke-width="1.2" />`
              );
            }
            if (notePos.accidental) {
              markupParts.push(
                `<text x="${nx - 14}" y="${ny + 4}" font-family="serif" font-size="13" font-weight="700" fill="${noteFill}">${notePos.accidental}</text>`
              );
            }
            // Half/whole harmonic guide notehead
            markupParts.push(
              `<ellipse cx="${nx}" cy="${ny}" rx="5.2" ry="3.7" transform="rotate(-18 ${nx} ${ny})" fill="none" stroke="${noteFill}" stroke-width="1.8" />`
            );
          }
        });

        // Rhythm slashes on middle staff line
        const slashCountInBar = Math.min(slashCount, 4);
        for (let s = 0; s < slashCountInBar; s++) {
          const sx = bx + 26 + s * ((barWidth - 38) / slashCountInBar);
          const sy = staffTop + staffGap * 2;
          markupParts.push(
            `<line x1="${sx - 3}" y1="${sy + 6}" x2="${sx + 4}" y2="${sy - 6}" stroke="${slashColor}" stroke-width="2.1" stroke-linecap="round" opacity="0.55" />`
          );
        }

        // Right barline
        if (isLastBarOfSection && sec.repeatBarlines) {
          markupParts.push(
            `<circle cx="${bEnd - 11}" cy="${staffTop + staffGap * 1.5}" r="2" fill="${ink}" />`,
            `<circle cx="${bEnd - 11}" cy="${staffTop + staffGap * 2.5}" r="2" fill="${ink}" />`,
            `<line x1="${bEnd - 6}" y1="${staffTop}" x2="${bEnd - 6}" y2="${staffBottom}" stroke="${ink}" stroke-width="1.2" />`,
            `<line x1="${bEnd - 1}" y1="${staffTop}" x2="${bEnd - 1}" y2="${staffBottom}" stroke="${ink}" stroke-width="3.2" />`
          );
        } else if (isLastBarOfSection && isLastSection) {
          markupParts.push(
            `<line x1="${bEnd - 6}" y1="${staffTop}" x2="${bEnd - 6}" y2="${staffBottom}" stroke="${ink}" stroke-width="1.2" />`,
            `<line x1="${bEnd - 1}" y1="${staffTop}" x2="${bEnd - 1}" y2="${staffBottom}" stroke="${ink}" stroke-width="3.5" />`
          );
        } else if (isLastBarOfSection) {
          markupParts.push(
            `<line x1="${bEnd - 5}" y1="${staffTop}" x2="${bEnd - 5}" y2="${staffBottom}" stroke="${ink}" stroke-width="1.2" />`,
            `<line x1="${bEnd - 1}" y1="${staffTop}" x2="${bEnd - 1}" y2="${staffBottom}" stroke="${ink}" stroke-width="1.6" />`
          );
        } else {
          markupParts.push(
            `<line x1="${bEnd}" y1="${staffTop}" x2="${bEnd}" y2="${staffBottom}" stroke="${staffLine}" stroke-width="1.3" />`
          );
        }
      });

      // Section ending navigation (D.S. al Coda, Fine, etc.)
      if (isLastRowOfSection && sec.navigation) {
        markupParts.push(
          `<text x="${lineRight}" y="${staffBottom + 20}" text-anchor="end" font-family="serif" font-style="italic" font-size="12" font-weight="700" fill="${chordColor}">${esc(sec.navigation)}</text>`
        );
      }

      cursorY += systemHeight;
    }

    cursorY += 12;
  });

  const totalHeight = Math.max(540, cursorY + 42);

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${totalHeight}" viewBox="0 0 ${width} ${totalHeight}">
    <rect width="${width}" height="${totalHeight}" fill="${bg}" />
    <rect x="20" y="20" width="${width - 40}" height="${totalHeight - 40}" rx="12" fill="none" stroke="${border}" stroke-width="1.4" />
    <text x="${marginX}" y="68" font-family="sans-serif" font-size="26" font-weight="700" fill="${ink}">${esc(title || 'Sin título')}</text>
    <text x="${marginX}" y="92" font-family="sans-serif" font-size="13" fill="${muted}">${esc(artist || 'Autor desconocido')} · Hoja Musical / Pentagrama</text>
    <rect x="${width - 246}" y="44" width="202" height="58" rx="8" fill="${paperMode ? '#f8fafc' : '#18181b'}" stroke="${border}" stroke-width="1.2" />
    <text x="${width - 230}" y="68" font-family="monospace" font-size="13" font-weight="700" fill="${chordColor}">TONO: ${esc(displayKey)}${semitones !== 0 ? ` (${semitones > 0 ? `+${semitones}` : semitones} st)` : ''}</text>
    <text x="${width - 230}" y="89" font-family="monospace" font-size="12" fill="${muted}">♩ = ${bpm} BPM · ${esc(timeSignature)}</text>
    <line x1="${marginX}" y1="114" x2="${width - marginX}" y2="114" stroke="${border}" stroke-width="1.2" />
    ${markupParts.join('\n')}
    <text x="${marginX}" y="${totalHeight - 32}" font-family="sans-serif" font-size="11" fill="${muted}">CMUSIC · Partitura preliminar de ensayo y escenario</text>
  </svg>`;

  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}
