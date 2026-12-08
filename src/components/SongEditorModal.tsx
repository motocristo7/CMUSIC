import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  ExternalLink,
  FileImage,
  FileMusic,
  FileText,
  Link2,
  Loader2,
  Music4,
  Plus,
  Sparkles,
  Trash2,
  Wrench,
  X,
  Youtube,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  AnalyzedSource,
  AttachmentType,
  ChartSection,
  ProjectId,
  Song,
  SONG_TAGS,
  SongTag,
  TimeSignature,
} from '../types';
import { detectAudioPlatform } from '../utils/mediaLinks';
import {
  ALL_MUSICAL_KEYS,
  chordProToOverLyric,
  isSafeHttpUrl,
  overLyricToChordPro,
  semitonesBetweenKeys,
  shouldUseFlats,
  transposeChordPro,
} from '../utils/chords';
import {
  buildChartSectionsFromChordPro,
  buildStarterChartSections,
} from '../utils/staffNotation';
import {
  fetchRealLyricsAndChords,
  isPlaceholderOrEmptyChordPro,
} from '../utils/lyricsChordsApi';
import { ChordSheetViewer } from './ChordSheetViewer';
import { StaffChartBuilder } from './StaffChartBuilder';

export interface PendingSongResource {
  id: string;
  name: string;
  type: AttachmentType;
  platform?: string;
  file?: File;
  url?: string;
}

interface SongEditorModalProps {
  initialSong?: Song | null;
  defaultProject?: ProjectId;
  onClose: () => void;
  onOpenFullscreenChart?: (svgDataUrl: string, label: string) => void;
  onSave: (data: {
    title: string;
    artist: string;
    genre?: string;
    projects: ProjectId[];
    originalKey: string;
    bpm: number;
    timeSignature: TimeSignature;
    tags: SongTag[];
    chordPro: string;
    sourceUrl?: string;
    chartSections: ChartSection[];
    pendingResources?: PendingSongResource[];
  }) => void;
}

const DEFAULT_CHORDPRO = `[Intro]
[G]  [D]  [Em7]  [Cadd9]

[Verso 1]
Es[G]cribe aquí tu letra con [D]acordes entre corchetes
Los [Em7]acordes se transponen auto[Cadd9]máticamente

[Coro]
[Cadd9]Canta con [G]fuerza, [D]toda la banda entra aquí
[Em7]Puente final en [Cadd9]dinámica cre[D]ciente`;

type ModalTab = 'details' | 'staff';

interface AnalyzeApiResponse {
  ok: boolean;
  error?: string;
  result?: {
    found: boolean;
    lyricsAvailable?: boolean;
    reason?: string;
    title?: string;
    artist?: string;
    genre?: string;
    originalKey?: string;
    bpm?: number;
    timeSignature?: TimeSignature;
    tags?: SongTag[];
    chordPro?: string;
    chartSections?: ChartSection[];
  };
  sources?: AnalyzedSource[];
}

