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

export function convertDriveUrlToPreview(rawUrl: string, isHtmlReference = false): DriveParseResult {
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed === '-' || /^belum$/i.test(trimmed) || /^tidak ada$/i.test(trimmed)) {
    return { previewUrl: '', driveFileId: null, isDriveLink: false };
  }

  // Google Drive folder links do not have direct image thumbnails
  if (/drive\.google\.com\/(?:drive\/)?(?:u\/\d+\/)?folders\//i.test(trimmed)) {
    return { previewUrl: '', driveFileId: null, isDriveLink: true };
  }

  const fileId = extractGoogleDriveFileId(trimmed);
  if (fileId) {
    return {
      previewUrl: `https://drive.google.com/thumbnail?id=${fileId}&sz=w1200`,
      driveFileId: fileId,
      isDriveLink: true,
    };
  }

  // If the column is specifically "Link html" and contains a webpage URL (not an image),
  // leave previewUrl empty so WorkPreviewImage renders the clean fallback card without broken img requests.
  if (isHtmlReference && !/\.(png|jpe?g|webp|gif|svg)(\?.*)?$/i.test(trimmed)) {
    return { previewUrl: '', driveFileId: null, isDriveLink: false };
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
  if (!trimmed || trimmed === '-' || /^belum$/i.test(trimmed) || /^tidak ada$/i.test(trimmed)) {
    return '';
  }

  // Handle cells containing multiple comma- or whitespace-separated URLs by picking the first candidate
  const firstCandidate = trimmed.split(/[\s,]+/)[0]?.trim() ?? '';
  if (!firstCandidate) return '';

  const candidate =
    !/^https?:\/\//i.test(firstCandidate) &&
    /^[a-z0-9-]+(\.[a-z0-9-]+)+([/?#].*)?$/i.test(firstCandidate)
      ? `https://${firstCandidate}`
      : firstCandidate;

  try {
    const parsed = new URL(candidate);
    if ((parsed.protocol === 'http:' || parsed.protocol === 'https:') && parsed.hostname.includes('.')) {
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
  if (trimmed.startsWith('/src/assets/images/') || trimmed.startsWith('/assets/')) {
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
  { label: 'SD', keywords: [' sd ', 'sdn ', 'sdit ', ' sekolah dasar', 'kelas 1 ', 'kelas 2 ', 'kelas 3 ', 'kelas 4 ', 'kelas 5 ', 'kelas 6 '] },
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

export function normalizeCategory(raw: string, fallbackContext = ''): MpiCategory {
  const val = raw.trim().toLowerCase();
  const check = (text: string): MpiCategory | null => {
    if (!text) return null;
    if (text.includes('matematika') || text.includes('math') || text.includes('hitung') || text.includes('aljabar') || text.includes('statistika')) {
      return 'Matematika';
    }
    if (text.includes('ipa') || text.includes('ilmu pengetahuan alam') || text.includes('sains') || text.includes('fisika') || text.includes('biologi') || text.includes('kimia') || text.includes('ekosistem') || text.includes('listrik') || text.includes('tanah')) {
      return 'IPA & Sains';
    }
    if (
      text.includes('bahasa') ||
      text.includes('b inggris') ||
      text.includes('literasi') ||
      text.includes('sastra') ||
      text.includes('inggris') ||
      text.includes('indonesia') ||
      text.includes('jawa') ||
      text.includes('daerah') ||
      text.includes('macapat') ||
      text.includes('pariwara')
    ) {
      return 'Bahasa & Literasi';
    }
    if (
      text.includes('ips') ||
      text.includes('ilmu pengetahuan sosial') ||
      text.includes('sejarah') ||
      text.includes('geografi') ||
      text.includes('ekonomi') ||
      text.includes('ppkn') ||
      text.includes('pancasila') ||
      text.includes('norma') ||
      text.includes('mitigasi')
    ) {
      return 'IPS & Sejarah';
    }
    if (
      text.includes('seni') ||
      text.includes('sbk') ||
      text.includes('vokasi') ||
      text.includes('tik') ||
      text.includes('informatika') ||
      text.includes('desain') ||
      text.includes('prakarya') ||
      text.includes('kerajinan') ||
      text.includes('pjok') ||
      text.includes('jasmani') ||
      text.includes('olahraga')
    ) {
      return 'Seni & Vokasi';
    }
    return null;
  };

  const fromSubject = check(val);
  if (fromSubject) return fromSubject;

  const exact = MPI_CATEGORIES.find((cat) => cat.toLowerCase() === val);
  if (exact) return exact;

  if (!val && fallbackContext) {
    const fromDesc = check(fallbackContext.toLowerCase());
    if (fromDesc) return fromDesc;
  }

  return 'Tematik & Umum';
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
      col.includes('pelajaran') ||
      col.includes('deskripsi') ||
      col.includes('publikasi') ||
      col.includes('aplikasi') ||
      col.includes('link') ||
      col.includes('url') ||
      col.includes('tautan')
  );

  type HeaderKey =
    | 'title'
    | 'creatorName'
    | 'schoolName'
    | 'mgmpRegion'
    | 'category'
    | 'mpiType'
    | 'description'
    | 'driveOrPreview'
    | 'appUrl';

  const headerMap: Record<HeaderKey, number> = {
    title: 0,
    creatorName: 1,
    schoolName: 2,
    mgmpRegion: -1,
    category: 3,
    mpiType: -1,
    description: 4,
    driveOrPreview: 5,
    appUrl: 6,
  };

  let startIndex = 0;
  let hasHtmlColumn = false;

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

    // Pass 1: Specific & unambiguous headers (prioritize Link publikasi MPI & Link Aplikasi before Link html / Drive)
    firstRowLower.forEach((col, idx) => {
      if (
        col.includes('publikasi') ||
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
        col.includes('html') ||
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
        if (col.includes('html')) hasHtmlColumn = true;
        assign('driveOrPreview', idx);
      } else if (col.includes('wilayah') || col.includes('mgmp')) {
        assign('mgmpRegion', idx);
      } else if (col.includes('jenis')) {
        assign('mpiType', idx);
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

    // Pass 3: Assign unmatched core fields (except title when CSV has no title column)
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
      'creatorName',
      'schoolName',
      'category',
      'description',
      'driveOrPreview',
      'appUrl',
    ];

    headerMap.title = matched.title !== undefined ? matched.title : -1;
    headerMap.mgmpRegion = matched.mgmpRegion !== undefined ? matched.mgmpRegion : -1;
    headerMap.mpiType = matched.mpiType !== undefined ? matched.mpiType : -1;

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
    const rawTitle = (cols[headerMap.title] ?? '').trim().slice(0, 160);
    const creatorName = (cols[headerMap.creatorName] ?? '').trim().slice(0, 120);
    const schoolName = (cols[headerMap.schoolName] ?? '').trim().slice(0, 160);
    const rawSubject = (cols[headerMap.category] ?? '').trim();
    const mpiType = (cols[headerMap.mpiType] ?? '').trim();
    const mgmpRegion = (cols[headerMap.mgmpRegion] ?? '').trim();
    const rawDescription = (cols[headerMap.description] ?? '').trim();
    const rawPreview = (cols[headerMap.driveOrPreview] ?? '').trim().slice(0, 1000);
    const rawAppUrl = (cols[headerMap.appUrl] ?? '').trim().slice(0, 1000);

    const category = normalizeCategory(rawSubject, rawDescription);
    const appUrl = sanitizeExternalUrl(rawAppUrl);
    const { previewUrl } = convertDriveUrlToPreview(rawPreview, hasHtmlColumn);

    const title = deriveTitleFromCsvRow({
      rawTitle,
      rawSubject,
      mpiType,
      description: rawDescription,
      appUrl,
    });

    const description = (
      rawDescription.length >= 5
        ? rawDescription
        : [mpiType, rawSubject, schoolName].filter(Boolean).join(' · ') || 'Media Pembelajaran Interaktif'
    ).slice(0, 1000);

    const keywordLabels = generateKeywordLabels({
      title,
      description,
      category,
      schoolName,
    });

    const structuredLabels: string[] = [];
    if (mpiType) structuredLabels.push(mpiType.slice(0, 40));
    if (rawSubject) {
      const cleanSubject = rawSubject.replace(/\s+/g, ' ').trim();
      if (cleanSubject.length >= 2 && cleanSubject.length <= 28) {
        structuredLabels.push(cleanSubject);
      }
    }
    if (mgmpRegion) structuredLabels.push(`MGMP ${mgmpRegion}`.slice(0, 40));

    const autoLabels = Array.from(new Set([...structuredLabels, ...keywordLabels])).slice(0, 6);

    const errors: string[] = [];
    if (title.length < 2) errors.push('Judul terlalu pendek');
    if (creatorName.length < 2) errors.push('Nama pembuat kosong');
    if (schoolName.length < 2) errors.push('Asal sekolah kosong');
    if (description.length < 5) errors.push('Deskripsi minimal 5 karakter');
    if (!appUrl) errors.push('Link publikasi MPI belum berupa URL http/https yang valid');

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

function deriveTitleFromCsvRow(params: {
  rawTitle: string;
  rawSubject: string;
  mpiType: string;
  description: string;
  appUrl: string;
}): string {
  if (params.rawTitle.length >= 2) {
    return params.rawTitle.slice(0, 160);
  }

  const desc = params.description.replace(/\r\n/g, '\n').trim();

  // Check explicit "Judul MPI: ..." pattern inside long descriptions
  const judulMatch = desc.match(/judul(?:\s+mpi)?\s*[:=]\s*["“]?([^\n"”]{3,110})/i);
  if (judulMatch?.[1]) {
    return judulMatch[1].trim().slice(0, 120);
  }

  // Check quoted title like berjudul "..." or dengan judul "..."
  const quotedTitleMatch = desc.match(/berjudul\s+["“]{1,3}([^"”\n]{3,110})["”]{1,3}/i);
  if (quotedTitleMatch?.[1]) {
    return quotedTitleMatch[1].trim().slice(0, 120);
  }

  // Clean first line
  const firstLine = (desc.split('\n').find((l) => l.trim().length > 0) ?? '')
    .replace(/\uFFFD/g, '—')
    .replace(/^["“]+|["”]+$/g, '')
    .replace(/^deskripsi\s+media\s+pembelajaran\s+interaktif\s*\(mpi\)\s*/i, '')
    .trim();

  const genericDesc = /^(mpi\s+kab\.?\s*jember.*|game\s+edukasi|web\s+interaktif|lab\s+maya|bimtek.*|sangat\s+membantu.*)$/i;

  if (firstLine && !genericDesc.test(firstLine)) {
    const beforeVerb = firstLine
      .split(/\s+(?:merupakan|adalah)\s+/i)[0]
      ?.replace(/^media\s+(?:pembelajaran\s+)?(?:interaktif\s+)?(?:\(mpi\)\s*)?/i, '')
      .replace(/^multimedia\s+pembelajaran\s+interaktif\s*\(mpi\)\s*/i, '')
      .trim();

    if (beforeVerb && beforeVerb.length >= 4 && beforeVerb.length <= 95) {
      return beforeVerb.replace(/[.,:;]+$/, '');
    }
    if (firstLine.length <= 95) {
      return firstLine.replace(/[.,:;]+$/, '');
    }
    const firstSentence = firstLine.split(/[.!?]\s+/)[0]?.trim() ?? '';
    const cleanSource = (firstSentence.length >= 4 ? firstSentence : firstLine).replace(/\uFFFD/g, '—');
    if (cleanSource.length <= 80) {
      return cleanSource.replace(/[.,:;]+$/, '');
    }
    const truncated = cleanSource.slice(0, 76);
    const lastSpace = truncated.lastIndexOf(' ');
    return (lastSpace > 30 ? truncated.slice(0, lastSpace) : truncated).replace(/[.,:;]+$/, '') + '…';
  }

  // Fallback: combine MPI type + Subject + readable host slug if helpful
  const baseLabel = [params.mpiType || 'MPI', params.rawSubject].filter(Boolean).join(' ').trim();
  if (params.appUrl) {
    try {
      const host = new URL(params.appUrl).hostname.split('.')[0] ?? '';
      const cleanSlug = host
        .replace(/^(www|app|sites|share|script)$/i, '')
        .replace(/[-_]+/g, ' ')
        .replace(/\b[a-z0-9]{4,8}$/i, '')
        .trim();
      if (cleanSlug.length >= 4 && cleanSlug.length <= 36) {
        const prettySlug = cleanSlug.replace(/\b\w/g, (c) => c.toUpperCase());
        return `${prettySlug} (${baseLabel || 'MPI'})`.slice(0, 120);
      }
    } catch {
      // Ignore URL parse error
    }
  }

  return (baseLabel || 'Karya Media Pembelajaran Interaktif').slice(0, 120);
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
