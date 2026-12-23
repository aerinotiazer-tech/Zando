export type TabId = 'dashboard' | 'debts' | 'stock' | 'history';

export type BusinessType =
  | 'epicerie'
  | 'vetements'
  | 'quincaillerie'
  | 'cosmetiques'
  | 'pharmacie'
  | 'electronique'
  | 'autre';

export type AcquisitionSource =
  | 'tiktok'
  | 'whatsapp'
  | 'facebook'
  | 'google'
  | 'ami'
  | 'autre';

export type ShopSize = 'starter' | 'established' | 'multi';

export interface OnboardingProfile {
  businessType: BusinessType;
  acquisitionSource: AcquisitionSource;
  goals: string[];
  shopSize: ShopSize;
  completedAt: string;
}

export interface ShopSettings {
  shopId?: string;
  shopName: string;
  city?: string;
  phone?: string;
  plan?: 'free' | 'plus' | 'pro';
  onboarded: boolean;
  onboarding?: OnboardingProfile;
  createdAt: string;
}

export interface ShopSummary {
  id: string;
  name: string;
  city: string;
  phone?: string;
  plan: 'free' | 'plus' | 'pro';
  createdAt: string;
}

export interface AuthUserProfile {
  id: string;
  email: string;
  mode: 'supabase' | 'local';
  onboarding?: OnboardingProfile;
}

export interface TopProductStat {
  productName: string;
  quantity: number;
  revenue: number;
  margin: number;
  sharePercent: number;
}

export interface Product {
  id: string;
  name: string;
  unit: string;
  stock: number;
  buyPrice: number;
  sellPrice: number;
  alertThreshold: number;
  updatedAt: string;
}

export interface Customer {
  id: string;
  name: string;
  phone?: string;
  createdAt: string;
}

export interface Sale {
  id: string;
  productId: string | null;
  productName: string;
  quantity: number;
  unitPrice: number;
  unitCost?: number; // Snapshot of buyPrice at time of sale for accurate margin
  total: number;
  paidAmount?: number; // Amount paid upfront (for partial payments)
  customerId: string | null;
  customerName: string | null;
  paid: boolean;
  debtId?: string | null;
  date: string; // ISO string
  source: 'manual' | 'ai' | 'demo';
}

export interface CartSaleLineInput {
  productName: string;
  quantity: number;
  unitPrice: number;
}

export interface MultiSaleInput {
  items: CartSaleLineInput[];
  mode: 'paid' | 'credit' | 'partial';
  paidAmount?: number;
  customerName?: string | null;
  source?: 'manual' | 'ai' | 'demo';
  date?: string;
}

export interface Purchase {
  id: string;
  productId: string | null;
  productName: string;
  quantity: number;
  unitPrice: number;
  total: number;
  date: string; // ISO string
  source: 'manual' | 'ai' | 'demo';
}

export type ExpenseCategory =
  | 'loyer'
  | 'electricite'
  | 'transport'
  | 'salaires'
  | 'autre';

export interface Expense {
  id: string;
  label: string;
  category: ExpenseCategory;
  amount: number;
  date: string; // ISO string
  source: 'manual' | 'ai' | 'demo';
}

export interface DebtPayment {
  id: string;
  debtId: string;
  customerId: string;
  customerName: string;
  amount: number;
  date: string; // ISO string
}

export interface Debt {
  id: string;
  customerId: string;
  customerName: string;
  productName: string;
  quantity: number;
  originalAmount?: number; // Full initial debt before partial payments
  amount: number; // Remaining unpaid amount
  paid: boolean;
  createdAt: string; // ISO string
  paidAt?: string | null;
  saleId?: string | null;
  source: 'manual' | 'ai' | 'demo';
}

export interface LastActionNotification {
  id: string;
  title: string;
  message: string;
  timestamp: string; // ISO string
  kind: 'sale' | 'debt' | 'purchase' | 'debt_paid' | 'expense' | 'product' | 'mixed';
}

