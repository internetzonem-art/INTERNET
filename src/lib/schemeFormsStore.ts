import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from './firebase';
import { isCloudAdminConnected } from './clientStore';
import { downloadBlob } from './clientTools';
import { isSafeBannerUrl, makeSafeDocId } from './types';

export interface SchemeFormRecord {
  id: string;
  title: string;
  category: string;
  description: string;
  fileName: string;
  mimeType: string;
  fileSize: number;
  chunkCount: number;
  externalUrl: string;
  updatedBy: string;
  createdAt: string;
  updatedAt: string;
}

export const SCHEME_FORM_CATEGORIES = [
  'পশ্চিমবঙ্গ প্রকল্প',
  'কৃষক ও রেশন',
  'শিক্ষা ও বৃত্তি',
  'আধার / প্যান / ভোটার',
  'স্বাস্থ্য ও পেনশন',
  'অন্যান্য ফর্ম',
] as const;

export const MAX_SCHEME_FILE_BYTES = 4_200_000; // ~4.2 MB max raw file (fits comfortably inside 12 base64 chunks)
const CHUNK_CHAR_SIZE = 650_000;
const LOCAL_CACHE_KEY = 'iz_scheme_forms_cache_v1';

function saveLocalCache(list: SchemeFormRecord[]): void {
  try {
    localStorage.setItem(LOCAL_CACHE_KEY, JSON.stringify(list));
  } catch {
    // ignore storage quota errors
  }
}

export function readSchemeFormsCache(): SchemeFormRecord[] {
  try {
    const raw = localStorage.getItem(LOCAL_CACHE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as SchemeFormRecord[]) : [];
  } catch {
    return [];
  }
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const step = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += step) {
    binary += String.fromCharCode.apply(null, Array.from(bytes.subarray(i, i + step)));
  }
  return btoa(binary);
}

function base64ToUint8Array(base64: string): Uint8Array {
  const binary = atob(base64);
  const len = binary.length;
  const out = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

function parseTimestamp(val: unknown): string {
  if (val && typeof val === 'object' && 'toDate' in val && typeof (val as { toDate: () => Date }).toDate === 'function') {
    return (val as { toDate: () => Date }).toDate().toISOString();
  }
  if (typeof val === 'string') return val;
  return new Date().toISOString();
}

export async function fetchSchemeForms(): Promise<SchemeFormRecord[]> {
  try {
    const snap = await getDocs(query(collection(db, 'schemeForms'), limit(150)));
    const list: SchemeFormRecord[] = snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: typeof data.id === 'string' ? data.id : d.id,
          title: typeof data.title === 'string' ? data.title : 'সরকারি ফর্ম',
          category: typeof data.category === 'string' ? data.category : 'পশ্চিমবঙ্গ প্রকল্প',
          description: typeof data.description === 'string' ? data.description : '',
          fileName: typeof data.fileName === 'string' ? data.fileName : '',
          mimeType: typeof data.mimeType === 'string' ? data.mimeType : 'application/pdf',
          fileSize: typeof data.fileSize === 'number' ? data.fileSize : 0,
          chunkCount: typeof data.chunkCount === 'number' ? data.chunkCount : 0,
          externalUrl: typeof data.externalUrl === 'string' ? data.externalUrl : '',
          updatedBy: typeof data.updatedBy === 'string' ? data.updatedBy : '',
          createdAt: parseTimestamp(data.createdAt),
          updatedAt: parseTimestamp(data.updatedAt),
        };
      })
      .sort((a, b) => (b.createdAt > a.createdAt ? 1 : -1));
    saveLocalCache(list);
    return list;
  } catch (err) {
    console.warn('Could not load schemeForms from cloud:', err instanceof Error ? err.message : err);
    return readSchemeFormsCache();
  }
}

