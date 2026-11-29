import { CsvImportRow, MPI_CATEGORIES, MpiCategory, MpiWorkWithStats } from '../types/mpi';

export interface DriveParseResult {
  previewUrl: string;
  driveFileId: string | null;
  isDriveLink: boolean;
}

export function extractGoogleDriveFileId(rawUrl: string): string | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;

  const patterns = [
    /drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/i,
    /drive\.google\.com\/open\?.*?id=([a-zA-Z0-9_-]+)/i,
    /drive\.google\.com\/uc\?.*?id=([a-zA-Z0-9_-]+)/i,
    /drive\.google\.com\/thumbnail\?.*?id=([a-zA-Z0-9_-]+)/i,
    /lh3\.googleusercontent\.com\/d\/([a-zA-Z0-9_-]+)/i,
    /docs\.google\.com\/(?:presentation|document|spreadsheets)\/d\/([a-zA-Z0-9_-]+)/i,
  ];

  for (const regex of patterns) {
    const match = trimmed.match(regex);
    if (match?.[1]) {
      return match[1];
    }
  }
  return null;
}

export function convertDriveUrlToPreview(rawUrl: string): DriveParseResult {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return { previewUrl: '', driveFileId: null, isDriveLink: false };
  }

  const fileId = extractGoogleDriveFileId(trimmed);
  if (fileId) {
    return {
      previewUrl: `https://drive.google.com/thumbnail?id=${fileId}&sz=w1200`,
      driveFileId: fileId,
      isDriveLink: true,
    };
  }

  return {
    previewUrl: sanitizePreviewUrl(trimmed),
    driveFileId: null,
    isDriveLink: false,
  };
}

export function getAlternativeDriveImageUrl(rawUrl: string): string | null {
  const fileId = extractGoogleDriveFileId(rawUrl);
  if (!fileId) return null;
  return `https://lh3.googleusercontent.com/d/${fileId}`;
}

export function sanitizeExternalUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
  } catch {
    return '';
  }
  return '';
}

export function sanitizePreviewUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('/src/assets/images/')) {
    return trimmed;
  }
  return sanitizeExternalUrl(trimmed);
}

const KEYWORD_LABEL_RULES: Array<{ label: string; keywords: string[] }> = [
  { label: 'Simulasi', keywords: ['simulasi', 'simulation', 'virtual lab', 'laboratorium', 'eksperimen', 'percobaan'] },
  { label: 'Kuis Interaktif', keywords: ['kuis', 'quiz', 'evaluasi', 'latihan soal', 'tryout', 'asesmen', 'ujian'] },
  { label: 'Game Edukasi', keywords: ['game', 'permainan', 'gamifikasi', 'petualangan', 'puzzle', 'teka-teki', 'board'] },
  { label: 'Animasi', keywords: ['animasi', 'kartun', 'motion', 'bergerak'] },
  { label: 'Visualisasi 3D', keywords: ['3d', 'tiga dimensi', 'augmented reality', 'ar', 'vr', 'geometri ruang', 'bangun ruang'] },
  { label: 'Video & Audio', keywords: ['video', 'audio', 'suara', 'narasi', 'podcast', 'dubbing'] },
  { label: 'Storytelling', keywords: ['cerita', 'dongeng', 'komik', 'literasi', 'bacaan', 'story'] },
  { label: 'Atlas & Peta', keywords: ['peta', 'atlas', 'geografi', 'sejarah', 'nusantara', 'timeline', 'linimasa'] },
  { label: 'SD', keywords: ['sd ', 'sdn', 'sdit', 'mi ', 'sekolah dasar', 'kelas 1', 'kelas 2', 'kelas 3', 'kelas 4', 'kelas 5', 'kelas 6'] },
  { label: 'SMP', keywords: ['smp', 'smpn', 'smpit', 'mts', 'kelas 7', 'kelas 8', 'kelas 9'] },
  { label: 'SMA/SMK', keywords: ['sma', 'sman', 'smk', 'smkn', 'ma ', 'man ', 'kelas 10', 'kelas 11', 'kelas 12'] },
  { label: 'STEM', keywords: ['fisika', 'kimia', 'biologi', 'sel', 'tata surya', 'listrik', 'algoritma', 'coding', 'robot'] },
  { label: 'Numerasi', keywords: ['pecahan', 'aljabar', 'trigonometri', 'matriks', 'statistika', 'hitung', 'angka'] },
  { label: 'Modul Mandiri', keywords: ['modul', 'e-modul', 'lkpd', 'mandiri', 'bahan ajar'] },
];

