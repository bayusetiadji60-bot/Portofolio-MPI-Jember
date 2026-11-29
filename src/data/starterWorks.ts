import { MpiWorkWithStats } from '../types/mpi';

export const ATTACHED_MPI_CSV_PATH = '/assets/aistudio/mpi_jember_1_258c8341.csv';

export const HERO_SHOWCASE_IMAGES = [
  {
    src: '/assets/aistudio/WhatsApp_Image_2026-11-29_at_08.08.21_f5f6e2cc.jpeg',
    alt: 'Peserta pelatihan Media Pembelajaran Interaktif Guru SMP Kabupaten Jember',
  },
  {
    src: '/assets/aistudio/WhatsApp_Image_2026-11-29_at_08.13.30_4f25928a.jpeg',
    alt: 'Pelatihan Media Pembelajaran Interaktif Berbasis STEM Terintegrasi AI Generatif Jenjang SMP Kabupaten Jember',
  },
];

export const STARTER_MPI_WORKS: Omit<MpiWorkWithStats, 'createdAt' | 'updatedAt' | 'lastClickedAt'>[] = [
  {
    id: 'starter-sel-tumbuhan',
    title: 'Penjelajah Sel & Ekosistem Tumbuhan Interaktif',
    creatorName: 'Rina Kusumawardani, S.Pd.',
    schoolName: 'SMP Negeri 4 Yogyakarta',
    description:
      'Media simulasi penampang sel tumbuhan dengan fitur zoom organel, penjelasan audio ringkas, dan kuis identifikasi fungsi kloroplas untuk siswa kelas VII.',
    category: 'IPA & Sains',
    autoLabels: ['Simulasi', 'SMP', 'STEM', 'Kuis Interaktif'],
    previewImageUrl: '/src/assets/images/mpi_preview_sains_1795887462545.jpg',
    originalDriveUrl: '',
    appUrl: 'https://phet.colorado.edu/in/',
    createdByUid: 'starter',
    clicks: 42,
    isStarterPreview: true,
  },
  {
    id: 'starter-geometri-3d',
    title: 'Lab Geometri Ruang & Sudut Trigonometri 3D',
    creatorName: 'Ahmad Fauzan, M.Pd.',
    schoolName: 'SMA Negeri 2 Bandung',
    description:
      'Eksplorasi polihedron 3D interaktif yang memungkinkan siswa memutar bangun ruang, mengubah besar sudut secara real-time, dan memantau nilai sinus-kosinus.',
    category: 'Matematika',
    autoLabels: ['Visualisasi 3D', 'SMA/SMK', 'Numerasi', 'Simulasi'],
    previewImageUrl: '/src/assets/images/mpi_preview_matematika_1795887463662.jpg',
    originalDriveUrl: '',
    appUrl: 'https://www.geogebra.org/3d',
    createdByUid: 'starter',
    clicks: 38,
    isStarterPreview: true,
  },
  {
    id: 'starter-kisah-nusantara',
    title: 'Kisah Kita: Perpustakaan Cerita Rakyat Audio-Interaktif',
    creatorName: 'Dewi Sartika Putri, S.Pd.',
    schoolName: 'SD Negeri Menteng 01 Jakarta',
    description:
      'Platform literasi digital berisi kumpulan fabel dan legenda Nusantara lengkap dengan pemutar narasi suara, penanda kata sulit, serta pertanyaan pemahaman bacaan.',
    category: 'Bahasa & Literasi',
    autoLabels: ['Storytelling', 'Video & Audio', 'SD', 'Literasi'],
    previewImageUrl: '/src/assets/images/mpi_preview_bahasa_1795887463466.jpg',
    originalDriveUrl: '',
    appUrl: 'https://budi.kemdikbud.go.id/',
    createdByUid: 'starter',
    clicks: 54,
    isStarterPreview: true,
  },
  {
    id: 'starter-atlas-nusantara',
    title: 'Kronik Nusantara: Atlas Sejarah & Jalur Maritim',
    creatorName: 'Budi Santoso, S.Pd.',
    schoolName: 'SMP Negeri 1 Surabaya',
    description:
      'Peta sejarah interaktif dengan penggeser linimasa dari era kerajaan maritim hingga kemerdekaan, dilengkapi kartu artefak budaya dan rute perdagangan kuno.',
    category: 'IPS & Sejarah',
    autoLabels: ['Atlas & Peta', 'SMP', 'Wawasan Sosial', 'Interaktif'],
    previewImageUrl: '/src/assets/images/mpi_preview_sejarah_1795887463555.jpg',
    originalDriveUrl: '',
    appUrl: 'https://sumber.belajar.kemdikbud.go.id/',
    createdByUid: 'starter',
    clicks: 31,
    isStarterPreview: true,
  },
];
