import React, { useEffect, useState } from 'react';
import {
  AudioLines,
  Calendar,
  FileText,
  FolderPlus,
  Headphones,
  LogIn,
  ShoppingBag,
  UserPlus,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { Instrument, INSTRUMENTS } from '../types';

export const AuthScreen: React.FC = () => {
  const {
    users,
    authModalOpen,
    authModalMode,
    authModalPrompt,
    closeAuthModal,
    login,
    register,
    switchUser,
  } = useApp();

  const [mode, setMode] = useState<'login' | 'register'>(authModalMode);
  const [name, setName] = useState('');
  const [cedula, setCedula] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [instrument, setInstrument] = useState<Instrument>('Guitarra');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (authModalOpen) {
      setMode(authModalMode);
      setError(null);
    }
  }, [authModalOpen, authModalMode]);

  useEffect(() => {
    if (!authModalOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeAuthModal();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [authModalOpen, closeAuthModal]);

  if (!authModalOpen) return null;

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
        password: password || 'demo',
        role: 'general',
        instrument,
      });
      if (!res.ok) setError(res.error ?? 'No se pudo crear la cuenta');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/85 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Acceso a CMUSIC"
    >
      <div className="relative my-auto w-full max-w-4xl grid grid-cols-1 lg:grid-cols-2 gap-5 items-stretch">
        {/* Left: Registration / Login Form */}
        <div className="relative rounded-2xl border border-zinc-800/90 bg-[#18181b] p-6 sm:p-7 flex flex-col justify-between shadow-2xl">
          <button
            type="button"
            onClick={closeAuthModal}
            className="absolute right-4 top-4 flex h-9 w-9 items-center justify-center rounded-lg border border-zinc-800 bg-[#09090b] text-zinc-400 hover:text-white transition lg:hidden"
            aria-label="Volver a la tienda"
          >
            <X className="w-4 h-4" />
          </button>

          <div>
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-600 text-white">
                <AudioLines className="w-5 h-5" />
              </div>
              <span className="text-lg font-bold tracking-tight text-white">CMUSIC</span>
            </div>

            <h1 className="mt-5 text-2xl font-bold text-white">
              {mode === 'register' ? 'Regístrate para usar CMUSIC' : 'Iniciar sesión'}
            </h1>
            <p className="mt-1.5 text-sm text-zinc-400">
              {authModalPrompt ||
                (mode === 'register'
                  ? 'Crea tu cuenta con tus datos para abrir tu espacio musical 100% en blanco y publicar en la Tienda CMUSIC.'
                  : 'Ingresa con tu correo y contraseña para acceder a tu espacio o al panel de administración.')}
            </p>

            {/* Mode Switch */}
            <div className="mt-5 grid grid-cols-2 gap-1 rounded-xl bg-[#09090b] p-1 border border-zinc-800">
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
            </div>

            <form onSubmit={handleSubmit} className="mt-5 space-y-3.5">
              {mode === 'register' && (
                <>
                  <div>
                    <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                      Nombre completo *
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
                        Cédula *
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
                        Teléfono *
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
                  Correo electrónico *
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="tu.correo@ejemplo.com"
                  className="w-full h-11 rounded-lg border border-zinc-800 bg-[#09090b] px-3.5 text-sm text-white placeholder:text-zinc-500 focus:border-blue-500 focus:outline-none"
                />
              </div>

              <div className={mode === 'register' ? 'grid grid-cols-1 sm:grid-cols-2 gap-3' : ''}>
                <div>
                  <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                    Contraseña *
                  </label>
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full h-11 rounded-lg border border-zinc-800 bg-[#09090b] px-3.5 text-sm text-white placeholder:text-zinc-500 focus:border-blue-500 focus:outline-none"
                  />
                </div>

                {mode === 'register' && (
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
                )}
              </div>

              {error && (
                <p className="rounded-lg border border-red-500/40 bg-red-950/30 px-3 py-2 text-xs text-red-300">
                  {error}
                </p>
              )}

              <button
                type="submit"
                className="flex w-full h-11 items-center justify-center gap-2 rounded-lg bg-blue-600 text-sm font-semibold text-white hover:bg-blue-500 transition"
              >
                {mode === 'register' ? <UserPlus className="w-4 h-4" /> : <LogIn className="w-4 h-4" />}
                <span>
                  {mode === 'register' ? 'Crear mi espacio en blanco' : 'Entrar a mi cuenta'}
                </span>
              </button>
            </form>
          </div>

          <button
            type="button"
            onClick={closeAuthModal}
            className="mt-5 w-full rounded-lg border border-zinc-800 bg-[#09090b] py-2.5 text-xs font-medium text-zinc-400 hover:text-white transition"
          >
            Seguir viendo la Tienda CMUSIC
          </button>
        </div>

        {/* Right Panel: Context-aware (Register = Blank Workspace Overview; Login = Account Access) */}
        <div className="relative rounded-2xl border border-zinc-800/90 bg-[#121216] p-6 sm:p-7 flex flex-col justify-between shadow-2xl">
          <button
            type="button"
            onClick={closeAuthModal}
            className="hidden lg:flex absolute right-4 top-4 h-9 w-9 items-center justify-center rounded-lg border border-zinc-800 bg-[#09090b] text-zinc-400 hover:text-white transition"
            aria-label="Cerrar"
          >
            <X className="w-4 h-4" />
          </button>

          {mode === 'register' ? (
            <div className="space-y-5">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-blue-400">
                  Espacio propio 100% en blanco
                </p>
                <h2 className="mt-1 text-lg font-bold text-white">
                  Todas las herramientas de CMUSIC listas para ti
                </h2>
                <p className="mt-1.5 text-sm text-zinc-400">
                  Al registrarte recibirás un espacio privado vacío — sin repertorios, eventos ni
                  actividades de terceros — para que lo llenes con tu propia música.
                </p>
              </div>

              <div className="space-y-3">
                <div className="flex items-start gap-3 rounded-xl border border-zinc-800/80 bg-[#18181b]/70 p-3.5">
                  <FolderPlus className="w-4 h-4 text-blue-400 shrink-0 mt-0.5" />
                  <div>
                    <p className="text-xs font-semibold text-white">Tus Proyectos Musicales</p>
                    <p className="text-xs text-zinc-400">
                      Crea tu iglesia, banda, ministerio o agrupación desde cero.
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3 rounded-xl border border-zinc-800/80 bg-[#18181b]/70 p-3.5">
                  <FileText className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                  <div>
                    <p className="text-xs font-semibold text-white">
                      Repertorio con Fotos, PDF, YouTube y Pentagramas
                    </p>
                    <p className="text-xs text-zinc-400">
                      Toma fotos de partituras, sube PDFs, pega links de YouTube/Spotify y transpone
                      acordes al instante.
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3 rounded-xl border border-zinc-800/80 bg-[#18181b]/70 p-3.5">
                  <Calendar className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  <div>
                    <p className="text-xs font-semibold text-white">Ensayos, Eventos y Modo En Vivo</p>
                    <p className="text-xs text-zinc-400">
                      Arma tus listas de canciones, programa ensayos y usa el modo escenario con
                      metrónomo visual.
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3 rounded-xl border border-zinc-800/80 bg-[#18181b]/70 p-3.5">
                  <Headphones className="w-4 h-4 text-blue-300 shrink-0 mt-0.5" />
                  <div>
                    <p className="text-xs font-semibold text-white">Estudio DSP y Tienda CMUSIC</p>
                    <p className="text-xs text-zinc-400">
                      Cambia tono y velocidad de tus audios, exporta en MP3 320 kbps y publica tus
                      instrumentos en la Tienda.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div>
              <h2 className="text-base font-semibold text-white pr-10">
                Acceso a cuentas registradas
              </h2>
              <p className="mt-1 text-xs text-zinc-400">
                Selecciona tu cuenta local o inicia sesión con tu correo y contraseña a la izquierda.
              </p>

              <div className="mt-4 max-h-72 overflow-y-auto divide-y divide-zinc-800/80 border-y border-zinc-800/80 pr-1">
                {users.map((user) => {
                  const roleLabel =
                    user.role === 'director'
                      ? `Administrador · Acceso total`
                      : user.role === 'musician'
                        ? `Músico · ${user.instrument}`
                        : `Usuario General · Espacio en blanco`;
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
          )}

          <div className="mt-5 flex items-center gap-2 rounded-xl border border-zinc-800/80 bg-[#09090b] px-3.5 py-2.5 text-xs text-zinc-400">
            <ShoppingBag className="w-4 h-4 text-amber-400 shrink-0" />
            <span>
              La <strong className="text-zinc-200">Tienda CMUSIC</strong> siempre es visible para
              todos con precios actualizados a tasa BCV.
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
