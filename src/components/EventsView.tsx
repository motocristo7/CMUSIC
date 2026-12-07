import React, { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Calendar,
  Check,
  GripVertical,
  HeartHandshake,
  Play,
  Plus,
  Radio,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  EventCategory,
  getEventCategoriesForProject,
  getProjectMeta,
  ProjectId,
  SetlistItem,
} from '../types';
import { ALL_MUSICAL_KEYS } from '../utils/chords';

function formatShortDate(isoDate: string): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  return dt.toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric', month: 'short' });
}

export const EventsView: React.FC = () => {
  const {
    events,
    songs,
    users,
    projects,
    addProject,
    currentUser,
    isGeneralUser,
    activeProject,
    setActiveProject,
    canEditWorkspace,
    selectedEventId,
    setSelectedEventId,
    addEvent,
    updateEvent,
    deleteEvent,
    setAttendanceStatus,
    startLiveMode,
    setActiveTab,
    setSelectedSongId,
    loadAudioTrack,
    setIsPlayerExpanded,
  } = useApp();

  const [showNewModal, setShowNewModal] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newProjectId, setNewProjectId] = useState<ProjectId>(
    activeProject === 'all' ? (projects[0]?.id ?? 'general') : activeProject
  );
  const [quickProjectName, setQuickProjectName] = useState('');
  const [newCategory, setNewCategory] = useState<EventCategory>('Ensayo');
  const [newDate, setNewDate] = useState('2026-12-08');
  const [newTime, setNewTime] = useState('19:00');
  const [newLocation, setNewLocation] = useState('');
  const [newNotes, setNewNotes] = useState('');

  const [songToAddId, setSongToAddId] = useState('');
  const [userToAssignId, setUserToAssignId] = useState('');
  const [dragIndex, setDragIndex] = useState<number | null>(null);

  const sortedEvents = useMemo(() => {
    const filtered =
      activeProject === 'all'
        ? events
        : events.filter((ev) => ev.projectId === activeProject);
    return [...filtered].sort((a, b) => a.date.localeCompare(b.date));
  }, [events, activeProject]);

  const selectedEvent = useMemo(
    () => sortedEvents.find((ev) => ev.id === selectedEventId) ?? sortedEvents[0] ?? null,
    [sortedEvents, selectedEventId]
  );

  const handleOpenNewModal = () => {
    const defaultProj: ProjectId =
      activeProject === 'all' ? (projects[0]?.id ?? 'general') : activeProject;
    setNewProjectId(defaultProj);
    setNewCategory(getEventCategoriesForProject(defaultProj)[0]);
    setNewTitle('');
    setNewLocation('');
    setNewNotes('');
    setQuickProjectName('');
    setShowNewModal(true);
  };

  const handleQuickCreateProject = () => {
    if (!quickProjectName.trim()) return;
    const created = addProject({ name: quickProjectName.trim() });
    setNewProjectId(created.id);
    setNewCategory(getEventCategoriesForProject(created.id)[0]);
    setQuickProjectName('');
  };

  const handleCreateEvent = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    addEvent({
      title: newTitle.trim(),
      projectId: newProjectId,
      category: newCategory,
      date: newDate,
      time: newTime,
      location: newLocation.trim() || 'Por definir',
      generalNotes: newNotes.trim(),
      setlist: [],
      assignments: currentUser
        ? [{ userId: currentUser.id, instrument: currentUser.instrument, status: 'confirmed' }]
        : [],
    });
    setShowNewModal(false);
  };

  const handleAddSongToSetlist = () => {
    if (!selectedEvent || !songToAddId) return;
    const song = songs.find((s) => s.id === songToAddId);
    if (!song) return;
    const newItem: SetlistItem = {
      id: `set-${Date.now()}`,
      songId: song.id,
      eventKey: song.originalKey,
      notes: '',
    };
    updateEvent(selectedEvent.id, { setlist: [...selectedEvent.setlist, newItem] });
    setSongToAddId('');
  };

  const moveSetlistItem = (fromIdx: number, toIdx: number) => {
    if (!selectedEvent) return;
    if (toIdx < 0 || toIdx >= selectedEvent.setlist.length || fromIdx === toIdx) return;
    const next = [...selectedEvent.setlist];
    const [moved] = next.splice(fromIdx, 1);
    next.splice(toIdx, 0, moved);
    updateEvent(selectedEvent.id, { setlist: next });
  };

  const updateSetlistItem = (itemId: string, patch: Partial<SetlistItem>) => {
    if (!selectedEvent) return;
    updateEvent(selectedEvent.id, {
      setlist: selectedEvent.setlist.map((it) => (it.id === itemId ? { ...it, ...patch } : it)),
    });
  };

  const removeSetlistItem = (itemId: string) => {
    if (!selectedEvent) return;
    updateEvent(selectedEvent.id, {
      setlist: selectedEvent.setlist.filter((it) => it.id !== itemId),
    });
  };

  const handleAssignMusician = () => {
    if (!selectedEvent || !userToAssignId) return;
    const user = users.find((u) => u.id === userToAssignId);
    if (!user) return;
    if (selectedEvent.assignments.some((a) => a.userId === user.id)) return;
    updateEvent(selectedEvent.id, {
      assignments: [
        ...selectedEvent.assignments,
        { userId: user.id, instrument: user.instrument, status: 'pending' },
      ],
    });
    setUserToAssignId('');
  };

  const removeAssignment = (userId: string) => {
    if (!selectedEvent) return;
    updateEvent(selectedEvent.id, {
      assignments: selectedEvent.assignments.filter((a) => a.userId !== userId),
    });
  };

  const assignableUsers = isGeneralUser
    ? users.filter((u) => u.id === currentUser?.id)
    : users.filter((u) => u.role !== 'general');

  const unassignedUsers = selectedEvent
    ? assignableUsers.filter((u) => !selectedEvent.assignments.some((a) => a.userId === u.id))
    : [];

  const myAssignment = selectedEvent?.assignments.find((a) => a.userId === currentUser?.id);
  const selectedProjectMeta = selectedEvent
    ? getProjectMeta(selectedEvent.projectId, projects)
    : null;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white">Agenda, Ensayos y Eventos</h1>
          <p className="mt-1 text-sm text-zinc-400">
            {isGeneralUser
              ? 'Organiza tus ensayos, presentaciones, setlists y tonalidades por proyecto.'
              : 'Servicios de iglesia, presentaciones seculares en restaurantes/fiestas y jornadas de labor social.'}
          </p>
        </div>

        {canEditWorkspace && (
          <button
            type="button"
            onClick={handleOpenNewModal}
            className="flex h-10 items-center gap-2 rounded-xl bg-blue-600 px-4 text-xs font-semibold text-white hover:bg-blue-500 transition whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>Programar Ensayo / Evento</span>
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
            Todos ({events.length})
          </button>
          {projects.map((proj) => {
            const count = events.filter((e) => e.projectId === proj.id).length;
            return (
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
                {proj.shortName} ({count})
              </button>
            );
          })}
        </div>
      )}

      {/* Main Split: Event List + Event Detail */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12 items-start">
        {/* Left: Events List */}
        <div className="xl:col-span-4 space-y-2.5">
          {sortedEvents.length === 0 ? (
            <div className="rounded-2xl border border-zinc-800 bg-[#18181b] p-6 text-center space-y-3">
              <p className="text-sm text-zinc-400">
                No hay ensayos ni eventos programados todavía.
              </p>
              {canEditWorkspace && (
                <button
                  type="button"
                  onClick={handleOpenNewModal}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 text-xs font-semibold text-white hover:bg-blue-500"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Programar primero</span>
                </button>
              )}
            </div>
          ) : (
            sortedEvents.map((ev) => {
              const isSelected = selectedEvent?.id === ev.id;
              const confirmed = ev.assignments.filter((a) => a.status === 'confirmed').length;
              const proj = getProjectMeta(ev.projectId, projects);
              return (
                <button
                  key={ev.id}
                  type="button"
                  onClick={() => setSelectedEventId(ev.id)}
                  className={`w-full rounded-xl border p-4 text-left transition ${
                    isSelected
                      ? 'border-blue-500/70 bg-[#18181b]'
                      : 'border-zinc-800/80 bg-[#131316] hover:border-zinc-700'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-xs text-zinc-400">
                    <span className="truncate">
                      <span className="font-semibold text-blue-400">{proj.shortName}</span>
                      {' · '}
                      <span className="text-amber-400">{ev.category}</span>
                    </span>
                    <span className="font-mono tabular-nums capitalize shrink-0">
                      {formatShortDate(ev.date)}
                    </span>
                  </div>
                  <p className="mt-1.5 text-sm font-semibold text-white">{ev.title}</p>
                  <p className="mt-1 text-xs text-zinc-400 font-mono tabular-nums">
                    {ev.time} hs · {ev.setlist.length} canciones · {confirmed}/{ev.assignments.length} conf.
                  </p>
                </button>
              );
            })
          )}
        </div>

        {/* Right: Selected Event Details */}
        <div className="xl:col-span-8 space-y-5">
          {!selectedEvent ? (
            <div className="rounded-2xl border border-zinc-800 bg-[#18181b] p-10 text-center space-y-3">
              <Calendar className="mx-auto h-8 w-8 text-zinc-600" />
              <p className="text-sm text-zinc-400">
                {events.length === 0
                  ? 'Programa tu primer ensayo o evento para armar su setlist y abrir el Modo En Vivo.'
                  : 'Selecciona un evento para gestionar su setlist y detalles.'}
              </p>
              {events.length === 0 && canEditWorkspace && (
                <button
                  type="button"
                  onClick={handleOpenNewModal}
                  className="inline-flex h-10 items-center gap-2 rounded-xl bg-blue-600 px-4 text-xs font-semibold text-white hover:bg-blue-500"
                >
                  <Plus className="w-4 h-4" />
                  <span>Programar ensayo o evento</span>
                </button>
              )}
            </div>
          ) : (
            <>
              {/* Event Header Card */}
              <div className="rounded-2xl border border-zinc-800/90 bg-[#18181b] p-5 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-400">
                      <span className="font-semibold text-blue-400">
                        {selectedProjectMeta?.name}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-semibold text-amber-400">{selectedEvent.category}</span>
                      <span aria-hidden="true">·</span>
                      <span className="capitalize">{formatShortDate(selectedEvent.date)}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">{selectedEvent.time} hs</span>
                      <span aria-hidden="true">·</span>
                      <span>{selectedEvent.location}</span>
                    </div>
                    <h2 className="mt-1 text-xl font-bold text-white">{selectedEvent.title}</h2>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {selectedProjectMeta?.supportsDonations && (
                      <button
                        type="button"
                        onClick={() => {
                          setActiveProject(selectedEvent.projectId);
                          setActiveTab('donations');
                        }}
                        className="flex h-11 items-center gap-1.5 rounded-xl border border-amber-500/40 bg-amber-500/10 px-3.5 text-xs font-semibold text-amber-300 hover:bg-amber-500/20 transition whitespace-nowrap"
                      >
                        <HeartHandshake className="w-4 h-4" />
                        <span>Donaciones / Equipos</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => startLiveMode(selectedEvent.id)}
                      className="flex h-11 items-center gap-2 rounded-xl bg-blue-600 px-5 text-sm font-semibold text-white hover:bg-blue-500 active:scale-[0.98] transition whitespace-nowrap"
                    >
                      <Radio className="w-4 h-4" />
                      <span>Iniciar Modo En Vivo</span>
                    </button>

                    {canEditWorkspace && (
                      <button
                        type="button"
                        onClick={() => deleteEvent(selectedEvent.id)}
                        className="flex h-11 w-11 items-center justify-center rounded-xl border border-zinc-800 bg-[#09090b] text-zinc-400 hover:border-red-500/50 hover:text-red-400"
                        title="Eliminar evento"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>

                {/* General Rehearsal / Logistics Notes */}
                <div className="border-t border-zinc-800/80 pt-4">
                  <label className="block text-xs font-medium text-zinc-400 mb-1.5">
                    Notas de logística, sonido y ensayo
                  </label>
                  {canEditWorkspace ? (
                    <textarea
                      rows={2}
                      value={selectedEvent.generalNotes}
                      onChange={(e) =>
                        updateEvent(selectedEvent.id, { generalNotes: e.target.value })
                      }
                      placeholder="Ej. Llevar cabina portátil, revisar cables XLR, ensayar transición..."
                      className="w-full rounded-xl border border-zinc-800 bg-[#09090b] px-3.5 py-2.5 text-sm text-zinc-200 focus:border-blue-500 focus:outline-none"
                    />
                  ) : (
                    <p className="text-sm text-zinc-300">
                      {selectedEvent.generalNotes || 'Sin notas registradas para este evento.'}
                    </p>
                  )}
                </div>

                {/* Quick RSVP Bar for Current Musician */}
                {currentUser && (
                  <div className="flex flex-wrap items-center justify-between gap-3 border-t border-zinc-800/80 pt-4">
                    <div className="text-xs text-zinc-300">
                      Tu estado de asistencia ({currentUser.instrument}):{' '}
                      <strong
                        className={
                          myAssignment?.status === 'confirmed'
                            ? 'text-emerald-400'
                            : myAssignment?.status === 'declined'
                              ? 'text-red-400'
                              : 'text-amber-400'
                        }
                      >
                        {myAssignment?.status === 'confirmed'
                          ? 'Confirmado'
                          : myAssignment?.status === 'declined'
                            ? 'No asistiré'
                            : 'Pendiente de confirmar'}
                      </strong>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setAttendanceStatus(selectedEvent.id, currentUser.id, 'confirmed')
                        }
                        className={`flex h-9 items-center gap-1.5 rounded-lg px-3.5 text-xs font-semibold transition ${
                          myAssignment?.status === 'confirmed'
                            ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/50'
                            : 'border border-zinc-700 bg-[#09090b] text-zinc-200 hover:border-emerald-500/50'
                        }`}
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>Asistiré</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setAttendanceStatus(selectedEvent.id, currentUser.id, 'declined')
                        }
                        className={`flex h-9 items-center gap-1.5 rounded-lg px-3.5 text-xs font-semibold transition ${
                          myAssignment?.status === 'declined'
                            ? 'bg-red-500/20 text-red-300 border border-red-500/50'
                            : 'border border-zinc-700 bg-[#09090b] text-zinc-200 hover:border-red-500/50'
                        }`}
                      >
                        <X className="w-3.5 h-3.5" />
                        <span>No puedo</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Setlist Builder */}
              <div className="rounded-2xl border border-zinc-800/90 bg-[#18181b] p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-semibold text-white">
                      Setlist ({selectedEvent.setlist.length} canciones)
                    </h3>
                    <p className="text-xs text-zinc-400">
                      Orden de ejecución y tonalidad específica para esta presentación.
                    </p>
                  </div>

                  {canEditWorkspace && (
                    <div className="flex items-center gap-2">
                      <select
                        value={songToAddId}
                        onChange={(e) => setSongToAddId(e.target.value)}
                        aria-label="Seleccionar canción para agregar al setlist"
                        className="h-9 rounded-lg border border-zinc-800 bg-[#09090b] px-3 text-xs text-zinc-200 focus:border-blue-500 focus:outline-none"
                      >
                        <option value="">
                          {songs.length === 0 ? 'Primero agrega canciones...' : 'Agregar canción...'}
                        </option>
                        {songs.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.title} ({s.originalKey})
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        disabled={!songToAddId}
                        onClick={handleAddSongToSetlist}
                        className="flex h-9 items-center gap-1 rounded-lg bg-blue-600 px-3 text-xs font-semibold text-white hover:bg-blue-500 disabled:opacity-40"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Agregar</span>
                      </button>
                    </div>
                  )}
                </div>

                {selectedEvent.setlist.length === 0 ? (
                  <p className="py-6 text-center text-sm text-zinc-500">
                    Aún no hay canciones en este setlist.
                  </p>
                ) : (
                  <div className="divide-y divide-zinc-800/80 border-t border-zinc-800/80">
                    {selectedEvent.setlist.map((item, idx) => {
                      const song = songs.find((s) => s.id === item.songId);
                      if (!song) return null;
                      const isTransposed = item.eventKey !== song.originalKey;
                      return (
                        <div
                          key={item.id}
                          draggable={canEditWorkspace}
                          onDragStart={() => setDragIndex(idx)}
                          onDragOver={(e) => {
                            if (canEditWorkspace) e.preventDefault();
                          }}
                          onDrop={() => {
                            if (canEditWorkspace && dragIndex !== null) {
                              moveSetlistItem(dragIndex, idx);
                              setDragIndex(null);
                            }
                          }}
                          className="flex flex-col gap-2.5 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                        >
                          <div className="flex items-start gap-3 min-w-0 flex-1">
                            {canEditWorkspace && (
                              <GripVertical className="mt-1 h-4 w-4 shrink-0 cursor-grab text-zinc-600" />
                            )}
                            <span className="mt-0.5 font-mono text-xs tabular-nums text-zinc-500 w-6">
                              {String(idx + 1).padStart(2, '0')}.
                            </span>
                            <div className="min-w-0 flex-1">
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedSongId(song.id);
                                  setActiveTab('songs');
                                }}
                                className="text-left text-sm font-semibold text-white hover:text-blue-400 transition"
                              >
                                {song.title}
                              </button>
                              <p className="text-xs text-zinc-400 font-mono tabular-nums">
                                {song.bpm} BPM · {song.timeSignature} · Orig: {song.originalKey}
                                {isTransposed && (
                                  <span className="text-amber-400"> → Hoy {item.eventKey}</span>
                                )}
                              </p>
                              {canEditWorkspace ? (
                                <input
                                  type="text"
                                  value={item.notes ?? ''}
                                  onChange={(e) =>
                                    updateSetlistItem(item.id, { notes: e.target.value })
                                  }
                                  placeholder="Nota de transición o arreglo..."
                                  className="mt-1.5 w-full rounded-md border border-zinc-800/80 bg-[#09090b] px-2.5 py-1 text-xs text-zinc-300 placeholder:text-zinc-600 focus:border-blue-500 focus:outline-none"
                                />
                              ) : (
                                item.notes && (
                                  <p className="mt-1 text-xs text-zinc-400">{item.notes}</p>
                                )
                              )}
                            </div>
                          </div>

                          <div className="flex items-center gap-2 pl-9 sm:pl-0 shrink-0">
                            {canEditWorkspace ? (
                              <select
                                value={item.eventKey}
                                onChange={(e) =>
                                  updateSetlistItem(item.id, { eventKey: e.target.value })
                                }
                                aria-label={`Tonalidad para ${song.title}`}
                                className="h-9 rounded-lg border border-amber-500/40 bg-[#09090b] px-2.5 font-mono text-xs font-bold text-amber-400 focus:border-amber-400 focus:outline-none"
                              >
                                {ALL_MUSICAL_KEYS.map((k) => (
                                  <option key={k} value={k}>
                                    Tono {k}
                                  </option>
                                ))}
                              </select>
                            ) : (
                              <span className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-1.5 font-mono text-xs font-bold text-amber-400">
                                Tono {item.eventKey}
                              </span>
                            )}

                            {song.audioTracks[0] && (
                              <button
                                type="button"
                                onClick={() => {
                                  loadAudioTrack(song, song.audioTracks[0], true);
                                  setIsPlayerExpanded(true);
                                }}
                                className="flex h-9 w-9 items-center justify-center rounded-lg border border-zinc-800 bg-[#09090b] text-zinc-300 hover:border-blue-500/60 hover:text-blue-400"
                                title="Ensayar pista"
                              >
                                <Play className="w-3.5 h-3.5 translate-x-0.5" />
                              </button>
                            )}

                            {canEditWorkspace && (
                              <>
                                <button
                                  type="button"
                                  disabled={idx === 0}
                                  onClick={() => moveSetlistItem(idx, idx - 1)}
                                  className="flex h-9 w-8 items-center justify-center rounded-lg border border-zinc-800 bg-[#09090b] text-zinc-400 hover:text-white disabled:opacity-30"
                                  title="Subir en el orden"
                                >
                                  <ArrowUp className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  disabled={idx === selectedEvent.setlist.length - 1}
                                  onClick={() => moveSetlistItem(idx, idx + 1)}
                                  className="flex h-9 w-8 items-center justify-center rounded-lg border border-zinc-800 bg-[#09090b] text-zinc-400 hover:text-white disabled:opacity-30"
                                  title="Bajar en el orden"
                                >
                                  <ArrowDown className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => removeSetlistItem(item.id)}
                                  className="flex h-9 w-8 items-center justify-center rounded-lg text-zinc-500 hover:bg-zinc-800 hover:text-red-400"
                                  title="Quitar del setlist"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Musician Convocation Roster */}
              <div className="rounded-2xl border border-zinc-800/90 bg-[#18181b] p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-semibold text-white">
                      Convocatoria de Músicos ({selectedEvent.assignments.length})
                    </h3>
                    <p className="text-xs text-zinc-400">
                      Integrantes asignados e instrumento para esta fecha.
                    </p>
                  </div>

                  {canEditWorkspace && unassignedUsers.length > 0 && (
                    <div className="flex items-center gap-2">
                      <select
                        value={userToAssignId}
                        onChange={(e) => setUserToAssignId(e.target.value)}
                        aria-label="Convocar integrante"
                        className="h-9 rounded-lg border border-zinc-800 bg-[#09090b] px-3 text-xs text-zinc-200 focus:border-blue-500 focus:outline-none"
                      >
                        <option value="">Convocar músico...</option>
                        {unassignedUsers.map((u) => (
                          <option key={u.id} value={u.id}>
                            {u.name} ({u.instrument})
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        disabled={!userToAssignId}
                        onClick={handleAssignMusician}
                        className="flex h-9 items-center gap-1 rounded-lg border border-zinc-700 bg-[#09090b] px-3 text-xs font-medium text-zinc-200 hover:border-blue-500/60 hover:text-white disabled:opacity-40"
                      >
                        <UserPlus className="w-3.5 h-3.5" />
                        <span>Asignar</span>
                      </button>
                    </div>
                  )}
                </div>

                <div className="divide-y divide-zinc-800/80 border-t border-zinc-800/80">
                  {selectedEvent.assignments.map((assign) => {
                    const member = users.find((u) => u.id === assign.userId);
                    if (!member) return null;
                    return (
                      <div
                        key={assign.userId}
                        className="flex items-center justify-between gap-3 py-3"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-zinc-800 bg-[#09090b] font-mono text-xs font-bold text-zinc-200">
                            {member.initials}
                          </div>
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium text-white">{member.name}</p>
                            <p className="truncate text-xs text-zinc-400">{assign.instrument}</p>
                          </div>
                        </div>

                        <div className="flex items-center gap-3 shrink-0">
                          <span
                            className={`text-xs font-semibold ${
                              assign.status === 'confirmed'
                                ? 'text-emerald-400'
                                : assign.status === 'declined'
                                  ? 'text-red-400'
                                  : 'text-amber-400'
                            }`}
                          >
                            {assign.status === 'confirmed'
                              ? 'Confirmado'
                              : assign.status === 'declined'
                                ? 'No puede'
                                : 'Pendiente'}
                          </span>
                          {canEditWorkspace && (
                            <button
                              type="button"
                              onClick={() => removeAssignment(assign.userId)}
                              className="flex h-8 w-8 items-center justify-center rounded-lg text-zinc-500 hover:bg-zinc-800 hover:text-red-400"
                              title="Quitar convocatoria"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Create Event Modal */}
      {showNewModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-2xl border border-zinc-800 bg-[#18181b] shadow-2xl">
            <div className="flex items-center justify-between border-b border-zinc-800 px-5 py-4">
              <h2 className="text-base font-semibold text-white">Programar Evento o Presentación</h2>
              <button
                type="button"
                onClick={() => setShowNewModal(false)}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-zinc-400 hover:bg-zinc-800 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateEvent} className="p-5 space-y-4">
              <div className="space-y-2">
                <label className="block text-xs font-medium text-zinc-300">Proyecto</label>
                {projects.length > 0 ? (
                  <div className="flex flex-wrap gap-2">
                    {projects.map((proj) => (
                      <button
                        key={proj.id}
                        type="button"
                        onClick={() => {
                          setNewProjectId(proj.id);
                          setNewCategory(getEventCategoriesForProject(proj.id)[0]);
                        }}
                        className={`h-9 rounded-lg border px-3 text-xs font-semibold transition ${
                          newProjectId === proj.id
                            ? 'border-blue-500 bg-blue-600/20 text-white'
                            : 'border-zinc-800 bg-[#09090b] text-zinc-400 hover:text-zinc-200'
                        }`}
                      >
                        {proj.shortName}
                      </button>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-zinc-500">
                    Sin proyectos aún (se guardará en General) o crea uno aquí:
                  </p>
                )}

                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={quickProjectName}
                    onChange={(e) => setQuickProjectName(e.target.value)}
                    placeholder="Crear proyecto nuevo rápido..."
                    className="h-9 flex-1 rounded-lg border border-zinc-800 bg-[#09090b] px-3 text-xs text-white placeholder:text-zinc-500 focus:border-blue-500 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleQuickCreateProject}
                    disabled={!quickProjectName.trim()}
                    className="flex h-9 items-center gap-1 rounded-lg border border-zinc-700 bg-[#09090b] px-3 text-xs font-medium text-zinc-200 hover:border-blue-500/60 disabled:opacity-40 whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Crear</span>
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                  Nombre del ensayo o evento
                </label>
                <input
                  type="text"
                  required
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="Ej. Ensayo General / Presentación Acústica / Servicio Dominical"
                  className="w-full h-10 rounded-lg border border-zinc-800 bg-[#09090b] px-3 text-sm text-white focus:border-blue-500 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="block text-xs font-medium text-zinc-300 mb-1.5">Tipo</label>
                  <select
                    value={newCategory}
                    onChange={(e) => setNewCategory(e.target.value as EventCategory)}
                    className="w-full h-10 rounded-lg border border-zinc-800 bg-[#09090b] px-3 text-xs text-white focus:border-blue-500 focus:outline-none"
                  >
                    {getEventCategoriesForProject(newProjectId).map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-300 mb-1.5">Fecha</label>
                  <input
                    type="date"
                    required
                    value={newDate}
                    onChange={(e) => setNewDate(e.target.value)}
                    className="w-full h-10 rounded-lg border border-zinc-800 bg-[#09090b] px-3 font-mono text-xs text-white focus:border-blue-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-300 mb-1.5">Hora</label>
                  <input
                    type="time"
                    required
                    value={newTime}
                    onChange={(e) => setNewTime(e.target.value)}
                    className="w-full h-10 rounded-lg border border-zinc-800 bg-[#09090b] px-3 font-mono text-xs text-white focus:border-blue-500 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1.5">Lugar</label>
                <input
                  type="text"
                  value={newLocation}
                  onChange={(e) => setNewLocation(e.target.value)}
                  placeholder="Ej. Auditorio, Restaurante, Hospital, Penal, Plaza..."
                  className="w-full h-10 rounded-lg border border-zinc-800 bg-[#09090b] px-3 text-sm text-white focus:border-blue-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                  Notas generales
                </label>
                <textarea
                  rows={3}
                  value={newNotes}
                  onChange={(e) => setNewNotes(e.target.value)}
                  placeholder="Indicaciones de sonido, horarios de montaje, vestimenta o logística..."
                  className="w-full rounded-lg border border-zinc-800 bg-[#09090b] p-3 text-sm text-white focus:border-blue-500 focus:outline-none"
                />
              </div>

              <div className="flex justify-end gap-2 border-t border-zinc-800 pt-4">
                <button
                  type="button"
                  onClick={() => setShowNewModal(false)}
                  className="h-10 rounded-lg border border-zinc-800 px-4 text-xs font-medium text-zinc-300 hover:bg-zinc-800"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="h-10 rounded-lg bg-blue-600 px-5 text-xs font-semibold text-white hover:bg-blue-500"
                >
                  Crear evento
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
