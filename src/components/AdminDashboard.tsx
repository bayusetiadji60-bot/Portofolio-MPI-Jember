import React, { useMemo, useState } from 'react';
import {
  BarChart3,
  CheckCircle2,
  Download,
  ExternalLink,
  FileSpreadsheet,
  FolderUp,
  LayoutGrid,
  LogIn,
  LogOut,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { User } from 'firebase/auth';
import {
  CsvImportRow,
  MPI_CATEGORIES,
  MpiCategory,
  MpiWorkWithStats,
  PRIMARY_ADMIN_EMAIL,
} from '../types/mpi';
import {
  convertDriveUrlToPreview,
  exportWorksToCsv,
  generateKeywordLabels,
  parseCsvOrTsv,
  sanitizeExternalUrl,
  swapCsvPreviewLinks,
} from '../lib/mpiUtils';
import {
  bulkDeleteWorks,
  bulkImportWorks,
  createWork,
  deleteWork,
  resetWorkClicks,
  updateWork,
  WorkPayloadInput,
} from '../lib/mpiRepository';
import { STARTER_MPI_WORKS } from '../data/starterWorks';
import { WorkPreviewImage } from './WorkPreviewImage';

interface AdminDashboardProps {
  user: User | null;
  isAdmin: boolean;
  isCheckingAdmin: boolean;
  authError?: string | null;
  works: MpiWorkWithStats[];
  hasCloudWorks: boolean;
  onSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onResetStarterClicks: (workId: string) => void;
  onDeleteStarterWork: (workId: string) => void;
  onDeleteStarterWorks: (workIds: string[]) => void;
  onCloudWorksDeleted: (deletedWorks: MpiWorkWithStats[]) => void;
  onNotify: (type: 'success' | 'error' | 'info', message: string) => void;
  onExitAdmin: () => void;
}

type AdminTab = 'manage' | 'input' | 'analytics';
type SortKey = 'newest' | 'clicks' | 'title';

const SAMPLE_CSV_TEMPLATE = `Judul Karya,Pembuat,Asal Sekolah,Kategori,Deskripsi,Link Gambar Google Drive,Link Aplikasi MPI
Simulasi Gerak Lurus & Parabola,Dian Pratiwi S.Pd.,SMAN 3 Semarang,IPA & Sains,Simulasi fisika interaktif untuk menghitung lintasan proyektil lengkap dengan grafik kecepatan.,https://drive.google.com/file/d/1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms/view,https://phet.colorado.edu/in/simulation/projectile-motion
Kuis Pecahan & Desimal Seru,Hendra Wijaya S.Pd.,SDN 05 Bandung,Matematika,Permainan kuis berlevel untuk melatih pemahaman pecahan senilai bagi siswa kelas 4 SD.,https://drive.google.com/open?id=1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms,https://www.geogebra.org/m/r9z2q3k5`;

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  user,
  isAdmin,
  isCheckingAdmin,
  authError,
  works,
  hasCloudWorks,
  onSignIn,
  onSignOut,
  onResetStarterClicks,
  onDeleteStarterWork,
  onDeleteStarterWorks,
  onCloudWorksDeleted,
  onNotify,
  onExitAdmin,
}) => {
  const [activeTab, setActiveTab] = useState<AdminTab>('manage');

  // Manage Table Filters & Bulk Selection
  const [tableSearch, setTableSearch] = useState('');
  const [tableCategory, setTableCategory] = useState<string>('Semua');
  const [tableSort, setTableSort] = useState<SortKey>('newest');
  const [deleteTarget, setDeleteTarget] = useState<MpiWorkWithStats | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [isBulkDeleteOpen, setIsBulkDeleteOpen] = useState(false);
  const [isBulkDeleting, setIsBulkDeleting] = useState(false);

  // Single Work Form State
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingStarterId, setEditingStarterId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [creatorName, setCreatorName] = useState('');
  const [schoolName, setSchoolName] = useState('');
  const [category, setCategory] = useState<MpiCategory>('IPA & Sains');
  const [description, setDescription] = useState('');
  const [driveInputUrl, setDriveInputUrl] = useState('');
  const [appUrl, setAppUrl] = useState('');
  const [customLabels, setCustomLabels] = useState<string[] | null>(null);
  const [newLabelText, setNewLabelText] = useState('');
  const [isSavingForm, setIsSavingForm] = useState(false);
  const [isAiLabeling, setIsAiLabeling] = useState(false);

  // Bulk CSV / Google Sheets State
  const [csvRawText, setCsvRawText] = useState('');
  const [csvPreviewRows, setCsvPreviewRows] = useState<CsvImportRow[]>([]);
  const [isImportingCsv, setIsImportingCsv] = useState(false);
  const [isSeedingStarter, setIsSeedingStarter] = useState(false);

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

  // Filtered & sorted works for Admin Table
  const filteredWorks = useMemo(() => {
    const q = tableSearch.trim().toLowerCase();
    const list = works.filter((w) => {
      if (tableCategory !== 'Semua' && w.category !== tableCategory) return false;
      if (!q) return true;
      return (
        w.title.toLowerCase().includes(q) ||
        w.creatorName.toLowerCase().includes(q) ||
        w.schoolName.toLowerCase().includes(q) ||
        w.autoLabels.some((lbl) => lbl.toLowerCase().includes(q))
      );
    });

    return [...list].sort((a, b) => {
      if (tableSort === 'clicks') return b.clicks - a.clicks;
      if (tableSort === 'title') return a.title.localeCompare(b.title, 'id');
      const timeA = a.createdAt?.getTime() ?? 0;
      const timeB = b.createdAt?.getTime() ?? 0;
      return timeB - timeA;
    });
  }, [works, tableSearch, tableCategory, tableSort]);

  // Analytics Aggregates
  const analytics = useMemo(() => {
    const totalWorks = works.length;
    const totalClicks = works.reduce((sum, w) => sum + w.clicks, 0);
    const avgClicks = totalWorks > 0 ? totalClicks / totalWorks : 0;
    const uniqueSchools = new Set(works.map((w) => w.schoolName.trim().toLowerCase())).size;

    const categoryBreakdown = MPI_CATEGORIES.map((cat) => {
      const catWorks = works.filter((w) => w.category === cat);
      const clicks = catWorks.reduce((sum, w) => sum + w.clicks, 0);
      return {
        category: cat,
        count: catWorks.length,
        clicks,
      };
    });

    const maxCategoryClicks = Math.max(1, ...categoryBreakdown.map((c) => c.clicks));
    const topWorks = [...works].sort((a, b) => b.clicks - a.clicks).slice(0, 5);

    return {
      totalWorks,
      totalClicks,
      avgClicks,
      uniqueSchools,
      categoryBreakdown,
      maxCategoryClicks,
      topWorks,
    };
  }, [works]);

  const resetForm = () => {
    setEditingId(null);
    setEditingStarterId(null);
    setTitle('');
    setCreatorName('');
    setSchoolName('');
    setCategory('IPA & Sains');
    setDescription('');
    setDriveInputUrl('');
    setAppUrl('');
    setCustomLabels(null);
    setNewLabelText('');
  };

  const handleStartEdit = (work: MpiWorkWithStats) => {
    if (work.isStarterPreview) {
      setEditingId(null);
      setEditingStarterId(work.id);
    } else {
      setEditingId(work.id);
      setEditingStarterId(null);
    }
    setTitle(work.title);
    setCreatorName(work.creatorName);
    setSchoolName(work.schoolName);
    setCategory(work.category);
    setDescription(work.description);
    setDriveInputUrl(work.originalDriveUrl || work.previewImageUrl);
    setAppUrl(work.appUrl);
    setCustomLabels(work.autoLabels);
    setActiveTab('input');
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
        body: JSON.stringify({
          title,
          description,
          category,
        }),
      });
      const data = (await response.json()) as { labels?: string[]; error?: string };
      if (!response.ok) {
        onNotify('error', data.error || 'Gagal mendapatkan saran label AI.');
        return;
      }
      if (Array.isArray(data.labels) && data.labels.length > 0) {
        const merged = Array.from(new Set([...data.labels, ...keywordSuggestedLabels])).slice(0, 6);
        setCustomLabels(merged);
        onNotify('success', `AI Gemini menyarankan ${data.labels.length} label relevan.`);
      } else {
        onNotify('info', 'AI tidak mengembalikan label tambahan. Label kata kunci tetap digunakan.');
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

  const handleSubmitForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setIsSavingForm(true);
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
        onNotify('success', 'Perubahan karya MPI berhasil disimpan.');
      } else if (editingStarterId) {
        await createWork(payload, user.uid);
        onDeleteStarterWork(editingStarterId);
        onNotify('success', 'Perubahan karya berhasil disimpan ke Cloud Firestore.');
      } else {
        await createWork(payload, user.uid);
        onNotify('success', 'Karya MPI baru berhasil diterbitkan ke galeri.');
      }
      resetForm();
      setActiveTab('manage');
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal menyimpan karya.');
    } finally {
      setIsSavingForm(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setIsDeleting(true);
    try {
      if (deleteTarget.isStarterPreview) {
        onDeleteStarterWork(deleteTarget.id);
        onNotify('success', `Karya "${deleteTarget.title}" dihapus dari daftar.`);
      } else {
        await deleteWork(deleteTarget.id);
        onCloudWorksDeleted([deleteTarget]);
        onNotify('success', `Karya "${deleteTarget.title}" berhasil dihapus.`);
      }
      setSelectedIds((prev) => prev.filter((id) => id !== deleteTarget.id));
      setDeleteTarget(null);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal menghapus karya.');
    } finally {
      setIsDeleting(false);
    }
  };

  const selectedWorks = useMemo(
    () => works.filter((w) => selectedIds.includes(w.id)),
    [works, selectedIds]
  );

  const allFilteredSelected =
    filteredWorks.length > 0 && filteredWorks.every((w) => selectedIds.includes(w.id));

  const toggleSelectWork = (workId: string) => {
    setSelectedIds((prev) =>
      prev.includes(workId) ? prev.filter((id) => id !== workId) : [...prev, workId]
    );
  };

  const toggleSelectAllFiltered = () => {
    const visibleIds = filteredWorks.map((w) => w.id);
    if (allFilteredSelected) {
      setSelectedIds((prev) => prev.filter((id) => !visibleIds.includes(id)));
    } else {
      setSelectedIds((prev) => Array.from(new Set([...prev, ...visibleIds])));
    }
  };

  const handleConfirmBulkDelete = async () => {
    if (selectedWorks.length === 0) return;
    setIsBulkDeleting(true);
    try {
      const starterIds = selectedWorks.filter((w) => w.isStarterPreview).map((w) => w.id);
      const cloudWorksToDelete = selectedWorks.filter((w) => !w.isStarterPreview);
      const cloudIds = cloudWorksToDelete.map((w) => w.id);

      if (starterIds.length > 0) {
        onDeleteStarterWorks(starterIds);
      }
      if (cloudIds.length > 0) {
        await bulkDeleteWorks(cloudIds);
        onCloudWorksDeleted(cloudWorksToDelete);
      }

      onNotify('success', `${selectedWorks.length} karya MPI berhasil dihapus permanen.`);
      setSelectedIds([]);
      setIsBulkDeleteOpen(false);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal menghapus karya terpilih.');
    } finally {
      setIsBulkDeleting(false);
    }
  };

  const handleResetClicks = async (work: MpiWorkWithStats) => {
    if (work.isStarterPreview) {
      onResetStarterClicks(work.id);
      onNotify('success', `Penghitung klik untuk "${work.title}" direset ke 0.`);
      return;
    }
    try {
      await resetWorkClicks(work.id);
      onNotify('success', `Penghitung klik untuk "${work.title}" direset ke 0.`);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal mereset klik.');
    }
  };

  const handleCsvFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      setCsvRawText(text);
      setCsvPreviewRows(parseCsvOrTsv(text));
    };
    reader.readAsText(file, 'utf-8');
    e.target.value = '';
  };

  const handleParseCsvText = () => {
    const rows = parseCsvOrTsv(csvRawText);
    setCsvPreviewRows(rows);
    if (rows.length === 0) {
      onNotify('error', 'Tidak ada baris CSV/Sheets yang dapat dibaca.');
    }
  };

  const handleBulkImport = async () => {
    if (!user) return;
    const validRows = csvPreviewRows.filter((r) => r.isValid);
    if (validRows.length === 0) {
      onNotify('error', 'Tidak ada baris valid untuk diimpor.');
      return;
    }
    setIsImportingCsv(true);
    try {
      const payloads: WorkPayloadInput[] = validRows.map((r) => ({
        title: r.title,
        creatorName: r.creatorName,
        schoolName: r.schoolName,
        description: r.description,
        category: r.category,
        autoLabels: r.autoLabels,
        previewImageUrl: r.previewImageUrl,
        originalDriveUrl: r.originalDriveUrl,
        appUrl: r.appUrl,
      }));
      const count = await bulkImportWorks(payloads, user.uid);
      onNotify('success', `${count} karya MPI berhasil diimpor ke database cloud.`);
      setCsvRawText('');
      setCsvPreviewRows([]);
      setActiveTab('manage');
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal mengimpor data CSV.');
    } finally {
      setIsImportingCsv(false);
    }
  };

  const pendingStarterWorks = useMemo(
    () => works.filter((w) => w.isStarterPreview),
    [works]
  );

  const handleSeedStarterWorks = async () => {
    if (!user) return;
    const sourceWorks = pendingStarterWorks.length > 0 ? pendingStarterWorks : !hasCloudWorks ? STARTER_MPI_WORKS : [];
    if (sourceWorks.length === 0) return;
    setIsSeedingStarter(true);
    try {
      const payloads: WorkPayloadInput[] = sourceWorks.map((w) => ({
        title: w.title,
        creatorName: w.creatorName,
        schoolName: w.schoolName,
        description: w.description,
        category: w.category,
        autoLabels: w.autoLabels,
        previewImageUrl: w.previewImageUrl,
        originalDriveUrl: w.originalDriveUrl || '',
        appUrl: w.appUrl,
      }));
      const count = await bulkImportWorks(payloads, user.uid);
      onNotify('success', `${count} karya MPI berhasil disimpan ke Cloud Firestore.`);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal menyimpan data karya ke cloud.');
    } finally {
      setIsSeedingStarter(false);
    }
  };

  const handleExportCsv = () => {
    const csvContent = exportWorksToCsv(works);
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `portofolio-mpi-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    onNotify('success', 'Data portofolio dan analitik klik berhasil diekspor ke CSV.');
  };

  // Gate 1: Not Signed In
  if (!user) {
    return (
      <section className="max-w-xl mx-auto px-6 py-20">
        <div className="bg-white border border-slate-200 rounded-2xl p-8 md:p-10 text-center">
          <div className="w-12 h-12 rounded-xl bg-blue-50 text-blue-700 flex items-center justify-center mx-auto mb-5">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight mb-2">
            Masuk ke Dashboard Admin MPI
          </h1>
          <p className="text-sm text-slate-600 leading-relaxed mb-6">
            Gunakan akun Google administrator yang terdaftar untuk mengelola data karya MPI dari Google Drive, impor CSV, label otomatis, dan analitik klik.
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
              onClick={onExitAdmin}
              className="w-full sm:w-auto px-5 py-2.5 text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap"
            >
              Kembali ke Galeri
            </button>
          </div>
        </div>
      </section>
    );
  }

  // Gate 2: Checking Admin Status
  if (isCheckingAdmin) {
    return (
      <section className="max-w-xl mx-auto px-6 py-20 text-center">
        <div className="bg-white border border-slate-200 rounded-2xl p-10">
          <p className="text-sm font-medium text-slate-600">Memverifikasi hak akses administrator...</p>
        </div>
      </section>
    );
  }

  // Gate 3: Signed in but not authorized admin
  if (!isAdmin) {
    return (
      <section className="max-w-xl mx-auto px-6 py-20">
        <div className="bg-white border border-slate-200 rounded-2xl p-8 md:p-10 text-center">
          <h1 className="text-xl font-bold text-slate-900 mb-2">
            Akses Admin Dibatasi
          </h1>
          <p className="text-sm text-slate-600 mb-6">
            Anda masuk sebagai <span className="font-medium text-slate-900">{user.email}</span>. Halaman ini dikunci khusus untuk email administrator tunggal ({PRIMARY_ADMIN_EMAIL}).
          </p>
          <div className="flex items-center justify-center gap-3">
            <button
              type="button"
              onClick={onSignOut}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
            >
              <LogOut className="w-4 h-4" />
              <span>Ganti Akun</span>
            </button>
            <button
              type="button"
              onClick={onExitAdmin}
              className="px-4 py-2 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors"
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
      {/* Workspace Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-6 mb-8 border-b border-slate-200">
        <div>
          <p className="text-xs font-medium text-blue-700 mb-1">
            Workspace Administrator · {user.email}
          </p>
          <h1 className="text-2xl md:text-3xl font-bold text-slate-900 tracking-tight">
            Dashboard Pengelolaan Karya MPI
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Ekspor CSV</span>
          </button>
          <button
            type="button"
            onClick={() => {
              resetForm();
              setActiveTab('input');
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Tambah Karya</span>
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

      {/* Starter Seed Banner if there are unsynced starter/CSV works */}
      {pendingStarterWorks.length > 0 && (
        <div className="mb-8 bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-sm font-bold text-slate-900 mb-1">
              {hasCloudWorks
                ? `${pendingStarterWorks.length} Karya CSV Belum Disimpan ke Cloud`
                : 'Database Cloud Firestore Masih Kosong'}
            </h2>
            <p className="text-xs text-slate-600">
              Saat ini galeri publik menampilkan {pendingStarterWorks.length} karya otomatis dari data CSV pelatihan yang belum tersimpan di Cloud Firestore. Simpan ke Cloud Firestore agar pelacakan klik dan komentar tersimpan permanen.
            </p>
          </div>
          <button
            type="button"
            onClick={handleSeedStarterWorks}
            disabled={isSeedingStarter}
            className="px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            {isSeedingStarter ? 'Menyimpan...' : `Simpan ${pendingStarterWorks.length} Karya ke Cloud`}
          </button>
        </div>
      )}

      {/* Segmented Navigation Tabs */}
      <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-xl mb-8">
        <button
          type="button"
          onClick={() => setActiveTab('manage')}
          className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
            activeTab === 'manage'
              ? 'bg-white text-slate-900 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <LayoutGrid className="w-3.5 h-3.5" />
          <span>Kelola Karya ({works.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('input')}
          className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
            activeTab === 'input'
              ? 'bg-white text-slate-900 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <FolderUp className="w-3.5 h-3.5" />
          <span>{editingId || editingStarterId ? 'Edit Karya MPI' : 'Input Drive & Impor CSV'}</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('analytics')}
          className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
            activeTab === 'analytics'
              ? 'bg-white text-slate-900 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <BarChart3 className="w-3.5 h-3.5" />
          <span>Analitik Klik</span>
        </button>
      </div>

      {/* TAB 1: MANAGE WORKS */}
      {activeTab === 'manage' && (
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
          <div className="p-5 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={tableSearch}
                onChange={(e) => setTableSearch(e.target.value)}
                placeholder="Cari judul, pembuat, sekolah, atau label..."
                className="w-full pl-10 pr-4 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700/20 focus:border-blue-700 focus:bg-white transition-colors"
              />
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <select
                value={tableCategory}
                onChange={(e) => setTableCategory(e.target.value)}
                aria-label="Filter kategori tabel"
                className="px-3 py-2 text-xs font-medium bg-slate-50 border border-slate-200 rounded-lg text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20 focus:border-blue-700"
              >
                <option value="Semua">Semua Kategori</option>
                {MPI_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>

              <select
                value={tableSort}
                onChange={(e) => setTableSort(e.target.value as SortKey)}
                aria-label="Urutkan karya"
                className="px-3 py-2 text-xs font-medium bg-slate-50 border border-slate-200 rounded-lg text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20 focus:border-blue-700"
              >
                <option value="newest">Terbaru</option>
                <option value="clicks">Klik Terbanyak</option>
                <option value="title">Judul A–Z</option>
              </select>
            </div>
          </div>

          {selectedWorks.length > 0 && (
            <div className="px-5 py-3 bg-blue-50/90 border-b border-blue-200 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3 text-xs">
                <span className="font-semibold text-blue-900 font-mono tabular-nums">
                  {selectedWorks.length} karya dipilih
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedIds([])}
                  className="font-medium text-slate-600 hover:text-slate-900 underline cursor-pointer"
                >
                  Batal pilih
                </button>
              </div>
              <button
                type="button"
                onClick={() => setIsBulkDeleteOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-red-700 hover:bg-red-800 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Hapus Terpilih ({selectedWorks.length})</span>
              </button>
            </div>
          )}

          {filteredWorks.length === 0 ? (
            <div className="p-12 text-center">
              <p className="text-sm font-medium text-slate-800 mb-1">
                Tidak ada data karya yang cocok
              </p>
              <p className="text-xs text-slate-500 mb-5">
                Ubah kata kunci pencarian atau tambah karya MPI baru dari Google Drive.
              </p>
              <button
                type="button"
                onClick={() => {
                  setTableSearch('');
                  setTableCategory('Semua');
                }}
                className="px-4 py-2 text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors cursor-pointer"
              >
                Reset Filter Tabel
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                    <th className="py-3 pl-4 pr-2 w-10">
                      <input
                        type="checkbox"
                        checked={allFilteredSelected}
                        onChange={toggleSelectAllFiltered}
                        aria-label="Pilih semua karya yang ditampilkan"
                        className="w-4 h-4 rounded border-slate-300 text-blue-700 focus:ring-blue-700 cursor-pointer"
                      />
                    </th>
                    <th className="py-3 px-4">Karya MPI</th>
                    <th className="py-3 px-4">Pembuat & Sekolah</th>
                    <th className="py-3 px-4">Kategori & Label</th>
                    <th className="py-3 px-4 text-right">Klik</th>
                    <th className="py-3 px-4 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {filteredWorks.map((work) => {
                    const safeUrl = sanitizeExternalUrl(work.appUrl);
                    const isChecked = selectedIds.includes(work.id);
                    return (
                      <tr
                        key={work.id}
                        className={`transition-colors ${
                          isChecked ? 'bg-blue-50/40' : 'hover:bg-slate-50/70'
                        }`}
                      >
                        <td className="py-3.5 pl-4 pr-2 w-10 align-middle">
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={() => toggleSelectWork(work.id)}
                            aria-label={`Pilih ${work.title}`}
                            className="w-4 h-4 rounded border-slate-300 text-blue-700 focus:ring-blue-700 cursor-pointer"
                          />
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-3 min-w-[240px]">
                            <div className="w-16 h-12 rounded-lg overflow-hidden border border-slate-200 bg-slate-100 shrink-0">
                              <WorkPreviewImage
                                src={work.previewImageUrl}
                                originalDriveUrl={work.originalDriveUrl}
                                alt={work.title}
                                title={work.title}
                                category={work.category}
                                compact
                              />
                            </div>
                            <div className="min-w-0">
                              <p className="font-semibold text-slate-900 line-clamp-1">
                                {work.title}
                              </p>
                              <p className="text-xs text-slate-500 line-clamp-1">
                                {work.description}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="py-3.5 px-4 min-w-[180px]">
                          <p className="font-medium text-slate-800">{work.creatorName}</p>
                          <p className="text-xs text-slate-500">{work.schoolName}</p>
                        </td>
                        <td className="py-3.5 px-4 min-w-[180px]">
                          <p className="text-xs font-semibold text-blue-700 mb-0.5">
                            {work.category}
                          </p>
                          <p className="text-xs text-slate-500 line-clamp-1">
                            {work.autoLabels.map((l) => `#${l}`).join(' · ')}
                          </p>
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono tabular-nums font-medium text-slate-900 whitespace-nowrap">
                          {work.clicks.toLocaleString('id-ID')}
                        </td>
                        <td className="py-3.5 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            {safeUrl && (
                              <a
                                href={safeUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                title="Buka tautan aplikasi"
                                aria-label={`Buka aplikasi ${work.title}`}
                                className="p-2 text-slate-500 hover:text-blue-700 hover:bg-blue-50 rounded-lg transition-colors"
                              >
                                <ExternalLink className="w-4 h-4" />
                              </a>
                            )}
                            <button
                              type="button"
                              onClick={() => handleStartEdit(work)}
                              title="Sunting karya"
                              aria-label={`Sunting ${work.title}`}
                              className="p-2 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleResetClicks(work)}
                              disabled={work.clicks === 0}
                              title="Reset hitungan klik"
                              aria-label={`Reset klik ${work.title}`}
                              className="p-2 text-slate-500 hover:text-amber-700 hover:bg-amber-50 disabled:opacity-40 disabled:cursor-not-allowed rounded-lg transition-colors cursor-pointer"
                            >
                              <RotateCcw className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(work)}
                              title="Hapus karya"
                              aria-label={`Hapus ${work.title}`}
                              className="p-2 text-slate-500 hover:text-red-700 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: INPUT DRIVE & CSV IMPORTER */}
      {activeTab === 'input' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left: Single Entry Form */}
          <form
            onSubmit={handleSubmitForm}
            className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-6 md:p-8 space-y-5"
          >
            <div className="flex items-center justify-between gap-4 pb-4 border-b border-slate-100">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  {editingId || editingStarterId ? 'Sunting Entri Karya MPI' : 'Tambah Karya dari Link Google Drive'}
                </h2>
                <p className="text-xs text-slate-500">
                  Tautan gambar Google Drive otomatis dikonversi menjadi pratinjau galeri.
                </p>
              </div>
              {(editingId || editingStarterId) && (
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
                  placeholder="Contoh: Simulasi Tata Surya & Gravitasi Interaktif"
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Nama Pembuat
                </label>
                <input
                  type="text"
                  required
                  maxLength={120}
                  value={creatorName}
                  onChange={(e) => setCreatorName(e.target.value)}
                  placeholder="Contoh: Siti Rahmawati, S.Pd."
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Asal Sekolah
                </label>
                <input
                  type="text"
                  required
                  maxLength={160}
                  value={schoolName}
                  onChange={(e) => setSchoolName(e.target.value)}
                  placeholder="Contoh: SMP Negeri 2 Malang"
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Kategori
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
                  Tautan Link Aplikasi MPI
                </label>
                <input
                  type="url"
                  required
                  maxLength={1000}
                  value={appUrl}
                  onChange={(e) => setAppUrl(e.target.value)}
                  placeholder="https://drive.google.com/... atau https://..."
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Link Gambar Preview (Google Drive / URL Gambar)
                </label>
                <input
                  type="text"
                  maxLength={1000}
                  value={driveInputUrl}
                  onChange={(e) => setDriveInputUrl(e.target.value)}
                  placeholder="Tempel link Google Drive (contoh: https://drive.google.com/file/d/.../view)"
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
                />
                {drivePreview.isDriveLink && (
                  <p className="mt-1.5 text-xs text-emerald-700 flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>
                      ID Google Drive terdeteksi ({drivePreview.driveFileId}) — dikonversi ke pratinjau gambar langsung.
                    </span>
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
                  placeholder="Jelaskan tujuan pembelajaran, fitur interaktif utama, dan sasaran kelas..."
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
                />
              </div>
            </div>

            {/* Hybrid Auto-Labeling Section */}
            <div className="pt-3 border-t border-slate-100">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <div>
                  <span className="text-xs font-semibold text-slate-800 block">
                    Label Otomatis (Kata Kunci + AI Gemini Opsional)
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
                disabled={isSavingForm}
                className="px-5 py-2.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-60 rounded-lg transition-colors"
              >
                {isSavingForm
                  ? 'Menyimpan...'
                  : editingId || editingStarterId
                  ? 'Simpan Perubahan'
                  : 'Terbitkan ke Galeri'}
              </button>
            </div>
          </form>

          {/* Right: Live Preview & Bulk CSV / Google Sheets Importer */}
          <div className="lg:col-span-5 space-y-6">
            {/* Live Preview Card */}
            <div className="bg-white border border-slate-200 rounded-2xl p-6">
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

            {/* Bulk CSV / Google Sheets Import */}
            <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                    <FileSpreadsheet className="w-4 h-4 text-blue-700" />
                    <span>Impor Massal CSV / Google Sheets</span>
                  </h3>
                  <p className="text-xs text-slate-500 mt-1">
                    Unggah file CSV atau salin langsung baris dari Google Sheets hasil pengumpulan link Drive.
                  </p>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      const blob = new Blob([SAMPLE_CSV_TEMPLATE], { type: 'text/csv;charset=utf-8;' });
                      const url = URL.createObjectURL(blob);
                      const link = document.createElement('a');
                      link.href = url;
                      link.download = 'template-impor-mpi.csv';
                      link.click();
                      URL.revokeObjectURL(url);
                    }}
                    className="text-xs font-medium text-slate-600 hover:text-slate-900 hover:underline whitespace-nowrap"
                  >
                    Unduh Template
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setCsvRawText(SAMPLE_CSV_TEMPLATE);
                      setCsvPreviewRows(parseCsvOrTsv(SAMPLE_CSV_TEMPLATE));
                    }}
                    className="text-xs font-medium text-blue-700 hover:underline whitespace-nowrap"
                  >
                    Isi Contoh
                  </button>
                </div>
              </div>

              <label className="block border border-dashed border-slate-300 hover:border-blue-600 rounded-xl p-4 text-center cursor-pointer bg-slate-50 transition-colors">
                <span className="text-xs font-semibold text-slate-700 block">
                  Pilih File .CSV dari Komputer
                </span>
                <span className="text-[11px] text-slate-500">
                  Mendukung format CSV Jember (Nama; Sekolah; Mapel; Jenis; Link publikasi MPI; Link html; Deskripsi) maupun format standar
                </span>
                <input
                  type="file"
                  accept=".csv,.tsv,.txt"
                  onChange={handleCsvFileUpload}
                  className="hidden"
                />
              </label>

              <textarea
                rows={4}
                value={csvRawText}
                onChange={(e) => setCsvRawText(e.target.value)}
                placeholder="Atau tempel teks CSV / salinan sel Google Sheets di sini..."
                className="w-full px-3 py-2 text-xs font-mono border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
              />

              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={handleParseCsvText}
                  disabled={!csvRawText.trim()}
                  className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 disabled:opacity-50 rounded-lg transition-colors"
                >
                  Pratinjau & Validasi Baris
                </button>
                {csvPreviewRows.length > 0 && (
                  <button
                    type="button"
                    onClick={handleBulkImport}
                    disabled={isImportingCsv || csvPreviewRows.every((r) => !r.isValid)}
                    className="px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-50 rounded-lg transition-colors"
                  >
                    {isImportingCsv
                      ? 'Mengimpor...'
                      : `Impor ${csvPreviewRows.filter((r) => r.isValid).length} Karya Valid`}
                  </button>
                )}
              </div>

              {csvPreviewRows.length > 0 && (
                <div className="border-t border-slate-200 pt-3 space-y-2 max-h-60 overflow-y-auto">
                  <div className="flex items-center justify-between gap-2 pb-1">
                    <span className="text-[11px] font-medium text-slate-500">
                      Periksa tautan aplikasi di bawah sebelum mengimpor:
                    </span>
                    <button
                      type="button"
                      onClick={() => setCsvPreviewRows((prev) => swapCsvPreviewLinks(prev))}
                      className="text-[11px] font-semibold text-blue-700 hover:underline whitespace-nowrap shrink-0"
                    >
                      Tukar Link Gambar ↔ Aplikasi
                    </button>
                  </div>
                  {csvPreviewRows.map((row) => {
                    const appIsDrive = /drive\.google\.com/i.test(row.appUrl);
                    return (
                      <div
                        key={row.rowNumber}
                        className={`p-2.5 rounded-lg border text-xs ${
                          row.isValid
                            ? 'bg-emerald-50/50 border-emerald-200 text-slate-800'
                            : 'bg-red-50/60 border-red-200 text-red-800'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 font-semibold">
                          <span className="truncate">
                            Baris {row.rowNumber}: {row.title || '(Tanpa Judul)'}
                          </span>
                          <span className="shrink-0">
                            {row.isValid ? 'Siap Impor' : 'Perlu Perbaikan'}
                          </span>
                        </div>
                        {row.isValid ? (
                          <div className="text-[11px] text-slate-600 mt-1 space-y-0.5">
                            <p className="truncate">
                              {row.creatorName} · {row.category} · Label: {row.autoLabels.join(', ')}
                            </p>
                            <p className="truncate font-mono text-[10px] text-blue-700">
                              Link Aplikasi: {row.appUrl}
                            </p>
                            {appIsDrive && (
                              <p className="text-[10px] font-medium text-amber-700">
                                Perhatian: Tautan aplikasi mengarah ke Google Drive. Pastikan kolom Link Aplikasi &amp; Link Gambar tidak tertukar.
                              </p>
                            )}
                          </div>
                        ) : (
                          <p className="text-[11px] text-red-700 mt-0.5">
                            {row.errors.join('; ')}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: ANALYTICS & ADMIN TEAM */}
      {activeTab === 'analytics' && (
        <div className="space-y-8">
          {/* 4 KPI Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <p className="text-xs font-medium text-slate-500 mb-1">Total Karya MPI</p>
              <p className="text-2xl md:text-3xl font-bold text-slate-900 font-mono tabular-nums">
                {analytics.totalWorks.toLocaleString('id-ID')}
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <p className="text-xs font-medium text-slate-500 mb-1">Total Klik Aplikasi</p>
              <p className="text-2xl md:text-3xl font-bold text-blue-700 font-mono tabular-nums">
                {analytics.totalClicks.toLocaleString('id-ID')}
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <p className="text-xs font-medium text-slate-500 mb-1">Rata-rata Klik / Karya</p>
              <p className="text-2xl md:text-3xl font-bold text-slate-900 font-mono tabular-nums">
                {analytics.avgClicks.toFixed(1)}
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <p className="text-xs font-medium text-slate-500 mb-1">Sekolah Partisipan</p>
              <p className="text-2xl md:text-3xl font-bold text-slate-900 font-mono tabular-nums">
                {analytics.uniqueSchools.toLocaleString('id-ID')}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
            {/* Clicks by Category */}
            <div className="lg:col-span-6 bg-white border border-slate-200 rounded-2xl p-6">
              <h2 className="text-base font-bold text-slate-900 mb-1">
                Performa Klik per Kategori
              </h2>
              <p className="text-xs text-slate-500 mb-6">
                Perbandingan jumlah karya dan total klik tautan aplikasi pada tiap rumpun materi.
              </p>
              <div className="space-y-4">
                {analytics.categoryBreakdown.map((item) => {
                  const pct = Math.round((item.clicks / analytics.maxCategoryClicks) * 100);
                  return (
                    <div key={item.category}>
                      <div className="flex items-center justify-between text-xs mb-1.5">
                        <span className="font-semibold text-slate-800">
                          {item.category}{' '}
                          <span className="font-normal text-slate-500">
                            ({item.count} karya)
                          </span>
                        </span>
                        <span className="font-mono tabular-nums font-semibold text-slate-900">
                          {item.clicks.toLocaleString('id-ID')} klik
                        </span>
                      </div>
                      <div className="h-2.5 bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-blue-700 rounded-full transition-all duration-300"
                          style={{ width: `${Math.max(item.clicks > 0 ? 4 : 0, pct)}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Top 5 Popular Works */}
            <div className="lg:col-span-6 bg-white border border-slate-200 rounded-2xl p-6">
              <h2 className="text-base font-bold text-slate-900 mb-1">
                5 Karya Paling Banyak Dikunjungi
              </h2>
              <p className="text-xs text-slate-500 mb-6">
                Peringkat karya MPI berdasarkan total klik tombol tautan aplikasi.
              </p>
              <div className="divide-y divide-slate-100">
                {analytics.topWorks.map((item, idx) => (
                  <div
                    key={item.id}
                    className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-4"
                  >
                    <div className="flex items-baseline gap-3 min-w-0">
                      <span className="text-xs font-mono tabular-nums text-slate-400 shrink-0">
                        0{idx + 1}.
                      </span>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900 truncate">
                          {item.title}
                        </p>
                        <p className="text-xs text-slate-500 truncate">
                          {item.creatorName} · {item.schoolName}
                        </p>
                      </div>
                    </div>
                    <span className="text-xs font-mono tabular-nums font-semibold text-blue-700 shrink-0">
                      {item.clicks.toLocaleString('id-ID')} klik
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Single Admin Access Policy */}
          <div className="bg-white border border-slate-200 rounded-2xl p-6">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 mb-4 border-b border-slate-100">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Akses Administrator Tunggal
                </h2>
                <p className="text-xs text-slate-500">
                  Pengaturan keamanan dikunci secara eksklusif agar hanya email Google utama di bawah ini yang dapat mengelola katalog MPI.
                </p>
              </div>
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700 shrink-0">
                <ShieldCheck className="w-4 h-4" />
                <span>Admin Tunggal Aktif</span>
              </span>
            </div>

            <div className="flex items-center justify-between gap-4 text-sm">
              <div>
                <p className="font-semibold text-slate-900">{PRIMARY_ADMIN_EMAIL}</p>
                <p className="text-xs text-slate-500">Satu-satunya akun Google yang diizinkan mengakses dashboard, mengunggah/mengubah karya, dan memoderasi komentar</p>
              </div>
              <span className="text-xs font-medium text-emerald-700 shrink-0">Terverifikasi</span>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="max-w-md w-full bg-white border border-slate-200 rounded-2xl p-6 shadow-xl">
            <h3 className="text-lg font-bold text-slate-900 mb-2">
              Hapus Karya MPI?
            </h3>
            <p className="text-sm text-slate-600 mb-6">
              Karya <span className="font-semibold text-slate-900">"{deleteTarget.title}"</span> beserta riwayat kliknya akan dihapus permanen dari galeri.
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

      {/* Bulk Delete Confirmation Modal */}
      {isBulkDeleteOpen && selectedWorks.length > 0 && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="max-w-md w-full bg-white border border-slate-200 rounded-2xl p-6 shadow-xl">
            <h3 className="text-lg font-bold text-slate-900 mb-2">
              Hapus {selectedWorks.length} Karya MPI Terpilih?
            </h3>
            <p className="text-sm text-slate-600 mb-3">
              Semua karya berikut beserta riwayat klik dan komentarnya akan dihapus permanen dari galeri:
            </p>
            <ul className="text-xs text-slate-700 bg-slate-50 border border-slate-200 rounded-xl p-3 mb-6 space-y-1.5 max-h-36 overflow-y-auto">
              {selectedWorks.slice(0, 4).map((item) => (
                <li key={item.id} className="truncate font-medium">
                  • {item.title}
                </li>
              ))}
              {selectedWorks.length > 4 && (
                <li className="text-slate-500">
                  ...dan {selectedWorks.length - 4} karya lainnya
                </li>
              )}
            </ul>
            <div className="flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setIsBulkDeleteOpen(false)}
                disabled={isBulkDeleting}
                className="px-4 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleConfirmBulkDelete}
                disabled={isBulkDeleting}
                className="px-4 py-2 text-xs font-semibold text-white bg-red-700 hover:bg-red-800 disabled:opacity-60 rounded-lg transition-colors"
              >
                {isBulkDeleting ? 'Menghapus...' : `Ya, Hapus ${selectedWorks.length} Karya`}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
