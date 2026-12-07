import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Copy,
  Download,
  FilePlus2,
  Loader2,
  Maximize2,
  Minus,
  Moon,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Repeat,
  RotateCcw,
  Save,
  Square,
  Sun,
  Trash2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  buildChartPlaybackPlan,
  findActiveChartPosition,
  synthesizeChartAudioBuffer,
} from '../audio/chartAudioEngine';
import { downloadBlobAsFile, encodeAudioBufferToMp3Blob } from '../audio/mp3Encoder';
import { useApp } from '../context/AppContext';
import {
  ChartDynamic,
  ChartNavigation,
  ChartSection,
  Song,
  SongAudioTrack,
  TimeSignature,
} from '../types';
import {
  formatSemitoneOffset,
  noteToSemitone,
  shouldUseFlats,
  transposeChord,
  transposeKey,
} from '../utils/chords';
import {
  buildChartSectionsFromChordPro,
  buildStaffChartSvgDataUrl,
  buildStarterChartSections,
  createMeasure,
  transposeChartSections,
} from '../utils/staffNotation';
import { StaffChartSvg } from './StaffChartSvg';

interface StaffChartBuilderProps {
  song?: Song | null;
  title: string;
  artist: string;
  originalKey: string;
  bpm: number;
  timeSignature: TimeSignature;
  chordPro?: string;
  sections: ChartSection[];
  editable: boolean;
  onChangeSections?: (next: ChartSection[]) => void;
  onApplyTransposedKey?: (newKey: string, transposedSections: ChartSection[]) => void;
  onOpenFullscreen?: (svgDataUrl: string, label: string) => void;
  onSaveAsAttachment?: (svgDataUrl: string, label: string) => Promise<void>;
}

const SECTION_PRESETS = ['Intro', 'Verso', 'Pre-Coro', 'Coro', 'Puente', 'Solo', 'Instrumental', 'Final'];
const CUE_PRESETS = ['', 'Break', 'Tacet', 'Fermata', 'Build', 'Cresc.', 'Rit.', 'Hit'];
const DYNAMICS: ChartDynamic[] = ['', 'pp', 'p', 'mp', 'mf', 'f', 'ff'];
const NAVIGATIONS: ChartNavigation[] = ['', 'D.S. al Coda', 'D.C. al Fine', 'To Coda', 'Fine'];

