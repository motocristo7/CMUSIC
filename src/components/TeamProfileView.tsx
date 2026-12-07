import React, { useState } from 'react';
import { Check, LogOut, Shield, Users } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { Instrument, INSTRUMENTS, UserRole } from '../types';
import { PWAInstallButton } from './PWAInstallButton';

const getRoleLabel = (role: UserRole): string => {
  if (role === 'director') return 'Administrador / Director';
  if (role === 'musician') return 'Músico / Integrante';
  return 'Usuario General (Espacio propio)';
};

export const TeamView: React.FC = () => {
  const { users, currentUser, isDirector, updateUserProfile, switchUser } = useApp();
  const [filterMode, setFilterMode] = useState<'Todos' | 'Generales' | Instrument>('Todos');

  const filtered =
    filterMode === 'Todos'
      ? users
      : filterMode === 'Generales'
        ? users.filter((u) => u.role === 'general')
        : users.filter((u) => u.instrument === filterMode);

  const generalCount = users.filter((u) => u.role === 'general').length;
  const bandCount = users.length - generalCount;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-white">Equipo y Usuarios Registrados</h1>
        <p className="mt-1 text-sm text-zinc-400">
          {bandCount} integrantes del equipo principal · {generalCount} usuarios generales con espacio propio y acceso a Tienda CMUSIC.
        </p>
      </div>

      {/* Filter Bar */}
      <div className="flex items-center gap-1 overflow-x-auto pb-1">
        {(['Todos', 'Generales', ...INSTRUMENTS] as const).map((item) => (
          <button
            key={item}
            type="button"
            onClick={() => setFilterMode(item)}
            className={`rounded-lg px-3 py-1.5 text-xs font-medium transition whitespace-nowrap shrink-0 ${
              filterMode === item
                ? 'bg-zinc-800 text-white'
                : 'text-zinc-400 hover:bg-zinc-900 hover:text-zinc-200'
            }`}
          >
            {item === 'Generales' ? 'Usuarios Generales' : item}
          </button>
        ))}
      </div>

      {/* Team & Users Table */}
      <div className="overflow-hidden rounded-2xl border border-zinc-800/90 bg-[#18181b]">
        <div className="divide-y divide-zinc-800/80">
          {filtered.map((member) => {
            const isSelf = member.id === currentUser?.id;
            return (
              <div
                key={member.id}
                className="flex flex-wrap items-center justify-between gap-4 px-5 py-4"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <div
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl font-mono text-xs font-bold ${
                      member.role === 'director'
                        ? 'border border-amber-500/40 bg-amber-500/10 text-amber-400'
                        : member.role === 'general'
                          ? 'border border-blue-500/40 bg-blue-500/10 text-blue-300'
                          : 'border border-zinc-800 bg-[#09090b] text-zinc-200'
                    }`}
                  >
                    {member.initials}
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-white">
                      {member.name}
                      {isSelf && <span className="ml-2 text-xs font-normal text-blue-400">(Tú)</span>}
                    </p>
                    <p className="truncate text-xs text-zinc-400">
                      {member.instrument} · {member.email}
                    </p>
                    {(member.cedula || member.phone) && (
                      <p className="mt-0.5 truncate font-mono text-[11px] text-zinc-500 tabular-nums">
                        {member.cedula ? `CI: ${member.cedula}` : ''}
                        {member.cedula && member.phone ? ' · ' : ''}
                        {member.phone ? `Tel: ${member.phone}` : ''}
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2.5 shrink-0">
                  {isDirector ? (
                    <select
                      value={member.role}
                      onChange={(e) =>
                        updateUserProfile(member.id, { role: e.target.value as UserRole })
                      }
                      aria-label={`Rol de ${member.name}`}
                      className="h-9 rounded-lg border border-zinc-800 bg-[#09090b] px-2.5 text-xs text-zinc-200 focus:border-blue-500 focus:outline-none"
                    >
                      <option value="director">Administrador / Director</option>
                      <option value="musician">Músico / Integrante</option>
                      <option value="general">Usuario General (Espacio propio)</option>
                    </select>
                  ) : (
                    <span className="text-xs font-medium text-zinc-400">
                      {getRoleLabel(member.role)}
                    </span>
                  )}

                  {!isSelf && (
                    <button
                      type="button"
                      onClick={() => switchUser(member.id)}
                      className="h-9 rounded-lg border border-zinc-800 bg-[#09090b] px-3 text-xs font-medium text-zinc-300 hover:border-blue-500/60 hover:text-white transition whitespace-nowrap"
                    >
                      Probar vista
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

export const ProfileView: React.FC = () => {
  const { currentUser, isGeneralUser, users, updateUserProfile, switchUser, logout } = useApp();
  const [name, setName] = useState(currentUser?.name ?? '');
  const [cedula, setCedula] = useState(currentUser?.cedula ?? '');
  const [phone, setPhone] = useState(currentUser?.phone ?? '');
  const [instrument, setInstrument] = useState<Instrument>(
    currentUser?.instrument ?? 'Piano/Teclados'
  );
  const [savedNotice, setSavedNotice] = useState(false);

  if (!currentUser) return null;

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    updateUserProfile(currentUser.id, {
      name: name.trim(),
      cedula: cedula.trim(),
      phone: phone.trim(),
      instrument,
    });
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 2200);
  };

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-white">Mi Perfil</h1>
        <p className="mt-1 text-sm text-zinc-400">
          Actualiza tus datos personales (nombre, cédula, teléfono), instrumento principal o cambia de cuenta.
        </p>
      </div>

      {/* Profile Settings Form */}
      <form
        onSubmit={handleSave}
        className="rounded-2xl border border-zinc-800/90 bg-[#18181b] p-5 sm:p-6 space-y-5"
      >
        <div className="flex items-center gap-4">
          <div
            className={`flex h-14 w-14 items-center justify-center rounded-2xl border font-mono text-lg font-bold ${
              currentUser.role === 'director'
                ? 'border-amber-500/40 bg-amber-500/15 text-amber-400'
                : 'border-blue-500/40 bg-blue-600/15 text-blue-400'
            }`}
          >
            {currentUser.initials}
          </div>
          <div>
            <p className="text-base font-semibold text-white">{currentUser.name}</p>
            <p className="text-xs text-zinc-400">
              {getRoleLabel(currentUser.role)} · {currentUser.email}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-medium text-zinc-300 mb-1.5">Nombre completo</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full h-11 rounded-lg border border-zinc-800 bg-[#09090b] px-3.5 text-sm text-white focus:border-blue-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-300 mb-1.5">
              Instrumento principal
            </label>
            <select
              value={instrument}
              onChange={(e) => setInstrument(e.target.value as Instrument)}
              className="w-full h-11 rounded-lg border border-zinc-800 bg-[#09090b] px-3 text-sm text-white focus:border-blue-500 focus:outline-none"
            >
              {INSTRUMENTS.map((inst) => (
                <option key={inst} value={inst}>
                  {inst}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-300 mb-1.5">Cédula</label>
            <input
              type="text"
              value={cedula}
              onChange={(e) => setCedula(e.target.value)}
              placeholder="Ej. V-24.567.890"
              className="w-full h-11 rounded-lg border border-zinc-800 bg-[#09090b] px-3.5 font-mono text-sm text-white placeholder:text-zinc-500 focus:border-blue-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-300 mb-1.5">Teléfono</label>
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="Ej. 0414-555-1234"
              className="w-full h-11 rounded-lg border border-zinc-800 bg-[#09090b] px-3.5 font-mono text-sm text-white placeholder:text-zinc-500 focus:border-blue-500 focus:outline-none"
            />
          </div>
        </div>

        {isGeneralUser && (
          <div className="rounded-xl border border-zinc-800 bg-[#09090b] p-3.5 text-xs text-zinc-400 leading-relaxed">
            Tienes acceso completo a tu <strong className="text-zinc-200">espacio personal</strong> (proyectos, repertorios, pentagramas, ensayos, eventos, audio DSP y Modo En Vivo) y a la{' '}
            <strong className="text-zinc-200">Tienda CMUSIC</strong> (comisión del <strong className="text-amber-300">5%</strong> por venta concretada con plazo de <strong className="text-amber-300">24 horas</strong>).
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
          <button
            type="submit"
            className="flex h-10 items-center gap-2 rounded-lg bg-blue-600 px-5 text-xs font-semibold text-white hover:bg-blue-500 transition"
          >
            {savedNotice ? <Check className="w-4 h-4" /> : null}
            <span>{savedNotice ? 'Cambios guardados' : 'Guardar perfil'}</span>
          </button>

          <button
            type="button"
            onClick={logout}
            className="flex h-10 items-center gap-2 rounded-lg border border-zinc-800 bg-[#09090b] px-4 text-xs font-medium text-zinc-300 hover:border-red-500/50 hover:text-red-400 transition"
          >
            <LogOut className="w-4 h-4" />
            <span>Cerrar sesión</span>
          </button>
        </div>
      </form>

      {/* Quick Role Switcher for Testing Admin vs Musician vs General User */}
      <div className="rounded-2xl border border-zinc-800/90 bg-[#18181b] p-5 sm:p-6 space-y-4">
        <div className="flex items-center gap-2">
          <Shield className="w-4 h-4 text-amber-400" />
          <h2 className="text-sm font-semibold text-white">Cambiar cuenta activa (Simulador de Roles)</h2>
        </div>
        <p className="text-xs text-zinc-400">
          Alterna entre Administrador, Músico y Usuario General para comprobar el espacio personal en blanco, los proyectos y la Tienda CMUSIC.
        </p>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {users.map((u) => {
            const active = u.id === currentUser.id;
            return (
              <button
                key={u.id}
                type="button"
                onClick={() => {
                  switchUser(u.id);
                  setName(u.name);
                  setCedula(u.cedula ?? '');
                  setPhone(u.phone ?? '');
                  setInstrument(u.instrument);
                }}
                className={`flex items-center justify-between gap-2 rounded-xl border p-3 text-left transition ${
                  active
                    ? 'border-blue-500/70 bg-blue-600/10'
                    : 'border-zinc-800 bg-[#09090b] hover:border-zinc-700'
                }`}
              >
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold text-white">{u.name}</p>
                  <p className="truncate text-[11px] text-zinc-400">
                    {u.role === 'director'
                      ? `Admin · ${u.instrument}`
                      : u.role === 'musician'
                        ? `Músico · ${u.instrument}`
                        : `Usuario · Espacio propio`}
                  </p>
                </div>
                {active && <span className="text-[11px] font-semibold text-blue-400">Activo</span>}
              </button>
            );
          })}
        </div>
      </div>

      {/* PWA Install Card if available */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-zinc-800/80 bg-[#131316] p-5">
        <div className="flex items-center gap-3">
          <Users className="w-5 h-5 text-zinc-400" />
          <div>
            <p className="text-sm font-medium text-white">CMUSIC PWA</p>
            <p className="text-xs text-zinc-400">
              Optimizado para tablets en atril, ensayos, eventos y Tienda CMUSIC.
            </p>
          </div>
        </div>
        <div className="w-40">
          <PWAInstallButton />
        </div>
      </div>
    </div>
  );
};