export type AIActionType =
  | 'sale'
  | 'debt'
  | 'purchase'
  | 'debt_paid'
  | 'expense'
  | 'product';

export interface AIAction {
  type: AIActionType;
  product: string;
  quantity: number;
  unit_price: number;
  total: number;
  paid_amount?: number; // Optional upfront partial payment for credit sales
  customer: string | null;
  paid: boolean;
  category?: ExpenseCategory | null;
  unit?: string | null; // Used when type === 'product'
  buy_price?: number | null; // Used when type === 'product'
  sell_price?: number | null; // Used when type === 'product'
  alert_threshold?: number | null; // Used when type === 'product'
}

export type PlanId = 'free' | 'plus' | 'pro';
export type BillingPeriod = 'monthly' | 'annual';
export type PaymentStatus = 'pending' | 'approved' | 'rejected';

export interface QuotaInfo {
  periodKey: string;
  used: number;
  limit: number;
  enforced: boolean;
}

export interface PaymentRequest {
  id: string;
  userId?: string;
  userEmail?: string;
  shopName?: string;
  referenceCode?: string;
  plan: 'plus' | 'pro';
  billingPeriod: BillingPeriod;
  amountFcfa: number;
  isPioneerPrice?: boolean;
  transactionId: string;
  status: PaymentStatus;
  adminNote?: string;
  reviewedAt?: string | null;
  createdAt: string;
}

export interface SubscriptionStatus {
  plan: PlanId;
  storedPlan: PlanId;
  expired: boolean;
  planExpiresAt: string | null;
  isPioneer: boolean;
  pioneerNumber: number | null;
  referenceCode: string;
  referralBonusDays: number;
  shopCount: number;
  quota: QuotaInfo;
  freeLimitEffectiveAt: string;
  airtelMoneyNumber: string;
  supportWhatsappNumber: string;
  latestPayment: PaymentRequest | null;
  isAdmin: boolean;
}

export interface ShopEmployee {
  userId: string;
  email: string;
  role: string;
  createdAt: string;
}

export interface AIResponse {
  intent: 'record' | 'question' | 'unclear';
  language?: 'fr' | 'ha' | 'dje';
  transcript: string;
  actions: AIAction[];
  answer: string;
  needs_clarification: string | null;
  quota?: QuotaInfo;
  meta?: {
    provider?: 'gemini' | 'groq' | null;
    transcriptionProvider?: 'groq-whisper' | 'gemini' | null;
  };
}

export interface QueuedMessage {
  id: string;
  text?: string;
  audioBase64?: string;
  audioMimeType?: string;
  createdAt: string;
}

export interface ChatTurnContext {
  role: 'user' | 'assistant';
  text: string;
}

export interface ShopDataSnapshot {
  settings: ShopSettings;
  products: Product[];
  customers: Customer[];
  sales: Sale[];
  purchases: Purchase[];
  expenses: Expense[];
  debts: Debt[];
  debtPayments: DebtPayment[];
  lastAction: LastActionNotification | null;
}

export interface AssistantDataContext {
  shopName: string;
  todayISO: string;
  products: Array<{
    name: string;
    unit: string;
    stock: number;
    buyPrice: number;
    sellPrice: number;
    alertThreshold: number;
  }>;
  customers: Array<{ name: string; phone?: string }>;
  openDebts: Array<{
    customer: string;
    product: string;
    quantity: number;
    amount: number;
    date: string;
  }>;
  recentSales: Array<{
    product: string;
    quantity: number;
    unitPrice: number;
    unitCost: number;
    total: number;
    customer: string | null;
    paid: boolean;
    date: string;
  }>;
  recentPurchases: Array<{
    product: string;
    quantity: number;
    unitPrice: number;
    total: number;
    date: string;
  }>;
  recentExpenses: Array<{
    label: string;
    category: ExpenseCategory;
    amount: number;
    date: string;
  }>;
  summary: {
    todaySalesTotal: number;
    todaySalesCount: number;
    weekProfit: number;
    weekMargin: number;
    weekSales: number;
    weekExpenses: number;
    totalUnpaidDebts: number;
    lowStockProducts: string[];
  };
}

