import {
  CommissionRecord,
  DonationRecord,
  EquipmentNeed,
  Song,
  StoreItem,
  User,
  WorshipEvent,
} from '../types';
import { buildSampleChartSvgUrl } from '../utils/chartPreview';

export const SEED_USERS: User[] = [
  {
    id: 'user-director-1',
    name: 'David Morales',
    cedula: 'V-18.420.115',
    phone: '0414-512-8890',
    email: 'david@repertoriolive.app',
    role: 'director',
    instrument: 'Piano/Teclados',
    initials: 'DM',
    password: 'demo',
  },
  {
    id: 'user-mus-2',
    name: 'Sofía Herrera',
    cedula: 'V-22.310.482',
    phone: '0424-318-9940',
    email: 'sofia@repertoriolive.app',
    role: 'musician',
    instrument: 'Voz',
    initials: 'SH',
    password: 'demo',
  },
  {
    id: 'user-mus-3',
    name: 'Mateo Ríos',
    cedula: 'V-24.198.774',
    phone: '0412-640-1125',
    email: 'mateo@repertoriolive.app',
    role: 'musician',
    instrument: 'Guitarra',
    initials: 'MR',
    password: 'demo',
  },
  {
    id: 'user-mus-4',
    name: 'Lucas Paredes',
    cedula: 'V-21.905.331',
    phone: '0416-782-4410',
    email: 'lucas@repertoriolive.app',
    role: 'musician',
    instrument: 'Bajo',
    initials: 'LP',
    password: 'demo',
  },
  {
    id: 'user-mus-5',
    name: 'Andrés Vega',
    cedula: 'V-25.604.918',
    phone: '0414-902-3318',
    email: 'andres@repertoriolive.app',
    role: 'musician',
    instrument: 'Batería',
    initials: 'AV',
    password: 'demo',
  },
  {
    id: 'user-mus-6',
    name: 'Camila Duarte',
    cedula: 'V-23.440.209',
    phone: '0424-889-5521',
    email: 'camila@repertoriolive.app',
    role: 'musician',
    instrument: 'Sonido',
    initials: 'CD',
    password: 'demo',
  },
  {
    id: 'user-gen-7',
    name: 'Gabriel Mendoza',
    cedula: 'V-26.812.390',
    phone: '0412-715-2041',
    email: 'gabriel@cmusic.app',
    role: 'general',
    instrument: 'Guitarra',
    initials: 'GM',
    password: 'demo',
  },
  {
    id: 'user-gen-8',
    name: 'Valeria Rojas',
    cedula: 'V-27.145.602',
    phone: '0414-398-7745',
    email: 'valeria@cmusic.app',
    role: 'general',
    instrument: 'Voz',
    initials: 'VR',
    password: 'demo',
  },
];

