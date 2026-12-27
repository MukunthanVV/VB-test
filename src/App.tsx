import React, { useEffect, lazy, Suspense } from 'react';
import { BrowserRouter as Router, Routes, Route, useLocation, useNavigate } from 'react-router-dom';
import HomePage from './pages/HomePage';
import { AuthProvider } from './contexts/AuthContext';
import LiveEventAdModal from './components/LiveEventAdModal';

const GenericDivisionPage = lazy(() => import('./pages/GenericDivisionPage'));
const JournalArticlePage = lazy(() => import('./pages/JournalArticlePage'));
const AdminPage = lazy(() => import('./pages/admin/AdminPage'));

const ScrollToTop = () => {
  const { pathname, hash } = useLocation();

  useEffect(() => {
    if (!hash) {
      window.scrollTo(0, 0);
      return;
    }

    const targetId = hash.replace(/^#/, '');
    let attempts = 0;
    let highlightTimer: ReturnType<typeof setTimeout> | undefined;

    const tryScroll = () => {
      const el = document.getElementById(targetId);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        el.classList.add('ring-2', 'ring-primary', 'ring-offset-4');
        highlightTimer = setTimeout(() => {
          el.classList.remove('ring-2', 'ring-primary', 'ring-offset-4');
        }, 2200);
        return true;
      }
      return false;
    };

    if (tryScroll()) {
      return () => {
        if (highlightTimer) clearTimeout(highlightTimer);
      };
    }

    const interval = setInterval(() => {
      attempts += 1;
      if (tryScroll() || attempts >= 25) {
        clearInterval(interval);
      }
    }, 120);

    return () => {
      clearInterval(interval);
      if (highlightTimer) clearTimeout(highlightTimer);
    };
  }, [pathname, hash]);

  return null;
};

const LegacyHashRedirector = () => {
  const navigate = useNavigate();

  useEffect(() => {
    if (window.location.hash.startsWith('#/')) {
      const cleanPath = window.location.hash.substring(1);
      navigate(cleanPath, { replace: true });
    }
  }, [navigate]);

  return null;
};

const App: React.FC = () => {
  return (
    <div className="min-h-screen bg-transparent font-body-md text-on-surface">
      <AuthProvider>
        <Router>
          <ScrollToTop />
          <LegacyHashRedirector />
          <LiveEventAdModal />
          <Suspense fallback={<div className="min-h-screen bg-background" />}>
            <Routes>
              <Route path="/" element={<HomePage />} />
              <Route path="/division/:id" element={<GenericDivisionPage />} />
              <Route path="/journal/:id" element={<JournalArticlePage />} />
              <Route path="/admin" element={<AdminPage />} />
            </Routes>
          </Suspense>
        </Router>
      </AuthProvider>
    </div>
  );
};

export default App;