export async function uploadSchemeForm(input: {
  title: string;
  category: string;
  description: string;
  file: File | null;
  externalUrl: string;
  onProgress?: (msg: string) => void;
}): Promise<SchemeFormRecord> {
  if (!isCloudAdminConnected() || !auth.currentUser) {
    throw new Error('ফর্ম আপলোড করতে আগে অ্যাডমিন প্যানেলে Google দিয়ে ক্লাউড সিঙ্ক চালু করুন।');
  }

  const title = input.title.trim().slice(0, 160);
  if (!title) throw new Error('ফর্মের নাম দিন (যেমন: অন্নপূর্ণা প্রকল্প ফর্ম)।');

  const category = (input.category.trim() || 'পশ্চিমবঙ্গ প্রকল্প').slice(0, 60);
  const description = input.description.trim().slice(0, 500);
  const extUrl = input.externalUrl.trim();

  if (!input.file && !extUrl) {
    throw new Error('একটি PDF/Image ফাইল আপলোড করুন অথবা ডাউনলোড লিংক দিন।');
  }
  if (extUrl && !isSafeBannerUrl(extUrl)) {
    throw new Error('সঠিক https:// লিংক দিন।');
  }

  const id = makeSafeDocId('form');
  let chunkCount = 0;
  let fileName = '';
  let mimeType = 'application/pdf';
  let fileSize = 0;

  if (input.file) {
    if (input.file.size > MAX_SCHEME_FILE_BYTES) {
      throw new Error(
        `ফাইলটি অনেক বড় (${(input.file.size / (1024 * 1024)).toFixed(1)} MB)। সরাসরি আপলোডের জন্য সর্বোচ্চ ৪ MB ফাইল দিন অথবা Google Drive লিংক বসান।`
      );
    }

    input.onProgress?.('ফাইল প্রস্তুত হচ্ছে...');
    const buf = await input.file.arrayBuffer();
    const base64 = arrayBufferToBase64(buf);
    const chunks: string[] = [];
    for (let i = 0; i < base64.length; i += CHUNK_CHAR_SIZE) {
      chunks.push(base64.slice(i, i + CHUNK_CHAR_SIZE));
    }
    if (chunks.length > 12) {
      throw new Error('ফাইলটি অনেক বড়। দয়া করে ছোট PDF অথবা Google Drive লিংক ব্যবহার করুন।');
    }

    chunkCount = chunks.length;
    fileName = input.file.name.slice(0, 180);
    mimeType = (input.file.type || 'application/octet-stream').slice(0, 100);
    fileSize = input.file.size;

    for (let i = 0; i < chunks.length; i++) {
      input.onProgress?.(`ক্লাউডে আপলোড হচ্ছে (${i + 1}/${chunks.length})...`);
      const chunkId = `${id}_${i}`;
      try {
        await setDoc(doc(db, 'schemeFormChunks', chunkId), {
          formId: id,
          index: i,
          data: chunks[i],
          updatedBy: auth.currentUser.uid,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `schemeFormChunks/${chunkId}`);
      }
    }
  }

  input.onProgress?.('ফর্মের তথ্য সেভ হচ্ছে...');
  try {
    await setDoc(doc(db, 'schemeForms', id), {
      id,
      title,
      category,
      description,
      fileName,
      mimeType,
      fileSize,
      chunkCount,
      externalUrl: extUrl.slice(0, 250),
      updatedBy: auth.currentUser.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `schemeForms/${id}`);
  }

  const nowIso = new Date().toISOString();
  const created: SchemeFormRecord = {
    id,
    title,
    category,
    description,
    fileName,
    mimeType,
    fileSize,
    chunkCount,
    externalUrl: extUrl.slice(0, 250),
    updatedBy: auth.currentUser.uid,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
  saveLocalCache([created, ...readSchemeFormsCache()]);
  return created;
}

export async function updateSchemeFormMeta(
  id: string,
  patch: { title: string; category: string; description: string; externalUrl: string }
): Promise<void> {
  if (!isCloudAdminConnected() || !auth.currentUser) {
    throw new Error('আপডেট করতে আগে অ্যাডমিন প্যানেলে Google দিয়ে ক্লাউড সিঙ্ক চালু করুন।');
  }
  const title = patch.title.trim().slice(0, 160);
  if (!title) throw new Error('ফর্মের নাম খালি রাখা যাবে না।');
  const extUrl = patch.externalUrl.trim();
  if (extUrl && !isSafeBannerUrl(extUrl)) {
    throw new Error('সঠিক https:// লিংক দিন।');
  }

  try {
    await updateDoc(doc(db, 'schemeForms', id), {
      title,
      category: (patch.category.trim() || 'পশ্চিমবঙ্গ প্রকল্প').slice(0, 60),
      description: patch.description.trim().slice(0, 500),
      externalUrl: extUrl.slice(0, 250),
      updatedBy: auth.currentUser.uid,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `schemeForms/${id}`);
  }
}

export async function deleteSchemeForm(form: SchemeFormRecord): Promise<void> {
  if (!isCloudAdminConnected() || !auth.currentUser) {
    throw new Error('ডিলিট করতে আগে অ্যাডমিন প্যানেলে Google দিয়ে ক্লাউড সিঙ্ক চালু করুন।');
  }
  for (let i = 0; i < form.chunkCount; i++) {
    try {
      await deleteDoc(doc(db, 'schemeFormChunks', `${form.id}_${i}`));
    } catch {
      // continue cleaning up remaining chunks
    }
  }
  try {
    await deleteDoc(doc(db, 'schemeForms', form.id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `schemeForms/${form.id}`);
  }
  saveLocalCache(readSchemeFormsCache().filter((f) => f.id !== form.id));
}

export async function downloadSchemeForm(
  form: SchemeFormRecord,
  onProgress?: (msg: string) => void
): Promise<void> {
  if (form.chunkCount <= 0) {
    if (form.externalUrl && isSafeBannerUrl(form.externalUrl)) {
      const a = document.createElement('a');
      a.href = form.externalUrl;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      return;
    }
    throw new Error('এই ফর্মের কোনো ফাইল বা ডাউনলোড লিংক পাওয়া যায়নি।');
  }

  let base64 = '';
  for (let i = 0; i < form.chunkCount; i++) {
    onProgress?.(`ডাউনলোড হচ্ছে (${i + 1}/${form.chunkCount})...`);
    const snap = await getDoc(doc(db, 'schemeFormChunks', `${form.id}_${i}`));
    if (!snap.exists()) {
      throw new Error('ফর্মের ফাইল অংশটি পাওয়া যায়নি। অ্যাডমিনকে পুনরায় আপলোড করতে বলুন।');
    }
    const chunkData = snap.data().data;
    if (typeof chunkData !== 'string') {
      throw new Error('ফর্মের ডেটা সঠিক নয়।');
    }
    base64 += chunkData;
  }

  const bytes = base64ToUint8Array(base64);
  const blob = new Blob([bytes.buffer as ArrayBuffer], { type: form.mimeType || 'application/pdf' });
  const extMatch = form.fileName.match(/(\.[a-zA-Z0-9]+)$/);
  const ext = extMatch ? extMatch[1] : form.mimeType.includes('pdf') ? '.pdf' : '';
  const safeBase = form.title.replace(/[\\/:*?"<>|]+/g, ' ').trim().slice(0, 80) || 'scheme-form';
  const outName = safeBase.toLowerCase().endsWith(ext.toLowerCase()) ? safeBase : `${safeBase}${ext}`;
  downloadBlob(blob, outName);
}
