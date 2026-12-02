import React, { useEffect, useState } from 'react';
import { ExternalLink, RotateCcw, X, ZoomIn, ZoomOut } from 'lucide-react';
import { MpiWorkWithStats, WorkComment } from '../types/mpi';
import { sanitizeExternalUrl } from '../lib/mpiUtils';
import { WorkPreviewImage } from './WorkPreviewImage';
import { WorkCommentsSection } from './WorkCommentsSection';

interface ImageZoomModalProps {
  work: MpiWorkWithStats | null;
  isAdmin: boolean;
  starterComments?: WorkComment[];
  onAddStarterComment?: (workId: string, comment: WorkComment) => void;
  onDeleteStarterComment?: (workId: string, commentId: string) => void;
  onNotify?: (type: 'success' | 'error' | 'info', message: string) => void;
  onClose: () => void;
  onOpenApp: (work: MpiWorkWithStats) => void;
}

const ZOOM_STEPS = [1, 1.5, 2, 2.5];

export const ImageZoomModal: React.FC<ImageZoomModalProps> = ({
  work,
  isAdmin,
  starterComments = [],
  onAddStarterComment,
  onDeleteStarterComment,
  onNotify,
  onClose,
  onOpenApp,
}) => {
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [dragOrigin, setDragOrigin] = useState({ x: 0, y: 0 });

  useEffect(() => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  }, [work?.id]);

  useEffect(() => {
    if (!work) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      } else if (e.key === '+' || e.key === '=') {
        const activeTag = document.activeElement?.tagName;
        if (activeTag === 'INPUT' || activeTag === 'TEXTAREA') return;
        setZoom((prev) => {
          const next = ZOOM_STEPS.find((z) => z > prev);
          return next ?? prev;
        });
      } else if (e.key === '-') {
        const activeTag = document.activeElement?.tagName;
        if (activeTag === 'INPUT' || activeTag === 'TEXTAREA') return;
        setZoom((prev) => {
          const reversed = [...ZOOM_STEPS].reverse();
          const next = reversed.find((z) => z < prev);
          if (!next || next <= 1) setPan({ x: 0, y: 0 });
          return next ?? prev;
        });
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [work, onClose]);

  if (!work) return null;

  const safeAppUrl = sanitizeExternalUrl(work.appUrl);

  const handleZoomIn = () => {
    const next = ZOOM_STEPS.find((z) => z > zoom);
    if (next) setZoom(next);
  };

  const handleZoomOut = () => {
    const next = [...ZOOM_STEPS].reverse().find((z) => z < zoom);
    if (next) {
      setZoom(next);
      if (next <= 1) setPan({ x: 0, y: 0 });
    }
  };

  const handleReset = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (zoom <= 1) return;
    setIsDragging(true);
    setDragOrigin({ x: e.clientX - pan.x, y: e.clientY - pan.y });
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDragging || zoom <= 1) return;
    const limit = 220 * (zoom - 1);
    const nextX = Math.max(-limit, Math.min(limit, e.clientX - dragOrigin.x));
    const nextY = Math.max(-limit, Math.min(limit, e.clientY - dragOrigin.y));
    setPan({ x: nextX, y: nextY });
  };

  const handlePointerUp = () => {
    setIsDragging(false);
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (e.deltaY < 0) {
      handleZoomIn();
    } else {
      handleZoomOut();
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-4 md:p-8"
      role="dialog"
      aria-modal="true"
      aria-labelledby="zoom-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-6xl bg-white rounded-2xl overflow-hidden border border-slate-200 shadow-2xl grid grid-cols-1 lg:grid-cols-12 max-h-[92vh] animate-mpi-enter"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Left/Main Viewport: Interactive Zoomable Image */}
        <div className="lg:col-span-7 bg-slate-900 relative flex flex-col min-h-[300px] sm:min-h-[400px] lg:min-h-[560px]">
          <div className="absolute top-4 left-4 right-4 z-10 flex items-center justify-between gap-2 pointer-events-none">
            <div className="inline-flex items-center gap-1 bg-slate-950/80 border border-white/15 rounded-lg p-1 pointer-events-auto">
              <button
                type="button"
                onClick={handleZoomOut}
                disabled={zoom <= 1}
                aria-label="Perkecil gambar"
                className="p-2 text-white hover:bg-white/10 disabled:opacity-40 rounded-md transition-colors"
              >
                <ZoomOut className="w-4 h-4" />
              </button>
              <span className="px-2 text-xs font-mono tabular-nums text-white select-none">
                {Math.round(zoom * 100)}%
              </span>
              <button
                type="button"
                onClick={handleZoomIn}
                disabled={zoom >= 2.5}
                aria-label="Perbesar gambar"
                className="p-2 text-white hover:bg-white/10 disabled:opacity-40 rounded-md transition-colors"
              >
                <ZoomIn className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={handleReset}
                disabled={zoom === 1 && pan.x === 0 && pan.y === 0}
                aria-label="Reset ukuran gambar"
                className="p-2 text-white hover:bg-white/10 disabled:opacity-40 rounded-md transition-colors"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup pratinjau"
              className="p-2.5 bg-slate-950/80 hover:bg-slate-950 text-white border border-white/15 rounded-lg transition-colors pointer-events-auto"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div
            className={`flex-1 overflow-hidden flex items-center justify-center select-none ${
              zoom > 1 ? (isDragging ? 'cursor-grabbing' : 'cursor-grab') : 'cursor-zoom-in'
            }`}
            onWheel={handleWheel}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            onClick={() => {
              if (zoom === 1) setZoom(1.5);
            }}
          >
            <div
              className="w-full h-full flex items-center justify-center transition-transform duration-150 ease-out"
              style={{
                transform: `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${zoom})`,
              }}
            >
              <WorkPreviewImage
                src={work.previewImageUrl}
                originalDriveUrl={work.originalDriveUrl}
                alt={`Pratinjau ${work.title}`}
                title={work.title}
                category={work.category}
                className="max-h-[75vh] object-contain bg-slate-950"
              />
            </div>
          </div>

          <div className="px-4 py-2.5 bg-slate-950/90 text-xs text-slate-300 flex items-center justify-between border-t border-white/10">
            <span>Gunakan gulir tetikus atau tombol +/- untuk memperbesar, seret untuk menggeser</span>
            <span className="font-mono hidden sm:inline">ESC untuk menutup</span>
          </div>
        </div>

        {/* Right Metadata, Comments & Direct Launch Panel */}
        <div className="lg:col-span-5 p-6 md:p-7 flex flex-col justify-between bg-white overflow-y-auto max-h-[92vh]">
          <div className="space-y-5">
            <div>
              <div className="flex items-center gap-2 text-xs font-medium text-blue-700 mb-2">
                <span>{work.category}</span>
                <span aria-hidden="true" className="text-slate-300">·</span>
                <span className="font-mono tabular-nums text-slate-500">
                  {work.clicks.toLocaleString('id-ID')} klik
                </span>
              </div>

              <h2
                id="zoom-modal-title"
                className="text-xl font-bold text-slate-900 tracking-tight text-balance mb-3"
              >
                {work.title}
              </h2>

              <div className="space-y-1 pb-4 border-b border-slate-200 text-xs">
                <div className="flex items-baseline justify-between gap-4">
                  <span className="text-slate-500 shrink-0">Pembuat</span>
                  <span className="font-medium text-slate-900 text-right">{work.creatorName}</span>
                </div>
                <div className="flex items-baseline justify-between gap-4">
                  <span className="text-slate-500 shrink-0">Asal Sekolah</span>
                  <span className="font-medium text-slate-900 text-right">{work.schoolName}</span>
                </div>
              </div>
            </div>

            <p className="text-sm text-slate-600 leading-relaxed">
              {work.description}
            </p>

            {work.autoLabels.length > 0 && (
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
                {work.autoLabels.map((label, idx) => (
                  <React.Fragment key={label}>
                    {idx > 0 && <span aria-hidden="true" className="text-slate-300">·</span>}
                    <span>#{label}</span>
                  </React.Fragment>
                ))}
              </div>
            )}

            <div className="pt-4 border-t border-slate-200">
              <p className="text-xs font-bold text-slate-900 mb-3">
                Komentar & Apresiasi Pengunjung
              </p>
              <WorkCommentsSection
                workId={work.id}
                isStarterPreview={work.isStarterPreview}
                isAdmin={isAdmin}
                starterComments={starterComments}
                onAddStarterComment={onAddStarterComment}
                onDeleteStarterComment={onDeleteStarterComment}
                onNotify={onNotify}
                compact
              />
            </div>
          </div>

          <div className="pt-4 mt-5 border-t border-slate-200 flex flex-col gap-3">
            {safeAppUrl ? (
              <a
                href={safeAppUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => onOpenApp(work)}
                className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap"
              >
                <span>Buka Aplikasi MPI</span>
                <ExternalLink className="w-4 h-4" />
              </a>
            ) : (
              <span className="text-xs text-red-600">Tautan aplikasi tidak tersedia</span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
