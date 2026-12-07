import React, { useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Download,
  FolderOpen,
  Loader2,
  Pause,
  Play,
  Repeat,
  RotateCcw,
  SlidersHorizontal,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { TimeSignature } from '../types';
import { formatSemitoneOffset, transposeKey } from '../utils/chords';

function formatTime(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const mins = Math.floor(sec / 60);
  const secs = Math.floor(sec % 60);
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export const AudioStudioBar: React.FC = () => {
  const {
    audioState,
    activeAudioSong,
    activeAudioTrack,
    isAudioLoading,
    audioError,
    isPlayerExpanded,
    setIsPlayerExpanded,
    loadAudioTrack,
    loadLocalAudioFileDirectly,
    exportCurrentAudioToMp3,
    toggleAudioPlay,
    seekAudio,
    setPitchSemitones,
    setAudioTempo,
    setAudioVolume,
    setLoopA,
    setLoopB,
    toggleLoopEnabled,
    clearLoop,
    metroRunning,
    metroBpm,
    metroTimeSig,
    metroMuted,
    activeBeat,
    totalBeats,
    toggleMetronome,
    setMetroBpm,
    setMetroTimeSig,
    setMetroMuted,
    tapTempo,
  } = useApp();

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [mp3Progress, setMp3Progress] = useState<number | null>(null);

  const handleDownloadCurrentMp3 = async () => {
    if (mp3Progress !== null) return;
    setMp3Progress(1);
    try {
      await exportCurrentAudioToMp3({
        applyDsp: true,
        onProgress: (pct) => setMp3Progress(pct),
      });
    } catch {
      // handled silently or audioError
    } finally {
      window.setTimeout(() => setMp3Progress(null), 600);
    }
  };

  const progressPct =
    audioState.duration > 0 ? Math.min(100, (audioState.currentTime / audioState.duration) * 100) : 0;

  const loopAPct =
    audioState.duration > 0 && audioState.loopA !== null
      ? (audioState.loopA / audioState.duration) * 100
      : null;
  const loopBPct =
    audioState.duration > 0 && audioState.loopB !== null
      ? (audioState.loopB / audioState.duration) * 100
      : null;

  const shiftedKey = activeAudioSong
    ? transposeKey(activeAudioSong.originalKey, audioState.pitchSemitones)
    : null;

  const effectiveBpm = activeAudioSong
    ? Math.round(activeAudioSong.bpm * audioState.tempo)
    : Math.round(metroBpm * audioState.tempo);

  const handleWaveformClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!audioState.duration) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    seekAudio(ratio * audioState.duration);
  };

  const handleQuickFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    await loadLocalAudioFileDirectly(file);
    setIsPlayerExpanded(true);
    e.target.value = '';
  };

  return (
    <div className="fixed bottom-16 left-0 right-0 z-30 lg:bottom-0 lg:left-60 border-t border-zinc-800/90 bg-[#111114]/95 backdrop-blur-xl shadow-2xl">
      <input
        ref={fileInputRef}
        type="file"
        accept="audio/*"
        onChange={handleQuickFileUpload}
        className="hidden"
      />

      {/* Expandable Audio Studio DSP Drawer */}
      {isPlayerExpanded && (
        <div className="max-h-[68vh] overflow-y-auto border-b border-zinc-800/80 bg-[#141418] px-4 py-4 sm:px-6">
          <div className="mx-auto max-w-6xl space-y-4">
            {/* Header Row: Track Selector & Quick Local Audio Load */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2 min-w-0">
                <h3 className="text-sm font-semibold text-white">Estudio de Audio y Ensayo</h3>
                {activeAudioSong && (
                  <span className="text-xs text-zinc-400">
                    · {activeAudioSong.title}
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {activeAudioSong && activeAudioSong.audioTracks.length > 1 && (
                  <select
                    value={activeAudioTrack?.id ?? ''}
                    onChange={(e) => {
                      const trk = activeAudioSong.audioTracks.find((t) => t.id === e.target.value);
                      if (trk) loadAudioTrack(activeAudioSong, trk, true);
                    }}
                    aria-label="Seleccionar pista de audio"
                    className="h-9 rounded-lg border border-zinc-800 bg-[#09090b] px-3 text-xs text-zinc-200 focus:border-blue-500 focus:outline-none"
                  >
                    {activeAudioSong.audioTracks.map((trk) => (
                      <option key={trk.id} value={trk.id}>
                        {trk.name} ({trk.category})
                      </option>
                    ))}
                  </select>
                )}

                <button
                  type="button"
                  disabled={mp3Progress !== null || (!audioState.isLoaded && !activeAudioTrack)}
                  onClick={handleDownloadCurrentMp3}
                  className="flex h-9 items-center gap-1.5 rounded-lg bg-emerald-600 px-3 text-xs font-semibold text-white hover:bg-emerald-500 transition whitespace-nowrap disabled:opacity-50"
                  title="Descargar pista actual en MP3 de alta calidad (320 kbps) con el tono y tempo aplicados para escuchar sin internet"
                >
                  {mp3Progress !== null ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span className="font-mono tabular-nums">MP3 {mp3Progress}%</span>
                    </>
                  ) : (
                    <>
                      <Download className="w-3.5 h-3.5" />
                      <span>Descargar MP3 (320k)</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="flex h-9 items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-3 text-xs font-medium text-zinc-200 hover:border-blue-500/60 hover:text-white transition whitespace-nowrap"
                >
                  <FolderOpen className="w-3.5 h-3.5 text-blue-400" />
                  <span>Cargar MP3/WAV local</span>
                </button>
              </div>
            </div>

            {audioError && (
              <div className="rounded-lg border border-red-500/40 bg-red-950/30 px-3 py-2 text-xs text-red-300">
                {audioError}
              </div>
            )}

            {/* Interactive Waveform Timeline with A-B Loop Region */}
            <div className="rounded-xl border border-zinc-800/80 bg-[#09090b] p-3">
              <div className="mb-2 flex items-center justify-between text-[11px] font-mono tabular-nums text-zinc-400">
                <span>{formatTime(audioState.currentTime)}</span>
                <span className="text-zinc-500">
                  {audioState.loopEnabled && audioState.loopA !== null && audioState.loopB !== null
                    ? `Bucle activo: ${formatTime(audioState.loopA)} — ${formatTime(audioState.loopB)}`
                    : audioState.isLoaded
                      ? 'Haz clic en la onda para saltar a cualquier punto'
                      : 'Presiona Play para inicializar el motor DSP'}
                </span>
                <span>{formatTime(audioState.duration)}</span>
              </div>

              <div
                onClick={handleWaveformClick}
                role="slider"
                aria-label="Línea de tiempo del audio"
                aria-valuemin={0}
                aria-valuemax={Math.round(audioState.duration)}
                aria-valuenow={Math.round(audioState.currentTime)}
                tabIndex={0}
                className="relative flex h-14 cursor-pointer items-center gap-[2px] overflow-hidden rounded-lg bg-zinc-950 px-1.5 select-none"
              >
                {/* Loop A-B Shaded Region */}
                {loopAPct !== null && loopBPct !== null && loopBPct > loopAPct && (
                  <div
                    className={`pointer-events-none absolute inset-y-0 z-10 border-x ${
                      audioState.loopEnabled
                        ? 'border-amber-400 bg-amber-500/15'
                        : 'border-zinc-500 bg-zinc-500/10'
                    }`}
                    style={{ left: `${loopAPct}%`, width: `${loopBPct - loopAPct}%` }}
                  />
                )}
                {loopAPct !== null && loopBPct === null && (
                  <div
                    className="pointer-events-none absolute inset-y-0 z-10 w-0.5 bg-amber-400"
                    style={{ left: `${loopAPct}%` }}
                  />
                )}

                {/* Waveform Bars */}
                {(audioState.peaks.length > 0
                  ? audioState.peaks
                  : Array.from({ length: 64 }, (_, i) => 0.2 + ((i * 7) % 10) * 0.04)
                ).map((peak, idx, arr) => {
                  const barPct = (idx / arr.length) * 100;
                  const played = barPct <= progressPct;
                  return (
                    <div
                      key={idx}
                      className={`flex-1 rounded-full transition-colors ${
                        played ? 'bg-blue-500' : 'bg-zinc-700/80'
                      }`}
                      style={{ height: `${Math.max(16, Math.round(peak * 88))}%` }}
                    />
                  );
                })}

                {/* Playhead */}
                <div
                  className="pointer-events-none absolute inset-y-0 z-20 w-0.5 bg-white shadow-[0_0_8px_rgba(255,255,255,0.6)]"
                  style={{ left: `${progressPct}%` }}
                />
              </div>
            </div>

            {/* 4 DSP Control Modules Grid */}
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
              {/* 1. Pitch Shifter */}
              <div className="flex flex-col justify-between rounded-xl border border-zinc-800/80 bg-[#18181b] p-3.5">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs font-semibold text-white">Pitch Shifter (Tono)</p>
                    <p className="text-[11px] text-zinc-400">Sin alterar velocidad</p>
                  </div>
                  <div className="text-right font-mono tabular-nums">
                    <span className="text-sm font-bold text-amber-400">
                      {formatSemitoneOffset(audioState.pitchSemitones)} st
                    </span>
                    {shiftedKey && (
                      <p className="text-[11px] text-zinc-400">Tono {shiftedKey}</p>
                    )}
                  </div>
                </div>

                <div className="mt-3 space-y-2.5">
                  <input
                    type="range"
                    min={-6}
                    max={6}
                    step={1}
                    value={audioState.pitchSemitones}
                    onChange={(e) => setPitchSemitones(Number(e.target.value))}
                    aria-label="Desplazamiento de tono en semitonos"
                    className="stage-slider amber-slider w-full"
                  />
                  <div className="flex items-center justify-between gap-1.5">
                    <button
                      type="button"
                      onClick={() => setPitchSemitones(audioState.pitchSemitones - 1)}
                      className="flex-1 rounded-lg border border-zinc-700 bg-[#09090b] py-1.5 font-mono text-xs font-semibold text-zinc-200 hover:bg-zinc-800 active:scale-95"
                    >
                      -1 st
                    </button>
                    <button
                      type="button"
                      onClick={() => setPitchSemitones(0)}
                      className="flex items-center justify-center gap-1 rounded-lg border border-zinc-700 bg-[#09090b] px-2.5 py-1.5 text-xs text-zinc-300 hover:text-white"
                      title="Restablecer tono"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>Reset</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setPitchSemitones(audioState.pitchSemitones + 1)}
                      className="flex-1 rounded-lg border border-zinc-700 bg-[#09090b] py-1.5 font-mono text-xs font-semibold text-zinc-200 hover:bg-zinc-800 active:scale-95"
                    >
                      +1 st
                    </button>
                  </div>
                </div>
              </div>

              {/* 2. Time Stretcher */}
              <div className="flex flex-col justify-between rounded-xl border border-zinc-800/80 bg-[#18181b] p-3.5">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs font-semibold text-white">Velocidad (Tempo)</p>
                    <p className="text-[11px] text-zinc-400">Sin alterar afinación</p>
                  </div>
                  <div className="text-right font-mono tabular-nums">
                    <span className="text-sm font-bold text-blue-400">
                      {Math.round(audioState.tempo * 100)}%
                    </span>
                    <p className="text-[11px] text-zinc-400">~{effectiveBpm} BPM</p>
                  </div>
                </div>

                <div className="mt-3 space-y-2.5">
                  <input
                    type="range"
                    min={50}
                    max={125}
                    step={1}
                    value={Math.round(audioState.tempo * 100)}
                    onChange={(e) => setAudioTempo(Number(e.target.value) / 100)}
                    aria-label="Velocidad de reproducción"
                    className="stage-slider w-full"
                  />
                  <div className="grid grid-cols-4 gap-1">
                    {[0.75, 0.85, 1.0, 1.1].map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setAudioTempo(preset)}
                        className={`rounded-lg py-1.5 font-mono text-[11px] font-medium transition ${
                          Math.abs(audioState.tempo - preset) < 0.015
                            ? 'bg-blue-600 text-white'
                            : 'border border-zinc-800 bg-[#09090b] text-zinc-300 hover:bg-zinc-800'
                        }`}
                      >
                        {preset.toFixed(2).replace(/0$/, '')}x
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* 3. Loop A-B Practice */}
              <div className="flex flex-col justify-between rounded-xl border border-zinc-800/80 bg-[#18181b] p-3.5">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs font-semibold text-white">Bucle A-B</p>
                    <p className="text-[11px] text-zinc-400">Repite coro o puente</p>
                  </div>
                  <span className="font-mono text-[11px] tabular-nums text-zinc-400">
                    {audioState.loopA !== null ? formatTime(audioState.loopA) : '--:--'} /{' '}
                    {audioState.loopB !== null ? formatTime(audioState.loopB) : '--:--'}
                  </span>
                </div>

                <div className="mt-3 grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={setLoopA}
                    disabled={!audioState.isLoaded}
                    className={`rounded-lg border py-2 font-mono text-xs font-semibold transition disabled:opacity-40 ${
                      audioState.loopA !== null
                        ? 'border-amber-500/60 bg-amber-500/10 text-amber-300'
                        : 'border-zinc-700 bg-[#09090b] text-zinc-200 hover:bg-zinc-800'
                    }`}
                  >
                    Marcar A
                  </button>
                  <button
                    type="button"
                    onClick={setLoopB}
                    disabled={!audioState.isLoaded}
                    className={`rounded-lg border py-2 font-mono text-xs font-semibold transition disabled:opacity-40 ${
                      audioState.loopB !== null
                        ? 'border-amber-500/60 bg-amber-500/10 text-amber-300'
                        : 'border-zinc-700 bg-[#09090b] text-zinc-200 hover:bg-zinc-800'
                    }`}
                  >
                    Marcar B
                  </button>
                  <button
                    type="button"
                    onClick={toggleLoopEnabled}
                    disabled={audioState.loopA === null || audioState.loopB === null}
                    className={`flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-medium transition disabled:opacity-40 ${
                      audioState.loopEnabled
                        ? 'bg-amber-500 text-zinc-950 font-semibold'
                        : 'border border-zinc-700 bg-[#09090b] text-zinc-300 hover:bg-zinc-800'
                    }`}
                  >
                    <Repeat className="w-3.5 h-3.5" />
                    <span>{audioState.loopEnabled ? 'Activo' : 'Activar'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={clearLoop}
                    disabled={audioState.loopA === null && audioState.loopB === null}
                    className="rounded-lg border border-zinc-800 bg-[#09090b] py-1.5 text-xs text-zinc-400 hover:text-zinc-200 disabled:opacity-40"
                  >
                    Limpiar
                  </button>
                </div>
              </div>

              {/* 4. Integrated Visual & Audio Metronome */}
              <div className="flex flex-col justify-between rounded-xl border border-zinc-800/80 bg-[#18181b] p-3.5">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs font-semibold text-white">Metrónomo</p>
                    <div className="mt-1 flex items-center gap-1.5">
                      {Array.from({ length: totalBeats }).map((_, idx) => {
                        const lit = metroRunning && activeBeat === idx;
                        return (
                          <span
                            key={idx}
                            className={`h-2.5 w-2.5 rounded-full transition-transform duration-75 ${
                              lit
                                ? idx === 0
                                  ? 'scale-125 bg-amber-400 shadow-[0_0_10px_rgba(245,158,11,0.9)]'
                                  : 'scale-110 bg-blue-400 shadow-[0_0_8px_rgba(59,130,246,0.9)]'
                                : 'bg-zinc-700'
                            }`}
                          />
                        );
                      })}
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    <select
                      value={metroTimeSig}
                      onChange={(e) => setMetroTimeSig(e.target.value as TimeSignature)}
                      aria-label="Compás del metrónomo"
                      className="rounded border border-zinc-800 bg-[#09090b] px-1.5 py-1 font-mono text-[11px] text-zinc-300"
                    >
                      <option value="4/4">4/4</option>
                      <option value="6/8">6/8</option>
                      <option value="3/4">3/4</option>
                      <option value="2/4">2/4</option>
                    </select>
                    <button
                      type="button"
                      onClick={() => setMetroMuted(!metroMuted)}
                      className="flex h-7 w-7 items-center justify-center rounded border border-zinc-800 bg-[#09090b] text-zinc-300 hover:text-white"
                      title={metroMuted ? 'Activar sonido del click' : 'Modo visual silencioso'}
                    >
                      {metroMuted ? <VolumeX className="w-3.5 h-3.5 text-amber-400" /> : <Volume2 className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                </div>

                <div className="mt-2.5 flex items-center justify-between gap-2">
                  <div className="flex items-center rounded-lg border border-zinc-800 bg-[#09090b] p-0.5">
                    <button
                      type="button"
                      onClick={() => setMetroBpm(metroBpm - 1)}
                      className="h-7 w-7 rounded font-mono text-xs text-zinc-300 hover:bg-zinc-800"
                    >
                      -
                    </button>
                    <span className="px-2 font-mono text-xs font-bold tabular-nums text-white">
                      {metroBpm}
                    </span>
                    <button
                      type="button"
                      onClick={() => setMetroBpm(metroBpm + 1)}
                      className="h-7 w-7 rounded font-mono text-xs text-zinc-300 hover:bg-zinc-800"
                    >
                      +
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={tapTempo}
                    className="h-8 rounded-lg border border-zinc-700 bg-[#09090b] px-2.5 font-mono text-xs font-medium text-zinc-200 hover:border-blue-500 active:scale-95 transition whitespace-nowrap"
                  >
                    Tap
                  </button>

                  <button
                    type="button"
                    onClick={toggleMetronome}
                    className={`flex h-8 items-center gap-1 rounded-lg px-3 text-xs font-semibold transition whitespace-nowrap ${
                      metroRunning
                        ? 'bg-amber-500 text-zinc-950'
                        : 'bg-zinc-800 text-zinc-100 hover:bg-zinc-700'
                    }`}
                  >
                    {metroRunning ? 'Parar' : 'Click'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Compact Persistent Bottom Transport Bar */}
      <div className="flex h-16 items-center justify-between gap-3 px-3 sm:px-5">
        {/* Left: Play + Track Info */}
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <button
            type="button"
            onClick={toggleAudioPlay}
            disabled={isAudioLoading || (!activeAudioTrack && !audioState.isLoaded)}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-blue-600 text-white hover:bg-blue-500 active:scale-95 transition disabled:opacity-50"
            aria-label={audioState.isPlaying ? 'Pausar audio' : 'Reproducir audio'}
          >
            {isAudioLoading ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : audioState.isPlaying ? (
              <Pause className="w-4 h-4" />
            ) : (
              <Play className="w-4 h-4 translate-x-0.5" />
            )}
          </button>

          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-semibold text-white sm:text-sm">
              {activeAudioTrack?.name ?? 'Sin pista seleccionada'}
            </p>
            <div className="flex items-center gap-1.5 text-[11px] text-zinc-400 font-mono tabular-nums truncate">
              <span className="truncate">{activeAudioSong?.title ?? 'Audio local'}</span>
              <span>·</span>
              <span>
                {formatTime(audioState.currentTime)} / {formatTime(audioState.duration)}
              </span>
            </div>
          </div>
        </div>

        {/* Center: Compact Progress + DSP Indicators (Desktop/Tablet) */}
        <div className="hidden md:flex items-center gap-4">
          <div className="flex items-center gap-2 font-mono text-xs tabular-nums">
            <span className={audioState.pitchSemitones !== 0 ? 'text-amber-400 font-semibold' : 'text-zinc-400'}>
              Tono {formatSemitoneOffset(audioState.pitchSemitones)}st
            </span>
            <span className="text-zinc-700">/</span>
            <span className={Math.abs(audioState.tempo - 1) > 0.01 ? 'text-blue-400 font-semibold' : 'text-zinc-400'}>
              {Math.round(audioState.tempo * 100)}%
            </span>
            {audioState.loopEnabled && (
              <>
                <span className="text-zinc-700">/</span>
                <span className="text-amber-400 font-semibold">Loop A-B</span>
              </>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            <Volume2 className="w-3.5 h-3.5 text-zinc-400" />
            <input
              type="range"
              min={0}
              max={100}
              value={Math.round(audioState.volume * 100)}
              onChange={(e) => setAudioVolume(Number(e.target.value) / 100)}
              aria-label="Volumen maestro"
              className="stage-slider w-20"
            />
          </div>
        </div>

        {/* Right: Metronome Quick Pulse + Expand Studio Button */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={toggleMetronome}
            className={`hidden sm:flex h-9 items-center gap-2 rounded-lg border px-2.5 font-mono text-xs tabular-nums transition ${
              metroRunning
                ? 'border-amber-500/60 bg-amber-500/10 text-amber-300'
                : 'border-zinc-800 bg-zinc-900 text-zinc-300 hover:text-white'
            }`}
            title="Activar o detener metrónomo"
          >
            <span
              className={`h-2 w-2 rounded-full ${
                metroRunning && activeBeat === 0
                  ? 'bg-amber-400'
                  : metroRunning && activeBeat > 0
                    ? 'bg-blue-400'
                    : 'bg-zinc-600'
              }`}
            />
            <span>{metroBpm} BPM</span>
          </button>

          <button
            type="button"
            onClick={() => setIsPlayerExpanded(!isPlayerExpanded)}
            className={`flex h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-medium transition whitespace-nowrap ${
              isPlayerExpanded
                ? 'border-blue-500/60 bg-blue-600/15 text-blue-300'
                : 'border-zinc-700 bg-zinc-900 text-zinc-200 hover:border-zinc-600 hover:text-white'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span className="hidden xs:inline">Estudio DSP</span>
            {isPlayerExpanded ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>
    </div>
  );
};
