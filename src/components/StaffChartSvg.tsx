import React from 'react';
import { ChartSection, TimeSignature } from '../types';
import { shouldUseFlats, transposeChord, transposeKey } from '../utils/chords';
import {
  chordToStaffNote,
  getKeySignatureInfo,
  getSlashCountForTimeSig,
} from '../utils/staffNotation';

interface StaffChartSvgProps {
  title: string;
  artist: string;
  originalKey: string;
  semitones: number;
  forceFlats?: boolean;
  bpm: number;
  timeSignature: TimeSignature;
  sections: ChartSection[];
  paperMode: boolean;
  editable?: boolean;
  selectedSectionId?: string | null;
  selectedBarId?: string | null;
  onSelectBar?: (sectionId: string, barId: string) => void;
  onSelectSection?: (sectionId: string) => void;
  /** Synchronized live playback cursor props */
  isPlaybackActive?: boolean;
  isCountIn?: boolean;
  activePlaybackSectionId?: string | null;
  activePlaybackBarId?: string | null;
  /** 0..1 progress inside the currently playing measure */
  activePlaybackProgress?: number;
  onJumpToBar?: (sectionId: string, barId: string) => void;
}

export const StaffChartSvg: React.FC<StaffChartSvgProps> = ({
  title,
  artist,
  originalKey,
  semitones,
  forceFlats,
  bpm,
  timeSignature,
  sections,
  paperMode,
  editable = false,
  selectedSectionId,
  selectedBarId,
  onSelectBar,
  onSelectSection,
  isPlaybackActive = false,
  isCountIn = false,
  activePlaybackSectionId,
  activePlaybackBarId,
  activePlaybackProgress = 0,
  onJumpToBar,
}) => {
  const displayKey = transposeKey(originalKey, semitones, forceFlats);
  const preferFlats = forceFlats !== undefined ? forceFlats : shouldUseFlats(displayKey);
  const keyInfo = getKeySignatureInfo(displayKey);
  const slashCount = getSlashCountForTimeSig(timeSignature);
  const [tsTop, tsBottom] = timeSignature.split('/');

  const palette = paperMode
    ? {
        bg: '#ffffff',
        cardBorder: '#e2e8f0',
        headerBoxBg: '#f8fafc',
        ink: '#0f172a',
        muted: '#475569',
        staffLine: '#94a3b8',
        chord: '#b45309',
        sectionBg: '#1d4ed8',
        noteStroke: '#0f172a',
        slash: '#64748b',
        selectedFill: 'rgba(37, 99, 235, 0.10)',
        selectedStroke: '#2563eb',
        playingFill: 'rgba(16, 185, 129, 0.16)',
        playingStroke: '#059669',
        playhead: '#2563eb',
        activeChord: '#047857',
      }
    : {
        bg: '#09090b',
        cardBorder: '#27272a',
        headerBoxBg: '#18181b',
        ink: '#f4f4f5',
        muted: '#a1a1aa',
        staffLine: '#3f3f46',
        chord: '#fbbf24',
        sectionBg: '#2563eb',
        noteStroke: '#e4e4e7',
        slash: '#71717a',
        selectedFill: 'rgba(59, 130, 246, 0.14)',
        selectedStroke: '#3b82f6',
        playingFill: 'rgba(59, 130, 246, 0.22)',
        playingStroke: '#38bdf8',
        playhead: '#f59e0b',
        activeChord: '#fde68a',
      };

  const width = 920;
  const marginX = 40;
  const staffGap = 9; // 5 lines -> 36px staff height
  const systemHeight = 128;

  interface LayoutSystem {
    section: ChartSection;
    secIdx: number;
    rowStart: number;
    rowBars: ChartSection['bars'];
    isFirstSystemOfSong: boolean;
    isFirstRowOfSection: boolean;
    isLastRowOfSection: boolean;
    isLastSection: boolean;
    headerY?: number;
    systemY: number;
  }

  const systems: LayoutSystem[] = [];
  let cursorY = 142;

  sections.forEach((sec, secIdx) => {
    const isLastSection = secIdx === sections.length - 1;
    const headerY = cursorY;
    cursorY += 16;

    const barsList = sec.bars.length > 0 ? sec.bars : [];
    for (let rowStart = 0; rowStart < barsList.length; rowStart += 4) {
      const rowBars = barsList.slice(rowStart, rowStart + 4);
      systems.push({
        section: sec,
        secIdx,
        rowStart,
        rowBars,
        isFirstSystemOfSong: secIdx === 0 && rowStart === 0,
        isFirstRowOfSection: rowStart === 0,
        isLastRowOfSection: rowStart + 4 >= barsList.length,
        isLastSection,
        headerY: rowStart === 0 ? headerY : undefined,
        systemY: cursorY,
      });
      cursorY += systemHeight;
    }

    if (barsList.length === 0) {
      cursorY += 32;
    }

    cursorY += 12;
  });

  const totalHeight = Math.max(460, cursorY + 34);
  const barsClickable = editable || Boolean(onJumpToBar);

  return (
    <div className="w-full overflow-x-auto rounded-2xl border border-zinc-800/90 bg-[#09090b]">
      <svg
        viewBox={`0 0 ${width} ${totalHeight}`}
        className="w-full min-w-[680px] h-auto block select-none"
        role="img"
        aria-label={`Pentagrama musical de ${title || 'canción'} en tonalidad ${displayKey}`}
      >
        {/* Sheet background */}
        <rect width={width} height={totalHeight} fill={palette.bg} />
        <rect
          x={16}
          y={16}
          width={width - 32}
          height={totalHeight - 32}
          rx={12}
          fill="none"
          stroke={palette.cardBorder}
          strokeWidth={1.2}
        />

        {/* Header: Title, Artist, Key, Tempo, Time Sig */}
        <text
          x={marginX}
          y={62}
          fontFamily="Plus Jakarta Sans, sans-serif"
          fontSize={24}
          fontWeight={700}
          fill={palette.ink}
        >
          {title || 'Nueva Canción (Hoja Preliminar)'}
        </text>
        <text
          x={marginX}
          y={85}
          fontFamily="Plus Jakarta Sans, sans-serif"
          fontSize={13}
          fill={palette.muted}
        >
          {artist || 'Autor / Arreglo'} · Pentagrama Armónico y Estructura de Ensayo
        </text>

        <rect
          x={width - 246}
          y={38}
          width={206}
          height={56}
          rx={8}
          fill={palette.headerBoxBg}
          stroke={palette.cardBorder}
          strokeWidth={1.1}
        />
        <text
          x={width - 232}
          y={61}
          fontFamily="JetBrains Mono, monospace"
          fontSize={13}
          fontWeight={700}
          fill={palette.chord}
        >
          TONO: {displayKey}
          {semitones !== 0 ? ` (${semitones > 0 ? `+${semitones}` : semitones} st)` : ''}
        </text>
        <text
          x={width - 232}
          y={82}
          fontFamily="JetBrains Mono, monospace"
          fontSize={12}
          fill={palette.muted}
        >
          ♩ = {bpm} BPM · {timeSignature}
        </text>

        <line
          x1={marginX}
          y1={108}
          x2={width - marginX}
          y2={108}
          stroke={palette.cardBorder}
          strokeWidth={1.1}
        />

        {/* Musical Systems */}
        {systems.map((sys) => {
          const {
            section,
            rowStart,
            rowBars,
            isFirstSystemOfSong,
            isFirstRowOfSection,
            isLastRowOfSection,
            isLastSection,
            headerY,
            systemY,
          } = sys;

          const staffTop = systemY + 34;
          const staffBottom = staffTop + staffGap * 4;
          const lineRight = width - marginX;
          const isSecSelected = editable && selectedSectionId === section.id;
          const isSecPlaying =
            isPlaybackActive && activePlaybackSectionId === section.id;
          const systemContainsActiveBar =
            isPlaybackActive &&
            rowBars.some((b) => b.id === activePlaybackBarId);

          let headerOffset = 40;
          const keySigStartX = marginX + headerOffset;
          if (keyInfo.count > 0) {
            headerOffset += keyInfo.count * 9 + 8;
          }

          const timeSigX = marginX + headerOffset + 6;
          if (isFirstSystemOfSong) {
            headerOffset += 26;
          }

          const barsStartX = marginX + headerOffset + 6;
          const usableWidth = lineRight - (barsStartX + 14);
          const barWidth = usableWidth / 4;

          return (
            <g
              key={`${section.id}-row-${rowStart}`}
              data-active-system={systemContainsActiveBar ? 'true' : undefined}
            >
              {/* Section Rehearsal Mark & Metadata */}
              {headerY !== undefined && (
                <g
                  onClick={() => editable && onSelectSection?.(section.id)}
                  className={editable ? 'cursor-pointer' : undefined}
                >
                  <rect
                    x={marginX}
                    y={headerY - 17}
                    width={24}
                    height={22}
                    rx={4}
                    fill={
                      isSecPlaying
                        ? '#10b981'
                        : isSecSelected
                          ? '#f59e0b'
                          : palette.sectionBg
                    }
                  />
                  <text
                    x={marginX + 12}
                    y={headerY - 2}
                    textAnchor="middle"
                    fontFamily="JetBrains Mono, monospace"
                    fontSize={13}
                    fontWeight={700}
                    fill={isSecSelected || isSecPlaying ? '#09090b' : '#ffffff'}
                  >
                    {section.rehearsalMark || 'A'}
                  </text>
                  <text
                    x={marginX + 34}
                    y={headerY - 2}
                    fontFamily="Plus Jakarta Sans, sans-serif"
                    fontSize={14}
                    fontWeight={700}
                    fill={isSecPlaying ? palette.playhead : palette.ink}
                  >
                    {section.name.toUpperCase()}
                  </text>
                  {section.dynamic && (
                    <text
                      x={marginX + 210}
                      y={headerY - 2}
                      fontFamily="Georgia, serif"
                      fontStyle="italic"
                      fontSize={15}
                      fontWeight={700}
                      fill={palette.chord}
                    >
                      {section.dynamic}
                    </text>
                  )}
                  {section.repeatCount > 1 && (
                    <text
                      x={lineRight}
                      y={headerY - 2}
                      textAnchor="end"
                      fontFamily="JetBrains Mono, monospace"
                      fontSize={12}
                      fontWeight={700}
                      fill={palette.muted}
                    >
                      Repetir x{section.repeatCount}
                    </text>
                  )}
                </g>
              )}

              {/* 5-Line Musical Staff */}
              {[0, 1, 2, 3, 4].map((lineIdx) => (
                <line
                  key={lineIdx}
                  x1={marginX}
                  y1={staffTop + lineIdx * staffGap}
                  x2={lineRight}
                  y2={staffTop + lineIdx * staffGap}
                  stroke={palette.staffLine}
                  strokeWidth={1.1}
                />
              ))}

              {/* Left Staff Barline */}
              <line
                x1={marginX}
                y1={staffTop}
                x2={marginX}
                y2={staffBottom}
                stroke={palette.ink}
                strokeWidth={1.8}
              />

              {/* Treble Clef (Clave de Sol) */}
              <text
                x={marginX + 6}
                y={staffBottom - 1}
                fontFamily="serif"
                fontSize={44}
                fill={palette.ink}
              >
                𝄞
              </text>

              {/* Key Signature Sharps or Flats */}
              {keyInfo.count > 0 &&
                keyInfo.steps.map((step, aIdx) => {
                  const ay = staffBottom - step * (staffGap / 2) + 4;
                  const ax = keySigStartX + aIdx * 9;
                  return (
                    <text
                      key={aIdx}
                      x={ax}
                      y={ay}
                      fontFamily="serif"
                      fontSize={15}
                      fontWeight={700}
                      fill={palette.ink}
                    >
                      {keyInfo.type === 'sharp' ? '♯' : '♭'}
                    </text>
                  );
                })}

              {/* Time Signature on First System */}
              {isFirstSystemOfSong && (
                <g>
                  <text
                    x={timeSigX}
                    y={staffTop + staffGap * 1.85}
                    textAnchor="middle"
                    fontFamily="Georgia, serif"
                    fontSize={20}
                    fontWeight={700}
                    fill={palette.ink}
                  >
                    {tsTop}
                  </text>
                  <text
                    x={timeSigX}
                    y={staffTop + staffGap * 3.85}
                    textAnchor="middle"
                    fontFamily="Georgia, serif"
                    fontSize={20}
                    fontWeight={700}
                    fill={palette.ink}
                  >
                    {tsBottom}
                  </text>
                </g>
              )}

              {/* Start Repeat Barline |: */}
              {section.repeatBarlines && isFirstRowOfSection && (
                <g>
                  <line
                    x1={barsStartX}
                    y1={staffTop}
                    x2={barsStartX}
                    y2={staffBottom}
                    stroke={palette.ink}
                    strokeWidth={3.2}
                  />
                  <line
                    x1={barsStartX + 5}
                    y1={staffTop}
                    x2={barsStartX + 5}
                    y2={staffBottom}
                    stroke={palette.ink}
                    strokeWidth={1.2}
                  />
                  <circle cx={barsStartX + 10} cy={staffTop + staffGap * 1.5} r={2} fill={palette.ink} />
                  <circle cx={barsStartX + 10} cy={staffTop + staffGap * 2.5} r={2} fill={palette.ink} />
                </g>
              )}

              {/* Measures (Bars) */}
              {rowBars.map((bar, colIdx) => {
                const bx = barsStartX + 14 + colIdx * barWidth;
                const bEnd = bx + barWidth;
                const isLastBarOfSection = isLastRowOfSection && colIdx === rowBars.length - 1;
                const isSelected = editable && selectedBarId === bar.id;
                const isBarPlaying =
                  isPlaybackActive && activePlaybackBarId === bar.id;
                const barNum = rowStart + colIdx + 1;

                const transposedChords = bar.chords.map((c) =>
                  c === '%' || c.toUpperCase() === 'N.C.' || c === '-'
                    ? c
                    : transposeChord(c, semitones, preferFlats)
                );
                const slotWidth = (barWidth - 14) / Math.max(1, transposedChords.length);
                const slashesInBar = Math.min(slashCount, 4);
                const playheadX =
                  bx + Math.max(2, Math.min(barWidth - 2, activePlaybackProgress * barWidth));

                return (
                  <g
                    key={bar.id}
                    onClick={() => {
                      if (isPlaybackActive && onJumpToBar) {
                        onJumpToBar(section.id, bar.id);
                      } else if (editable && onSelectBar) {
                        onSelectBar(section.id, bar.id);
                      } else if (onJumpToBar) {
                        onJumpToBar(section.id, bar.id);
                      }
                    }}
                    className={barsClickable ? 'cursor-pointer' : undefined}
                  >
                    {/* Interactive Hitbox & Selection / Active Playback Highlight */}
                    <rect
                      x={bx + 1}
                      y={staffTop - 28}
                      width={barWidth - 2}
                      height={staffGap * 4 + 54}
                      rx={6}
                      fill={
                        isBarPlaying
                          ? palette.playingFill
                          : isSelected
                            ? palette.selectedFill
                            : 'transparent'
                      }
                      stroke={
                        isBarPlaying
                          ? palette.playingStroke
                          : isSelected
                            ? palette.selectedStroke
                            : 'none'
                      }
                      strokeWidth={isBarPlaying ? 1.8 : isSelected ? 1.3 : 0}
                    />

                    {/* Sweeping Live Playhead Line inside Active Measure */}
                    {isBarPlaying && !isCountIn && (
                      <g>
                        <line
                          x1={playheadX}
                          y1={staffTop - 26}
                          x2={playheadX}
                          y2={staffBottom + 22}
                          stroke={palette.playhead}
                          strokeWidth={2.4}
                          strokeLinecap="round"
                        />
                        <circle
                          cx={playheadX}
                          cy={staffTop - 26}
                          r={3.5}
                          fill={palette.playhead}
                        />
                      </g>
                    )}

                    {/* Measure number */}
                    <text
                      x={bEnd - 6}
                      y={staffTop - 17}
                      textAnchor="end"
                      fontFamily="JetBrains Mono, monospace"
                      fontSize={9}
                      fill={isBarPlaying ? palette.playhead : palette.muted}
                      fontWeight={isBarPlaying ? 700 : 400}
                      opacity={isBarPlaying ? 1 : 0.65}
                    >
                      {barNum}
                    </text>

                    {/* Volta bracket 1. / 2. */}
                    {(bar.volta === '1' || bar.volta === '2') && (
                      <g>
                        <path
                          d={`M ${bx + 2} ${staffTop - 20} L ${bx + 2} ${staffTop - 30} L ${bEnd - 4} ${staffTop - 30}`}
                          fill="none"
                          stroke={palette.muted}
                          strokeWidth={1.2}
                        />
                        <text
                          x={bx + 7}
                          y={staffTop - 20}
                          fontFamily="JetBrains Mono, monospace"
                          fontSize={10}
                          fontWeight={700}
                          fill={palette.muted}
                        >
                          {bar.volta}.
                        </text>
                      </g>
                    )}

                    {/* Chords & Staff Guide Noteheads */}
                    {transposedChords.map((chord, cIdx) => {
                      const cx = bx + 9 + cIdx * slotWidth;
                      const notePos = chordToStaffNote(chord, keyInfo);
                      const ny = staffBottom - notePos.step * (staffGap / 2);
                      const nx = cx + 10;

                      return (
                        <g key={`${bar.id}-c-${cIdx}`}>
                          <text
                            x={cx}
                            y={staffTop - 9}
                            fontFamily="JetBrains Mono, monospace"
                            fontSize={transposedChords.length >= 3 ? 12.5 : 15}
                            fontWeight={700}
                            fill={isBarPlaying ? palette.activeChord : palette.chord}
                          >
                            {chord}
                          </text>

                          {!notePos.isRest && chord !== '%' && (
                            <g>
                              {notePos.needsLedgerBelow && (
                                <line
                                  x1={nx - 9}
                                  y1={staffBottom + staffGap}
                                  x2={nx + 9}
                                  y2={staffBottom + staffGap}
                                  stroke={palette.ink}
                                  strokeWidth={1.2}
                                />
                              )}
                              {notePos.accidental && (
                                <text
                                  x={nx - 13}
                                  y={ny + 4}
                                  fontFamily="serif"
                                  fontSize={13}
                                  fontWeight={700}
                                  fill={palette.noteStroke}
                                >
                                  {notePos.accidental}
                                </text>
                              )}
                              <ellipse
                                cx={nx}
                                cy={ny}
                                rx={5.1}
                                ry={3.6}
                                transform={`rotate(-18 ${nx} ${ny})`}
                                fill={isBarPlaying ? palette.playhead : 'none'}
                                stroke={isBarPlaying ? palette.playhead : palette.noteStroke}
                                strokeWidth={1.8}
                              />
                            </g>
                          )}

                          {/* Repeat bar sign % */}
                          {chord === '%' && (
                            <g opacity={0.85}>
                              <line
                                x1={bx + barWidth / 2 - 7}
                                y1={staffTop + staffGap * 3}
                                x2={bx + barWidth / 2 + 7}
                                y2={staffTop + staffGap}
                                stroke={palette.ink}
                                strokeWidth={2.2}
                              />
                              <circle
                                cx={bx + barWidth / 2 - 6}
                                cy={staffTop + staffGap * 1.4}
                                r={2}
                                fill={palette.ink}
                              />
                              <circle
                                cx={bx + barWidth / 2 + 6}
                                cy={staffTop + staffGap * 2.6}
                                r={2}
                                fill={palette.ink}
                              />
                            </g>
                          )}
                        </g>
                      );
                    })}

                    {/* Rhythm Slashes */}
                    {transposedChords[0] !== '%' &&
                      Array.from({ length: slashesInBar }).map((_, sIdx) => {
                        const sx = bx + 26 + sIdx * ((barWidth - 38) / slashesInBar);
                        const sy = staffTop + staffGap * 2;
                        return (
                          <line
                            key={sIdx}
                            x1={sx - 3}
                            y1={sy + 6}
                            x2={sx + 4}
                            y2={sy - 6}
                            stroke={isBarPlaying ? palette.playingStroke : palette.slash}
                            strokeWidth={2.1}
                            strokeLinecap="round"
                            opacity={isBarPlaying ? 0.8 : 0.5}
                          />
                        );
                      })}

                    {/* Performance Cue below staff */}
                    {bar.cue && (
                      <text
                        x={bx + 8}
                        y={staffBottom + 20}
                        fontFamily="Plus Jakarta Sans, sans-serif"
                        fontStyle="italic"
                        fontSize={11}
                        fontWeight={600}
                        fill={palette.muted}
                      >
                        {bar.cue}
                      </text>
                    )}

                    {/* Right Barline */}
                    {isLastBarOfSection && section.repeatBarlines ? (
                      <g>
                        <circle cx={bEnd - 11} cy={staffTop + staffGap * 1.5} r={2} fill={palette.ink} />
                        <circle cx={bEnd - 11} cy={staffTop + staffGap * 2.5} r={2} fill={palette.ink} />
                        <line
                          x1={bEnd - 6}
                          y1={staffTop}
                          x2={bEnd - 6}
                          y2={staffBottom}
                          stroke={palette.ink}
                          strokeWidth={1.2}
                        />
                        <line
                          x1={bEnd - 1}
                          y1={staffTop}
                          x2={bEnd - 1}
                          y2={staffBottom}
                          stroke={palette.ink}
                          strokeWidth={3.2}
                        />
                      </g>
                    ) : isLastBarOfSection && isLastSection ? (
                      <g>
                        <line
                          x1={bEnd - 6}
                          y1={staffTop}
                          x2={bEnd - 6}
                          y2={staffBottom}
                          stroke={palette.ink}
                          strokeWidth={1.2}
                        />
                        <line
                          x1={bEnd - 1}
                          y1={staffTop}
                          x2={bEnd - 1}
                          y2={staffBottom}
                          stroke={palette.ink}
                          strokeWidth={3.5}
                        />
                      </g>
                    ) : isLastBarOfSection ? (
                      <g>
                        <line
                          x1={bEnd - 5}
                          y1={staffTop}
                          x2={bEnd - 5}
                          y2={staffBottom}
                          stroke={palette.ink}
                          strokeWidth={1.2}
                        />
                        <line
                          x1={bEnd - 1}
                          y1={staffTop}
                          x2={bEnd - 1}
                          y2={staffBottom}
                          stroke={palette.ink}
                          strokeWidth={1.6}
                        />
                      </g>
                    ) : (
                      <line
                        x1={bEnd}
                        y1={staffTop}
                        x2={bEnd}
                        y2={staffBottom}
                        stroke={palette.staffLine}
                        strokeWidth={1.3}
                      />
                    )}
                  </g>
                );
              })}

              {/* Section Navigation (D.S. al Coda, Fine, etc.) */}
              {isLastRowOfSection && section.navigation && (
                <text
                  x={lineRight}
                  y={staffBottom + 20}
                  textAnchor="end"
                  fontFamily="Georgia, serif"
                  fontStyle="italic"
                  fontSize={12}
                  fontWeight={700}
                  fill={palette.chord}
                >
                  {section.navigation}
                </text>
              )}
            </g>
          );
        })}

        {/* Footer */}
        <text
          x={marginX}
          y={totalHeight - 26}
          fontFamily="Plus Jakarta Sans, sans-serif"
          fontSize={10.5}
          fill={palette.muted}
        >
          CMUSIC ·{' '}
          {isPlaybackActive
            ? 'Haz clic en cualquier compás para saltar la reproducción a ese punto'
            : editable
              ? 'Haz clic en cualquier compás del pentagrama para editar sus acordes y marcas'
              : 'Presiona Reproducir Chart para seguir el pentagrama en vivo con audio'}
        </text>
      </svg>
    </div>
  );
};
