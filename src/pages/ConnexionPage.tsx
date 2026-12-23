import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { isSupabaseConfigured } from '@/lib/supabase';
import { supabaseSync } from '@/lib/supabaseSync';
import { parseRecoveryFromUrl } from '@/lib/authRecovery';
import {
  clearPendingReferralCode,
  readPendingReferralCode,
} from '@/lib/referralLogic';
import { MarketingHeader } from '@/components/MarketingHeader';
import { MarketingFooter } from '@/components/MarketingFooter';
import { WelcomeScreen, type WelcomeAuthTab } from '@/components/WelcomeScreen';

interface ConnexionPageProps {
  defaultTab?: WelcomeAuthTab;
}

function nextAppUrlWithOptionalPrompt(): string {
  if (typeof window === 'undefined') return '/app';
  const prompt = new URLSearchParams(window.location.search).get('prompt')?.trim();
  return prompt ? `/app?prompt=${encodeURIComponent(prompt)}` : '/app';
}

export function ConnexionPage({ defaultTab = 'signup' }: ConnexionPageProps) {
  const navigate = useNavigate();
  const [initialState] = useState<{ tab: WelcomeAuthTab; error: string }>(() => {
    if (typeof window === 'undefined') {
      return { tab: defaultTab, error: '' };
    }
    const parsed = parseRecoveryFromUrl(window.location.search, window.location.hash);
    if (parsed.isRecovery) {
      return { tab: 'update', error: '' };
    }
    if (parsed.hasError) {
      return { tab: 'reset', error: parsed.errorMessage };
    }
    return { tab: defaultTab, error: '' };
  });
  const [recoveryActive, setRecoveryActive] = useState<boolean>(
    initialState.tab === 'update'
  );

  useEffect(() => {
    if (!isSupabaseConfigured()) return;
    return supabaseSync.onPasswordRecovery(() => {
      setRecoveryActive(true);
    });
  }, []);

  const handleAuthSignIn = async (email: string, password: string) => {
    await supabaseSync.signIn(email, password);
    window.localStorage.setItem('zando_entered_app_v1', '1');
    navigate(nextAppUrlWithOptionalPrompt());
  };

  const handleAuthSignUp = async (email: string, password: string) => {
    const res = await supabaseSync.signUp(email, password);
    if (!res.needsEmailConfirm) {
      const pendingRef = readPendingReferralCode();
      if (pendingRef) {
        const claim = await supabaseSync.claimReferralCode(
          pendingRef,
          null,
          'Nouvelle boutique'
        );
        if (claim.ok || claim.alreadyClaimed) {
          clearPendingReferralCode();
        } else if (claim.error) {
          throw new Error(claim.error);
        }
      }
      window.localStorage.setItem('zando_entered_app_v1', '1');
      navigate(nextAppUrlWithOptionalPrompt());
    }
    return { needsEmailConfirm: res.needsEmailConfirm };
  };

  const handlePasswordUpdated = () => {
    window.localStorage.setItem('zando_entered_app_v1', '1');
    navigate('/app', { replace: true });
  };

  const activeTab: WelcomeAuthTab = recoveryActive ? 'update' : initialState.tab;

  return (
    <div className="flex min-h-screen flex-col bg-[#f5f5f2]">
      <MarketingHeader />
      <div className="flex-1">
        <WelcomeScreen
          key={activeTab}
          initialAuthTab={activeTab}
          initialError={recoveryActive ? '' : initialState.error}
          onStartLocal={() => navigate('/app')}
          onAuthSignIn={isSupabaseConfigured() ? handleAuthSignIn : undefined}
          onAuthSignUp={isSupabaseConfigured() ? handleAuthSignUp : undefined}
          onPasswordUpdated={handlePasswordUpdated}
        />
      </div>
      <MarketingFooter />
    </div>
  );
}
