import { useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'motion/react';
import {
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  Download,
  MessageCircle,
  Share,
  Smartphone,
  WifiOff,
} from 'lucide-react';
import { usePWAInstall } from '@/hooks/usePWAInstall';
import { BrandLogo } from '@/components/BrandLogo';
import { MarketingHeader } from '@/components/MarketingHeader';
import { MarketingFooter } from '@/components/MarketingFooter';

const DIRECT_INSTALL_URL = 'https://zando.rachid-rad-c17.workers.dev/installer';

export function InstallerPage() {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [copied, setCopied] = useState(false);

  const shareUrl =
    typeof window !== 'undefined' && window.location.origin.startsWith('http')
      ? `${window.location.origin}/installer`
      : DIRECT_INSTALL_URL;

  const whatsappShareUrl = `https://wa.me/?text=${encodeURIComponent(
    `Installe Zando (cahier de boutique vocal en FCFA) directement sur ton téléphone : ${shareUrl}`
  )}`;

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#f7f6f3] text-[#23221f]">
      <MarketingHeader />

      <main className="mx-auto w-full max-w-[920px] flex-1 px-4 py-8 sm:px-6 lg:px-8">
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
          className="zando-surface overflow-hidden"
        >
          {/* Header band */}
          <div className="flex flex-col items-start gap-6 border-b border-[#37352f]/10 bg-white p-6 sm:flex-row sm:items-center sm:justify-between sm:p-9">
            <div className="flex items-start gap-4">
              <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl border border-[#37352f]/10 bg-[#f7f6f3]">
                <BrandLogo size={40} />
              </div>
              <div>
                <h1 className="text-[26px] font-extrabold leading-tight tracking-[-0.028em] text-[#23221f] sm:text-[32px]">
                  Installer Zando
                </h1>
                <p className="mt-1 max-w-[460px] text-[14.5px] leading-relaxed text-[#6b6963]">
                  Ajoutez Zando sur votre écran d&apos;accueil pour ouvrir votre
                  boutique en un clic, même quand la connexion coupe.
                </p>
              </div>
            </div>

            {isInstalled && (
              <span className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-[#3D7A3E]/25 bg-[#eef4ed] px-3 py-1.5 text-[13px] font-semibold text-[#3D7A3E]">
                <CheckCircle2 className="h-4 w-4" />
                <span>Déjà installée</span>
              </span>
            )}
          </div>

          {/* Primary install action */}
          <div className="grid divide-y divide-[#37352f]/10 md:grid-cols-12 md:divide-x md:divide-y-0">
            <div className="flex flex-col justify-between gap-6 p-6 sm:p-9 md:col-span-7">
              {isInstalled ? (
                <div className="space-y-4">
                  <div className="zando-callout flex items-start gap-3 p-4">
                    <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#3D7A3E]" />
                    <div className="text-sm leading-relaxed text-[#23221f]">
                      <p className="font-bold">Zando est prêt sur cet appareil</p>
                      <p className="mt-0.5 text-[#6b6963]">
                        Ouvrez votre tableau de bord pour enregistrer vos ventes,
                        dettes clients et produits.
                      </p>
                    </div>
                  </div>
                  <Link
                    to="/app"
                    className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-lg bg-[#3D7A3E] px-5 text-[14.5px] font-semibold text-white transition hover:bg-[#316432]"
                  >
                    <span>Ouvrir ma boutique</span>
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                </div>
              ) : isInstallable ? (
                <div className="space-y-4">
                  <p className="text-[14.5px] font-semibold text-[#23221f]">
                    Installation directe disponible sur cet appareil
                  </p>
                  <button
                    type="button"
                    onClick={() => void install()}
                    className="inline-flex min-h-[50px] w-full items-center justify-center gap-2.5 rounded-lg bg-[#3D7A3E] px-6 text-[15px] font-semibold text-white transition hover:bg-[#316432]"
                  >
                    <Download className="h-5 w-5" />
                    <span>Installer Zando maintenant</span>
                  </button>
                  <p className="text-xs leading-relaxed text-[#6b6963]">
                    Aucun passage par un store requis. Zando s&apos;installe en
                    quelques secondes et prend très peu d&apos;espace.
                  </p>
                </div>
              ) : isIOS ? (
                <div className="space-y-4">
                  <p className="text-[15px] font-bold text-[#23221f]">
                    Sur iPhone / iPad (Safari)
                  </p>
                  <ol className="space-y-3 text-[14px] text-[#23221f]">
                    <li className="flex items-start gap-3 rounded-lg border border-[#37352f]/10 bg-[#f7f6f3] p-3.5">
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-white font-mono text-xs font-bold text-[#3D7A3E]">
                        1
                      </span>
                      <span>
                        Touche le bouton <strong>Partager</strong>{' '}
                        <Share className="inline h-3.5 w-3.5 align-text-bottom text-[#3D7A3E]" />{' '}
                        en bas de Safari.
                      </span>
                    </li>
                    <li className="flex items-start gap-3 rounded-lg border border-[#37352f]/10 bg-[#f7f6f3] p-3.5">
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-white font-mono text-xs font-bold text-[#3D7A3E]">
                        2
                      </span>
                      <span>
                        Choisis <strong>Sur l&apos;écran d&apos;accueil</strong>.
                      </span>
                    </li>
                    <li className="flex items-start gap-3 rounded-lg border border-[#37352f]/10 bg-[#f7f6f3] p-3.5">
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-white font-mono text-xs font-bold text-[#3D7A3E]">
                        3
                      </span>
                      <span>
                        Appuie sur <strong>Ajouter</strong> : l&apos;icône verte
                        Zando apparaît sur ton écran.
                      </span>
                    </li>
                  </ol>
                </div>
              ) : (
                <div className="space-y-4">
                  <p className="text-[15px] font-bold text-[#23221f]">
                    Comment installer sur votre téléphone
                  </p>
                  <div className="space-y-2.5 text-[14px] text-[#23221f]">
                    <div className="rounded-lg border border-[#37352f]/10 bg-[#f7f6f3] p-3.5">
                      <p className="font-semibold">Sur Android (Chrome)</p>
                      <p className="mt-0.5 text-[13px] text-[#6b6963]">
                        Ouvrez ce lien dans Chrome, touchez le menu{' '}
                        <strong>⋮</strong> puis{' '}
                        <strong>Installer l&apos;application</strong>.
                      </p>
                    </div>
                    <div className="rounded-lg border border-[#37352f]/10 bg-[#f7f6f3] p-3.5">
                      <p className="font-semibold">Sur iPhone (Safari)</p>
                      <p className="mt-0.5 text-[13px] text-[#6b6963]">
                        Ouvrez ce lien dans Safari, touchez{' '}
                        <strong>Partager</strong> puis{' '}
                        <strong>Sur l&apos;écran d&apos;accueil</strong>.
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {/* Direct shareable link box */}
              <div className="border-t border-[#37352f]/10 pt-5">
                <p className="text-[12.5px] font-semibold text-[#23221f]">
                  Lien direct à envoyer à vos collègues ou clients
                </p>
                <div className="mt-2 flex items-center gap-2">
                  <input
                    type="text"
                    readOnly
                    value={shareUrl}
                    aria-label="Lien direct d'installation Zando"
                    className="min-h-[40px] min-w-0 flex-1 rounded-lg border border-[#37352f]/12 bg-[#f7f6f3] px-3 font-mono text-[12px] text-[#23221f] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => void handleCopyLink()}
                    className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-lg border border-[#37352f]/12 bg-white px-3 text-[13px] font-semibold text-[#23221f] transition hover:bg-[#f7f6f3]"
                  >
                    {copied ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-[#3D7A3E]" />
                        <span>Copié</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        <span>Copier</span>
                      </>
                    )}
                  </button>
                </div>
                <a
                  href={whatsappShareUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-2.5 inline-flex min-h-[40px] w-full items-center justify-center gap-2 rounded-lg border border-[#3D7A3E]/25 bg-[#eef4ed] px-4 text-[13px] font-semibold text-[#3D7A3E] transition hover:bg-[#e3eee1]"
                >
                  <MessageCircle className="h-4 w-4" />
                  <span>Envoyer ce lien sur WhatsApp</span>
                </a>
              </div>
            </div>

            {/* Right: Benefits summary */}
            <div className="flex flex-col justify-between gap-6 bg-[#f7f6f3]/70 p-6 sm:p-8 md:col-span-5">
              <div className="space-y-4">
                <p className="font-mono text-[11.5px] font-medium text-[#6b6963]">
                  Pourquoi installer l&apos;app
                </p>
                <ul className="space-y-3.5 text-[13.5px] text-[#23221f]">
                  <li className="flex items-start gap-2.5">
                    <Smartphone className="mt-0.5 h-4 w-4 shrink-0 text-[#3D7A3E]" />
                    <span>
                      <strong>Ouverture immédiate</strong> en plein écran sans
                      barre de navigateur.
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <WifiOff className="mt-0.5 h-4 w-4 shrink-0 text-[#3D7A3E]" />
                    <span>
                      <strong>Fonctionne hors ligne</strong> pour consulter et
                      enregistrer au comptoir.
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <Download className="mt-0.5 h-4 w-4 shrink-0 text-[#3D7A3E]" />
                    <span>
                      <strong>Mises à jour automatiques</strong> sans rien
                      télécharger à nouveau.
                    </span>
                  </li>
                </ul>
              </div>

              <div className="rounded-lg border border-[#37352f]/10 bg-white p-4">
                <p className="text-[12.5px] font-semibold text-[#23221f]">
                  Pas envie d&apos;installer tout de suite ?
                </p>
                <Link
                  to="/app"
                  className="mt-2 inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#3D7A3E] hover:underline hover:underline-offset-4"
                >
                  <span>Continuer dans le navigateur</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>
          </div>
        </motion.div>
      </main>

      <MarketingFooter />
    </div>
  );
}
