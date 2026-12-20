import type {
  AcquisitionSource,
  BusinessType,
  ShopSize,
} from '@/types/shop';

export const BUSINESS_TYPE_OPTIONS: Array<{
  id: BusinessType;
  label: string;
  desc: string;
}> = [
  { id: 'epicerie', label: 'Épicerie / alimentation', desc: 'Riz, huile, lait, conserves' },
  { id: 'vetements', label: 'Vêtements / boutique', desc: 'Prêt-à-porter, pagnes, chaussures' },
  { id: 'quincaillerie', label: 'Quincaillerie', desc: 'Matériaux, outils, peinture' },
  { id: 'cosmetiques', label: 'Cosmétiques / beauté', desc: 'Parfums, soins, coiffure' },
  { id: 'pharmacie', label: 'Santé / parapharmacie', desc: 'Produits de soin et hygiène' },
  { id: 'electronique', label: 'Téléphonie / accessoires', desc: 'Téléphones, câbles, recharges' },
  { id: 'autre', label: 'Autre commerce', desc: 'Restauration, gros, services' },
];

export const ACQUISITION_SOURCE_OPTIONS: Array<{
  id: AcquisitionSource;
  label: string;
  desc: string;
}> = [
  { id: 'tiktok', label: 'TikTok', desc: 'Vidéo ou créateur' },
  { id: 'whatsapp', label: 'WhatsApp', desc: 'Lien ou groupe partagé' },
  { id: 'facebook', label: 'Facebook / Instagram', desc: 'Publication ou pub' },
  { id: 'ami', label: 'Un ami boutiquier', desc: 'Recommandation directe' },
  { id: 'google', label: 'Google / recherche', desc: 'Recherche sur le web' },
  { id: 'autre', label: 'Autre', desc: 'Affiche, marché, événement' },
];

export const GOAL_OPTIONS: Array<{
  id: string;
  label: string;
  desc: string;
}> = [
  { id: 'dettes', label: 'Suivre les crédits clients', desc: 'Ne plus oublier aucun impayé et relancer sur WhatsApp' },
  { id: 'benefices', label: 'Connaître mon vrai bénéfice', desc: 'Marges nettes en FCFA après mes dépenses' },
  { id: 'stock', label: 'Éviter les ruptures de stock', desc: 'Alertes automatiques et liste fournisseur' },
  { id: 'voix', label: 'Dicter mes ventes à la voix', desc: 'Aller plus vite en français, haoussa ou zarma' },
  { id: 'cahier', label: 'Remplacer mon cahier papier', desc: 'Sauvegarde sécurisée même si je change de téléphone' },
];

export const SHOP_SIZE_OPTIONS: Array<{
  id: ShopSize;
  label: string;
  desc: string;
}> = [
  { id: 'starter', label: 'Je débute', desc: 'Moins de 30 produits' },
  { id: 'established', label: 'Boutique établie', desc: '30 à 150 produits' },
  { id: 'multi', label: 'Gros stock / multi-points', desc: '150+ produits ou plusieurs boutiques' },
];

export const NIGER_CITIES = [
  'Niamey',
  'Maradi',
  'Zinder',
  'Tahoua',
  'Agadez',
  'Dosso',
  'Tillabéri',
];

export function getBusinessTypeLabel(id?: BusinessType): string {
  return BUSINESS_TYPE_OPTIONS.find((o) => o.id === id)?.label || 'Commerce général';
}

export function getAcquisitionSourceLabel(id?: AcquisitionSource): string {
  return ACQUISITION_SOURCE_OPTIONS.find((o) => o.id === id)?.label || 'Non renseigné';
}

export function getShopSizeLabel(id?: ShopSize): string {
  return SHOP_SIZE_OPTIONS.find((o) => o.id === id)?.label || 'Boutique standard';
}

export function getGoalLabels(ids?: string[]): string[] {
  if (!Array.isArray(ids) || ids.length === 0) return [];
  return ids
    .map((id) => GOAL_OPTIONS.find((g) => g.id === id)?.label)
    .filter((label): label is string => Boolean(label));
}
