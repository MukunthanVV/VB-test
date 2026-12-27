import { doc, setDoc } from 'firebase/firestore';
import { db } from '../firebase';

export const SITE_ADS_COLLECTION = 'site_ads';
export const DIVISION_ACTIVITY_COLLECTION = 'division_activity';

export interface SiteAdRecord {
  id: string;
  active: boolean;
  deleted?: boolean;
  sourceCollection: string;
  sourceDocId: string;
  title: string;
  description: string;
  divisionTitle?: string;
  imageUrl: string;
  endDate?: string;
  targetPath: string;
  targetHash?: string;
  updatedAt: number;
  createdAt?: number;
}

export const getLocalTodayYYYYMMDD = (): string => {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

export const getAdDocId = (collectionName: string, docId: string): string => {
  return `${collectionName}__${docId}`;
};

export const resolveImageUrl = (val: any): string => {
  if (!val) return '';
  if (typeof val === 'string') return val;
  if (typeof val === 'object') {
    return val.desktop || val.foldable || val.mobile || '';
  }
  return '';
};

export const extractAllImageUrls = (val: any): string[] => {
  if (!val) return [];
  const list = Array.isArray(val) ? val : [val];
  const urls = list.map(resolveImageUrl).filter((url): url is string => Boolean(url && typeof url === 'string'));
  return Array.from(new Set(urls));
};

export const isSiteAdActive = (ad: Partial<SiteAdRecord>, todayYYYYMMDD = getLocalTodayYYYYMMDD()): boolean => {
  if (!ad || !ad.active || ad.deleted || !ad.imageUrl) return false;
  if (ad.endDate && ad.endDate.trim() !== '' && todayYYYYMMDD > ad.endDate.trim()) {
    return false;
  }
  return true;
};

export const formatAdEndDate = (dateStr?: string): string => {
  if (!dateStr || !dateStr.trim()) return '';
  const parsed = new Date(`${dateStr.trim()}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return dateStr;
  return parsed.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
};

export interface SyncSiteAdInput {
  collectionName: string;
  docId: string;
  active: boolean;
  title: string;
  description: string;
  divisionTitle?: string;
  imageUrl: string;
  endDate?: string;
  targetPath: string;
  targetHash?: string;
  existingCreatedAt?: number;
}

export const syncSiteAdForItem = async (input: SyncSiteAdInput): Promise<void> => {
  const adDocId = getAdDocId(input.collectionName, input.docId);
  const now = Date.now();

  if (input.active && input.imageUrl) {
    await setDoc(
      doc(db, SITE_ADS_COLLECTION, adDocId),
      {
        active: true,
        deleted: false,
        sourceCollection: input.collectionName,
        sourceDocId: input.docId,
        title: input.title || '',
        description: input.description || '',
        divisionTitle: input.divisionTitle || '',
        imageUrl: input.imageUrl,
        endDate: input.endDate || '',
        targetPath: input.targetPath || '/',
        targetHash: input.targetHash || '',
        updatedAt: now,
        createdAt: input.existingCreatedAt || now,
      },
      { merge: true }
    );
  } else {
    await setDoc(
      doc(db, SITE_ADS_COLLECTION, adDocId),
      {
        active: false,
        updatedAt: now,
      },
      { merge: true }
    );
  }
};

export const deactivateSiteAd = async (collectionName: string, docId: string): Promise<void> => {
  if (!collectionName || !docId) return;
  try {
    const adDocId = getAdDocId(collectionName, docId);
    await setDoc(
      doc(db, SITE_ADS_COLLECTION, adDocId),
      {
        active: false,
        deleted: true,
        updatedAt: Date.now(),
      },
      { merge: true }
    );
  } catch (err) {
    // Non-blocking cleanup if no ad existed or network failed
    console.warn('Could not deactivate site ad:', err);
  }
};

export const touchDivisionActivity = async (pageId: string): Promise<void> => {
  if (!pageId) return;
  try {
    await setDoc(
      doc(db, DIVISION_ACTIVITY_COLLECTION, pageId),
      {
        pageId,
        updatedAt: Date.now(),
      },
      { merge: true }
    );
  } catch (err) {
    console.warn('Could not record division activity timestamp:', err);
  }
};
