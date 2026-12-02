import React, { useEffect, useMemo, useState } from 'react';
import { User } from 'firebase/auth';
import {
  ArrowLeft,
  CheckCircle2,
  ExternalLink,
  LogIn,
  LogOut,
  Pencil,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { MPI_CATEGORIES, MpiCategory, MpiWorkWithStats } from '../types/mpi';
import {
  convertDriveUrlToPreview,
  generateKeywordLabels,
  sanitizeExternalUrl,
} from '../lib/mpiUtils';
import {
  createWork,
  deleteWork,
  updateWork,
  WorkPayloadInput,
} from '../lib/mpiRepository';
import { WorkPreviewImage } from './WorkPreviewImage';

interface UserSubmissionViewProps {
  user: User | null;
  authError?: string | null;
  works: MpiWorkWithStats[];
  onSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onNotify: (type: 'success' | 'error' | 'info', message: string) => void;
  onExit: () => void;
}

export const UserSubmissionView: React.FC<UserSubmissionViewProps> = ({
  user,
  authError,
  works,
  onSignIn,
  onSignOut,
  onNotify,
  onExit,
}) => {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [creatorName, setCreatorName] = useState(user?.displayName ?? '');
  const [schoolName, setSchoolName] = useState('');
  const [category, setCategory] = useState<MpiCategory>('IPA & Sains');
  const [description, setDescription] = useState('');
  const [driveInputUrl, setDriveInputUrl] = useState('');
  const [appUrl, setAppUrl] = useState('');
  const [customLabels, setCustomLabels] = useState<string[] | null>(null);
  const [newLabelText, setNewLabelText] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [isAiLabeling, setIsAiLabeling] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<MpiWorkWithStats | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  useEffect(() => {
    if (user?.displayName && !creatorName && !editingId) {
      setCreatorName(user.displayName);
    }
  }, [user?.displayName, creatorName, editingId]);

  const myWorks = useMemo(() => {
    if (!user) return [];
    return works.filter((w) => !w.isStarterPreview && w.createdByUid === user.uid);
  }, [works, user]);

  const drivePreview = useMemo(
    () => convertDriveUrlToPreview(driveInputUrl),
    [driveInputUrl]
  );

  const keywordSuggestedLabels = useMemo(
    () =>
      generateKeywordLabels({
        title,
        description,
        category,
        schoolName,
      }),
    [title, description, category, schoolName]
  );

  const activeLabels = customLabels ?? keywordSuggestedLabels;

  const resetForm = () => {
    setEditingId(null);
    setTitle('');
    setCreatorName(user?.displayName ?? '');
    setSchoolName('');
    setCategory('IPA & Sains');
    setDescription('');
    setDriveInputUrl('');
    setAppUrl('');
    setCustomLabels(null);
    setNewLabelText('');
  };

  const handleStartEdit = (work: MpiWorkWithStats) => {
    setEditingId(work.id);
    setTitle(work.title);
    setCreatorName(work.creatorName);
    setSchoolName(work.schoolName);
    setCategory(work.category);
    setDescription(work.description);
    setDriveInputUrl(work.originalDriveUrl || work.previewImageUrl);
    setAppUrl(work.appUrl);
    setCustomLabels(work.autoLabels);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleAiAutoLabel = async () => {
    if (!user) return;
    if (title.trim().length < 2) {
      onNotify('error', 'Isi judul karya terlebih dahulu sebelum meminta saran label AI.');
      return;
    }
    setIsAiLabeling(true);
    try {
      const idToken = await user.getIdToken();
      const response = await fetch('/api/auto-label', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({ title, description, category }),
      });
      const data = (await response.json()) as { labels?: string[]; error?: string };
      if (!response.ok) {
        onNotify('error', data.error || 'Saran AI belum tersedia saat ini.');
        return;
      }
      if (Array.isArray(data.labels) && data.labels.length > 0) {
        const merged = Array.from(new Set([...data.labels, ...keywordSuggestedLabels])).slice(0, 6);
        setCustomLabels(merged);
        onNotify('success', `AI menyarankan ${data.labels.length} label relevan.`);
      } else {
        onNotify('info', 'Label kata kunci otomatis tetap digunakan.');
      }
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal menghubungi layanan label AI.');
    } finally {
      setIsAiLabeling(false);
    }
  };

  const handleAddManualLabel = () => {
    const clean = newLabelText.replace(/^#+/, '').trim().slice(0, 40);
    if (!clean) return;
    const base = [...activeLabels];
    if (base.length >= 6) {
      onNotify('error', 'Maksimal 6 label per karya.');
      return;
    }
    if (!base.includes(clean)) {
      setCustomLabels([...base, clean]);
    }
    setNewLabelText('');
  };

  const handleRemoveLabel = (labelToRemove: string) => {
    setCustomLabels(activeLabels.filter((lbl) => lbl !== labelToRemove));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setIsSaving(true);
    try {
      const payload: WorkPayloadInput = {
        title,
        creatorName,
        schoolName,
        description,
        category,
        autoLabels: activeLabels,
        previewImageUrl: drivePreview.previewUrl,
        originalDriveUrl: driveInputUrl.trim(),
        appUrl,
      };

      if (editingId) {
        await updateWork(editingId, payload);
        onNotify('success', 'Perubahan karya MPI Anda berhasil disimpan.');
      } else {
        await createWork(payload, user.uid);
        onNotify('success', 'Karya MPI Anda berhasil diterbitkan ke galeri!');
      }
      resetForm();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal menyimpan karya.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setIsDeleting(true);
    try {
      await deleteWork(deleteTarget.id);
      if (editingId === deleteTarget.id) {
        resetForm();
      }
      onNotify('success', `Karya "${deleteTarget.title}" berhasil dihapus.`);
      setDeleteTarget(null);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal menghapus karya.');
    } finally {
      setIsDeleting(false);
    }
  };

  // Gate 1: User not signed in yet
  if (!user) {
    return (
      <section className="max-w-xl mx-auto px-6 py-16 md:py-20 animate-mpi-enter">
        <div className="bg-white border border-slate-200 rounded-2xl p-8 md:p-10 text-center shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
          <div className="w-12 h-12 rounded-xl bg-blue-50 border border-blue-100 text-blue-700 flex items-center justify-center mx-auto mb-5">
            <Upload className="w-6 h-6" />
          </div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight mb-2">
            Unggah Karya MPI Anda Sendiri
          </h1>
          <p className="text-sm text-slate-600 leading-relaxed mb-6">
            Masuk dengan akun Google Anda untuk mempublikasikan karya Media Pembelajaran Interaktif ke galeri, menautkan gambar pratinjau Google Drive, serta menyunting atau mengelola karya yang Anda unggah.
          </p>
          {authError && (
            <div className="mb-6 p-4 rounded-xl bg-red-50 border border-red-200 text-left text-xs text-red-900 leading-relaxed">
              {authError}
            </div>
          )}
          <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
            <button
              type="button"
              onClick={onSignIn}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap"
            >
              <LogIn className="w-4 h-4" />
              <span>Masuk dengan Google</span>
            </button>
            <button
              type="button"
              onClick={onExit}
              className="w-full sm:w-auto px-5 py-2.5 text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap"
            >
              Kembali ke Galeri
            </button>
          </div>
        </div>
      </section>
    );
  }

  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-8 md:py-10">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-6 mb-8 border-b border-slate-200">
        <div>
          <p className="text-xs font-medium text-blue-700 mb-1">
            Kontributor Terautentikasi · {user.email}
          </p>
          <h1 className="text-2xl md:text-3xl font-bold text-slate-900 tracking-tight">
            Unggah & Kelola Karya MPI Saya
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onExit}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Lihat Galeri</span>
          </button>
          <button
            type="button"
            onClick={onSignOut}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Keluar</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left: Upload / Edit Form */}
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-6 md:p-8 space-y-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)]"
        >
          <div className="flex items-center justify-between gap-4 pb-4 border-b border-slate-100">
            <div>
              <h2 className="text-lg font-bold text-slate-900">
                {editingId ? 'Sunting Karya MPI Saya' : 'Kirim Karya MPI Baru'}
              </h2>
              <p className="text-xs text-slate-500">
                Karya yang dikirimkan akan langsung tampil di katalog publik portofolio.
              </p>
            </div>
            {editingId && (
              <button
                type="button"
                onClick={resetForm}
                className="text-xs font-medium text-slate-600 hover:text-slate-900 px-3 py-1.5 bg-slate-100 rounded-lg"
              >
                Batal Edit
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Judul Karya MPI
              </label>
              <input
                type="text"
                required
                maxLength={160}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Contoh: Simulasi Tata Surya & Orbit Planet Interaktif"
                className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Nama Pembuat / Guru
              </label>
              <input
                type="text"
                required
                maxLength={120}
                value={creatorName}
                onChange={(e) => setCreatorName(e.target.value)}
                placeholder="Contoh: Budi Santoso, S.Pd."
                className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Asal Sekolah / Instansi
              </label>
              <input
                type="text"
                required
                maxLength={160}
                value={schoolName}
                onChange={(e) => setSchoolName(e.target.value)}
                placeholder="Contoh: SMP Negeri 1 Jember"
                className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Kategori Mata Pelajaran
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as MpiCategory)}
                className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-700"
              >
                {MPI_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Tautan Langsung Aplikasi MPI
              </label>
              <input
                type="url"
                required
                maxLength={1000}
                value={appUrl}
                onChange={(e) => setAppUrl(e.target.value)}
                placeholder="https://..."
                className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Link Gambar Pratinjau Google Drive / Gambar (Opsional)
              </label>
              <input
                type="url"
                maxLength={1000}
                value={driveInputUrl}
                onChange={(e) => setDriveInputUrl(e.target.value)}
                placeholder="https://drive.google.com/file/d/.../view?usp=sharing"
                className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
              />
              {drivePreview.isDriveLink && drivePreview.driveFileId && (
                <p className="text-xs text-emerald-700 mt-1.5 flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  <span>Tautan Google Drive terdeteksi (ID: {drivePreview.driveFileId}). Pastikan akses file disetel ke "Siapa saja yang memiliki link".</span>
                </p>
              )}
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Deskripsi Singkat
              </label>
              <textarea
                required
                rows={3}
                maxLength={1000}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Jelaskan materi, tujuan pembelajaran, dan fitur interaktif pada karya Anda..."
                className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
              />
            </div>
          </div>

          {/* Hybrid Auto-Labeling */}
          <div className="pt-3 border-t border-slate-100">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <div>
                <span className="text-xs font-semibold text-slate-800 block">
                  Label Otomatis (Kata Kunci + AI Opsional)
                </span>
                <span className="text-xs text-slate-500">
                  Terdeteksi otomatis dari judul, deskripsi, dan sekolah (maks. 6 label).
                </span>
              </div>
              <button
                type="button"
                onClick={handleAiAutoLabel}
                disabled={isAiLabeling}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>{isAiLabeling ? 'Menganalisis...' : 'Sarankan Label AI'}</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2 mb-3">
              {activeLabels.map((lbl) => (
                <span
                  key={lbl}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-slate-700 bg-slate-100 rounded-md"
                >
                  <span>#{lbl}</span>
                  <button
                    type="button"
                    onClick={() => handleRemoveLabel(lbl)}
                    aria-label={`Hapus label ${lbl}`}
                    className="text-slate-400 hover:text-slate-800"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              ))}
              {customLabels !== null && (
                <button
                  type="button"
                  onClick={() => setCustomLabels(null)}
                  className="text-xs text-blue-700 hover:underline ml-1"
                >
                  Reset ke otomatis
                </button>
              )}
            </div>

            <div className="flex items-center gap-2">
              <input
                type="text"
                maxLength={40}
                value={newLabelText}
                onChange={(e) => setNewLabelText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddManualLabel();
                  }
                }}
                placeholder="Tambah label tambahan..."
                className="flex-1 px-3 py-1.5 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
              />
              <button
                type="button"
                onClick={handleAddManualLabel}
                className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
              >
                Tambah Label
              </button>
            </div>
          </div>

          <div className="pt-4 border-t border-slate-200 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={resetForm}
              className="px-4 py-2.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
            >
              Bersihkan Form
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="px-5 py-2.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-60 rounded-lg transition-colors"
            >
              {isSaving
                ? 'Menyimpan...'
                : editingId
                ? 'Simpan Perubahan'
                : 'Terbitkan Karya Saya'}
            </button>
          </div>
        </form>

        {/* Right: Live Preview & User's Own Works */}
        <div className="lg:col-span-5 space-y-6">
          <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
            <h3 className="text-sm font-bold text-slate-900 mb-3">
              Pratinjau Kartu Galeri
            </h3>
            <div className="aspect-[4/3] rounded-xl overflow-hidden border border-slate-200 bg-slate-100 mb-4">
              <WorkPreviewImage
                src={drivePreview.previewUrl}
                originalDriveUrl={driveInputUrl}
                alt={title || 'Pratinjau karya MPI'}
                title={title || 'Judul Karya MPI'}
                category={category}
              />
            </div>
            <p className="text-xs font-semibold text-blue-700 mb-1">{category}</p>
            <p className="text-base font-bold text-slate-900 mb-1">
              {title || 'Judul Karya MPI Anda'}
            </p>
            <p className="text-xs text-slate-500">
              {(creatorName || 'Nama Pembuat') + ' · ' + (schoolName || 'Asal Sekolah')}
            </p>
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
            <div className="flex items-center justify-between gap-2 pb-3 mb-4 border-b border-slate-100">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Karya yang Saya Unggah ({myWorks.length})
                </h3>
                <p className="text-xs text-slate-500">
                  Anda dapat menyunting atau menghapus karya yang Anda kirimkan sendiri.
                </p>
              </div>
            </div>

            {myWorks.length === 0 ? (
              <p className="text-xs text-slate-500 py-4 text-center">
                Anda belum mengunggah karya MPI menggunakan akun ini.
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {myWorks.map((item) => {
                  const safeUrl = sanitizeExternalUrl(item.appUrl);
                  return (
                    <div key={item.id} className="py-3 first:pt-0 last:pb-0 flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900 line-clamp-1">
                          {item.title}
                        </p>
                        <p className="text-xs text-slate-500 mt-0.5">
                          {item.category} · <span className="font-mono tabular-nums">{item.clicks.toLocaleString('id-ID')}</span> klik
                        </p>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        {safeUrl && (
                          <a
                            href={safeUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label={`Buka aplikasi ${item.title}`}
                            className="p-1.5 text-slate-500 hover:text-blue-700 hover:bg-blue-50 rounded-lg transition-colors"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                          </a>
                        )}
                        <button
                          type="button"
                          onClick={() => handleStartEdit(item)}
                          aria-label={`Sunting ${item.title}`}
                          className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(item)}
                          aria-label={`Hapus ${item.title}`}
                          className="p-1.5 text-slate-500 hover:text-red-700 hover:bg-red-50 rounded-lg transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="max-w-md w-full bg-white border border-slate-200 rounded-2xl p-6 shadow-xl">
            <h3 className="text-lg font-bold text-slate-900 mb-2">
              Hapus Karya MPI Anda?
            </h3>
            <p className="text-sm text-slate-600 mb-6">
              Karya <span className="font-semibold text-slate-900">"{deleteTarget.title}"</span> beserta riwayat klik dan komentarnya akan dihapus permanen dari galeri.
            </p>
            <div className="flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                disabled={isDeleting}
                className="px-4 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                disabled={isDeleting}
                className="px-4 py-2 text-xs font-semibold text-white bg-red-700 hover:bg-red-800 disabled:opacity-60 rounded-lg transition-colors"
              >
                {isDeleting ? 'Menghapus...' : 'Ya, Hapus Karya'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
