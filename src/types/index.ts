export type UserRole = 'director' | 'musician' | 'general';

export type ProjectId = string;

export interface ProjectMeta {
  id: ProjectId;
  name: string;
  shortName: string;
  subtitle: string;
  supportsDonations: boolean;
}

export const PROJECTS: ProjectMeta[] = [
  {
    id: 'church',
    name: 'Iglesia',
    shortName: 'Iglesia',
    subtitle: 'Servicios, ensayos de adoración y ministración',
    supportsDonations: true,
  },
  {
    id: 'secular',
    name: 'Agrupación — Secular',
    shortName: 'Secular',
    subtitle: 'Restaurantes, fiestas privadas, eventos y shows',
    supportsDonations: false,
  },
  {
    id: 'social',
    name: 'Agrupación — Labor Social',
    shortName: 'Labor Social',
    subtitle: 'Penales, geriátricos, hospitales y música en la calle',
    supportsDonations: true,
  },
];

export function getProjectMeta(id: ProjectId, projectList: ProjectMeta[] = PROJECTS): ProjectMeta {
  const found = projectList.find((p) => p.id === id) ?? PROJECTS.find((p) => p.id === id);
  if (found) return found;
  return {
    id,
    name: id === 'general' ? 'General' : 'Proyecto personal',
    shortName: id === 'general' ? 'General' : 'Personal',
    subtitle: 'Espacio personal de ensayos y repertorio',
    supportsDonations: false,
  };
}

export type Instrument =
  | 'Voz'
  | 'Guitarra'
  | 'Piano/Teclados'
  | 'Bajo'
  | 'Batería'
  | 'Vientos'
  | 'Sonido';

export const INSTRUMENTS: Instrument[] = [
  'Voz',
  'Guitarra',
  'Piano/Teclados',
  'Bajo',
  'Batería',
  'Vientos',
  'Sonido',
];

export type TimeSignature = '4/4' | '6/8' | '3/4' | '2/4';

export type SongTag =
  | 'Adoración'
  | 'Júbilo'
  | 'Ministración'
  | 'Santa Cena'
  | 'Bolero / Balada'
  | 'Pop / Rock'
  | 'Latino / Bailable'
  | 'Acústico'
  | 'Esperanza / Social';

export const SONG_TAGS: SongTag[] = [
  'Adoración',
  'Júbilo',
  'Ministración',
  'Santa Cena',
  'Bolero / Balada',
  'Pop / Rock',
  'Latino / Bailable',
  'Acústico',
  'Esperanza / Social',
];

export interface User {
  id: string;
  name: string;
  cedula?: string;
  phone?: string;
  email: string;
  role: UserRole;
  instrument: Instrument;
  initials: string;
  password?: string; // Local simulated auth only; replace with Firebase Auth UID in production
}

export type AttachmentType = 'pdf' | 'image' | 'link' | 'audio_link';

export interface SongAttachment {
  id: string;
  name: string;
  type: AttachmentType;
  /** Detected streaming platform label for audio_link (YouTube, Spotify, SoundCloud, etc.) */
  platform?: string;
  /** External URL, data URL, or blob reference ID in IndexedDB */
  url?: string;
  storageId?: string;
  mimeType?: string;
  addedAt: string;
}

export type DemoTrackVariant = 'original' | 'click' | 'piano' | 'vocal';

export interface SongAudioTrack {
  id: string;
  name: string;
  category: 'Referencia' | 'Secuencia/Click' | 'Guía Vocal' | 'Guía Instrumental';
  /** If true, synthesized on demand using Web Audio API matching the song's key & BPM */
  isDemoSynth?: boolean;
  demoVariant?: DemoTrackVariant;
  /** IndexedDB key for user-uploaded audio files */
  storageId?: string;
  mimeType?: string;
  durationSec?: number;
}

export type ChartDynamic = '' | 'pp' | 'p' | 'mp' | 'mf' | 'f' | 'ff';

export type ChartNavigation = '' | 'D.S. al Coda' | 'D.C. al Fine' | 'To Coda' | 'Fine';

export interface ChartMeasure {
  id: string;
  /** 1 to 4 chords within the measure (e.g. ["G"] or ["G", "D/F#"]) */
  chords: string[];
  /** Performance cue like "Break", "Tacet", "Fermata", "Rit.", "Hit" */
  cue?: string;
  /** First or second ending bracket */
  volta?: '1' | '2' | '';
}

export interface ChartSection {
  id: string;
  name: string;
  rehearsalMark: string;
  repeatCount: number;
  repeatBarlines: boolean;
  dynamic?: ChartDynamic;
  navigation?: ChartNavigation;
  bars: ChartMeasure[];
}

export interface AnalyzedSource {
  title: string;
  uri: string;
}

export interface Song {
  id: string;
  title: string;
  artist: string;
  genre?: string;
  projects: ProjectId[];
  originalKey: string;
  bpm: number;
  timeSignature: TimeSignature;
  tags: SongTag[];
  chordPro: string;
  /** Optional reference link (YouTube, Spotify, CifraClub, etc.) */
  sourceUrl?: string;
  /** Editable musical staff / lead sheet sections */
  chartSections?: ChartSection[];
  /** Chord progression used by the built-in backing-track demo synth */
  demoProgression?: string[];
  attachments: SongAttachment[];
  audioTracks: SongAudioTrack[];
  updatedAt: string;
}

export interface SetlistItem {
  id: string;
  songId: string;
  eventKey: string;
  notes?: string;
}

