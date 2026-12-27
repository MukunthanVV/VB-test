import { useEffect, useMemo, useState } from 'react';
import { collection, onSnapshot, query } from 'firebase/firestore';
import { db } from '../firebase';
import {
  SITE_ADS_COLLECTION,
  type SiteAdRecord,
  getLocalTodayYYYYMMDD,
  isSiteAdActive,
} from '../utils/siteAds';

const CACHE_ADS_KEY = 'cache_site_ads';

export const useActiveSiteAds = () => {
  const [todayStr, setTodayStr] = useState(() => getLocalTodayYYYYMMDD());
  const [ads, setAds] = useState<SiteAdRecord[]>(() => {
    try {
      const cached = localStorage.getItem(CACHE_ADS_KEY);
      if (!cached) return [];
      const parsed = JSON.parse(cached) as SiteAdRecord[];
      const today = getLocalTodayYYYYMMDD();
      return Array.isArray(parsed) ? parsed.filter((ad) => isSiteAdActive(ad, today)) : [];
    } catch {
      return [];
    }
  });

  // Re-check local calendar date every minute so expired events vanish automatically at midnight
  useEffect(() => {
    const interval = setInterval(() => {
      setTodayStr(getLocalTodayYYYYMMDD());
    }, 60_000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    const q = query(collection(db, SITE_ADS_COLLECTION));
    const unsub = onSnapshot(
      q,
      (snapshot) => {
        const today = getLocalTodayYYYYMMDD();
        const docs = snapshot.docs.map(
          (d) => ({ ...d.data(), id: d.id } as SiteAdRecord)
        );
        const activeList = docs
          .filter((ad) => isSiteAdActive(ad, today))
          .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));

        setAds(activeList);
        try {
          localStorage.setItem(CACHE_ADS_KEY, JSON.stringify(activeList));
        } catch {
          // Ignore storage quota errors
        }
      },
      (error) => {
        console.warn('Site ads subscription failed:', error);
      }
    );
    return () => unsub();
  }, []);

  const activeAds = useMemo(() => {
    return ads.filter((ad) => isSiteAdActive(ad, todayStr));
  }, [ads, todayStr]);

  return { activeAds, todayStr };
};
