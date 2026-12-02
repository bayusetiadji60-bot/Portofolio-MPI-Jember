import React, { useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, User } from 'firebase/auth';
import { ArrowRight, CheckCircle2, ChevronLeft, ChevronRight, Search, X, AlertCircle, Info } from 'lucide-react';
import { auth, googleProvider, testFirestoreConnection } from './lib/firebase';
import {
  checkIsUserAdmin,
  recordWorkClick,
  subscribeWorks,
  subscribeWorkStats,
} from './lib/mpiRepository';
import { ATTACHED_MPI_CSV_PATH, HERO_SHOWCASE_IMAGES, STARTER_MPI_WORKS } from './data/starterWorks';
import { parseCsvOrTsv } from './lib/mpiUtils';
import {
  MPI_CATEGORIES,
  MpiWork,
  MpiWorkWithStats,
  WorkComment,
  WorkStats,
} from './types/mpi';
import { ErrorBoundary } from './components/ErrorBoundary';
import { WorkCard } from './components/WorkCard';
import { ImageZoomModal } from './components/ImageZoomModal';
import { AdminDashboard } from './components/AdminDashboard';
import { UserSubmissionView } from './components/UserSubmissionView';

type ViewMode = 'gallery' | 'submit' | 'admin';
type GallerySort = 'newest' | 'popular' | 'title';

interface ToastState {
  id: number;
  type: 'success' | 'error' | 'info';
  message: string;
}