function formatSec(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export const StaffChartBuilder: React.FC<StaffChartBuilderProps> = ({
  song = null,
  title,
  artist,
  originalKey,
  bpm,
  timeSignature,
  chordPro,
  sections,
  editable,
  onChangeSections,
  onApplyTransposedKey,
  onOpenFullscreen,
  onSaveAsAttachment,
}) => {
  const {
    audioState,
    activeAudioTrack,
    loadCustomAudioBuffer,
    toggleAudioPlay,
    seekAudio,
    setPitchSemitones,
  } = useApp();

  const [semitones, setSemitones] = useState(0);
  const [preferFlatsMode, setPreferFlatsMode] = useState<'auto' | 'sharp' | 'flat'>('auto');
  const [paperMode, setPaperMode] = useState(false);
  const [selectedSectionId, setSelectedSectionId] = useState<string | null>(
    sections[0]?.id ?? null
  );
  const [selectedBarId, setSelectedBarId] = useState<string | null>(
    sections[0]?.bars[0]?.id ?? null
  );
  const [savedToast, setSavedToast] = useState(false);

  // Synchronized Chart Playback & MP3 Export States
  const [includeClick, setIncludeClick] = useState(false);
  const [includeCountIn, setIncludeCountIn] = useState(true);
  const [autoFollow, setAutoFollow] = useState(true);
  const [synthesizingPlayback, setSynthesizingPlayback] = useState(false);
  const [mp3ExportProgress, setMp3ExportProgress] = useState<number | null>(null);
  const [mp3Error, setMp3Error] = useState<string | null>(null);

  const chartWrapperRef = useRef<HTMLDivElement | null>(null);
  const bufferCacheRef = useRef<{ signature: string; buffer: AudioBuffer } | null>(null);
  const lastScrolledBarRef = useRef<string | null>(null);

  // Keep selection valid when sections change
  useEffect(() => {
    if (sections.length === 0) {
      setSelectedSectionId(null);
      setSelectedBarId(null);
      return;
    }
    const secExists = sections.find((s) => s.id === selectedSectionId) ?? sections[0];
    if (secExists.id !== selectedSectionId) {
      setSelectedSectionId(secExists.id);
    }
    const barExists =
      secExists.bars.find((b) => b.id === selectedBarId) ?? secExists.bars[0] ?? null;
    if ((barExists?.id ?? null) !== selectedBarId) {
      setSelectedBarId(barExists?.id ?? null);
    }
  }, [sections, selectedSectionId, selectedBarId]);

  const forceFlats =
    preferFlatsMode === 'auto' ? undefined : preferFlatsMode === 'flat';
  const displayKey = transposeKey(originalKey, semitones, forceFlats);
  const effectivePreferFlats =
    forceFlats !== undefined ? forceFlats : shouldUseFlats(displayKey);

  // Exact Chart Playback Plan
  const playbackPlan = useMemo(
    () =>
      buildChartPlaybackPlan({
        sections,
        originalKey,
        semitones,
        forceFlats,
        bpm,
        timeSignature,
        includeCountIn,
      }),
    [sections, originalKey, semitones, forceFlats, bpm, timeSignature, includeCountIn]
  );

  // Signature uniquely identifying the current chart arrangement audio
  const chartSignature = useMemo(
    () =>
      JSON.stringify({
        id: song?.id ?? title,
        key: displayKey,
        bpm,
        ts: timeSignature,
        click: includeClick,
        countIn: includeCountIn,
        sections: sections.map((s) => ({
          id: s.id,
          r: s.repeatCount,
          d: s.dynamic,
          bars: s.bars.map((b) => [b.chords, b.cue, b.volta]),
        })),
      }),
    [song?.id, title, displayKey, bpm, timeSignature, includeClick, includeCountIn, sections]
  );

  const chartTrackId = `chart-sync-${song?.id ?? 'draft'}`;
  const isThisChartLoaded = activeAudioTrack?.id === chartTrackId && audioState.isLoaded;
  const isThisChartPlaying = isThisChartLoaded && audioState.isPlaying;

  // Compute live measure, beat, and continuous cursor progress when this chart is active
  const activePos = useMemo(() => {
    if (!isThisChartLoaded) return null;
    return findActiveChartPosition(playbackPlan, audioState.currentTime);
  }, [isThisChartLoaded, playbackPlan, audioState.currentTime]);

  // Auto-scroll smoothly to keep the active musical system in view while playing
  useEffect(() => {
    if (!isThisChartPlaying || !autoFollow || !activePos?.activeBar) return;
    const activeKey = `${activePos.activeBar.sectionId}-${activePos.activeBar.barId}`;
    if (lastScrolledBarRef.current === activeKey) return;
    lastScrolledBarRef.current = activeKey;

    const el = chartWrapperRef.current?.querySelector('[data-active-system="true"]');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }, [isThisChartPlaying, autoFollow, activePos]);

  const ensureChartAudioBuffer = async (): Promise<AudioBuffer> => {
    if (bufferCacheRef.current?.signature === chartSignature) {
      return bufferCacheRef.current.buffer;
    }
    const buffer = await synthesizeChartAudioBuffer({
      plan: playbackPlan,
      bpm,
      timeSignature,
      includeClick,
    });
    bufferCacheRef.current = { signature: chartSignature, buffer };
    return buffer;
  };

  const handleToggleChartPlayback = async () => {
    setMp3Error(null);
    // Always pause immediately if currently playing
    if (isThisChartPlaying) {
      await toggleAudioPlay();
      return;
    }
    // Resume seamlessly if the exact same chart arrangement is already loaded
    if (isThisChartLoaded && bufferCacheRef.current?.signature === chartSignature) {
      await toggleAudioPlay();
      return;
    }

    setSynthesizingPlayback(true);
    try {
      const buffer = await ensureChartAudioBuffer();
      // Reset pitch shift to 0 because the rendered buffer is already in displayKey
      setPitchSemitones(0);
      const trackMeta: SongAudioTrack = {
        id: chartTrackId,
        name: `Pista del Chart (${displayKey}${includeClick ? ' + Click' : ''})`,
        category: includeClick ? 'Secuencia/Click' : 'Referencia',
      };
      await loadCustomAudioBuffer(song, trackMeta, buffer, true);
    } catch {
      setMp3Error('No se pudo sintetizar la pista de ensayo del pentagrama.');
    } finally {
      setSynthesizingPlayback(false);
    }
  };

  const handleStopChartPlayback = async () => {
    if (isThisChartPlaying) {
      await toggleAudioPlay();
    }
    if (isThisChartLoaded) {
      seekAudio(0);
    }
  };

  const handleJumpToBar = async (sectionId: string, barId: string) => {
    const target = playbackPlan.timeline.find(
      (item) => item.sectionId === sectionId && item.barId === barId
    );
    if (!target) return;

    if (!isThisChartLoaded || bufferCacheRef.current?.signature !== chartSignature) {
      setSynthesizingPlayback(true);
      try {
        const buffer = await ensureChartAudioBuffer();
        setPitchSemitones(0);
        const trackMeta: SongAudioTrack = {
          id: chartTrackId,
          name: `Pista del Chart (${displayKey}${includeClick ? ' + Click' : ''})`,
          category: includeClick ? 'Secuencia/Click' : 'Referencia',
        };
        await loadCustomAudioBuffer(song, trackMeta, buffer, true);
        seekAudio(target.startTime);
      } finally {
        setSynthesizingPlayback(false);
      }
      return;
    }

    seekAudio(target.startTime);
    if (!audioState.isPlaying) {
      await toggleAudioPlay();
    }
  };

  const handleDownloadChartMp3 = async () => {
    if (mp3ExportProgress !== null) return;
    setMp3Error(null);
    setMp3ExportProgress(1);
    try {
      const buffer = await ensureChartAudioBuffer();
      const mp3Blob = await encodeAudioBufferToMp3Blob(buffer, {
        bitrateKbps: 320,
        onProgress: (pct) => setMp3ExportProgress(pct),
      });
      const clickTag = includeClick ? ' con Click' : '';
      downloadBlobAsFile(
        mp3Blob,
        `${title || 'Cancion'} - Tono ${displayKey} ${bpm}BPM${clickTag} (320kbps).mp3`
      );
    } catch {
      setMp3Error('No se pudo generar el archivo MP3. Intenta nuevamente.');
    } finally {
      window.setTimeout(() => setMp3ExportProgress(null), 700);
    }
  };

  // Diatonic chord palette in current song key for 1-click insertion
  const diatonicPalette = useMemo(() => {
    const isMinor = originalKey.endsWith('m');
    const offset = noteToSemitone(originalKey);
    const baseRoot = isMinor ? 9 : 0;
    const diff = ((offset - baseRoot) % 12 + 12) % 12;
    const normDiff = diff > 6 ? diff - 12 : diff;
    const flats = shouldUseFlats(originalKey);
    const baseSet = isMinor
      ? ['Am', 'Bdim', 'C', 'Dm', 'Em', 'E7', 'F', 'G']
      : ['C', 'Dm', 'Em', 'F', 'G', 'Am', 'G/B', 'C/E'];
    return baseSet.map((c) => transposeChord(c, normDiff, flats));
  }, [originalKey]);

  const activeSection = useMemo(
    () => sections.find((s) => s.id === selectedSectionId) ?? sections[0] ?? null,
    [sections, selectedSectionId]
  );

  const activeBar = useMemo(
    () => activeSection?.bars.find((b) => b.id === selectedBarId) ?? activeSection?.bars[0] ?? null,
    [activeSection, selectedBarId]
  );

  const updateSections = (updater: (prev: ChartSection[]) => ChartSection[]) => {
    if (!onChangeSections) return;
    onChangeSections(updater(sections));
  };

  const handleAddSection = (presetName: string) => {
    const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
    const nextLetter = letters[sections.length % letters.length];
    const starterChord = diatonicPalette[0] || originalKey;
    const fifthChord = diatonicPalette[4] || originalKey;
    const sixthChord = diatonicPalette[5] || originalKey;
    const fourthChord = diatonicPalette[3] || originalKey;

    const newSec: ChartSection = {
      id: `sec-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: presetName,
      rehearsalMark: nextLetter,
      repeatCount: presetName === 'Coro' || presetName === 'Intro' ? 2 : 1,
      repeatBarlines: presetName === 'Coro' || presetName === 'Intro',
      dynamic: presetName === 'Coro' ? 'f' : presetName === 'Intro' ? 'mp' : 'mf',
      navigation: presetName === 'Final' ? 'Fine' : '',
      bars: [
        createMeasure([starterChord]),
        createMeasure([fifthChord]),
        createMeasure([sixthChord]),
        createMeasure([fourthChord]),
      ],
    };

    updateSections((prev) => [...prev, newSec]);
    setSelectedSectionId(newSec.id);
    setSelectedBarId(newSec.bars[0].id);
  };

  const handleDuplicateSection = (sec: ChartSection) => {
    const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
    const copy: ChartSection = {
      ...sec,
      id: `sec-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: `${sec.name} (2)`,
      rehearsalMark: letters[sections.length % letters.length],
      bars: sec.bars.map((b, i) => ({
        ...b,
        id: `m-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 5)}`,
        chords: [...b.chords],
      })),
    };
    updateSections((prev) => [...prev, copy]);
    setSelectedSectionId(copy.id);
    setSelectedBarId(copy.bars[0]?.id ?? null);
  };

  const handleMoveSection = (secId: string, dir: -1 | 1) => {
    updateSections((prev) => {
      const idx = prev.findIndex((s) => s.id === secId);
      const target = idx + dir;
      if (idx < 0 || target < 0 || target >= prev.length) return prev;
      const copy = [...prev];
      const [item] = copy.splice(idx, 1);
      copy.splice(target, 0, item);
      return copy;
    });
  };

  const handleDeleteSection = (secId: string) => {
    if (sections.length <= 1) return;
    updateSections((prev) => prev.filter((s) => s.id !== secId));
  };

  const handleUpdateSection = (secId: string, updates: Partial<ChartSection>) => {
    updateSections((prev) =>
      prev.map((s) => (s.id === secId ? { ...s, ...updates } : s))
    );
  };

  const handleUpdateBar = (
    secId: string,
    barId: string,
    updates: Partial<{ chords: string[]; cue: string; volta: '1' | '2' | '' }>
  ) => {
    updateSections((prev) =>
      prev.map((s) =>
        s.id === secId
          ? {
              ...s,
              bars: s.bars.map((b) => (b.id === barId ? { ...b, ...updates } : b)),
            }
          : s
      )
    );
  };

  const handleAddBar = (secId: string) => {
    const targetSec = sections.find((s) => s.id === secId);
    const lastChord =
      targetSec?.bars[targetSec.bars.length - 1]?.chords[0] ?? diatonicPalette[0] ?? originalKey;
    const newBar = createMeasure([lastChord]);
    updateSections((prev) =>
      prev.map((s) => (s.id === secId ? { ...s, bars: [...s.bars, newBar] } : s))
    );
    setSelectedBarId(newBar.id);
  };

  const handleDuplicateBar = (secId: string, barId: string) => {
    const targetSec = sections.find((s) => s.id === secId);
    if (!targetSec) return;
    const idx = targetSec.bars.findIndex((b) => b.id === barId);
    if (idx < 0) return;
    const src = targetSec.bars[idx];
    const clone = createMeasure([...src.chords], src.cue, '');
    updateSections((prev) =>
      prev.map((s) => {
        if (s.id !== secId) return s;
        const copy = [...s.bars];
        copy.splice(idx + 1, 0, clone);
        return { ...s, bars: copy };
      })
    );
    setSelectedBarId(clone.id);
  };

  const handleDeleteBar = (secId: string, barId: string) => {
    const targetSec = sections.find((s) => s.id === secId);
    if (!targetSec || targetSec.bars.length <= 1) return;
    updateSections((prev) =>
      prev.map((s) =>
        s.id === secId ? { ...s, bars: s.bars.filter((b) => b.id !== barId) } : s
      )
    );
  };

  const handleApplyPermanentTranspose = () => {
    if (semitones === 0 || !onApplyTransposedKey) return;
    const transposed = transposeChartSections(sections, semitones, effectivePreferFlats);
    onApplyTransposedKey(displayKey, transposed);
    setSemitones(0);
    setPreferFlatsMode('auto');
  };

  const handleRegenerateFromChordPro = () => {
    if (!onChangeSections) return;
    const generated = chordPro?.trim()
      ? buildChartSectionsFromChordPro(chordPro, originalKey)
      : buildStarterChartSections(originalKey);
    onChangeSections(generated);
    setSelectedSectionId(generated[0]?.id ?? null);
    setSelectedBarId(generated[0]?.bars[0]?.id ?? null);
  };

  const handleOpenFullscreenChart = () => {
    if (!onOpenFullscreen) return;
    const url = buildStaffChartSvgDataUrl({
      title,
      artist,
      originalKey,
      semitones,
      forceFlats,
      bpm,
      timeSignature,
      sections,
      paperMode,
    });
    onOpenFullscreen(url, `${title || 'Partitura'} — Pentagrama (${displayKey})`);
  };

  const handleSaveAttachment = async () => {
    if (!onSaveAsAttachment) return;
    const url = buildStaffChartSvgDataUrl({
      title,
      artist,
      originalKey,
      semitones,
      forceFlats,
      bpm,
      timeSignature,
      sections,
      paperMode: true,
    });
    await onSaveAsAttachment(url, `Pentagrama ${title || 'Canción'} (${displayKey}).svg`);
    setSavedToast(true);
    window.setTimeout(() => setSavedToast(false), 2600);
  };

  const chordsInputValue = activeBar ? activeBar.chords.join(' ') : '';

  return (
    <div className="space-y-4">
      {/* Synchronized Playback & High-Quality MP3 Export Strip */}
      <div className="rounded-xl border border-blue-500/30 bg-[#111520] px-4 py-3.5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Transport + Live Beat Telemetry */}
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              disabled={synthesizingPlayback || sections.length === 0}
              onClick={handleToggleChartPlayback}
              className={`flex h-10 items-center gap-2 rounded-xl px-4 text-xs font-semibold transition whitespace-nowrap disabled:opacity-50 ${
                isThisChartPlaying
                  ? 'bg-amber-500 text-zinc-950 hover:bg-amber-400'
                  : 'bg-blue-600 text-white hover:bg-blue-500'
              }`}
            >
              {synthesizingPlayback ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Generando audio...</span>
                </>
              ) : isThisChartPlaying ? (
                <>
                  <Pause className="w-4 h-4" />
                  <span>Pausar Chart</span>
                </>
              ) : (
                <>
                  <Play className="w-4 h-4 translate-x-0.5" />
                  <span>Reproducir con Chart</span>
                </>
              )}
            </button>

            {isThisChartLoaded && (
              <button
                type="button"
                onClick={handleStopChartPlayback}
                className="flex h-10 w-10 items-center justify-center rounded-xl border border-zinc-800 bg-[#09090b] text-zinc-300 hover:text-white"
                title="Detener y volver al inicio"
              >
                <Square className="w-3.5 h-3.5" />
              </button>
            )}

            {/* Live Section / Beat / Time Readout */}
            <div className="flex flex-wrap items-center gap-3 pl-1">
              {isThisChartLoaded && activePos ? (
                <>
                  {activePos.isCountIn ? (
                    <span className="font-mono text-xs font-bold text-amber-400">
                      CONTEO {activePos.countInBeat + 1} / {playbackPlan.beatsPerBar}
                    </span>
                  ) : activePos.activeBar ? (
                    <div className="flex items-center gap-2">
                      <span className="flex h-6 min-w-[24px] items-center justify-center rounded bg-emerald-500 px-1.5 font-mono text-xs font-bold text-zinc-950">
                        {activePos.activeBar.rehearsalMark}
                      </span>
                      <span className="text-xs font-semibold text-white">
                        {activePos.activeBar.sectionName}
                      </span>
                      {activePos.activeBar.totalPasses > 1 && (
                        <span className="font-mono text-[11px] text-zinc-400">
                          (Vuelta {activePos.activeBar.repeatPass}/{activePos.activeBar.totalPasses})
                        </span>
                      )}
                      <span className="font-mono text-xs font-bold text-amber-300">
                        {activePos.activeBar.chords.join(' · ')}
                      </span>
                    </div>
                  ) : null}

                  {/* Beat LEDs */}
                  <div className="flex items-center gap-1" aria-label="Pulso del compás">
                    {Array.from({ length: playbackPlan.beatsPerBar }).map((_, bIdx) => {
                      const lit = isThisChartPlaying && activePos.beatInBar === bIdx;
                      return (
                        <span
                          key={bIdx}
                          className={`h-2.5 w-2.5 rounded-full transition-transform duration-75 ${
                            lit
                              ? bIdx === 0
                                ? 'scale-125 bg-amber-400 shadow-[0_0_8px_rgba(245,158,11,0.9)]'
                                : 'scale-110 bg-blue-400 shadow-[0_0_8px_rgba(59,130,246,0.9)]'
                              : 'bg-zinc-700'
                          }`}
                        />
                      );
                    })}
                  </div>

                  <span className="font-mono text-xs tabular-nums text-zinc-400">
                    {formatSec(audioState.currentTime)} / {formatSec(playbackPlan.totalDuration)}
                  </span>
                </>
              ) : (
                <div className="text-xs text-zinc-400">
                  <span className="font-mono text-zinc-200 tabular-nums">
                    {playbackPlan.timeline.length} compases · {formatSec(playbackPlan.totalDuration)}
                  </span>
                  <span className="hidden sm:inline">
                    {' '}
                    · Sigue el cursor en vivo o haz clic en un compás para saltar
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* Options + High-Quality 320kbps MP3 Download */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setIncludeClick((c) => !c)}
              className={`flex h-9 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition whitespace-nowrap ${
                includeClick
                  ? 'border-amber-500/60 bg-amber-500/15 text-amber-300'
                  : 'border-zinc-800 bg-[#09090b] text-zinc-400 hover:text-zinc-200'
              }`}
              title="Incluir guía de metrónomo en el audio y en la descarga MP3"
            >
              {includeClick ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
              <span>{includeClick ? 'Con Click' : 'Sin Click'}</span>
            </button>

            <button
              type="button"
              onClick={() => setIncludeCountIn((c) => !c)}
              className={`h-9 rounded-lg border px-2.5 font-mono text-xs font-medium transition whitespace-nowrap ${
                includeCountIn
                  ? 'border-blue-500/50 bg-blue-600/15 text-blue-300'
                  : 'border-zinc-800 bg-[#09090b] text-zinc-400 hover:text-zinc-200'
              }`}
              title="1 compás de conteo previo antes de entrar"
            >
              Conteo {includeCountIn ? 'ON' : 'OFF'}
            </button>

            <button
              type="button"
              onClick={() => setAutoFollow((f) => !f)}
              className={`h-9 rounded-lg border px-2.5 text-xs font-medium transition whitespace-nowrap ${
                autoFollow
                  ? 'border-zinc-700 bg-zinc-800 text-zinc-100'
                  : 'border-zinc-800 bg-[#09090b] text-zinc-500 hover:text-zinc-300'
              }`}
              title="Desplaza la vista automáticamente siguiendo el compás activo"
            >
              Seguir {autoFollow ? 'ON' : 'OFF'}
            </button>

            <button
              type="button"
              disabled={mp3ExportProgress !== null || sections.length === 0}
              onClick={handleDownloadChartMp3}
              className="flex h-9 items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 text-xs font-semibold text-white hover:bg-emerald-500 transition whitespace-nowrap disabled:opacity-60"
              title="Exporta y descarga este arreglo en formato MP3 estéreo de 320 kbps para escuchar sin internet"
            >
              {mp3ExportProgress !== null ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span className="font-mono tabular-nums">MP3 {mp3ExportProgress}%</span>
                </>
              ) : (
                <>
                  <Download className="w-3.5 h-3.5" />
                  <span>Descargar MP3 (320k)</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Encoding Progress Bar */}
        {mp3ExportProgress !== null && (
          <div className="space-y-1">
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-900">
              <div
                className="h-full bg-emerald-500 transition-all duration-150"
                style={{ width: `${mp3ExportProgress}%` }}
              />
            </div>
            <p className="text-[11px] text-zinc-400">
              Codificando audio estéreo 44.1 kHz / 320 kbps en tono {displayKey} para uso sin internet...
            </p>
          </div>
        )}

        {mp3Error && (
          <p className="text-xs text-red-300">{mp3Error}</p>
        )}
      </div>

      {/* Top Studio Toolbar: Transposer + Display & Export Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-800/90 bg-[#18181b] px-4 py-3">
        {/* Live Transposer */}
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium text-zinc-400">Tonalidad:</span>
          <div className="flex items-center rounded-lg border border-zinc-800 bg-[#09090b] p-0.5">
            <button
              type="button"
              onClick={() => setSemitones((s) => Math.max(-6, s - 1))}
              className="flex h-8 w-8 items-center justify-center rounded-md text-zinc-200 hover:bg-zinc-800"
              title="Bajar 1 semitono"
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
            <div className="min-w-[82px] px-2 text-center font-mono text-xs font-bold tabular-nums text-amber-400">
              {displayKey}
              {semitones !== 0 && (
                <span className="ml-1 text-[10px] text-zinc-400">
                  ({formatSemitoneOffset(semitones)})
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={() => setSemitones((s) => Math.min(6, s + 1))}
              className="flex h-8 w-8 items-center justify-center rounded-md text-zinc-200 hover:bg-zinc-800"
              title="Subir 1 semitono"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>

          <button
            type="button"
            onClick={() =>
              setPreferFlatsMode((m) =>
                m === 'auto' ? 'flat' : m === 'flat' ? 'sharp' : 'auto'
              )
            }
            className="h-9 rounded-lg border border-zinc-800 bg-[#09090b] px-2.5 font-mono text-xs text-zinc-300 hover:border-zinc-700 hover:text-white"
            title="Cambiar enarmonía (# / b)"
          >
            {preferFlatsMode === 'auto'
              ? 'Auto ♯/♭'
              : preferFlatsMode === 'flat'
                ? 'Bemoles (♭)'
                : 'Sostenidos (♯)'}
          </button>

          {semitones !== 0 && (
            <>
              <button
                type="button"
                onClick={() => {
                  setSemitones(0);
                  setPreferFlatsMode('auto');
                }}
                className="flex h-9 items-center gap-1 rounded-lg border border-zinc-800 bg-[#09090b] px-2.5 text-xs text-zinc-300 hover:text-white"
                title="Volver a tonalidad original"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Original</span>
              </button>

              {editable && onApplyTransposedKey && (
                <button
                  type="button"
                  onClick={handleApplyPermanentTranspose}
                  className="flex h-9 items-center gap-1.5 rounded-lg bg-amber-500 px-3 text-xs font-semibold text-zinc-950 hover:bg-amber-400 transition whitespace-nowrap"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>Fijar tono {displayKey}</span>
                </button>
              )}
            </>
          )}
        </div>

        {/* Display & Action Controls */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setPaperMode((p) => !p)}
            className="flex h-9 items-center gap-1.5 rounded-lg border border-zinc-800 bg-[#09090b] px-3 text-xs font-medium text-zinc-200 hover:border-zinc-700 hover:text-white transition whitespace-nowrap"
          >
            {paperMode ? <Moon className="w-3.5 h-3.5 text-blue-400" /> : <Sun className="w-3.5 h-3.5 text-amber-400" />}
            <span>{paperMode ? 'Modo Escenario' : 'Modo Papel'}</span>
          </button>

          {editable && chordPro && (
            <button
              type="button"
              onClick={handleRegenerateFromChordPro}
              className="flex h-9 items-center gap-1.5 rounded-lg border border-zinc-800 bg-[#09090b] px-3 text-xs font-medium text-zinc-200 hover:border-blue-500/60 hover:text-white transition whitespace-nowrap"
              title="Genera compases automáticamente desde la letra y acordes"
            >
              <RefreshCw className="w-3.5 h-3.5 text-blue-400" />
              <span>Generar desde ChordPro</span>
            </button>
          )}

          {onOpenFullscreen && (
            <button
              type="button"
              onClick={handleOpenFullscreenChart}
              className="flex h-9 items-center gap-1.5 rounded-lg border border-zinc-800 bg-[#09090b] px-3 text-xs font-medium text-zinc-200 hover:border-blue-500/60 hover:text-white transition whitespace-nowrap"
            >
              <Maximize2 className="w-3.5 h-3.5" />
              <span>Pantalla completa</span>
            </button>
          )}

          {onSaveAsAttachment && (
            <button
              type="button"
              onClick={handleSaveAttachment}
              className="flex h-9 items-center gap-1.5 rounded-lg bg-blue-600 px-3 text-xs font-semibold text-white hover:bg-blue-500 transition whitespace-nowrap"
            >
              {savedToast ? <Check className="w-3.5 h-3.5" /> : <Save className="w-3.5 h-3.5" />}
              <span>{savedToast ? 'Guardada en Partituras' : 'Guardar en Partituras'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Interactive SVG Pentagrama with Live Synchronized Cursor */}
      <div ref={chartWrapperRef}>
        <StaffChartSvg
          title={title}
          artist={artist}
          originalKey={originalKey}
          semitones={semitones}
          forceFlats={forceFlats}
          bpm={bpm}
          timeSignature={timeSignature}
          sections={sections}
          paperMode={paperMode}
          editable={editable}
          selectedSectionId={activeSection?.id ?? null}
          selectedBarId={activeBar?.id ?? null}
          onSelectSection={(secId) => {
            setSelectedSectionId(secId);
            const sec = sections.find((s) => s.id === secId);
            if (sec?.bars[0]) setSelectedBarId(sec.bars[0].id);
          }}
          onSelectBar={(secId, barId) => {
            setSelectedSectionId(secId);
            setSelectedBarId(barId);
          }}
          isPlaybackActive={isThisChartLoaded}
          isCountIn={Boolean(activePos?.isCountIn)}
          activePlaybackSectionId={activePos?.activeBar?.sectionId ?? null}
          activePlaybackBarId={activePos?.activeBar?.barId ?? null}
          activePlaybackProgress={activePos?.barProgress ?? 0}
          onJumpToBar={handleJumpToBar}
        />
      </div>

      {/* Interactive Editor Controls (Sections + Measures) */}
      {editable && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          {/* Left: Sections Management */}
          <div className="lg:col-span-5 rounded-xl border border-zinc-800/90 bg-[#18181b] p-4 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-zinc-300">
                Secciones y Estructura ({sections.length})
              </h4>
              <span className="text-[11px] text-zinc-500">Orden de ejecución</span>
            </div>

            <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
              {sections.map((sec, idx) => {
                const isSelected = activeSection?.id === sec.id;
                const isPlayingSec =
                  isThisChartPlaying && activePos?.activeBar?.sectionId === sec.id;
                return (
                  <div
                    key={sec.id}
                    className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-2 transition ${
                      isPlayingSec
                        ? 'border-emerald-500 bg-emerald-500/15 text-white'
                        : isSelected
                          ? 'border-blue-500 bg-blue-600/15 text-white'
                          : 'border-zinc-800 bg-[#09090b] text-zinc-300 hover:border-zinc-700'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedSectionId(sec.id);
                        setSelectedBarId(sec.bars[0]?.id ?? null);
                      }}
                      className="flex min-w-0 flex-1 items-center gap-2 text-left"
                    >
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded bg-zinc-800 font-mono text-xs font-bold text-amber-400">
                        {sec.rehearsalMark}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold">{sec.name}</p>
                        <p className="font-mono text-[10px] text-zinc-400">
                          {sec.bars.length} compases
                          {sec.repeatCount > 1 ? ` · x${sec.repeatCount}` : ''}
                          {sec.dynamic ? ` · ${sec.dynamic}` : ''}
                        </p>
                      </div>
                    </button>

                    <div className="flex items-center gap-0.5 shrink-0">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => handleMoveSection(sec.id, -1)}
                        className="flex h-7 w-7 items-center justify-center rounded text-zinc-400 hover:bg-zinc-800 hover:text-white disabled:opacity-30"
                        title="Subir sección"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === sections.length - 1}
                        onClick={() => handleMoveSection(sec.id, 1)}
                        className="flex h-7 w-7 items-center justify-center rounded text-zinc-400 hover:bg-zinc-800 hover:text-white disabled:opacity-30"
                        title="Bajar sección"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDuplicateSection(sec)}
                        className="flex h-7 w-7 items-center justify-center rounded text-zinc-400 hover:bg-zinc-800 hover:text-white"
                        title="Duplicar sección"
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={sections.length <= 1}
                        onClick={() => handleDeleteSection(sec.id)}
                        className="flex h-7 w-7 items-center justify-center rounded text-zinc-500 hover:bg-zinc-800 hover:text-red-400 disabled:opacity-30"
                        title="Eliminar sección"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="pt-2 border-t border-zinc-800/80 space-y-2">
              <p className="text-[11px] font-medium text-zinc-400">Agregar nueva sección:</p>
              <div className="flex flex-wrap gap-1.5">
                {SECTION_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => handleAddSection(preset)}
                    className="inline-flex items-center gap-1 rounded-lg border border-zinc-800 bg-[#09090b] px-2.5 py-1 text-[11px] font-medium text-zinc-300 hover:border-blue-500/60 hover:text-white transition"
                  >
                    <Plus className="w-3 h-3 text-blue-400" />
                    {preset}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Right: Active Section & Selected Measure Inspector */}
          <div className="lg:col-span-7 rounded-xl border border-zinc-800/90 bg-[#18181b] p-4 space-y-4">
            {activeSection ? (
              <>
                <div className="space-y-3 border-b border-zinc-800/80 pb-4">
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="text-xs font-semibold uppercase tracking-wider text-zinc-300">
                      Propiedades de [{activeSection.rehearsalMark}] {activeSection.name}
                    </h4>
                    <button
                      type="button"
                      onClick={() => handleAddBar(activeSection.id)}
                      className="inline-flex items-center gap-1 rounded-lg bg-blue-600/20 border border-blue-500/40 px-2.5 py-1 text-xs font-medium text-blue-300 hover:bg-blue-600/30"
                    >
                      <FilePlus2 className="w-3.5 h-3.5" />
                      <span>+ Compás</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                    <div className="col-span-2 sm:col-span-2">
                      <label className="block text-[11px] text-zinc-400 mb-1">Nombre de sección</label>
                      <input
                        type="text"
                        value={activeSection.name}
                        onChange={(e) =>
                          handleUpdateSection(activeSection.id, { name: e.target.value })
                        }
                        className="h-9 w-full rounded-lg border border-zinc-800 bg-[#09090b] px-2.5 text-xs text-white focus:border-blue-500 focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] text-zinc-400 mb-1">Marca</label>
                      <input
                        type="text"
                        maxLength={3}
                        value={activeSection.rehearsalMark}
                        onChange={(e) =>
                          handleUpdateSection(activeSection.id, {
                            rehearsalMark: e.target.value.toUpperCase(),
                          })
                        }
                        className="h-9 w-full rounded-lg border border-zinc-800 bg-[#09090b] px-2.5 font-mono text-xs text-amber-400 focus:border-blue-500 focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] text-zinc-400 mb-1">Dinámica</label>
                      <select
                        value={activeSection.dynamic ?? ''}
                        onChange={(e) =>
                          handleUpdateSection(activeSection.id, {
                            dynamic: e.target.value as ChartDynamic,
                          })
                        }
                        className="h-9 w-full rounded-lg border border-zinc-800 bg-[#09090b] px-2 font-mono text-xs text-white focus:border-blue-500 focus:outline-none"
                      >
                        {DYNAMICS.map((d) => (
                          <option key={d || 'none'} value={d}>
                            {d || 'Sin marca'}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                    <button
                      type="button"
                      onClick={() =>
                        handleUpdateSection(activeSection.id, {
                          repeatBarlines: !activeSection.repeatBarlines,
                          repeatCount:
                            !activeSection.repeatBarlines && activeSection.repeatCount < 2
                              ? 2
                              : activeSection.repeatCount,
                        })
                      }
                      className={`flex h-9 items-center justify-center gap-1.5 rounded-lg border px-3 text-xs font-medium transition ${
                        activeSection.repeatBarlines
                          ? 'border-amber-500/60 bg-amber-500/15 text-amber-300'
                          : 'border-zinc-800 bg-[#09090b] text-zinc-400 hover:text-zinc-200'
                      }`}
                    >
                      <Repeat className="w-3.5 h-3.5" />
                      <span>Barras |: :|</span>
                    </button>

                    <div className="flex items-center gap-2 rounded-lg border border-zinc-800 bg-[#09090b] px-2.5 h-9">
                      <span className="text-[11px] text-zinc-400 whitespace-nowrap">Vueltas:</span>
                      <select
                        value={activeSection.repeatCount}
                        onChange={(e) =>
                          handleUpdateSection(activeSection.id, {
                            repeatCount: Number(e.target.value),
                            repeatBarlines:
                              Number(e.target.value) > 1 ? true : activeSection.repeatBarlines,
                          })
                        }
                        className="flex-1 bg-transparent font-mono text-xs text-white focus:outline-none"
                      >
                        {[1, 2, 3, 4, 6, 8].map((n) => (
                          <option key={n} value={n} className="bg-[#09090b]">
                            x{n}
                          </option>
                        ))}
                      </select>
                    </div>

                    <select
                      value={activeSection.navigation ?? ''}
                      onChange={(e) =>
                        handleUpdateSection(activeSection.id, {
                          navigation: e.target.value as ChartNavigation,
                        })
                      }
                      className="h-9 rounded-lg border border-zinc-800 bg-[#09090b] px-2.5 text-xs text-white focus:border-blue-500 focus:outline-none"
                    >
                      {NAVIGATIONS.map((nav) => (
                        <option key={nav || 'none'} value={nav}>
                          {nav || 'Navegación: Ninguna'}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {activeBar && (
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h5 className="text-xs font-semibold text-white">
                        Editando Compás #
                        {activeSection.bars.findIndex((b) => b.id === activeBar.id) + 1}
                      </h5>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleJumpToBar(activeSection.id, activeBar.id)}
                          className="inline-flex h-8 items-center gap-1 rounded-lg border border-blue-500/40 bg-blue-600/15 px-2.5 text-[11px] font-medium text-blue-300 hover:bg-blue-600/25"
                        >
                          <Play className="w-3 h-3" />
                          <span>Oír desde aquí</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDuplicateBar(activeSection.id, activeBar.id)}
                          className="inline-flex h-8 items-center gap-1 rounded-lg border border-zinc-800 bg-[#09090b] px-2.5 text-[11px] text-zinc-300 hover:text-white"
                        >
                          <Copy className="w-3 h-3" />
                          <span>Duplicar</span>
                        </button>
                        <button
                          type="button"
                          disabled={activeSection.bars.length <= 1}
                          onClick={() => handleDeleteBar(activeSection.id, activeBar.id)}
                          className="inline-flex h-8 items-center gap-1 rounded-lg border border-zinc-800 bg-[#09090b] px-2.5 text-[11px] text-zinc-400 hover:border-red-500/50 hover:text-red-400 disabled:opacity-30"
                        >
                          <Trash2 className="w-3 h-3" />
                          <span>Eliminar</span>
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                      <div className="sm:col-span-2">
                        <label className="block text-[11px] text-zinc-400 mb-1">
                          Acorde(s) del compás (separa con espacio para dividir tiempos, ej. G D/F#)
                        </label>
                        <input
                          type="text"
                          value={chordsInputValue}
                          onChange={(e) => {
                            const tokens = e.target.value
                              .split(/[\s,|]+/)
                              .map((t) => t.trim())
                              .filter(Boolean)
                              .slice(0, 4);
                            handleUpdateBar(activeSection.id, activeBar.id, {
                              chords: tokens.length > 0 ? tokens : ['%'],
                            });
                          }}
                          placeholder="Ej. G o G D/F# o % o N.C."
                          className="h-9 w-full rounded-lg border border-zinc-800 bg-[#09090b] px-3 font-mono text-xs text-amber-300 focus:border-blue-500 focus:outline-none"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] text-zinc-400 mb-1">
                          Casilla de repetición
                        </label>
                        <select
                          value={activeBar.volta ?? ''}
                          onChange={(e) =>
                            handleUpdateBar(activeSection.id, activeBar.id, {
                              volta: e.target.value as '1' | '2' | '',
                            })
                          }
                          className="h-9 w-full rounded-lg border border-zinc-800 bg-[#09090b] px-2.5 text-xs text-white focus:border-blue-500 focus:outline-none"
                        >
                          <option value="">Normal</option>
                          <option value="1">1ª Casilla (1.)</option>
                          <option value="2">2ª Casilla (2.)</option>
                        </select>
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <span className="text-[11px] text-zinc-500">
                        Inserción rápida en {originalKey} (clic reemplaza, Shift+clic divide compás):
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {[...diatonicPalette, '%', 'N.C.'].map((ch) => (
                          <button
                            key={ch}
                            type="button"
                            onClick={(e) => {
                              const nextChords =
                                e.shiftKey &&
                                activeBar.chords.length < 4 &&
                                activeBar.chords[0] !== '%'
                                  ? [...activeBar.chords, ch]
                                  : [ch];
                              handleUpdateBar(activeSection.id, activeBar.id, {
                                chords: nextChords,
                              });
                            }}
                            className="rounded-md border border-zinc-800 bg-[#09090b] px-2.5 py-1 font-mono text-xs text-zinc-200 hover:border-amber-500/60 hover:text-amber-300 transition"
                          >
                            {ch}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <span className="text-[11px] text-zinc-400">Indicación musical:</span>
                      {CUE_PRESETS.map((cue) => (
                        <button
                          key={cue || 'none'}
                          type="button"
                          onClick={() =>
                            handleUpdateBar(activeSection.id, activeBar.id, { cue })
                          }
                          className={`rounded-md border px-2 py-1 text-[11px] transition ${
                            (activeBar.cue ?? '') === cue
                              ? 'border-blue-500 bg-blue-600/20 text-blue-300'
                              : 'border-zinc-800 bg-[#09090b] text-zinc-400 hover:text-zinc-200'
                          }`}
                        >
                          {cue || 'Sin marca'}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </>
            ) : (
              <p className="text-xs text-zinc-400">
                Agrega una sección para comenzar a editar tu pentagrama.
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
