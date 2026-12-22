import { useNavigate } from 'react-router-dom';
import { isSupabaseConfigured } from '@/lib/supabase';
import { supabaseSync } from '@/lib/supabaseSync';
import {
  clearPendingReferralCode,
  readPendingReferralCode,
} from '@/lib/referralLogic';
import { MarketingHeader } from '@/components/MarketingHeader';
import { MarketingFooter } from '@/components/MarketingFooter';
import { WelcomeScreen } from '@/components/WelcomeScreen';

function nextAppUrlWithOptionalPrompt(): string {
  if (typeof window === 'undefined') return '/app';
  const prompt = new URLSearchParams(window.location.search).get('prompt')?.trim();
  return prompt ? `/app?prompt=${encodeURIComponent(prompt)}` : '/app';
}

export function ConnexionPage() {
  const navigate = useNavigate();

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

  return (
    <div className="flex min-h-screen flex-col bg-[#f5f5f2]">
      <MarketingHeader />
      <div className="flex-1">
        <WelcomeScreen
          onStartLocal={() => navigate('/app')}
          onAuthSignIn={isSupabaseConfigured() ? handleAuthSignIn : undefined}
          onAuthSignUp={isSupabaseConfigured() ? handleAuthSignUp : undefined}
        />
      </div>
      <MarketingFooter />
    </div>
  );
}
