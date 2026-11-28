import React, { useEffect, useState } from 'react';
import { Send, Trash2 } from 'lucide-react';
import { WorkComment } from '../types/mpi';
import {
  addWorkComment,
  deleteWorkComment,
  subscribeWorkComments,
} from '../lib/mpiRepository';

interface WorkCommentsSectionProps {
  workId: string;
  isStarterPreview?: boolean;
  isAdmin: boolean;
  commentsOverride?: WorkComment[];
  starterComments?: WorkComment[];
  onAddStarterComment?: (workId: string, comment: WorkComment) => void;
  onDeleteStarterComment?: (workId: string, commentId: string) => void;
  onNotify?: (type: 'success' | 'error' | 'info', message: string) => void;
  compact?: boolean;
}

function formatCommentDate(date: Date | null): string {
  if (!date) return 'Baru saja';
  return date.toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export const WorkCommentsSection: React.FC<WorkCommentsSectionProps> = ({
  workId,
  isStarterPreview = false,
  isAdmin,
  commentsOverride,
  starterComments = [],
  onAddStarterComment,
  onDeleteStarterComment,
  onNotify,
  compact = false,
}) => {
  const [cloudComments, setCloudComments] = useState<WorkComment[]>([]);
  const [authorName, setAuthorName] = useState('');
  const [affiliation, setAffiliation] = useState('');
  const [message, setMessage] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (isStarterPreview || commentsOverride !== undefined) {
      setCloudComments([]);
      return;
    }
    const unsub = subscribeWorkComments(workId, (items) => {
      setCloudComments(items);
    });
    return () => unsub();
  }, [workId, isStarterPreview, commentsOverride]);

  const comments = isStarterPreview
    ? starterComments
    : commentsOverride ?? cloudComments;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanAuthor = authorName.trim();
    const cleanAffiliation = affiliation.trim();
    const cleanMessage = message.trim();

    if (cleanAuthor.length < 2) {
      onNotify?.('error', 'Masukkan nama Anda (minimal 2 karakter).');
      return;
    }
    if (cleanMessage.length < 3) {
      onNotify?.('error', 'Tulis masukan atau apresiasi minimal 3 karakter.');
      return;
    }

    setIsSubmitting(true);
    try {
      if (isStarterPreview) {
        onAddStarterComment?.(workId, {
          id: `local_${Date.now().toString(36)}`,
          workId,
          authorName: cleanAuthor.slice(0, 80),
          affiliation: cleanAffiliation.slice(0, 100),
          message: cleanMessage.slice(0, 500),
          createdAt: new Date(),
        });
      } else {
        await addWorkComment(workId, {
          authorName: cleanAuthor,
          affiliation: cleanAffiliation,
          message: cleanMessage,
        });
      }
      setMessage('');
      onNotify?.('success', 'Apresiasi dan komentar Anda berhasil dikirim.');
    } catch (err) {
      onNotify?.('error', err instanceof Error ? err.message : 'Gagal mengirim komentar.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = async (commentId: string) => {
    if (!isAdmin) return;
    try {
      if (isStarterPreview) {
        onDeleteStarterComment?.(workId, commentId);
      } else {
        await deleteWorkComment(workId, commentId);
      }
      onNotify?.('info', 'Komentar telah dihapus.');
    } catch (err) {
      onNotify?.('error', err instanceof Error ? err.message : 'Gagal menghapus komentar.');
    }
  };

  return (
    <div className={compact ? 'space-y-4' : 'space-y-5'}>
      {/* Comment Input Form */}
      <form onSubmit={handleSubmit} className="space-y-2.5">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <input
            type="text"
            required
            maxLength={80}
            value={authorName}
            onChange={(e) => setAuthorName(e.target.value)}
            placeholder="Nama Anda"
            aria-label="Nama pemberi komentar"
            className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700 focus:bg-white"
          />
          <input
            type="text"
            maxLength={100}
            value={affiliation}
            onChange={(e) => setAffiliation(e.target.value)}
            placeholder="Sekolah / Peran (opsional)"
            aria-label="Asal sekolah atau peran"
            className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700 focus:bg-white"
          />
        </div>
        <textarea
          required
          rows={2}
          maxLength={500}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder="Tulis apresiasi atau masukan untuk karya MPI ini..."
          aria-label="Pesan komentar atau apresiasi"
          className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700 focus:bg-white resize-none"
        />
        <div className="flex items-center justify-end">
          <button
            type="submit"
            disabled={isSubmitting}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap"
          >
            <Send className="w-3 h-3" />
            <span>{isSubmitting ? 'Mengirim...' : 'Kirim Apresiasi'}</span>
          </button>
        </div>
      </form>

      {/* Comment List */}
      {comments.length === 0 ? (
        <p className="text-xs text-slate-500 py-2">
          Belum ada komentar. Jadilah yang pertama memberikan apresiasi atau masukan.
        </p>
      ) : (
        <div className="divide-y divide-slate-100 max-h-56 overflow-y-auto pr-1">
          {comments.map((cmt) => (
            <div key={cmt.id} className="py-2.5 first:pt-0 last:pb-0">
              <div className="flex items-start justify-between gap-2 mb-1">
                <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs">
                  <span className="font-semibold text-slate-900">{cmt.authorName}</span>
                  {cmt.affiliation && (
                    <>
                      <span aria-hidden="true" className="text-slate-300">·</span>
                      <span className="text-slate-500">{cmt.affiliation}</span>
                    </>
                  )}
                  <span aria-hidden="true" className="text-slate-300">·</span>
                  <span className="text-slate-400 font-mono tabular-nums text-[11px]">
                    {formatCommentDate(cmt.createdAt)}
                  </span>
                </div>

                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => handleDelete(cmt.id)}
                    aria-label={`Hapus komentar dari ${cmt.authorName}`}
                    className="text-slate-400 hover:text-red-700 p-1 rounded transition-colors shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
              <p className="text-xs text-slate-700 leading-relaxed whitespace-pre-line break-words">
                {cmt.message}
              </p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
