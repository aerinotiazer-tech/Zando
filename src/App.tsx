import { Suspense, lazy, useEffect } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { LandingMosaicPage } from '@/components/LandingMosaicPage';
import { BrandLogo } from '@/components/BrandLogo';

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
const InstallerPage = lazy(() =>
  import('@/src/pages/InstallerPage').then((m) => ({ default: m.InstallerPage }))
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
    <div className="flex min-h-screen w-full flex-col items-center justify-center gap-3 bg-[#f7f6f3]">
      <BrandLogo size={52} />
      <p className="text-sm font-semibold text-[#23221f]">Chargement…</p>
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
          <Route path="/installer" element={<InstallerPage />} />
          <Route path="/connexion" element={<ConnexionPage />} />
          <Route path="/app" element={<BoutiqueApp />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </>
  );
}
