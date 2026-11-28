export type MpiCategory =
  | 'Matematika'
  | 'IPA & Sains'
  | 'Bahasa & Literasi'
  | 'IPS & Sejarah'
  | 'Seni & Vokasi'
  | 'Tematik & Umum';

export const MPI_CATEGORIES: MpiCategory[] = [
  'Matematika',
  'IPA & Sains',
  'Bahasa & Literasi',
  'IPS & Sejarah',
  'Seni & Vokasi',
  'Tematik & Umum',
];

export const PRIMARY_ADMIN_EMAIL = 'bayusetiadji60@guru.smp.belajar.id';

export interface MpiWork {
  id: string;
  title: string;
  creatorName: string;
  schoolName: string;
  description: string;
  category: MpiCategory;
  autoLabels: string[];
  previewImageUrl: string;
  originalDriveUrl?: string;
  appUrl: string;
  createdAt: Date | null;
  updatedAt: Date | null;
  createdByUid: string;
  isStarterPreview?: boolean;
}

export interface WorkStats {
  workId: string;
  clicks: number;
  lastClickedAt: Date | null;
}

export interface MpiWorkWithStats extends MpiWork {
  clicks: number;
  lastClickedAt: Date | null;
}

export interface AdminUser {
  email: string;
  displayName: string;
  addedByUid: string;
  createdAt: Date | null;
}

export interface CsvImportRow {
  rowNumber: number;
  title: string;
  creatorName: string;
  schoolName: string;
  category: MpiCategory;
  description: string;
  previewImageUrl: string;
  originalDriveUrl: string;
  appUrl: string;
  autoLabels: string[];
  isValid: boolean;
  errors: string[];
}

export interface WorkComment {
  id: string;
  workId: string;
  authorName: string;
  affiliation?: string;
  message: string;
  createdAt: Date | null;
}