const CATEGORY_DEFAULT_LABELS: Record<MpiCategory, string[]> = {
  Matematika: ['Numerasi', 'Interaktif'],
  'IPA & Sains': ['Sains', 'Eksplorasi'],
  'Bahasa & Literasi': ['Literasi', 'Komunikasi'],
  'IPS & Sejarah': ['Wawasan Sosial', 'Kontekstual'],
  'Seni & Vokasi': ['Kreativitas', 'Praktik'],
  'Tematik & Umum': ['Tematik', 'Pembelajaran Aktif'],
};

export function generateKeywordLabels(params: {
  title: string;
  description: string;
  category: MpiCategory;
  schoolName?: string;
}): string[] {
  const haystack = ` ${params.title} ${params.description} ${params.schoolName ?? ''} `.toLowerCase();
  const matched: string[] = [];

  for (const rule of KEYWORD_LABEL_RULES) {
    if (rule.keywords.some((kw) => haystack.includes(kw))) {
      if (!matched.includes(rule.label)) {
        matched.push(rule.label);
      }
    }
    if (matched.length >= 5) break;
  }

  const defaults = CATEGORY_DEFAULT_LABELS[params.category] ?? ['Interaktif'];
  for (const fallback of defaults) {
    if (matched.length >= 4) break;
    if (!matched.includes(fallback)) {
      matched.push(fallback);
    }
  }

  if (matched.length === 0) {
    matched.push('Media Interaktif');
  }

  return matched.slice(0, 6);
}

export function normalizeCategory(raw: string): MpiCategory {
  const val = raw.trim().toLowerCase();
  if (val.includes('matematika') || val.includes('math') || val.includes('hitung')) return 'Matematika';
  if (val.includes('ipa') || val.includes('sains') || val.includes('fisika') || val.includes('biologi') || val.includes('kimia')) {
    return 'IPA & Sains';
  }
  if (val.includes('bahasa') || val.includes('literasi') || val.includes('sastra') || val.includes('inggris') || val.includes('indonesia')) {
    return 'Bahasa & Literasi';
  }
  if (val.includes('ips') || val.includes('sejarah') || val.includes('geografi') || val.includes('ekonomi') || val.includes('ppkn')) {
    return 'IPS & Sejarah';
  }
  if (val.includes('seni') || val.includes('vokasi') || val.includes('tik') || val.includes('informatika') || val.includes('desain') || val.includes('prakarya')) {
    return 'Seni & Vokasi';
  }
  const exact = MPI_CATEGORIES.find((cat) => cat.toLowerCase() === val);
  return exact ?? 'Tematik & Umum';
}

function splitDelimitedRows(text: string, delimiter: string): string[][] {
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentCell = '';
  let inQuotes = false;

  const cleanText = text.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');

  for (let i = 0; i < cleanText.length; i++) {
    const ch = cleanText[i];
    const next = cleanText[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        currentCell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        currentCell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      currentRow.push(currentCell.trim());
      currentCell = '';
    } else if (ch === '\n') {
      currentRow.push(currentCell.trim());
      if (currentRow.some((cell) => cell.length > 0)) {
        rows.push(currentRow);
      }
      currentRow = [];
      currentCell = '';
    } else {
      currentCell += ch;
    }
  }

  currentRow.push(currentCell.trim());
  if (currentRow.some((cell) => cell.length > 0)) {
    rows.push(currentRow);
  }

  return rows;
}

function detectDelimiter(text: string): string {
  const firstLine = text.split(/\r?\n/)[0] ?? '';
  const tabCount = (firstLine.match(/\t/g) ?? []).length;
  const semiCount = (firstLine.match(/;/g) ?? []).length;
  const commaCount = (firstLine.match(/,/g) ?? []).length;

  if (tabCount >= commaCount && tabCount >= semiCount && tabCount > 0) return '\t';
  if (semiCount > commaCount) return ';';
  return ',';
}

