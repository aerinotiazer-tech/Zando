import { useNavigate } from 'react-router-dom';
import { dataLayer } from '@/lib/dataLayer';
import { isSupabaseConfigured } from '@/lib/supabase';
import { supabaseSync } from '@/lib/supabaseSync';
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

  const handleStart = (shopName: string) => {
    dataLayer.createShop({ name: shopName, city: 'Niamey' });
    window.localStorage.setItem('zando_entered_app_v1', '1');
    navigate(nextAppUrlWithOptionalPrompt());
  };

  const handleAuthSignIn = async (email: string, password: string) => {
    const authUser = await supabaseSync.signIn(email, password);
    const remoteShops = await supabaseSync.listShops();
    if (remoteShops.length > 0) {
      const chosen = remoteShops[0];
      const remoteSnap = await supabaseSync.loadShopSnapshot(chosen);
      if (remoteSnap) {
        dataLayer.replaceSnapshot(remoteSnap, chosen.id);
        window.localStorage.setItem('zando_entered_app_v1', '1');
        navigate(nextAppUrlWithOptionalPrompt());
        return;
      }
      dataLayer.createShop({
        id: chosen.id,
        name: chosen.name,
        city: chosen.city,
        phone: chosen.phone,
        plan: chosen.plan,
      });
      window.localStorage.setItem('zando_entered_app_v1', '1');
      navigate(nextAppUrlWithOptionalPrompt());
      return;
    }

    const created = await supabaseSync.createShop(authUser.id, 'Ma boutique');
    if (!created) {
      throw new Error(
        'Connexion réussie, mais impossible de créer votre boutique. Réessayez.'
      );
    }
    dataLayer.createShop({
      id: created.id,
      name: created.name,
      city: created.city,
      plan: created.plan,
    });
    window.localStorage.setItem('zando_entered_app_v1', '1');
    navigate(nextAppUrlWithOptionalPrompt());
  };

  const handleAuthSignUp = async (
    email: string,
    password: string,
    shopName: string
  ) => {
    const res = await supabaseSync.signUp(email, password, shopName);
    if (res.user) {
      const remoteShops = await supabaseSync.listShops();
      if (remoteShops.length > 0) {
        const chosen = remoteShops[0];
        dataLayer.createShop({
          id: chosen.id,
          name: chosen.name,
          city: chosen.city,
          phone: chosen.phone,
          plan: chosen.plan,
        });
      }
    }
    if (!res.needsEmailConfirm) {
      window.localStorage.setItem('zando_entered_app_v1', '1');
      navigate(nextAppUrlWithOptionalPrompt());
    }
    return { needsEmailConfirm: res.needsEmailConfirm };
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#f7f6f3]">
      <MarketingHeader />
      <div className="flex-1">
        <WelcomeScreen
          onStart={handleStart}
          onAuthSignIn={isSupabaseConfigured() ? handleAuthSignIn : undefined}
          onAuthSignUp={isSupabaseConfigured() ? handleAuthSignUp : undefined}
        />
      </div>
      <MarketingFooter />
    </div>
  );
}
