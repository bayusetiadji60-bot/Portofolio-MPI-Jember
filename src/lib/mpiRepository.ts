import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import { sanitizeExternalUrl, sanitizePreviewUrl } from './mpiUtils';
import {
  AdminUser,
  MpiCategory,
  MpiWork,
  PRIMARY_ADMIN_EMAIL,
  WorkComment,
  WorkStats,
} from '../types/mpi';

export interface WorkPayloadInput {
  title: string;
  creatorName: string;
  schoolName: string;
  description: string;
  category: MpiCategory;
  autoLabels: string[];
  previewImageUrl: string;
  originalDriveUrl?: string;
  appUrl: string;
}

function toDate(val: unknown): Date | null {
  if (val instanceof Timestamp) return val.toDate();
  if (val instanceof Date) return val;
  return null;
}

export function generateWorkId(): string {
  const randomPart = Math.random().toString(36).slice(2, 8);
  return `mpi_${Date.now().toString(36)}_${randomPart}`;
}

export function sanitizeWorkPayload(input: WorkPayloadInput) {
  const cleanTitle = input.title.trim().slice(0, 160);
  const cleanCreator = input.creatorName.trim().slice(0, 120);
  const cleanSchool = input.schoolName.trim().slice(0, 160);
  const cleanDesc = input.description.trim().slice(0, 1000);
  const cleanPreview = sanitizePreviewUrl(input.previewImageUrl).slice(0, 1000);
  const cleanDrive = (input.originalDriveUrl ?? '').trim().slice(0, 1000);
  const cleanAppUrl = sanitizeExternalUrl(input.appUrl).slice(0, 1000);
  const cleanLabels = input.autoLabels
    .map((label) => label.replace(/^#+/, '').trim().slice(0, 40))
    .filter((label) => label.length >= 1)
    .slice(0, 6);

  if (cleanTitle.length < 2) throw new Error('Judul karya minimal 2 karakter.');
  if (cleanCreator.length < 2) throw new Error('Nama pembuat minimal 2 karakter.');
  if (cleanSchool.length < 2) throw new Error('Asal sekolah minimal 2 karakter.');
  if (cleanDesc.length < 5) throw new Error('Deskripsi singkat minimal 5 karakter.');
  if (!cleanAppUrl) throw new Error('Tautan aplikasi harus berupa URL http:// atau https:// yang valid.');

  return {
    title: cleanTitle,
    creatorName: cleanCreator,
    schoolName: cleanSchool,
    description: cleanDesc,
    category: input.category,
    autoLabels: cleanLabels,
    previewImageUrl: cleanPreview,
    originalDriveUrl: cleanDrive,
    appUrl: cleanAppUrl,
  };
}

export function subscribeWorks(
  onData: (works: MpiWork[]) => void,
  onError?: (err: unknown) => void
): () => void {
  const worksQuery = query(collection(db, 'works'), orderBy('createdAt', 'desc'));
  return onSnapshot(
    worksQuery,
    (snapshot) => {
      const items: MpiWork[] = snapshot.docs.map((docSnap) => {
        const d = docSnap.data();
        return {
          id: docSnap.id,
          title: String(d.title ?? ''),
          creatorName: String(d.creatorName ?? ''),
          schoolName: String(d.schoolName ?? ''),
          description: String(d.description ?? ''),
          category: d.category as MpiCategory,
          autoLabels: Array.isArray(d.autoLabels) ? d.autoLabels.map(String) : [],
          previewImageUrl: String(d.previewImageUrl ?? ''),
          originalDriveUrl: typeof d.originalDriveUrl === 'string' ? d.originalDriveUrl : '',
          appUrl: String(d.appUrl ?? ''),
          createdAt: toDate(d.createdAt),
          updatedAt: toDate(d.updatedAt),
          createdByUid: String(d.createdByUid ?? ''),
        };
      });
      onData(items);
    },
    (error) => {
      if (onError) onError(error);
      handleFirestoreError(error, OperationType.LIST, 'works');
    }
  );
}

export function subscribeWorkStats(
  onData: (statsMap: Record<string, WorkStats>) => void,
  onError?: (err: unknown) => void
): () => void {
  return onSnapshot(
    collection(db, 'workStats'),
    (snapshot) => {
      const map: Record<string, WorkStats> = {};
      snapshot.docs.forEach((docSnap) => {
        const d = docSnap.data();
        map[docSnap.id] = {
          workId: String(d.workId ?? docSnap.id),
          clicks: typeof d.clicks === 'number' ? d.clicks : 0,
          lastClickedAt: toDate(d.lastClickedAt),
        };
      });
      onData(map);
    },
    (error) => {
      if (onError) onError(error);
      handleFirestoreError(error, OperationType.LIST, 'workStats');
    }
  );
}

export async function checkIsUserAdmin(email: string | null | undefined, emailVerified: boolean): Promise<boolean> {
  if (!email || !emailVerified) return false;
  if (email.toLowerCase() === PRIMARY_ADMIN_EMAIL.toLowerCase()) return true;
  const path = `admins/${email}`;
  try {
    const snap = await getDoc(doc(db, 'admins', email));
    return snap.exists();
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export function subscribeAdmins(onData: (admins: AdminUser[]) => void): () => void {
  return onSnapshot(
    collection(db, 'admins'),
    (snapshot) => {
      const list: AdminUser[] = snapshot.docs.map((docSnap) => {
        const d = docSnap.data();
        return {
          email: String(d.email ?? docSnap.id),
          displayName: String(d.displayName ?? ''),
          addedByUid: String(d.addedByUid ?? ''),
          createdAt: toDate(d.createdAt),
        };
      });
      onData(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, 'admins');
    }
  );
}

export async function createWork(input: WorkPayloadInput, uid: string): Promise<string> {
  const workId = generateWorkId();
  const clean = sanitizeWorkPayload(input);
  const batch = writeBatch(db);

  const workRef = doc(db, 'works', workId);
  const statsRef = doc(db, 'workStats', workId);

  batch.set(workRef, {
    ...clean,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    createdByUid: uid,
  });

  batch.set(statsRef, {
    workId,
    clicks: 0,
    lastClickedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    return workId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `works/${workId}`);
  }
}

export async function updateWork(workId: string, input: WorkPayloadInput): Promise<void> {
  const clean = sanitizeWorkPayload(input);
  const path = `works/${workId}`;
  try {
    await updateDoc(doc(db, 'works', workId), {
      ...clean,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteWork(workId: string): Promise<void> {
  try {
    const commentsSnap = await getDocs(collection(db, 'works', workId, 'comments'));
    const batch = writeBatch(db);
    commentsSnap.docs.forEach((cDoc) => {
      batch.delete(cDoc.ref);
    });
    batch.delete(doc(db, 'works', workId));
    batch.delete(doc(db, 'workStats', workId));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `works/${workId}`);
  }
}

export async function bulkImportWorks(items: WorkPayloadInput[], uid: string): Promise<number> {
  if (items.length === 0) return 0;
  const CHUNK_SIZE = 200;
  let totalImported = 0;

  for (let i = 0; i < items.length; i += CHUNK_SIZE) {
    const slice = items.slice(i, i + CHUNK_SIZE);
    const batch = writeBatch(db);

    for (const item of slice) {
      const workId = generateWorkId();
      const clean = sanitizeWorkPayload(item);
      batch.set(doc(db, 'works', workId), {
        ...clean,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        createdByUid: uid,
      });
      batch.set(doc(db, 'workStats', workId), {
        workId,
        clicks: 0,
        lastClickedAt: serverTimestamp(),
      });
      totalImported++;
    }

    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'works');
    }
  }

  return totalImported;
}

export async function recordWorkClick(workId: string): Promise<void> {
  const path = `workStats/${workId}`;
  try {
    await runTransaction(db, async (tx) => {
      const statsRef = doc(db, 'workStats', workId);
      const snap = await tx.get(statsRef);
      if (!snap.exists()) {
        tx.set(statsRef, {
          workId,
          clicks: 1,
          lastClickedAt: serverTimestamp(),
        });
      } else {
        const current = typeof snap.data().clicks === 'number' ? snap.data().clicks : 0;
        tx.update(statsRef, {
          clicks: current + 1,
          lastClickedAt: serverTimestamp(),
        });
      }
    });
  } catch (error) {
    console.error('Gagal mencatat klik:', error);
  }
}

export async function resetWorkClicks(workId: string): Promise<void> {
  const path = `workStats/${workId}`;
  try {
    await setDoc(doc(db, 'workStats', workId), {
      workId,
      clicks: 0,
      lastClickedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function addAdminUser(email: string, displayName: string, addedByUid: string): Promise<void> {
  const cleanEmail = email.trim().toLowerCase().slice(0, 160);
  const cleanName = (displayName.trim() || cleanEmail.split('@')[0]).slice(0, 120);
  const path = `admins/${cleanEmail}`;
  try {
    await setDoc(doc(db, 'admins', cleanEmail), {
      email: cleanEmail,
      displayName: cleanName,
      addedByUid,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function removeAdminUser(email: string): Promise<void> {
  const path = `admins/${email}`;
  try {
    await deleteDoc(doc(db, 'admins', email));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function subscribeWorkComments(
  workId: string,
  onData: (comments: WorkComment[]) => void,
  onError?: (err: unknown) => void
): () => void {
  const path = `works/${workId}/comments`;
  const q = query(collection(db, 'works', workId, 'comments'), orderBy('createdAt', 'desc'));
  return onSnapshot(
    q,
    (snapshot) => {
      const items: WorkComment[] = snapshot.docs.map((docSnap) => {
        const d = docSnap.data();
        return {
          id: docSnap.id,
          workId: String(d.workId ?? workId),
          authorName: String(d.authorName ?? ''),
          affiliation: typeof d.affiliation === 'string' ? d.affiliation : '',
          message: String(d.message ?? ''),
          createdAt: toDate(d.createdAt),
        };
      });
      onData(items);
    },
    (error) => {
      if (onError) onError(error);
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function addWorkComment(
  workId: string,
  input: { authorName: string; affiliation?: string; message: string }
): Promise<string> {
  const cleanAuthor = input.authorName.trim().slice(0, 80);
  const cleanAffiliation = (input.affiliation ?? '').trim().slice(0, 100);
  const cleanMessage = input.message.trim().slice(0, 500);

  if (cleanAuthor.length < 2) {
    throw new Error('Nama minimal 2 karakter.');
  }
  if (cleanMessage.length < 3) {
    throw new Error('Pesan komentar minimal 3 karakter.');
  }

  const commentId = `cmt_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  const path = `works/${workId}/comments/${commentId}`;

  const payload: Record<string, unknown> = {
    workId,
    authorName: cleanAuthor,
    message: cleanMessage,
    createdAt: serverTimestamp(),
  };

  if (cleanAffiliation.length > 0) {
    payload.affiliation = cleanAffiliation;
  }

  try {
    await setDoc(doc(db, 'works', workId, 'comments', commentId), payload);
    return commentId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteWorkComment(workId: string, commentId: string): Promise<void> {
  const path = `works/${workId}/comments/${commentId}`;
  try {
    await deleteDoc(doc(db, 'works', workId, 'comments', commentId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