export function parseCsvOrTsv(rawText: string): CsvImportRow[] {
  const trimmed = rawText.trim();
  if (!trimmed) return [];

  const delimiter = detectDelimiter(trimmed);
  const rows = splitDelimitedRows(trimmed, delimiter);
  if (rows.length === 0) return [];

  const firstRowLower = rows[0].map((col) => col.toLowerCase().trim());
  const looksLikeHeader = firstRowLower.some(
    (col) =>
      col.includes('judul') ||
      col.includes('title') ||
      col.includes('pembuat') ||
      col.includes('nama') ||
      col.includes('sekolah') ||
      col.includes('kategori') ||
      col.includes('deskripsi') ||
      col.includes('aplikasi') ||
      col.includes('link') ||
      col.includes('url') ||
      col.includes('tautan')
  );

  type HeaderKey =
    | 'title'
    | 'creatorName'
    | 'schoolName'
    | 'category'
    | 'description'
    | 'driveOrPreview'
    | 'appUrl';

  const headerMap: Record<HeaderKey, number> = {
    title: 0,
    creatorName: 1,
    schoolName: 2,
    category: 3,
    description: 4,
    driveOrPreview: 5,
    appUrl: 6,
  };

  let startIndex = 0;
  if (looksLikeHeader) {
    startIndex = 1;
    const matched: Partial<Record<HeaderKey, number>> = {};
    const usedCols = new Set<number>();

    const assign = (key: HeaderKey, idx: number) => {
      if (matched[key] === undefined) {
        matched[key] = idx;
        usedCols.add(idx);
      }
    };

    // Pass 1: Specific & unambiguous headers (check appUrl before generic karya/drive)
    firstRowLower.forEach((col, idx) => {
      if (
        col.includes('aplikasi') ||
        col.includes('website') ||
        col.includes('web') ||
        col.includes('tautan mpi') ||
        col.includes('link mpi') ||
        col.includes('url mpi') ||
        col.includes('link karya') ||
        col.includes('tautan karya') ||
        col.includes('url karya') ||
        col.includes('link media') ||
        col.includes('tautan media') ||
        col.includes('app url') ||
        col.includes('app_url') ||
        col.includes('link app') ||
        col.includes('akses')
      ) {
        assign('appUrl', idx);
      } else if (
        col.includes('gambar') ||
        col.includes('preview') ||
        col.includes('pratinjau') ||
        col.includes('foto') ||
        col.includes('image') ||
        col.includes('img') ||
        col.includes('thumbnail') ||
        col.includes('thumb') ||
        col.includes('screenshot') ||
        col.includes('cover') ||
        col.includes('sampul') ||
        col.includes('poster') ||
        col.includes('drive')
      ) {
        assign('driveOrPreview', idx);
      } else if (
        col.includes('sekolah') ||
        col.includes('instansi') ||
        col.includes('school') ||
        col.includes('asal') ||
        col.includes('unit kerja') ||
        col.includes('lembaga')
      ) {
        assign('schoolName', idx);
      } else if (
        col.includes('pembuat') ||
        col.includes('penulis') ||
        col.includes('creator') ||
        col.includes('guru') ||
        col.includes('author') ||
        col.includes('pengembang') ||
        col.includes('nama')
      ) {
        assign('creatorName', idx);
      } else if (
        col.includes('judul') ||
        col.includes('title') ||
        col.includes('karya') ||
        col.includes('topik') ||
        col.includes('materi')
      ) {
        assign('title', idx);
      } else if (
        col.includes('kategori') ||
        col.includes('mapel') ||
        col.includes('mata pelajaran') ||
        col.includes('rumpun') ||
        col.includes('category')
      ) {
        assign('category', idx);
      } else if (
        col.includes('deskripsi') ||
        col.includes('keterangan') ||
        col.includes('ringkasan') ||
        col.includes('desc')
      ) {
        assign('description', idx);
      }
    });

    // Pass 2: Generic link/url/tautan headers that were not yet classified
    firstRowLower.forEach((col, idx) => {
      if (usedCols.has(idx)) return;
      if (col.includes('link') || col.includes('url') || col.includes('tautan')) {
        if (matched.appUrl === undefined) {
          assign('appUrl', idx);
        } else if (matched.driveOrPreview === undefined) {
          assign('driveOrPreview', idx);
        }
      }
    });

    // Pass 3: Assign unmatched fields to remaining non-metadata columns in order
    const isMetadataCol = (col: string) =>
      col === 'no' ||
      col === 'no.' ||
      col === 'nomor' ||
      col.includes('timestamp') ||
      col.includes('waktu') ||
      col.includes('email');

    const remainingCols = firstRowLower
      .map((col, idx) => ({ col, idx }))
      .filter(({ col, idx }) => !usedCols.has(idx) && !isMetadataCol(col))
      .map(({ idx }) => idx);

    const orderedKeys: HeaderKey[] = [
      'title',
      'creatorName',
      'schoolName',
      'category',
      'description',
      'driveOrPreview',
      'appUrl',
    ];

    orderedKeys.forEach((key) => {
      if (matched[key] !== undefined) {
        headerMap[key] = matched[key]!;
      } else if (remainingCols.length > 0) {
        headerMap[key] = remainingCols.shift()!;
      } else {
        headerMap[key] = -1;
      }
    });
  }

  const parsedRows: CsvImportRow[] = [];

  for (let i = startIndex; i < rows.length; i++) {
    const cols = rows[i];
    const title = (cols[headerMap.title] ?? '').slice(0, 160);
    const creatorName = (cols[headerMap.creatorName] ?? '').slice(0, 120);
    const schoolName = (cols[headerMap.schoolName] ?? '').slice(0, 160);
    const category = normalizeCategory(cols[headerMap.category] ?? '');
    const description = (cols[headerMap.description] ?? '').slice(0, 1000);
    const rawPreview = (cols[headerMap.driveOrPreview] ?? '').slice(0, 1000);
    const rawAppUrl = (cols[headerMap.appUrl] ?? '').slice(0, 1000);

    const { previewUrl } = convertDriveUrlToPreview(rawPreview);
    const appUrl = sanitizeExternalUrl(rawAppUrl);
    const autoLabels = generateKeywordLabels({
      title,
      description,
      category,
      schoolName,
    });

    const errors: string[] = [];
    if (title.length < 2) errors.push('Judul terlalu pendek');
    if (creatorName.length < 2) errors.push('Nama pembuat kosong');
    if (schoolName.length < 2) errors.push('Asal sekolah kosong');
    if (description.length < 5) errors.push('Deskripsi minimal 5 karakter');
    if (!appUrl) errors.push('Tautan aplikasi harus berupa URL http/https yang valid');

    parsedRows.push({
      rowNumber: i + 1,
      title,
      creatorName,
      schoolName,
      category,
      description,
      previewImageUrl: previewUrl,
      originalDriveUrl: rawPreview,
      appUrl,
      autoLabels,
      isValid: errors.length === 0,
      errors,
    });
  }

  return parsedRows;
}