export const SEED_SONGS: Song[] = [
  {
    id: 'song-way-maker',
    title: 'Way Maker (Aquí Estás)',
    artist: 'Sinach / Priscilla Bueno',
    projects: ['church', 'social'],
    originalKey: 'E',
    bpm: 68,
    timeSignature: '4/4',
    tags: ['Adoración', 'Ministración'],
    demoProgression: ['A', 'E', 'B', 'C#m7'],
    chordPro: `[Intro]
[A2]  [E]  [B]  [C#m7]

[Verso 1]
[A2]Aquí estás, te [E]vemos mover
[B]Te adoraré, [C#m7]te adoraré
[A2]Aquí estás, o[E]brando en mí
[B]Te adoraré, [C#m7]te adoraré

[Coro]
Milagroso, [A2]abres camino
Cumples pro[E]mesas, luz en ti[B]nieblas
Mi Dios, a[C#m7]sí eres Tú
Milagroso, [A2]abres camino
Cumples pro[E]mesas, luz en ti[B]nieblas
Mi Dios, a[C#m7]sí eres Tú

[Puente]
[A2]Aunque no pueda ver, estás obrando
[E]Aunque no pueda ver, estás obrando
[B]Siempre estás, siempre estás o[C#m7]brando
[A2]Siempre estás, siempre estás o[E]brando
# Subir dinámica gradualmente con guitarra y piano en el segundo ciclo`,
    attachments: [
      {
        id: 'att-wm-1',
        name: 'Way Maker — Mapa Armónico (E).svg',
        type: 'image',
        url: buildSampleChartSvgUrl({
          title: 'Way Maker (Aquí Estás)',
          artist: 'Sinach / Priscilla Bueno',
          keySignature: 'E',
          bpm: 68,
          timeSignature: '4/4',
          sections: [
            { name: 'Intro / Verso', bars: ['A2', 'E', 'B', 'C#m7'] },
            { name: 'Coro', bars: ['A2', 'E', 'B', 'C#m7', 'A2', 'E', 'B', 'C#m7'] },
            { name: 'Puente', bars: ['A2', 'E', 'B', 'C#m7'] },
          ],
        }),
        addedAt: '2026-11-18',
      },
    ],
    audioTracks: [
      {
        id: 'trk-wm-1',
        name: 'Canción Original (Pista Band Demo)',
        category: 'Referencia',
        isDemoSynth: true,
        demoVariant: 'original',
      },
      {
        id: 'trk-wm-2',
        name: 'Secuencia + Click 68 BPM',
        category: 'Secuencia/Click',
        isDemoSynth: true,
        demoVariant: 'click',
      },
      {
        id: 'trk-wm-3',
        name: 'Guía Piano / Pad',
        category: 'Guía Instrumental',
        isDemoSynth: true,
        demoVariant: 'piano',
      },
      {
        id: 'trk-wm-4',
        name: 'Guía Voz Soprano',
        category: 'Guía Vocal',
        isDemoSynth: true,
        demoVariant: 'vocal',
      },
    ],
    updatedAt: '2026-11-20',
  },
  {
    id: 'song-cuan-grande',
    title: 'Cuán Grande Es Dios',
    artist: 'Chris Tomlin / En Espíritu y en Verdad',
    projects: ['church'],
    originalKey: 'G',
    bpm: 76,
    timeSignature: '4/4',
    tags: ['Adoración', 'Ministración'],
    demoProgression: ['G', 'Em7', 'Cadd9', 'D'],
    chordPro: `[Intro]
[G]  [Em7]  [Cadd9]  [D]

[Verso 1]
El es[G]plendor de un Rey, ves[Em7]tido en majestad
La [Cadd9]tierra alegre está, la [D]tierra alegre está
Cubier[G]to está de luz, ven[Em7]ció la oscuridad
Y [Cadd9]tiembla a su voz, [D]tiembla a su voz

[Coro]
Cuán [G]grande es Dios, [D/F#]cántale
Cuán [Em7]grande es Dios, y [D]todos lo verán
Cuán [Cadd9]grande es [D]Dios, cuán [G]grande es Dios

[Puente]
Tu [G]nombre sobre todo es
Tu [Em7]eres digno de alabar
Y [Cadd9]mi ser dirá, cuán [D]grande es [G]Dios`,
    attachments: [
      {
        id: 'att-cg-1',
        name: 'Cuán Grande Es Dios — Cifrado Banda (G).svg',
        type: 'image',
        url: buildSampleChartSvgUrl({
          title: 'Cuán Grande Es Dios',
          artist: 'Chris Tomlin / En Espíritu y en Verdad',
          keySignature: 'G',
          bpm: 76,
          timeSignature: '4/4',
          sections: [
            { name: 'Verso', bars: ['G', 'G', 'Em7', 'Em7', 'Cadd9', 'Cadd9', 'D', 'D'] },
            { name: 'Coro', bars: ['G', 'D/F#', 'Em7', 'D', 'Cadd9', 'D', 'G', 'G'] },
            { name: 'Puente', bars: ['G', 'Em7', 'Cadd9', 'D'] },
          ],
        }),
        addedAt: '2026-11-16',
      },
    ],
    audioTracks: [
      {
        id: 'trk-cg-1',
        name: 'Referencia Completa (Band Demo)',
        category: 'Referencia',
        isDemoSynth: true,
        demoVariant: 'original',
      },
      {
        id: 'trk-cg-2',
        name: 'Secuencia + Click 76 BPM',
        category: 'Secuencia/Click',
        isDemoSynth: true,
        demoVariant: 'click',
      },
      {
        id: 'trk-cg-3',
        name: 'Guía Piano Acústico',
        category: 'Guía Instrumental',
        isDemoSynth: true,
        demoVariant: 'piano',
      },
    ],
    updatedAt: '2026-11-19',
  },
  {
    id: 'song-color-esperanza',
    title: 'Color Esperanza',
    artist: 'Diego Torres (Arreglo Acústico / Social)',
    projects: ['social', 'secular'],
    originalKey: 'G',
    bpm: 94,
    timeSignature: '4/4',
    tags: ['Esperanza / Social', 'Acústico', 'Pop / Rock'],
    demoProgression: ['G', 'D/F#', 'Em7', 'Cadd9'],
    chordPro: `[Intro]
[G]  [D/F#]  [Em7]  [Cadd9]

[Verso 1]
[G]Sé que hay en tus [D/F#]ojos con solo mi[Em7]rar
Que estas cansado de an[Cadd9]dar y de andar
Y cami[G]nar girando [D/F#]siempre en un lu[Em7]gar [D]

[Pre-Coro]
[Cadd9]Sé que las ven[D]tanas se pueden a[Bm7]brir
Cambiar el aire de[Em7]pende de ti
Te ayuda[Am7]rá, vale la [D]pena una vez más

[Coro]
[G]Saber que se [D/F#]puede, que[Em7]rer que se [Bm7]pueda
Qui[Cadd9]tarse los [G]miedos, sa[Am7]carlos a[D]fuera
Pin[G]tarse la [D/F#]cara co[Em7]lor espe[Bm7]ranza
Ten[Cadd9]tar al fu[G]turo con [Am7]el cora[D]zón
# Ideal para hospitales, penales y calle: invitar al público a acompañar con palmas`,
    attachments: [
      {
        id: 'att-ce-1',
        name: 'Color Esperanza — Chart Acústico (G).svg',
        type: 'image',
        url: buildSampleChartSvgUrl({
          title: 'Color Esperanza',
          artist: 'Arreglo Acústico / Labor Social',
          keySignature: 'G',
          bpm: 94,
          timeSignature: '4/4',
          sections: [
            { name: 'Verso', bars: ['G', 'D/F#', 'Em7', 'Cadd9'] },
            { name: 'Pre-Coro', bars: ['Cadd9', 'D', 'Bm7', 'Em7', 'Am7', 'D'] },
            { name: 'Coro', bars: ['G', 'D/F#', 'Em7', 'Bm7', 'Cadd9', 'G', 'Am7', 'D'] },
          ],
        }),
        addedAt: '2026-11-22',
      },
    ],
    audioTracks: [
      {
        id: 'trk-ce-1',
        name: 'Base Acústica Completa (Demo)',
        category: 'Referencia',
        isDemoSynth: true,
        demoVariant: 'original',
      },
      {
        id: 'trk-ce-2',
        name: 'Guía Click 94 BPM',
        category: 'Secuencia/Click',
        isDemoSynth: true,
        demoVariant: 'click',
      },
      {
        id: 'trk-ce-3',
        name: 'Guía Melodía Vocal',
        category: 'Guía Vocal',
        isDemoSynth: true,
        demoVariant: 'vocal',
      },
    ],
    updatedAt: '2026-11-22',
  },
  {
    id: 'song-besame-mucho',
    title: 'Bésame Mucho (Bolero / Lounge)',
    artist: 'Consuelo Velázquez (Versión Restaurante)',
    projects: ['secular', 'social'],
    originalKey: 'Dm',
    bpm: 84,
    timeSignature: '4/4',
    tags: ['Bolero / Balada', 'Acústico'],
    demoProgression: ['Dm7', 'Gm7', 'A7', 'Dm7'],
    chordPro: `[Intro]
[Dm7]  [Gm7]  [A7]  [Dm7]

[Verso 1]
[Dm7]Bésame, bésame [Gm7]mucho
[A7]Como si fuera esta noche la última [Dm7]vez [D7]
[Gm7]Bésame, bésame [Dm7]mucho
Que tengo [A7]miedo a perderte, perderte des[Dm7]pués

[Puente]
[Gm7]Quiero tenerte muy [Dm7]cerca
Mi[A7]rarme en tus ojos, verte junto a [Dm7]mí [D7]
[Gm7]Piensa que tal vez ma[Dm7]ñana
Yo ya estaré [E7]lejos, muy lejos de [A7]ti
# Solo de guitarra o piano de 8 compases sobre progresión del verso en cenas y geriátricos`,
    attachments: [
      {
        id: 'att-bm-1',
        name: 'Bésame Mucho — Armonía Bolero (Dm).svg',
        type: 'image',
        url: buildSampleChartSvgUrl({
          title: 'Bésame Mucho',
          artist: 'Arreglo Lounge / Geriátricos y Restaurantes',
          keySignature: 'Dm',
          bpm: 84,
          timeSignature: '4/4',
          sections: [
            { name: 'Intro / A', bars: ['Dm7', 'Dm7', 'Gm7', 'Gm7', 'A7', 'A7', 'Dm7', 'D7'] },
            { name: 'Puente B', bars: ['Gm7', 'Dm7', 'A7', 'Dm7', 'Gm7', 'Dm7', 'E7', 'A7'] },
          ],
        }),
        addedAt: '2026-11-23',
      },
    ],
    audioTracks: [
      {
        id: 'trk-bm-1',
        name: 'Base Bolero Lounge (Demo)',
        category: 'Referencia',
        isDemoSynth: true,
        demoVariant: 'original',
      },
      {
        id: 'trk-bm-2',
        name: 'Guía Piano Bolero',
        category: 'Guía Instrumental',
        isDemoSynth: true,
        demoVariant: 'piano',
      },
    ],
    updatedAt: '2026-11-23',
  },
  {
    id: 'song-la-flaca',
    title: 'La Flaca (Show en Vivo)',
    artist: 'Jarabe de Palo',
    projects: ['secular'],
    originalKey: 'Am',
    bpm: 108,
    timeSignature: '4/4',
    tags: ['Latino / Bailable', 'Pop / Rock'],
    demoProgression: ['Am7', 'E7', 'F', 'C'],
    chordPro: `[Intro]
[Am7]  [E7]  [Am7]  [E7]

[Verso 1]
En la [Am7]vida conocí mujer i[E7]gual a la flaca
Co[Am7]ral negro de la Habana, tremen[E7]dísima mulata
Cien li[F]bras de piel y hueso, cua[C]renta kilos de salsa
Y en la [E7]cara dos soles que sin palabras [Am7]hablan [E7]

[Coro]
Por un [F]beso de la flaca da[C]ría lo que fuera
Por un [E7]beso de ella aunque solo uno [Am7]fuera
Por un [F]beso de la flaca da[C]ría lo que fuera
Por un [E7]beso de ella aunque solo uno [Am7]fuera
# Corte seco de banda antes del último coro para animar fiestas privadas y restaurantes`,
    attachments: [],
    audioTracks: [
      {
        id: 'trk-lf-1',
        name: 'Groove Latino 108 BPM (Demo)',
        category: 'Referencia',
        isDemoSynth: true,
        demoVariant: 'original',
      },
      {
        id: 'trk-lf-2',
        name: 'Secuencia + Click 108 BPM',
        category: 'Secuencia/Click',
        isDemoSynth: true,
        demoVariant: 'click',
      },
    ],
    updatedAt: '2026-11-23',
  },
  {
    id: 'song-bueno-es-dios',
    title: 'Bueno Es Dios (Goodness of God)',
    artist: 'Bethel Music / Generación 12',
    projects: ['church', 'social'],
    originalKey: 'A',
    bpm: 63,
    timeSignature: '4/4',
    tags: ['Adoración', 'Santa Cena', 'Esperanza / Social'],
    demoProgression: ['A', 'D', 'E', 'F#m7'],
    chordPro: `[Intro]
[A]  [D]  [A]  [D]

[Verso 1]
Te a[A]mo Dios, tu a[D]mor nunca me [A]falla
Mi exis[E/G#]tir en [F#m7]tus manos es[D]tá [E]
Desde el mo[F#m7]mento que des[D]pierto
Hasta el a[A]noche[E/G#]cer [F#m7]
Yo canta[D]ré de la bon[E]dad de [A]Dios

[Coro]
En mi [D]vida has sido [A]bueno
En mi [D]vida has sido [A]tan, tan [E]fiel
Con mi [D]ser, con cada a[A]liento [E/G#] [F#m7]
Yo canta[D]ré de la bon[E]dad de [A]Dios

[Puente]
[A/C#]Tu fidelidad sigue [D]persiguiéndome
[E]Tu fidelidad sigue [A]persiguiéndome
[A/C#]Todo lo que soy te lo en[D]trego hoy
A [E]Ti me rendi[F#m7]ré`,
    attachments: [],
    audioTracks: [
      {
        id: 'trk-bd-1',
        name: 'Canción Original (Band Demo)',
        category: 'Referencia',
        isDemoSynth: true,
        demoVariant: 'original',
      },
      {
        id: 'trk-bd-2',
        name: 'Click + Secuencia 63 BPM',
        category: 'Secuencia/Click',
        isDemoSynth: true,
        demoVariant: 'click',
      },
    ],
    updatedAt: '2026-11-21',
  },
];

