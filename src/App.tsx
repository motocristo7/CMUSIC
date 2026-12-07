/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import {
  ArrowLeft,
  AudioLines,
  Calendar,
  HeartHandshake,
  Home,
  Library,
  Lock,
  LogIn,
  Radio,
  ShoppingBag,
  UserPlus,
  Users,
} from 'lucide-react';
import { AttachmentViewerModal } from './components/AttachmentViewerModal';
import { AudioStudioBar } from './components/AudioStudioBar';
import { AuthScreen } from './components/AuthScreen';
import { DashboardView } from './components/DashboardView';
import { DonationsView } from './components/DonationsView';
import { EventsView } from './components/EventsView';
import { LiveStageView } from './components/LiveStageView';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton';
import { SongsView } from './components/SongsView';
import { StoreView } from './components/StoreView';
import { ProfileView, TeamView } from './components/TeamProfileView';
import { AppProvider, useApp } from './context/AppContext';
import { ActiveTab } from './types';

interface NavItem {
  id: ActiveTab;
  label: string;
  mobileLabel: string;
  icon: React.ComponentType<{ className?: string }>;
  requiresAuth?: boolean;
}

const BAND_NAV_ITEMS: NavItem[] = [
  { id: 'dashboard', label: 'Inicio', mobileLabel: 'Inicio', icon: Home },
  { id: 'songs', label: 'Repertorio', mobileLabel: 'Temas', icon: Library },
  { id: 'events', label: 'Eventos', mobileLabel: 'Eventos', icon: Calendar },
  { id: 'store', label: 'Tienda', mobileLabel: 'Tienda', icon: ShoppingBag },
  { id: 'donations', label: 'Donaciones', mobileLabel: 'Donar', icon: HeartHandshake },
  { id: 'team', label: 'Equipo', mobileLabel: 'Equipo', icon: Users },
];

const GENERAL_NAV_ITEMS: NavItem[] = [
  { id: 'store', label: 'Tienda', mobileLabel: 'Tienda', icon: ShoppingBag },
  { id: 'dashboard', label: 'Inicio', mobileLabel: 'Inicio', icon: Home, requiresAuth: true },
  { id: 'songs', label: 'Repertorio', mobileLabel: 'Temas', icon: Library, requiresAuth: true },
  { id: 'events', label: 'Eventos', mobileLabel: 'Eventos', icon: Calendar, requiresAuth: true },
  { id: 'donations', label: 'Donaciones', mobileLabel: 'Donar', icon: HeartHandshake },
];