function AppContent() {
  const [viewMode, setViewMode] = useState<ViewMode>('gallery');

  // Firebase Auth & Admin State
  const [user, setUser] = useState<User | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [isCheckingAdmin, setIsCheckingAdmin] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  // Firestore Data State
  const [cloudWorks, setCloudWorks] = useState<MpiWork[]>([]);
  const [statsMap, setStatsMap] = useState<Record<string, WorkStats>>({});
  const [starterClicks, setStarterClicks] = useState<Record<string, number>>({});
  const [hiddenStarterIds, setHiddenStarterIds] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem('mpi_hidden_starter_ids');
      return saved ? (JSON.parse(saved) as string[]) : [];
    } catch {
      return [];
    }
  });
  const [starterComments, setStarterComments] = useState<Record<string, WorkComment[]>>({});
  const [csvStarterWorks, setCsvStarterWorks] = useState<
    Omit<MpiWorkWithStats, 'createdAt' | 'updatedAt' | 'lastClickedAt'>[] | null
  >(null);
  const [isLoadingWorks, setIsLoadingWorks] = useState(true);
  const [isLoadingPresetCsv, setIsLoadingPresetCsv] = useState(true);

  // Gallery Filter & Search State
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('Semua');
  const [selectedLabel, setSelectedLabel] = useState<string | null>(null);
  const [sortBy, setSortBy] = useState<GallerySort>('newest');

  // Lightbox Zoom Modal & Toast
  const [zoomWork, setZoomWork] = useState<MpiWorkWithStats | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);

  // Hero Image Slider State
  const [heroSlideIndex, setHeroSlideIndex] = useState(0);
  const [isHeroPaused, setIsHeroPaused] = useState(false);
  const heroTouchStartX = useRef<number | null>(null);

  useEffect(() => {
    if (viewMode !== 'gallery' || isHeroPaused || HERO_SHOWCASE_IMAGES.length <= 1) {
      return;
    }
    const timer = window.setInterval(() => {
      setHeroSlideIndex((prev) => (prev + 1) % HERO_SHOWCASE_IMAGES.length);
    }, 5000);
    return () => window.clearInterval(timer);
  }, [viewMode, isHeroPaused]);

  const handlePrevHeroSlide = () => {
    setHeroSlideIndex((prev) => (prev - 1 + HERO_SHOWCASE_IMAGES.length) % HERO_SHOWCASE_IMAGES.length);
  };

  const handleNextHeroSlide = () => {
    setHeroSlideIndex((prev) => (prev + 1) % HERO_SHOWCASE_IMAGES.length);
  };

  const showToast = (type: ToastState['type'], message: string) => {
    const id = Date.now();
    setToast({ id, type, message });
    setTimeout(() => {
      setToast((prev) => (prev?.id === id ? null : prev));
    }, 4200);
  };

  // Boot Firestore connection check & subscribe public gallery + stats
  useEffect(() => {
    testFirestoreConnection();

    const unsubWorks = subscribeWorks(
      (items) => {
        setCloudWorks(items);
        setIsLoadingWorks(false);
      },
      () => {
        setIsLoadingWorks(false);
      }
    );

    const unsubStats = subscribeWorkStats((map) => {
      setStatsMap(map);
    });

    return () => {
      unsubWorks();
      unsubStats();
    };
  }, []);

  // Load & parse attached Jember MPI CSV for automatic portfolio display
  useEffect(() => {
    let active = true;
    fetch(ATTACHED_MPI_CSV_PATH)
      .then((res) => (res.ok ? res.text() : ''))
      .then((csvText) => {
        if (!active || !csvText.trim()) return;
        const parsed = parseCsvOrTsv(csvText)
          .filter((row) => row.isValid)
          .map((row) => ({
            id: `csv_jember_${row.rowNumber}`,
            title: row.title,
            creatorName: row.creatorName,
            schoolName: row.schoolName,
            description: row.description,
            category: row.category,
            autoLabels: row.autoLabels,
            previewImageUrl: row.previewImageUrl,
            originalDriveUrl: row.originalDriveUrl,
            appUrl: row.appUrl,
            createdByUid: 'csv-preset',
            clicks: 0,
            isStarterPreview: true,
          }));
        if (parsed.length > 0) {
          setCsvStarterWorks(parsed);
        }
      })
      .catch(() => {
        // Fallback silently to STARTER_MPI_WORKS if local CSV cannot be loaded
      })
      .finally(() => {
        if (active) setIsLoadingPresetCsv(false);
      });
    return () => {
      active = false;
    };
  }, []);

  // Auth listener & Admin verification
  useEffect(() => {
    const unsubAuth = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      if (!nextUser) {
        setIsAdmin(false);
        setIsCheckingAdmin(false);
        return;
      }
      setIsCheckingAdmin(true);
      try {
        const verified = await checkIsUserAdmin(nextUser.email, nextUser.emailVerified);
        setIsAdmin(verified);
      } catch {
        setIsAdmin(false);
      } finally {
        setIsCheckingAdmin(false);
      }
    });
    return () => unsubAuth();
  }, []);

  const hasCloudWorks = cloudWorks.length > 0;

  const getWorkSignature = (item: { creatorName: string; appUrl: string }) =>
    `${item.creatorName.trim().toLowerCase()}||${item.appUrl.trim().toLowerCase()}`;

  // Merge Cloud Firestore works with unsynced CSV works so manual additions never hide existing works
  const mergedWorks: MpiWorkWithStats[] = useMemo(() => {
    const cloudItems: MpiWorkWithStats[] = cloudWorks.map((work) => {
      const stat = statsMap[work.id];
      return {
        ...work,
        clicks: stat?.clicks ?? 0,
        lastClickedAt: stat?.lastClickedAt ?? null,
      };
    });

    if (csvStarterWorks && csvStarterWorks.length > 0) {
      const cloudSignatures = new Set(cloudItems.map(getWorkSignature));
      const matchedCsvCount = csvStarterWorks.filter((item) =>
        cloudSignatures.has(getWorkSignature(item))
      ).length;

      // Once the CSV dataset is bulk-synced to Cloud Firestore (>= 10 matched entries), Cloud becomes sole source of truth
      if (matchedCsvCount < 10) {
        const remainingCsvItems: MpiWorkWithStats[] = csvStarterWorks
          .filter(
            (item) =>
              !hiddenStarterIds.includes(item.id) &&
              !cloudSignatures.has(getWorkSignature(item))
          )
          .map((item) => ({
            ...item,
            createdAt: null,
            updatedAt: null,
            lastClickedAt: null,
            clicks: Math.max(0, item.clicks + (starterClicks[item.id] ?? 0)),
          }));
        return [...cloudItems, ...remainingCsvItems];
      }

      return cloudItems;
    }

    if (hasCloudWorks) {
      return cloudItems;
    }

    return STARTER_MPI_WORKS.filter((item) => !hiddenStarterIds.includes(item.id)).map((item) => ({
      ...item,
      createdAt: null,
      updatedAt: null,
      lastClickedAt: null,
      clicks: Math.max(0, item.clicks + (starterClicks[item.id] ?? 0)),
    }));
  }, [hasCloudWorks, cloudWorks, statsMap, csvStarterWorks, starterClicks, hiddenStarterIds]);

  // Keep zoomed work synced with live click count updates
  const activeZoomWork = useMemo(() => {
    if (!zoomWork) return null;
    return mergedWorks.find((w) => w.id === zoomWork.id) ?? zoomWork;
  }, [zoomWork, mergedWorks]);

  // Filter & Sort Gallery
  const filteredWorks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = mergedWorks.filter((work) => {
      if (selectedCategory !== 'Semua' && work.category !== selectedCategory) {
        return false;
      }
      if (selectedLabel && !work.autoLabels.includes(selectedLabel)) {
        return false;
      }
      if (!q) return true;
      return (
        work.title.toLowerCase().includes(q) ||
        work.creatorName.toLowerCase().includes(q) ||
        work.schoolName.toLowerCase().includes(q) ||
        work.description.toLowerCase().includes(q) ||
        work.category.toLowerCase().includes(q) ||
        work.autoLabels.some((lbl) => lbl.toLowerCase().includes(q))
      );
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'popular') return b.clicks - a.clicks;
      if (sortBy === 'title') return a.title.localeCompare(b.title, 'id');
      const timeA = a.createdAt?.getTime() ?? 0;
      const timeB = b.createdAt?.getTime() ?? 0;
      return timeB - timeA;
    });
  }, [mergedWorks, searchQuery, selectedCategory, selectedLabel, sortBy]);

  // Summary metrics for Hero strip
  const galleryMetrics = useMemo(() => {
    const totalWorks = mergedWorks.length;
    const totalSchools = new Set(mergedWorks.map((w) => w.schoolName.trim().toLowerCase())).size;
    const activeCategories = new Set(mergedWorks.map((w) => w.category)).size;
    const totalClicks = mergedWorks.reduce((sum, w) => sum + w.clicks, 0);
    return { totalWorks, totalSchools, activeCategories, totalClicks };
  }, [mergedWorks]);

  const handleOpenApp = (work: MpiWorkWithStats) => {
    if (work.isStarterPreview) {
      setStarterClicks((prev) => ({
        ...prev,
        [work.id]: (prev[work.id] ?? 0) + 1,
      }));
      return;
    }
    recordWorkClick(work.id);
  };

  const handleResetStarterClicks = (workId: string) => {
    const starterItem =
      (csvStarterWorks ?? []).find((w) => w.id === workId) ??
      STARTER_MPI_WORKS.find((w) => w.id === workId);
    const baseClicks = starterItem?.clicks ?? 0;
    setStarterClicks((prev) => ({
      ...prev,
      [workId]: -baseClicks,
    }));
  };

  const handleDeleteStarterWork = (workId: string) => {
    setHiddenStarterIds((prev) => {
      const next = prev.includes(workId) ? prev : [...prev, workId];
      try {
        localStorage.setItem('mpi_hidden_starter_ids', JSON.stringify(next));
      } catch {
        // Ignore storage error
      }
      return next;
    });
  };

  const handleDeleteStarterWorks = (workIds: string[]) => {
    if (workIds.length === 0) return;
    setHiddenStarterIds((prev) => {
      const next = Array.from(new Set([...prev, ...workIds]));
      try {
        localStorage.setItem('mpi_hidden_starter_ids', JSON.stringify(next));
      } catch {
        // Ignore storage error
      }
      return next;
    });
  };

  const handleCloudWorksDeleted = (deletedItems: MpiWorkWithStats[]) => {
    if (!csvStarterWorks || deletedItems.length === 0) return;
    const deletedSigs = new Set(deletedItems.map(getWorkSignature));
    const matchingStarterIds = csvStarterWorks
      .filter((item) => deletedSigs.has(getWorkSignature(item)))
      .map((item) => item.id);
    if (matchingStarterIds.length > 0) {
      handleDeleteStarterWorks(matchingStarterIds);
    }
  };

  const handleAddStarterComment = (workId: string, comment: WorkComment) => {
    setStarterComments((prev) => ({
      ...prev,
      [workId]: [comment, ...(prev[workId] ?? [])],
    }));
  };

  const handleDeleteStarterComment = (workId: string, commentId: string) => {
    setStarterComments((prev) => ({
      ...prev,
      [workId]: (prev[workId] ?? []).filter((c) => c.id !== commentId),
    }));
  };

  const handleSignIn = async () => {
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const code = (err as { code?: string })?.code ?? '';
      const rawMessage = err instanceof Error ? err.message : '';
      if (code === 'auth/unauthorized-domain' || rawMessage.includes('auth/unauthorized-domain')) {
        const domain = typeof window !== 'undefined' ? window.location.hostname : 'domain ini';
        const msg = `Domain "${domain}" belum terdaftar di Firebase Authentication. Tambahkan "${domain}" pada menu Authentication → Settings → Authorized domains di Firebase Console.`;
        setAuthError(msg);
        showToast('error', msg);
      } else if (code === 'auth/popup-blocked') {
        const msg = 'Jendela login Google diblokir oleh browser. Izinkan pop-up untuk situs ini lalu coba lagi.';
        setAuthError(msg);
        showToast('error', msg);
      } else {
        const msg = rawMessage || 'Login Google dibatalkan atau gagal.';
        setAuthError(msg);
        showToast('error', msg);
      }
    }
  };

  const handleSignOut = async () => {
    setAuthError(null);
    await signOut(auth);
    showToast('info', 'Anda telah keluar dari sesi akun Google.');
  };

  const handleResetFilters = () => {
    setSearchQuery('');
    setSelectedCategory('Semua');
    setSelectedLabel(null);
    setSortBy('newest');
  };

  const navigateToSection = (sectionId: string) => {
    if (viewMode !== 'gallery') {
      setViewMode('gallery');
      setTimeout(() => {
        document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth' });
      }, 60);
    } else {
      document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth' });
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC] text-[#0F172A]">
      {/* Top Bar Contract: 3 Zones Separated by gap-8 */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-xs border-b border-slate-200">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single-line Wordmark */}
          <a
            href="#beranda"
            onClick={(e) => {
              e.preventDefault();
              navigateToSection('beranda');
            }}
            className="text-lg font-bold tracking-tight text-slate-900 font-display whitespace-nowrap shrink-0"
          >
            Galeri MPI
          </a>

          {/* Zone 2: 4 Concise Nav Links */}
          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600">
            <button
              type="button"
              onClick={() => navigateToSection('beranda')}
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              Beranda
            </button>
            <button
              type="button"
              onClick={() => navigateToSection('katalog')}
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              Katalog Karya
            </button>
            <button
              type="button"
              onClick={() => navigateToSection('kategori-bar')}
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              Kategori
            </button>
            <button
              type="button"
              onClick={() => {
                setViewMode('submit');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className={`hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 ${
                viewMode === 'submit' ? 'text-blue-700 font-semibold' : ''
              }`}
            >
              Unggah Karya
            </button>
            {viewMode === 'admin' && (
              <button
                type="button"
                onClick={() => {
                  document.getElementById('tentang')?.scrollIntoView({ behavior: 'smooth' });
                }}
                className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
              >
                Panduan Admin
              </button>
            )}
          </nav>

          {/* Zone 3: Single Primary Action */}
          <div className="flex items-center shrink-0">
            {viewMode === 'gallery' ? (
              <button
                type="button"
                onClick={() => {
                  setViewMode('admin');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className="px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                Dashboard Admin
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setViewMode('gallery')}
                className="px-4 py-2 text-xs font-semibold text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                Lihat Galeri
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1">
        {viewMode === 'submit' ? (
          <UserSubmissionView
            user={user}
            authError={authError}
            works={mergedWorks}
            onSignIn={handleSignIn}
            onSignOut={handleSignOut}
            onNotify={showToast}
            onExit={() => setViewMode('gallery')}
          />
        ) : viewMode === 'admin' ? (
          <>
            <AdminDashboard
              user={user}
              isAdmin={isAdmin}
              isCheckingAdmin={isCheckingAdmin}
              authError={authError}
              works={mergedWorks}
              hasCloudWorks={hasCloudWorks}
              onSignIn={handleSignIn}
              onSignOut={handleSignOut}
              onResetStarterClicks={handleResetStarterClicks}
              onDeleteStarterWork={handleDeleteStarterWork}
              onDeleteStarterWorks={handleDeleteStarterWorks}
              onCloudWorksDeleted={handleCloudWorksDeleted}
              onNotify={showToast}
              onExitAdmin={() => setViewMode('gallery')}
            />

            {/* ADMIN GUIDE / ABOUT SECTION (Admin Only) */}
            <section id="tentang" className="bg-white border-t border-slate-200">
              <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-14 md:py-16">
                <div className="max-w-2xl mb-10">
                  <h2 className="text-2xl font-bold text-slate-900 tracking-tight mb-2">
                    Dari Link Google Drive ke Etalase Pembelajaran Terukur
                  </h2>
                  <p className="text-sm text-slate-600 leading-relaxed">
                    Platform ini dirancang khusus bagi panitia dan peserta pelatihan pembuatan Media Pembelajaran Interaktif agar seluruh karya tersusun rapi, mudah ditemukan, dan dapat langsung dimanfaatkan di kelas.
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-8 pt-6 border-t border-slate-200">
                  <div>
                    <h3 className="text-base font-bold text-slate-900 mb-2">
                      01. Pratinjau Otomatis Google Drive
                    </h3>
                    <p className="text-sm text-slate-600 leading-relaxed">
                      Cukup tempelkan tautan Google Drive atau impor data CSV dari Google Sheets hasil pengumpulan tugas peserta untuk menampilkan gambar pratinjau secara instan.
                    </p>
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-slate-900 mb-2">
                      02. Label Otomatis & Pencarian Cepat
                    </h3>
                    <p className="text-sm text-slate-600 leading-relaxed">
                      Setiap karya otomatis dilabeli berdasarkan jenjang, pendekatan media, dan topik, serta dapat diperkaya dengan saran AI agar guru lain cepat menemukan media yang tepat.
                    </p>
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-slate-900 mb-2">
                      03. Analitik Kunjungan Karya
                    </h3>
                    <p className="text-sm text-slate-600 leading-relaxed">
                      Setiap klik pada tombol tautan aplikasi tercatat otomatis di database cloud untuk membantu penyelenggara memantau karya mana yang paling sering diakses.
                    </p>
                  </div>
                </div>
              </div>
            </section>
          </>
        ) : (
          <>
            {/* HERO SPLIT SECTION */}
            <section id="beranda" className="bg-white border-b border-slate-200">
              <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-12 md:py-16 lg:py-20">
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
                  <div className="lg:col-span-6 flex flex-col justify-center">
                    <p className="text-xs font-semibold text-blue-700 tracking-wide mb-3">
                      Etalase Karya Pelatihan Pembuatan MPI
                    </p>
                    <h1 className="text-3xl sm:text-4xl lg:text-5xl font-bold text-slate-900 tracking-tight text-balance leading-[1.12] mb-5">
                      Portofolio Media Pembelajaran Interaktif Guru SMP Kabupaten Jember
                    </h1>
                    <p className="text-base text-slate-600 leading-relaxed max-w-xl mb-8">
                      Temukan ragam aplikasi pembelajaran digital hasil pelatihan guru lintas jenjang dan mata pelajaran. Perbesar pratinjau antarmuka, telusuri berdasarkan topik, dan akses aplikasinya secara langsung.
                    </p>
                    <div className="flex flex-wrap items-center gap-4">
                      <button
                        type="button"
                        onClick={() => navigateToSection('katalog')}
                        className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
                      >
                        <span>Jelajahi Katalog</span>
                        <ArrowRight className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setViewMode('submit');
                          window.scrollTo({ top: 0, behavior: 'smooth' });
                        }}
                        className="px-5 py-3 text-sm font-semibold text-slate-700 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0"
                      >
                        Unggah Karya Saya
                      </button>
                    </div>
                  </div>

                  <div className="lg:col-span-6">
                    <div
                      className="relative group h-full min-h-[260px] lg:min-h-[380px] rounded-2xl overflow-hidden border border-slate-200 bg-slate-100 select-none"
                      onMouseEnter={() => setIsHeroPaused(true)}
                      onMouseLeave={() => setIsHeroPaused(false)}
                      onTouchStart={(e) => {
                        heroTouchStartX.current = e.touches[0]?.clientX ?? null;
                      }}
                      onTouchEnd={(e) => {
                        const startX = heroTouchStartX.current;
                        const endX = e.changedTouches[0]?.clientX ?? null;
                        heroTouchStartX.current = null;
                        if (startX === null || endX === null) return;
                        const delta = endX - startX;
                        if (Math.abs(delta) > 40) {
                          if (delta < 0) handleNextHeroSlide();
                          else handlePrevHeroSlide();
                        }
                      }}
                    >
                      <div
                        className={`flex h-full transition-transform duration-500 ease-out ${
                          heroSlideIndex === 0 ? 'translate-x-0' : '-translate-x-full'
                        }`}
                      >
                        {HERO_SHOWCASE_IMAGES.map((slide) => (
                          <div key={slide.src} className="w-full h-full shrink-0">
                            <img
                              src={slide.src}
                              alt={slide.alt}
                              className="w-full h-full object-cover"
                            />
                          </div>
                        ))}
                      </div>

                      <button
                        type="button"
                        onClick={handlePrevHeroSlide}
                        aria-label="Foto sebelumnya"
                        className="absolute left-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-white/90 hover:bg-white text-slate-900 border border-slate-200 shadow-sm flex items-center justify-center transition-opacity md:opacity-0 md:group-hover:opacity-100 focus:opacity-100"
                      >
                        <ChevronLeft className="w-4 h-4" />
                      </button>

                      <button
                        type="button"
                        onClick={handleNextHeroSlide}
                        aria-label="Foto berikutnya"
                        className="absolute right-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-white/90 hover:bg-white text-slate-900 border border-slate-200 shadow-sm flex items-center justify-center transition-opacity md:opacity-0 md:group-hover:opacity-100 focus:opacity-100"
                      >
                        <ChevronRight className="w-4 h-4" />
                      </button>

                      <div className="absolute bottom-3 left-1/2 -translate-x-1/2 flex items-center gap-2 bg-slate-900/45 backdrop-blur-xs px-2.5 py-1.5 rounded-full">
                        {HERO_SHOWCASE_IMAGES.map((slide, idx) => (
                          <button
                            key={slide.src}
                            type="button"
                            onClick={() => setHeroSlideIndex(idx)}
                            aria-label={`Tampilkan foto ${idx + 1}`}
                            className={`h-2 rounded-full transition-all ${
                              heroSlideIndex === idx
                                ? 'w-6 bg-white'
                                : 'w-2 bg-white/55 hover:bg-white/85'
                            }`}
                          />
                        ))}
                      </div>
                    </div>
                  </div>
                </div>

                {/* 4-Column KPI Strip Below Hero Split */}
                <div className="mt-12 pt-8 border-t border-slate-200 grid grid-cols-2 lg:grid-cols-4 gap-6">
                  <div>
                    <p className="text-2xl sm:text-3xl font-bold text-slate-900 font-mono tabular-nums">
                      {galleryMetrics.totalWorks.toLocaleString('id-ID')}
                    </p>
                    <p className="text-xs font-medium text-slate-500 mt-1">
                      Karya MPI Terkurasi
                    </p>
                  </div>
                  <div>
                    <p className="text-2xl sm:text-3xl font-bold text-slate-900 font-mono tabular-nums">
                      {galleryMetrics.totalSchools.toLocaleString('id-ID')}
                    </p>
                    <p className="text-xs font-medium text-slate-500 mt-1">
                      Sekolah & Instansi Asal
                    </p>
                  </div>
                  <div>
                    <p className="text-2xl sm:text-3xl font-bold text-slate-900 font-mono tabular-nums">
                      {galleryMetrics.activeCategories.toLocaleString('id-ID')}
                    </p>
                    <p className="text-xs font-medium text-slate-500 mt-1">
                      Rumpun Mata Pelajaran
                    </p>
                  </div>
                  <div>
                    <p className="text-2xl sm:text-3xl font-bold text-blue-700 font-mono tabular-nums">
                      {galleryMetrics.totalClicks.toLocaleString('id-ID')}
                    </p>
                    <p className="text-xs font-medium text-slate-500 mt-1">
                      Total Akses Aplikasi
                    </p>
                  </div>
                </div>
              </div>
            </section>

            {/* PORTFOLIO CATALOG SECTION */}
            <section id="katalog" className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-12 md:py-16">
              <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
                <div>
                  <h2 className="text-2xl md:text-3xl font-bold text-slate-900 tracking-tight">
                    Katalog Portofolio MPI
                  </h2>
                  <p className="text-sm text-slate-600 mt-1">
                    Klik gambar pratinjau untuk memperbesar detail antarmuka, atau buka aplikasi langsung.
                  </p>
                </div>
                <div className="text-xs font-mono tabular-nums text-slate-500">
                  Menampilkan {filteredWorks.length} dari {mergedWorks.length} karya
                </div>
              </div>

              {/* Quick Search & Sort Bar */}
              <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 mb-6 space-y-4">
                <div className="flex flex-col md:flex-row gap-3">
                  <div className="relative flex-1">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Pencarian cepat: judul karya, nama pembuat, asal sekolah, atau label..."
                      className="w-full pl-10 pr-10 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700 focus:bg-white"
                    />
                    {searchQuery && (
                      <button
                        type="button"
                        onClick={() => setSearchQuery('')}
                        aria-label="Hapus pencarian"
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    )}
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    <select
                      value={sortBy}
                      onChange={(e) => setSortBy(e.target.value as GallerySort)}
                      aria-label="Urutkan katalog"
                      className="px-3.5 py-2.5 text-xs font-medium bg-slate-50 border border-slate-200 rounded-lg text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-700"
                    >
                      <option value="newest">Urutkan: Terbaru</option>
                      <option value="popular">Urutkan: Terpopuler</option>
                      <option value="title">Urutkan: Judul A–Z</option>
                    </select>
                  </div>
                </div>

                {/* Category Filter Segmented Controls */}
                <div id="kategori-bar" className="flex flex-wrap items-center gap-1.5 pt-1">
                  {(['Semua', ...MPI_CATEGORIES] as const).map((cat) => {
                    const active = selectedCategory === cat;
                    return (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setSelectedCategory(cat)}
                        className={`px-3.5 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                          active
                            ? 'bg-blue-700 text-white'
                            : 'bg-slate-100 text-slate-600 hover:text-slate-900 hover:bg-slate-200'
                        }`}
                      >
                        {cat}
                      </button>
                    );
                  })}

                  {selectedLabel && (
                    <button
                      type="button"
                      onClick={() => setSelectedLabel(null)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg ml-auto transition-colors whitespace-nowrap"
                    >
                      <span>Label: #{selectedLabel}</span>
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {/* Gallery Grid */}
              {isLoadingWorks || isLoadingPresetCsv ? (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 lg:gap-8">
                  {[1, 2, 3].map((idx) => (
                    <div
                      key={idx}
                      className="bg-white border border-slate-200 rounded-2xl overflow-hidden animate-pulse"
                    >
                      <div className="aspect-[4/3] bg-slate-200" />
                      <div className="p-6 space-y-3">
                        <div className="h-3 w-1/3 bg-slate-200 rounded" />
                        <div className="h-5 w-4/5 bg-slate-200 rounded" />
                        <div className="h-3 w-1/2 bg-slate-200 rounded" />
                        <div className="h-12 w-full bg-slate-100 rounded" />
                      </div>
                    </div>
                  ))}
                </div>
              ) : filteredWorks.length === 0 ? (
                <div className="bg-white border border-slate-200 rounded-2xl p-12 text-center">
                  <h3 className="text-base font-bold text-slate-900 mb-1">
                    Belum Ada Karya yang Sesuai Pencarian
                  </h3>
                  <p className="text-sm text-slate-600 max-w-md mx-auto mb-6">
                    Coba gunakan kata kunci lain, pilih kategori berbeda, atau atur ulang filter yang sedang aktif.
                  </p>
                  <button
                    type="button"
                    onClick={handleResetFilters}
                    className="px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors"
                  >
                    Tampilkan Semua Karya
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 lg:gap-8">
                  {filteredWorks.map((work) => (
                    <WorkCard
                      key={work.id}
                      work={work}
                      isAdmin={isAdmin}
                      starterComments={starterComments[work.id] ?? []}
                      onAddStarterComment={handleAddStarterComment}
                      onDeleteStarterComment={handleDeleteStarterComment}
                      onNotify={showToast}
                      onZoom={(w) => setZoomWork(w)}
                      onOpenApp={handleOpenApp}
                      onSelectLabel={(lbl) => setSelectedLabel(lbl)}
                    />
                  ))}
                </div>
              )}
            </section>
          </>
        )}
      </main>

      {/* Quiet Editorial Footer */}
      <footer className="bg-white border-t border-slate-200">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500">
          <p>Galeri Portofolio MPI · Katalog Hasil Pelatihan Pembuatan Media Pembelajaran Interaktif</p>
          <div className="flex items-center gap-6">
            <button
              type="button"
              onClick={() => navigateToSection('katalog')}
              className="hover:text-slate-900 transition-colors"
            >
              Katalog Karya
            </button>
            <button
              type="button"
              onClick={() => {
                setViewMode('submit');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className="hover:text-slate-900 transition-colors"
            >
              Unggah Karya
            </button>
            <button
              type="button"
              onClick={() => {
                setViewMode('admin');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className="hover:text-slate-900 transition-colors"
            >
              Dashboard Admin
            </button>
          </div>
        </div>
      </footer>

      {/* Image Zoom Lightbox Modal */}
      <ImageZoomModal
        work={activeZoomWork}
        isAdmin={isAdmin}
        starterComments={activeZoomWork ? starterComments[activeZoomWork.id] ?? [] : []}
        onAddStarterComment={handleAddStarterComment}
        onDeleteStarterComment={handleDeleteStarterComment}
        onNotify={showToast}
        onClose={() => setZoomWork(null)}
        onOpenApp={handleOpenApp}
      />

      {/* Non-Blocking Toast Notification */}
      {toast && (
        <div
          role="status"
          className={`fixed bottom-5 right-5 z-50 max-w-sm bg-white border rounded-xl px-4 py-3 shadow-lg flex items-start gap-3 text-xs ${
            toast.type === 'success'
              ? 'border-emerald-200 text-emerald-900'
              : toast.type === 'error'
              ? 'border-red-200 text-red-900'
              : 'border-slate-200 text-slate-800'
          }`}
        >
          {toast.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
          ) : toast.type === 'error' ? (
            <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
          ) : (
            <Info className="w-4 h-4 text-blue-700 shrink-0 mt-0.5" />
          )}
          <span className="flex-1 leading-relaxed">{toast.message}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            aria-label="Tutup notifikasi"
            className="text-slate-400 hover:text-slate-700 shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppContent />
    </ErrorBoundary>
  );
}