export const SEED_EVENTS: WorshipEvent[] = [
  {
    id: 'evt-sunday-morning',
    title: 'Servicio Dominical — Mañana',
    projectId: 'church',
    category: 'Servicio',
    date: '2026-11-29',
    time: '10:00',
    location: 'Auditorio Principal — Iglesia',
    generalNotes:
      'Llegar 08:30 para prueba de sonido. Ensayar transición suave en Pad de G a D entre canción 1 y 2 sin corte de batería.',
    setlist: [
      {
        id: 'set-c1',
        songId: 'song-cuan-grande',
        eventKey: 'G',
        notes: 'Mantener Pad en G al cerrar para conectar suavemente.',
      },
      {
        id: 'set-c2',
        songId: 'song-way-maker',
        eventKey: 'D',
        notes: 'Bajado -2 semitonos (de E a D) para voz principal de Sofía.',
      },
      {
        id: 'set-c3',
        songId: 'song-bueno-es-dios',
        eventKey: 'G',
        notes: 'Ministración y Santa Cena. Piano y voz solos en Verso 1.',
      },
    ],
    assignments: [
      { userId: 'user-director-1', instrument: 'Piano/Teclados', status: 'confirmed' },
      { userId: 'user-mus-2', instrument: 'Voz', status: 'confirmed' },
      { userId: 'user-mus-3', instrument: 'Guitarra', status: 'confirmed' },
      { userId: 'user-mus-4', instrument: 'Bajo', status: 'pending' },
      { userId: 'user-mus-5', instrument: 'Batería', status: 'confirmed' },
      { userId: 'user-mus-6', instrument: 'Sonido', status: 'confirmed' },
    ],
  },
  {
    id: 'evt-secular-restaurant',
    title: 'Noche Acústica — Restaurante La Terraza',
    projectId: 'secular',
    category: 'Restaurante',
    date: '2026-11-28',
    time: '20:30',
    location: 'Restaurante La Terraza, Zona Norte',
    generalNotes:
      'Formato trío/cuarteto semiacústico (volumen controlado para cena). Dos bloques de 45 min. Vestimenta formal casual negra.',
    setlist: [
      {
        id: 'set-s1',
        songId: 'song-besame-mucho',
        eventKey: 'Dm',
        notes: 'Abrir primer bloque con bolero suave.',
      },
      {
        id: 'set-s2',
        songId: 'song-color-esperanza',
        eventKey: 'G',
        notes: 'Subir energía hacia el cierre del primer set.',
      },
      {
        id: 'set-s3',
        songId: 'song-la-flaca',
        eventKey: 'Am',
        notes: 'Segundo set animado; solo extendido de guitarra.',
      },
    ],
    assignments: [
      { userId: 'user-director-1', instrument: 'Piano/Teclados', status: 'confirmed' },
      { userId: 'user-mus-2', instrument: 'Voz', status: 'confirmed' },
      { userId: 'user-mus-3', instrument: 'Guitarra', status: 'confirmed' },
      { userId: 'user-mus-4', instrument: 'Bajo', status: 'confirmed' },
    ],
  },
  {
    id: 'evt-social-geriatrico',
    title: 'Tarde Musical — Hogar Geriátrico San Rafael',
    projectId: 'social',
    category: 'Geriátrico',
    date: '2026-11-27',
    time: '15:30',
    location: 'Hogar Geriátrico San Rafael · Patio Jardín',
    generalNotes:
      'Llevar cabina portátil y guitarra electroacústica revisada. Repertorio cálido de boleros y canciones de esperanza para compartir con los abuelos.',
    setlist: [
      {
        id: 'set-so1',
        songId: 'song-besame-mucho',
        eventKey: 'Dm',
        notes: 'Bolero clásico para iniciar interacción con los residentes.',
      },
      {
        id: 'set-so2',
        songId: 'song-color-esperanza',
        eventKey: 'G',
        notes: 'Cantar despacio y motivar palmas.',
      },
      {
        id: 'set-so3',
        songId: 'song-bueno-es-dios',
        eventKey: 'G',
        notes: 'Cierre de paz y acompañamiento.',
      },
    ],
    assignments: [
      { userId: 'user-director-1', instrument: 'Piano/Teclados', status: 'confirmed' },
      { userId: 'user-mus-2', instrument: 'Voz', status: 'confirmed' },
      { userId: 'user-mus-3', instrument: 'Guitarra', status: 'pending' },
    ],
  },
  {
    id: 'evt-social-penal',
    title: 'Jornada de Esperanza — Centro Penitenciario',
    projectId: 'social',
    category: 'Penal',
    date: '2026-12-05',
    time: '09:30',
    location: 'Centro Penitenciario Regional · Pabellón B',
    generalNotes:
      'Ingreso de equipos autorizado a las 08:45 con documento de identidad. Confirmar cables XLR de repuesto y batería cargada de cabina portátil.',
    setlist: [
      {
        id: 'set-p1',
        songId: 'song-color-esperanza',
        eventKey: 'G',
        notes: 'Entrada cercana y participativa.',
      },
      {
        id: 'set-p2',
        songId: 'song-way-maker',
        eventKey: 'D',
        notes: 'Momento central de reflexión y oración.',
      },
    ],
    assignments: [
      { userId: 'user-director-1', instrument: 'Piano/Teclados', status: 'confirmed' },
      { userId: 'user-mus-2', instrument: 'Voz', status: 'confirmed' },
      { userId: 'user-mus-3', instrument: 'Guitarra', status: 'confirmed' },
      { userId: 'user-mus-6', instrument: 'Sonido', status: 'confirmed' },
    ],
  },
];

