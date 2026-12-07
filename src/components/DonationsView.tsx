import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  Check,
  CheckCircle2,
  Eye,
  HeartHandshake,
  Pencil,
  Plus,
  Share2,
  Trash2,
  Wrench,
  X,
  ZoomIn,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  DonationProjectId,
  DonationRecord,
  EquipmentNeed,
  EquipmentUrgency,
} from '../types';
import { getFileBlob } from '../utils/fileStorage';

const EquipmentPhoto: React.FC<{
  item: EquipmentNeed;
  onZoom: (resolvedSrc: string) => void;
}> = ({ item, onZoom }) => {
  const [src, setSrc] = useState<string | null>(item.photoUrl ?? null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
    if (item.photoUrl) {
      setSrc(item.photoUrl);
      return;
    }
    if (!item.photoStorageId) {
      setSrc(null);
      return;
    }

    let objectUrl: string | null = null;
    let active = true;

    getFileBlob(item.photoStorageId)
      .then((blob) => {
        if (blob && active) {
          objectUrl = URL.createObjectURL(blob);
          setSrc(objectUrl);
        }
      })
      .catch(() => {
        if (active) setFailed(true);
      });

    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [item.photoUrl, item.photoStorageId]);

  if (!src || failed) {
    return (
      <div className="flex aspect-[4/3] w-full flex-col items-center justify-center gap-2 bg-zinc-950 text-zinc-500">
        <Wrench className="h-7 w-7 text-zinc-600" />
        <span className="text-xs text-zinc-500">{item.category}</span>
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={() => onZoom(src)}
      className="group relative block aspect-[4/3] w-full overflow-hidden bg-zinc-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
      title="Ampliar fotografía del equipo"
    >
      <img
        src={src}
        alt={item.title}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
      />
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent" />
      <span className="pointer-events-none absolute right-2.5 bottom-2.5 flex h-8 w-8 items-center justify-center rounded-lg bg-black/70 text-zinc-200 opacity-0 backdrop-blur-sm transition-opacity group-hover:opacity-100">
        <ZoomIn className="w-4 h-4" />
      </span>
    </button>
  );
};

interface EquipmentModalProps {
  initialItem?: EquipmentNeed | null;
  defaultProject: DonationProjectId;
  onClose: () => void;
  onSave: (data: {
    title: string;
    projectId: DonationProjectId;
    category: EquipmentNeed['category'];
    conditionDescription: string;
    urgency: EquipmentUrgency;
    targetAmount: number;
    raisedAmount: number;
    photoFile?: File;
  }) => Promise<void>;
}

const EquipmentEditorModal: React.FC<EquipmentModalProps> = ({
  initialItem,
  defaultProject,
  onClose,
  onSave,
}) => {
  const [title, setTitle] = useState(initialItem?.title ?? '');
  const [projectId, setProjectId] = useState<DonationProjectId>(
    initialItem?.projectId ?? defaultProject
  );
  const [category, setCategory] = useState<EquipmentNeed['category']>(
    initialItem?.category ?? 'Instrumento'
  );
  const [urgency, setUrgency] = useState<EquipmentUrgency>(initialItem?.urgency ?? 'Urgente');
  const [conditionDescription, setConditionDescription] = useState(
    initialItem?.conditionDescription ?? ''
  );
  const [targetAmount, setTargetAmount] = useState(initialItem?.targetAmount ?? 150);
  const [raisedAmount, setRaisedAmount] = useState(initialItem?.raisedAmount ?? 0);
  const [photoFile, setPhotoFile] = useState<File | undefined>(undefined);
  const [previewUrl, setPreviewUrl] = useState<string | null>(initialItem?.photoUrl ?? null);
  const [saving, setSaving] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    return () => {
      if (previewUrl && previewUrl.startsWith('blob:')) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  const handlePhotoSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (previewUrl && previewUrl.startsWith('blob:')) {
      URL.revokeObjectURL(previewUrl);
    }
    setPhotoFile(file);
    setPreviewUrl(URL.createObjectURL(file));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !conditionDescription.trim()) return;
    setSaving(true);
    try {
      await onSave({
        title: title.trim(),
        projectId,
        category,
        urgency,
        conditionDescription: conditionDescription.trim(),
        targetAmount: Math.max(10, Number(targetAmount) || 100),
        raisedAmount: Math.max(0, Number(raisedAmount) || 0),
        photoFile,
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col rounded-2xl border border-zinc-800 bg-[#18181b] shadow-2xl">
        <div className="flex items-center justify-between border-b border-zinc-800 px-5 py-4">
          <h2 className="text-base font-semibold text-white">
            {initialItem
              ? 'Editar Equipo / Instrumento'
              : 'Publicar Equipo o Instrumento en Mal Estado'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-zinc-400 hover:bg-zinc-800 hover:text-white"
            aria-label="Cerrar"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 space-y-4">
          {/* Photo Uploader */}
          <div>
            <label className="block text-xs font-medium text-zinc-300 mb-2">
              Fotografía real del daño o desgaste
            </label>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handlePhotoSelect}
              className="hidden"
            />
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <div className="aspect-[4/3] w-full sm:w-48 shrink-0 overflow-hidden rounded-xl border border-zinc-800 bg-[#09090b] flex items-center justify-center">
                {previewUrl ? (
                  <img
                    src={previewUrl}
                    alt="Vista previa"
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <Camera className="h-6 w-6 text-zinc-600" />
                )}
              </div>
              <div className="space-y-2">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="flex h-10 items-center gap-2 rounded-lg border border-zinc-700 bg-[#09090b] px-4 text-xs font-medium text-zinc-200 hover:border-blue-500/60 hover:text-white transition"
                >
                  <Camera className="w-4 h-4 text-blue-400" />
                  <span>{previewUrl ? 'Cambiar foto' : 'Subir foto desde dispositivo'}</span>
                </button>
                <p className="text-xs text-zinc-500">
                  Muestra claramente el estado del instrumento o equipo para que los donantes vean la necesidad real.
                </p>
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-300 mb-1.5">
              Nombre del equipo o instrumento
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ej. Consola de 8 canales — Falla de canales 3 y 4"
              className="w-full h-10 rounded-lg border border-zinc-800 bg-[#09090b] px-3 text-sm text-white focus:border-blue-500 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                Área / Proyecto
              </label>
              <select
                value={projectId}
                onChange={(e) => setProjectId(e.target.value as DonationProjectId)}
                className="w-full h-10 rounded-lg border border-zinc-800 bg-[#09090b] px-3 text-sm text-white focus:border-blue-500 focus:outline-none"
              >
                <option value="church">Iglesia</option>
                <option value="social">Labor Social (Penales / Hospitales / Calle)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1.5">Categoría</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as EquipmentNeed['category'])}
                className="w-full h-10 rounded-lg border border-zinc-800 bg-[#09090b] px-3 text-sm text-white focus:border-blue-500 focus:outline-none"
              >
                <option value="Instrumento">Instrumento</option>
                <option value="Sonido / PA">Sonido / PA</option>
                <option value="Cables y Accesorios">Cables y Accesorios</option>
                <option value="Mantenimiento">Mantenimiento</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1.5">Estado</label>
              <select
                value={urgency}
                onChange={(e) => setUrgency(e.target.value as EquipmentUrgency)}
                className="w-full h-10 rounded-lg border border-zinc-800 bg-[#09090b] px-3 text-sm text-white focus:border-blue-500 focus:outline-none"
              >
                <option value="Urgente">Urgente</option>
                <option value="Prioritario">Prioritario</option>
                <option value="En reparación">En reparación</option>
                <option value="Recuperado">Recuperado</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-300 mb-1.5">
              Descripción del daño y reparación necesaria
            </label>
            <textarea
              rows={4}
              required
              value={conditionDescription}
              onChange={(e) => setConditionDescription(e.target.value)}
              placeholder="Detalla qué falla presenta, dónde se utiliza y qué repuesto o reparación necesita..."
              className="w-full rounded-xl border border-zinc-800 bg-[#09090b] p-3 text-sm text-white focus:border-blue-500 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                Costo estimado (USD)
              </label>
              <input
                type="number"
                min={10}
                required
                value={targetAmount}
                onChange={(e) => setTargetAmount(Number(e.target.value))}
                className="w-full h-10 rounded-lg border border-zinc-800 bg-[#09090b] px-3 font-mono text-sm tabular-nums text-white focus:border-blue-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                Recaudado actual (USD)
              </label>
              <input
                type="number"
                min={0}
                value={raisedAmount}
                onChange={(e) => setRaisedAmount(Number(e.target.value))}
                className="w-full h-10 rounded-lg border border-zinc-800 bg-[#09090b] px-3 font-mono text-sm tabular-nums text-white focus:border-blue-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2.5 border-t border-zinc-800 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="h-10 rounded-lg border border-zinc-800 px-4 text-xs font-medium text-zinc-300 hover:bg-zinc-800"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="h-10 rounded-lg bg-blue-600 px-5 text-xs font-semibold text-white hover:bg-blue-500 disabled:opacity-50"
            >
              {saving ? 'Guardando...' : initialItem ? 'Guardar cambios' : 'Publicar equipo'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export const DonationsView: React.FC = () => {
  const {
    activeProject,
    isDirector,
    equipmentNeeds,
    donations,
    addEquipmentNeed,
    updateEquipmentNeed,
    deleteEquipmentNeed,
    recordDonation,
    publicDonationsMode,
    setPublicDonationsMode,
    openAttachment,
  } = useApp();

  const initialCauseFilter: 'all' | DonationProjectId =
    activeProject === 'church' || activeProject === 'social' ? activeProject : 'all';

  const [causeFilter, setCauseFilter] = useState<'all' | DonationProjectId>(initialCauseFilter);
  const [showEditor, setShowEditor] = useState(false);
  const [editingItem, setEditingItem] = useState<EquipmentNeed | null>(null);

  // Donation Modal State
  const [showDonateModal, setShowDonateModal] = useState(false);
  const [donateProject, setDonateProject] = useState<DonationProjectId>('church');
  const [donateEquipmentId, setDonateEquipmentId] = useState<string>('');
  const [donateAmount, setDonateAmount] = useState<number>(25);
  const [donorName, setDonorName] = useState('');
  const [donateMethod, setDonateMethod] = useState<DonationRecord['method']>('Transferencia');
  const [donateMessage, setDonateMessage] = useState('');
  const [donationSuccess, setDonationSuccess] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);

  useEffect(() => {
    if (activeProject === 'church' || activeProject === 'social') {
      setCauseFilter(activeProject);
    }
  }, [activeProject]);

  const visibleEquipment = useMemo(() => {
    if (causeFilter === 'all') return equipmentNeeds;
    return equipmentNeeds.filter((item) => item.projectId === causeFilter);
  }, [equipmentNeeds, causeFilter]);

  const visibleDonations = useMemo(() => {
    if (causeFilter === 'all') return donations;
    return donations.filter((d) => d.projectId === causeFilter);
  }, [donations, causeFilter]);

  const totalTarget = visibleEquipment.reduce((sum, e) => sum + e.targetAmount, 0);
  const totalRaised = visibleEquipment.reduce((sum, e) => sum + e.raisedAmount, 0);
  const overallPct = totalTarget > 0 ? Math.min(100, Math.round((totalRaised / totalTarget) * 100)) : 0;

  const canManage = isDirector && !publicDonationsMode;

  const openDonateFor = (project: DonationProjectId, equipmentId = '') => {
    setDonateProject(project);
    setDonateEquipmentId(equipmentId);
    setDonateAmount(25);
    setDonorName('');
    setDonateMessage('');
    setDonationSuccess(null);
    setShowDonateModal(true);
  };

  const handleDonateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!donateAmount || donateAmount <= 0) return;
    const saved = recordDonation({
      donorName,
      projectId: donateProject,
      equipmentId: donateEquipmentId || undefined,
      amount: donateAmount,
      method: donateMethod,
      message: donateMessage,
    });
    setDonationSuccess(
      `¡Gracias ${saved.donorName}! Tu aporte de $${saved.amount} USD ha sido registrado con transparencia.`
    );
  };

  const handleSharePublicView = async () => {
    try {
      const shareUrl = `${window.location.origin}${window.location.pathname}#donaciones`;
      await navigator.clipboard?.writeText(shareUrl);
    } catch {
      // fallback without error
    }
    setCopiedLink(true);
    window.setTimeout(() => setCopiedLink(false), 2400);
  };

  return (
    <div className="space-y-8">
      {/* Top Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="max-w-2xl">
          <p className="text-xs font-medium text-amber-400">
            Área Pública de Apoyo · Iglesia y Labor Social
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-white sm:text-3xl">
            Donaciones, Ofrendas y Recuperación de Equipos
          </h1>
          <p className="mt-2 text-sm text-zinc-400 leading-relaxed">
            Espacio transparente para compartir el estado real de nuestros instrumentos y equipos de
            sonido, recibir apoyo para repararlos y sostener la música en la iglesia, penales,
            geriátricos, hospitales y la calle.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setPublicDonationsMode(!publicDonationsMode)}
            className={`flex h-10 items-center gap-1.5 rounded-xl border px-3.5 text-xs font-medium transition whitespace-nowrap ${
              publicDonationsMode
                ? 'border-amber-500/60 bg-amber-500/15 text-amber-300'
                : 'border-zinc-800 bg-[#18181b] text-zinc-200 hover:border-zinc-700 hover:text-white'
            }`}
          >
            <Eye className="w-4 h-4" />
            <span>{publicDonationsMode ? 'Salir de Vista Pública' : 'Vista Pública'}</span>
          </button>

          <button
            type="button"
            onClick={handleSharePublicView}
            className="flex h-10 items-center gap-1.5 rounded-xl border border-zinc-800 bg-[#18181b] px-3.5 text-xs font-medium text-zinc-200 hover:border-zinc-700 hover:text-white transition whitespace-nowrap"
          >
            {copiedLink ? <Check className="w-4 h-4 text-emerald-400" /> : <Share2 className="w-4 h-4" />}
            <span>{copiedLink ? 'Enlace copiado' : 'Compartir'}</span>
          </button>

          <button
            type="button"
            onClick={() =>
              openDonateFor(causeFilter === 'social' ? 'social' : 'church')
            }
            className="flex h-10 items-center gap-2 rounded-xl bg-blue-600 px-4 text-xs font-semibold text-white hover:bg-blue-500 transition whitespace-nowrap"
          >
            <HeartHandshake className="w-4 h-4" />
            <span>Hacer Donación / Ofrenda</span>
          </button>
        </div>
      </div>

      {/* Transparency Roadmap: Current Priority vs Future Vision */}
      <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-2xl border border-zinc-800/90 bg-[#18181b] p-5 space-y-2">
          <p className="font-mono text-xs font-semibold text-amber-400">
            01. Prioridad actual — Equipos e instrumentos
          </p>
          <h2 className="text-base font-semibold text-white">
            Recuperación y mantenimiento de equipo dañado
          </h2>
          <p className="text-sm text-zinc-300 leading-relaxed">
            Nuestra prioridad inmediata es reparar, mantener y reponer los instrumentos, cables y
            sistemas de sonido en mal estado indispensables para servir con excelencia tanto en la
            iglesia como en visitas a penales, geriátricos, hospitales y jornadas en la calle.
          </p>
        </div>

        <div className="rounded-2xl border border-zinc-800/90 bg-[#141418] p-5 space-y-2">
          <p className="font-mono text-xs font-semibold text-blue-400">
            02. Proyección a futuro — Sostenibilidad del equipo
          </p>
          <h2 className="text-base font-semibold text-white">
            Reconocimiento económico para músicos de la iglesia
          </h2>
          <p className="text-sm text-zinc-400 leading-relaxed">
            Una vez recuperado y estabilizado el equipamiento técnico, proyectamos destinar una
            parte de las ofrendas a brindar una remuneración justa a los músicos que apartan tiempo
            valioso de su semana para ensayar, estudiar y preparar cada servicio con compromiso.
          </p>
        </div>
      </section>

      {/* Overall Goal Progress + Cause Filter */}
      <section className="rounded-2xl border border-zinc-800/90 bg-[#18181b] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-1 rounded-xl border border-zinc-800 bg-[#09090b] p-1">
            {(
              [
                { id: 'all', label: 'Iglesia + Labor Social' },
                { id: 'church', label: 'Iglesia' },
                { id: 'social', label: 'Labor Social' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setCauseFilter(opt.id)}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition whitespace-nowrap ${
                  causeFilter === opt.id
                    ? 'bg-zinc-800 text-white'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-4">
            <div className="text-right font-mono tabular-nums">
              <p className="text-xs text-zinc-400">Meta de recuperación activa</p>
              <p className="text-sm font-bold text-white">
                <span className="text-amber-400">${totalRaised}</span> / ${totalTarget} USD{' '}
                <span className="text-zinc-400 font-normal">({overallPct}%)</span>
              </p>
            </div>

            {canManage && (
              <button
                type="button"
                onClick={() => {
                  setEditingItem(null);
                  setShowEditor(true);
                }}
                className="flex h-10 items-center gap-1.5 rounded-xl border border-blue-500/50 bg-blue-600/15 px-3.5 text-xs font-semibold text-blue-300 hover:bg-blue-600/25 transition whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                <span>Publicar equipo dañado</span>
              </button>
            )}
          </div>
        </div>

        <div className="h-2 w-full overflow-hidden rounded-full bg-zinc-900">
          <div
            className="h-full rounded-full bg-amber-500 transition-all duration-300"
            style={{ width: `${overallPct}%` }}
          />
        </div>
      </section>

      {/* Damaged Equipment Photo Gallery */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-white">
            Equipos e instrumentos que necesitan reparación ({visibleEquipment.length})
          </h2>
        </div>

        {visibleEquipment.length === 0 ? (
          <div className="rounded-2xl border border-zinc-800 bg-[#18181b] p-10 text-center">
            <Wrench className="mx-auto h-8 w-8 text-zinc-600" />
            <p className="mt-3 text-sm text-zinc-400">
              No hay equipos registrados en esta categoría todavía.
            </p>
            {canManage && (
              <button
                type="button"
                onClick={() => {
                  setEditingItem(null);
                  setShowEditor(true);
                }}
                className="mt-4 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-500"
              >
                Agregar primer equipo con foto
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
            {visibleEquipment.map((item) => {
              const pct =
                item.targetAmount > 0
                  ? Math.min(100, Math.round((item.raisedAmount / item.targetAmount) * 100))
                  : 0;
              const remaining = Math.max(0, item.targetAmount - item.raisedAmount);
              const isRecovered = item.urgency === 'Recuperado' || remaining === 0;

              return (
                <article
                  key={item.id}
                  className="flex flex-col overflow-hidden rounded-2xl border border-zinc-800/90 bg-[#18181b]"
                >
                  <EquipmentPhoto
                    item={item}
                    onZoom={(resolvedSrc) =>
                      openAttachment({
                        id: `photo-${item.id}`,
                        name: item.title,
                        type: 'image',
                        url: resolvedSrc,
                        addedAt: item.addedAt,
                      })
                    }
                  />

                  <div className="flex flex-1 flex-col justify-between p-5 space-y-4">
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-400">
                        <span className="font-semibold text-blue-400">
                          {item.projectId === 'church' ? 'Iglesia' : 'Labor Social'}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{item.category}</span>
                        <span aria-hidden="true">·</span>
                        <span
                          className={
                            isRecovered
                              ? 'text-emerald-400 font-semibold'
                              : item.urgency === 'Urgente'
                                ? 'text-amber-400 font-semibold'
                                : 'text-zinc-300'
                          }
                        >
                          {isRecovered ? 'Meta alcanzada' : item.urgency}
                        </span>
                      </div>

                      <h3 className="text-base font-semibold text-white leading-snug">
                        {item.title}
                      </h3>

                      <p className="text-sm text-zinc-400 leading-relaxed">
                        {item.conditionDescription}
                      </p>
                    </div>

                    <div className="space-y-3 border-t border-zinc-800/80 pt-4">
                      <div>
                        <div className="flex items-baseline justify-between font-mono text-xs tabular-nums">
                          <span className="font-bold text-white">${item.raisedAmount} USD</span>
                          <span className="text-zinc-400">
                            Meta ${item.targetAmount} USD ({pct}%)
                          </span>
                        </div>
                        <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-zinc-900">
                          <div
                            className={`h-full rounded-full transition-all duration-300 ${
                              isRecovered ? 'bg-emerald-500' : 'bg-blue-500'
                            }`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                        {!isRecovered && (
                          <p className="mt-1 text-[11px] font-mono tabular-nums text-zinc-500">
                            Faltan ${remaining} USD para completar esta reparación
                          </p>
                        )}
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => openDonateFor(item.projectId, item.id)}
                          className={`flex-1 h-10 rounded-xl text-xs font-semibold transition ${
                            isRecovered
                              ? 'border border-emerald-500/40 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20'
                              : 'bg-blue-600 text-white hover:bg-blue-500'
                          }`}
                        >
                          {isRecovered ? 'Aportar para mantenimiento' : 'Aportar a este equipo'}
                        </button>

                        {canManage && (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingItem(item);
                                setShowEditor(true);
                              }}
                              className="flex h-10 w-10 items-center justify-center rounded-xl border border-zinc-800 bg-[#09090b] text-zinc-300 hover:border-zinc-700 hover:text-white"
                              title="Editar equipo"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => deleteEquipmentNeed(item.id)}
                              className="flex h-10 w-10 items-center justify-center rounded-xl border border-zinc-800 bg-[#09090b] text-zinc-400 hover:border-red-500/50 hover:text-red-400"
                              title="Eliminar registro"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Transparent Recent Contributions Ledger */}
      <section className="rounded-2xl border border-zinc-800/90 bg-[#18181b] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-white">
              Registro transparente de donaciones y ofrendas
            </h2>
            <p className="text-xs text-zinc-400">
              Cada aporte queda registrado y se suma directamente al equipo o causa elegida.
            </p>
          </div>
          <span className="font-mono text-xs tabular-nums text-zinc-400">
            {visibleDonations.length} aportes registrados
          </span>
        </div>

        <div className="divide-y divide-zinc-800/80 border-t border-zinc-800/80">
          {visibleDonations.length === 0 ? (
            <p className="py-6 text-center text-sm text-zinc-500">
              Aún no hay aportes registrados en esta categoría.
            </p>
          ) : (
            visibleDonations.map((don) => (
              <div
                key={don.id}
                className="flex flex-col gap-1.5 py-3.5 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-sm">
                    <span className="font-semibold text-white">{don.donorName}</span>
                    <span className="text-xs text-zinc-500">·</span>
                    <span className="text-xs text-blue-400">
                      {don.projectId === 'church' ? 'Iglesia' : 'Labor Social'}
                    </span>
                    <span className="text-xs text-zinc-500">·</span>
                    <span className="text-xs text-zinc-400">{don.method}</span>
                  </div>
                  <p className="text-xs text-zinc-400 mt-0.5">
                    Destino: {don.equipmentTitle ?? 'Fondo general de reparación de equipos'}
                  </p>
                  {don.message && (
                    <p className="text-xs text-zinc-300 italic mt-1">“{don.message}”</p>
                  )}
                </div>

                <div className="text-left sm:text-right font-mono tabular-nums shrink-0">
                  <p className="text-sm font-bold text-amber-400">+${don.amount} USD</p>
                  <p className="text-[11px] text-zinc-500">{don.date}</p>
                </div>
              </div>
            ))
          )}
        </div>
      </section>

      {/* Equipment Editor Modal (Director only) */}
      {showEditor && (
        <EquipmentEditorModal
          initialItem={editingItem}
          defaultProject={causeFilter === 'social' ? 'social' : 'church'}
          onClose={() => {
            setShowEditor(false);
            setEditingItem(null);
          }}
          onSave={async (data) => {
            if (editingItem) {
              await updateEquipmentNeed(editingItem.id, data);
            } else {
              await addEquipmentNeed(data);
            }
            setShowEditor(false);
            setEditingItem(null);
          }}
        />
      )}

      {/* Donation / Offering Contribution Modal */}
      {showDonateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-2xl border border-zinc-800 bg-[#18181b] shadow-2xl">
            <div className="flex items-center justify-between border-b border-zinc-800 px-5 py-4">
              <h2 className="text-base font-semibold text-white">Registrar Donación u Ofrenda</h2>
              <button
                type="button"
                onClick={() => setShowDonateModal(false)}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-zinc-400 hover:bg-zinc-800 hover:text-white"
                aria-label="Cerrar"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {donationSuccess ? (
              <div className="p-6 text-center space-y-4">
                <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-400" />
                <p className="text-sm text-zinc-200 leading-relaxed">{donationSuccess}</p>
                <button
                  type="button"
                  onClick={() => setShowDonateModal(false)}
                  className="h-10 rounded-xl bg-blue-600 px-6 text-xs font-semibold text-white hover:bg-blue-500"
                >
                  Volver a Donaciones
                </button>
              </div>
            ) : (
              <form onSubmit={handleDonateSubmit} className="p-5 space-y-4">
                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      { id: 'church', label: 'Iglesia' },
                      { id: 'social', label: 'Labor Social' },
                    ] as const
                  ).map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        setDonateProject(p.id);
                        setDonateEquipmentId('');
                      }}
                      className={`h-10 rounded-xl border text-xs font-semibold transition ${
                        donateProject === p.id
                          ? 'border-blue-500 bg-blue-600/20 text-white'
                          : 'border-zinc-800 bg-[#09090b] text-zinc-400 hover:text-zinc-200'
                      }`}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>

                <div>
                  <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                    Equipo o fondo específico
                  </label>
                  <select
                    value={donateEquipmentId}
                    onChange={(e) => setDonateEquipmentId(e.target.value)}
                    className="w-full h-10 rounded-lg border border-zinc-800 bg-[#09090b] px-3 text-xs text-white focus:border-blue-500 focus:outline-none"
                  >
                    <option value="">Fondo general de reparación y mantenimiento</option>
                    {equipmentNeeds
                      .filter((eq) => eq.projectId === donateProject)
                      .map((eq) => (
                        <option key={eq.id} value={eq.id}>
                          {eq.title} (Meta ${eq.targetAmount})
                        </option>
                      ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                    Monto del aporte (USD)
                  </label>
                  <div className="grid grid-cols-4 gap-2 mb-2">
                    {[10, 25, 50, 100].map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setDonateAmount(preset)}
                        className={`h-9 rounded-lg font-mono text-xs font-semibold transition ${
                          donateAmount === preset
                            ? 'bg-amber-500 text-zinc-950'
                            : 'border border-zinc-800 bg-[#09090b] text-zinc-300 hover:bg-zinc-800'
                        }`}
                      >
                        ${preset}
                      </button>
                    ))}
                  </div>
                  <input
                    type="number"
                    min={1}
                    required
                    value={donateAmount}
                    onChange={(e) => setDonateAmount(Number(e.target.value))}
                    className="w-full h-10 rounded-lg border border-zinc-800 bg-[#09090b] px-3 font-mono text-sm tabular-nums text-white focus:border-blue-500 focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                      Tu nombre (opcional)
                    </label>
                    <input
                      type="text"
                      value={donorName}
                      onChange={(e) => setDonorName(e.target.value)}
                      placeholder="Anónimo"
                      className="w-full h-10 rounded-lg border border-zinc-800 bg-[#09090b] px-3 text-sm text-white focus:border-blue-500 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                      Medio de entrega
                    </label>
                    <select
                      value={donateMethod}
                      onChange={(e) =>
                        setDonateMethod(e.target.value as DonationRecord['method'])
                      }
                      className="w-full h-10 rounded-lg border border-zinc-800 bg-[#09090b] px-3 text-sm text-white focus:border-blue-500 focus:outline-none"
                    >
                      <option value="Transferencia">Transferencia bancaria</option>
                      <option value="Pago Móvil / Nequi">Pago Móvil / Nequi</option>
                      <option value="Zelle / PayPal">Zelle / PayPal</option>
                      <option value="Efectivo">Efectivo en servicio / ensayo</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                    Mensaje de ánimo (opcional)
                  </label>
                  <input
                    type="text"
                    value={donateMessage}
                    onChange={(e) => setDonateMessage(e.target.value)}
                    placeholder="Ej. Para el arreglo de los cables de labor social..."
                    className="w-full h-10 rounded-lg border border-zinc-800 bg-[#09090b] px-3 text-sm text-white focus:border-blue-500 focus:outline-none"
                  />
                </div>

                <div className="flex justify-end gap-2 border-t border-zinc-800 pt-4">
                  <button
                    type="button"
                    onClick={() => setShowDonateModal(false)}
                    className="h-10 rounded-lg border border-zinc-800 px-4 text-xs font-medium text-zinc-300 hover:bg-zinc-800"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    className="h-10 rounded-lg bg-blue-600 px-5 text-xs font-semibold text-white hover:bg-blue-500"
                  >
                    Confirmar aporte (${donateAmount || 0} USD)
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
