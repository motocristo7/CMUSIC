import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BadgeCheck,
  Camera,
  CheckCircle2,
  Clock,
  Lock,
  LogIn,
  Music2,
  Phone,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  ShoppingBag,
  ShoppingCart,
  Trash2,
  Unlock,
  Upload,
  UserPlus,
  X,
  XCircle,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  CommissionRecord,
  STORE_CATEGORIES,
  STORE_CONDITIONS,
  StoreCategory,
  StoreItem,
  StoreItemCondition,
} from '../types';
import { getFileBlob } from '../utils/fileStorage';
import {
  formatCountdown,
  formatUsd,
  formatVes,
  getSellerCommissionState,
  StorePhotoValidationResult,
  validateStorePhoto,
} from '../utils/photoValidation';

/**
 * Resolves either a static product photo URL or an IndexedDB Blob photo
 * cleanly on a crisp pure-white studio frame.
 */
const StoreProductImage: React.FC<{
  item: StoreItem;
  onClick?: () => void;
  className?: string;
}> = ({ item, onClick, className = '' }) => {
  const [src, setSrc] = useState<string | null>(item.photoUrl ?? null);

  useEffect(() => {
    if (item.photoUrl) {
      setSrc(item.photoUrl);
      return;
    }
    if (!item.photoStorageId) {
      setSrc(null);
      return;
    }
    let active = true;
    let objectUrl: string | null = null;
    getFileBlob(item.photoStorageId).then((blob) => {
      if (blob && active) {
        objectUrl = URL.createObjectURL(blob);
        setSrc(objectUrl);
      }
    });
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [item.photoUrl, item.photoStorageId]);

  return (
    <div
      onClick={onClick}
      className={`relative aspect-square w-full overflow-hidden bg-white flex items-center justify-center p-4 ${
        onClick ? 'cursor-zoom-in' : ''
      } ${className}`}
    >
      {src ? (
        <img
          src={src}
          alt={item.title}
          className="h-full w-full object-contain transition-transform duration-300 group-hover:scale-[1.03]"
        />
      ) : (
        <ShoppingBag className="h-10 w-10 text-zinc-300" />
      )}
    </div>
  );
};

type StoreSubTab = 'catalog' | 'my_sales' | 'admin_commissions';

export const StoreView: React.FC = () => {
  const {
    currentUser,
    isDirector,
    openAuthModal,
    bcvRate,
    bcvLoading,
    bcvError,
    refreshBcvRate,
    setManualBcvRate,
    storeItems,
    commissions,
    addStoreItem,
    deleteStoreItem,
    completeStorePurchase,
    reportCommissionPayment,
    confirmCommissionPaid,
    openAttachment,
  } = useApp();

  const [subTab, setSubTab] = useState<StoreSubTab>('catalog');
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'Todas' | StoreCategory>('Todas');
  const [conditionFilter, setConditionFilter] = useState<'Todas' | 'Nuevo' | 'Usado'>('Todas');
  const [sellerFilter, setSellerFilter] = useState<'all' | 'admin' | 'community'>('all');

  // Live 1-second clock for 24h commission countdowns & automatic seller lock
  const [nowMs, setNowMs] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  // Admin manual BCV rate editor
  const [showManualBcv, setShowManualBcv] = useState(false);
  const [manualRateInput, setManualRateInput] = useState(String(bcvRate.rate));

  // Modals
  const [showPublishModal, setShowPublishModal] = useState(false);
  const [selectedItem, setSelectedItem] = useState<StoreItem | null>(null);
  const [purchaseToast, setPurchaseToast] = useState<string | null>(null);

  // Commission payment report modal
  const [reportingCommission, setReportingCommission] = useState<CommissionRecord | null>(null);
  const [payMethod, setPayMethod] =
    useState<NonNullable<CommissionRecord['paymentMethod']>>('Pago Móvil');
  const [payRef, setPayRef] = useState('');

  // Publish Form states
  const [pubTitle, setPubTitle] = useState('');
  const [pubCategory, setPubCategory] = useState<StoreCategory>('Instrumentos');
  const [pubCondition, setPubCondition] = useState<StoreItemCondition>('Usado — Como nuevo');
  const [pubPriceUsd, setPubPriceUsd] = useState('');
  const [pubContact, setPubContact] = useState('');
  const [pubDescription, setPubDescription] = useState('');
  const [pubPhotoFile, setPubPhotoFile] = useState<File | null>(null);
  const [photoValidation, setPhotoValidation] = useState<StorePhotoValidationResult | null>(null);
  const [validatingPhoto, setValidatingPhoto] = useState(false);
  const [pubError, setPubError] = useState<string | null>(null);
  const [publishing, setPublishing] = useState(false);
  const photoInputRef = useRef<HTMLInputElement | null>(null);

  const mySellerState = useMemo(
    () =>
      currentUser
        ? getSellerCommissionState(currentUser.id, currentUser.role, commissions, nowMs)
        : null,
    [currentUser, commissions, nowMs]
  );

  // Clean up object URL when closing or replacing preview
  useEffect(() => {
    return () => {
      if (photoValidation?.previewUrl) {
        URL.revokeObjectURL(photoValidation.previewUrl);
      }
    };
  }, [photoValidation]);

  const availableItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return storeItems.filter((item) => {
      if (item.status !== 'available') return false;
      const matchesCat = categoryFilter === 'Todas' || item.category === categoryFilter;
      const matchesCond =
        conditionFilter === 'Todas' ||
        (conditionFilter === 'Nuevo'
          ? item.condition === 'Nuevo'
          : item.condition.startsWith('Usado'));
      const matchesSeller =
        sellerFilter === 'all' ||
        (sellerFilter === 'admin'
          ? item.sellerRole === 'director'
          : item.sellerRole !== 'director');
      const matchesSearch =
        !q ||
        item.title.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        item.sellerName.toLowerCase().includes(q);
      return matchesCat && matchesCond && matchesSeller && matchesSearch;
    });
  }, [storeItems, search, categoryFilter, conditionFilter, sellerFilter]);

  const myItems = useMemo(
    () => (currentUser ? storeItems.filter((i) => i.sellerId === currentUser.id) : []),
    [storeItems, currentUser]
  );

  const myCommissions = useMemo(
    () => (currentUser ? commissions.filter((c) => c.sellerId === currentUser.id) : []),
    [commissions, currentUser]
  );

  // Admin overview metrics
  const adminMetrics = useMemo(() => {
    const unpaid = commissions.filter((c) => c.status !== 'paid');
    const paid = commissions.filter((c) => c.status === 'paid');
    const overdueSellerIds = new Set(
      unpaid.filter((c) => nowMs > new Date(c.dueAt).getTime()).map((c) => c.sellerId)
    );
    return {
      totalCollectedUsd: paid.reduce((s, c) => s + c.commissionUsd, 0),
      totalPendingUsd: unpaid.reduce((s, c) => s + c.commissionUsd, 0),
      reportedCount: unpaid.filter((c) => c.status === 'reported').length,
      blockedSellersCount: overdueSellerIds.size,
    };
  }, [commissions, nowMs]);

  const handlePhotoSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setPubError(null);
    setValidatingPhoto(true);
    try {
      if (photoValidation?.previewUrl) {
        URL.revokeObjectURL(photoValidation.previewUrl);
      }
      const result = await validateStorePhoto(file);
      setPhotoValidation(result);
      setPubPhotoFile(result.valid ? file : null);
    } catch {
      setPubError('No se pudo analizar la fotografía seleccionada.');
      setPhotoValidation(null);
      setPubPhotoFile(null);
    } finally {
      setValidatingPhoto(false);
      e.target.value = '';
    }
  };

  const resetPublishForm = () => {
    setPubTitle('');
    setPubCategory('Instrumentos');
    setPubCondition('Usado — Como nuevo');
    setPubPriceUsd('');
    setPubContact(currentUser?.phone || currentUser?.email || '');
    setPubDescription('');
    setPubPhotoFile(null);
    if (photoValidation?.previewUrl) {
      URL.revokeObjectURL(photoValidation.previewUrl);
    }
    setPhotoValidation(null);
    setPubError(null);
  };

  const handlePublishSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPubError(null);

    const priceNum = Number(pubPriceUsd);
    if (!pubTitle.trim()) {
      setPubError('Ingresa el título del artículo.');
      return;
    }
    if (!Number.isFinite(priceNum) || priceNum < 1) {
      setPubError('Ingresa un precio válido en dólares (mínimo $1).');
      return;
    }
    if (!pubPhotoFile || !photoValidation?.valid) {
      setPubError(
        'Debes subir una fotografía que apruebe todas las condiciones (incluyendo fondo blanco).'
      );
      return;
    }

    setPublishing(true);
    try {
      const res = await addStoreItem({
        title: pubTitle.trim(),
        description: pubDescription.trim() || 'Artículo publicado en Tienda CMUSIC.',
        priceUsd: Number(priceNum.toFixed(2)),
        condition: pubCondition,
        category: pubCategory,
        sellerContact: pubContact.trim() || currentUser?.email || 'Contacto en CMUSIC',
        whiteBgScore: photoValidation.whiteBorderPct,
        photoFile: pubPhotoFile,
      });

      if (!res.ok) {
        setPubError(res.error || 'No se pudo publicar el artículo.');
        return;
      }

      resetPublishForm();
      setShowPublishModal(false);
      setSubTab('catalog');
      setPurchaseToast('¡Artículo publicado en Tienda CMUSIC con foto verificada!');
      window.setTimeout(() => setPurchaseToast(null), 4000);
    } finally {
      setPublishing(false);
    }
  };

  const handleConfirmPurchase = (item: StoreItem) => {
    const res = completeStorePurchase(item.id);
    if (!res.ok) return;
    setSelectedItem(null);
    if (res.commission) {
      setPurchaseToast(
        `Compra concretada: "${item.title}". Se generó comisión del 5% (${formatUsd(
          res.commission.commissionUsd
        )} / ${formatVes(res.commission.commissionUsd, bcvRate.rate)}) para ${
          item.sellerName
        } con plazo de 24 horas.`
      );
    } else {
      setPurchaseToast(
        `Compra concretada: "${item.title}" (Artículo del Administrador — sin comisión).`
      );
    }
    window.setTimeout(() => setPurchaseToast(null), 6500);
  };

  const handleReportCommissionSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!reportingCommission || !payRef.trim()) return;
    reportCommissionPayment(reportingCommission.id, {
      paymentMethod: payMethod,
      paymentReference: payRef,
    });
    setReportingCommission(null);
    setPayRef('');
    setPurchaseToast(
      'Pago de comisión reportado. El administrador verificará la referencia para confirmar y mantener tu cuenta activa.'
    );
    window.setTimeout(() => setPurchaseToast(null), 5000);
  };

  const handleSaveManualBcv = (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(manualRateInput.replace(',', '.'));
    if (!Number.isFinite(num) || num <= 0) return;
    setManualBcvRate(num);
    setShowManualBcv(false);
  };

  const bcvUpdatedLabel = useMemo(() => {
    try {
      return new Date(bcvRate.updatedAt).toLocaleDateString('es-VE', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      });
    } catch {
      return bcvRate.updatedAt;
    }
  }, [bcvRate.updatedAt]);

  const previewPriceUsd = Number(pubPriceUsd) > 0 ? Number(pubPriceUsd) : 0;
  const previewCommissionUsd = isDirector ? 0 : Number((previewPriceUsd * 0.05).toFixed(2));

  return (
    <div className="space-y-6">
      {/* Header + Primary Publish Action */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
            Tienda CMUSIC
          </h1>
          <p className="mt-1 text-sm text-zinc-400">
            Instrumentos nuevos o usados y artículos personales con precios en USD y Bolívares a tasa oficial BCV.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {mySellerState?.isBlocked ? (
            <button
              type="button"
              onClick={() => setSubTab('my_sales')}
              className="flex h-10 items-center gap-2 rounded-xl border border-red-500/50 bg-red-950/50 px-4 text-xs font-semibold text-red-200 hover:bg-red-900/50 transition whitespace-nowrap"
            >
              <Lock className="w-4 h-4 text-red-400" />
              <span>Ventas bloqueadas — Pagar comisión 5%</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                if (!currentUser) {
                  openAuthModal(
                    'register',
                    'Regístrate con tus datos para publicar tus instrumentos o artículos en Tienda CMUSIC.',
                    'store'
                  );
                  return;
                }
                resetPublishForm();
                setShowPublishModal(true);
              }}
              className="flex h-10 items-center gap-2 rounded-xl bg-blue-600 px-4 text-xs font-semibold text-white hover:bg-blue-500 transition whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>Publicar artículo</span>
            </button>
          )}
        </div>
      </div>

      {/* Guest Banner: Invite visitors to register to unlock blank musical workspace tools */}
      {!currentUser && (
        <div className="rounded-2xl border border-blue-500/30 bg-gradient-to-r from-blue-950/40 via-[#18181b] to-[#18181b] p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-start gap-3.5 max-w-2xl">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-600/20 border border-blue-500/30 text-blue-400">
              <Music2 className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-white">
                ¿Quieres usar las herramientas musicales de CMUSIC?
              </h2>
              <p className="mt-0.5 text-xs text-zinc-400 leading-relaxed">
                Regístrate gratis con tu nombre, cédula y teléfono para abrir tu espacio propio{' '}
                <strong className="text-zinc-200">100% en blanco</strong>: crea tus proyectos,
                repertorios (con fotos, PDF, YouTube y pentagramas), ensayos, eventos y estudio de audio.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() =>
                openAuthModal(
                  'register',
                  'Crea tu cuenta con tus datos para recibir tus herramientas de CMUSIC en blanco (proyectos, repertorios, ensayos y eventos).',
                  'dashboard'
                )
              }
              className="flex h-10 items-center gap-2 rounded-xl bg-blue-600 px-4 text-xs font-semibold text-white hover:bg-blue-500 transition whitespace-nowrap"
            >
              <UserPlus className="w-4 h-4" />
              <span>Registrarme y usar herramientas</span>
            </button>
            <button
              type="button"
              onClick={() => openAuthModal('login', null, null)}
              className="flex h-10 items-center gap-1.5 rounded-xl border border-zinc-700 bg-[#09090b] px-3.5 text-xs font-medium text-zinc-200 hover:border-zinc-500 hover:text-white transition whitespace-nowrap"
            >
              <LogIn className="w-3.5 h-3.5" />
              <span>Iniciar Sesión</span>
            </button>
          </div>
        </div>
      )}

      {/* Live Official BCV Exchange Rate Bar */}
      <div className="rounded-2xl border border-zinc-800/90 bg-[#18181b] px-4 py-3.5 sm:px-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <div>
              <p className="text-[11px] font-medium uppercase tracking-wider text-zinc-400">
                Tasa Oficial · Banco Central de Venezuela (BCV)
              </p>
              <div className="mt-0.5 flex items-baseline gap-2.5">
                <span className="font-mono text-xl font-bold tabular-nums text-amber-400">
                  Bs.{' '}
                  {bcvRate.rate.toLocaleString('es-VE', {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 4,
                  })}
                </span>
                <span className="font-mono text-xs text-zinc-400">por 1 USD</span>
              </div>
            </div>
            <div className="hidden sm:block h-8 w-px bg-zinc-800" />
            <div className="text-xs text-zinc-400 space-y-0.5">
              <p>{bcvRate.source}</p>
              <p className="font-mono text-[11px] text-zinc-500">
                Actualizada: {bcvUpdatedLabel}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={bcvLoading}
              onClick={() => refreshBcvRate(true)}
              className="flex h-9 items-center gap-1.5 rounded-lg border border-zinc-800 bg-[#09090b] px-3 text-xs font-medium text-zinc-200 hover:border-blue-500/60 hover:text-white transition disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-blue-400 ${bcvLoading ? 'animate-spin' : ''}`} />
              <span>{bcvLoading ? 'Consultando...' : 'Actualizar BCV'}</span>
            </button>

            {isDirector && (
              <button
                type="button"
                onClick={() => {
                  setManualRateInput(String(bcvRate.rate));
                  setShowManualBcv((v) => !v);
                }}
                className="h-9 rounded-lg border border-zinc-800 bg-[#09090b] px-3 text-xs font-medium text-zinc-400 hover:text-zinc-200"
              >
                Ajuste manual
              </button>
            )}
          </div>
        </div>

        {bcvError && (
          <p className="mt-2 text-xs text-amber-300">{bcvError}</p>
        )}

        {isDirector && showManualBcv && (
          <form
            onSubmit={handleSaveManualBcv}
            className="mt-3 flex flex-wrap items-center gap-2 border-t border-zinc-800 pt-3"
          >
            <label className="text-xs text-zinc-400">Tasa BCV manual (Bs./USD):</label>
            <input
              type="text"
              inputMode="decimal"
              value={manualRateInput}
              onChange={(e) => setManualRateInput(e.target.value)}
              className="h-9 w-36 rounded-lg border border-zinc-700 bg-[#09090b] px-3 font-mono text-xs text-white focus:border-blue-500 focus:outline-none"
            />
            <button
              type="submit"
              className="h-9 rounded-lg bg-blue-600 px-3 text-xs font-semibold text-white hover:bg-blue-500"
            >
              Aplicar
            </button>
          </form>
        )}
      </div>

      {/* Seller 24h Commission Warning or Blocked Banner */}
      {mySellerState?.isBlocked && (
        <div className="rounded-2xl border border-red-500/50 bg-red-950/35 p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <ShieldAlert className="w-5 h-5 text-red-400 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <h2 className="text-sm font-bold text-red-200">
                Opción de ventas bloqueada — Comisión del 5% vencida (+24h)
              </h2>
              <p className="text-xs text-red-200/80 max-w-2xl">
                Superaste el plazo de 24 horas para cancelar la comisión del 5% por tus ventas concretadas (
                <strong className="font-mono text-white">
                  {formatUsd(mySellerState.totalOwedUsd)} / {formatVes(mySellerState.totalOwedUsd, bcvRate.rate)}
                </strong>
                ). Reporta tu pago para que el administrador verifique y reactive tu permiso de publicación.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setSubTab('my_sales')}
            className="h-9 rounded-lg bg-red-600 px-4 text-xs font-semibold text-white hover:bg-red-500 whitespace-nowrap"
          >
            Ver y pagar comisión
          </button>
        </div>
      )}

      {!mySellerState?.isBlocked &&
        mySellerState &&
        mySellerState.unpaidCommissions.length > 0 &&
        mySellerState.nearestDueMs !== null && (
          <div className="rounded-2xl border border-amber-500/40 bg-amber-950/25 p-4 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <Clock className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
              <div className="space-y-0.5">
                <p className="text-sm font-semibold text-amber-200">
                  Tienes {mySellerState.unpaidCommissions.length} comisión(es) del 5% pendiente(s):{' '}
                  <span className="font-mono text-white">
                    {formatUsd(mySellerState.totalOwedUsd)} ·{' '}
                    {formatVes(mySellerState.totalOwedUsd, bcvRate.rate)}
                  </span>
                </p>
                <p className="text-xs text-amber-200/80">
                  Tiempo restante antes del bloqueo automático de ventas:{' '}
                  <span className="font-mono font-bold tabular-nums text-amber-300">
                    {formatCountdown(mySellerState.nearestDueMs - nowMs)}
                  </span>
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setSubTab('my_sales')}
              className="h-9 rounded-lg bg-amber-500 px-4 text-xs font-semibold text-zinc-950 hover:bg-amber-400 whitespace-nowrap"
            >
              Reportar pago 5%
            </button>
          </div>
        )}

      {purchaseToast && (
        <div className="rounded-xl border border-emerald-500/40 bg-emerald-950/35 px-4 py-3 text-xs text-emerald-200 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>{purchaseToast}</span>
          </div>
          <button
            type="button"
            onClick={() => setPurchaseToast(null)}
            className="text-emerald-300 hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Store Navigation Sub-Tabs */}
      <div className="flex items-center gap-1 overflow-x-auto border-b border-zinc-800/80">
        <button
          type="button"
          onClick={() => setSubTab('catalog')}
          className={`relative px-4 py-3 text-sm font-medium transition whitespace-nowrap ${
            subTab === 'catalog'
              ? 'text-white after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:bg-blue-500'
              : 'text-zinc-400 hover:text-zinc-200'
          }`}
        >
          Catálogo ({availableItems.length})
        </button>

        {currentUser && (
          <button
            type="button"
            onClick={() => setSubTab('my_sales')}
            className={`relative px-4 py-3 text-sm font-medium transition whitespace-nowrap ${
              subTab === 'my_sales'
                ? 'text-white after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:bg-blue-500'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            Mis Ventas y Comisiones
            {mySellerState && mySellerState.unpaidCommissions.length > 0 && (
              <span className="ml-1.5 font-mono text-xs text-amber-400">
                ({mySellerState.unpaidCommissions.length})
              </span>
            )}
          </button>
        )}

        {isDirector && (
          <button
            type="button"
            onClick={() => setSubTab('admin_commissions')}
            className={`relative px-4 py-3 text-sm font-medium transition whitespace-nowrap ${
              subTab === 'admin_commissions'
                ? 'text-white after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:bg-amber-500'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            Admin: Comisiones 5% y Bloqueos ({commissions.length})
          </button>
        )}
      </div>

      {/* TAB 1: MARKETPLACE CATALOG */}
      {subTab === 'catalog' && (
        <div className="space-y-5">
          {/* Filters Strip */}
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="relative flex-1 max-w-md">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar instrumentos, micrófonos, accesorios..."
                className="h-10 w-full rounded-xl border border-zinc-800 bg-[#18181b] pl-10 pr-4 text-sm text-white placeholder:text-zinc-500 focus:border-blue-500 focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value as 'Todas' | StoreCategory)}
                aria-label="Filtrar por categoría"
                className="h-10 rounded-xl border border-zinc-800 bg-[#18181b] px-3 text-xs text-zinc-200 focus:border-blue-500 focus:outline-none"
              >
                <option value="Todas">Todas las categorías</option>
                {STORE_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>

              <select
                value={conditionFilter}
                onChange={(e) =>
                  setConditionFilter(e.target.value as 'Todas' | 'Nuevo' | 'Usado')
                }
                aria-label="Filtrar por condición"
                className="h-10 rounded-xl border border-zinc-800 bg-[#18181b] px-3 text-xs text-zinc-200 focus:border-blue-500 focus:outline-none"
              >
                <option value="Todas">Nuevo y Usado</option>
                <option value="Nuevo">Solo Nuevos</option>
                <option value="Usado">Solo Usados</option>
              </select>

              <select
                value={sellerFilter}
                onChange={(e) =>
                  setSellerFilter(e.target.value as 'all' | 'admin' | 'community')
                }
                aria-label="Filtrar por vendedor"
                className="h-10 rounded-xl border border-zinc-800 bg-[#18181b] px-3 text-xs text-zinc-200 focus:border-blue-500 focus:outline-none"
              >
                <option value="all">Todos los vendedores</option>
                <option value="admin">Artículos del Administrador</option>
                <option value="community">Comunidad / Usuarios</option>
              </select>
            </div>
          </div>

          {/* Product Grid */}
          {availableItems.length === 0 ? (
            <div className="rounded-2xl border border-zinc-800/90 bg-[#18181b] p-10 text-center space-y-3">
              <ShoppingBag className="mx-auto h-9 w-9 text-zinc-600" />
              <div className="space-y-1">
                <p className="text-sm font-medium text-zinc-200">
                  {storeItems.filter((i) => i.status === 'available').length === 0
                    ? 'Aún no hay artículos publicados en Tienda CMUSIC.'
                    : 'No hay artículos disponibles con estos filtros.'}
                </p>
                <p className="text-xs text-zinc-500">
                  {storeItems.filter((i) => i.status === 'available').length === 0
                    ? 'Aquí aparecerán únicamente los instrumentos y artículos que publiques tú o los usuarios registrados.'
                    : 'Prueba cambiando la categoría, condición o término de búsqueda.'}
                </p>
              </div>
              {storeItems.filter((i) => i.status === 'available').length === 0 &&
                !mySellerState?.isBlocked && (
                  <button
                    type="button"
                    onClick={() => {
                      if (!currentUser) {
                        openAuthModal(
                          'register',
                          'Regístrate o inicia sesión para publicar el primer artículo en Tienda CMUSIC.',
                          'store'
                        );
                        return;
                      }
                      resetPublishForm();
                      setShowPublishModal(true);
                    }}
                    className="inline-flex h-10 items-center gap-2 rounded-xl bg-blue-600 px-4 text-xs font-semibold text-white hover:bg-blue-500 transition"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Publicar primer artículo</span>
                  </button>
                )}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {availableItems.map((item) => {
                const isMine = currentUser?.id === item.sellerId;
                return (
                  <article
                    key={item.id}
                    className="group flex flex-col overflow-hidden rounded-2xl border border-zinc-800/90 bg-[#18181b] transition hover:border-zinc-700"
                  >
                    {/* Crisp Uniform White Studio Image Frame */}
                    <div className="relative">
                      <StoreProductImage
                        item={item}
                        onClick={() => setSelectedItem(item)}
                      />
                      <span className="absolute top-2.5 left-2.5 rounded-md bg-zinc-950/85 px-2 py-0.5 text-[10px] font-semibold text-zinc-100 backdrop-blur-sm">
                        {item.condition}
                      </span>
                      {item.sellerRole === 'director' && (
                        <span className="absolute top-2.5 right-2.5 rounded-md bg-blue-600 px-2 py-0.5 text-[10px] font-semibold text-white">
                          Oficial Admin
                        </span>
                      )}
                    </div>

                    {/* Product Details & Dual USD / VES BCV Pricing */}
                    <div className="flex flex-1 flex-col justify-between p-4 space-y-3">
                      <div className="space-y-1.5">
                        <p className="text-[11px] font-medium text-zinc-500">
                          {item.category} · {item.sellerName}
                        </p>
                        <h3 className="line-clamp-2 text-sm font-semibold text-white leading-snug">
                          {item.title}
                        </h3>
                      </div>

                      <div className="space-y-3 pt-1">
                        <div className="rounded-xl border border-zinc-800/80 bg-[#09090b] px-3 py-2">
                          <p className="font-mono text-lg font-bold tabular-nums text-white">
                            {formatUsd(item.priceUsd)}{' '}
                            <span className="text-xs font-normal text-zinc-400">USD</span>
                          </p>
                          <p className="font-mono text-xs font-semibold tabular-nums text-amber-400">
                            {formatVes(item.priceUsd, bcvRate.rate)}{' '}
                            <span className="font-sans text-[10px] font-normal text-zinc-500">
                              BCV
                            </span>
                          </p>
                        </div>

                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setSelectedItem(item)}
                            className="flex h-9 flex-1 items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-3 text-xs font-semibold text-white hover:bg-blue-500 transition"
                          >
                            <ShoppingCart className="w-3.5 h-3.5" />
                            <span>{isMine ? 'Ver publicación' : 'Ver / Comprar'}</span>
                          </button>

                          {(isDirector || isMine) && (
                            <button
                              type="button"
                              onClick={() => deleteStoreItem(item.id)}
                              className="flex h-9 w-9 items-center justify-center rounded-lg border border-zinc-800 bg-[#09090b] text-zinc-400 hover:border-red-500/50 hover:text-red-400"
                              title="Eliminar publicación"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}

          {/* Clean Store Standards & 5% Commission Policy Footer Card */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="rounded-2xl border border-zinc-800/80 bg-[#131316] p-5 space-y-2">
              <div className="flex items-center gap-2 text-white">
                <Camera className="w-4 h-4 text-blue-400" />
                <h3 className="text-sm font-semibold">Estándar de fotografías en la tienda</h3>
              </div>
              <p className="text-xs leading-relaxed text-zinc-400">
                Para mantener un catálogo limpio y ordenado, toda publicación exige fotografía con{' '}
                <strong className="text-zinc-200">fondo blanco verificado automáticamente</strong>, buena iluminación, producto centrado y resolución mínima de 500×500 px.
              </p>
            </div>

            <div className="rounded-2xl border border-zinc-800/80 bg-[#131316] p-5 space-y-2">
              <div className="flex items-center gap-2 text-white">
                <Clock className="w-4 h-4 text-amber-400" />
                <h3 className="text-sm font-semibold">Regla de comisión del 5% y plazo de 24 horas</h3>
              </div>
              <p className="text-xs leading-relaxed text-zinc-400">
                Publicar es gratis. Una vez concretada la venta de un usuario, se genera una comisión del{' '}
                <strong className="text-zinc-200">5%</strong> calculada en USD y Bolívares a tasa BCV, con un{' '}
                <strong className="text-zinc-200">plazo máximo de 24 horas</strong> para cancelarla; pasado ese plazo, la opción de vender se bloquea hasta confirmar el pago.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: MY SALES & 5% COMMISSIONS */}
      {subTab === 'my_sales' && (
        <div className="space-y-6">
          {/* Seller Status Summary */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="rounded-xl border border-zinc-800/90 bg-[#18181b] p-4">
              <p className="text-xs text-zinc-400">Estado de vendedor</p>
              <div className="mt-1.5 flex items-center gap-2">
                {mySellerState?.isBlocked ? (
                  <>
                    <Lock className="w-4 h-4 text-red-400" />
                    <span className="text-sm font-bold text-red-400">Bloqueado (+24h vencido)</span>
                  </>
                ) : (
                  <>
                    <ShieldCheck className="w-4 h-4 text-emerald-400" />
                    <span className="text-sm font-bold text-emerald-400">Habilitado para vender</span>
                  </>
                )}
              </div>
            </div>

            <div className="rounded-xl border border-zinc-800/90 bg-[#18181b] p-4">
              <p className="text-xs text-zinc-400">Artículos publicados</p>
              <p className="mt-1 font-mono text-xl font-bold tabular-nums text-white">
                {myItems.length}
              </p>
            </div>

            <div className="rounded-xl border border-zinc-800/90 bg-[#18181b] p-4">
              <p className="text-xs text-zinc-400">Comisiones 5% por pagar</p>
              <p className="mt-1 font-mono text-xl font-bold tabular-nums text-amber-400">
                {formatUsd(mySellerState?.totalOwedUsd ?? 0)}
              </p>
              <p className="font-mono text-xs text-zinc-400">
                {formatVes(mySellerState?.totalOwedUsd ?? 0, bcvRate.rate)}
              </p>
            </div>
          </div>

          {/* My Commissions List */}
          <div className="rounded-2xl border border-zinc-800/90 bg-[#18181b] overflow-hidden">
            <div className="border-b border-zinc-800 px-5 py-3.5">
              <h3 className="text-sm font-semibold text-white">
                Historial de comisiones por ventas concretadas (5%)
              </h3>
            </div>

            {myCommissions.length === 0 ? (
              <div className="p-8 text-center text-sm text-zinc-400">
                {isDirector
                  ? 'Como administrador, tus artículos personales no generan comisión.'
                  : 'Todavía no tienes comisiones pendientes ni registradas.'}
              </div>
            ) : (
              <div className="divide-y divide-zinc-800/80">
                {myCommissions.map((comm) => {
                  const dueMs = new Date(comm.dueAt).getTime();
                  const remainingMs = dueMs - nowMs;
                  const isOverdue = comm.status !== 'paid' && remainingMs <= 0;

                  return (
                    <div
                      key={comm.id}
                      className="flex flex-wrap items-center justify-between gap-4 p-4 sm:px-5"
                    >
                      <div className="space-y-1 min-w-0">
                        <p className="text-sm font-semibold text-white">{comm.itemTitle}</p>
                        <p className="text-xs text-zinc-400">
                          Comprador: {comm.buyerName} · Venta:{' '}
                          <span className="font-mono text-zinc-200">
                            {formatUsd(comm.saleAmountUsd)}
                          </span>{' '}
                          · Comisión 5%:{' '}
                          <span className="font-mono font-bold text-amber-400">
                            {formatUsd(comm.commissionUsd)} ({formatVes(comm.commissionUsd, bcvRate.rate)})
                          </span>
                        </p>
                        {comm.paymentReference && (
                          <p className="text-xs text-blue-300">
                            Pago reportado: {comm.paymentMethod} · Ref.{' '}
                            <span className="font-mono">{comm.paymentReference}</span>
                          </p>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                        {comm.status === 'paid' ? (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-400">
                            <CheckCircle2 className="w-4 h-4" />
                            <span>Pagada y verificada</span>
                          </span>
                        ) : (
                          <>
                            <span
                              className={`font-mono text-xs font-semibold tabular-nums ${
                                isOverdue ? 'text-red-400' : 'text-amber-300'
                              }`}
                            >
                              {isOverdue
                                ? 'PLAZO 24H VENCIDO'
                                : `Restan ${formatCountdown(remainingMs)}`}
                            </span>

                            {comm.status === 'reported' ? (
                              <span className="rounded-lg border border-blue-500/40 bg-blue-600/15 px-3 py-1.5 text-xs font-medium text-blue-300">
                                En revisión del Admin
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => {
                                  setReportingCommission(comm);
                                  setPayRef('');
                                }}
                                className="h-9 rounded-lg bg-blue-600 px-3.5 text-xs font-semibold text-white hover:bg-blue-500"
                              >
                                Reportar pago 5%
                              </button>
                            )}
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* My Published Items */}
          <div className="rounded-2xl border border-zinc-800/90 bg-[#18181b] overflow-hidden">
            <div className="border-b border-zinc-800 px-5 py-3.5">
              <h3 className="text-sm font-semibold text-white">Mis publicaciones ({myItems.length})</h3>
            </div>
            {myItems.length === 0 ? (
              <div className="p-8 text-center text-sm text-zinc-400">
                Aún no has publicado artículos en la tienda.
              </div>
            ) : (
              <div className="divide-y divide-zinc-800/80">
                {myItems.map((item) => (
                  <div
                    key={item.id}
                    className="flex flex-wrap items-center justify-between gap-4 p-4 sm:px-5"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="h-12 w-12 shrink-0 overflow-hidden rounded-lg bg-white p-1">
                        <StoreProductImage item={item} className="!p-0" />
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-white">{item.title}</p>
                        <p className="font-mono text-xs text-zinc-400">
                          {formatUsd(item.priceUsd)} · {formatVes(item.priceUsd, bcvRate.rate)} ·{' '}
                          {item.condition}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span
                        className={`text-xs font-semibold ${
                          item.status === 'sold' ? 'text-amber-400' : 'text-emerald-400'
                        }`}
                      >
                        {item.status === 'sold'
                          ? `Vendido a ${item.buyerName ?? 'comprador'}`
                          : 'Disponible'}
                      </span>
                      {item.status === 'available' && (
                        <button
                          type="button"
                          onClick={() => deleteStoreItem(item.id)}
                          className="flex h-8 w-8 items-center justify-center rounded-lg text-zinc-500 hover:bg-zinc-800 hover:text-red-400"
                          title="Retirar publicación"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: ADMIN COMMISSIONS & 24H SELLER BLOCK CONTROL */}
      {subTab === 'admin_commissions' && isDirector && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-zinc-800/90 bg-[#18181b] p-4">
              <p className="text-xs text-zinc-400">Comisiones 5% cobradas</p>
              <p className="mt-1 font-mono text-xl font-bold tabular-nums text-emerald-400">
                {formatUsd(adminMetrics.totalCollectedUsd)}
              </p>
              <p className="font-mono text-xs text-zinc-500">
                {formatVes(adminMetrics.totalCollectedUsd, bcvRate.rate)}
              </p>
            </div>

            <div className="rounded-xl border border-zinc-800/90 bg-[#18181b] p-4">
              <p className="text-xs text-zinc-400">Comisiones por cobrar</p>
              <p className="mt-1 font-mono text-xl font-bold tabular-nums text-amber-400">
                {formatUsd(adminMetrics.totalPendingUsd)}
              </p>
              <p className="font-mono text-xs text-zinc-500">
                {formatVes(adminMetrics.totalPendingUsd, bcvRate.rate)}
              </p>
            </div>

            <div className="rounded-xl border border-zinc-800/90 bg-[#18181b] p-4">
              <p className="text-xs text-zinc-400">Pagos reportados por verificar</p>
              <p className="mt-1 font-mono text-xl font-bold tabular-nums text-blue-400">
                {adminMetrics.reportedCount}
              </p>
            </div>

            <div className="rounded-xl border border-zinc-800/90 bg-[#18181b] p-4">
              <p className="text-xs text-zinc-400">Vendedores bloqueados (+24h)</p>
              <p className="mt-1 font-mono text-xl font-bold tabular-nums text-red-400">
                {adminMetrics.blockedSellersCount}
              </p>
            </div>
          </div>

          <div className="rounded-2xl border border-zinc-800/90 bg-[#18181b] overflow-hidden">
            <div className="border-b border-zinc-800 px-5 py-3.5">
              <h3 className="text-sm font-semibold text-white">
                Control de comisiones del 5% y desbloqueo de vendedores
              </h3>
            </div>

            {commissions.length === 0 ? (
              <div className="p-8 text-center text-sm text-zinc-400">
                No hay comisiones registradas aún.
              </div>
            ) : (
              <div className="divide-y divide-zinc-800/80">
                {commissions.map((comm) => {
                  const dueMs = new Date(comm.dueAt).getTime();
                  const remainingMs = dueMs - nowMs;
                  const isOverdue = comm.status !== 'paid' && remainingMs <= 0;

                  return (
                    <div
                      key={comm.id}
                      className="flex flex-wrap items-center justify-between gap-4 p-4 sm:px-5"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-sm font-semibold text-white">{comm.sellerName}</p>
                          <span className="text-zinc-600">·</span>
                          <p className="text-xs text-zinc-300">{comm.itemTitle}</p>
                        </div>
                        <p className="text-xs text-zinc-400">
                          Venta: <span className="font-mono text-zinc-200">{formatUsd(comm.saleAmountUsd)}</span> ·
                          Comisión 5%:{' '}
                          <span className="font-mono font-bold text-amber-400">
                            {formatUsd(comm.commissionUsd)} ({formatVes(comm.commissionUsd, bcvRate.rate)})
                          </span>{' '}
                          · Comprador: {comm.buyerName}
                        </p>
                        {comm.paymentReference && (
                          <p className="text-xs text-blue-300">
                            Referencia reportada: {comm.paymentMethod} —{' '}
                            <span className="font-mono font-semibold">{comm.paymentReference}</span>
                          </p>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                        {comm.status === 'paid' ? (
                          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-400">
                            <CheckCircle2 className="w-4 h-4" />
                            <span>Confirmada</span>
                          </span>
                        ) : (
                          <>
                            <span
                              className={`font-mono text-xs font-semibold tabular-nums ${
                                isOverdue ? 'text-red-400' : 'text-amber-300'
                              }`}
                            >
                              {isOverdue
                                ? 'BLOQUEADO (+24H)'
                                : `Vence en ${formatCountdown(remainingMs)}`}
                            </span>

                            <button
                              type="button"
                              onClick={() => confirmCommissionPaid(comm.id)}
                              className="flex h-9 items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 text-xs font-semibold text-white hover:bg-emerald-500 transition whitespace-nowrap"
                            >
                              <Unlock className="w-3.5 h-3.5" />
                              <span>
                                {isOverdue
                                  ? 'Confirmar pago y desbloquear'
                                  : 'Marcar como pagada'}
                              </span>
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
        </div>
      )}

      {/* PRODUCT DETAIL & PURCHASE MODAL */}
      {selectedItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-sm">
          <div className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-zinc-800 bg-[#18181b] shadow-2xl">
            <div className="flex items-center justify-between border-b border-zinc-800 px-5 py-3.5">
              <h2 className="truncate text-sm font-semibold text-white">
                {selectedItem.title}
              </h2>
              <button
                type="button"
                onClick={() => setSelectedItem(null)}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-zinc-400 hover:bg-zinc-800 hover:text-white"
                aria-label="Cerrar"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 overflow-y-auto">
              <StoreProductImage
                item={selectedItem}
                onClick={() => {
                  if (selectedItem.photoUrl || selectedItem.photoStorageId) {
                    openAttachment({
                      id: `store-zoom-${selectedItem.id}`,
                      name: selectedItem.title,
                      type: 'image',
                      url: selectedItem.photoUrl,
                      storageId: selectedItem.photoStorageId,
                      addedAt: selectedItem.createdAt,
                    });
                  }
                }}
              />

              <div className="p-5 flex flex-col justify-between space-y-5">
                <div className="space-y-3.5">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-400">
                    <span className="font-semibold text-blue-400">{selectedItem.category}</span>
                    <span>·</span>
                    <span className="text-zinc-200">{selectedItem.condition}</span>
                    <span>·</span>
                    <span className="inline-flex items-center gap-1 text-emerald-400">
                      <BadgeCheck className="w-3.5 h-3.5" />
                      Foto fondo blanco ({selectedItem.whiteBgScore}%)
                    </span>
                  </div>

                  <div className="rounded-xl border border-zinc-800 bg-[#09090b] p-3.5">
                    <p className="font-mono text-2xl font-bold tabular-nums text-white">
                      {formatUsd(selectedItem.priceUsd)}{' '}
                      <span className="text-xs font-normal text-zinc-400">USD</span>
                    </p>
                    <p className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-amber-400">
                      {formatVes(selectedItem.priceUsd, bcvRate.rate)}{' '}
                      <span className="font-sans text-[11px] font-normal text-zinc-500">
                        (Tasa BCV: Bs. {bcvRate.rate.toLocaleString('es-VE', { minimumFractionDigits: 2 })})
                      </span>
                    </p>
                  </div>

                  <p className="text-sm leading-relaxed text-zinc-300">
                    {selectedItem.description}
                  </p>

                  <div className="rounded-xl border border-zinc-800/80 bg-[#121216] p-3 space-y-1 text-xs">
                    <p className="text-zinc-400">
                      Vendedor: <strong className="text-white">{selectedItem.sellerName}</strong>
                    </p>
                    <p className="flex items-center gap-1.5 text-zinc-400">
                      <Phone className="w-3.5 h-3.5 text-blue-400" />
                      <span>Contacto directo:</span>
                      <span className="font-mono text-zinc-200">{selectedItem.sellerContact}</span>
                    </p>
                    {selectedItem.sellerRole !== 'director' && (
                      <p className="pt-1 text-[11px] text-amber-300/90">
                        Al concretar la compra, el vendedor tendrá 24 horas para cancelar la comisión del 5% (
                        {formatUsd(selectedItem.priceUsd * 0.05)} /{' '}
                        {formatVes(selectedItem.priceUsd * 0.05, bcvRate.rate)}).
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2.5 pt-2">
                  {currentUser?.id === selectedItem.sellerId ? (
                    <div className="w-full rounded-xl border border-zinc-800 bg-[#09090b] px-4 py-2.5 text-center text-xs text-zinc-400">
                      Este artículo es tu publicación activa.
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        if (!currentUser) {
                          setSelectedItem(null);
                          openAuthModal(
                            'register',
                            'Regístrate o inicia sesión para concretar la compra en Tienda CMUSIC.',
                            'store'
                          );
                          return;
                        }
                        handleConfirmPurchase(selectedItem);
                      }}
                      className="flex h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 text-sm font-semibold text-white hover:bg-emerald-500 transition"
                    >
                      <ShoppingCart className="w-4 h-4" />
                      <span>{currentUser ? 'Concretar compra' : 'Registrarme para comprar'}</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* PUBLISH NEW ARTICLE MODAL WITH STRICT WHITE-BACKGROUND VALIDATION */}
      {showPublishModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-sm">
          <div className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-zinc-800 bg-[#18181b] shadow-2xl">
            <div className="flex items-center justify-between border-b border-zinc-800 px-5 py-4">
              <div>
                <h2 className="text-base font-semibold text-white">
                  Publicar artículo en Tienda CMUSIC
                </h2>
                <p className="text-xs text-zinc-400">
                  {isDirector
                    ? 'Publicación oficial del Administrador (0% comisión).'
                    : 'Comisión del 5% al concretar venta · Plazo máximo de pago: 24 horas.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowPublishModal(false)}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-zinc-400 hover:bg-zinc-800 hover:text-white"
                aria-label="Cerrar"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handlePublishSubmit} className="flex-1 overflow-y-auto p-5 space-y-4">
              {/* Photo Upload + Real White-Background Pixel Verification */}
              <div className="rounded-xl border border-zinc-800 bg-[#09090b] p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-semibold text-white">
                      Fotografía del producto (Fondo blanco obligatorio)
                    </p>
                    <p className="text-[11px] text-zinc-400">
                      El sistema analiza automáticamente el contorno para mantener la tienda limpia y ordenada.
                    </p>
                  </div>
                  <input
                    ref={photoInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handlePhotoSelected}
                    className="hidden"
                  />
                  <button
                    type="button"
                    disabled={validatingPhoto}
                    onClick={() => photoInputRef.current?.click()}
                    className="flex h-9 items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 text-xs font-semibold text-white hover:bg-blue-500 transition disabled:opacity-50"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>
                      {validatingPhoto
                        ? 'Verificando foto...'
                        : photoValidation
                          ? 'Cambiar foto'
                          : 'Subir foto'}
                    </span>
                  </button>
                </div>

                {photoValidation ? (
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-12 pt-1">
                    <div className="sm:col-span-4 aspect-square overflow-hidden rounded-xl border border-zinc-800 bg-white p-2 flex items-center justify-center">
                      <img
                        src={photoValidation.previewUrl}
                        alt="Vista previa"
                        className="h-full w-full object-contain"
                      />
                    </div>
                    <div className="sm:col-span-8 space-y-2">
                      {photoValidation.checks.map((chk) => (
                        <div
                          key={chk.id}
                          className={`flex items-start gap-2 rounded-lg border px-3 py-2 text-xs ${
                            chk.passed
                              ? 'border-emerald-500/30 bg-emerald-950/20 text-emerald-200'
                              : 'border-red-500/40 bg-red-950/25 text-red-200'
                          }`}
                        >
                          {chk.passed ? (
                            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                          ) : (
                            <XCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                          )}
                          <div>
                            <p className="font-medium">{chk.label}</p>
                            <p className="text-[11px] opacity-80">{chk.detail}</p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div className="rounded-lg border border-dashed border-zinc-800 px-4 py-5 text-center text-xs text-zinc-500">
                    Requisitos exigidos: fondo blanco limpio (mín. 72% en bordes), buena iluminación, producto centrado, mínimo 500×500 px (JPG, PNG o WebP).
                  </div>
                )}
              </div>

              {/* Article Metadata */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                    Título del artículo o instrumento
                  </label>
                  <input
                    type="text"
                    required
                    value={pubTitle}
                    onChange={(e) => setPubTitle(e.target.value)}
                    placeholder="Ej. Guitarra Eléctrica Fender Squier / Interfaz Focusrite 2i2"
                    className="h-10 w-full rounded-lg border border-zinc-800 bg-[#09090b] px-3 text-sm text-white focus:border-blue-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                    Categoría
                  </label>
                  <select
                    value={pubCategory}
                    onChange={(e) => setPubCategory(e.target.value as StoreCategory)}
                    className="h-10 w-full rounded-lg border border-zinc-800 bg-[#09090b] px-3 text-xs text-white focus:border-blue-500 focus:outline-none"
                  >
                    {STORE_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                    Estado / Condición
                  </label>
                  <select
                    value={pubCondition}
                    onChange={(e) => setPubCondition(e.target.value as StoreItemCondition)}
                    className="h-10 w-full rounded-lg border border-zinc-800 bg-[#09090b] px-3 text-xs text-white focus:border-blue-500 focus:outline-none"
                  >
                    {STORE_CONDITIONS.map((cond) => (
                      <option key={cond} value={cond}>
                        {cond}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                    Precio en Dólares (USD $)
                  </label>
                  <input
                    type="number"
                    required
                    min={1}
                    step="0.01"
                    value={pubPriceUsd}
                    onChange={(e) => setPubPriceUsd(e.target.value)}
                    placeholder="Ej. 150.00"
                    className="h-10 w-full rounded-lg border border-zinc-800 bg-[#09090b] px-3 font-mono text-sm tabular-nums text-white focus:border-blue-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                    Teléfono / WhatsApp de contacto
                  </label>
                  <input
                    type="text"
                    required
                    value={pubContact}
                    onChange={(e) => setPubContact(e.target.value)}
                    placeholder="Ej. +58 412-555-0199"
                    className="h-10 w-full rounded-lg border border-zinc-800 bg-[#09090b] px-3 font-mono text-xs text-white focus:border-blue-500 focus:outline-none"
                  />
                </div>
              </div>

              {/* Live BCV & 5% Commission Calculator Preview */}
              {previewPriceUsd > 0 && (
                <div className="rounded-xl border border-zinc-800 bg-[#121216] px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div>
                    <span className="text-zinc-400">Precio en Bolívares (BCV): </span>
                    <strong className="font-mono text-amber-400">
                      {formatVes(previewPriceUsd, bcvRate.rate)}
                    </strong>
                  </div>
                  <div>
                    {isDirector ? (
                      <span className="text-emerald-400 font-medium">
                        Comisión Admin: $0.00 (Exento)
                      </span>
                    ) : (
                      <span className="text-zinc-300">
                        Comisión al vender (5%):{' '}
                        <strong className="font-mono text-white">
                          {formatUsd(previewCommissionUsd)} ({formatVes(previewCommissionUsd, bcvRate.rate)})
                        </strong>
                      </span>
                    )}
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                  Descripción detallada
                </label>
                <textarea
                  rows={3}
                  value={pubDescription}
                  onChange={(e) => setPubDescription(e.target.value)}
                  placeholder="Describe modelo, estado, accesorios incluidos y ciudad de entrega..."
                  className="w-full rounded-xl border border-zinc-800 bg-[#09090b] p-3 text-xs text-white focus:border-blue-500 focus:outline-none"
                />
              </div>

              {pubError && (
                <div className="flex items-start gap-2 rounded-lg border border-red-500/40 bg-red-950/30 px-3 py-2 text-xs text-red-200">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-red-400" />
                  <span>{pubError}</span>
                </div>
              )}

              <div className="flex items-center justify-end gap-2.5 border-t border-zinc-800 pt-4">
                <button
                  type="button"
                  onClick={() => setShowPublishModal(false)}
                  className="h-10 rounded-lg border border-zinc-800 px-4 text-xs font-medium text-zinc-300 hover:bg-zinc-800"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={publishing || !photoValidation?.valid}
                  className="h-10 rounded-lg bg-blue-600 px-5 text-xs font-semibold text-white hover:bg-blue-500 transition disabled:opacity-45"
                >
                  {publishing ? 'Publicando...' : 'Publicar en Tienda'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* REPORT 5% COMMISSION PAYMENT MODAL */}
      {reportingCommission && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-zinc-800 bg-[#18181b] shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between border-b border-zinc-800 px-5 py-4">
              <h3 className="text-sm font-semibold text-white">
                Reportar pago de comisión (5%)
              </h3>
              <button
                type="button"
                onClick={() => setReportingCommission(null)}
                className="text-zinc-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleReportCommissionSubmit} className="p-5 space-y-4">
              <div className="rounded-xl border border-zinc-800 bg-[#09090b] p-3.5 space-y-1 text-xs">
                <p className="font-semibold text-white">{reportingCommission.itemTitle}</p>
                <p className="text-zinc-400">
                  Monto comisión 5%:{' '}
                  <strong className="font-mono text-amber-400">
                    {formatUsd(reportingCommission.commissionUsd)} ·{' '}
                    {formatVes(reportingCommission.commissionUsd, bcvRate.rate)}
                  </strong>
                </p>
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                  Método de pago
                </label>
                <select
                  value={payMethod}
                  onChange={(e) =>
                    setPayMethod(
                      e.target.value as NonNullable<CommissionRecord['paymentMethod']>
                    )
                  }
                  className="h-10 w-full rounded-lg border border-zinc-800 bg-[#09090b] px-3 text-xs text-white focus:border-blue-500 focus:outline-none"
                >
                  <option value="Pago Móvil">Pago Móvil (Bs. tasa BCV)</option>
                  <option value="Transferencia Bs.">Transferencia Bancaria Bs.</option>
                  <option value="Zelle / Divisas">Zelle / Divisas USD</option>
                  <option value="Efectivo">Efectivo</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                  Número de referencia o comprobante
                </label>
                <input
                  type="text"
                  required
                  value={payRef}
                  onChange={(e) => setPayRef(e.target.value)}
                  placeholder="Ej. 004829173"
                  className="h-10 w-full rounded-lg border border-zinc-800 bg-[#09090b] px-3 font-mono text-sm text-white focus:border-blue-500 focus:outline-none"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setReportingCommission(null)}
                  className="h-9 rounded-lg border border-zinc-800 px-4 text-xs text-zinc-300 hover:bg-zinc-800"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="h-9 rounded-lg bg-emerald-600 px-4 text-xs font-semibold text-white hover:bg-emerald-500"
                >
                  Enviar comprobante
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