export const SEED_EQUIPMENT_NEEDS: EquipmentNeed[] = [
  {
    id: 'eq-keyboard-1',
    title: 'Teclado de Escenario 88 Teclas (Reparación de Salida y Teclas)',
    projectId: 'church',
    category: 'Instrumento',
    conditionDescription:
      'El conector de salida principal de 1/4" presenta falso contacto y ruidos durante los servicios dominicales, el cable del pedal sustain está empalmado con cinta y 4 teclas centrales perdieron sensibilidad. Necesita servicio técnico de placa, cambio de gomas de contacto y cableado nuevo.',
    urgency: 'Urgente',
    targetAmount: 320,
    raisedAmount: 145,
    photoUrl: '/src/assets/images/damaged_keyboard_repair_1795530812874.jpg',
    addedAt: '2026-11-18',
  },
  {
    id: 'eq-pa-speaker-2',
    title: 'Cabina Portátil de Sonido, Micrófono y Kit de Cables XLR',
    projectId: 'social',
    category: 'Sonido / PA',
    conditionDescription:
      'Usada cada semana en visitas a penales, hospitales, geriátricos y presentaciones en la calle. La rejilla frontal está abollada, el parlante distorsiona en frecuencias medias y los cables XLR presentan cortes internos. Se requiere reconado/mantenimiento y 3 cables nuevos reforzados.',
    urgency: 'Urgente',
    targetAmount: 260,
    raisedAmount: 120,
    photoUrl: '/src/assets/images/damaged_pa_speaker_1795530811369.jpg',
    addedAt: '2026-11-20',
  },
  {
    id: 'eq-guitar-3',
    title: 'Guitarra Electroacústica (Preamplificador y Calibración)',
    projectId: 'social',
    category: 'Instrumento',
    conditionDescription:
      'Instrumento principal para jornadas acústicas en geriátricos, hospitales y calle. El módulo preamplificador lateral está desprendido, el jack de salida genera zumbido y requiere cambio de clavijero, nivelación de trastes y encordado nuevo.',
    urgency: 'Prioritario',
    targetAmount: 180,
    raisedAmount: 95,
    photoUrl: '/src/assets/images/damaged_acoustic_guitar_1795530812868.jpg',
    addedAt: '2026-11-21',
  },
];