export type AttendanceStatus = 'confirmed' | 'declined' | 'pending';

export interface EventAssignment {
  userId: string;
  instrument: Instrument;
  status: AttendanceStatus;
}

export type EventCategory =
  | 'Ensayo'
  | 'Presentación'
  | 'Concierto'
  | 'Servicio'
  | 'Vigilia'
  | 'Restaurante'
  | 'Fiesta Privada'
  | 'Evento Corporativo'
  | 'Penal'
  | 'Geriátrico'
  | 'Hospital'
  | 'Calle / Comunitario';

export const DEFAULT_EVENT_CATEGORIES: EventCategory[] = [
  'Ensayo',
  'Presentación',
  'Concierto',
  'Servicio',
  'Restaurante',
  'Fiesta Privada',
  'Evento Corporativo',
  'Calle / Comunitario',
];

export const EVENT_CATEGORIES_BY_PROJECT: Record<string, EventCategory[]> = {
  church: ['Servicio', 'Ensayo', 'Vigilia'],
  secular: ['Restaurante', 'Fiesta Privada', 'Evento Corporativo', 'Ensayo', 'Concierto'],
  social: ['Penal', 'Geriátrico', 'Hospital', 'Calle / Comunitario', 'Ensayo'],
};

export function getEventCategoriesForProject(projectId: ProjectId): EventCategory[] {
  return EVENT_CATEGORIES_BY_PROJECT[projectId] ?? DEFAULT_EVENT_CATEGORIES;
}

export interface WorshipEvent {
  id: string;
  title: string;
  projectId: ProjectId;
  category: EventCategory;
  date: string; // YYYY-MM-DD
  time: string; // HH:mm
  location: string;
  generalNotes: string;
  setlist: SetlistItem[];
  assignments: EventAssignment[];
}

export interface PersonalWorkspace {
  projects: ProjectMeta[];
  songs: Song[];
  events: WorshipEvent[];
}

export type DonationProjectId = 'church' | 'social';

export type EquipmentUrgency = 'Urgente' | 'Prioritario' | 'En reparación' | 'Recuperado';

export interface EquipmentNeed {
  id: string;
  title: string;
  projectId: DonationProjectId;
  category: 'Instrumento' | 'Sonido / PA' | 'Cables y Accesorios' | 'Mantenimiento';
  conditionDescription: string;
  urgency: EquipmentUrgency;
  targetAmount: number;
  raisedAmount: number;
  photoUrl?: string;
  photoStorageId?: string;
  addedAt: string;
}

export interface DonationRecord {
  id: string;
  donorName: string;
  projectId: DonationProjectId;
  equipmentId?: string;
  equipmentTitle?: string;
  amount: number;
  method: 'Transferencia' | 'Pago Móvil / Nequi' | 'Zelle / PayPal' | 'Efectivo';
  message?: string;
  date: string;
}

export type StoreItemCondition =
  | 'Nuevo'
  | 'Usado — Como nuevo'
  | 'Usado — Buen estado'
  | 'Usado — Con detalles';

export const STORE_CONDITIONS: StoreItemCondition[] = [
  'Nuevo',
  'Usado — Como nuevo',
  'Usado — Buen estado',
  'Usado — Con detalles',
];

export type StoreCategory =
  | 'Instrumentos'
  | 'Audio y Sonido'
  | 'Accesorios Musicales'
  | 'Artículos Personales'
  | 'Tecnología';

export const STORE_CATEGORIES: StoreCategory[] = [
  'Instrumentos',
  'Audio y Sonido',
  'Accesorios Musicales',
  'Artículos Personales',
  'Tecnología',
];

export interface StoreItem {
  id: string;
  title: string;
  description: string;
  priceUsd: number;
  condition: StoreItemCondition;
  category: StoreCategory;
  sellerId: string;
  sellerName: string;
  sellerRole: UserRole;
  sellerContact: string;
  photoUrl?: string;
  photoStorageId?: string;
  photoUrls?: string[];
  photoStorageIds?: string[];
  /** White-background compliance score verified during upload (0-100) */
  whiteBgScore: number;
  status: 'available' | 'sold';
  createdAt: string;
  soldAt?: string;
  buyerId?: string;
  buyerName?: string;
}

export interface StoreMessage {
  id: string;
  itemId: string;
  senderId: string;
  senderName: string;
  senderRole: UserRole | 'security_assistant';
  text: string;
  createdAt: string;
}

export type CommissionStatus = 'pending' | 'reported' | 'paid';

export interface CommissionRecord {
  id: string;
  itemId: string;
  itemTitle: string;
  sellerId: string;
  sellerName: string;
  buyerName: string;
  saleAmountUsd: number;
  commissionRate: number; // 0.05 (5%)
  commissionUsd: number;
  bcvRateAtSale: number;
  soldAt: string; // ISO timestamp
  dueAt: string; // ISO timestamp (+24 hours)
  status: CommissionStatus;
  paymentMethod?: 'Pago Móvil' | 'Transferencia Bs.' | 'Zelle / Divisas' | 'Efectivo';
  paymentReference?: string;
  reportedAt?: string;
  paidAt?: string;
}

export interface BcvRateInfo {
  rate: number;
  updatedAt: string;
  source: string;
  isManualOverride?: boolean;
  stale?: boolean;
}

export type ActiveTab = 'dashboard' | 'songs' | 'events' | 'store' | 'donations' | 'team' | 'profile';
