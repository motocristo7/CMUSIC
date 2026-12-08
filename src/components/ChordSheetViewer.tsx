import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDownToLine, Minus, Pause, Play, Plus, RotateCcw } from 'lucide-react';
import {
  formatSemitoneOffset,
  parseChordPro,
  shouldUseFlats,
  transposeKey,
} from '../utils/chords';

interface ChordSheetViewerProps {
  chordPro: string;
  originalKey: string;
  /** Initial semitone offset (e.g., when launched from a setlist with a different Event Key) */
  initialSemitones?: number;
  /** Controlled semitone offset if parent wants to sync with Live Mode */
  semitones?: number;
  onSemitonesChange?: (next: number) => void;
  /** Larger typography & extra contrast for Live Stage View */
  stageMode?: boolean;
  /** Optional external scroll container ref; if omitted, uses an internal scrollable frame */
  scrollContainerRef?: React.RefObject<HTMLDivElement | null>;
}

export const ChordSheetViewer: React.FC<ChordSheetViewerProps> = ({
  chordPro,
  originalKey,
  initialSemitones = 0,
  semitones: controlledSemitones,
  onSemitonesChange,
  stageMode = false,
  scrollContainerRef,
}) => {
  const [internalSemitones, setInternalSemitones] = useState(initialSemitones);
  const [enharmonicMode, setEnharmonicMode] = useState<'auto' | 'sharp' | 'flat'>('auto');
  const [fontScale, setFontScale] = useState<number>(stageMode ? 1.25 : 1);
  const [isAutoScrolling, setIsAutoScrolling] = useState(false);
  const [scrollSpeed, setScrollSpeed] = useState(28); // px per second
  const internalScrollRef = useRef<HTMLDivElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const lastFrameRef = useRef<number>(0);
  const scrollRemainderRef = useRef<number>(0);

  useEffect(() => {
    setInternalSemitones(initialSemitones);
  }, [initialSemitones, chordPro]);

  const semitones = controlledSemitones !== undefined ? controlledSemitones : internalSemitones;
  const setSemitones = (next: number) => {
    const wrapped = next > 6 ? next - 12 : next < -6 ? next + 12 : next;
    if (onSemitonesChange) {
      onSemitonesChange(wrapped);
    } else {
      setInternalSemitones(wrapped);
    }
  };

  const forceFlats = enharmonicMode === 'flat' ? true : enharmonicMode === 'sharp' ? false : undefined;
  const currentKey = useMemo(
    () => transposeKey(originalKey, semitones, forceFlats),
    [originalKey, semitones, forceFlats]
  );

  const preferFlats =
    enharmonicMode === 'flat'
      ? true
      : enharmonicMode === 'sharp'
        ? false
        : shouldUseFlats(currentKey);

  const parsedLines = useMemo(
    () => parseChordPro(chordPro, semitones, preferFlats),
    [chordPro, semitones, preferFlats]
  );

  // Smooth requestAnimationFrame Auto-Scroll
  useEffect(() => {
    if (!isAutoScrolling) {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      return;
    }

    lastFrameRef.current = performance.now();
    scrollRemainderRef.current = 0;

    const step = (now: number) => {
      const dt = (now - lastFrameRef.current) / 1000;
      lastFrameRef.current = now;
      const target = scrollContainerRef?.current ?? internalScrollRef.current;

      if (target) {
        const delta = scrollSpeed * dt + scrollRemainderRef.current;
        const wholePx = Math.floor(delta);
        scrollRemainderRef.current = delta - wholePx;

        if (wholePx > 0) {
          target.scrollTop += wholePx;
        }

        if (target.scrollTop + target.clientHeight >= target.scrollHeight - 2) {
          setIsAutoScrolling(false);
          return;
        }
      }

      rafRef.current = requestAnimationFrame(step);
    };

    rafRef.current = requestAnimationFrame(step);
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, [isAutoScrolling, scrollSpeed, scrollContainerRef]);

  const lyricFontPx = Math.round(16 * fontScale);
  const chordFontPx = Math.round(14 * fontScale);

  return (
    <div className="flex flex-col gap-3">
      {/* Toolbar: Transpose + Auto-Scroll + Text Size */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-800/90 bg-[#18181b] px-3.5 py-2.5">
        {/* Transposer Controls */}
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-zinc-400">Tonalidad</span>
          <div className="flex items-center rounded-lg border border-zinc-800 bg-[#09090b] p-0.5">
            <button
              type="button"
              onClick={() => setSemitones(semitones - 1)}
              className="flex h-8 min-w-[36px] items-center justify-center rounded-md px-2 font-mono text-xs font-semibold text-zinc-200 hover:bg-zinc-800 active:scale-95 transition"
              title="Bajar 1 semitono"
            >
              -1
            </button>
            <div className="flex items-center gap-1.5 px-3 font-mono tabular-nums">
              <span className="text-sm font-bold text-amber-400">{currentKey}</span>
              {semitones !== 0 && (
                <span className="text-[11px] text-zinc-400">
                  ({formatSemitoneOffset(semitones)})
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={() => setSemitones(semitones + 1)}
              className="flex h-8 min-w-[36px] items-center justify-center rounded-md px-2 font-mono text-xs font-semibold text-zinc-200 hover:bg-zinc-800 active:scale-95 transition"
              title="Subir 1 semitono"
            >
              +1
            </button>
          </div>

          {semitones !== 0 && (
            <button
              type="button"
              onClick={() => setSemitones(0)}
              className="flex h-8 items-center gap-1 rounded-lg border border-zinc-800 px-2.5 text-xs text-zinc-300 hover:border-zinc-700 hover:text-white transition whitespace-nowrap"
              title="Volver a tonalidad original"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Original ({originalKey})</span>
            </button>
          )}

          <button
            type="button"
            onClick={() =>
              setEnharmonicMode((m) => (m === 'auto' ? 'flat' : m === 'flat' ? 'sharp' : 'auto'))
            }
            className="h-8 rounded-lg border border-zinc-800 px-2.5 font-mono text-xs text-zinc-400 hover:border-zinc-700 hover:text-zinc-200 transition whitespace-nowrap"
            title="Cambiar notación sostenidos/bemoles"
          >
            {enharmonicMode === 'auto' ? 'Auto #/b' : enharmonicMode === 'flat' ? 'Bemoles (b)' : 'Sostenidos (#)'}
          </button>
        </div>

        {/* Auto-Scroll & Font Size */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-2 rounded-lg border border-zinc-800 bg-[#09090b] px-2 py-1">
            <button
              type="button"
              onClick={() => setIsAutoScrolling((v) => !v)}
              className={`flex h-7 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition whitespace-nowrap ${
                isAutoScrolling
                  ? 'bg-blue-600 text-white hover:bg-blue-500'
                  : 'text-zinc-200 hover:bg-zinc-800'
              }`}
            >
              {isAutoScrolling ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              <span>Auto-Scroll</span>
            </button>
            <ArrowDownToLine className="w-3.5 h-3.5 text-zinc-500 hidden sm:block" />
            <input
              type="range"
              min={10}
              max={90}
              step={2}
              value={scrollSpeed}
              onChange={(e) => setScrollSpeed(Number(e.target.value))}
              aria-label="Velocidad de desplazamiento automático"
              className="stage-slider w-20 sm:w-24"
            />
            <span className="font-mono text-[11px] tabular-nums text-zinc-400 w-9 text-right">
              {(scrollSpeed / 28).toFixed(1)}x
            </span>
          </div>

          <div className="flex items-center rounded-lg border border-zinc-800 bg-[#09090b] p-0.5">
            <button
              type="button"
              onClick={() => setFontScale((s) => Math.max(0.8, Number((s - 0.1).toFixed(2))))}
              className="flex h-8 w-8 items-center justify-center rounded-md text-zinc-300 hover:bg-zinc-800 hover:text-white"
              aria-label="Reducir tamaño de letra"
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
            <span className="px-1.5 font-mono text-xs tabular-nums text-zinc-400">
              {Math.round(fontScale * 100)}%
            </span>
            <button
              type="button"
              onClick={() => setFontScale((s) => Math.min(1.8, Number((s + 0.1).toFixed(2))))}
              className="flex h-8 w-8 items-center justify-center rounded-md text-zinc-300 hover:bg-zinc-800 hover:text-white"
              aria-label="Aumentar tamaño de letra"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* ChordPro Rendered Body */}
      <div
        ref={scrollContainerRef ? undefined : internalScrollRef}
        className={`rounded-xl border border-zinc-800/80 bg-[#0d0d10] ${
          stageMode
            ? 'px-6 py-6 sm:px-10 sm:py-8'
            : 'max-h-[60vh] overflow-y-auto px-5 py-5 sm:px-7 sm:py-6'
        }`}
      >
        <div className="space-y-2.5 leading-relaxed">
          {parsedLines.map((line, lineIdx) => {
            if (line.type === 'empty') {
              return <div key={lineIdx} className="h-3" />;
            }

            if (line.type === 'section') {
              return (
                <div
                  key={lineIdx}
                  className="pt-4 first:pt-0 pb-1 border-b border-zinc-800/70"
                >
                  <span className="font-mono text-xs font-semibold tracking-wider text-blue-400 uppercase">
                    {line.label}
                  </span>
                </div>
              );
            }

            if (line.type === 'comment') {
              return (
                <p
                  key={lineIdx}
                  className="pt-1 text-xs italic text-zinc-400"
                >
                  Nota: {line.text}
                </p>
              );
            }

            if (line.type === 'chords_only') {
              return (
                <div
                  key={lineIdx}
                  className="flex flex-wrap items-center gap-x-5 gap-y-1.5 pt-1 font-mono font-bold text-amber-400 select-none"
                  style={{ fontSize: `${lyricFontPx}px` }}
                >
                  {line.chords.map((chord, cIdx) => (
                    <span key={cIdx}>{chord}</span>
                  ))}
                </div>
              );
            }

            if (!line.hasChords) {
              return (
                <div
                  key={lineIdx}
                  className="font-mono text-zinc-100 leading-snug whitespace-pre-wrap"
                  style={{ fontSize: `${lyricFontPx}px` }}
                >
                  {line.wordBlocks.map((b) => b.word).join('')}
                </div>
              );
            }

            return (
              <div
                key={lineIdx}
                className="flex flex-wrap items-end gap-y-2.5 pt-0.5"
                style={{ fontSize: `${lyricFontPx}px` }}
              >
                {line.wordBlocks.map((block, bIdx) => (
                  <span
                    key={bIdx}
                    className="inline-flex flex-col items-start"
                  >
                    <span
                      className="font-mono font-bold text-amber-400 leading-tight select-none whitespace-pre pr-1"
                      style={{
                        fontSize: `${lyricFontPx}px`,
                        minHeight: `${chordFontPx + 6}px`,
                      }}
                    >
                      {block.chordLine || '\u00A0'}
                    </span>
                    <span className="font-mono text-zinc-100 leading-snug whitespace-pre">
                      {block.word}
                    </span>
                  </span>
                ))}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