export const SEED_DONATIONS: DonationRecord[] = [
  {
    id: 'don-1',
    donorName: 'Familia Rojas',
    projectId: 'church',
    equipmentId: 'eq-keyboard-1',
    equipmentTitle: 'Teclado de Escenario 88 Teclas (Reparación de Salida y Teclas)',
    amount: 80,
    method: 'Transferencia',
    message: 'Con alegría para arreglar el piano de la iglesia. ¡Gracias por su servicio!',
    date: '2026-11-22',
  },
  {
    id: 'don-2',
    donorName: 'Carlos Méndez',
    projectId: 'social',
    equipmentId: 'eq-pa-speaker-2',
    equipmentTitle: 'Cabina Portátil de Sonido, Micrófono y Kit de Cables XLR',
    amount: 70,
    method: 'Pago Móvil / Nequi',
    message: 'Para que la música siga llegando a los hospitales y penales.',
    date: '2026-11-21',
  },
  {
    id: 'don-3',
    donorName: 'Anónimo',
    projectId: 'social',
    equipmentId: 'eq-guitar-3',
    equipmentTitle: 'Guitarra Electroacústica (Preamplificador y Calibración)',
    amount: 50,
    method: 'Efectivo',
    message: 'Bendiciones al equipo en las visitas a los geriátricos.',
    date: '2026-11-19',
  },
];

