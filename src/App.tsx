import { Suspense, lazy, useEffect } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { LandingMosaicPage } from '@/components/LandingMosaicPage';

const BoutiqueApp = lazy(() =>
  import('@/components/BoutiqueApp').then((m) => ({ default: m.BoutiqueApp }))
);
const CommentCaMarchePage = lazy(() =>
  import('@/src/pages/CommentCaMarchePage').then((m) => ({
    default: m.CommentCaMarchePage,
  }))
);
const TarifsPage = lazy(() =>
  import('@/src/pages/TarifsPage').then((m) => ({ default: m.TarifsPage }))
);
const ConnexionPage = lazy(() =>
  import('@/src/pages/ConnexionPage').then((m) => ({ default: m.ConnexionPage }))
);

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

function RouteFallback() {
  return (
    <div className="flex min-h-screen w-full items-center justify-center bg-[#faf8f5]">
      <div className="rounded-xl border border-[#171614]/10 bg-white px-5 py-3 text-sm font-semibold text-[#171614]">
        Chargement...
      </div>
    </div>
  );
}

export default function App() {
  return (
    <>
      <ScrollToTop />
      <Suspense fallback={<RouteFallback />}>
        <Routes>
          <Route path="/" element={<LandingMosaicPage />} />
          <Route path="/comment-ca-marche" element={<CommentCaMarchePage />} />
          <Route path="/tarifs" element={<TarifsPage />} />
          <Route path="/connexion" element={<ConnexionPage />} />
          <Route path="/app" element={<BoutiqueApp />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </>
  );
}