export interface ChatDataCard {
  kind:
    | 'debts'
    | 'profit'
    | 'stock'
    | 'top_products'
    | 'daily_summary'
    | 'restock_plan';
  title: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant' | 'error';
  text: string;
  isVoice?: boolean;
  isQueued?: boolean;
  timestamp: string;
  aiResponse?: AIResponse;
  confirmationState?: 'pending' | 'editing' | 'confirmed' | 'cancelled';
  dataCard?: ChatDataCard | null;
  retryPayload?: {
    text?: string;
    audioBase64?: string;
    audioMimeType?: string;
  };
}

export type AmbassadorChannel =
  | 'whatsapp'
  | 'tiktok'
  | 'facebook'
  | 'terrain'
  | 'autre';

export type PayoutMethod =
  | 'airtel_money'
  | 'moov_money'
  | 'nita'
  | 'amana';

export type AmbassadorStatus = 'pending' | 'active' | 'paused' | 'rejected';

export type AccountType = 'normal' | 'ambassadeur';

export type ParrainageStatut = 'inscrit' | 'actif' | 'récompensé';

export interface ReferralProfile {
  userId: string;
  referralCode: string;
  typeCompte: AccountType;
  premiumJusquAu?: string | null;
  referredByCode?: string | null;
  proBonusDays: number;
  rewardBalanceFcfa: number;
  createdAt: string;
}

export interface ReferralRecord {
  id: string;
  filleulNom: string;
  statut: ParrainageStatut;
  ventesCount: number;
  dateCreation: string;
  dateActivation?: string | null;
  notifieParrain?: boolean;
  // Optional legacy/compat fields
  referrerUserId?: string;
  referrerCode?: string;
  referredUserId?: string;
  referredShopId?: string | null;
  referredShopName?: string;
  referredCity?: string;
  referrerRewardDays?: number;
  commissionFcfa?: number;
  createdAt?: string;
  activatedAt?: string | null;
}

export interface AmbassadorShopRecord {
  id: string;
  shopName: string;
  ventesCount: number;
  isActive10: boolean;
  statut: ParrainageStatut;
  dateCreation: string;
  dateActivation?: string | null;
}

export interface AmbassadorWeeklyBucket {
  weekStartIso: string;
  label: string;
  inscribedCount: number;
  activeCount: number;
}

export interface AdminAmbassadorRow {
  userId: string;
  email: string;
  shopName: string;
  referralCode: string;
  typeCompte: AccountType;
  totalInscribed: number;
  totalActive10: number;
  weeklyInscribed: number;
  weeklyActive10: number;
  lastActivityAt: string;
}

export interface AmbassadorProfile {
  userId: string;
  email?: string;
  fullName: string;
  city: string;
  phone: string;
  channel: AmbassadorChannel;
  handle?: string;
  customCode: string;
  status: AmbassadorStatus;
  tier: 'terrain' | 'createur' | 'partenaire';
  commissionPerShopFcfa: number;
  proRevsharePercent: number;
  payoutMethod: PayoutMethod;
  payoutAccount?: string;
  notes?: string;
  createdAt: string;
  approvedAt?: string | null;
}

export interface AmbassadorPayout {
  id: string;
  ambassadorUserId: string;
  amountFcfa: number;
  payoutMethod: PayoutMethod;
  payoutAccount: string;
  status: 'pending' | 'paid' | 'rejected';
  createdAt: string;
  paidAt?: string | null;
}

export interface ReferralSummaryStats {
  totalInvited: number;
  activeShops: number;
  rewardedShops: number;
  earnedProDays: number;
  monthlyRewardsUsed: number;
  monthlyRewardsLimit: number;
  premiumJusquAu: string | null;
  proConversions: number;
  earnedFcfa: number;
  paidFcfa: number;
  pendingPayoutFcfa: number;
  availableFcfa: number;
}