const NOW_MS = Date.now();
const HOURS_MS = 60 * 60 * 1000;

export const SEED_STORE_ITEMS: StoreItem[] = [
  {
    id: 'item-guitar-1',
    title: 'Guitarra Electroacústica Tapa de Abeto con Preamp Integrado',
    description:
      'Artículo personal del administrador. Guitarra electroacústica recién calibrada con cuerdas calibre 0.11, afinador incorporado y sonido cálido ideal para ensayos, iglesia o presentaciones en vivo.',
    priceUsd: 240,
    condition: 'Usado — Como nuevo',
    category: 'Instrumentos',
    sellerId: 'user-director-1',
    sellerName: 'David Morales (Admin)',
    sellerRole: 'director',
    sellerContact: '+58 412-555-0190',
    photoUrl: '/src/assets/images/store_guitar_white_1796674766550.jpg',
    whiteBgScore: 97,
    status: 'available',
    createdAt: new Date(NOW_MS - 48 * HOURS_MS).toISOString().slice(0, 10),
  },
  {
    id: 'item-mic-2',
    title: 'Micrófono Condensador de Estudio con Suspensión Anti-Shock',
    description:
      'Artículo personal del administrador. Micrófono de diafragma grande con montura elástica profesional, excelente respuesta vocal para grabaciones, podcast o coros.',
    priceUsd: 135,
    condition: 'Nuevo',
    category: 'Audio y Sonido',
    sellerId: 'user-director-1',
    sellerName: 'David Morales (Admin)',
    sellerRole: 'director',
    sellerContact: '+58 412-555-0190',
    photoUrl: '/src/assets/images/store_mic_white_1796674766685.jpg',
    whiteBgScore: 98,
    status: 'available',
    createdAt: new Date(NOW_MS - 36 * HOURS_MS).toISOString().slice(0, 10),
  },
  {
    id: 'item-kbd-3',
    title: 'Controlador MIDI / Sintetizador 61 Teclas con Pads RGB y Faders',
    description:
      'Publicado por integrante de la comunidad. Teclado controlador USB/MIDI con 16 pads sensibles a la velocidad, 8 faders asignables y ruedas de pitch/modulación en perfecto estado.',
    priceUsd: 210,
    condition: 'Usado — Como nuevo',
    category: 'Instrumentos',
    sellerId: 'user-gen-7',
    sellerName: 'Gabriel Mendoza',
    sellerRole: 'general',
    sellerContact: '+58 414-555-0244',
    photoUrl: '/src/assets/images/store_keyboard_white_1796674766694.jpg',
    whiteBgScore: 99,
    status: 'available',
    createdAt: new Date(NOW_MS - 20 * HOURS_MS).toISOString().slice(0, 10),
  },
  {
    id: 'item-hp-4',
    title: 'Audífonos Monitores de Estudio Cerrados Alta Fidelidad',
    description:
      'Audífonos nuevos en su empaque, aislamiento acústico ideal para monitoreo en vivo, mezcla de secuencias y estudio de pistas con precisión en graves y medios.',
    priceUsd: 78,
    condition: 'Nuevo',
    category: 'Audio y Sonido',
    sellerId: 'user-mus-3',
    sellerName: 'Mateo Ríos',
    sellerRole: 'musician',
    sellerContact: '+58 424-555-0311',
    photoUrl: '/src/assets/images/store_headphones_white_1796674767346.jpg',
    whiteBgScore: 98,
    status: 'available',
    createdAt: new Date(NOW_MS - 14 * HOURS_MS).toISOString().slice(0, 10),
  },
  {
    id: 'item-sold-5',
    title: 'Pedal Overdrive Analógico para Guitarra Eléctrica',
    description: 'Vendido recientemente dentro de CMUSIC.',
    priceUsd: 80,
    condition: 'Usado — Buen estado',
    category: 'Accesorios Musicales',
    sellerId: 'user-mus-3',
    sellerName: 'Mateo Ríos',
    sellerRole: 'musician',
    sellerContact: '+58 424-555-0311',
    photoUrl: '/src/assets/images/store_guitar_white_1796674766550.jpg',
    whiteBgScore: 96,
    status: 'sold',
    createdAt: new Date(NOW_MS - 72 * HOURS_MS).toISOString().slice(0, 10),
    soldAt: new Date(NOW_MS - 6 * HOURS_MS).toISOString(),
    buyerId: 'user-gen-7',
    buyerName: 'Gabriel Mendoza',
  },
  {
    id: 'item-sold-6',
    title: 'Micrófono Dinámico Vocal Cardioide con Estuche',
    description: 'Vendido por Valeria Rojas hace más de 24 horas (comisión vencida para demostración de bloqueo).',
    priceUsd: 100,
    condition: 'Usado — Como nuevo',
    category: 'Audio y Sonido',
    sellerId: 'user-gen-8',
    sellerName: 'Valeria Rojas',
    sellerRole: 'general',
    sellerContact: '+58 416-555-0482',
    photoUrl: '/src/assets/images/store_mic_white_1796674766685.jpg',
    whiteBgScore: 97,
    status: 'sold',
    createdAt: new Date(NOW_MS - 96 * HOURS_MS).toISOString().slice(0, 10),
    soldAt: new Date(NOW_MS - 27 * HOURS_MS).toISOString(),
    buyerId: 'user-mus-2',
    buyerName: 'Sofía Herrera',
  },
];

