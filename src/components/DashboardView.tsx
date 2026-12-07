import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Calendar,
  Check,
  FolderPlus,
  HeartHandshake,
  Library,
  Music,
  Play,
  Plus,
  Radio,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { getProjectMeta } from '../types';

function formatEventDate(isoDate: string): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  return dt.toLocaleDateString('es-ES', {
    weekday: 'long',
    day: 'numeric',
    month: 'short',
  });
}

export const DashboardView: React.FC = () => {
  const {
    currentUser,
    isGeneralUser,
    canEditWorkspace,
    projects,
    addProject,
    deleteProject,
    activeProject,
    setActiveProject,
    songs,
    events,
    equipmentNeeds,
    setActiveTab,
    setSelectedSongId,
    setSelectedEventId,
    setAttendanceStatus,
    startLiveMode,
    loadAudioTrack,
    setIsPlayerExpanded,
  } = useApp();

  const [showProjectModal, setShowProjectModal] = useState(false);
  const [newProjName, setNewProjName] = useState('');
  const [newProjSubtitle, setNewProjSubtitle] = useState('');

  const filteredEvents = useMemo(() => {
    const list =
      activeProject === 'all'
        ? events
        : events.filter((ev) => ev.projectId === activeProject);
    return [...list].sort((a, b) => a.date.localeCompare(b.date));
  }, [events, activeProject]);

  const filteredSongs = useMemo(() => {
    if (activeProject === 'all') return songs;
    return songs.filter((s) => s.projects.includes(activeProject));
  }, [songs, activeProject]);

  const nextEvent = filteredEvents[0] ?? null;
  const nextEventProject = nextEvent ? getProjectMeta(nextEvent.projectId, projects) : null;
  const myAssignment = nextEvent?.assignments.find((a) => a.userId === currentUser?.id);

  const relevantEquipment = useMemo(() => {
    if (activeProject === 'church' || activeProject === 'social') {
      return equipmentNeeds.filter((eq) => eq.projectId === activeProject);
    }
    return equipmentNeeds;
  }, [equipmentNeeds, activeProject]);

  const totalEqTarget = relevantEquipment.reduce((s, e) => s + e.targetAmount, 0);
  const totalEqRaised = relevantEquipment.reduce((s, e) => s + e.raisedAmount, 0);
  const showDonationsCard = !isGeneralUser && activeProject !== 'secular';
  const isWorkspaceBlank = projects.length === 0 && songs.length === 0 && events.length === 0;

  const handleCreateProject = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newProjName.trim()) return;
    const created = addProject({
      name: newProjName.trim(),
      subtitle: newProjSubtitle.trim() || 'Ensayos, repertorio y eventos',
    });
    setActiveProject(created.id);
    setNewProjName('');
    setNewProjSubtitle('');
    setShowProjectModal(false);
  };

  const roleHeaderLabel =
    currentUser?.role === 'director'
      ? 'Administrador / Director'
      : currentUser?.role === 'musician'
        ? 'Integrante'
        : 'Espacio Personal';

  return (
    <div className="space-y-8">
      {/* Page Intro + Project Switcher */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-zinc-400">
              {roleHeaderLabel} · {currentUser?.instrument}
            </p>
            <h1 className="mt-1 text-2xl font-bold tracking-tight text-white sm:text-3xl">
              Hola, {currentUser?.name.split(' ')[0]}
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {canEditWorkspace && (
              <button
                type="button"
                onClick={() => setShowProjectModal(true)}
                className="flex h-10 items-center gap-2 rounded-lg border border-zinc-800 bg-[#18181b] px-3.5 text-xs font-medium text-zinc-200 hover:border-amber-500/60 hover:text-white transition whitespace-nowrap"
              >
                <FolderPlus className="w-4 h-4 text-amber-400" />
                <span>Nuevo Proyecto</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setIsPlayerExpanded(true)}
              className="flex h-10 items-center gap-2 rounded-lg border border-zinc-800 bg-[#18181b] px-4 text-xs font-medium text-zinc-200 hover:border-blue-500/60 hover:text-white transition whitespace-nowrap"
            >
              <SlidersHorizontal className="w-4 h-4 text-blue-400" />
              <span>Abrir Estudio DSP</span>
            </button>
          </div>
        </div>

        {/* Multi-Project Segmented Control */}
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
      </div>

      {/* Blank Personal Workspace Welcome */}
      {isWorkspaceBlank ? (
        <section className="rounded-2xl border border-zinc-800/90 bg-[#18181b] p-6 sm:p-8 space-y-6">
          <div className="max-w-2xl space-y-1.5">
            <p className="text-xs font-semibold text-blue-400">
              Espacio en blanco · Listo para personalizar
            </p>
            <h2 className="text-xl font-bold text-white sm:text-2xl">
              Comienza a armar tus proyectos, repertorios y ensayos
            </h2>
            <p className="text-sm text-zinc-400 leading-relaxed">
              Tu cuenta incluye todas las herramientas de CMUSIC vacías para que las organices a tu manera: crea tus proyectos musicales, carga canciones con acordes y pentagrama, programa ensayos o eventos y usa el estudio DSP y el Modo En Vivo.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            <button
              type="button"
              onClick={() => setShowProjectModal(true)}
              className="rounded-xl border border-zinc-800 bg-[#09090b] p-5 text-left hover:border-blue-500/60 transition space-y-2.5"
            >
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-amber-500/15 text-amber-400">
                <FolderPlus className="w-5 h-5" />
              </div>
              <p className="text-sm font-semibold text-white">1. Crear primer proyecto</p>
              <p className="text-xs text-zinc-400 leading-relaxed">
                Ej. Mi Banda, Ministerio de Alabanza, Dúo Acústico o Clases.
              </p>
            </button>

            <button
              type="button"
              onClick={() => {
                setSelectedSongId(null);
                setActiveTab('songs');
              }}
              className="rounded-xl border border-zinc-800 bg-[#09090b] p-5 text-left hover:border-blue-500/60 transition space-y-2.5"
            >
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-blue-600/15 text-blue-400">
                <Library className="w-5 h-5" />
              </div>
              <p className="text-sm font-semibold text-white">2. Agregar repertorio</p>
              <p className="text-xs text-zinc-400 leading-relaxed">
                Pega un enlace para detectar tono/BPM o construye tu propio pentagrama y descarga en MP3.
              </p>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('events')}
              className="rounded-xl border border-zinc-800 bg-[#09090b] p-5 text-left hover:border-blue-500/60 transition space-y-2.5"
            >
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-400">
                <Calendar className="w-5 h-5" />
              </div>
              <p className="text-sm font-semibold text-white">3. Programar ensayos y eventos</p>
              <p className="text-xs text-zinc-400 leading-relaxed">
                Organiza fechas, orden de canciones (setlist), tonalidades y Modo En Vivo.
              </p>
            </button>
          </div>
        </section>
      ) : (
        <>
          {/* Focal Anchor: Next Scheduled Event / Gig / Service */}
          {nextEvent ? (
            <section className="rounded-2xl border border-zinc-800/90 bg-[#18181b] p-5 sm:p-6">
              <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
                <div className="space-y-2 max-w-2xl">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-400">
                    <span className="font-semibold text-blue-400">{nextEventProject?.shortName}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-semibold text-amber-400">{nextEvent.category}</span>
                    <span aria-hidden="true">·</span>
                    <span className="capitalize">{formatEventDate(nextEvent.date)}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">{nextEvent.time} hs</span>
                    <span aria-hidden="true">·</span>
                    <span>{nextEvent.location}</span>
                  </div>
                  <h2 className="text-xl font-bold text-white sm:text-2xl">{nextEvent.title}</h2>
                  {nextEvent.generalNotes && (
                    <p className="text-sm text-zinc-300 leading-relaxed">{nextEvent.generalNotes}</p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedEventId(nextEvent.id);
                      setActiveTab('events');
                    }}
                    className="flex h-11 items-center gap-2 rounded-xl border border-zinc-700 bg-[#09090b] px-4 text-xs font-medium text-zinc-200 hover:border-zinc-600 hover:text-white transition whitespace-nowrap"
                  >
                    <Calendar className="w-4 h-4" />
                    <span>Ver Setlist</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => startLiveMode(nextEvent.id)}
                    className="flex h-11 items-center gap-2 rounded-xl bg-blue-600 px-5 text-sm font-semibold text-white hover:bg-blue-500 active:scale-[0.98] transition whitespace-nowrap"
                  >
                    <Radio className="w-4 h-4" />
                    <span>Iniciar Modo En Vivo</span>
                  </button>
                </div>
              </div>

              {/* Setlist Preview Strip */}
              <div className="mt-6 border-t border-zinc-800/80 pt-5">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-xs font-semibold text-zinc-400">
                    Orden del repertorio ({nextEvent.setlist.length} canciones)
                  </h3>
                  {currentUser && (
                    <div className="flex items-center gap-2">
                      <span className="text-xs text-zinc-400 hidden sm:inline">Tu asistencia:</span>
                      <button
                        type="button"
                        onClick={() => setAttendanceStatus(nextEvent.id, currentUser.id, 'confirmed')}
                        className={`flex h-8 items-center gap-1 rounded-lg px-2.5 text-xs font-medium transition ${
                          myAssignment?.status === 'confirmed'
                            ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                            : 'border border-zinc-800 bg-[#09090b] text-zinc-300 hover:border-zinc-700'
                        }`}
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>Asistiré</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setAttendanceStatus(nextEvent.id, currentUser.id, 'declined')}
                        className={`flex h-8 items-center gap-1 rounded-lg px-2.5 text-xs font-medium transition ${
                          myAssignment?.status === 'declined'
                            ? 'bg-red-500/20 text-red-300 border border-red-500/40'
                            : 'border border-zinc-800 bg-[#09090b] text-zinc-300 hover:border-zinc-700'
                        }`}
                      >
                        <X className="w-3.5 h-3.5" />
                        <span>No puedo</span>
                      </button>
                    </div>
                  )}
                </div>

                {nextEvent.setlist.length === 0 ? (
                  <p className="py-3 text-xs text-zinc-500">
                    Este evento aún no tiene canciones en el setlist. Abre &quot;Ver Setlist&quot; para agregarlas.
                  </p>
                ) : (
                  <div className="divide-y divide-zinc-800/70">
                    {nextEvent.setlist.map((item, idx) => {
                      const song = songs.find((s) => s.id === item.songId);
                      if (!song) return null;
                      return (
                        <div
                          key={item.id}
                          className="flex items-center justify-between gap-3 py-2.5 hover:bg-zinc-900/50 rounded-lg px-2 -mx-2 transition"
                        >
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedSongId(song.id);
                              setActiveTab('songs');
                            }}
                            className="flex min-w-0 flex-1 items-center gap-3 text-left"
                          >
                            <span className="font-mono text-xs tabular-nums text-zinc-500 w-6">
                              {String(idx + 1).padStart(2, '0')}.
                            </span>
                            <div className="min-w-0">
                              <p className="truncate text-sm font-medium text-white">{song.title}</p>
                              <p className="truncate text-xs text-zinc-400">
                                {song.artist}
                                {item.notes ? ` · ${item.notes}` : ''}
                              </p>
                            </div>
                          </button>

                          <div className="flex items-center gap-4 shrink-0">
                            <div className="text-right font-mono tabular-nums">
                              <span className="text-sm font-bold text-amber-400">{item.eventKey}</span>
                              <span className="ml-2 text-xs text-zinc-500 hidden sm:inline">
                                {song.bpm} BPM
                              </span>
                            </div>
                            {song.audioTracks[0] && (
                              <button
                                type="button"
                                onClick={() => loadAudioTrack(song, song.audioTracks[0], true)}
                                className="flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-800 bg-[#09090b] text-zinc-300 hover:border-blue-500/60 hover:text-blue-400 transition"
                                title={`Ensayar audio de ${song.title}`}
                              >
                                <Play className="w-3.5 h-3.5 translate-x-0.5" />
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </section>
          ) : (
            <section className="rounded-2xl border border-zinc-800 bg-[#18181b] p-6 text-center">
              <p className="text-sm text-zinc-400">
                No hay ensayos o eventos programados en este proyecto todavía.
              </p>
              <button
                type="button"
                onClick={() => setActiveTab('events')}
                className="mt-3 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-500"
              >
                Programar ensayo o evento
              </button>
            </section>
          )}

          {/* Dynamic Projects Overview Strip */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-white">
                {isGeneralUser ? `Mis Proyectos (${projects.length})` : `Proyectos (${projects.length})`}
              </h2>
              {canEditWorkspace && (
                <button
                  type="button"
                  onClick={() => setShowProjectModal(true)}
                  className="flex items-center gap-1 text-xs font-medium text-blue-400 hover:text-blue-300"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Crear proyecto</span>
                </button>
              )}
            </div>

            {projects.length === 0 ? (
              <div className="rounded-xl border border-dashed border-zinc-800 bg-[#141418] p-5 flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs text-zinc-400">
                  Aún no has creado proyectos. Organiza tus bandas, ensayos o ministerios por proyecto.
                </p>
                <button
                  type="button"
                  onClick={() => setShowProjectModal(true)}
                  className="h-9 rounded-lg border border-zinc-700 bg-[#09090b] px-3.5 text-xs font-medium text-white hover:border-blue-500/60"
                >
                  + Crear proyecto
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                {projects.map((proj) => {
                  const projEvents = events.filter((e) => e.projectId === proj.id).length;
                  const projSongs = songs.filter((s) => s.projects.includes(proj.id)).length;
                  const isSelected = activeProject === proj.id;
                  const isDefaultOrgProj = ['church', 'secular', 'social'].includes(proj.id);
                  return (
                    <div
                      key={proj.id}
                      className={`group relative rounded-xl border p-4 transition ${
                        isSelected
                          ? 'border-blue-500/70 bg-[#18181b]'
                          : 'border-zinc-800/80 bg-[#141418] hover:border-zinc-700'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => setActiveProject(isSelected ? 'all' : proj.id)}
                        className="w-full text-left"
                      >
                        <div className="flex items-center justify-between gap-2 pr-6">
                          <p className="text-sm font-semibold text-white truncate">{proj.name}</p>
                          {proj.supportsDonations && (
                            <span className="text-[11px] font-medium text-amber-400 shrink-0">
                              Donaciones
                            </span>
                          )}
                        </div>
                        <p className="mt-1 text-xs text-zinc-400 leading-relaxed">{proj.subtitle}</p>
                        <p className="mt-3 font-mono text-xs tabular-nums text-zinc-300">
                          {projSongs} canciones · {projEvents} eventos
                        </p>
                      </button>

                      {canEditWorkspace && (!isDefaultOrgProj || isGeneralUser) && (
                        <button
                          type="button"
                          onClick={() => deleteProject(proj.id)}
                          className="absolute top-3 right-3 flex h-7 w-7 items-center justify-center rounded-lg text-zinc-500 opacity-0 group-hover:opacity-100 hover:bg-zinc-800 hover:text-red-400 transition"
                          title="Eliminar proyecto"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Donations & Equipment Maintenance Callout (Org workspace only) */}
          {showDonationsCard && (
            <section className="flex flex-col gap-4 rounded-2xl border border-zinc-800/90 bg-[#18181b] p-5 sm:flex-row sm:items-center sm:justify-between">
              <div className="space-y-1 max-w-2xl">
                <p className="text-xs font-semibold text-amber-400">
                  Donaciones y Ofrendas · Iglesia y Labor Social
                </p>
                <h2 className="text-base font-semibold text-white">
                  Recuperación de equipos e instrumentos dañados ({relevantEquipment.length} publicados)
                </h2>
                <p className="text-xs text-zinc-400 leading-relaxed">
                  Recaudado{' '}
                  <span className="font-mono font-semibold text-white tabular-nums">
                    ${totalEqRaised} / ${totalEqTarget} USD
                  </span>{' '}
                  para reparaciones prioritarias en iglesia, penales, geriátricos, hospitales y calle.
                </p>
              </div>

              <button
                type="button"
                onClick={() => setActiveTab('donations')}
                className="flex h-10 shrink-0 items-center justify-center gap-2 rounded-xl border border-amber-500/50 bg-amber-500/10 px-4 text-xs font-semibold text-amber-300 hover:bg-amber-500/20 transition whitespace-nowrap"
              >
                <HeartHandshake className="w-4 h-4" />
                <span>Ver equipos y apoyar</span>
              </button>
            </section>
          )}

          {/* Quick Repertoire Access */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-white">
                Repertorio ({filteredSongs.length})
              </h2>
              <button
                type="button"
                onClick={() => {
                  setSelectedSongId(null);
                  setActiveTab('songs');
                }}
                className="flex items-center gap-1 text-xs font-medium text-blue-400 hover:text-blue-300"
              >
                <span>Ver biblioteca completa</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {filteredSongs.length === 0 ? (
              <div className="rounded-xl border border-zinc-800/80 bg-[#18181b] p-6 text-center space-y-3">
                <p className="text-xs text-zinc-400">
                  Aún no hay canciones registradas aquí.
                </p>
                {canEditWorkspace && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedSongId(null);
                      setActiveTab('songs');
                    }}
                    className="h-9 rounded-lg bg-blue-600 px-4 text-xs font-semibold text-white hover:bg-blue-500"
                  >
                    Agregar canciones al repertorio
                  </button>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {filteredSongs.slice(0, 4).map((song) => (
                  <div
                    key={song.id}
                    className="flex items-center justify-between gap-4 rounded-xl border border-zinc-800/80 bg-[#18181b] p-4 hover:border-zinc-700 transition"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedSongId(song.id);
                        setActiveTab('songs');
                      }}
                      className="flex min-w-0 flex-1 items-center gap-3.5 text-left"
                    >
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-zinc-800 bg-[#09090b] font-mono text-sm font-bold text-amber-400">
                        {song.originalKey}
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-white">{song.title}</p>
                        <p className="truncate text-xs text-zinc-400">
                          {song.artist} · {song.bpm} BPM · {song.timeSignature}
                        </p>
                        <p className="mt-0.5 truncate text-[11px] text-zinc-500">
                          {song.projects.length > 0
                            ? song.projects.map((p) => getProjectMeta(p, projects).shortName).join(' / ')
                            : 'General'}{' '}
                          · {song.tags.join(' · ')}
                        </p>
                      </div>
                    </button>

                    {song.audioTracks[0] && (
                      <button
                        type="button"
                        onClick={() => {
                          loadAudioTrack(song, song.audioTracks[0], true);
                          setIsPlayerExpanded(true);
                        }}
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-zinc-800 bg-[#09090b] text-zinc-300 hover:border-blue-500/60 hover:text-blue-400 transition"
                        title="Cargar en Estudio DSP"
                      >
                        <Music className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        </>
      )}

      {/* Create New Project Modal */}
      {showProjectModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-zinc-800 bg-[#18181b] shadow-2xl">
            <div className="flex items-center justify-between border-b border-zinc-800 px-5 py-4">
              <h2 className="text-base font-semibold text-white">Crear Nuevo Proyecto</h2>
              <button
                type="button"
                onClick={() => setShowProjectModal(false)}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-zinc-400 hover:bg-zinc-800 hover:text-white"
                aria-label="Cerrar"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateProject} className="p-5 space-y-4">
              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                  Nombre del proyecto o agrupación
                </label>
                <input
                  type="text"
                  required
                  value={newProjName}
                  onChange={(e) => setNewProjName(e.target.value)}
                  placeholder="Ej. Banda Acústica, Iglesia Local, Trío Latino..."
                  className="w-full h-10 rounded-lg border border-zinc-800 bg-[#09090b] px-3 text-sm text-white placeholder:text-zinc-500 focus:border-blue-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                  Descripción breve (opcional)
                </label>
                <input
                  type="text"
                  value={newProjSubtitle}
                  onChange={(e) => setNewProjSubtitle(e.target.value)}
                  placeholder="Ej. Ensayos los jueves y presentaciones de fin de semana"
                  className="w-full h-10 rounded-lg border border-zinc-800 bg-[#09090b] px-3 text-sm text-white placeholder:text-zinc-500 focus:border-blue-500 focus:outline-none"
                />
              </div>

              <div className="flex justify-end gap-2 border-t border-zinc-800 pt-4">
                <button
                  type="button"
                  onClick={() => setShowProjectModal(false)}
                  className="h-10 rounded-lg border border-zinc-800 px-4 text-xs font-medium text-zinc-300 hover:bg-zinc-800"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="h-10 rounded-lg bg-blue-600 px-5 text-xs font-semibold text-white hover:bg-blue-500"
                >
                  Crear proyecto
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
