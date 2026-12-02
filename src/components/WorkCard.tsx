import React, { useEffect, useState } from 'react';
import { ChevronDown, ChevronUp, ExternalLink, MessageSquare, ZoomIn } from 'lucide-react';
import { MpiWorkWithStats, WorkComment } from '../types/mpi';
import { sanitizeExternalUrl } from '../lib/mpiUtils';
import { subscribeWorkComments } from '../lib/mpiRepository';
import { WorkPreviewImage } from './WorkPreviewImage';
import { WorkCommentsSection } from './WorkCommentsSection';

interface WorkCardProps {
  work: MpiWorkWithStats;
  isAdmin: boolean;
  starterComments?: WorkComment[];
  onAddStarterComment?: (workId: string, comment: WorkComment) => void;
  onDeleteStarterComment?: (workId: string, commentId: string) => void;
  onNotify?: (type: 'success' | 'error' | 'info', message: string) => void;
  onZoom: (work: MpiWorkWithStats) => void;
  onOpenApp: (work: MpiWorkWithStats) => void;
  onSelectLabel?: (label: string) => void;
}

export const WorkCard: React.FC<WorkCardProps> = ({
  work,
  isAdmin,
  starterComments = [],
  onAddStarterComment,
  onDeleteStarterComment,
  onNotify,
  onZoom,
  onOpenApp,
  onSelectLabel,
}) => {
  const [isCommentsOpen, setIsCommentsOpen] = useState(false);
  const [cloudComments, setCloudComments] = useState<WorkComment[]>([]);

  useEffect(() => {
    if (work.isStarterPreview) {
      setCloudComments([]);
      return;
    }
    const unsub = subscribeWorkComments(work.id, (items) => {
      setCloudComments(items);
    });
    return () => unsub();
  }, [work.id, work.isStarterPreview]);

  const comments = work.isStarterPreview ? starterComments : cloudComments;
  const safeAppUrl = sanitizeExternalUrl(work.appUrl);

  return (
    <article className="bg-white border border-slate-200 hover:border-slate-300 rounded-2xl overflow-hidden flex flex-col shadow-[0_1px_3px_rgba(15,23,42,0.04)] hover:shadow-[0_14px_30px_-10px_rgba(15,23,42,0.12)] transition-all duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] hover:-translate-y-1">
      {/* 4:3 Preview Thumbnail with Zoom Trigger */}
      <div className="relative aspect-[4/3] bg-slate-100 overflow-hidden border-b border-slate-200/80 group">
        <button
          type="button"
          onClick={() => onZoom(work)}
          aria-label={`Perbesar pratinjau ${work.title}`}
          className="w-full h-full block text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700 cursor-pointer"
        >
          <WorkPreviewImage
            src={work.previewImageUrl}
            originalDriveUrl={work.originalDriveUrl}
            alt={`Pratinjau aplikasi ${work.title}`}
            title={work.title}
            category={work.category}
            className="transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-[1.03]"
          />
          <span className="absolute inset-0 bg-slate-950/0 group-hover:bg-slate-950/15 transition-colors duration-200" />
          <span className="absolute bottom-3 right-3 inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-slate-950/80 backdrop-blur-xs rounded-lg opacity-90 md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100 transition-opacity duration-150 whitespace-nowrap">
            <ZoomIn className="w-3.5 h-3.5" />
            <span>Detail &amp; Perbesar</span>
          </span>
        </button>
      </div>

      {/* Card Body */}
      <div className="p-5 sm:p-6 flex-1 flex flex-col">
        {/* Clean Unboxed Metadata Line (Zero-Pill) */}
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 mb-2">
          <span className="font-semibold text-blue-700">{work.category}</span>
          <span aria-hidden="true" className="text-slate-300">·</span>
          <span className="truncate max-w-[26ch]">{work.schoolName}</span>
        </div>

        <h3 className="text-lg font-bold text-slate-900 tracking-tight text-balance leading-snug mb-1.5">
          <button
            type="button"
            onClick={() => onZoom(work)}
            className="text-left hover:text-blue-700 transition-colors cursor-pointer"
          >
            {work.title}
          </button>
        </h3>

        <p className="text-xs font-medium text-slate-600 mb-3">
          Karya {work.creatorName}
        </p>

        <p className="text-sm text-slate-600 leading-relaxed line-clamp-3 mb-4 flex-1">
          {work.description}
        </p>

        {/* Auto-Labels as Unboxed Inline Text */}
        {work.autoLabels.length > 0 && (
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-500 mb-5">
            {work.autoLabels.map((label, idx) => (
              <React.Fragment key={label}>
                {idx > 0 && <span aria-hidden="true" className="text-slate-300">·</span>}
                <button
                  type="button"
                  onClick={() => onSelectLabel?.(label)}
                  className="hover:text-blue-700 transition-colors text-left cursor-pointer"
                >
                  #{label}
                </button>
              </React.Fragment>
            ))}
          </div>
        )}

        {/* Footer: Click Analytics, Comment Toggle & Direct App Link */}
        <div className="pt-4 border-t border-slate-100 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 text-xs text-slate-500 min-w-0">
            <span className="font-mono tabular-nums whitespace-nowrap shrink-0">
              {work.clicks.toLocaleString('id-ID')} klik
            </span>
            <span aria-hidden="true" className="text-slate-300">·</span>
            <button
              type="button"
              onClick={() => setIsCommentsOpen((prev) => !prev)}
              aria-expanded={isCommentsOpen}
              className={`inline-flex items-center gap-1 font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                isCommentsOpen ? 'text-blue-700' : 'text-slate-600 hover:text-blue-700'
              }`}
            >
              <MessageSquare className="w-3.5 h-3.5" />
              <span className="font-mono tabular-nums">{comments.length}</span>
              <span>komentar</span>
              {isCommentsOpen ? (
                <ChevronUp className="w-3.5 h-3.5" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" />
              )}
            </button>
          </div>

          {safeAppUrl ? (
            <a
              href={safeAppUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => onOpenApp(work)}
              className="group/btn inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <span>Buka Aplikasi</span>
              <ExternalLink className="w-3.5 h-3.5 transition-transform duration-150 group-hover/btn:translate-x-0.5 group-hover/btn:-translate-y-0.5" />
            </a>
          ) : (
            <span className="text-xs text-slate-400 whitespace-nowrap">Tautan belum tersedia</span>
          )}
        </div>

        {/* Inline Public Feedback & Appreciation Drawer */}
        {isCommentsOpen && (
          <div className="mt-4 -mx-5 sm:-mx-6 -mb-5 sm:-mb-6 px-5 sm:px-6 py-4 bg-slate-50/85 border-t border-slate-200/90 animate-mpi-enter">
            <p className="text-xs font-semibold text-slate-800 mb-3">
              Komentar &amp; Apresiasi Pengunjung
            </p>
            <WorkCommentsSection
              workId={work.id}
              isStarterPreview={work.isStarterPreview}
              isAdmin={isAdmin}
              commentsOverride={comments}
              starterComments={starterComments}
              onAddStarterComment={onAddStarterComment}
              onDeleteStarterComment={onDeleteStarterComment}
              onNotify={onNotify}
              compact
            />
          </div>
        )}
      </div>
    </article>
  );
};
