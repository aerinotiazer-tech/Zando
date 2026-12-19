import { useEffect } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { LandingMosaicPage } from '@/components/LandingMosaicPage';
import { BoutiqueApp } from '@/components/BoutiqueApp';
import { CommentCaMarchePage } from '@/src/pages/CommentCaMarchePage';
import { TarifsPage } from '@/src/pages/TarifsPage';
import { ConnexionPage } from '@/src/pages/ConnexionPage';

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

export default function App() {
  return (
    <>
      <ScrollToTop />
      <Routes>
        <Route path="/" element={<LandingMosaicPage />} />
        <Route path="/comment-ca-marche" element={<CommentCaMarchePage />} />
        <Route path="/tarifs" element={<TarifsPage />} />
        <Route path="/connexion" element={<ConnexionPage />} />
        <Route path="/app" element={<BoutiqueApp />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </>
  );
}
