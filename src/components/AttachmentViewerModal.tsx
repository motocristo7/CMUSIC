import React, { useEffect, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
  RotateCcw,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { getFileBlob } from '../utils/fileStorage';
import { detectAudioPlatform } from '../utils/mediaLinks';

export const AttachmentViewerModal: React.FC = () => {
  const { previewAttachment, closeAttachment } = useApp();
  const [resolvedUrl, setResolvedUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [pdfPage, setPdfPage] = useState(1);

  useEffect(() => {
    if (!previewAttachment) {
      setResolvedUrl(null);
      return;
    }

    setZoom(1);
    setPdfPage(1);
    let objectUrl: string | null = null;
    let active = true;

    async function resolveSource() {
      if (!previewAttachment) return;
      if (previewAttachment.url) {
        setResolvedUrl(previewAttachment.url);
        return;
      }
      if (previewAttachment.storageId) {
        setLoading(true);
        try {
          const blob = await getFileBlob(previewAttachment.storageId);
          if (blob && active) {
            objectUrl = URL.createObjectURL(blob);
            setResolvedUrl(objectUrl);
          }
        } finally {
          if (active) setLoading(false);
        }
      }
    }

    resolveSource();

    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeAttachment();
    };
    window.addEventListener('keydown', handleKey);

    return () => {
      active = false;
      window.removeEventListener('keydown', handleKey);
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [previewAttachment, closeAttachment]);

  if (!previewAttachment) return null;

  const isPdf = previewAttachment.type === 'pdf';
  const isAudioLink = previewAttachment.type === 'audio_link';
  const isLink = previewAttachment.type === 'link' || isAudioLink;
  const detectedAudio =
    isAudioLink && resolvedUrl ? detectAudioPlatform(resolvedUrl) : null;

  return (
    <div
      className="fixed inset-0 z-[60] flex flex-col bg-black/95 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-label={previewAttachment.name}
    >
      {/* Top Modal Controls */}
      <div className="flex items-center justify-between gap-4 border-b border-zinc-800 bg-[#09090b] px-4 py-3 sm:px-6">
        <div className="min-w-0">
          <h3 className="truncate text-sm font-semibold text-white sm:text-base">
            {previewAttachment.name}
          </h3>
          <p className="text-xs text-zinc-400">
            {isPdf
              ? 'Documento PDF'
              : isAudioLink
                ? previewAttachment.platform || detectedAudio?.platform || 'Plataforma de Audio'
                : isLink
                  ? 'Enlace externo'
                  : 'Foto / Partitura'}{' '}
            · Agregado {previewAttachment.addedAt}
          </p>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {!isLink && (
            <>
              <button
                type="button"
                onClick={() => setZoom((z) => Math.max(0.5, Number((z - 0.25).toFixed(2))))}
                className="flex h-10 w-10 items-center justify-center rounded-lg border border-zinc-800 bg-zinc-900 text-zinc-200 hover:bg-zinc-800"
                title="Alejar"
              >
                <ZoomOut className="w-4 h-4" />
              </button>
              <span className="hidden sm:inline-block w-12 text-center font-mono text-xs tabular-nums text-zinc-300">
                {Math.round(zoom * 100)}%
              </span>
              <button
                type="button"
                onClick={() => setZoom((z) => Math.min(3, Number((z + 0.25).toFixed(2))))}
                className="flex h-10 w-10 items-center justify-center rounded-lg border border-zinc-800 bg-zinc-900 text-zinc-200 hover:bg-zinc-800"
                title="Acercar"
              >
                <ZoomIn className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setZoom(1)}
                className="flex h-10 w-10 items-center justify-center rounded-lg border border-zinc-800 bg-zinc-900 text-zinc-200 hover:bg-zinc-800"
                title="Restablecer zoom"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
            </>
          )}

          {isPdf && (
            <div className="flex items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-900 px-1.5 py-1">
              <button
                type="button"
                onClick={() => setPdfPage((p) => Math.max(1, p - 1))}
                className="flex h-8 w-8 items-center justify-center rounded text-zinc-200 hover:bg-zinc-800"
                title="Página anterior"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="px-1 font-mono text-xs tabular-nums text-zinc-300">Pág. {pdfPage}</span>
              <button
                type="button"
                onClick={() => setPdfPage((p) => p + 1)}
                className="flex h-8 w-8 items-center justify-center rounded text-zinc-200 hover:bg-zinc-800"
                title="Página siguiente"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          )}

          {resolvedUrl && !isLink && (
            <a
              href={resolvedUrl}
              download={previewAttachment.name}
              className="flex h-10 items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-900 px-3 text-xs font-medium text-zinc-200 hover:bg-zinc-800"
            >
              <Download className="w-4 h-4" />
              <span className="hidden md:inline">Descargar</span>
            </a>
          )}

          <button
            type="button"
            onClick={closeAttachment}
            className="flex h-10 w-10 items-center justify-center rounded-lg bg-zinc-800 text-white hover:bg-zinc-700"
            aria-label="Cerrar visor"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Viewport */}
      <div className="flex-1 overflow-auto p-4 sm:p-6 flex items-start justify-center">
        {loading && (
          <div className="my-auto text-sm text-zinc-400">Cargando documento...</div>
        )}

        {!loading && isLink && resolvedUrl && /^https?:\/\//i.test(resolvedUrl) && (
          <div className="my-auto w-full max-w-2xl rounded-2xl border border-zinc-800 bg-[#18181b] p-5 sm:p-6 space-y-4 text-center">
            {detectedAudio?.embedUrl && (
              <div className="overflow-hidden rounded-xl border border-zinc-800 bg-black">
                <iframe
                  src={detectedAudio.embedUrl}
                  title={previewAttachment.name}
                  className="w-full border-0"
                  style={{ height: detectedAudio.kind === 'youtube' ? 360 : 152 }}
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                />
              </div>
            )}
            <p className="text-sm text-zinc-300">
              {isAudioLink
                ? `Enlace de audio en ${previewAttachment.platform || detectedAudio?.platform || 'plataforma externa'}.`
                : 'Este adjunto es un recurso externo de partitura o cifrado.'}
            </p>
            <p className="truncate font-mono text-xs text-zinc-400">{resolvedUrl}</p>
            <a
              href={resolvedUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-blue-500"
            >
              <ExternalLink className="w-4 h-4" />
              <span>
                {isAudioLink
                  ? `Abrir en ${previewAttachment.platform || detectedAudio?.platform || 'plataforma'}`
                  : 'Abrir recurso externo'}
              </span>
            </a>
          </div>
        )}

        {!loading && isPdf && resolvedUrl && (
          <div
            className="w-full max-w-5xl h-[82vh] overflow-hidden rounded-xl border border-zinc-800 bg-zinc-900 origin-top transition-transform"
            style={{ transform: `scale(${zoom})` }}
          >
            <iframe
              key={`${resolvedUrl}#page=${pdfPage}`}
              src={`${resolvedUrl}#page=${pdfPage}&zoom=${Math.round(zoom * 100)}`}
              title={previewAttachment.name}
              className="h-full w-full border-0"
            />
          </div>
        )}

        {!loading && !isPdf && !isLink && resolvedUrl && (
          <div className="inline-block overflow-visible">
            <img
              src={resolvedUrl}
              alt={previewAttachment.name}
              referrerPolicy="no-referrer"
              style={{
                width: `${Math.round(820 * zoom)}px`,
                maxWidth: zoom === 1 ? '100%' : 'none',
              }}
              className="rounded-lg border border-zinc-800 bg-white shadow-2xl transition-all duration-150"
            />
          </div>
        )}

        {!loading && !resolvedUrl && (
          <div className="my-auto text-sm text-zinc-400">
            No se pudo cargar el archivo seleccionado.
          </div>
        )}
      </div>
    </div>
  );
};