export function swapCsvPreviewLinks(rows: CsvImportRow[]): CsvImportRow[] {
  return rows.map((row) => {
    const nextRawPreview = row.appUrl || '';
    const nextRawAppUrl = row.originalDriveUrl || row.previewImageUrl || '';
    const { previewUrl } = convertDriveUrlToPreview(nextRawPreview);
    const appUrl = sanitizeExternalUrl(nextRawAppUrl);

    const errors: string[] = [];
    if (row.title.length < 2) errors.push('Judul terlalu pendek');
    if (row.creatorName.length < 2) errors.push('Nama pembuat kosong');
    if (row.schoolName.length < 2) errors.push('Asal sekolah kosong');
    if (row.description.length < 5) errors.push('Deskripsi minimal 5 karakter');
    if (!appUrl) errors.push('Tautan aplikasi harus berupa URL http/https yang valid');

    return {
      ...row,
      previewImageUrl: previewUrl,
      originalDriveUrl: nextRawPreview,
      appUrl,
      isValid: errors.length === 0,
      errors,
    };
  });
}

export function exportWorksToCsv(works: MpiWorkWithStats[]): string {
  const headers = [
    'Judul Karya',
    'Pembuat',
    'Asal Sekolah',
    'Kategori',
    'Deskripsi',
    'Label Otomatis',
    'Link Preview / Drive',
    'Link Aplikasi MPI',
    'Jumlah Klik',
  ];

  const escapeCell = (val: string | number) => {
    const str = String(val ?? '');
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const lines = [
    headers.map(escapeCell).join(','),
    ...works.map((w) =>
      [
        w.title,
        w.creatorName,
        w.schoolName,
        w.category,
        w.description,
        w.autoLabels.join(' | '),
        w.originalDriveUrl || w.previewImageUrl,
        w.appUrl,
        w.clicks,
      ]
        .map(escapeCell)
        .join(',')
    ),
  ];

  return lines.join('\n');
}