export const SongEditorModal: React.FC<SongEditorModalProps> = ({
  initialSong,
  defaultProject,
  onClose,
  onOpenFullscreenChart,
  onSave,
}) => {
  const { projects: workspaceProjects, addProject } = useApp();
  const [modalTab, setModalTab] = useState<ModalTab>('details');
  const [title, setTitle] = useState(initialSong?.title ?? '');
  const [artist, setArtist] = useState(initialSong?.artist ?? '');
  const [genre, setGenre] = useState(initialSong?.genre ?? '');
  const [lookingUpTitle, setLookingUpTitle] = useState(false);
  const [autoFillBadge, setAutoFillBadge] = useState<string | null>(null);
  const [fetchingChords, setFetchingChords] = useState(false);
  const [chordsNotice, setChordsNotice] = useState<{
    type: 'success' | 'info' | 'error';
    message: string;
    sourceUrl?: string;
  } | null>(null);
  const lastAutoArtistRef = useRef<string>('');
  const lastAutoGenreRef = useRef<string>('');
  const lastAutoChordProRef = useRef<string>('');
  const tagsTouchedRef = useRef<boolean>(Boolean(initialSong));
  const keyTouchedRef = useRef<boolean>(Boolean(initialSong));
  const bpmTouchedRef = useRef<boolean>(Boolean(initialSong));
  const timeSigTouchedRef = useRef<boolean>(Boolean(initialSong));
  const lastQueriedTitleRef = useRef<string>(initialSong?.title?.trim().toLowerCase() ?? '');
  const lookupAbortRef = useRef<AbortController | null>(null);
  const chordsAbortRef = useRef<AbortController | null>(null);
  const artistRef = useRef(artist);
  const genreRef = useRef(genre);
  artistRef.current = artist;
  genreRef.current = genre;
  const [projects, setProjects] = useState<ProjectId[]>(() => {
    if (initialSong?.projects) return initialSong.projects;
    if (defaultProject && workspaceProjects.some((p) => p.id === defaultProject)) {
      return [defaultProject];
    }
    return workspaceProjects[0] ? [workspaceProjects[0].id] : [];
  });
  const [quickProjectName, setQuickProjectName] = useState('');
  const [originalKey, setOriginalKey] = useState(initialSong?.originalKey ?? 'G');
  const [bpm, setBpm] = useState(initialSong?.bpm ?? 84);
  const [timeSignature, setTimeSignature] = useState<TimeSignature>(
    initialSong?.timeSignature ?? '4/4'
  );
  const [tags, setTags] = useState<SongTag[]>(initialSong?.tags ?? ['Acústico']);
  const [chordPro, setChordPro] = useState(initialSong?.chordPro ?? DEFAULT_CHORDPRO);
  const [sheetEditorText, setSheetEditorText] = useState(() =>
    chordProToOverLyric(initialSong?.chordPro ?? DEFAULT_CHORDPRO)
  );
  const [lyricsViewMode, setLyricsViewMode] = useState<'edit' | 'preview'>('preview');
  const chordProRef = useRef(chordPro);
  chordProRef.current = chordPro;
  const originalKeyRef = useRef(originalKey);
  originalKeyRef.current = originalKey;

  const applyChordProValue = useCallback((nextChordPro: string) => {
    setChordPro(nextChordPro);
    setSheetEditorText(chordProToOverLyric(nextChordPro));
  }, []);
  const [sourceUrl, setSourceUrl] = useState(initialSong?.sourceUrl ?? '');
  const [chartSections, setChartSections] = useState<ChartSection[]>(() => {
    if (initialSong?.chartSections && initialSong.chartSections.length > 0) {
      return initialSong.chartSections;
    }
    if (initialSong?.chordPro) {
      return buildChartSectionsFromChordPro(initialSong.chordPro, initialSong.originalKey);
    }
    return buildStarterChartSections('G');
  });

  // Link Analyzer States
  const [linkInput, setLinkInput] = useState(initialSong?.sourceUrl ?? '');
  const [analyzing, setAnalyzing] = useState(false);
  const [analysisNotice, setAnalysisNotice] = useState<{
    type: 'success' | 'not_found' | 'error';
    message: string;
  } | null>(null);
  const [sources, setSources] = useState<AnalyzedSource[]>([]);

  // Quick resources to attach immediately (Camera photo, PDF, YouTube/Audio links)
  const [pendingResources, setPendingResources] = useState<PendingSongResource[]>([]);
  const [audioLinkTitle, setAudioLinkTitle] = useState('');
  const [audioLinkUrl, setAudioLinkUrl] = useState('');
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const pdfInputRef = useRef<HTMLInputElement | null>(null);

  const handlePendingPhoto = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setPendingResources((prev) => [
      ...prev,
      {
        id: `res-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        name: file.name || `Foto ${new Date().toLocaleTimeString('es-VE')}`,
        type: 'image',
        file,
      },
    ]);
    e.target.value = '';
  };

  const handlePendingPdf = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setPendingResources((prev) => [
      ...prev,
      {
        id: `res-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        name: file.name,
        type: 'pdf',
        file,
      },
    ]);
    e.target.value = '';
  };

  const handleAddPendingAudioLink = () => {
    if (!audioLinkUrl.trim()) return;
    const candidate = audioLinkUrl.trim().startsWith('http')
      ? audioLinkUrl.trim()
      : `https://${audioLinkUrl.trim()}`;
    if (!isSafeHttpUrl(candidate)) return;
    const detected = detectAudioPlatform(candidate);
    setPendingResources((prev) => [
      ...prev,
      {
        id: `res-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        name: audioLinkTitle.trim() || `${detected.platform} — Audio de referencia`,
        type: 'audio_link',
        platform: detected.platform,
        url: candidate,
      },
    ]);
    setAudioLinkTitle('');
    setAudioLinkUrl('');
  };

  const toggleProject = (id: ProjectId) => {
    setProjects((prev) =>
      prev.includes(id) ? prev.filter((p) => p !== id) : [...prev, id]
    );
  };

  const handleQuickAddProject = () => {
    if (!quickProjectName.trim()) return;
    const created = addProject({ name: quickProjectName.trim() });
    setProjects((prev) => [...prev, created.id]);
    setQuickProjectName('');
  };

  const toggleTag = (tag: SongTag) => {
    tagsTouchedRef.current = true;
    setTags((prev) => (prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]));
  };

  // Helper to translate iTunes genre names to natural Spanish if static fallback is used
  const mapExternalGenreToSpanish = (
    rawGenre: string
  ): { genre: string; tags: SongTag[] } => {
    const lower = rawGenre.toLowerCase();
    if (lower.includes('christian') || lower.includes('gospel') || lower.includes('worship')) {
      return { genre: 'Adoración / Cristiana', tags: ['Adoración'] };
    }
    if (lower.includes('bolero') || lower.includes('balada')) {
      return { genre: 'Bolero / Balada', tags: ['Bolero / Balada'] };
    }
    if (lower.includes('salsa') || lower.includes('tropical') || lower.includes('merengue') || lower.includes('bachata')) {
      return { genre: 'Salsa / Tropical', tags: ['Latino / Bailable'] };
    }
    if (lower.includes('rock')) {
      return { genre: 'Rock', tags: ['Pop / Rock'] };
    }
    if (lower.includes('pop')) {
      return { genre: lower.includes('latin') || lower.includes('spanish') ? 'Pop Latino' : 'Pop', tags: ['Pop / Rock'] };
    }
    if (lower.includes('latin') || lower.includes('música mexicana') || lower.includes('urbano')) {
      return { genre: 'Música Latina', tags: ['Latino / Bailable'] };
    }
    if (lower.includes('jazz') || lower.includes('blues') || lower.includes('acoustic') || lower.includes('singer')) {
      return { genre: rawGenre, tags: ['Acústico'] };
    }
    return { genre: rawGenre, tags: [] };
  };

  const runLyricsChordsLookup = useCallback(
    async (rawTitle: string, rawArtist?: string, forceOverwrite = false) => {
      const cleanTitle = rawTitle.trim();
      if (cleanTitle.length < 2) return;

      const canUpdateChordPro =
        forceOverwrite ||
        isPlaceholderOrEmptyChordPro(chordProRef.current) ||
        chordProRef.current.trim() === lastAutoChordProRef.current;

      if (!canUpdateChordPro) return;

      chordsAbortRef.current?.abort();
      const controller = new AbortController();
      chordsAbortRef.current = controller;
      setFetchingChords(true);
      if (forceOverwrite) {
        setChordsNotice(null);
      }

      try {
        const result = await fetchRealLyricsAndChords(
          cleanTitle,
          rawArtist?.trim() || undefined,
          controller.signal
        );
        if (controller.signal.aborted) return;

        if (result.found && result.chordPro.trim()) {
          const nextChordPro = result.chordPro.trim();
          const stillAllowed =
            forceOverwrite ||
            isPlaceholderOrEmptyChordPro(chordProRef.current) ||
            chordProRef.current.trim() === lastAutoChordProRef.current;

          if (stillAllowed) {
            applyChordProValue(nextChordPro);
            lastAutoChordProRef.current = nextChordPro;

            let resolvedKey = originalKeyRef.current;
            if (
              result.originalKey &&
              ALL_MUSICAL_KEYS.includes(result.originalKey) &&
              (forceOverwrite || !keyTouchedRef.current)
            ) {
              resolvedKey = result.originalKey;
              setOriginalKey(result.originalKey);
            }
            if (result.bpm && (forceOverwrite || !bpmTouchedRef.current)) {
              setBpm(result.bpm);
            }
            if (result.timeSignature && (forceOverwrite || !timeSigTouchedRef.current)) {
              setTimeSignature(result.timeSignature);
            }
            if (result.artist && !artistRef.current.trim()) {
              setArtist(result.artist);
              lastAutoArtistRef.current = result.artist;
            }

            setChartSections(buildChartSectionsFromChordPro(nextChordPro, resolvedKey));

            const sourceLabel = result.sourceName || 'Catálogo de acordes';
            setChordsNotice({
              type: result.hasChords ? 'success' : 'info',
              message: result.hasChords
                ? `Letra y acordes reales cargados (${sourceLabel}${
                    result.originalKey ? ` · Tono ${result.originalKey}` : ''
                  }).`
                : `Letra real cargada (${sourceLabel}). No se hallaron acordes públicos; puedes agregarlos entre corchetes.`,
              sourceUrl:
                result.sourceUrl && isSafeHttpUrl(result.sourceUrl) ? result.sourceUrl : undefined,
            });
          }
        } else if (forceOverwrite) {
          setChordsNotice({
            type: 'info',
            message:
              'No encontramos letra o acordes públicos para este título. Verifica el nombre y autor o escribe tu cifrado manualmente.',
          });
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        if (forceOverwrite) {
          setChordsNotice({
            type: 'error',
            message: 'No se pudo consultar la letra y acordes en este momento. Intenta nuevamente.',
          });
        }
      } finally {
        if (!controller.signal.aborted) {
          setFetchingChords(false);
        }
      }
    },
    [applyChordProValue]
  );

  const runTitleLookup = useCallback(
    async (rawTitle: string, forceOverwrite = false) => {
      const cleanTitle = rawTitle.trim();
      if (cleanTitle.length < 3) return;

      lookupAbortRef.current?.abort();
      const controller = new AbortController();
      lookupAbortRef.current = controller;
      setLookingUpTitle(true);

      let resolvedArtist = artistRef.current.trim();

      try {
        let foundArtist = '';
        let foundGenre = '';
        let foundTags: SongTag[] = [];
        let backendHandled = false;

        try {
          const res = await fetch('/api/songs/lookup-title', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ title: cleanTitle }),
            signal: controller.signal,
          });
          const ct = res.headers.get('content-type') || '';
          if (res.ok && ct.includes('application/json')) {
            const data = (await res.json()) as {
              ok?: boolean;
              result?: { found?: boolean; artist?: string; genre?: string; tags?: SongTag[] };
            };
            backendHandled = true;
            if (data.ok && data.result?.found) {
              foundArtist = data.result.artist?.trim() ?? '';
              foundGenre = data.result.genre?.trim() ?? '';
              foundTags = Array.isArray(data.result.tags) ? data.result.tags : [];
            }
          }
        } catch (err) {
          if (err instanceof DOMException && err.name === 'AbortError') throw err;
        }

        if (!backendHandled) {
          // Real public music catalog fallback (works even on static deployments without Express)
          const itunesRes = await fetch(
            `https://itunes.apple.com/search?term=${encodeURIComponent(cleanTitle)}&entity=song&limit=3`,
            { signal: controller.signal }
          );
          if (itunesRes.ok) {
            const itunesData = (await itunesRes.json()) as {
              results?: Array<{ artistName?: string; primaryGenreName?: string }>;
            };
            const top = itunesData.results?.[0];
            if (top?.artistName) {
              foundArtist = top.artistName.trim();
              if (top.primaryGenreName) {
                const mapped = mapExternalGenreToSpanish(top.primaryGenreName);
                foundGenre = mapped.genre;
                foundTags = mapped.tags;
              }
            }
          }
        }

        if (controller.signal.aborted) return;

        if (foundArtist || foundGenre) {
          const canUpdateArtist =
            forceOverwrite ||
            !artistRef.current.trim() ||
            artistRef.current.trim() === lastAutoArtistRef.current;
          const canUpdateGenre =
            forceOverwrite ||
            !genreRef.current.trim() ||
            genreRef.current.trim() === lastAutoGenreRef.current;

          if (foundArtist && canUpdateArtist) {
            setArtist(foundArtist);
            lastAutoArtistRef.current = foundArtist;
            resolvedArtist = foundArtist;
          }
          if (foundGenre && canUpdateGenre) {
            setGenre(foundGenre);
            lastAutoGenreRef.current = foundGenre;
          }
          if (foundTags.length > 0 && (forceOverwrite || !tagsTouchedRef.current)) {
            setTags(foundTags);
          }

          const summary = [foundArtist, foundGenre].filter(Boolean).join(' · ');
          setAutoFillBadge(summary ? `Detectado automáticamente: ${summary}` : null);
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        // Silently ignore transient network issues while typing
      } finally {
        if (!controller.signal.aborted) {
          setLookingUpTitle(false);
        }
      }

      if (!controller.signal.aborted) {
        void runLyricsChordsLookup(cleanTitle, resolvedArtist || undefined, forceOverwrite);
      }
    },
    [runLyricsChordsLookup]
  );

  // Automatic debounced lookup when the user types a song title
  useEffect(() => {
    const clean = title.trim();
    const normalized = clean.toLowerCase();

    if (clean.length < 3) {
      setAutoFillBadge(null);
      return;
    }
    if (normalized === lastQueriedTitleRef.current) return;

    const timerId = window.setTimeout(() => {
      lastQueriedTitleRef.current = normalized;
      void runTitleLookup(clean, false);
    }, 650);

    return () => {
      window.clearTimeout(timerId);
    };
  }, [title, runTitleLookup]);

  useEffect(() => {
    return () => {
      lookupAbortRef.current?.abort();
      chordsAbortRef.current?.abort();
    };
  }, []);

  const handleAnalyzeLink = async () => {
    const trimmedLink = linkInput.trim();
    const fallbackQuery = [title.trim(), artist.trim()].filter(Boolean).join(' - ');

    if (!trimmedLink && !fallbackQuery) {
      setAnalysisNotice({
        type: 'error',
        message: 'Pega un enlace de YouTube, Spotify, CifraClub o escribe el título de la canción.',
      });
      return;
    }

    setAnalyzing(true);
    setAnalysisNotice(null);
    setSources([]);

    try {
      const response = await fetch('/api/songs/analyze-link', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          url: trimmedLink || undefined,
          query: fallbackQuery || undefined,
        }),
      });

      const contentType = response.headers.get('content-type') || '';
      if (!response.ok || !contentType.includes('application/json')) {
        // Fallback: if we have a title, fetch real lyrics/chords directly
        if (title.trim().length >= 2) {
          await runLyricsChordsLookup(title, artist || undefined, true);
          setAnalysisNotice({
            type: 'success',
            message: 'Consultamos la letra y acordes reales usando el título de la canción.',
          });
          return;
        }
        setAnalysisNotice({
          type: 'error',
          message:
            'No se pudo analizar ese enlace directamente. Escribe el título de la canción abajo y se buscará la letra y los acordes automáticamente.',
        });
        return;
      }

      const data = (await response.json()) as AnalyzeApiResponse;

      if (!data.ok) {
        setAnalysisNotice({
          type: 'error',
          message:
            data.error ||
            'No se pudo analizar el enlace automáticamente. Puedes construir tu hoja preliminar en el editor de pentagrama.',
        });
        return;
      }

      const validSources = (data.sources ?? []).filter((s) => isSafeHttpUrl(s.uri));
      setSources(validSources);

      const res = data.result;
      if (!res || !res.found) {
        if (res?.title && !title) setTitle(res.title);
        if (res?.artist && !artist) setArtist(res.artist);
        if (trimmedLink && isSafeHttpUrl(trimmedLink)) setSourceUrl(trimmedLink);
        setAnalysisNotice({
          type: 'not_found',
          message:
            res?.reason ||
            'No encontramos un cifrado completo en la red para este enlace. Haz clic abajo para construir la hoja preliminar con compases y pentagrama.',
        });
        return;
      }

      const nextKey =
        res.originalKey && ALL_MUSICAL_KEYS.includes(res.originalKey)
          ? res.originalKey
          : originalKey;

      if (res.title) {
        setTitle(res.title);
        lastQueriedTitleRef.current = res.title.trim().toLowerCase();
      }
      if (res.artist) {
        setArtist(res.artist);
        lastAutoArtistRef.current = res.artist;
      }
      if (res.genre) {
        setGenre(res.genre);
        lastAutoGenreRef.current = res.genre;
      }
      setOriginalKey(nextKey);
      if (res.bpm) setBpm(res.bpm);
      if (res.timeSignature) setTimeSignature(res.timeSignature);
      if (res.tags && res.tags.length > 0) setTags(res.tags);
      if (trimmedLink && isSafeHttpUrl(trimmedLink)) setSourceUrl(trimmedLink);

      const nextChordPro = res.chordPro?.trim() || chordPro;
      if (res.chordPro?.trim()) {
        applyChordProValue(res.chordPro.trim());
      }

      if (res.chartSections && res.chartSections.length > 0) {
        setChartSections(res.chartSections);
      } else {
        setChartSections(buildChartSectionsFromChordPro(nextChordPro, nextKey));
      }

      setAnalysisNotice({
        type: 'success',
        message:
          res.lyricsAvailable === false
            ? `Detectamos tono (${nextKey}), ${res.bpm ?? bpm} BPM, compás ${res.timeSignature ?? timeSignature} y estructura armónica. La letra completa no estuvo disponible; puedes completarla o afinar el pentagrama.`
            : `¡Listo! Completamos tono (${nextKey}), ${res.bpm ?? bpm} BPM, compás ${res.timeSignature ?? timeSignature}, letra con acordes y pentagrama preliminar.`,
      });
    } catch {
      setAnalysisNotice({
        type: 'error',
        message:
          'No pudimos conectar con el analizador en este momento. Puedes construir manualmente tu hoja y pentagrama.',
      });
    } finally {
      setAnalyzing(false);
    }
  };

  const handleOpenManualBuilder = () => {
    if (chartSections.length === 0) {
      setChartSections(buildStarterChartSections(originalKey));
    }
    setModalTab('staff');
  };

  const handleApplyTransposedKey = (newKey: string, transposedSections: ChartSection[]) => {
    const diff = semitonesBetweenKeys(originalKey, newKey);
    const preferFlats = shouldUseFlats(newKey);
    setOriginalKey(newKey);
    setChartSections(transposedSections);
    if (diff !== 0) {
      const next = transposeChordPro(chordProRef.current, diff, preferFlats);
      applyChordProValue(next);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setModalTab('details');
      return;
    }
    const safeUrl = isSafeHttpUrl(sourceUrl)
      ? sourceUrl.trim()
      : isSafeHttpUrl(linkInput)
        ? linkInput.trim()
        : undefined;

    onSave({
      title: title.trim(),
      artist: artist.trim() || 'Autor desconocido',
      genre: genre.trim() || undefined,
      projects,
      originalKey,
      bpm: Math.max(40, Math.min(220, Number(bpm) || 84)),
      timeSignature,
      tags: tags.length > 0 ? tags : ['Acústico'],
      chordPro,
      sourceUrl: safeUrl,
      chartSections:
        chartSections.length > 0
          ? chartSections
          : buildChartSectionsFromChordPro(chordPro, originalKey),
      pendingResources,
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-3 sm:p-4 backdrop-blur-sm">
      <div className="flex max-h-[94vh] w-full max-w-5xl flex-col rounded-2xl border border-zinc-800 bg-[#18181b] shadow-2xl overflow-hidden">
        {/* Header + Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-800 px-5 py-3.5">
          <div className="flex items-center gap-3">
            <h2 className="text-base font-semibold text-white">
              {initialSong ? 'Editar Canción y Pentagrama' : 'Nueva Canción en Repertorio'}
            </h2>
          </div>

          <div className="flex items-center gap-2">
            <div className="flex items-center rounded-xl border border-zinc-800 bg-[#09090b] p-1">
              <button
                type="button"
                onClick={() => setModalTab('details')}
                className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                  modalTab === 'details'
                    ? 'bg-zinc-800 text-white'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <FileMusic className="w-3.5 h-3.5" />
                <span>Datos y Letra</span>
              </button>
              <button
                type="button"
                onClick={() => setModalTab('staff')}
                className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                  modalTab === 'staff'
                    ? 'bg-blue-600 text-white'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <Music4 className="w-3.5 h-3.5" />
                <span>Hoja y Pentagrama ({chartSections.length})</span>
              </button>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="flex h-8 w-8 items-center justify-center rounded-lg text-zinc-400 hover:bg-zinc-800 hover:text-white"
              aria-label="Cerrar"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-1 flex-col overflow-hidden">
          <div className="flex-1 overflow-y-auto p-5 space-y-5">
            {modalTab === 'details' ? (
              <>
                {/* Smart Link Import Box */}
                <div className="rounded-xl border border-blue-500/30 bg-[#0d111a] p-4 space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="flex items-center gap-1.5 text-xs font-semibold text-blue-300">
                        <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                        <span>Autocompletar desde enlace de canción</span>
                      </p>
                      <p className="mt-0.5 text-xs text-zinc-400">
                        Pega un enlace de YouTube, Spotify, CifraClub o LaCuerda para detectar tono, BPM, compás, acordes y generar el pentagrama preliminar.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleOpenManualBuilder}
                      className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-zinc-700 bg-[#09090b] px-2.5 text-[11px] font-medium text-zinc-200 hover:border-amber-500/60 hover:text-amber-300 transition whitespace-nowrap"
                    >
                      <Wrench className="w-3.5 h-3.5" />
                      <span>Construir pentagrama manual</span>
                    </button>
                  </div>

                  <div className="flex flex-col gap-2 sm:flex-row">
                    <div className="relative flex-1">
                      <Link2 className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
                      <input
                        type="url"
                        value={linkInput}
                        onChange={(e) => setLinkInput(e.target.value)}
                        placeholder="https://www.youtube.com/watch?v=... o https://open.spotify.com/track/..."
                        className="h-10 w-full rounded-lg border border-zinc-800 bg-[#09090b] pl-9 pr-3 text-xs text-white placeholder:text-zinc-500 focus:border-blue-500 focus:outline-none"
                      />
                    </div>
                    <button
                      type="button"
                      disabled={analyzing}
                      onClick={handleAnalyzeLink}
                      className="flex h-10 items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 text-xs font-semibold text-white hover:bg-blue-500 transition disabled:opacity-60 whitespace-nowrap"
                    >
                      {analyzing ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          <span>Analizando canción...</span>
                        </>
                      ) : (
                        <>
                          <Sparkles className="w-3.5 h-3.5" />
                          <span>Analizar enlace</span>
                        </>
                      )}
                    </button>
                  </div>

                  {/* Analysis feedback */}
                  {analysisNotice && (
                    <div
                      className={`rounded-lg border px-3.5 py-2.5 text-xs space-y-2 ${
                        analysisNotice.type === 'success'
                          ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-200'
                          : analysisNotice.type === 'not_found'
                            ? 'border-amber-500/40 bg-amber-500/10 text-amber-200'
                            : 'border-red-500/40 bg-red-500/10 text-red-200'
                      }`}
                    >
                      <div className="flex items-start gap-2">
                        {analysisNotice.type === 'success' ? (
                          <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-400" />
                        ) : (
                          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-400" />
                        )}
                        <div className="flex-1 space-y-2">
                          <p>{analysisNotice.message}</p>
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={handleOpenManualBuilder}
                              className="inline-flex items-center gap-1.5 rounded-md bg-zinc-900 border border-zinc-700 px-2.5 py-1 text-[11px] font-semibold text-white hover:border-blue-500"
                            >
                              <Music4 className="w-3.5 h-3.5 text-amber-400" />
                              <span>
                                {analysisNotice.type === 'success'
                                  ? 'Abrir y editar pentagrama generado'
                                  : 'Crear hoja preliminar en el pentagrama'}
                              </span>
                            </button>
                          </div>
                        </div>
                      </div>

                      {sources.length > 0 && (
                        <div className="flex flex-wrap items-center gap-2 border-t border-white/10 pt-2 text-[11px] text-zinc-300">
                          <span className="text-zinc-400">Fuentes consultadas:</span>
                          {sources.map((src) => (
                            <a
                              key={src.uri}
                              href={src.uri}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-blue-300 hover:text-blue-200 underline underline-offset-2"
                            >
                              <span className="max-w-[180px] truncate">{src.title}</span>
                              <ExternalLink className="w-3 h-3 shrink-0" />
                            </a>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* Metadata Fields: Title (auto-fills Author & Genre), Author, Genre */}
                <div className="space-y-2">
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-1.5">
                        <label className="block text-xs font-medium text-zinc-300">
                          Título de la canción
                        </label>
                        {title.trim().length >= 3 && (
                          <button
                            type="button"
                            disabled={lookingUpTitle}
                            onClick={() => {
                              lastQueriedTitleRef.current = title.trim().toLowerCase();
                              void runTitleLookup(title, true);
                            }}
                            className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-400 hover:text-blue-300 disabled:opacity-50"
                            title="Volver a detectar autor y género automáticamente"
                          >
                            {lookingUpTitle ? (
                              <Loader2 className="w-3 h-3 animate-spin" />
                            ) : (
                              <Sparkles className="w-3 h-3 text-amber-400" />
                            )}
                            <span>{lookingUpTitle ? 'Buscando...' : 'Autocompletar'}</span>
                          </button>
                        )}
                      </div>
                      <input
                        type="text"
                        required
                        value={title}
                        onChange={(e) => {
                          setTitle(e.target.value);
                          setAutoFillBadge(null);
                        }}
                        placeholder="Ej. Sabor a Mí / Tu Fidelidad"
                        className="w-full h-10 rounded-lg border border-zinc-800 bg-[#09090b] px-3 text-sm text-white focus:border-blue-500 focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                        Autor / Artista
                      </label>
                      <input
                        type="text"
                        value={artist}
                        onChange={(e) => setArtist(e.target.value)}
                        placeholder={
                          lookingUpTitle
                            ? 'Detectando autor...'
                            : 'Se llena automáticamente...'
                        }
                        className="w-full h-10 rounded-lg border border-zinc-800 bg-[#09090b] px-3 text-sm text-white placeholder:text-zinc-500 focus:border-blue-500 focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                        Género musical
                      </label>
                      <input
                        type="text"
                        value={genre}
                        onChange={(e) => setGenre(e.target.value)}
                        placeholder={
                          lookingUpTitle
                            ? 'Detectando género...'
                            : 'Ej. Adoración, Bolero, Salsa...'
                        }
                        className="w-full h-10 rounded-lg border border-zinc-800 bg-[#09090b] px-3 text-sm text-white placeholder:text-zinc-500 focus:border-blue-500 focus:outline-none"
                      />
                    </div>
                  </div>

                  {(lookingUpTitle || fetchingChords) && (
                    <p className="flex items-center gap-1.5 text-[11px] text-blue-300">
                      <Loader2 className="w-3 h-3 animate-spin" />
                      <span>
                        {lookingUpTitle
                          ? `Identificando autor, género y letra para "${title.trim()}"...`
                          : `Buscando letra oficial y acordes reales para "${title.trim()}"...`}
                      </span>
                    </p>
                  )}

                  {!lookingUpTitle && !fetchingChords && (autoFillBadge || chordsNotice?.type === 'success') && (
                    <p className="flex items-center gap-1.5 text-[11px] text-emerald-400">
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        {[
                          autoFillBadge,
                          chordsNotice?.type === 'success' ? chordsNotice.message : null,
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </span>
                    </p>
                  )}
                </div>

                {/* Projects Assignment */}
                <div className="space-y-2">
                  <span className="block text-xs font-medium text-zinc-300">
                    Proyectos donde se interpreta (opcional)
                  </span>
                  {workspaceProjects.length > 0 ? (
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                      {workspaceProjects.map((proj) => {
                        const active = projects.includes(proj.id);
                        return (
                          <button
                            key={proj.id}
                            type="button"
                            onClick={() => toggleProject(proj.id)}
                            className={`rounded-xl border px-3 py-2 text-left transition ${
                              active
                                ? 'border-blue-500 bg-blue-600/15 text-white'
                                : 'border-zinc-800 bg-[#09090b] text-zinc-400 hover:text-zinc-200'
                            }`}
                          >
                            <p className="text-xs font-semibold truncate">{proj.shortName}</p>
                            <p className="text-[11px] text-zinc-400 truncate">{proj.subtitle}</p>
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <p className="text-xs text-zinc-500">
                      Aún no tienes proyectos creados. Puedes guardar esta canción en General o crear un proyecto rápido aquí:
                    </p>
                  )}

                  <div className="flex items-center gap-2 pt-1">
                    <input
                      type="text"
                      value={quickProjectName}
                      onChange={(e) => setQuickProjectName(e.target.value)}
                      placeholder="Crear proyecto nuevo rápido (ej. Mi Banda)..."
                      className="h-9 flex-1 rounded-lg border border-zinc-800 bg-[#09090b] px-3 text-xs text-white placeholder:text-zinc-500 focus:border-blue-500 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={handleQuickAddProject}
                      disabled={!quickProjectName.trim()}
                      className="flex h-9 items-center gap-1 rounded-lg border border-zinc-700 bg-[#09090b] px-3 text-xs font-medium text-zinc-200 hover:border-blue-500/60 hover:text-white disabled:opacity-40 whitespace-nowrap"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Crear</span>
                    </button>
                  </div>
                </div>

                {/* Musical Metadata: Key, BPM, Time Signature */}
                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                      Tonalidad original
                    </label>
                    <select
                      value={originalKey}
                      onChange={(e) => {
                        keyTouchedRef.current = true;
                        setOriginalKey(e.target.value);
                      }}
                      className="w-full h-10 rounded-lg border border-zinc-800 bg-[#09090b] px-3 font-mono text-sm text-white focus:border-blue-500 focus:outline-none"
                    >
                      {ALL_MUSICAL_KEYS.map((k) => (
                        <option key={k} value={k}>
                          {k}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                      Tempo (BPM)
                    </label>
                    <input
                      type="number"
                      min={40}
                      max={220}
                      value={bpm}
                      onChange={(e) => {
                        bpmTouchedRef.current = true;
                        setBpm(Number(e.target.value));
                      }}
                      className="w-full h-10 rounded-lg border border-zinc-800 bg-[#09090b] px-3 font-mono text-sm tabular-nums text-white focus:border-blue-500 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-zinc-300 mb-1.5">Compás</label>
                    <select
                      value={timeSignature}
                      onChange={(e) => {
                        timeSigTouchedRef.current = true;
                        setTimeSignature(e.target.value as TimeSignature);
                      }}
                      className="w-full h-10 rounded-lg border border-zinc-800 bg-[#09090b] px-3 font-mono text-sm text-white focus:border-blue-500 focus:outline-none"
                    >
                      <option value="4/4">4/4</option>
                      <option value="6/8">6/8</option>
                      <option value="3/4">3/4</option>
                      <option value="2/4">2/4</option>
                    </select>
                  </div>
                </div>

                {/* Tags */}
                <div>
                  <span className="block text-xs font-medium text-zinc-300 mb-2">Etiquetas</span>
                  <div className="flex flex-wrap gap-1.5">
                    {SONG_TAGS.map((tag) => {
                      const active = tags.includes(tag);
                      return (
                        <button
                          key={tag}
                          type="button"
                          onClick={() => toggleTag(tag)}
                          className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                            active
                              ? 'border-blue-500 bg-blue-600/20 text-blue-300'
                              : 'border-zinc-800 bg-[#09090b] text-zinc-400 hover:text-zinc-200'
                          }`}
                        >
                          {tag}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Lyrics & Chords Editor (Chords strictly above lyrics + live visual preview) */}
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <label className="text-xs font-medium text-zinc-300">
                        Letra y Acordes (encima de la letra)
                      </label>
                      <div className="flex items-center rounded-lg border border-zinc-800 bg-[#09090b] p-0.5">
                        <button
                          type="button"
                          onClick={() => setLyricsViewMode('preview')}
                          className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition ${
                            lyricsViewMode === 'preview'
                              ? 'bg-zinc-800 text-white'
                              : 'text-zinc-400 hover:text-zinc-200'
                          }`}
                        >
                          Vista musical
                        </button>
                        <button
                          type="button"
                          onClick={() => setLyricsViewMode('edit')}
                          className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition ${
                            lyricsViewMode === 'edit'
                              ? 'bg-zinc-800 text-white'
                              : 'text-zinc-400 hover:text-zinc-200'
                          }`}
                        >
                          Editar texto
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-3">
                      <button
                        type="button"
                        disabled={fetchingChords || title.trim().length < 2}
                        onClick={() => void runLyricsChordsLookup(title, artist || undefined, true)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/10 px-2.5 py-1 text-xs font-semibold text-amber-300 hover:bg-amber-500/20 transition disabled:opacity-40"
                        title="Buscar letra real y acordes reales en la red"
                      >
                        {fetchingChords ? (
                          <>
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            <span>Buscando letra y acordes...</span>
                          </>
                        ) : (
                          <>
                            <Sparkles className="w-3.5 h-3.5" />
                            <span>Buscar letra y acordes reales</span>
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setChartSections(buildChartSectionsFromChordPro(chordPro, originalKey));
                          setModalTab('staff');
                        }}
                        className="inline-flex items-center gap-1 text-xs font-medium text-blue-400 hover:text-blue-300"
                      >
                        <Music4 className="w-3.5 h-3.5" />
                        <span>Generar pentagrama</span>
                      </button>
                    </div>
                  </div>

                  {fetchingChords && (
                    <p className="flex items-center gap-1.5 text-[11px] text-blue-300">
                      <Loader2 className="w-3 h-3 animate-spin" />
                      <span>
                        Buscando letra oficial y acordes reales para &ldquo;{title.trim()}&rdquo;...
                      </span>
                    </p>
                  )}

                  {!fetchingChords && chordsNotice && (
                    <div
                      className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs ${
                        chordsNotice.type === 'success'
                          ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-200'
                          : chordsNotice.type === 'info'
                            ? 'border-amber-500/40 bg-amber-500/10 text-amber-200'
                            : 'border-red-500/40 bg-red-500/10 text-red-200'
                      }`}
                    >
                      <span className="flex items-center gap-1.5">
                        {chordsNotice.type === 'success' ? (
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                        ) : (
                          <AlertCircle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                        )}
                        <span>{chordsNotice.message}</span>
                      </span>
                      {chordsNotice.sourceUrl && (
                        <a
                          href={chordsNotice.sourceUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-300 hover:text-blue-200 underline underline-offset-2"
                        >
                          <span>Ver fuente</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </div>
                  )}

                  {lyricsViewMode === 'preview' ? (
                    <ChordSheetViewer
                      chordPro={chordPro}
                      originalKey={originalKey}
                    />
                  ) : (
                    <textarea
                      rows={12}
                      value={sheetEditorText}
                      onChange={(e) => {
                        const raw = e.target.value;
                        setSheetEditorText(raw);
                        setChordPro(overLyricToChordPro(raw));
                      }}
                      spellCheck={false}
                      placeholder={`[Verso 1]\nG              D\nEscribe la letra con los acordes en la línea superior`}
                      className="w-full rounded-xl border border-zinc-800 bg-[#09090b] p-3.5 font-mono text-xs leading-relaxed text-zinc-100 whitespace-pre focus:border-blue-500 focus:outline-none"
                    />
                  )}
                </div>

                {/* Direct Media Resources: Camera Photo, PDF, YouTube / Audio Platforms */}
                <div className="rounded-xl border border-zinc-800/90 bg-[#0d0d10] p-4 space-y-3.5">
                  <div>
                    <p className="text-xs font-semibold text-white">
                      Adjuntar Fotos, PDF y Links de YouTube / Plataformas de Audio
                    </p>
                    <p className="mt-0.5 text-[11px] text-zinc-400">
                      Toma fotos de partituras con la cámara, sube archivos PDF o guarda enlaces de YouTube, Spotify, SoundCloud o Apple Music.
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <input
                      ref={cameraInputRef}
                      type="file"
                      accept="image/*"
                      capture="environment"
                      onChange={handlePendingPhoto}
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={() => cameraInputRef.current?.click()}
                      className="flex h-9 items-center gap-1.5 rounded-lg border border-blue-500/40 bg-blue-600/15 px-3 text-xs font-medium text-blue-300 hover:bg-blue-600/25 transition"
                    >
                      <Camera className="w-3.5 h-3.5" />
                      <span>Tomar Foto</span>
                    </button>

                    <input
                      ref={pdfInputRef}
                      type="file"
                      accept="application/pdf,.pdf"
                      onChange={handlePendingPdf}
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={() => pdfInputRef.current?.click()}
                      className="flex h-9 items-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 text-xs font-medium text-amber-300 hover:bg-amber-500/20 transition"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      <span>Subir PDF</span>
                    </button>
                  </div>

                  {/* Add YouTube / Audio Platform Link */}
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                    <input
                      type="text"
                      value={audioLinkTitle}
                      onChange={(e) => setAudioLinkTitle(e.target.value)}
                      placeholder="Etiqueta (ej. Video oficial / Pista)"
                      className="sm:col-span-4 h-9 rounded-lg border border-zinc-800 bg-[#09090b] px-3 text-xs text-white placeholder:text-zinc-500 focus:border-blue-500 focus:outline-none"
                    />
                    <input
                      type="url"
                      value={audioLinkUrl}
                      onChange={(e) => setAudioLinkUrl(e.target.value)}
                      placeholder="Link YouTube, Spotify, SoundCloud, Deezer..."
                      className="sm:col-span-6 h-9 rounded-lg border border-zinc-800 bg-[#09090b] px-3 text-xs text-white placeholder:text-zinc-500 focus:border-blue-500 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={handleAddPendingAudioLink}
                      disabled={!audioLinkUrl.trim()}
                      className="sm:col-span-2 flex h-9 items-center justify-center gap-1 rounded-lg border border-zinc-700 bg-[#18181b] px-2.5 text-xs font-medium text-zinc-200 hover:border-blue-500/60 hover:text-white disabled:opacity-40"
                    >
                      <Youtube className="w-3.5 h-3.5 text-red-400" />
                      <span>Agregar</span>
                    </button>
                  </div>

                  {pendingResources.length > 0 && (
                    <div className="space-y-1.5 pt-1">
                      {pendingResources.map((res) => (
                        <div
                          key={res.id}
                          className="flex items-center justify-between gap-2 rounded-lg border border-zinc-800 bg-[#18181b] px-3 py-2 text-xs"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            {res.type === 'pdf' ? (
                              <FileText className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                            ) : res.type === 'audio_link' ? (
                              <Youtube className="w-3.5 h-3.5 text-red-400 shrink-0" />
                            ) : (
                              <FileImage className="w-3.5 h-3.5 text-blue-400 shrink-0" />
                            )}
                            <span className="truncate text-zinc-200">{res.name}</span>
                            {res.platform && (
                              <span className="text-[11px] font-mono text-zinc-400 shrink-0">
                                ({res.platform})
                              </span>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              setPendingResources((prev) => prev.filter((r) => r.id !== res.id))
                            }
                            className="text-zinc-500 hover:text-red-400 shrink-0"
                            aria-label="Quitar recurso"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </>
            ) : (
              /* Tab 2: Live Interactive Musical Staff Builder */
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-800 bg-[#09090b] px-4 py-2.5 text-xs text-zinc-400">
                  <span>
                    Edita secciones, compases, repeticiones, casillas y tonalidad directamente sobre el pentagrama.
                  </span>
                  <div className="flex items-center gap-3 font-mono text-zinc-300">
                    <span>{bpm} BPM</span>
                    <span>·</span>
                    <span>{timeSignature}</span>
                  </div>
                </div>

                <StaffChartBuilder
                  title={title || 'Nueva Canción'}
                  artist={artist || 'Arreglo Preliminar'}
                  originalKey={originalKey}
                  bpm={bpm}
                  timeSignature={timeSignature}
                  chordPro={chordPro}
                  sections={chartSections}
                  editable={true}
                  onChangeSections={setChartSections}
                  onApplyTransposedKey={handleApplyTransposedKey}
                  onOpenFullscreen={onOpenFullscreenChart}
                />
              </div>
            )}
          </div>

          {/* Sticky Footer */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-zinc-800 bg-[#141417] px-5 py-3.5">
            <p className="text-xs text-zinc-400">
              {!title.trim()
                ? 'Completa el título en la pestaña "Datos y Letra" para guardar.'
                : `${title} · Tono ${originalKey} · ${bpm} BPM · ${chartSections.length} secciones en pentagrama`}
            </p>
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="h-10 rounded-lg border border-zinc-800 px-4 text-xs font-medium text-zinc-300 hover:bg-zinc-800"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="h-10 rounded-lg bg-blue-600 px-5 text-xs font-semibold text-white hover:bg-blue-500"
              >
                {initialSong ? 'Guardar cambios' : 'Crear canción'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
