import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { AudioEngineSnapshot, audioStudyEngine } from '../audio/AudioStudyEngine';
import { synthesizeDemoTrackBuffer } from '../audio/demoSynth';
import { metronomeEngine } from '../audio/MetronomeEngine';
import { downloadBlobAsFile, encodeAudioBufferToMp3Blob } from '../audio/mp3Encoder';
import {
  LEGACY_DEMO_COMMISSION_IDS,
  LEGACY_DEMO_STORE_ITEM_IDS,
  SEED_COMMISSIONS,
  SEED_DONATIONS,
  SEED_EQUIPMENT_NEEDS,
  SEED_EVENTS,
  SEED_SONGS,
  SEED_STORE_ITEMS,
  SEED_USERS,
} from '../data/seedData';
import {
  ActiveTab,
  AttachmentType,
  AttendanceStatus,
  BcvRateInfo,
  CommissionRecord,
  DonationProjectId,
  DonationRecord,
  EquipmentNeed,
  Instrument,
  PersonalWorkspace,
  ProjectId,
  ProjectMeta,
  PROJECTS,
  Song,
  SongAttachment,
  SongAudioTrack,
  StoreItem,
  StoreMessage,
  TimeSignature,
  User,
  UserRole,
  WorshipEvent,
} from '../types';
import { deleteFileBlob, getFileBlob, saveFileBlob } from '../utils/fileStorage';
import { getSellerCommissionState } from '../utils/photoValidation';
import { inspectStoreTextSecurity } from '../utils/storeSecurity';

const STORAGE_KEYS = {
  users: 'wf_users_v2',
  currentUserId: 'wf_current_user_v2',
  orgProjects: 'cm_org_projects_v1',
  songs: 'wf_songs_v2',
  events: 'wf_events_v2',
  workspaces: 'cm_workspaces_v1',
  equipment: 'wf_equipment_v2',
  donations: 'wf_donations_v2',
  storeItems: 'cm_store_items_v1',
  storeMessages: 'cm_store_messages_v1',
  commissions: 'cm_commissions_v1',
  bcvRate: 'cm_bcv_rate_v1',
};

const EMPTY_WORKSPACE: PersonalWorkspace = {
  projects: [],
  songs: [],
  events: [],
};

function safeGetStorageItem(key: string): string | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeSetStorageItem(key: string, value: string): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(key, value);
  } catch {
    // Ignore storage quota or third-party iframe SecurityError
  }
}