export const SEED_COMMISSIONS: CommissionRecord[] = [
  {
    id: 'comm-seed-1',
    itemId: 'item-sold-5',
    itemTitle: 'Pedal Overdrive Analógico para Guitarra Eléctrica',
    sellerId: 'user-mus-3',
    sellerName: 'Mateo Ríos',
    buyerName: 'Gabriel Mendoza',
    saleAmountUsd: 80,
    commissionRate: 0.05,
    commissionUsd: 4,
    bcvRateAtSale: 936.3518,
    soldAt: new Date(NOW_MS - 6 * HOURS_MS).toISOString(),
    dueAt: new Date(NOW_MS + 18 * HOURS_MS).toISOString(),
    status: 'pending',
  },
  {
    id: 'comm-seed-2',
    itemId: 'item-sold-6',
    itemTitle: 'Micrófono Dinámico Vocal Cardioide con Estuche',
    sellerId: 'user-gen-8',
    sellerName: 'Valeria Rojas',
    buyerName: 'Sofía Herrera',
    saleAmountUsd: 100,
    commissionRate: 0.05,
    commissionUsd: 5,
    bcvRateAtSale: 936.3518,
    soldAt: new Date(NOW_MS - 27 * HOURS_MS).toISOString(),
    dueAt: new Date(NOW_MS - 3 * HOURS_MS).toISOString(),
    status: 'pending',
  },
];