const CMusicShell: React.FC = () => {
  const {
    currentUser,
    isGeneralUser,
    openAuthModal,
    activeTab,
    setActiveTab,
    projects,
    activeProject,
    setActiveProject,
    setSelectedSongId,
    events,
    startLiveMode,
    publicDonationsMode,
    setPublicDonationsMode,
  } = useApp();

  const isGuest = !currentUser;

  // Clean Shareable Public Donations Showcase Mode (no internal menus or audio studio bar)
  if (publicDonationsMode) {
    return (
      <div className="min-h-screen bg-[#09090b] text-zinc-100">
        <OfflineIndicator />
        <header className="sticky top-0 z-30 flex items-center justify-between gap-4 border-b border-zinc-800/90 bg-[#09090b]/95 px-4 py-3 backdrop-blur-md sm:px-8">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-600 text-white">
              <AudioLines className="w-4 h-4" />
            </div>
            <span className="text-sm font-bold tracking-tight text-white">
              CMUSIC · Donaciones y Ofrendas
            </span>
          </div>

          <button
            type="button"
            onClick={() => setPublicDonationsMode(false)}
            className="flex h-9 items-center gap-1.5 rounded-lg border border-zinc-800 bg-[#18181b] px-3 text-xs font-medium text-zinc-200 hover:border-zinc-700 hover:text-white transition whitespace-nowrap"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Volver a la app</span>
          </button>
        </header>

        <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          <DonationsView />
        </main>

        <AttachmentViewerModal />
        <AuthScreen />
      </div>
    );
  }

  const navItems = isGuest || isGeneralUser ? GENERAL_NAV_ITEMS : BAND_NAV_ITEMS;

  const relevantEvents =
    activeProject === 'all' ? events : events.filter((e) => e.projectId === activeProject);
  const nextEventId =
    !isGuest
      ? ([...relevantEvents].sort((a, b) => a.date.localeCompare(b.date))[0]?.id ??
        [...events].sort((a, b) => a.date.localeCompare(b.date))[0]?.id ??
        null)
      : null;

  const handleNav = (tab: ActiveTab) => {
    if (isGuest && (tab === 'dashboard' || tab === 'songs' || tab === 'events' || tab === 'team' || tab === 'profile')) {
      openAuthModal(
        'register',
        'Regístrate con tus datos para acceder a tu espacio musical 100% en blanco (Proyectos, Repertorio, Ensayos, Eventos y Estudio DSP).',
        tab === 'team' || tab === 'profile' ? 'dashboard' : tab
      );
      return;
    }
    if (tab === 'songs') setSelectedSongId(null);
    setActiveTab(tab);
  };

  const roleSummary = currentUser
    ? currentUser.role === 'director'
      ? `Administrador · ${currentUser.instrument}`
      : currentUser.role === 'musician'
        ? `Músico · ${currentUser.instrument}`
        : `Usuario · ${currentUser.instrument}`
    : '';

  // Safely resolve visible view for guest (only Store and Donations are public)
  const effectiveTab: ActiveTab =
    isGuest && activeTab !== 'store' && activeTab !== 'donations' ? 'store' : activeTab;

  return (
    <div className="min-h-screen bg-[#09090b] text-zinc-100">
      <OfflineIndicator />

      {/* Desktop Left Sidebar */}
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-60 flex-col justify-between border-r border-zinc-800/90 bg-[#0d0d10] lg:flex">
        <div className="p-4 overflow-y-auto">
          {/* Brand */}
          <button
            type="button"
            onClick={() => handleNav(isGuest || isGeneralUser ? 'store' : 'dashboard')}
            className="flex w-full items-center gap-2.5 rounded-xl px-2 py-2 text-left"
          >
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-600 text-white">
              <AudioLines className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <span className="block text-base font-bold tracking-tight text-white whitespace-nowrap">
                CMUSIC
              </span>
              {isGuest ? (
                <span className="block text-[10px] font-medium text-amber-400/90 whitespace-nowrap">
                  Tienda y Herramientas
                </span>
              ) : isGeneralUser ? (
                <span className="block text-[10px] font-medium text-zinc-400 whitespace-nowrap">
                  Espacio Personal
                </span>
              ) : null}
            </div>
          </button>

          {/* Compact Project Context Selector (Only for signed-in users) */}
          {!isGuest && (
            <div className="mt-4 px-1">
              <label
                htmlFor="sidebar-project"
                className="block text-[11px] font-medium text-zinc-500 mb-1.5"
              >
                Proyecto activo
              </label>
              <select
                id="sidebar-project"
                value={activeProject}
                onChange={(e) => setActiveProject(e.target.value)}
                className="w-full h-9 rounded-lg border border-zinc-800 bg-[#18181b] px-2.5 text-xs font-medium text-zinc-200 focus:border-blue-500 focus:outline-none"
              >
                <option value="all">
                  {projects.length === 0 ? 'Sin proyectos aún' : 'Todos los proyectos'}
                </option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Primary Navigation */}
          <nav aria-label="Navegación principal" className="mt-5 space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = effectiveTab === item.id;
              const lockedForGuest = isGuest && item.requiresAuth;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNav(item.id)}
                  className={`flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-sm font-medium transition whitespace-nowrap ${
                    isActive
                      ? 'bg-zinc-800/90 text-white'
                      : 'text-zinc-400 hover:bg-zinc-900 hover:text-zinc-200'
                  }`}
                >
                  <span className="flex items-center gap-3 min-w-0">
                    <Icon
                      className={`w-4 h-4 shrink-0 ${
                        isActive
                          ? item.id === 'donations'
                            ? 'text-amber-400'
                            : 'text-blue-400'
                          : 'text-zinc-500'
                      }`}
                    />
                    <span className="truncate">{item.label}</span>
                  </span>
                  {lockedForGuest && (
                    <Lock className="w-3.5 h-3.5 shrink-0 text-zinc-600" aria-hidden="true" />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Direct Live Stage Launch */}
          {nextEventId && (
            <div className="mt-5 border-t border-zinc-800/80 pt-5">
              <button
                type="button"
                onClick={() => startLiveMode(nextEventId)}
                className="flex w-full h-10 items-center justify-center gap-2 rounded-xl bg-blue-600 px-3 text-xs font-semibold text-white hover:bg-blue-500 transition whitespace-nowrap"
              >
                <Radio className="w-4 h-4" />
                <span>Modo En Vivo</span>
              </button>
            </div>
          )}
        </div>

        {/* Sidebar Footer: PWA Install + Auth CTA (Guest) or User Profile */}
        <div className="border-t border-zinc-800/80 p-4 space-y-2.5">
          <PWAInstallButton />

          {isGuest ? (
            <div className="space-y-2">
              <button
                type="button"
                onClick={() =>
                  openAuthModal(
                    'register',
                    'Crea tu cuenta con tus datos para desbloquear tu espacio musical en blanco y publicar en la Tienda.',
                    'dashboard'
                  )
                }
                className="flex w-full h-10 items-center justify-center gap-2 rounded-xl bg-blue-600 px-3 text-xs font-semibold text-white hover:bg-blue-500 transition whitespace-nowrap"
              >
                <UserPlus className="w-4 h-4" />
                <span>Registrarme gratis</span>
              </button>
              <button
                type="button"
                onClick={() => openAuthModal('login', null, null)}
                className="flex w-full h-9 items-center justify-center gap-2 rounded-xl border border-zinc-800 bg-[#18181b] px-3 text-xs font-medium text-zinc-300 hover:border-zinc-700 hover:text-white transition whitespace-nowrap"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>Iniciar Sesión</span>
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => handleNav('profile')}
              className={`flex w-full items-center gap-3 rounded-xl p-2 text-left transition ${
                effectiveTab === 'profile' ? 'bg-zinc-800/90' : 'hover:bg-zinc-900'
              }`}
            >
              <div
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border font-mono text-xs font-bold ${
                  currentUser.role === 'director'
                    ? 'border-amber-500/40 bg-amber-500/10 text-amber-400'
                    : currentUser.role === 'general'
                      ? 'border-blue-500/40 bg-blue-500/10 text-blue-300'
                      : 'border-zinc-800 bg-[#18181b] text-zinc-200'
                }`}
              >
                {currentUser.initials}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-semibold text-white">{currentUser.name}</p>
                <p className="truncate text-[11px] text-zinc-400">{roleSummary}</p>
              </div>
            </button>
          )}
        </div>
      </aside>

      {/* Mobile / Tablet Compact Top Bar */}
      <header className="sticky top-0 z-30 flex h-13 items-center justify-between gap-3 border-b border-zinc-800/90 bg-[#09090b]/95 px-4 backdrop-blur-md lg:hidden">
        <button
          type="button"
          onClick={() => handleNav(isGuest || isGeneralUser ? 'store' : 'dashboard')}
          className="flex items-center gap-2 whitespace-nowrap shrink-0"
        >
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-600 text-white">
            <AudioLines className="w-4 h-4" />
          </div>
          <span className="text-sm font-bold tracking-tight text-white">CMUSIC</span>
        </button>

        <div className="flex items-center gap-2 shrink-0">
          <PWAInstallButton compact />

          {isGuest ? (
            <>
              <button
                type="button"
                onClick={() => openAuthModal('login', null, null)}
                className="flex h-8 items-center gap-1 rounded-lg border border-zinc-800 bg-[#18181b] px-2.5 text-xs font-medium text-zinc-200 hover:text-white whitespace-nowrap"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>Entrar</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  openAuthModal(
                    'register',
                    'Crea tu cuenta con tus datos para acceder a tu espacio musical 100% en blanco.',
                    'dashboard'
                  )
                }
                className="flex h-8 items-center gap-1 rounded-lg bg-blue-600 px-3 text-xs font-semibold text-white hover:bg-blue-500 whitespace-nowrap"
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>Registrarme</span>
              </button>
            </>
          ) : (
            <>
              {nextEventId && (
                <button
                  type="button"
                  onClick={() => startLiveMode(nextEventId)}
                  className="flex h-8 items-center gap-1.5 rounded-lg bg-blue-600 px-3 text-xs font-semibold text-white hover:bg-blue-500 whitespace-nowrap"
                >
                  <Radio className="w-3.5 h-3.5" />
                  <span>En Vivo</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => handleNav('profile')}
                className={`flex h-8 w-8 items-center justify-center rounded-lg border font-mono text-xs font-bold transition ${
                  effectiveTab === 'profile'
                    ? 'border-blue-500 bg-blue-600/20 text-blue-300'
                    : 'border-zinc-800 bg-[#18181b] text-amber-400'
                }`}
                title="Mi Perfil"
                aria-label="Abrir Mi Perfil"
              >
                {currentUser.initials}
              </button>
            </>
          )}
        </div>
      </header>

      {/* Main Workspace Viewport */}
      <main className={`lg:pl-60 ${isGuest ? 'pb-24 lg:pb-12' : 'pb-40 lg:pb-24'}`}>
        <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          {!isGuest && effectiveTab === 'dashboard' && <DashboardView />}
          {!isGuest && effectiveTab === 'songs' && <SongsView />}
          {!isGuest && effectiveTab === 'events' && <EventsView />}
          {effectiveTab === 'store' && <StoreView />}
          {effectiveTab === 'donations' && <DonationsView />}
          {!isGuest && !isGeneralUser && effectiveTab === 'team' && <TeamView />}
          {!isGuest && effectiveTab === 'profile' && <ProfileView />}
        </div>
      </main>

      {/* Persistent Audio Study & Rehearsal Bar (only for authenticated users) */}
      {!isGuest && <AudioStudioBar />}

      {/* Mobile / Tablet Bottom Navigation Bar */}
      <nav
        aria-label="Navegación móvil"
        className={`fixed bottom-0 left-0 right-0 z-40 grid h-16 items-center border-t border-zinc-800/90 bg-[#0d0d10]/95 backdrop-blur-md pb-safe lg:hidden ${
          isGuest || isGeneralUser ? 'grid-cols-5' : 'grid-cols-6'
        }`}
      >
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = effectiveTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleNav(item.id)}
              className={`flex min-h-[44px] flex-col items-center justify-center gap-1 transition ${
                isActive
                  ? item.id === 'donations'
                    ? 'text-amber-400'
                    : 'text-blue-400'
                  : 'text-zinc-500 hover:text-zinc-300'
              }`}
            >
              <Icon className="h-5 w-5" />
              <span className="text-[10px] font-medium tracking-tight">{item.mobileLabel}</span>
            </button>
          );
        })}
      </nav>

      {/* Fullscreen Overlays */}
      {!isGuest && <LiveStageView />}
      <AttachmentViewerModal />
      <AuthScreen />
    </div>
  );
};

class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; message: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: unknown) {
    return {
      hasError: true,
      message: error instanceof Error ? error.message : 'Error inesperado al renderizar la vista.',
    };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#09090b] text-zinc-100 flex items-center justify-center p-6">
          <div className="w-full max-w-md rounded-2xl border border-zinc-800 bg-[#18181b] p-6 space-y-4">
            <h1 className="text-lg font-semibold text-white">No se pudo cargar la aplicación</h1>
            <p className="text-sm text-zinc-400">{this.state.message}</p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="flex-1 h-10 rounded-lg bg-blue-600 text-xs font-semibold text-white hover:bg-blue-500"
              >
                Recargar
              </button>
              <button
                type="button"
                onClick={() => {
                  try {
                    window.localStorage.clear();
                  } catch {
                    // ignore
                  }
                  window.location.reload();
                }}
                className="flex-1 h-10 rounded-lg border border-zinc-700 bg-[#09090b] text-xs font-medium text-zinc-200 hover:bg-zinc-800"
              >
                Restablecer datos
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function App() {
  return (
    <AppErrorBoundary>
      <AppProvider>
        <CMusicShell />
      </AppProvider>
    </AppErrorBoundary>
  );
}