function loadFromStorage<T>(key: string, fallback: T): T {
  try {
    const raw = safeGetStorageItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'RL';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export interface AppContextValue {
  // Navigation & Active Project Filter
  activeTab: ActiveTab;
  setActiveTab: (tab: ActiveTab) => void;
  activeProject: 'all' | ProjectId;
  setActiveProject: (project: 'all' | ProjectId) => void;
  selectedSongId: string | null;
  setSelectedSongId: (id: string | null) => void;
  selectedEventId: string | null;
  setSelectedEventId: (id: string | null) => void;
  publicDonationsMode: boolean;
  setPublicDonationsMode: (val: boolean) => void;

  // Auth & Users
  users: User[];
  currentUser: User | null;
  isDirector: boolean;
  isGeneralUser: boolean;
  /** True for Admin (org workspace) AND General Users (their own personal workspace) */
  canEditWorkspace: boolean;
  // Auth Modal Gate (for visitors arriving directly at Store who want to unlock tools or sell/buy)
  authModalOpen: boolean;
  authModalMode: 'login' | 'register';
  authModalPrompt: string | null;
  openAuthModal: (
    mode?: 'login' | 'register',
    prompt?: string | null,
    redirectTab?: ActiveTab | null
  ) => void;
  closeAuthModal: () => void;
  login: (email: string, password: string) => { ok: boolean; error?: string };
  register: (payload: {
    name: string;
    cedula: string;
    phone: string;
    email: string;
    password: string;
    role: UserRole;
    instrument: Instrument;
  }) => { ok: boolean; error?: string };
  logout: () => void;
  switchUser: (userId: string) => void;
  updateUserProfile: (
    userId: string,
    updates: Partial<Pick<User, 'name' | 'cedula' | 'phone' | 'instrument' | 'role'>>
  ) => void;

  // Dynamic Projects (Workspace-scoped)
  projects: ProjectMeta[];
  addProject: (payload: {
    name: string;
    shortName?: string;
    subtitle?: string;
    supportsDonations?: boolean;
  }) => ProjectMeta;
  deleteProject: (projectId: ProjectId) => void;

  // Songs (Workspace-scoped)
  songs: Song[];
  addSong: (song: Omit<Song, 'id' | 'updatedAt'>) => Song;
  updateSong: (songId: string, updates: Partial<Song>) => void;
  deleteSong: (songId: string) => void;
  addSongAttachment: (
    songId: string,
    payload: { name: string; type: AttachmentType; platform?: string; file?: File; url?: string }
  ) => Promise<void>;
  removeSongAttachment: (songId: string, attachmentId: string) => Promise<void>;
  addSongAudioTrack: (
    songId: string,
    payload: { name: string; category: SongAudioTrack['category']; file: File }
  ) => Promise<SongAudioTrack>;
  removeSongAudioTrack: (songId: string, trackId: string) => Promise<void>;

  // Events (Workspace-scoped)
  events: WorshipEvent[];
  addEvent: (event: Omit<WorshipEvent, 'id'>) => WorshipEvent;
  updateEvent: (eventId: string, updates: Partial<WorshipEvent>) => void;
  deleteEvent: (eventId: string) => void;
  setAttendanceStatus: (eventId: string, userId: string, status: AttendanceStatus) => void;

  // Donations & Equipment Maintenance (Iglesia & Labor Social)
  equipmentNeeds: EquipmentNeed[];
  donations: DonationRecord[];
  addEquipmentNeed: (
    payload: Omit<EquipmentNeed, 'id' | 'addedAt' | 'photoStorageId'> & { photoFile?: File }
  ) => Promise<EquipmentNeed>;
  updateEquipmentNeed: (
    id: string,
    updates: Partial<EquipmentNeed> & { photoFile?: File }
  ) => Promise<void>;
  deleteEquipmentNeed: (id: string) => Promise<void>;
  recordDonation: (payload: {
    donorName: string;
    projectId: DonationProjectId;
    equipmentId?: string;
    amount: number;
    method: DonationRecord['method'];
    message?: string;
  }) => DonationRecord;

  // CMUSIC Marketplace Store, BCV Rate & 5% Commissions
  bcvRate: BcvRateInfo;
  bcvLoading: boolean;
  bcvError: string | null;
  refreshBcvRate: (force?: boolean) => Promise<void>;
  setManualBcvRate: (rate: number) => void;
  storeItems: StoreItem[];
  storeMessages: StoreMessage[];
  commissions: CommissionRecord[];
  addStoreItem: (
    payload: Omit<
      StoreItem,
      | 'id'
      | 'sellerId'
      | 'sellerName'
      | 'sellerRole'
      | 'status'
      | 'createdAt'
      | 'photoStorageId'
      | 'photoStorageIds'
    > & { photoFile?: File; photoFiles?: File[] }
  ) => Promise<{ ok: boolean; error?: string; item?: StoreItem }>;
  deleteStoreItem: (itemId: string) => Promise<void>;
  addStoreMessage: (
    itemId: string,
    text: string
  ) => { ok: boolean; blocked?: boolean; warning?: string; paymentGuidance?: string };
  completeStorePurchase: (
    itemId: string,
    buyerNameOverride?: string
  ) => { ok: boolean; error?: string; commission?: CommissionRecord };
  reportCommissionPayment: (
    commissionId: string,
    payload: {
      paymentMethod: NonNullable<CommissionRecord['paymentMethod']>;
      paymentReference: string;
    }
  ) => void;
  confirmCommissionPaid: (commissionId: string) => void;

  // Audio Study Engine
  audioState: AudioEngineSnapshot;
  activeAudioSong: Song | null;
  activeAudioTrack: SongAudioTrack | null;
  isAudioLoading: boolean;
  audioError: string | null;
  isPlayerExpanded: boolean;
  setIsPlayerExpanded: (expanded: boolean) => void;
  loadAudioTrack: (song: Song, track: SongAudioTrack, autoPlay?: boolean) => Promise<void>;
  loadCustomAudioBuffer: (
    song: Song | null,
    track: SongAudioTrack,
    buffer: AudioBuffer,
    autoPlay?: boolean
  ) => Promise<void>;
  loadLocalAudioFileDirectly: (file: File) => Promise<void>;
  exportCurrentAudioToMp3: (options?: {
    applyDsp?: boolean;
    onProgress?: (pct: number) => void;
  }) => Promise<void>;
  exportSongTrackToMp3: (
    song: Song,
    track: SongAudioTrack,
    onProgress?: (pct: number) => void
  ) => Promise<void>;
  toggleAudioPlay: () => Promise<void>;
  seekAudio: (sec: number) => void;
  setPitchSemitones: (semitones: number) => void;
  setAudioTempo: (tempo: number) => void;
  setAudioVolume: (vol: number) => void;
  setLoopA: () => void;
  setLoopB: () => void;
  toggleLoopEnabled: () => void;
  clearLoop: () => void;

  // Metronome
  metroRunning: boolean;
  metroBpm: number;
  metroTimeSig: TimeSignature;
  metroMuted: boolean;
  activeBeat: number;
  totalBeats: number;
  isBeatAccent: boolean;
  toggleMetronome: () => Promise<void>;
  setMetroBpm: (bpm: number) => void;
  setMetroTimeSig: (ts: TimeSignature) => void;
  setMetroMuted: (muted: boolean) => void;
  syncMetronomeToSong: (bpm: number, ts: TimeSignature) => void;
  tapTempo: () => void;

  // Live Stage Mode
  liveEventId: string | null;
  startLiveMode: (eventId: string) => void;
  exitLiveMode: () => void;

  // Fullscreen Attachment Viewer
  previewAttachment: SongAttachment | null;
  openAttachment: (att: SongAttachment) => void;
  closeAttachment: () => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [users, setUsers] = useState<User[]>(() => {
    const stored = loadFromStorage<User[]>(STORAGE_KEYS.users, SEED_USERS);
    // Merge missing general seed accounts and backfill seed cedula/phone if absent
    const hydrated = stored.map((u) => {
      const seedMatch = SEED_USERS.find((su) => su.id === u.id);
      if (!seedMatch) return u;
      return {
        ...u,
        cedula: u.cedula ?? seedMatch.cedula,
        phone: u.phone ?? seedMatch.phone,
      };
    });
    const hasGeneral = hydrated.some((u) => u.role === 'general');
    if (!hasGeneral) {
      const missingGeneral = SEED_USERS.filter(
        (su) => su.role === 'general' && !hydrated.some((u) => u.id === su.id)
      );
      return [...hydrated, ...missingGeneral];
    }
    return hydrated;
  });
  const [currentUserId, setCurrentUserId] = useState<string | null>(() => {
    const stored = safeGetStorageItem(STORAGE_KEYS.currentUserId);
    // Fresh visits always land as Guest directly inside Tienda CMUSIC (never auto-logged as Admin)
    if (!stored || stored === 'LOGGED_OUT') return null;
    return stored;
  });

  // Organization Workspace (Admin + Band Musicians)
  const [orgProjects, setOrgProjects] = useState<ProjectMeta[]>(() =>
    loadFromStorage(STORAGE_KEYS.orgProjects, PROJECTS)
  );
  const [orgSongs, setOrgSongs] = useState<Song[]>(() =>
    loadFromStorage(STORAGE_KEYS.songs, SEED_SONGS)
  );
  const [orgEvents, setOrgEvents] = useState<WorshipEvent[]>(() =>
    loadFromStorage(STORAGE_KEYS.events, SEED_EVENTS)
  );

  // Isolated Personal Workspaces per General User (starts completely blank!)
  const [workspaces, setWorkspaces] = useState<Record<string, PersonalWorkspace>>(() =>
    loadFromStorage<Record<string, PersonalWorkspace>>(STORAGE_KEYS.workspaces, {})
  );

  const [equipmentNeeds, setEquipmentNeeds] = useState<EquipmentNeed[]>(() =>
    loadFromStorage(STORAGE_KEYS.equipment, SEED_EQUIPMENT_NEEDS)
  );
  const [donations, setDonations] = useState<DonationRecord[]>(() =>
    loadFromStorage(STORAGE_KEYS.donations, SEED_DONATIONS)
  );
  const [storeItems, setStoreItems] = useState<StoreItem[]>(() => {
    const stored = loadFromStorage<StoreItem[]>(STORAGE_KEYS.storeItems, SEED_STORE_ITEMS);
    return stored.filter((item) => !LEGACY_DEMO_STORE_ITEM_IDS.includes(item.id));
  });
  const [storeMessages, setStoreMessages] = useState<StoreMessage[]>(() =>
    loadFromStorage<StoreMessage[]>(STORAGE_KEYS.storeMessages, [])
  );
  const [commissions, setCommissions] = useState<CommissionRecord[]>(() => {
    const stored = loadFromStorage<CommissionRecord[]>(
      STORAGE_KEYS.commissions,
      SEED_COMMISSIONS
    );
    return stored.filter((c) => !LEGACY_DEMO_COMMISSION_IDS.includes(c.id));
  });
  const [bcvRate, setBcvRate] = useState<BcvRateInfo>(() =>
    loadFromStorage<BcvRateInfo>(STORAGE_KEYS.bcvRate, {
      rate: 936.3518,
      updatedAt: new Date().toISOString(),
      source: 'Banco Central de Venezuela (BCV Oficial)',
    })
  );
  const [bcvLoading, setBcvLoading] = useState(false);
  const [bcvError, setBcvError] = useState<string | null>(null);

  // Auth Modal Gate for public visitors clicking tools / publish / buy
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<'login' | 'register'>('register');
  const [authModalPrompt, setAuthModalPrompt] = useState<string | null>(null);
  const [pendingTabAfterAuth, setPendingTabAfterAuth] = useState<ActiveTab | null>(null);

  const initialUser = users.find((u) => u.id === currentUserId) ?? null;
  const isInitialOrgUser = Boolean(
    initialUser && (initialUser.role === 'director' || initialUser.role === 'musician')
  );

  // Visitors & General users enter directly into Tienda CMUSIC; Admin/Musician enter Dashboard
  const [activeTab, setActiveTab] = useState<ActiveTab>(() =>
    isInitialOrgUser ? 'dashboard' : 'store'
  );
  const [activeProject, setActiveProject] = useState<'all' | ProjectId>('all');
  const [selectedSongId, setSelectedSongId] = useState<string | null>(null);
  const [selectedEventId, setSelectedEventId] = useState<string | null>(() =>
    isInitialOrgUser ? (orgEvents[0]?.id ?? null) : null
  );
  const [publicDonationsMode, setPublicDonationsMode] = useState(false);

  // Audio Study State (strictly empty for guests & blank general user workspaces)
  const [audioState, setAudioState] = useState<AudioEngineSnapshot>(() =>
    audioStudyEngine.getSnapshot()
  );
  const [activeAudioSong, setActiveAudioSong] = useState<Song | null>(() =>
    isInitialOrgUser ? (orgSongs[0] ?? null) : null
  );
  const [activeAudioTrack, setActiveAudioTrack] = useState<SongAudioTrack | null>(() =>
    isInitialOrgUser ? (orgSongs[0]?.audioTracks[0] ?? null) : null
  );
  const [isAudioLoading, setIsAudioLoading] = useState(false);
  const [audioError, setAudioError] = useState<string | null>(null);
  const [isPlayerExpanded, setIsPlayerExpanded] = useState(false);
  const demoBufferCacheRef = useRef<Map<string, AudioBuffer>>(new Map());

  // Metronome State
  const [metroRunning, setMetroRunning] = useState(false);
  const [metroBpm, setMetroBpmState] = useState(76);
  const [metroTimeSig, setMetroTimeSigState] = useState<TimeSignature>('4/4');
  const [metroMuted, setMetroMutedState] = useState(false);
  const [activeBeat, setActiveBeat] = useState(-1);
  const [totalBeats, setTotalBeats] = useState(4);
  const [isBeatAccent, setIsBeatAccent] = useState(false);
  const tapTimesRef = useRef<number[]>([]);

  // Live Stage Mode & Attachment Viewer
  const [liveEventId, setLiveEventId] = useState<string | null>(null);
  const [previewAttachment, setPreviewAttachment] = useState<SongAttachment | null>(null);

  // Persist to localStorage safely
  useEffect(() => {
    safeSetStorageItem(STORAGE_KEYS.users, JSON.stringify(users));
  }, [users]);

  useEffect(() => {
    safeSetStorageItem(STORAGE_KEYS.currentUserId, currentUserId ?? 'LOGGED_OUT');
  }, [currentUserId]);

  useEffect(() => {
    safeSetStorageItem(STORAGE_KEYS.orgProjects, JSON.stringify(orgProjects));
  }, [orgProjects]);

  useEffect(() => {
    safeSetStorageItem(STORAGE_KEYS.songs, JSON.stringify(orgSongs));
  }, [orgSongs]);

  useEffect(() => {
    safeSetStorageItem(STORAGE_KEYS.events, JSON.stringify(orgEvents));
  }, [orgEvents]);

  useEffect(() => {
    safeSetStorageItem(STORAGE_KEYS.workspaces, JSON.stringify(workspaces));
  }, [workspaces]);

  useEffect(() => {
    safeSetStorageItem(STORAGE_KEYS.equipment, JSON.stringify(equipmentNeeds));
  }, [equipmentNeeds]);

  useEffect(() => {
    safeSetStorageItem(STORAGE_KEYS.donations, JSON.stringify(donations));
  }, [donations]);

  useEffect(() => {
    safeSetStorageItem(STORAGE_KEYS.storeItems, JSON.stringify(storeItems));
  }, [storeItems]);

  useEffect(() => {
    safeSetStorageItem(STORAGE_KEYS.storeMessages, JSON.stringify(storeMessages));
  }, [storeMessages]);

  useEffect(() => {
    safeSetStorageItem(STORAGE_KEYS.commissions, JSON.stringify(commissions));
  }, [commissions]);

  useEffect(() => {
    safeSetStorageItem(STORAGE_KEYS.bcvRate, JSON.stringify(bcvRate));
  }, [bcvRate]);

  const refreshBcvRate = useCallback(async (force = false) => {
    setBcvLoading(true);
    setBcvError(null);
    try {
      const res = await fetch(`/api/bcv-rate${force ? '?force=1' : ''}`);
      const data = (await res.json()) as {
        ok?: boolean;
        rate?: number;
        updatedAt?: string;
        source?: string;
        stale?: boolean;
        error?: string;
      };
      if (!res.ok || !data.ok || !data.rate) {
        throw new Error(data.error || 'No se pudo obtener la tasa BCV.');
      }
      setBcvRate({
        rate: data.rate,
        updatedAt: data.updatedAt || new Date().toISOString(),
        source: data.source || 'Banco Central de Venezuela (BCV Oficial)',
        isManualOverride: false,
        stale: Boolean(data.stale),
      });
    } catch (err) {
      setBcvError(
        err instanceof Error ? err.message : 'Error consultando tasa oficial BCV.'
      );
    } finally {
      setBcvLoading(false);
    }
  }, []);

  // Fetch fresh official BCV rate on startup
  useEffect(() => {
    refreshBcvRate(false);
  }, [refreshBcvRate]);

  // Subscribe to Audio Engine & Metronome
  useEffect(() => {
    const unsubAudio = audioStudyEngine.subscribe(setAudioState);
    const unsubBeat = metronomeEngine.onBeat((beatIdx, total, accent) => {
      setActiveBeat(beatIdx);
      setTotalBeats(total);
      setIsBeatAccent(accent);
    });
    return () => {
      unsubAudio();
      unsubBeat();
    };
  }, []);

  const currentUser = users.find((u) => u.id === currentUserId) ?? null;
  const isDirector = currentUser?.role === 'director';
  const isGeneralUser = currentUser?.role === 'general';
  const canEditWorkspace = Boolean(isDirector || isGeneralUser);

  // Active workspace selectors (Admin/Musician -> Org workspace; Guest/General User -> Own blank workspace)
  const isOrgUser = Boolean(
    currentUser && (currentUser.role === 'director' || currentUser.role === 'musician')
  );
  const personalWorkspace: PersonalWorkspace =
    isGeneralUser && currentUser
      ? (workspaces[currentUser.id] ?? EMPTY_WORKSPACE)
      : EMPTY_WORKSPACE;

  const projects: ProjectMeta[] = isOrgUser ? orgProjects : personalWorkspace.projects;
  const songs: Song[] = isOrgUser ? orgSongs : personalWorkspace.songs;
  const events: WorshipEvent[] = isOrgUser ? orgEvents : personalWorkspace.events;

  const updateCurrentPersonalWorkspace = useCallback(
    (updater: (ws: PersonalWorkspace) => PersonalWorkspace) => {
      if (!currentUser || currentUser.role !== 'general') return;
      const uid = currentUser.id;
      setWorkspaces((prev) => {
        const existing = prev[uid] ?? EMPTY_WORKSPACE;
        return {
          ...prev,
          [uid]: updater(existing),
        };
      });
    },
    [currentUser]
  );

  // Only restrict the global Team/Users admin roster for general users; all musical tools are unlocked
  useEffect(() => {
    if (isGeneralUser && activeTab === 'team') {
      setActiveTab('dashboard');
    }
  }, [isGeneralUser, activeTab]);

  // Reset active selections & audio preview cleanly when switching between user workspaces
  const prevUserIdRef = useRef<string | null>(currentUserId);
  useEffect(() => {
    if (prevUserIdRef.current === currentUserId) return;
    prevUserIdRef.current = currentUserId;

    audioStudyEngine.pause();
    setActiveProject('all');
    setSelectedSongId(null);
    setLiveEventId(null);

    const nextUser = users.find((u) => u.id === currentUserId);
    if (!nextUser) {
      setSelectedEventId(null);
      setActiveAudioSong(null);
      setActiveAudioTrack(null);
      return;
    }

    if (nextUser.role === 'general') {
      const ws = workspaces[nextUser.id] ?? EMPTY_WORKSPACE;
      setSelectedEventId(ws.events[0]?.id ?? null);
      setActiveAudioSong(ws.songs[0] ?? null);
      setActiveAudioTrack(ws.songs[0]?.audioTracks[0] ?? null);
    } else {
      setSelectedEventId(orgEvents[0]?.id ?? null);
      setActiveAudioSong(orgSongs[0] ?? null);
      setActiveAudioTrack(orgSongs[0]?.audioTracks[0] ?? null);
    }
  }, [currentUserId, users, workspaces, orgEvents, orgSongs]);

  const openAuthModal = useCallback(
    (
      mode: 'login' | 'register' = 'register',
      prompt: string | null = null,
      redirectTab: ActiveTab | null = null
    ) => {
      setAuthModalMode(mode);
      setAuthModalPrompt(prompt);
      setPendingTabAfterAuth(redirectTab);
      setAuthModalOpen(true);
    },
    []
  );

  const closeAuthModal = useCallback(() => {
    setAuthModalOpen(false);
    setAuthModalPrompt(null);
    setPendingTabAfterAuth(null);
  }, []);

  // Auth methods
  const login = useCallback(
    (email: string, password: string) => {
      const normalized = email.trim().toLowerCase();
      const found = users.find((u) => u.email.toLowerCase() === normalized);
      if (!found) {
        return { ok: false, error: 'No encontramos una cuenta registrada con ese correo.' };
      }
      if (found.password && password && found.password !== password) {
        return { ok: false, error: 'Contraseña incorrecta. (Usa "demo" para cuentas precargadas).' };
      }
      setCurrentUserId(found.id);
      const nextTab =
        pendingTabAfterAuth && !(found.role === 'general' && pendingTabAfterAuth === 'team')
          ? pendingTabAfterAuth
          : found.role === 'general'
            ? 'store'
            : 'dashboard';
      setActiveTab(nextTab);
      setAuthModalOpen(false);
      setAuthModalPrompt(null);
      setPendingTabAfterAuth(null);
      return { ok: true };
    },
    [users, pendingTabAfterAuth]
  );

  const register = useCallback(
    (payload: {
      name: string;
      cedula: string;
      phone: string;
      email: string;
      password: string;
      role: UserRole;
      instrument: Instrument;
    }) => {
      const cleanName = payload.name.trim();
      const cleanCedula = payload.cedula.trim();
      const cleanPhone = payload.phone.trim();
      const normalized = payload.email.trim().toLowerCase();

      if (!cleanName || !cleanCedula || !cleanPhone || !normalized) {
        return {
          ok: false,
          error: 'Completa tu nombre completo, cédula, teléfono y correo electrónico.',
        };
      }
      if (users.some((u) => u.email.toLowerCase() === normalized)) {
        return { ok: false, error: 'Ya existe un usuario registrado con ese correo.' };
      }

      const newUserId = `user-${Date.now()}`;
      const newUser: User = {
        id: newUserId,
        name: cleanName,
        cedula: cleanCedula,
        phone: cleanPhone,
        email: normalized,
        password: payload.password || 'demo',
        role: payload.role,
        instrument: payload.instrument,
        initials: getInitials(cleanName),
      };

      setUsers((prev) => [...prev, newUser]);
      // Ensure every newly registered general user starts with a completely blank workspace
      if (payload.role === 'general') {
        setWorkspaces((prev) => ({
          ...prev,
          [newUserId]: { projects: [], songs: [], events: [] },
        }));
      }
      setCurrentUserId(newUserId);
      const nextTab =
        pendingTabAfterAuth && !(payload.role === 'general' && pendingTabAfterAuth === 'team')
          ? pendingTabAfterAuth
          : 'dashboard';
      setActiveTab(nextTab);
      setAuthModalOpen(false);
      setAuthModalPrompt(null);
      setPendingTabAfterAuth(null);
      return { ok: true };
    },
    [users, pendingTabAfterAuth]
  );

  const logout = useCallback(() => {
    audioStudyEngine.pause();
    setCurrentUserId(null);
    setActiveTab('store');
    setSelectedSongId(null);
    setSelectedEventId(null);
    setLiveEventId(null);
    setActiveAudioSong(null);
    setActiveAudioTrack(null);
    setAuthModalOpen(false);
    setAuthModalPrompt(null);
    setPendingTabAfterAuth(null);
  }, []);

  const switchUser = useCallback(
    (userId: string) => {
      const target = users.find((u) => u.id === userId);
      setCurrentUserId(userId);
      if (target) {
        const nextTab =
          pendingTabAfterAuth && !(target.role === 'general' && pendingTabAfterAuth === 'team')
            ? pendingTabAfterAuth
            : target.role === 'general'
              ? 'store'
              : 'dashboard';
        setActiveTab(nextTab);
      }
      setAuthModalOpen(false);
      setAuthModalPrompt(null);
      setPendingTabAfterAuth(null);
    },
    [users, pendingTabAfterAuth]
  );

  const updateUserProfile = useCallback(
    (
      userId: string,
      updates: Partial<Pick<User, 'name' | 'cedula' | 'phone' | 'instrument' | 'role'>>
    ) => {
      setUsers((prev) =>
        prev.map((u) => {
          if (u.id !== userId) return u;
          const nextName = updates.name ?? u.name;
          return {
            ...u,
            ...updates,
            initials: getInitials(nextName),
          };
        })
      );
    },
    []
  );

  // Projects CRUD (Workspace-scoped)
  const addProject = useCallback(
    (payload: {
      name: string;
      shortName?: string;
      subtitle?: string;
      supportsDonations?: boolean;
    }): ProjectMeta => {
      const cleanName = payload.name.trim();
      const created: ProjectMeta = {
        id: `proj-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        name: cleanName,
        shortName: (payload.shortName?.trim() || cleanName).slice(0, 24),
        subtitle: payload.subtitle?.trim() || 'Ensayos, repertorio y eventos',
        supportsDonations: Boolean(payload.supportsDonations),
      };
      if (isGeneralUser) {
        updateCurrentPersonalWorkspace((ws) => ({
          ...ws,
          projects: [...ws.projects, created],
        }));
      } else {
        setOrgProjects((prev) => [...prev, created]);
      }
      return created;
    },
    [isGeneralUser, updateCurrentPersonalWorkspace]
  );

  const deleteProject = useCallback(
    (projectId: ProjectId) => {
      if (isGeneralUser) {
        updateCurrentPersonalWorkspace((ws) => ({
          ...ws,
          projects: ws.projects.filter((p) => p.id !== projectId),
          songs: ws.songs.map((s) => ({
            ...s,
            projects: s.projects.filter((pid) => pid !== projectId),
          })),
        }));
      } else {
        setOrgProjects((prev) => prev.filter((p) => p.id !== projectId));
        setOrgSongs((prev) =>
          prev.map((s) => ({
            ...s,
            projects: s.projects.filter((pid) => pid !== projectId),
          }))
        );
      }
      if (activeProject === projectId) {
        setActiveProject('all');
      }
    },
    [isGeneralUser, updateCurrentPersonalWorkspace, activeProject]
  );

  // Songs CRUD (Workspace-scoped)
  const setScopedSongs = useCallback(
    (updater: (prev: Song[]) => Song[]) => {
      if (isGeneralUser) {
        updateCurrentPersonalWorkspace((ws) => ({ ...ws, songs: updater(ws.songs) }));
      } else {
        setOrgSongs(updater);
      }
    },
    [isGeneralUser, updateCurrentPersonalWorkspace]
  );

  const setScopedEvents = useCallback(
    (updater: (prev: WorshipEvent[]) => WorshipEvent[]) => {
      if (isGeneralUser) {
        updateCurrentPersonalWorkspace((ws) => ({ ...ws, events: updater(ws.events) }));
      } else {
        setOrgEvents(updater);
      }
    },
    [isGeneralUser, updateCurrentPersonalWorkspace]
  );

  const addSong = useCallback(
    (songData: Omit<Song, 'id' | 'updatedAt'>): Song => {
      const newSong: Song = {
        ...songData,
        id: `song-${Date.now()}`,
        updatedAt: new Date().toISOString().slice(0, 10),
      };
      setScopedSongs((prev) => [newSong, ...prev]);
      return newSong;
    },
    [setScopedSongs]
  );

  const updateSong = useCallback(
    (songId: string, updates: Partial<Song>) => {
      setScopedSongs((prev) =>
        prev.map((s) =>
          s.id === songId
            ? { ...s, ...updates, updatedAt: new Date().toISOString().slice(0, 10) }
            : s
        )
      );
    },
    [setScopedSongs]
  );

  const deleteSong = useCallback(
    (songId: string) => {
      setScopedSongs((prev) => prev.filter((s) => s.id !== songId));
      setScopedEvents((prev) =>
        prev.map((ev) => ({
          ...ev,
          setlist: ev.setlist.filter((item) => item.songId !== songId),
        }))
      );
      if (selectedSongId === songId) {
        setSelectedSongId(null);
      }
    },
    [selectedSongId, setScopedSongs, setScopedEvents]
  );

  const addSongAttachment = useCallback(
    async (
      songId: string,
      payload: { name: string; type: AttachmentType; platform?: string; file?: File; url?: string }
    ) => {
      let storageId: string | undefined;
      if (payload.file) {
        storageId = `att-blob-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
        await saveFileBlob(storageId, payload.file);
      }
      const newAtt: SongAttachment = {
        id: `att-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        name: payload.name,
        type: payload.type,
        platform: payload.platform,
        url: payload.url,
        storageId,
        mimeType: payload.file?.type,
        addedAt: new Date().toISOString().slice(0, 10),
      };
      setScopedSongs((prev) =>
        prev.map((s) =>
          s.id === songId ? { ...s, attachments: [...s.attachments, newAtt] } : s
        )
      );
    },
    [setScopedSongs]
  );

  const removeSongAttachment = useCallback(
    async (songId: string, attachmentId: string) => {
      let storageIdToDelete: string | undefined;
      setScopedSongs((prev) =>
        prev.map((s) => {
          if (s.id !== songId) return s;
          const target = s.attachments.find((a) => a.id === attachmentId);
          storageIdToDelete = target?.storageId;
          return { ...s, attachments: s.attachments.filter((a) => a.id !== attachmentId) };
        })
      );
      if (storageIdToDelete) {
        await deleteFileBlob(storageIdToDelete).catch(() => {});
      }
    },
    [setScopedSongs]
  );

  const addSongAudioTrack = useCallback(
    async (
      songId: string,
      payload: { name: string; category: SongAudioTrack['category']; file: File }
    ): Promise<SongAudioTrack> => {
      const storageId = `aud-blob-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      await saveFileBlob(storageId, payload.file);
      const newTrack: SongAudioTrack = {
        id: `trk-${Date.now()}`,
        name: payload.name,
        category: payload.category,
        storageId,
        mimeType: payload.file.type,
      };
      setScopedSongs((prev) =>
        prev.map((s) =>
          s.id === songId ? { ...s, audioTracks: [...s.audioTracks, newTrack] } : s
        )
      );
      return newTrack;
    },
    [setScopedSongs]
  );

  const removeSongAudioTrack = useCallback(
    async (songId: string, trackId: string) => {
      let storageIdToDelete: string | undefined;
      setScopedSongs((prev) =>
        prev.map((s) => {
          if (s.id !== songId) return s;
          const target = s.audioTracks.find((t) => t.id === trackId);
          storageIdToDelete = target?.storageId;
          return { ...s, audioTracks: s.audioTracks.filter((t) => t.id !== trackId) };
        })
      );
      if (activeAudioTrack?.id === trackId) {
        audioStudyEngine.pause();
        setActiveAudioTrack(null);
        setActiveAudioSong(null);
      }
      if (storageIdToDelete) {
        await deleteFileBlob(storageIdToDelete).catch(() => {});
      }
    },
    [setScopedSongs, activeAudioTrack]
  );

  // Events CRUD (Workspace-scoped)
  const addEvent = useCallback(
    (eventData: Omit<WorshipEvent, 'id'>): WorshipEvent => {
      const created: WorshipEvent = {
        ...eventData,
        id: `evt-${Date.now()}`,
      };
      setScopedEvents((prev) => [created, ...prev]);
      setSelectedEventId(created.id);
      return created;
    },
    [setScopedEvents]
  );

  const updateEvent = useCallback(
    (eventId: string, updates: Partial<WorshipEvent>) => {
      setScopedEvents((prev) => prev.map((ev) => (ev.id === eventId ? { ...ev, ...updates } : ev)));
    },
    [setScopedEvents]
  );

  const deleteEvent = useCallback(
    (eventId: string) => {
      setScopedEvents((prev) => prev.filter((ev) => ev.id !== eventId));
      if (selectedEventId === eventId) {
        setSelectedEventId(null);
      }
    },
    [selectedEventId, setScopedEvents]
  );

  const setAttendanceStatus = useCallback(
    (eventId: string, userId: string, status: AttendanceStatus) => {
      setScopedEvents((prev) =>
        prev.map((ev) => {
          if (ev.id !== eventId) return ev;
          const exists = ev.assignments.some((a) => a.userId === userId);
          if (exists) {
            return {
              ...ev,
              assignments: ev.assignments.map((a) =>
                a.userId === userId ? { ...a, status } : a
              ),
            };
          }
          const user = users.find((u) => u.id === userId);
          return {
            ...ev,
            assignments: [
              ...ev.assignments,
              {
                userId,
                instrument: user?.instrument ?? 'Voz',
                status,
              },
            ],
          };
        })
      );
    },
    [users, setScopedEvents]
  );

  // Donations & Equipment Maintenance CRUD
  const addEquipmentNeed = useCallback(
    async (
      payload: Omit<EquipmentNeed, 'id' | 'addedAt' | 'photoStorageId'> & { photoFile?: File }
    ): Promise<EquipmentNeed> => {
      let photoStorageId: string | undefined;
      if (payload.photoFile) {
        photoStorageId = `eq-photo-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
        await saveFileBlob(photoStorageId, payload.photoFile);
      }
      const { photoFile: _unused, ...rest } = payload;
      const created: EquipmentNeed = {
        ...rest,
        id: `eq-${Date.now()}`,
        photoStorageId,
        addedAt: new Date().toISOString().slice(0, 10),
      };
      setEquipmentNeeds((prev) => [created, ...prev]);
      return created;
    },
    []
  );

  const updateEquipmentNeed = useCallback(
    async (id: string, updates: Partial<EquipmentNeed> & { photoFile?: File }) => {
      let newPhotoStorageId: string | undefined;
      if (updates.photoFile) {
        newPhotoStorageId = `eq-photo-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
        await saveFileBlob(newPhotoStorageId, updates.photoFile);
      }
      const { photoFile: _unused, ...rest } = updates;
      setEquipmentNeeds((prev) =>
        prev.map((item) => {
          if (item.id !== id) return item;
          return {
            ...item,
            ...rest,
            ...(newPhotoStorageId
              ? { photoStorageId: newPhotoStorageId, photoUrl: undefined }
              : {}),
          };
        })
      );
    },
    []
  );

  const deleteEquipmentNeed = useCallback(async (id: string) => {
    let storageId: string | undefined;
    setEquipmentNeeds((prev) => {
      const target = prev.find((i) => i.id === id);
      storageId = target?.photoStorageId;
      return prev.filter((i) => i.id !== id);
    });
    if (storageId) {
      await deleteFileBlob(storageId).catch(() => {});
    }
  }, []);

  const recordDonation = useCallback(
    (payload: {
      donorName: string;
      projectId: DonationProjectId;
      equipmentId?: string;
      amount: number;
      method: DonationRecord['method'];
      message?: string;
    }): DonationRecord => {
      const targetEq = payload.equipmentId
        ? equipmentNeeds.find((e) => e.id === payload.equipmentId)
        : undefined;

      const created: DonationRecord = {
        id: `don-${Date.now()}`,
        donorName: payload.donorName.trim() || 'Anónimo',
        projectId: payload.projectId,
        equipmentId: targetEq?.id,
        equipmentTitle: targetEq?.title,
        amount: Math.max(1, Math.round(payload.amount)),
        method: payload.method,
        message: payload.message?.trim() || undefined,
        date: new Date().toISOString().slice(0, 10),
      };

      setDonations((prev) => [created, ...prev]);

      if (targetEq) {
        setEquipmentNeeds((prev) =>
          prev.map((item) => {
            if (item.id !== targetEq.id) return item;
            const nextRaised = item.raisedAmount + created.amount;
            return {
              ...item,
              raisedAmount: nextRaised,
              urgency: nextRaised >= item.targetAmount ? 'Recuperado' : item.urgency,
            };
          })
        );
      }

      return created;
    },
    [equipmentNeeds]
  );

  // Store & 5% Commission Management
  const setManualBcvRate = useCallback((rate: number) => {
    if (!Number.isFinite(rate) || rate <= 0) return;
    setBcvRate({
      rate: Number(rate.toFixed(4)),
      updatedAt: new Date().toISOString(),
      source: 'Tasa BCV (Ajuste manual del Administrador)',
      isManualOverride: true,
    });
    setBcvError(null);
  }, []);

  const addStoreItem = useCallback(
    async (
      payload: Omit<
        StoreItem,
        | 'id'
        | 'sellerId'
        | 'sellerName'
        | 'sellerRole'
        | 'status'
        | 'createdAt'
        | 'photoStorageId'
        | 'photoStorageIds'
      > & { photoFile?: File; photoFiles?: File[] }
    ): Promise<{ ok: boolean; error?: string; item?: StoreItem }> => {
      if (!currentUser) {
        return { ok: false, error: 'Debes iniciar sesión para publicar artículos.' };
      }

      // Enforce 24-hour commission payment lock for non-admin sellers
      const sellerState = getSellerCommissionState(
        currentUser.id,
        currentUser.role,
        commissions,
        Date.now()
      );
      if (sellerState.isBlocked) {
        return {
          ok: false,
          error:
            'Tu opción de ventas está bloqueada porque tienes una comisión del 5% vencida (+24h). Cancela y reporta tu pago para reactivarla.',
        };
      }

      const contentSecurity = inspectStoreTextSecurity(`${payload.title}\n${payload.description}`);
      if (!contentSecurity.allowed) {
        return {
          ok: false,
          error:
            contentSecurity.warningMessage ||
            'Está estrictamente prohibido publicar números de teléfono, correos, redes sociales o enlaces externos.',
        };
      }

      const filesToSave: File[] =
        payload.photoFiles && payload.photoFiles.length > 0
          ? payload.photoFiles
          : payload.photoFile
            ? [payload.photoFile]
            : [];

      const photoStorageIds: string[] = [];
      for (let i = 0; i < filesToSave.length; i++) {
        const storageId = `store-photo-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 7)}`;
        await saveFileBlob(storageId, filesToSave[i]);
        photoStorageIds.push(storageId);
      }

      const photoStorageId = photoStorageIds[0];

      const { photoFile: _unusedSingle, photoFiles: _unusedMulti, ...rest } = payload;
      const created: StoreItem = {
        ...rest,
        id: `item-${Date.now()}`,
        sellerId: currentUser.id,
        sellerName:
          currentUser.role === 'director' ? `${currentUser.name} (Admin)` : currentUser.name,
        sellerRole: currentUser.role,
        photoStorageId,
        photoStorageIds: photoStorageIds.length > 0 ? photoStorageIds : undefined,
        status: 'available',
        createdAt: new Date().toISOString().slice(0, 10),
      };

      setStoreItems((prev) => [created, ...prev]);
      return { ok: true, item: created };
    },
    [currentUser, commissions]
  );

  const deleteStoreItem = useCallback(async (itemId: string) => {
    const idsToDelete = new Set<string>();
    setStoreItems((prev) => {
      const target = prev.find((i) => i.id === itemId);
      if (target?.photoStorageId) idsToDelete.add(target.photoStorageId);
      target?.photoStorageIds?.forEach((id) => idsToDelete.add(id));
      return prev.filter((i) => i.id !== itemId);
    });
    setStoreMessages((prev) => prev.filter((m) => m.itemId !== itemId));
    for (const id of idsToDelete) {
      await deleteFileBlob(id).catch(() => {});
    }
  }, []);

  const addStoreMessage = useCallback(
    (
      itemId: string,
      rawText: string
    ): { ok: boolean; blocked?: boolean; warning?: string; paymentGuidance?: string } => {
      if (!currentUser) {
        return {
          ok: false,
          warning: 'Debes iniciar sesión para enviar preguntas dentro de la plataforma.',
        };
      }
      const trimmed = rawText.trim();
      if (!trimmed) return { ok: false };

      const check = inspectStoreTextSecurity(trimmed);
      if (!check.allowed) {
        return {
          ok: false,
          blocked: true,
          warning: check.warningMessage ?? 'Mensaje bloqueado por políticas de seguridad.',
          paymentGuidance: check.paymentGuidance ?? undefined,
        };
      }

      const nowIso = new Date().toISOString();
      const userMsg: StoreMessage = {
        id: `smsg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        itemId,
        senderId: currentUser.id,
        senderName:
          currentUser.role === 'director' ? `${currentUser.name} (Admin)` : currentUser.name,
        senderRole: currentUser.role,
        text: trimmed,
        createdAt: nowIso,
      };

      const nextMessages: StoreMessage[] = [userMsg];

      if (check.isPaymentQuery && check.paymentGuidance) {
        nextMessages.push({
          id: `smsg-sec-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          itemId,
          senderId: 'cmusic-security-assistant',
          senderName: 'Asistente de Seguridad CMUSIC',
          senderRole: 'security_assistant',
          text: check.paymentGuidance,
          createdAt: nowIso,
        });
      }

      setStoreMessages((prev) => [...prev, ...nextMessages]);
      return {
        ok: true,
        paymentGuidance: check.paymentGuidance ?? undefined,
      };
    },
    [currentUser]
  );

  const completeStorePurchase = useCallback(
    (
      itemId: string,
      buyerNameOverride?: string
    ): { ok: boolean; error?: string; commission?: CommissionRecord } => {
      const item = storeItems.find((i) => i.id === itemId);
      if (!item) return { ok: false, error: 'Artículo no encontrado.' };
      if (item.status === 'sold') {
        return { ok: false, error: 'Este artículo ya fue vendido.' };
      }

      const soldAtIso = new Date().toISOString();
      const dueAtIso = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
      const buyerName =
        buyerNameOverride?.trim() || currentUser?.name || 'Comprador CMUSIC';
      const buyerId = currentUser?.id || `buyer-${Date.now()}`;

      setStoreItems((prev) =>
        prev.map((i) =>
          i.id === itemId
            ? { ...i, status: 'sold', soldAt: soldAtIso, buyerId, buyerName }
            : i
        )
      );

      // Apply 5% commission + 24h deadline for non-admin sellers
      if (item.sellerRole !== 'director') {
        const commissionUsd = Number((item.priceUsd * 0.05).toFixed(2));
        const newCommission: CommissionRecord = {
          id: `comm-${Date.now()}`,
          itemId: item.id,
          itemTitle: item.title,
          sellerId: item.sellerId,
          sellerName: item.sellerName,
          buyerName,
          saleAmountUsd: item.priceUsd,
          commissionRate: 0.05,
          commissionUsd,
          bcvRateAtSale: bcvRate.rate,
          soldAt: soldAtIso,
          dueAt: dueAtIso,
          status: 'pending',
        };
        setCommissions((prev) => [newCommission, ...prev]);
        return { ok: true, commission: newCommission };
      }

      return { ok: true };
    },
    [storeItems, currentUser, bcvRate.rate]
  );

  const reportCommissionPayment = useCallback(
    (
      commissionId: string,
      payload: {
        paymentMethod: NonNullable<CommissionRecord['paymentMethod']>;
        paymentReference: string;
      }
    ) => {
      setCommissions((prev) =>
        prev.map((c) =>
          c.id === commissionId
            ? {
                ...c,
                status: 'reported',
                paymentMethod: payload.paymentMethod,
                paymentReference: payload.paymentReference.trim(),
                reportedAt: new Date().toISOString(),
              }
            : c
        )
      );
    },
    []
  );

  const confirmCommissionPaid = useCallback(
    (commissionId: string) => {
      if (!isDirector) return;
      setCommissions((prev) =>
        prev.map((c) =>
          c.id === commissionId
            ? {
                ...c,
                status: 'paid',
                paidAt: new Date().toISOString(),
              }
            : c
        )
      );
    },
    [isDirector]
  );

  // Audio Study Engine Handlers
  const syncMetronomeToSong = useCallback((bpm: number, ts: TimeSignature) => {
    setMetroBpmState(bpm);
    setMetroTimeSigState(ts);
    metronomeEngine.configure(bpm, ts);
  }, []);

  const loadAudioTrack = useCallback(
    async (song: Song, track: SongAudioTrack, autoPlay = true) => {
      setIsAudioLoading(true);
      setAudioError(null);
      setActiveAudioSong(song);
      setActiveAudioTrack(track);
      syncMetronomeToSong(song.bpm, song.timeSignature);

      try {
        if (track.isDemoSynth) {
          const cacheKey = `${song.id}-${track.demoVariant ?? 'original'}-${song.bpm}-${song.originalKey}`;
          let buffer = demoBufferCacheRef.current.get(cacheKey);
          if (!buffer) {
            buffer = await synthesizeDemoTrackBuffer(song, track.demoVariant ?? 'original');
            demoBufferCacheRef.current.set(cacheKey, buffer);
          }
          audioStudyEngine.loadAudioBuffer(buffer);
        } else if (track.storageId) {
          const blob = await getFileBlob(track.storageId);
          if (!blob) {
            throw new Error('No se encontró el archivo de audio almacenado localmente.');
          }
          await audioStudyEngine.loadFromBlob(blob);
        } else {
          throw new Error('Esta pista no tiene fuente de audio asignada.');
        }

        if (autoPlay) {
          await audioStudyEngine.play();
        }
      } catch (err) {
        const message =
          err instanceof Error ? err.message : 'Error al decodificar la pista de audio.';
        setAudioError(message);
      } finally {
        setIsAudioLoading(false);
      }
    },
    [syncMetronomeToSong]
  );

  const loadCustomAudioBuffer = useCallback(
    async (
      song: Song | null,
      track: SongAudioTrack,
      buffer: AudioBuffer,
      autoPlay = true
    ) => {
      setAudioError(null);
      setActiveAudioSong(song);
      setActiveAudioTrack(track);
      if (song) {
        syncMetronomeToSong(song.bpm, song.timeSignature);
      }
      audioStudyEngine.loadAudioBuffer(buffer);
      if (autoPlay) {
        await audioStudyEngine.play();
      }
    },
    [syncMetronomeToSong]
  );

  const loadLocalAudioFileDirectly = useCallback(async (file: File) => {
    setIsAudioLoading(true);
    setAudioError(null);
    const tempTrack: SongAudioTrack = {
      id: `local-${Date.now()}`,
      name: file.name.replace(/\.[^/.]+$/, ''),
      category: 'Referencia',
      mimeType: file.type,
    };
    setActiveAudioTrack(tempTrack);
    try {
      await audioStudyEngine.loadFromBlob(file);
      await audioStudyEngine.play();
    } catch {
      setAudioError('Formato de audio no compatible con este navegador.');
    } finally {
      setIsAudioLoading(false);
    }
  }, []);

  const exportCurrentAudioToMp3 = useCallback(
    async (options?: { applyDsp?: boolean; onProgress?: (pct: number) => void }) => {
      let buffer = audioStudyEngine.renderProcessedBufferOffline(options?.applyDsp ?? true);
      if (!buffer && activeAudioSong && activeAudioTrack) {
        await loadAudioTrack(activeAudioSong, activeAudioTrack, false);
        buffer = audioStudyEngine.renderProcessedBufferOffline(options?.applyDsp ?? true);
      }
      if (!buffer) {
        throw new Error('No hay ninguna pista de audio cargada para exportar.');
      }
      const mp3Blob = await encodeAudioBufferToMp3Blob(buffer, {
        bitrateKbps: 320,
        onProgress: options?.onProgress,
      });
      const dspSuffix =
        (options?.applyDsp ?? true) &&
        (audioState.pitchSemitones !== 0 || Math.abs(audioState.tempo - 1) > 0.01)
          ? ` (${audioState.pitchSemitones >= 0 ? `+${audioState.pitchSemitones}` : audioState.pitchSemitones}st ${Math.round(audioState.tempo * 100)}%)`
          : '';
      const baseName = `${activeAudioSong?.title ? `${activeAudioSong.title} - ` : ''}${activeAudioTrack?.name ?? 'Audio'}${dspSuffix} 320kbps.mp3`;
      downloadBlobAsFile(mp3Blob, baseName);
    },
    [activeAudioSong, activeAudioTrack, audioState.pitchSemitones, audioState.tempo, loadAudioTrack]
  );

  const exportSongTrackToMp3 = useCallback(
    async (song: Song, track: SongAudioTrack, onProgress?: (pct: number) => void) => {
      let buffer: AudioBuffer | null = null;
      if (track.isDemoSynth) {
        const cacheKey = `${song.id}-${track.demoVariant ?? 'original'}-${song.bpm}-${song.originalKey}`;
        buffer = demoBufferCacheRef.current.get(cacheKey) ?? null;
        if (!buffer) {
          buffer = await synthesizeDemoTrackBuffer(song, track.demoVariant ?? 'original');
          demoBufferCacheRef.current.set(cacheKey, buffer);
        }
      } else if (track.storageId) {
        const blob = await getFileBlob(track.storageId);
        if (!blob) throw new Error('No se encontró el archivo de audio almacenado.');
        const ctx = audioStudyEngine.getAudioContext();
        const ab = await blob.arrayBuffer();
        buffer = await ctx.decodeAudioData(ab.slice(0));
      }

      if (!buffer) {
        throw new Error('Esta pista no tiene fuente de audio para exportar.');
      }

      const mp3Blob = await encodeAudioBufferToMp3Blob(buffer, {
        bitrateKbps: 320,
        onProgress,
      });
      downloadBlobAsFile(
        mp3Blob,
        `${song.title} - ${track.name} (${song.originalKey} ${song.bpm}BPM 320kbps).mp3`
      );
    },
    []
  );

  const toggleAudioPlay = useCallback(async () => {
    if (!audioState.isLoaded && activeAudioSong && activeAudioTrack) {
      await loadAudioTrack(activeAudioSong, activeAudioTrack, true);
      return;
    }
    await audioStudyEngine.togglePlay();
  }, [audioState.isLoaded, activeAudioSong, activeAudioTrack, loadAudioTrack]);

  // Metronome Handlers
  const setMetroBpm = useCallback(
    (bpm: number) => {
      const clamped = Math.max(40, Math.min(220, Math.round(bpm)));
      setMetroBpmState(clamped);
      metronomeEngine.configure(clamped, metroTimeSig, metroMuted);
    },
    [metroTimeSig, metroMuted]
  );

  const setMetroTimeSig = useCallback(
    (ts: TimeSignature) => {
      setMetroTimeSigState(ts);
      metronomeEngine.configure(metroBpm, ts, metroMuted);
    },
    [metroBpm, metroMuted]
  );

  const setMetroMuted = useCallback((muted: boolean) => {
    setMetroMutedState(muted);
    metronomeEngine.setMuted(muted);
  }, []);

  const toggleMetronome = useCallback(async () => {
    if (metroRunning) {
      metronomeEngine.stop();
      setMetroRunning(false);
      setActiveBeat(-1);
    } else {
      metronomeEngine.configure(metroBpm, metroTimeSig, metroMuted);
      await metronomeEngine.start();
      setMetroRunning(true);
    }
  }, [metroRunning, metroBpm, metroTimeSig, metroMuted]);

  const tapTempo = useCallback(() => {
    const now = performance.now();
    const history = tapTimesRef.current.filter((t) => now - t < 2500);
    history.push(now);
    tapTimesRef.current = history.slice(-5);

    if (history.length >= 2) {
      let totalInterval = 0;
      for (let i = 1; i < history.length; i++) {
        totalInterval += history[i] - history[i - 1];
      }
      const avgMs = totalInterval / (history.length - 1);
      const calculatedBpm = Math.round(60000 / avgMs);
      if (calculatedBpm >= 40 && calculatedBpm <= 220) {
        setMetroBpm(calculatedBpm);
      }
    }
  }, [setMetroBpm]);

  const startLiveMode = useCallback((eventId: string) => {
    audioStudyEngine.pause();
    setLiveEventId(eventId);
  }, []);

  const exitLiveMode = useCallback(() => {
    metronomeEngine.stop();
    setMetroRunning(false);
    setActiveBeat(-1);
    setLiveEventId(null);
  }, []);

  const value: AppContextValue = {
    activeTab,
    setActiveTab,
    activeProject,
    setActiveProject,
    selectedSongId,
    setSelectedSongId,
    selectedEventId,
    setSelectedEventId,
    publicDonationsMode,
    setPublicDonationsMode,
    users,
    currentUser,
    isDirector,
    isGeneralUser,
    canEditWorkspace,
    authModalOpen,
    authModalMode,
    authModalPrompt,
    openAuthModal,
    closeAuthModal,
    login,
    register,
    logout,
    switchUser,
    updateUserProfile,
    projects,
    addProject,
    deleteProject,
    songs,
    addSong,
    updateSong,
    deleteSong,
    addSongAttachment,
    removeSongAttachment,
    addSongAudioTrack,
    removeSongAudioTrack,
    events,
    addEvent,
    updateEvent,
    deleteEvent,
    setAttendanceStatus,
    equipmentNeeds,
    donations,
    addEquipmentNeed,
    updateEquipmentNeed,
    deleteEquipmentNeed,
    recordDonation,
    bcvRate,
    bcvLoading,
    bcvError,
    refreshBcvRate,
    setManualBcvRate,
    storeItems,
    storeMessages,
    commissions,
    addStoreItem,
    deleteStoreItem,
    addStoreMessage,
    completeStorePurchase,
    reportCommissionPayment,
    confirmCommissionPaid,
    audioState,
    activeAudioSong,
    activeAudioTrack,
    isAudioLoading,
    audioError,
    isPlayerExpanded,
    setIsPlayerExpanded,
    loadAudioTrack,
    loadCustomAudioBuffer,
    loadLocalAudioFileDirectly,
    exportCurrentAudioToMp3,
    exportSongTrackToMp3,
    toggleAudioPlay,
    seekAudio: (sec) => audioStudyEngine.seek(sec),
    setPitchSemitones: (st) => audioStudyEngine.setPitchSemitones(st),
    setAudioTempo: (tempo) => audioStudyEngine.setTempo(tempo),
    setAudioVolume: (vol) => audioStudyEngine.setVolume(vol),
    setLoopA: () => audioStudyEngine.setLoopPointA(),
    setLoopB: () => audioStudyEngine.setLoopPointB(),
    toggleLoopEnabled: () => audioStudyEngine.toggleLoopEnabled(),
    clearLoop: () => audioStudyEngine.clearLoop(),
    metroRunning,
    metroBpm,
    metroTimeSig,
    metroMuted,
    activeBeat,
    totalBeats,
    isBeatAccent,
    toggleMetronome,
    setMetroBpm,
    setMetroTimeSig,
    setMetroMuted,
    syncMetronomeToSong,
    tapTempo,
    liveEventId,
    startLiveMode,
    exitLiveMode,
    previewAttachment,
    openAttachment: (att) => setPreviewAttachment(att),
    closeAttachment: () => setPreviewAttachment(null),
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
};

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
