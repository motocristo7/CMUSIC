import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Camera,
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  FileImage,
  FileText,
  Headphones,
  Link2,
  Loader2,
  Music2,
  Pencil,
  Play,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Upload,
  X,
  Youtube,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { getProjectMeta, Song, SONG_TAGS, SongAudioTrack, SongTag } from '../types';
import {
  ALL_MUSICAL_KEYS,
  isSafeHttpUrl,
  semitonesBetweenKeys,
  shouldUseFlats,
  transposeChordPro,
} from '../utils/chords';
import { detectAudioPlatform } from '../utils/mediaLinks';
import { buildChartSectionsFromChordPro } from '../utils/staffNotation';
import {
  fetchRealLyricsAndChords,
  isPlaceholderOrEmptyChordPro,
} from '../utils/lyricsChordsApi';
import { ChordSheetViewer } from './ChordSheetViewer';
import { PendingSongResource, SongEditorModal } from './SongEditorModal';
import { StaffChartBuilder } from './StaffChartBuilder';

type DetailSection = 'chords' | 'staff' | 'audio' | 'attachments';

export const SongsView: React.FC = () => {
  const {
    songs,
    projects,
    activeProject,
    setActiveProject,
    canEditWorkspace,
    selectedSongId,
    setSelectedSongId,
    addSong,
    updateSong,
    deleteSong,
    addSongAttachment,
    removeSongAttachment,
    addSongAudioTrack,
    removeSongAudioTrack,
    activeAudioTrack,
    audioState,
    loadAudioTrack,
    exportSongTrackToMp3,
    setIsPlayerExpanded,
    syncMetronomeToSong,
    openAttachment,
  } = useApp();

  const [search, setSearch] = useState('');
  const [activeTag, setActiveTag] = useState<'Todas' | SongTag>('Todas');
  const [detailTab, setDetailTab] = useState<DetailSection>('chords');
  const [showEditor, setShowEditor] = useState(false);
  const [editingSong, setEditingSong] = useState<Song | null>(null);

  // Upload states
  const [newAudioName, setNewAudioName] = useState('');
  const [newAudioCategory, setNewAudioCategory] =
    useState<SongAudioTrack['category']>('Referencia');
  const [uploadingAudio, setUploadingAudio] = useState(false);

  const [newLinkName, setNewLinkName] = useState('');
  const [newLinkUrl, setNewLinkUrl] = useState('');
  const [newAudioLinkName, setNewAudioLinkName] = useState('');
  const [newAudioLinkUrl, setNewAudioLinkUrl] = useState('');
  const [showQuickAudioLinkBar, setShowQuickAudioLinkBar] = useState(false);
  const [expandedEmbedId, setExpandedEmbedId] = useState<string | null>(null);
  const [mediaToast, setMediaToast] = useState<string | null>(null);
  const [uploadingAtt, setUploadingAtt] = useState(false);
  const [downloadingTrackId, setDownloadingTrackId] = useState<string | null>(null);
  const [downloadTrackPct, setDownloadTrackPct] = useState(0);
  const [fetchingSongChords, setFetchingSongChords] = useState(false);
  const [songChordsNotice, setSongChordsNotice] = useState<{
    songId: string;
    type: 'success' | 'info' | 'error';
    message: string;
    sourceUrl?: string;
  } | null>(null);

  const audioFileRef = useRef<HTMLInputElement | null>(null);
  const docFileRef = useRef<HTMLInputElement | null>(null);
  const pdfOnlyRef = useRef<HTMLInputElement | null>(null);
  const cameraPhotoRef = useRef<HTMLInputElement | null>(null);
  const autoFetchedSongsRef = useRef<Set<string>>(new Set());
  const chordsAbortRef = useRef<AbortController | null>(null);

  const showMediaFeedback = (msg: string) => {
    setMediaToast(msg);
    window.setTimeout(() => setMediaToast(null), 3500);
  };

  const selectedSong = useMemo(
    () => songs.find((s) => s.id === selectedSongId) ?? null,
    [songs, selectedSongId]
  );

  const handleFetchRealLyricsChords = useCallback(
    async (song: Song, isAuto = false) => {
      if (!song.title.trim()) return;
      chordsAbortRef.current?.abort();
      const controller = new AbortController();
      chordsAbortRef.current = controller;
      setFetchingSongChords(true);
      if (!isAuto) {
        setSongChordsNotice(null);
      }

      try {
        const cleanArtist =
          song.artist && song.artist.toLowerCase() !== 'autor desconocido'
            ? song.artist
            : undefined;
        const result = await fetchRealLyricsAndChords(
          song.title,
          cleanArtist,
          controller.signal
        );
        if (controller.signal.aborted) return;

        if (result.found && result.chordPro.trim()) {
          const nextChordPro = result.chordPro.trim();
          const nextKey =
            result.originalKey && ALL_MUSICAL_KEYS.includes(result.originalKey)
              ? result.originalKey
              : song.originalKey;

          updateSong(song.id, {
            chordPro: nextChordPro,
            originalKey: nextKey,
            ...(result.bpm ? { bpm: result.bpm } : {}),
            ...(result.timeSignature ? { timeSignature: result.timeSignature } : {}),
            ...(result.artist && (!song.artist || song.artist === 'Autor desconocido')
              ? { artist: result.artist }
              : {}),
            chartSections: buildChartSectionsFromChordPro(nextChordPro, nextKey),
          });

          const sourceLabel = result.sourceName || 'Catálogo de acordes';
          setSongChordsNotice({
            songId: song.id,
            type: result.hasChords ? 'success' : 'info',
            message: result.hasChords
              ? `Letra y acordes reales cargados (${sourceLabel}${
                  result.originalKey ? ` · Tono ${result.originalKey}` : ''
                }).`
              : `Letra oficial cargada (${sourceLabel}). No se encontraron acordes públicos para este tema.`,
            sourceUrl:
              result.sourceUrl && isSafeHttpUrl(result.sourceUrl) ? result.sourceUrl : undefined,
          });
        } else if (!isAuto) {
          setSongChordsNotice({
            songId: song.id,
            type: 'info',
            message:
              'No encontramos acordes públicos en línea para este tema. Puedes editar la letra y acordes manualmente.',
          });
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        if (!isAuto) {
          setSongChordsNotice({
            songId: song.id,
            type: 'error',
            message: 'No se pudo consultar la letra y acordes en este momento. Intenta de nuevo.',
          });
        }
      } finally {
        if (!controller.signal.aborted) {
          setFetchingSongChords(false);
        }
      }
    },
    [updateSong]
  );

  // Automatically fetch real lyrics & chords when opening a song whose sheet is still placeholder/empty
  useEffect(() => {
    if (!selectedSong || !canEditWorkspace || detailTab !== 'chords') return;
    if (!isPlaceholderOrEmptyChordPro(selectedSong.chordPro)) return;
    if (autoFetchedSongsRef.current.has(selectedSong.id)) return;

    autoFetchedSongsRef.current.add(selectedSong.id);
    void handleFetchRealLyricsChords(selectedSong, true);
  }, [selectedSong, canEditWorkspace, detailTab, handleFetchRealLyricsChords]);

  useEffect(() => {
    return () => {
      chordsAbortRef.current?.abort();
    };
  }, []);

  const filteredSongs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return songs.filter((song) => {
      const matchesProject = activeProject === 'all' || song.projects.includes(activeProject);
      const matchesTag = activeTag === 'Todas' || song.tags.includes(activeTag);
      const matchesQuery =
        !q ||
        song.title.toLowerCase().includes(q) ||
        song.artist.toLowerCase().includes(q) ||
        (song.genre?.toLowerCase().includes(q) ?? false) ||
        song.originalKey.toLowerCase().includes(q);
      return matchesProject && matchesTag && matchesQuery;
    });
  }, [songs, activeProject, search, activeTag]);

  const handleAudioUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !selectedSong) return;
    setUploadingAudio(true);
    try {
      const trackName = newAudioName.trim() || file.name.replace(/\.[^/.]+$/, '');
      const created = await addSongAudioTrack(selectedSong.id, {
        name: trackName,
        category: newAudioCategory,
        file,
      });
      setNewAudioName('');
      await loadAudioTrack(selectedSong, created, true);
      setIsPlayerExpanded(true);
    } finally {
      setUploadingAudio(false);
      e.target.value = '';
    }
  };

  const handleAttachmentFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !selectedSong) return;
    setUploadingAtt(true);
    try {
      const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
      await addSongAttachment(selectedSong.id, {
        name: file.name,
        type: isPdf ? 'pdf' : 'image',
        file,
      });
      showMediaFeedback(isPdf ? `PDF "${file.name}" agregado al tema.` : `Imagen "${file.name}" agregada al tema.`);
    } finally {
      setUploadingAtt(false);
      e.target.value = '';
    }
  };

  const handleCameraPhotoCapture = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !selectedSong) return;
    setUploadingAtt(true);
    try {
      const timestamp = new Date().toLocaleTimeString('es-VE', {
        hour: '2-digit',
        minute: '2-digit',
      });
      const photoName =
        file.name && !file.name.startsWith('image.')
          ? file.name
          : `Foto ${selectedSong.title} (${timestamp})`;
      await addSongAttachment(selectedSong.id, {
        name: photoName,
        type: 'image',
        file,
      });
      showMediaFeedback(`Foto guardada en "${selectedSong.title}".`);
      setDetailTab('attachments');
    } finally {
      setUploadingAtt(false);
      e.target.value = '';
    }
  };

  const handlePdfOnlyUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !selectedSong) return;
    setUploadingAtt(true);
    try {
      await addSongAttachment(selectedSong.id, {
        name: file.name,
        type: 'pdf',
        file,
      });
      showMediaFeedback(`PDF "${file.name}" agregado a "${selectedSong.title}".`);
      setDetailTab('attachments');
    } finally {
      setUploadingAtt(false);
      e.target.value = '';
    }
  };

  const handleAddAudioPlatformLink = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSong || !newAudioLinkUrl.trim()) return;
    const candidate = newAudioLinkUrl.trim().startsWith('http')
      ? newAudioLinkUrl.trim()
      : `https://${newAudioLinkUrl.trim()}`;
    if (!isSafeHttpUrl(candidate)) return;
    const detected = detectAudioPlatform(candidate);
    await addSongAttachment(selectedSong.id, {
      name: newAudioLinkName.trim() || `${detected.platform} — ${selectedSong.title}`,
      type: 'audio_link',
      platform: detected.platform,
      url: candidate,
    });
    setNewAudioLinkName('');
    setNewAudioLinkUrl('');
    setShowQuickAudioLinkBar(false);
    showMediaFeedback(`Enlace de ${detected.platform} agregado al tema.`);
    setDetailTab('audio');
  };

  const handleAddExternalLink = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSong || !newLinkUrl.trim()) return;
    const candidate = newLinkUrl.trim().startsWith('http')
      ? newLinkUrl.trim()
      : `https://${newLinkUrl.trim()}`;
    if (!isSafeHttpUrl(candidate)) return;
    const detected = detectAudioPlatform(candidate);
    const isAudioPlatform = detected.kind !== 'other';
    await addSongAttachment(selectedSong.id, {
      name:
        newLinkName.trim() ||
        (isAudioPlatform ? `${detected.platform} — ${selectedSong.title}` : 'Partitura externa'),
      type: isAudioPlatform ? 'audio_link' : 'link',
      platform: isAudioPlatform ? detected.platform : undefined,
      url: candidate,
    });
    setNewLinkName('');
    setNewLinkUrl('');
    showMediaFeedback('Enlace agregado al tema.');
  };

  const savePendingResourcesForSong = async (
    songId: string,
    resources?: PendingSongResource[]
  ) => {
    if (!resources || resources.length === 0) return;
    for (const res of resources) {
      await addSongAttachment(songId, {
        name: res.name,
        type: res.type,
        platform: res.platform,
        file: res.file,
        url: res.url,
      });
    }
  };

  // Song Detail View
  if (selectedSong) {
    const audioLinks = selectedSong.attachments.filter((a) => a.type === 'audio_link');
    const documentAttachments = selectedSong.attachments.filter((a) => a.type !== 'audio_link');
    const audioTabCount = selectedSong.audioTracks.length + audioLinks.length;

    return (
      <div className="space-y-6">
        {/* Top Bar */}
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5">
            <button
              type="button"
              onClick={() => setSelectedSongId(null)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-400 hover:text-white transition"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Volver al repertorio</span>
            </button>

            <h1 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
              {selectedSong.title}
            </h1>

            <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-400">
              <span>{selectedSong.artist}</span>
              {selectedSong.genre && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-zinc-200 font-medium">{selectedSong.genre}</span>
                </>
              )}
              <span aria-hidden="true">·</span>
              <span className="font-mono text-amber-400 font-semibold">
                Tono {selectedSong.originalKey}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">{selectedSong.bpm} BPM</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">{selectedSong.timeSignature}</span>
              <span aria-hidden="true">·</span>
              <span className="text-blue-400 font-medium">
                {selectedSong.projects.length > 0
                  ? selectedSong.projects.map((p) => getProjectMeta(p, projects).shortName).join(' / ')
                  : 'General'}
              </span>
              <span aria-hidden="true">·</span>
              <span>{selectedSong.tags.join(' / ')}</span>
              {selectedSong.sourceUrl && isSafeHttpUrl(selectedSong.sourceUrl) && (
                <>
                  <span aria-hidden="true">·</span>
                  <a
                    href={selectedSong.sourceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-blue-400 hover:text-blue-300 underline underline-offset-2"
                  >
                    <span>Referencia</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                syncMetronomeToSong(selectedSong.bpm, selectedSong.timeSignature);
                setIsPlayerExpanded(true);
              }}
              className="flex h-10 items-center gap-1.5 rounded-lg border border-zinc-800 bg-[#18181b] px-3.5 text-xs font-medium text-zinc-200 hover:border-blue-500/60 hover:text-white transition whitespace-nowrap"
            >
              <Clock className="w-3.5 h-3.5 text-amber-400" />
              <span>Sincronizar Metrónomo ({selectedSong.bpm})</span>
            </button>

            {selectedSong.audioTracks[0] && (
              <button
                type="button"
                onClick={() => {
                  loadAudioTrack(selectedSong, selectedSong.audioTracks[0], true);
                  setIsPlayerExpanded(true);
                }}
                className="flex h-10 items-center gap-1.5 rounded-lg bg-blue-600 px-4 text-xs font-semibold text-white hover:bg-blue-500 transition whitespace-nowrap"
              >
                <Play className="w-3.5 h-3.5 translate-x-0.5" />
                <span>Estudiar Audio</span>
              </button>
            )}

            {canEditWorkspace && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setEditingSong(selectedSong);
                    setShowEditor(true);
                  }}
                  className="flex h-10 w-10 items-center justify-center rounded-lg border border-zinc-800 bg-[#18181b] text-zinc-300 hover:border-zinc-700 hover:text-white"
                  title="Editar canción"
                >
                  <Pencil className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => deleteSong(selectedSong.id)}
                  className="flex h-10 w-10 items-center justify-center rounded-lg border border-zinc-800 bg-[#18181b] text-zinc-400 hover:border-red-500/50 hover:text-red-400"
                  title="Eliminar canción"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </>
            )}
          </div>
        </div>

        {/* Quick Song Media Capture Bar: Camera Photo, PDF Upload, YouTube / Audio Links */}
        {canEditWorkspace && (
          <div className="rounded-xl border border-zinc-800/90 bg-[#141418] p-3.5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <span className="text-xs font-medium text-zinc-400">
                Recursos rápidos del tema:
              </span>

              <div className="flex flex-wrap items-center gap-2">
                <input
                  ref={cameraPhotoRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  onChange={handleCameraPhotoCapture}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={uploadingAtt}
                  onClick={() => cameraPhotoRef.current?.click()}
                  className="flex h-9 items-center gap-1.5 rounded-lg border border-blue-500/40 bg-blue-600/15 px-3 text-xs font-semibold text-blue-300 hover:bg-blue-600/25 transition disabled:opacity-50 whitespace-nowrap"
                >
                  <Camera className="w-3.5 h-3.5" />
                  <span>Tomar Foto</span>
                </button>

                <input
                  ref={pdfOnlyRef}
                  type="file"
                  accept="application/pdf,.pdf"
                  onChange={handlePdfOnlyUpload}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={uploadingAtt}
                  onClick={() => pdfOnlyRef.current?.click()}
                  className="flex h-9 items-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 text-xs font-semibold text-amber-300 hover:bg-amber-500/20 transition disabled:opacity-50 whitespace-nowrap"
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>Subir PDF</span>
                </button>

                <button
                  type="button"
                  onClick={() => setShowQuickAudioLinkBar((v) => !v)}
                  className={`flex h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold transition whitespace-nowrap ${
                    showQuickAudioLinkBar
                      ? 'border-red-500/60 bg-red-600/20 text-red-200'
                      : 'border-red-500/35 bg-red-600/10 text-red-300 hover:bg-red-600/20'
                  }`}
                >
                  <Youtube className="w-3.5 h-3.5" />
                  <span>Link YouTube / Audio</span>
                </button>
              </div>
            </div>

            {showQuickAudioLinkBar && (
              <form
                onSubmit={handleAddAudioPlatformLink}
                className="grid grid-cols-1 sm:grid-cols-12 gap-2 border-t border-zinc-800/80 pt-3"
              >
                <input
                  type="text"
                  value={newAudioLinkName}
                  onChange={(e) => setNewAudioLinkName(e.target.value)}
                  placeholder="Nombre (ej. Video oficial / Pista Spotify)"
                  className="sm:col-span-4 h-9 rounded-lg border border-zinc-800 bg-[#09090b] px-3 text-xs text-white placeholder:text-zinc-500 focus:border-blue-500 focus:outline-none"
                />
                <input
                  type="url"
                  required
                  value={newAudioLinkUrl}
                  onChange={(e) => setNewAudioLinkUrl(e.target.value)}
                  placeholder="Pega link de YouTube, Spotify, SoundCloud, Apple Music, Deezer..."
                  className="sm:col-span-6 h-9 rounded-lg border border-zinc-800 bg-[#09090b] px-3 text-xs text-white placeholder:text-zinc-500 focus:border-blue-500 focus:outline-none"
                />
                <button
                  type="submit"
                  className="sm:col-span-2 flex h-9 items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-3 text-xs font-semibold text-white hover:bg-blue-500 transition"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Guardar</span>
                </button>
              </form>
            )}

            {mediaToast && (
              <div className="flex items-center justify-between gap-2 rounded-lg border border-emerald-500/40 bg-emerald-950/35 px-3 py-2 text-xs text-emerald-200">
                <span className="flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  {mediaToast}
                </span>
                <button
                  type="button"
                  onClick={() => setMediaToast(null)}
                  className="text-emerald-300 hover:text-white"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>
        )}

        {/* Section Tabs */}
        <div className="flex items-center gap-1 overflow-x-auto border-b border-zinc-800/80">
          {(
            [
              { id: 'chords', label: 'Letra y Acordes', count: null },
              {
                id: 'staff',
                label: 'Pentagrama / Hoja',
                count: selectedSong.chartSections?.length ?? null,
              },
              { id: 'audio', label: 'Audios y Links', count: audioTabCount },
              { id: 'attachments', label: 'Fotos y PDFs', count: documentAttachments.length },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setDetailTab(tab.id)}
              className={`relative px-4 py-3 text-sm font-medium transition whitespace-nowrap ${
                detailTab === tab.id
                  ? 'text-white after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:bg-blue-500'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              {tab.label}
              {tab.count !== null && (
                <span className="ml-1.5 font-mono text-xs tabular-nums text-zinc-500">
                  ({tab.count})
                </span>
              )}
            </button>
          ))}
        </div>

        {/* Tab 1: ChordPro Viewer */}
        {detailTab === 'chords' && (
          <div className="space-y-3">
            {canEditWorkspace && (
              <div className="rounded-xl border border-zinc-800/90 bg-[#141418] px-4 py-3 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2.5">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-zinc-200">
                      Búsqueda automática de letra y acordes reales
                    </p>
                    <p className="text-[11px] text-zinc-400">
                      {fetchingSongChords
                        ? `Buscando letra oficial y acordes reales para "${selectedSong.title}"...`
                        : 'Busca o actualiza la letra y el cifrado armónico real de esta canción en un clic.'}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={fetchingSongChords}
                    onClick={() => void handleFetchRealLyricsChords(selectedSong, false)}
                    className="flex h-9 items-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/15 px-3.5 text-xs font-semibold text-amber-200 hover:bg-amber-500/25 transition disabled:opacity-50 whitespace-nowrap"
                  >
                    {fetchingSongChords ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>Buscando acordes...</span>
                      </>
                    ) : (
                      <>
                        <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                        <span>Buscar letra y acordes reales</span>
                      </>
                    )}
                  </button>
                </div>

                {songChordsNotice && songChordsNotice.songId === selectedSong.id && (
                  <div
                    className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs ${
                      songChordsNotice.type === 'success'
                        ? 'border-emerald-500/40 bg-emerald-950/35 text-emerald-200'
                        : songChordsNotice.type === 'info'
                          ? 'border-amber-500/40 bg-amber-950/30 text-amber-200'
                          : 'border-red-500/40 bg-red-950/30 text-red-200'
                    }`}
                  >
                    <span className="flex items-center gap-1.5">
                      {songChordsNotice.type === 'success' ? (
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                      ) : (
                        <AlertCircle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                      )}
                      <span>{songChordsNotice.message}</span>
                    </span>
                    <div className="flex items-center gap-2">
                      {songChordsNotice.sourceUrl && (
                        <a
                          href={songChordsNotice.sourceUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-300 hover:text-blue-200 underline underline-offset-2"
                        >
                          <span>Ver fuente</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={() => setSongChordsNotice(null)}
                        className="text-zinc-400 hover:text-white"
                        aria-label="Cerrar aviso"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            <ChordSheetViewer
              chordPro={selectedSong.chordPro}
              originalKey={selectedSong.originalKey}
            />
          </div>
        )}

        {/* Tab 2: Musical Staff / Lead Sheet Builder */}
        {detailTab === 'staff' && (
          <StaffChartBuilder
            song={selectedSong}
            title={selectedSong.title}
            artist={selectedSong.artist}
            originalKey={selectedSong.originalKey}
            bpm={selectedSong.bpm}
            timeSignature={selectedSong.timeSignature}
            chordPro={selectedSong.chordPro}
            sections={
              selectedSong.chartSections && selectedSong.chartSections.length > 0
                ? selectedSong.chartSections
                : buildChartSectionsFromChordPro(selectedSong.chordPro, selectedSong.originalKey)
            }
            editable={canEditWorkspace}
            onChangeSections={(nextSections) => {
              updateSong(selectedSong.id, { chartSections: nextSections });
            }}
            onApplyTransposedKey={(newKey, transposedSections) => {
              const diff = semitonesBetweenKeys(selectedSong.originalKey, newKey);
              const preferFlats = shouldUseFlats(newKey);
              updateSong(selectedSong.id, {
                originalKey: newKey,
                chartSections: transposedSections,
                chordPro:
                  diff !== 0
                    ? transposeChordPro(selectedSong.chordPro, diff, preferFlats)
                    : selectedSong.chordPro,
              });
            }}
            onOpenFullscreen={(svgDataUrl, label) => {
              openAttachment({
                id: `staff-preview-${selectedSong.id}`,
                name: label,
                type: 'image',
                url: svgDataUrl,
                addedAt: selectedSong.updatedAt,
              });
            }}
            onSaveAsAttachment={
              canEditWorkspace
                ? async (svgDataUrl, label) => {
                    await addSongAttachment(selectedSong.id, {
                      name: label,
                      type: 'image',
                      url: svgDataUrl,
                    });
                  }
                : undefined
            }
          />
        )}

        {/* Tab 2: Multitracks & Audio Guides */}
        {detailTab === 'audio' && (
          <div className="space-y-5">
            <div className="rounded-xl border border-zinc-800/90 bg-[#18181b] divide-y divide-zinc-800/80">
              {selectedSong.audioTracks.length === 0 ? (
                <div className="p-8 text-center text-sm text-zinc-400">
                  No hay audios adjuntos todavía. Sube una pista MP3/WAV para estudiarla con cambio de tono y tempo.
                </div>
              ) : (
                selectedSong.audioTracks.map((track) => {
                  const isCurrent = activeAudioTrack?.id === track.id;
                  const isPlayingNow = isCurrent && audioState.isPlaying;
                  return (
                    <div
                      key={track.id}
                      className="flex flex-wrap items-center justify-between gap-3 p-4 hover:bg-zinc-900/60 transition"
                    >
                      <div className="flex items-center gap-3.5 min-w-0 flex-1">
                        <button
                          type="button"
                          onClick={() => {
                            loadAudioTrack(selectedSong, track, true);
                            setIsPlayerExpanded(true);
                          }}
                          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg transition ${
                            isPlayingNow
                              ? 'bg-amber-500 text-zinc-950'
                              : 'bg-blue-600 text-white hover:bg-blue-500'
                          }`}
                          aria-label={`Reproducir ${track.name}`}
                        >
                          <Play className="w-4 h-4 translate-x-0.5" />
                        </button>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-white">{track.name}</p>
                          <p className="text-xs text-zinc-400">
                            {track.category} ·{' '}
                            {track.isDemoSynth
                              ? 'Pista sintetizada de demostración (Pitch/Tempo real)'
                              : 'Archivo de audio cargado'}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          disabled={downloadingTrackId !== null}
                          onClick={async () => {
                            setDownloadingTrackId(track.id);
                            setDownloadTrackPct(1);
                            try {
                              await exportSongTrackToMp3(selectedSong, track, (pct) =>
                                setDownloadTrackPct(pct)
                              );
                            } finally {
                              window.setTimeout(() => {
                                setDownloadingTrackId(null);
                                setDownloadTrackPct(0);
                              }, 400);
                            }
                          }}
                          className="flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-600/15 px-3 py-1.5 text-xs font-medium text-emerald-300 hover:bg-emerald-600/25 transition disabled:opacity-50 whitespace-nowrap"
                          title="Descargar esta pista en MP3 de alta calidad (320 kbps) para escuchar sin internet"
                        >
                          {downloadingTrackId === track.id ? (
                            <>
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              <span className="font-mono tabular-nums">{downloadTrackPct}%</span>
                            </>
                          ) : (
                            <>
                              <Download className="w-3.5 h-3.5" />
                              <span>MP3 320k</span>
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            loadAudioTrack(selectedSong, track, true);
                            setIsPlayerExpanded(true);
                          }}
                          className="rounded-lg border border-zinc-800 bg-[#09090b] px-3 py-1.5 text-xs font-medium text-zinc-200 hover:border-blue-500/60 hover:text-white transition"
                        >
                          {isCurrent ? 'Abierto en Estudio' : 'Abrir en Estudio DSP'}
                        </button>
                        {canEditWorkspace && (
                          <button
                            type="button"
                            onClick={() => {
                              void removeSongAudioTrack(selectedSong.id, track.id);
                              showMediaFeedback(`Audio "${track.name}" eliminado.`);
                            }}
                            className="flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-800 bg-[#09090b] text-zinc-400 hover:border-red-500/50 hover:bg-red-950/30 hover:text-red-400 transition"
                            title="Eliminar pista de audio"
                            aria-label={`Eliminar ${track.name}`}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* YouTube & External Audio Platform Links */}
            <div className="rounded-xl border border-zinc-800/90 bg-[#18181b] overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800/80 px-5 py-3.5">
                <div>
                  <h3 className="text-sm font-semibold text-white">
                    Enlaces de YouTube y Plataformas de Audio
                  </h3>
                  <p className="text-xs text-zinc-400">
                    YouTube, YouTube Music, Spotify, SoundCloud, Apple Music, Deezer y más.
                  </p>
                </div>
                <span className="font-mono text-xs text-zinc-400">
                  {audioLinks.length} enlace{audioLinks.length === 1 ? '' : 's'}
                </span>
              </div>

              {audioLinks.length === 0 ? (
                <div className="p-6 text-center text-xs text-zinc-500">
                  Aún no has agregado links de YouTube o plataformas de audio para este tema.
                </div>
              ) : (
                <div className="divide-y divide-zinc-800/80">
                  {audioLinks.map((att) => {
                    const detected = att.url ? detectAudioPlatform(att.url) : null;
                    const isEmbedOpen = expandedEmbedId === att.id;
                    return (
                      <div key={att.id} className="p-4 space-y-3 hover:bg-zinc-900/40 transition">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div className="flex items-center gap-3 min-w-0 flex-1">
                            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-red-500/30 bg-red-500/10 text-red-400">
                              <Youtube className="w-4 h-4" />
                            </div>
                            <div className="min-w-0">
                              <p className="truncate text-sm font-semibold text-white">{att.name}</p>
                              <p className="truncate text-xs text-zinc-400">
                                <span className="text-amber-400 font-medium">
                                  {att.platform || detected?.platform || 'Audio externo'}
                                </span>{' '}
                                · {att.addedAt}
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            {detected?.embedUrl && (
                              <button
                                type="button"
                                onClick={() =>
                                  setExpandedEmbedId(isEmbedOpen ? null : att.id)
                                }
                                className="flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-500 transition"
                              >
                                <Play className="w-3.5 h-3.5 translate-x-0.5" />
                                <span>{isEmbedOpen ? 'Ocultar' : 'Escuchar aquí'}</span>
                              </button>
                            )}
                            {att.url && isSafeHttpUrl(att.url) && (
                              <a
                                href={att.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-[#09090b] px-3 py-1.5 text-xs font-medium text-zinc-200 hover:border-blue-500/60 hover:text-white transition"
                              >
                                <ExternalLink className="w-3.5 h-3.5" />
                                <span>Abrir</span>
                              </a>
                            )}
                            {canEditWorkspace && (
                              <button
                                type="button"
                                onClick={() => removeSongAttachment(selectedSong.id, att.id)}
                                className="flex h-8 w-8 items-center justify-center rounded-lg text-zinc-500 hover:bg-zinc-800 hover:text-red-400"
                                title="Quitar enlace"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                        </div>

                        {isEmbedOpen && detected?.embedUrl && (
                          <div className="overflow-hidden rounded-xl border border-zinc-800 bg-black">
                            <iframe
                              src={detected.embedUrl}
                              title={att.name}
                              className="w-full border-0"
                              style={{ height: detected.embedHeight ?? 220 }}
                              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                              allowFullScreen
                            />
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {canEditWorkspace && (
                <form
                  onSubmit={handleAddAudioPlatformLink}
                  className="border-t border-zinc-800/80 bg-[#121216] p-4 space-y-3"
                >
                  <p className="text-xs font-semibold text-white">
                    Agregar link de YouTube, Spotify, SoundCloud u otra plataforma de audio
                  </p>
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-12">
                    <input
                      type="text"
                      value={newAudioLinkName}
                      onChange={(e) => setNewAudioLinkName(e.target.value)}
                      placeholder="Título (ej. Versión en vivo / Multitrack)"
                      className="sm:col-span-4 h-10 rounded-lg border border-zinc-800 bg-[#09090b] px-3 text-xs text-white placeholder:text-zinc-500 focus:border-blue-500 focus:outline-none"
                    />
                    <input
                      type="url"
                      required
                      value={newAudioLinkUrl}
                      onChange={(e) => setNewAudioLinkUrl(e.target.value)}
                      placeholder="https://youtube.com/... o https://open.spotify.com/..."
                      className="sm:col-span-6 h-10 rounded-lg border border-zinc-800 bg-[#09090b] px-3 text-xs text-white placeholder:text-zinc-500 focus:border-blue-500 focus:outline-none"
                    />
                    <button
                      type="submit"
                      className="sm:col-span-2 flex h-10 items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-3 text-xs font-semibold text-white hover:bg-blue-500 transition"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Agregar</span>
                    </button>
                  </div>
                </form>
              )}
            </div>

            {/* Upload Real Audio File */}
            <div className="rounded-xl border border-zinc-800/90 bg-[#18181b] p-5 space-y-4">
              <div>
                <h3 className="text-sm font-semibold text-white">
                  Subir archivo de audio local (MP3, WAV, M4A, OGG)
                </h3>
                <p className="mt-0.5 text-xs text-zinc-400">
                  El audio cargado se guarda localmente y se procesa con Pitch Shifter y Time Stretcher independientes en tiempo real.
                </p>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <input
                  type="text"
                  value={newAudioName}
                  onChange={(e) => setNewAudioName(e.target.value)}
                  placeholder="Nombre (ej. Guía Voz Tenor)"
                  className="h-10 rounded-lg border border-zinc-800 bg-[#09090b] px-3 text-xs text-white placeholder:text-zinc-500 focus:border-blue-500 focus:outline-none"
                />

                <select
                  value={newAudioCategory}
                  onChange={(e) =>
                    setNewAudioCategory(e.target.value as SongAudioTrack['category'])
                  }
                  className="h-10 rounded-lg border border-zinc-800 bg-[#09090b] px-3 text-xs text-white focus:border-blue-500 focus:outline-none"
                >
                  <option value="Referencia">Referencia</option>
                  <option value="Secuencia/Click">Secuencia/Click</option>
                  <option value="Guía Vocal">Guía Vocal</option>
                  <option value="Guía Instrumental">Guía Instrumental</option>
                </select>

                <div>
                  <input
                    ref={audioFileRef}
                    type="file"
                    accept="audio/*"
                    onChange={handleAudioUpload}
                    className="hidden"
                  />
                  <button
                    type="button"
                    disabled={uploadingAudio}
                    onClick={() => audioFileRef.current?.click()}
                    className="flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 text-xs font-semibold text-white hover:bg-blue-500 transition disabled:opacity-50"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>{uploadingAudio ? 'Cargando...' : 'Seleccionar audio'}</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Tab 3: Photos, PDFs, Scanned Charts & External Links */}
        {detailTab === 'attachments' && (
          <div className="space-y-5">
            <div className="rounded-xl border border-zinc-800/90 bg-[#18181b] divide-y divide-zinc-800/80">
              {documentAttachments.length === 0 ? (
                <div className="p-8 text-center text-sm text-zinc-400">
                  No hay fotos, PDFs ni partituras adjuntas todavía. Usa los botones de abajo para tomar una foto o subir un PDF.
                </div>
              ) : (
                documentAttachments.map((att) => (
                  <div
                    key={att.id}
                    className="flex items-center justify-between gap-3 p-4 hover:bg-zinc-900/60 transition"
                  >
                    <button
                      type="button"
                      onClick={() => openAttachment(att)}
                      className="flex min-w-0 flex-1 items-center gap-3 text-left"
                    >
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-zinc-800 bg-[#09090b] text-blue-400">
                        {att.type === 'pdf' ? (
                          <FileText className="w-4 h-4 text-amber-400" />
                        ) : att.type === 'link' ? (
                          <ExternalLink className="w-4 h-4" />
                        ) : (
                          <FileImage className="w-4 h-4 text-blue-400" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-white">{att.name}</p>
                        <p className="text-xs text-zinc-400">
                          {att.type === 'pdf'
                            ? 'Documento PDF'
                            : att.type === 'link'
                              ? 'Enlace externo'
                              : 'Foto / Partitura'}{' '}
                          · {att.addedAt}
                        </p>
                      </div>
                    </button>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => openAttachment(att)}
                        className="rounded-lg border border-zinc-800 bg-[#09090b] px-3 py-1.5 text-xs font-medium text-zinc-200 hover:border-blue-500/60 hover:text-white transition"
                      >
                        Abrir visor
                      </button>
                      {canEditWorkspace && (
                        <button
                          type="button"
                          onClick={() => removeSongAttachment(selectedSong.id, att.id)}
                          className="flex h-8 w-8 items-center justify-center rounded-lg text-zinc-500 hover:bg-zinc-800 hover:text-red-400"
                          title="Quitar adjunto"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>

            {canEditWorkspace && (
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                {/* Camera Photo, PDF, or Gallery Image */}
                <div className="rounded-xl border border-zinc-800/90 bg-[#18181b] p-5 space-y-3">
                  <h3 className="text-sm font-semibold text-white">
                    Tomar Foto o Subir PDF / Imagen
                  </h3>
                  <p className="text-xs text-zinc-400">
                    Fotografía partituras, apuntes o cifrados directo con tu cámara, o sube un archivo PDF / PNG / JPG.
                  </p>
                  <input
                    ref={docFileRef}
                    type="file"
                    accept=".pdf,image/*"
                    onChange={handleAttachmentFileUpload}
                    className="hidden"
                  />
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={uploadingAtt}
                      onClick={() => cameraPhotoRef.current?.click()}
                      className="flex h-10 items-center gap-2 rounded-lg bg-blue-600 px-4 text-xs font-semibold text-white hover:bg-blue-500 transition disabled:opacity-50"
                    >
                      <Camera className="w-3.5 h-3.5" />
                      <span>Tomar Foto</span>
                    </button>
                    <button
                      type="button"
                      disabled={uploadingAtt}
                      onClick={() => pdfOnlyRef.current?.click()}
                      className="flex h-10 items-center gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 text-xs font-semibold text-amber-300 hover:bg-amber-500/20 transition disabled:opacity-50"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      <span>Subir PDF</span>
                    </button>
                    <button
                      type="button"
                      disabled={uploadingAtt}
                      onClick={() => docFileRef.current?.click()}
                      className="flex h-10 items-center gap-2 rounded-lg border border-zinc-700 bg-[#09090b] px-4 text-xs font-medium text-zinc-200 hover:border-zinc-500 hover:text-white transition disabled:opacity-50"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      <span>{uploadingAtt ? 'Guardando...' : 'Desde galería'}</span>
                    </button>
                  </div>
                </div>

                {/* Add External Link (Chart or Audio Platform) */}
                <form
                  onSubmit={handleAddExternalLink}
                  className="rounded-xl border border-zinc-800/90 bg-[#18181b] p-5 space-y-3"
                >
                  <h3 className="text-sm font-semibold text-white">
                    Adjuntar enlace externo (Partitura, YouTube o Audio)
                  </h3>
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    <input
                      type="text"
                      value={newLinkName}
                      onChange={(e) => setNewLinkName(e.target.value)}
                      placeholder="Título (ej. Partitura Drive / YouTube)"
                      className="h-10 rounded-lg border border-zinc-800 bg-[#09090b] px-3 text-xs text-white focus:border-blue-500 focus:outline-none"
                    />
                    <input
                      type="text"
                      required
                      value={newLinkUrl}
                      onChange={(e) => setNewLinkUrl(e.target.value)}
                      placeholder="https://..."
                      className="h-10 rounded-lg border border-zinc-800 bg-[#09090b] px-3 text-xs text-white focus:border-blue-500 focus:outline-none"
                    />
                  </div>
                  <button
                    type="submit"
                    className="flex h-10 items-center gap-2 rounded-lg border border-zinc-700 bg-[#09090b] px-4 text-xs font-medium text-zinc-200 hover:border-blue-500/60 hover:text-white transition"
                  >
                    <Link2 className="w-3.5 h-3.5" />
                    <span>Agregar enlace</span>
                  </button>
                </form>
              </div>
            )}
          </div>
        )}

        {showEditor && (
          <SongEditorModal
            initialSong={editingSong}
            onClose={() => {
              setShowEditor(false);
              setEditingSong(null);
            }}
            onOpenFullscreenChart={(svgDataUrl, label) => {
              openAttachment({
                id: `staff-draft-${Date.now()}`,
                name: label,
                type: 'image',
                url: svgDataUrl,
                addedAt: new Date().toISOString().slice(0, 10),
              });
            }}
            onSave={async (data) => {
              const { pendingResources, ...songUpdates } = data;
              if (editingSong) {
                updateSong(editingSong.id, songUpdates);
                await savePendingResourcesForSong(editingSong.id, pendingResources);
              }
              setShowEditor(false);
              setEditingSong(null);
            }}
          />
        )}
      </div>
    );
  }

  // Repertoire List View
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white">Biblioteca de Repertorio</h1>
          <p className="mt-1 text-sm text-zinc-400">
            {songs.length} canciones con cifrado transponible, partituras y pistas de estudio.
          </p>
        </div>

        {canEditWorkspace && (
          <button
            type="button"
            onClick={() => {
              setEditingSong(null);
              setShowEditor(true);
            }}
            className="flex h-10 items-center gap-2 rounded-xl bg-blue-600 px-4 text-xs font-semibold text-white hover:bg-blue-500 transition whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>Nueva Canción</span>
          </button>
        )}
      </div>

      {/* Project Filter Strip */}
      {projects.length > 0 && (
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => setActiveProject('all')}
            className={`h-9 rounded-lg px-3.5 text-xs font-medium transition whitespace-nowrap shrink-0 ${
              activeProject === 'all'
                ? 'bg-zinc-800 text-white'
                : 'border border-zinc-800/80 bg-[#131316] text-zinc-400 hover:text-zinc-200'
            }`}
          >
            Todos los proyectos
          </button>
          {projects.map((proj) => (
            <button
              key={proj.id}
              type="button"
              onClick={() => setActiveProject(proj.id)}
              className={`h-9 rounded-lg px-3.5 text-xs font-medium transition whitespace-nowrap shrink-0 ${
                activeProject === proj.id
                  ? 'bg-blue-600/20 text-blue-300 border border-blue-500/50'
                  : 'border border-zinc-800/80 bg-[#131316] text-zinc-400 hover:text-zinc-200'
              }`}
            >
              {proj.shortName}
            </button>
          ))}
        </div>
      )}

      {/* Search & Tag Filters */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar por título, autor o tonalidad..."
            className="h-10 w-full rounded-xl border border-zinc-800 bg-[#18181b] pl-10 pr-4 text-sm text-white placeholder:text-zinc-500 focus:border-blue-500 focus:outline-none"
          />
        </div>

        <div className="flex items-center gap-1 overflow-x-auto pb-1">
          {(['Todas', ...SONG_TAGS] as const).map((tag) => (
            <button
              key={tag}
              type="button"
              onClick={() => setActiveTag(tag)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition whitespace-nowrap shrink-0 ${
                activeTag === tag
                  ? 'bg-zinc-800 text-white'
                  : 'text-zinc-400 hover:bg-zinc-900 hover:text-zinc-200'
              }`}
            >
              {tag}
            </button>
          ))}
        </div>
      </div>

      {/* Songs Table / List */}
      <div className="overflow-hidden rounded-2xl border border-zinc-800/90 bg-[#18181b]">
        {filteredSongs.length === 0 ? (
          <div className="p-10 text-center space-y-3">
            <Music2 className="mx-auto h-8 w-8 text-zinc-600" />
            <p className="text-sm text-zinc-400">
              {songs.length === 0
                ? 'Tu biblioteca de repertorio está en blanco. Agrega tu primera canción desde un enlace o arma tu pentagrama.'
                : 'No encontramos canciones que coincidan con tu búsqueda.'}
            </p>
            {songs.length === 0 && canEditWorkspace && (
              <button
                type="button"
                onClick={() => {
                  setEditingSong(null);
                  setShowEditor(true);
                }}
                className="inline-flex h-10 items-center gap-2 rounded-xl bg-blue-600 px-4 text-xs font-semibold text-white hover:bg-blue-500 transition"
              >
                <Plus className="w-4 h-4" />
                <span>Agregar primera canción</span>
              </button>
            )}
          </div>
        ) : (
          <div className="divide-y divide-zinc-800/80">
            {filteredSongs.map((song) => (
              <div
                key={song.id}
                className="flex flex-wrap items-center justify-between gap-4 px-4 py-3.5 sm:px-5 hover:bg-zinc-900/60 transition"
              >
                <button
                  type="button"
                  onClick={() => {
                    setDetailTab('chords');
                    setSelectedSongId(song.id);
                  }}
                  className="flex min-w-0 flex-1 items-center gap-4 text-left"
                >
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-zinc-800 bg-[#09090b] font-mono text-sm font-bold text-amber-400">
                    {song.originalKey}
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-white sm:text-base">
                      {song.title}
                    </p>
                    <p className="mt-0.5 truncate text-xs text-zinc-400">
                      {song.artist}
                      {song.genre ? ` · ${song.genre}` : ''} ·{' '}
                      <span className="text-blue-400">
                        {song.projects.length > 0
                          ? song.projects.map((p) => getProjectMeta(p, projects).shortName).join(' / ')
                          : 'General'}
                      </span>{' '}
                      · {song.tags.join(' / ')}
                    </p>
                  </div>
                </button>

                <div className="flex items-center gap-5 shrink-0">
                  <div className="hidden sm:flex items-center gap-4 font-mono text-xs tabular-nums text-zinc-400">
                    <span>{song.bpm} BPM</span>
                    <span>{song.timeSignature}</span>
                    <span className="flex items-center gap-1" title="Pistas de audio">
                      <Headphones className="w-3.5 h-3.5 text-zinc-500" />
                      {song.audioTracks.length}
                    </span>
                    <span className="flex items-center gap-1" title="Partituras adjuntas">
                      <FileText className="w-3.5 h-3.5 text-zinc-500" />
                      {song.attachments.length}
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    {song.audioTracks[0] && (
                      <button
                        type="button"
                        onClick={() => {
                          loadAudioTrack(song, song.audioTracks[0], true);
                          setIsPlayerExpanded(true);
                        }}
                        className="flex h-9 w-9 items-center justify-center rounded-lg border border-zinc-800 bg-[#09090b] text-zinc-300 hover:border-blue-500/60 hover:text-blue-400 transition"
                        title="Reproducir en Estudio DSP"
                      >
                        <Play className="w-3.5 h-3.5 translate-x-0.5" />
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        setDetailTab('chords');
                        setSelectedSongId(song.id);
                      }}
                      className="rounded-lg border border-zinc-800 bg-[#09090b] px-3 py-1.5 text-xs font-medium text-zinc-200 hover:border-zinc-700 hover:text-white transition"
                    >
                      Abrir
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {showEditor && (
        <SongEditorModal
          initialSong={editingSong}
          defaultProject={
            activeProject === 'all' ? projects[0]?.id : activeProject
          }
          onClose={() => {
            setShowEditor(false);
            setEditingSong(null);
          }}
          onOpenFullscreenChart={(svgDataUrl, label) => {
            openAttachment({
              id: `staff-draft-${Date.now()}`,
              name: label,
              type: 'image',
              url: svgDataUrl,
              addedAt: new Date().toISOString().slice(0, 10),
            });
          }}
          onSave={async (data) => {
            const { pendingResources, ...songPayload } = data;
            const firstFourChords = songPayload.chartSections
              .flatMap((s) => s.bars.map((b) => b.chords[0]))
              .filter((c) => c && c !== '%' && c !== 'N.C.')
              .slice(0, 4);

            const created = addSong({
              ...songPayload,
              demoProgression:
                firstFourChords.length >= 2
                  ? firstFourChords
                  : [songPayload.originalKey, songPayload.originalKey],
              attachments: [],
              audioTracks: [
                {
                  id: `trk-demo-${Date.now()}`,
                  name: 'Pista de Ensayo (Demo Synth)',
                  category: 'Referencia',
                  isDemoSynth: true,
                  demoVariant: 'original',
                },
              ],
            });
            await savePendingResourcesForSong(created.id, pendingResources);
            setShowEditor(false);
            setSelectedSongId(created.id);
          }}
        />
      )}
    </div>
  );
};
