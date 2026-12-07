import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  FileText,
  Lock,
  Unlock,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { semitonesBetweenKeys, transposeKey } from '../utils/chords';
import { ChordSheetViewer } from './ChordSheetViewer';

interface WakeLockSentinelLike {
  released: boolean;
  release: () => Promise<void>;
}

export const LiveStageView: React.FC = () => {
  const {
    liveEventId,
    events,
    songs,
    exitLiveMode,
    metroRunning,
    metroMuted,
    activeBeat,
    totalBeats,
    toggleMetronome,
    setMetroMuted,
    syncMetronomeToSong,
    openAttachment,
  } = useApp();

  const event = useMemo(
    () => events.find((ev) => ev.id === liveEventId) ?? null,
    [events, liveEventId]
  );

  const [currentIndex, setCurrentIndex] = useState(0);
  const [liveSemitoneOverrides, setLiveSemitoneOverrides] = useState<Record<string, number>>({});
  const [wakeLockActive, setWakeLockActive] = useState(false);
  const [wakeLockMessage, setWakeLockMessage] = useState<string | null>(null);
  const wakeLockRef = useRef<WakeLockSentinelLike | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);

  const setlistEntries = useMemo(() => {
    if (!event) return [];
    return event.setlist
      .map((item) => {
        const song = songs.find((s) => s.id === item.songId);
        return song ? { item, song } : null;
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);
  }, [event, songs]);

  const activeEntry = setlistEntries[currentIndex] ?? null;

  // Sync silent visual BPM metronome when changing song
  useEffect(() => {
    if (!activeEntry) return;
    syncMetronomeToSong(activeEntry.song.bpm, activeEntry.song.timeSignature);
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTop = 0;
    }
  }, [activeEntry, syncMetronomeToSong]);

  // Default metronome to silent visual pulse on Live Stage launch
  useEffect(() => {
    if (liveEventId) {
      setMetroMuted(true);
      setCurrentIndex(0);
    }
  }, [liveEventId, setMetroMuted]);

  // Keyboard navigation for Bluetooth foot pedals / page turners
  useEffect(() => {
    if (!liveEventId) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight' || e.key === 'PageDown') {
        setCurrentIndex((i) => Math.min(setlistEntries.length - 1, i + 1));
      } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
        setCurrentIndex((i) => Math.max(0, i - 1));
      } else if (e.key === 'Escape') {
        exitLiveMode();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [liveEventId, setlistEntries.length, exitLiveMode]);

  // Release Wake Lock on exit
  useEffect(() => {
    return () => {
      if (wakeLockRef.current && !wakeLockRef.current.released) {
        wakeLockRef.current.release().catch(() => {});
      }
    };
  }, []);

  const toggleWakeLock = async () => {
    if (wakeLockActive) {
      try {
        await wakeLockRef.current?.release();
      } catch {
        // ignore
      }
      wakeLockRef.current = null;
      setWakeLockActive(false);
      setWakeLockMessage(null);
      return;
    }

    try {
      const nav = navigator as Navigator & {
        wakeLock?: { request: (type: 'screen') => Promise<WakeLockSentinelLike> };
      };
      if (!nav.wakeLock) {
        setWakeLockMessage('Wake Lock no disponible en este navegador');
        return;
      }
      const sentinel = await nav.wakeLock.request('screen');
      wakeLockRef.current = sentinel;
      setWakeLockActive(true);
      setWakeLockMessage(null);
    } catch {
      setWakeLockMessage('Bloqueo de pantalla restringido en este entorno');
    }
  };

  if (!liveEventId || !event) return null;

  const baseSemitones = activeEntry
    ? semitonesBetweenKeys(activeEntry.song.originalKey, activeEntry.item.eventKey)
    : 0;
  const activeSemitones = activeEntry
    ? (liveSemitoneOverrides[activeEntry.item.id] ?? baseSemitones)
    : 0;
  const displayKey = activeEntry
    ? transposeKey(activeEntry.song.originalKey, activeSemitones)
    : '';

  const prevEntry = currentIndex > 0 ? setlistEntries[currentIndex - 1] : null;
  const nextEntry = currentIndex < setlistEntries.length - 1 ? setlistEntries[currentIndex + 1] : null;

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-[#09090b] text-zinc-100">
      {/* Stage Top Bar */}
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-800/90 bg-[#0d0d10] px-4 py-2.5 sm:px-6">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={exitLiveMode}
            className="flex h-10 items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-900 px-3 text-xs font-medium text-zinc-200 hover:bg-zinc-800 whitespace-nowrap"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Salir</span>
          </button>
          <div className="min-w-0">
            <h1 className="truncate text-sm font-semibold text-white sm:text-base">
              {event.title}
            </h1>
            <p className="text-xs text-zinc-400 font-mono tabular-nums">
              Modo En Vivo · {currentIndex + 1} de {setlistEntries.length}
            </p>
          </div>
        </div>

        {/* Stage Controls: Silent Visual Pulse LED + Wake Lock */}
        <div className="flex flex-wrap items-center gap-2">
          {activeEntry && (
            <div className="flex items-center gap-2 rounded-lg border border-zinc-800 bg-[#09090b] px-3 py-1.5">
              <div className="flex items-center gap-1.5" aria-label="Pulso visual de tempo">
                {Array.from({ length: totalBeats }).map((_, idx) => {
                  const lit = metroRunning && activeBeat === idx;
                  return (
                    <span
                      key={idx}
                      className={`h-3 w-3 rounded-full transition-transform duration-75 ${
                        lit
                          ? idx === 0
                            ? 'scale-125 bg-amber-400 shadow-[0_0_12px_rgba(245,158,11,0.95)]'
                            : 'scale-110 bg-blue-400 shadow-[0_0_10px_rgba(59,130,246,0.9)]'
                          : 'bg-zinc-800'
                      }`}
                    />
                  );
                })}
              </div>
              <button
                type="button"
                onClick={toggleMetronome}
                className={`ml-1 rounded-md px-2.5 py-1 font-mono text-xs font-semibold tabular-nums transition whitespace-nowrap ${
                  metroRunning
                    ? 'bg-amber-500 text-zinc-950'
                    : 'bg-zinc-800 text-zinc-200 hover:bg-zinc-700'
                }`}
              >
                {activeEntry.song.bpm} BPM
              </button>
              <button
                type="button"
                onClick={() => setMetroMuted(!metroMuted)}
                className="flex h-7 w-7 items-center justify-center rounded text-zinc-400 hover:text-white"
                title={metroMuted ? 'Pulso silencioso (activar sonido)' : 'Silenciar click (solo pulso visual)'}
              >
                {metroMuted ? <VolumeX className="w-4 h-4 text-amber-400" /> : <Volume2 className="w-4 h-4 text-blue-400" />}
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={toggleWakeLock}
            className={`flex h-10 items-center gap-1.5 rounded-lg border px-3 text-xs font-medium transition whitespace-nowrap ${
              wakeLockActive
                ? 'border-blue-500/60 bg-blue-600/20 text-blue-300'
                : 'border-zinc-800 bg-zinc-900 text-zinc-300 hover:text-white'
            }`}
            title="Evita que la tablet apague la pantalla durante el servicio"
          >
            {wakeLockActive ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
            <span>{wakeLockActive ? 'Pantalla activa' : 'Mantener pantalla'}</span>
          </button>
        </div>
      </header>

      {wakeLockMessage && (
        <div className="bg-zinc-900 px-6 py-1.5 text-center text-xs text-amber-300 border-b border-zinc-800">
          {wakeLockMessage}
        </div>
      )}

      {/* Large Setlist Song Tabs for Tablet Stand */}
      <nav
        aria-label="Orden de canciones del servicio"
        className="flex items-center gap-2 overflow-x-auto border-b border-zinc-800/80 bg-[#121216] px-4 py-2.5 sm:px-6"
      >
        {setlistEntries.map(({ item, song }, idx) => {
          const isActive = idx === currentIndex;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setCurrentIndex(idx)}
              className={`flex shrink-0 items-center gap-2.5 rounded-xl border px-4 py-2.5 text-left transition ${
                isActive
                  ? 'border-blue-500 bg-blue-600/20 text-white'
                  : 'border-zinc-800 bg-[#18181b] text-zinc-400 hover:border-zinc-700 hover:text-zinc-200'
              }`}
            >
              <span className="font-mono text-xs tabular-nums text-zinc-500">
                {String(idx + 1).padStart(2, '0')}
              </span>
              <span className="text-sm font-semibold whitespace-nowrap">{song.title}</span>
              <span
                className={`font-mono text-xs font-bold ${
                  isActive ? 'text-amber-400' : 'text-zinc-400'
                }`}
              >
                {item.eventKey}
              </span>
            </button>
          );
        })}
      </nav>

      {/* Main Stage Sheet Canvas */}
      <div ref={scrollContainerRef} className="flex-1 overflow-y-auto px-4 py-5 sm:px-8">
        {!activeEntry ? (
          <div className="mx-auto max-w-xl py-20 text-center">
            <p className="text-base text-zinc-400">
              Este evento aún no tiene canciones agregadas al setlist.
            </p>
          </div>
        ) : (
          <div className="mx-auto max-w-5xl space-y-4">
            {/* Song Stage Header */}
            <div className="flex flex-wrap items-end justify-between gap-4 border-b border-zinc-800/80 pb-4">
              <div>
                <h2 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
                  {activeEntry.song.title}
                </h2>
                <p className="mt-1 text-sm text-zinc-400">
                  {activeEntry.song.artist} · {activeEntry.song.bpm} BPM ·{' '}
                  {activeEntry.song.timeSignature}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-2 text-right font-mono">
                  <p className="text-[11px] text-amber-300/80">Tonalidad del día</p>
                  <p className="text-2xl font-bold leading-tight text-amber-400 tabular-nums">
                    {displayKey}
                  </p>
                </div>

                {activeEntry.song.attachments.length > 0 && (
                  <button
                    type="button"
                    onClick={() => openAttachment(activeEntry.song.attachments[0])}
                    className="flex h-12 items-center gap-2 rounded-xl border border-zinc-700 bg-[#18181b] px-4 text-xs font-medium text-zinc-200 hover:border-blue-500/60 hover:text-white transition whitespace-nowrap"
                  >
                    <FileText className="w-4 h-4 text-blue-400" />
                    <span>Ver Partitura ({activeEntry.song.attachments.length})</span>
                  </button>
                )}
              </div>
            </div>

            {activeEntry.item.notes && (
              <div className="rounded-xl border border-zinc-800 bg-[#18181b] px-4 py-3 text-sm text-zinc-200">
                <span className="font-semibold text-blue-400">Nota del director: </span>
                {activeEntry.item.notes}
              </div>
            )}

            <ChordSheetViewer
              chordPro={activeEntry.song.chordPro}
              originalKey={activeEntry.song.originalKey}
              semitones={activeSemitones}
              onSemitonesChange={(next) =>
                setLiveSemitoneOverrides((prev) => ({
                  ...prev,
                  [activeEntry.item.id]: next,
                }))
              }
              stageMode
              scrollContainerRef={scrollContainerRef}
            />
          </div>
        )}
      </div>

      {/* Giant Prev / Next Song Footer Buttons */}
      <footer className="grid grid-cols-2 gap-3 border-t border-zinc-800/90 bg-[#0d0d10] p-3 sm:px-6 sm:py-3.5 pb-safe">
        <button
          type="button"
          onClick={() => setCurrentIndex((i) => Math.max(0, i - 1))}
          disabled={!prevEntry}
          className="flex h-14 items-center justify-start gap-3 rounded-xl border border-zinc-800 bg-[#18181b] px-4 text-left hover:border-zinc-700 hover:bg-zinc-800/80 active:scale-[0.99] transition disabled:opacity-35 disabled:pointer-events-none"
        >
          <ChevronLeft className="h-6 w-6 shrink-0 text-zinc-300" />
          <div className="min-w-0">
            <p className="text-[11px] text-zinc-400">Canción Anterior</p>
            <p className="truncate text-sm font-semibold text-white">
              {prevEntry ? `${prevEntry.song.title} (${prevEntry.item.eventKey})` : 'Inicio del servicio'}
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setCurrentIndex((i) => Math.min(setlistEntries.length - 1, i + 1))}
          disabled={!nextEntry}
          className="flex h-14 items-center justify-end gap-3 rounded-xl bg-blue-600 px-4 text-right text-white hover:bg-blue-500 active:scale-[0.99] transition disabled:opacity-35 disabled:pointer-events-none"
        >
          <div className="min-w-0">
            <p className="text-[11px] text-blue-100/80">Siguiente Canción</p>
            <p className="truncate text-sm font-semibold text-white">
              {nextEntry ? `${nextEntry.song.title} (${nextEntry.item.eventKey})` : 'Fin del servicio'}
            </p>
          </div>
          <ChevronRight className="h-6 w-6 shrink-0 text-white" />
        </button>
      </footer>
    </div>
  );
};
