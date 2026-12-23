import { Suspense, lazy, useEffect } from 'react';
import {
  Navigate,
  Route,
  Routes,
  useLocation,
  useNavigate,
  useParams,
} from 'react-router-dom';
import { LandingMosaicPage } from '@/components/LandingMosaicPage';
import { BrandLogo } from '@/components/BrandLogo';
import { storePendingReferralCode } from '@/lib/referralLogic';
import { shouldRedirectToRecoveryRoute } from '@/lib/authRecovery';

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
const AmbassadeursPage = lazy(() =>
  import('@/src/pages/AmbassadeursPage').then((m) => ({
    default: m.AmbassadeursPage,
  }))
);
const MesBoutiquesPage = lazy(() =>
  import('@/src/pages/MesBoutiquesPage').then((m) => ({
    default: m.MesBoutiquesPage,
  }))
);
const AdminAmbassadeursPage = lazy(() =>
  import('@/src/pages/AdminAmbassadeursPage').then((m) => ({
    default: m.AdminAmbassadeursPage,
  }))
);
const AdminAbonnementsPage = lazy(() =>
  import('@/src/pages/AdminAbonnementsPage').then((m) => ({
    default: m.AdminAbonnementsPage,
  }))
);
const MentionsLegalesPage = lazy(() =>
  import('@/src/pages/MentionsLegalesPage').then((m) => ({
    default: m.MentionsLegalesPage,
  }))
);
const ConfidentialitePage = lazy(() =>
  import('@/src/pages/ConfidentialitePage').then((m) => ({
    default: m.ConfidentialitePage,
  }))
);
const CguPage = lazy(() =>
  import('@/src/pages/CguPage').then((m) => ({ default: m.CguPage }))
);

function ScrollAndCaptureReferral() {
  const { pathname, search, hash } = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);

  useEffect(() => {
    const refParam = new URLSearchParams(search).get('ref')?.trim();
    if (refParam) {
      storePendingReferralCode(refParam);
    }
  }, [search]);

  useEffect(() => {
    if (shouldRedirectToRecoveryRoute(pathname, search, hash)) {
      navigate(`/reinitialiser-mot-de-passe${search}${hash}`, { replace: true });
    }
  }, [pathname, search, hash, navigate]);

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

function ReferralRedirectPage() {
  const { code } = useParams<{ code: string }>();
  const saved = storePendingReferralCode(code || '');
  const target = saved ? `/app?ref=${encodeURIComponent(saved)}` : '/app';
  return <Navigate to={target} replace />;
}

export default function App() {
  return (
    <>
      <ScrollAndCaptureReferral />
      <Suspense fallback={<RouteFallback />}>
        <Routes>
          <Route path="/" element={<LandingMosaicPage />} />
          <Route path="/comment-ca-marche" element={<CommentCaMarchePage />} />
          <Route path="/tarifs" element={<TarifsPage />} />
          <Route path="/ambassadeurs" element={<AmbassadeursPage />} />
          <Route path="/mes-boutiques" element={<MesBoutiquesPage />} />
          <Route path="/admin/ambassadeurs" element={<AdminAmbassadeursPage />} />
          <Route path="/admin/abonnements" element={<AdminAbonnementsPage />} />
          <Route path="/installer" element={<InstallerPage />} />
          <Route path="/connexion" element={<ConnexionPage />} />
          <Route
            path="/reinitialiser-mot-de-passe"
            element={<ConnexionPage defaultTab="reset" />}
          />
          <Route path="/app" element={<BoutiqueApp />} />
          <Route path="/mentions-legales" element={<MentionsLegalesPage />} />
          <Route path="/confidentialite" element={<ConfidentialitePage />} />
          <Route path="/cgu" element={<CguPage />} />
          <Route path="/r/:code" element={<ReferralRedirectPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </>
  );
}
