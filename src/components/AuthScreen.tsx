import React, { useState } from 'react';
import { AudioLines, LogIn, UserPlus } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { Instrument, INSTRUMENTS, UserRole } from '../types';

export const AuthScreen: React.FC = () => {
  const { users, login, register, switchUser } = useApp();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [cedula, setCedula] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('david@repertoriolive.app');
  const [password, setPassword] = useState('demo');
  const [role, setRole] = useState<UserRole>('general');
  const [instrument, setInstrument] = useState<Instrument>('Guitarra');
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (mode === 'login') {
      const res = login(email, password);
      if (!res.ok) setError(res.error ?? 'Error al iniciar sesión');
    } else {
      if (!name.trim() || !cedula.trim() || !phone.trim() || !email.trim()) {
        setError('Completa tu nombre completo, cédula, teléfono y correo electrónico.');
        return;
      }
      const res = register({
        name,
        cedula,
        phone,
        email,
        password,
        role,
        instrument,
      });
      if (!res.ok) setError(res.error ?? 'No se pudo crear la cuenta');
    }
  };

  return (
    <div className="min-h-screen bg-[#09090b] flex items-center justify-center p-4">
      <div className="w-full max-w-4xl grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
        {/* Left: Auth Form */}
        <div className="rounded-2xl border border-zinc-800/90 bg-[#18181b] p-6 sm:p-8 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-600 text-white">
                <AudioLines className="w-5 h-5" />
              </div>
              <span className="text-lg font-bold tracking-tight text-white">CMUSIC</span>
            </div>

            <h1 className="mt-6 text-2xl font-bold text-white">
              {mode === 'login' ? 'Iniciar sesión' : 'Crear cuenta en CMUSIC'}
            </h1>
            <p className="mt-1.5 text-sm text-zinc-400">
              {mode === 'login'
                ? 'Gestiona proyectos, repertorios, ensayos, audio DSP y la Tienda CMUSIC.'
                : 'Regístrate con tus datos para recibir tu espacio personal en blanco con todas las herramientas de CMUSIC y acceso a la Tienda.'}
            </p>

            {/* Mode Segmented Switch */}
            <div className="mt-5 grid grid-cols-2 gap-1 rounded-xl bg-[#09090b] p-1 border border-zinc-800">
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setError(null);
                }}
                className={`rounded-lg py-2 text-xs font-semibold transition ${
                  mode === 'login'
                    ? 'bg-zinc-800 text-white'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                Iniciar Sesión
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('register');
                  setError(null);
                }}
                className={`rounded-lg py-2 text-xs font-semibold transition ${
                  mode === 'register'
                    ? 'bg-zinc-800 text-white'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                Registrarme
              </button>
            </div>

            <form onSubmit={handleSubmit} className="mt-5 space-y-3.5">
              {mode === 'register' && (
                <>
                  <div>
                    <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                      Nombre completo
                    </label>
                    <input
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Ej. Elena Castro"
                      className="w-full h-11 rounded-lg border border-zinc-800 bg-[#09090b] px-3.5 text-sm text-white placeholder:text-zinc-500 focus:border-blue-500 focus:outline-none"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                        Cédula
                      </label>
                      <input
                        type="text"
                        required
                        value={cedula}
                        onChange={(e) => setCedula(e.target.value)}
                        placeholder="Ej. V-24.567.890"
                        className="w-full h-11 rounded-lg border border-zinc-800 bg-[#09090b] px-3.5 font-mono text-sm text-white placeholder:text-zinc-500 focus:border-blue-500 focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                        Teléfono
                      </label>
                      <input
                        type="tel"
                        required
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="Ej. 0414-555-1234"
                        className="w-full h-11 rounded-lg border border-zinc-800 bg-[#09090b] px-3.5 font-mono text-sm text-white placeholder:text-zinc-500 focus:border-blue-500 focus:outline-none"
                      />
                    </div>
                  </div>
                </>
              )}

              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                  Correo electrónico
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="nombre@cmusic.app"
                  className="w-full h-11 rounded-lg border border-zinc-800 bg-[#09090b] px-3.5 text-sm text-white placeholder:text-zinc-500 focus:border-blue-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                  Contraseña
                </label>
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full h-11 rounded-lg border border-zinc-800 bg-[#09090b] px-3.5 text-sm text-white focus:border-blue-500 focus:outline-none"
                />
              </div>

              {mode === 'register' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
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
                    <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                      Tipo de cuenta
                    </label>
                    <select
                      value={role}
                      onChange={(e) => setRole(e.target.value as UserRole)}
                      className="w-full h-11 rounded-lg border border-zinc-800 bg-[#09090b] px-3 text-sm text-white focus:border-blue-500 focus:outline-none"
                    >
                      <option value="general">Usuario General (Espacio propio en blanco)</option>
                      <option value="musician">Músico / Integrante (Equipo principal)</option>
                      <option value="director">Administrador / Director</option>
                    </select>
                  </div>
                </div>
              )}

              {error && (
                <p className="rounded-lg border border-red-500/40 bg-red-950/30 px-3 py-2 text-xs text-red-300">
                  {error}
                </p>
              )}

              <button
                type="submit"
                className="flex w-full h-11 items-center justify-center gap-2 rounded-lg bg-blue-600 text-sm font-semibold text-white hover:bg-blue-500 transition"
              >
                {mode === 'login' ? <LogIn className="w-4 h-4" /> : <UserPlus className="w-4 h-4" />}
                <span>{mode === 'login' ? 'Entrar a CMUSIC' : 'Crear mi espacio y entrar'}</span>
              </button>
            </form>
          </div>

          <p className="mt-6 text-xs text-zinc-500">
            Cada usuario general inicia con proyectos, ensayos, eventos y repertorio en blanco para llenarlo a su medida.
          </p>
        </div>

        {/* Right: One-Click Demo Role Access */}
        <div className="rounded-2xl border border-zinc-800/90 bg-[#121216] p-6 sm:p-8 flex flex-col justify-between">
          <div>
            <h2 className="text-base font-semibold text-white">Acceso rápido por rol</h2>
            <p className="mt-1 text-sm text-zinc-400">
              Prueba permisos de Administrador, Músico o Usuario General (espacio personal en blanco + Tienda).
            </p>

            <div className="mt-5 max-h-80 overflow-y-auto divide-y divide-zinc-800/80 border-y border-zinc-800/80 pr-1">
              {users.map((user) => {
                const roleLabel =
                  user.role === 'director'
                    ? `Administrador · ${user.instrument}`
                    : user.role === 'musician'
                      ? `Músico · ${user.instrument}`
                      : `Usuario General · Espacio propio · ${user.instrument}`;
                return (
                  <button
                    key={user.id}
                    type="button"
                    onClick={() => switchUser(user.id)}
                    className="flex w-full items-center justify-between gap-3 py-3 text-left hover:bg-zinc-900/70 px-2 rounded-lg transition"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg font-mono text-xs font-bold ${
                          user.role === 'director'
                            ? 'bg-amber-500/15 text-amber-400 border border-amber-500/30'
                            : user.role === 'general'
                              ? 'bg-blue-500/15 text-blue-300 border border-blue-500/30'
                              : 'bg-zinc-800 text-zinc-200'
                        }`}
                      >
                        {user.initials}
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-white">{user.name}</p>
                        <p className="truncate text-xs text-zinc-400">{roleLabel}</p>
                      </div>
                    </div>
                    <span className="text-xs font-medium text-blue-400 shrink-0">Entrar</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="mt-6 text-xs text-zinc-400 space-y-1.5">
            <p>
              <strong className="text-amber-300">Administrador:</strong> acceso total al repertorio principal, eventos, usuarios, tasa BCV y control de comisiones 5% y bloqueos.
            </p>
            <p>
              <strong className="text-zinc-200">Músico:</strong> consulta repertorio del equipo principal, estudia con Pitch/Tempo y confirma asistencia.
            </p>
            <p>
              <strong className="text-blue-300">Usuario General:</strong> recibe todas las herramientas en blanco para crear sus propios proyectos, ensayos, eventos, repertorios y usar la Tienda CMUSIC.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
