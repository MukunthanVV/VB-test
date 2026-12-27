import React, { useState, useEffect, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import PremiumToggle from './PremiumToggle';
import { useAuth } from '../contexts/AuthContext';
import { useActiveSiteAds } from '../hooks/useActiveSiteAds';
import { formatAdEndDate, type SiteAdRecord } from '../utils/siteAds';

const navLinks = [
  { id: 'about', label: 'ABOUT' },
  { id: 'disciplines', label: 'DISCIPLINES' },
  { id: 'services', label: 'SERVICES' },
  { id: 'projects', label: 'PROJECTS' },
  { id: 'journal', label: 'JOURNAL' },
];

const TopNavBar: React.FC = () => {
  const [activeSection, setActiveSection] = useState<string>('');
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState<boolean>(false);
  const [dismissedBannerKeys, setDismissedBannerKeys] = useState<string[]>(() => {
    try {
      const raw = sessionStorage.getItem('vb_dismissed_top_banners');
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });
  const location = useLocation();
  const navigate = useNavigate();
  const { isAdmin } = useAuth();
  const { activeAds } = useActiveSiteAds();
  const menuRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  const visibleTopBanners =
    location.pathname === '/'
      ? activeAds.filter((ad) => !dismissedBannerKeys.includes(`${ad.id}_${ad.updatedAt || 0}`))
      : [];

  const handleDismissBanner = (e: React.MouseEvent, ad: SiteAdRecord) => {
    e.stopPropagation();
    const key = `${ad.id}_${ad.updatedAt || 0}`;
    setDismissedBannerKeys((prev) => {
      const next = prev.includes(key) ? prev : [...prev, key];
      try {
        sessionStorage.setItem('vb_dismissed_top_banners', JSON.stringify(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  };

  const handleBannerClick = (ad: SiteAdRecord) => {
    const targetPath = ad.targetPath || '/';
    const hashPart = ad.targetHash ? `#${ad.targetHash.replace(/^#/, '')}` : '';
    navigate(`${targetPath}${hashPart}`);
  };

  useEffect(() => {
    if (location.pathname !== '/') return;
    
    const handleScroll = () => {
      const scrollPosition = window.scrollY + 100; // offset for navbar
      
      for (const link of navLinks) {
        const element = document.getElementById(link.id);
        if (element) {
          const { offsetTop, offsetHeight } = element;
          if (scrollPosition >= offsetTop && scrollPosition < offsetTop + offsetHeight) {
            setActiveSection(link.id);
          }
        }
      }
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    // Initial check
    handleScroll();
    
    return () => window.removeEventListener('scroll', handleScroll);
  }, [location.pathname]);

  // Close mobile menu on outside click
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        isMobileMenuOpen &&
        menuRef.current &&
        !menuRef.current.contains(event.target as Node) &&
        buttonRef.current &&
        !buttonRef.current.contains(event.target as Node)
      ) {
        setIsMobileMenuOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isMobileMenuOpen]);

  // Close mobile menu on window resize to desktop
  useEffect(() => {
    const handleResize = () => {
      if (window.innerWidth >= 1024 && isMobileMenuOpen) {
        setIsMobileMenuOpen(false);
      }
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [isMobileMenuOpen]);

  const handleNavClick = (e: React.MouseEvent<HTMLAnchorElement>, id: string) => {
    e.preventDefault();
    setIsMobileMenuOpen(false);
    if (location.pathname !== '/') {
      navigate('/');
      setTimeout(() => {
        const element = document.getElementById(id);
        if (element) {
          element.scrollIntoView({ behavior: 'smooth' });
        }
      }, 150);
    } else {
      const element = document.getElementById(id);
      if (element) {
        element.scrollIntoView({ behavior: 'smooth' });
      }
    }
  };

  const handleLogoClick = (e: React.MouseEvent<HTMLAnchorElement>) => {
    e.preventDefault();
    setIsMobileMenuOpen(false);
    if (location.pathname !== '/') {
      navigate('/');
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <nav className="fixed top-0 z-[100] w-full bg-surface dark:bg-[#121212] backdrop-blur-md border-b border-outline-variant shadow-sm">
      <div className="flex justify-between items-center px-4 sm:px-6 lg:px-8 xl:px-12 2xl:px-margin-desktop py-2.5 sm:py-3 w-full max-w-container-max mx-auto">
        {/* Brand Logo */}
        <a 
          className="flex items-center gap-2 sm:gap-3 flex-shrink-0 cursor-pointer select-none group" 
          onClick={handleLogoClick}
          aria-label="VB Associates Home"
        >
          <picture className="flex-shrink-0">
            <source srcSet={`${import.meta.env.BASE_URL}logo.webp`} type="image/webp" />
            <img 
              src={`${import.meta.env.BASE_URL}logo.png`} 
              alt="VB Associates Logo" 
              width="48"
              height="48"
              fetchPriority="high"
              decoding="async"
              className="w-8 h-8 sm:w-10 sm:h-10 xl:w-12 xl:h-12 rounded-full object-cover shadow-sm transition-transform duration-300 group-hover:scale-105 flex-shrink-0" 
            />
          </picture>
          <span className="font-headline-md text-xl sm:text-2xl lg:text-2xl xl:text-3xl 2xl:text-headline-md text-on-surface tracking-tighter whitespace-nowrap">
            VB ASSOCIATES
          </span>
        </a>

        {/* Desktop Navigation Links (Visible on lg and above: 1024px+) */}
        <div className="hidden lg:flex items-center gap-4 xl:gap-8 2xl:gap-10 min-w-0">
          {navLinks.map((link) => {
            const isActive = activeSection === link.id && location.pathname === '/';
            return (
              <a 
                key={link.id}
                className={`font-label-caps text-xs xl:text-label-caps uppercase tracking-wider xl:tracking-widest whitespace-nowrap transition-all duration-200 ease-in-out cursor-pointer py-1 ${
                  isActive 
                    ? 'text-on-surface font-bold border-b-2 border-primary' 
                    : 'text-on-surface-variant hover:text-on-surface'
                }`} 
                onClick={(e) => handleNavClick(e, link.id)}
              >
                {link.label}
              </a>
            );
          })}
          {isAdmin && (
            <a 
              className={`font-label-caps text-xs xl:text-label-caps uppercase tracking-wider xl:tracking-widest whitespace-nowrap transition-all duration-200 ease-in-out cursor-pointer py-1 ${
                location.pathname === '/admin' 
                  ? 'text-on-surface font-bold border-b-2 border-primary' 
                  : 'text-on-surface-variant hover:text-on-surface'
              }`} 
              onClick={() => navigate('/admin')}
            >
              ADMIN
            </a>
          )}
        </div>

        {/* Desktop Action Buttons */}
        <div className="hidden lg:flex items-center gap-3 xl:gap-4 flex-shrink-0">
          <a 
            onClick={(e) => handleNavClick(e, 'contact')} 
            className="inline-block font-label-caps text-xs xl:text-label-caps uppercase tracking-wider xl:tracking-widest bg-on-surface text-background px-4 py-2 xl:px-8 xl:py-2.5 hover:bg-primary hover:text-on-primary transition-colors duration-300 text-center whitespace-nowrap cursor-pointer shadow-sm"
          >
            CONTACT GROUP
          </a>
          <PremiumToggle />
        </div>

        {/* Mobile & Tablet Hamburger Toggle (Visible below lg: foldables, phones, portrait & small tablets) */}
        <div className="flex lg:hidden items-center gap-3">
          <div className="scale-90 origin-right">
            <PremiumToggle />
          </div>
          <button 
            ref={buttonRef}
            className="text-on-surface p-1.5 rounded-md hover:bg-surface-variant transition-colors flex items-center justify-center focus:outline-none"
            onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
            aria-label={isMobileMenuOpen ? "Close menu" : "Open menu"}
            aria-expanded={isMobileMenuOpen}
          >
            <span className="material-symbols-outlined text-2xl sm:text-3xl">
              {isMobileMenuOpen ? 'close' : 'menu'}
            </span>
          </button>
        </div>
      </div>

      {/* Full-Width Top Live Event Notification Strip(s) Directly Below Header */}
      {visibleTopBanners.length > 0 && (
        <div className="w-full border-t border-outline-variant bg-surface-variant/95 dark:bg-[#181818]/95 backdrop-blur-md divide-y divide-outline-variant">
          {visibleTopBanners.map((ad) => {
            const formattedEnd = formatAdEndDate(ad.endDate);
            return (
              <div
                key={ad.id}
                onClick={() => handleBannerClick(ad)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    handleBannerClick(ad);
                  }
                }}
                aria-label={`Live event notification: ${ad.title}`}
                className="w-full px-4 sm:px-6 lg:px-8 xl:px-12 2xl:px-margin-desktop py-2 sm:py-2.5 flex items-center justify-between gap-3 max-w-container-max mx-auto cursor-pointer hover:bg-surface-container-high/70 dark:hover:bg-white/5 transition-colors font-sans group"
              >
                <div className="flex items-center gap-2.5 sm:gap-3.5 min-w-0 flex-1">
                  <img
                    src={ad.imageUrl}
                    alt={ad.title}
                    className="w-8 h-8 sm:w-9 sm:h-9 rounded-lg object-cover border border-outline flex-shrink-0"
                  />

                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#1B4A32]/10 dark:bg-emerald-500/15 border border-[#1B4A32]/25 dark:border-emerald-400/30 text-[#1B4A32] dark:text-emerald-300 text-[10px] sm:text-[11px] font-bold uppercase tracking-wider flex-shrink-0">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#1B4A32] dark:bg-emerald-400 animate-pulse" />
                    <span>Live</span>
                  </span>

                  <span className="text-xs sm:text-sm font-bold uppercase tracking-tight text-on-surface truncate">
                    {ad.title}
                  </span>

                  {formattedEnd && (
                    <span className="hidden md:inline-block text-xs text-on-surface-variant whitespace-nowrap flex-shrink-0">
                      • Till {formattedEnd}
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2 sm:gap-3 flex-shrink-0">
                  <span className="hidden sm:inline-flex items-center gap-1 px-3 py-1 rounded-full bg-on-surface text-background group-hover:bg-primary group-hover:text-on-primary transition-colors text-[11px] font-semibold uppercase tracking-wider">
                    <span>View Event</span>
                    <span className="material-symbols-outlined text-[13px] transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5">
                      north_east
                    </span>
                  </span>

                  <button
                    type="button"
                    onClick={(e) => handleDismissBanner(e, ad)}
                    aria-label={`Dismiss ${ad.title} notification`}
                    title="Close"
                    className="w-7 h-7 sm:w-8 sm:h-8 rounded-full flex items-center justify-center text-on-surface/70 hover:text-on-surface hover:bg-black/10 dark:hover:bg-white/10 transition-colors cursor-pointer flex-shrink-0"
                  >
                    <span className="material-symbols-outlined text-[18px] leading-none">close</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Mobile & Tablet Drawer Menu */}
      <div 
        ref={menuRef}
        className={`lg:hidden absolute top-full left-0 w-full bg-surface/98 backdrop-blur-xl border-b border-outline-variant shadow-2xl transition-all duration-300 ease-in-out origin-top overflow-y-auto ${
          isMobileMenuOpen 
            ? 'max-h-[calc(100vh-65px)] opacity-100 py-6 px-6 pointer-events-auto' 
            : 'max-h-0 opacity-0 py-0 px-6 pointer-events-none'
        }`}
      >
        <div className="flex flex-col gap-4 items-center max-w-sm mx-auto text-center">
          {navLinks.map((link) => {
            const isActive = activeSection === link.id && location.pathname === '/';
            return (
              <a 
                key={link.id}
                className={`font-label-caps text-sm uppercase tracking-widest transition-all duration-200 cursor-pointer py-2 w-full rounded-md ${
                  isActive 
                    ? 'text-on-surface font-bold bg-surface-variant' 
                    : 'text-on-surface-variant hover:text-on-surface hover:bg-surface-variant/50'
                }`} 
                onClick={(e) => handleNavClick(e, link.id)}
              >
                {link.label}
              </a>
            );
          })}
          {isAdmin && (
            <a 
              className={`font-label-caps text-sm uppercase tracking-widest transition-all duration-200 cursor-pointer py-2 w-full rounded-md ${
                location.pathname === '/admin' 
                  ? 'text-on-surface font-bold bg-surface-variant' 
                  : 'text-on-surface-variant hover:text-on-surface hover:bg-surface-variant/50'
              }`} 
              onClick={() => { navigate('/admin'); setIsMobileMenuOpen(false); }}
            >
              ADMIN
            </a>
          )}
          <a 
            onClick={(e) => handleNavClick(e, 'contact')} 
            className="font-label-caps text-sm uppercase tracking-widest bg-on-surface text-background px-8 py-3.5 hover:bg-primary hover:text-on-primary transition-colors duration-300 text-center w-full mt-2 cursor-pointer shadow-md"
          >
            CONTACT GROUP
          </a>
        </div>
      </div>
    </nav>
  );
};

export default TopNavBar;
