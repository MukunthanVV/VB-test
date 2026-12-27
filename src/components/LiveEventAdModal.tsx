import React, { useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { collection, onSnapshot, query } from 'firebase/firestore';
import { db } from '../firebase';
import { SwipeDots } from './SwipeDots';
import FormattedDescription from './FormattedDescription';
import {
  SITE_ADS_COLLECTION,
  type SiteAdRecord,
  formatAdEndDate,
  getLocalTodayYYYYMMDD,
  isSiteAdActive,
} from '../utils/siteAds';

const DISMISSED_ADS_KEY = 'vb_dismissed_site_ads';
const CACHE_ADS_KEY = 'cache_site_ads';

const getDismissedKeys = (): Set<string> => {
  try {
    const raw = sessionStorage.getItem(DISMISSED_ADS_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? new Set(parsed) : new Set();
  } catch {
    return new Set();
  }
};

const saveDismissedKeys = (keys: Set<string>) => {
  try {
    sessionStorage.setItem(DISMISSED_ADS_KEY, JSON.stringify(Array.from(keys)));
  } catch {
    // Ignore storage quota errors
  }
};

const getAdSessionKey = (ad: SiteAdRecord): string => {
  return `${ad.id}_${ad.updatedAt || 0}`;
};

const LiveEventAdModal: React.FC = () => {
  const location = useLocation();
  const navigate = useNavigate();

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

  const [dismissedKeys, setDismissedKeys] = useState<Set<string>>(() => getDismissedKeys());
  const [activeIndex, setActiveIndex] = useState(0);
  const [readyToShow, setReadyToShow] = useState(false);

  // Brief non-jarring entrance delay when visitor opens the website
  useEffect(() => {
    const timer = setTimeout(() => setReadyToShow(true), 350);
    return () => clearTimeout(timer);
  }, []);

  // Subscribe to active popup ads from Firestore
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

  const isHomePage = location.pathname === '/';
  // Never cover the admin login portal
  const isAdminRoute = location.pathname.startsWith('/admin');
  const activeTodayAds = useMemo(() => {
    const today = getLocalTodayYYYYMMDD();
    return ads.filter((ad) => isSiteAdActive(ad, today));
  }, [ads]);

  const visibleAds = useMemo(() => {
    return activeTodayAds.filter((ad) => !dismissedKeys.has(getAdSessionKey(ad)));
  }, [activeTodayAds, dismissedKeys]);

  // Keep activeIndex in bounds when visibleAds changes
  useEffect(() => {
    if (activeIndex >= visibleAds.length && visibleAds.length > 0) {
      setActiveIndex(0);
    }
  }, [visibleAds.length, activeIndex]);

  const shouldDisplay = readyToShow && !isAdminRoute && visibleAds.length > 0;
  const currentAd = visibleAds[activeIndex] || visibleAds[0];

  // Re-open popup ad every 1 minute while the visitor is on the home page
  useEffect(() => {
    if (!readyToShow || !isHomePage || visibleAds.length > 0 || activeTodayAds.length === 0) {
      return;
    }

    const timer = setTimeout(() => {
      const emptySet = new Set<string>();
      setDismissedKeys(emptySet);
      saveDismissedKeys(emptySet);
      setActiveIndex(0);
    }, 60_000);

    return () => clearTimeout(timer);
  }, [readyToShow, isHomePage, visibleAds.length, activeTodayAds.length]);

  const dismissVisibleAds = () => {
    const next = new Set(dismissedKeys);
    visibleAds.forEach((ad) => next.add(getAdSessionKey(ad)));
    setDismissedKeys(next);
    saveDismissedKeys(next);
  };

  // Support Escape key dismissal
  useEffect(() => {
    if (!shouldDisplay) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        dismissVisibleAds();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const handleClose = (e: React.MouseEvent) => {
    e.stopPropagation();
    dismissVisibleAds();
  };

  const handleAdClick = (ad: SiteAdRecord) => {
    dismissVisibleAds();
    const targetPath = ad.targetPath || '/';
    const hashPart = ad.targetHash ? `#${ad.targetHash.replace(/^#/, '')}` : '';
    const destination = `${targetPath}${hashPart}`;

    if (location.pathname === targetPath && hashPart) {
      const targetId = hashPart.slice(1);
      const el = document.getElementById(targetId);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
      navigate(destination, { replace: false });
    } else {
      navigate(destination);
    }
  };

  const nextSlide = (e: React.MouseEvent) => {
    e.stopPropagation();
    setActiveIndex((prev) => (prev >= visibleAds.length - 1 ? 0 : prev + 1));
  };

  const prevSlide = (e: React.MouseEvent) => {
    e.stopPropagation();
    setActiveIndex((prev) => (prev <= 0 ? visibleAds.length - 1 : prev - 1));
  };

  if (!shouldDisplay || !currentAd) {
    return null;
  }

  const formattedEnd = formatAdEndDate(currentAd.endDate);

  return (
    <AnimatePresence>
      <motion.div
        key="live-event-ad-backdrop"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.28 }}
        onClick={dismissVisibleAds}
        className="fixed inset-0 z-[140] flex items-center justify-center p-4 sm:p-6 bg-black/75 backdrop-blur-md"
        role="dialog"
        aria-modal="true"
        aria-label={currentAd.title || 'Live Event Announcement'}
      >
        <motion.div
          key={currentAd.id}
          initial={{ opacity: 0, scale: 0.94, y: 16 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.96, y: 10 }}
          transition={{ duration: 0.32, ease: 'easeOut' }}
          onClick={(e) => {
            e.stopPropagation();
            handleAdClick(currentAd);
          }}
          className="relative w-full max-w-lg rounded-[1.75rem] overflow-hidden bg-[#1A1A1A] text-white border border-white/15 shadow-2xl cursor-pointer group"
        >
          {/* Prominent Close Icon */}
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close popup ad"
            title="Close"
            className="absolute top-3.5 right-3.5 z-30 w-10 h-10 rounded-full bg-black/65 hover:bg-black text-white border border-white/25 backdrop-blur-md flex items-center justify-center transition-all duration-200 hover:scale-110 cursor-pointer shadow-lg"
          >
            <span className="material-symbols-outlined text-[20px] leading-none">close</span>
          </button>

          {/* Live Event Badge */}
          <div className="absolute top-4 left-4 z-20 flex items-center gap-2 px-3 py-1.5 rounded-full bg-black/65 border border-white/15 backdrop-blur-md pointer-events-none">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            <span className="font-sans text-[11px] tracking-wide uppercase text-emerald-300 font-semibold">
              Live Event
            </span>
          </div>

          {/* Ad Image Showcase */}
          <div className="relative w-full aspect-[4/3] sm:aspect-[16/11] max-h-[54vh] bg-neutral-900 overflow-hidden">
            <img
              src={currentAd.imageUrl}
              alt={currentAd.title}
              className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-105"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#1A1A1A] via-[#1A1A1A]/20 to-black/25 pointer-events-none" />

            {/* Multi-Ad Carousel Controls */}
            {visibleAds.length > 1 && (
              <>
                <button
                  type="button"
                  onClick={prevSlide}
                  aria-label="Previous announcement"
                  className="absolute left-3 top-1/2 -translate-y-1/2 z-20 w-9 h-9 rounded-full bg-black/60 hover:bg-black text-white flex items-center justify-center backdrop-blur-md transition-transform hover:scale-110 cursor-pointer"
                >
                  <span className="material-symbols-outlined text-lg">chevron_left</span>
                </button>
                <button
                  type="button"
                  onClick={nextSlide}
                  aria-label="Next announcement"
                  className="absolute right-3 top-1/2 -translate-y-1/2 z-20 w-9 h-9 rounded-full bg-black/60 hover:bg-black text-white flex items-center justify-center backdrop-blur-md transition-transform hover:scale-110 cursor-pointer"
                >
                  <span className="material-symbols-outlined text-lg">chevron_right</span>
                </button>
              </>
            )}
          </div>

          {/* Ad Content & Navigation Callout */}
          <div className="p-5 sm:p-7 flex flex-col gap-3 bg-[#1A1A1A] font-sans">
            {currentAd.divisionTitle && (
              <span className="font-sans text-xs tracking-wider uppercase font-semibold text-[#C5A059]">
                {currentAd.divisionTitle}
              </span>
            )}

            <h3 className="text-xl sm:text-2xl font-bold uppercase tracking-tight text-white leading-tight break-words font-sans">
              {currentAd.title}
            </h3>

            {currentAd.description && (
              <FormattedDescription
                text={currentAd.description}
                compact
                maxItems={4}
                className="text-xs sm:text-sm text-white/75 leading-relaxed font-sans max-h-28 overflow-hidden"
              />
            )}

            <div className="pt-2.5 mt-1 border-t border-white/10 flex items-center justify-between gap-3 flex-wrap">
              {formattedEnd ? (
                <span className="font-sans text-xs tracking-wide text-white/70 font-medium">
                  Open until {formattedEnd}
                </span>
              ) : (
                <span className="font-sans text-xs tracking-wide text-white/70 font-medium">
                  Tap to explore
                </span>
              )}

              <span className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-white text-[#1A1A1A] group-hover:bg-[#D7D1C9] transition-colors font-sans text-xs tracking-wider uppercase font-semibold shadow-sm ml-auto">
                <span>View Event</span>
                <span className="material-symbols-outlined text-[15px] transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5">
                  north_east
                </span>
              </span>
            </div>

            {visibleAds.length > 1 && (
              <div
                onClick={(e) => e.stopPropagation()}
                className="pt-1 flex justify-center"
              >
                <SwipeDots
                  total={visibleAds.length}
                  activeIndex={activeIndex}
                  onSelect={(idx) => setActiveIndex(idx)}
                />
              </div>
            )}
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
};

export default LiveEventAdModal;
