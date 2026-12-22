import type {
  AIAction,
  CartSaleLineInput,
  Debt,
  DebtPayment,
  Expense,
  LastActionNotification,
  Product,
  Sale,
  TopProductStat,
} from '../types/shop';

/**
 * Format an amount in FCFA with space thousands separator.
 * Example: 12000 -> "12 000 F" or "12 000 FCFA"
 */
export function formatFCFA(amount: number, suffix: 'F' | 'FCFA' = 'F'): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  const sign = safe < 0 ? '-' : '';
  const absStr = Math.abs(safe).toString();
  const formatted = absStr.replace(/\B(?=(\d{3})+(?!\d))/g, '\u00A0');
  return `${sign}${formatted} ${suffix}`;
}

const INVARIABLE_UNITS = new Set(['kg', 'g', 'mg', 'l', 'ml', 'cl', 'fcfa', 'f']);

export function formatUnitPlural(unit: string, quantity: number): string {
  const clean = unit.trim();
  const lower = clean.toLowerCase();
  if (Math.abs(quantity) <= 1 || INVARIABLE_UNITS.has(lower)) return clean;
  if (lower.endsWith('s') || lower.endsWith('x')) return clean;
  if (lower.endsWith('eau') || lower.endsWith('au') || lower.endsWith('eu')) {
    return `${clean}x`;
  }
  return `${clean}s`;
}

export function formatShortDateKey(isoOrDate: string | Date): string {
  const d = typeof isoOrDate === 'string' ? new Date(isoOrDate) : isoOrDate;
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function isSameLocalDay(a: string | Date, b: string | Date): boolean {
  return formatShortDateKey(a) === formatShortDateKey(b);
}

const FRENCH_MONTHS = [
  'janvier',
  'février',
  'mars',
  'avril',
  'mai',
  'juin',
  'juillet',
  'août',
  'septembre',
  'octobre',
  'novembre',
  'décembre',
];

const FRENCH_WEEKDAYS = [
  'dimanche',
  'lundi',
  'mardi',
  'mercredi',
  'jeudi',
  'vendredi',
  'samedi',
];

export function formatFrenchHeaderDate(date: Date = new Date()): string {
  const weekday = FRENCH_WEEKDAYS[date.getDay()];
  const day = date.getDate();
  const month = FRENCH_MONTHS[date.getMonth()];
  return `${weekday.charAt(0).toUpperCase()}${weekday.slice(1)} ${day} ${month}`;
}

export function formatFrenchDayHeading(dateKey: string, now: Date = new Date()): string {
  const todayKey = formatShortDateKey(now);
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const yesterdayKey = formatShortDateKey(yesterday);

  if (dateKey === todayKey) return "Aujourd'hui";
  if (dateKey === yesterdayKey) return 'Hier';

  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  const weekday = FRENCH_WEEKDAYS[dt.getDay()];
  const month = FRENCH_MONTHS[dt.getMonth()];
  return `${weekday.charAt(0).toUpperCase()}${weekday.slice(1)} ${d} ${month}`;
}

export function formatFrenchTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export function getTodaySalesSummary(
  sales: Sale[],
  now: Date = new Date()
): { total: number; count: number } {
  let total = 0;
  let count = 0;
  for (const s of sales) {
    if (isSameLocalDay(s.date, now)) {
      total += s.total;
      count += 1;
    }
  }
  return { total, count };
}

export interface DailyProfitBar {
  dayLabel: string; // LUN .. DIM
  dateKey: string;
  dailySales: number;
  dailyMargin: number;
  dailyExpenses: number;
  dailyProfit: number;
  cumulativeProfit: number;
  isToday: boolean;
}

const WEEKDAY_SHORT_LABELS = ['LUN', 'MAR', 'MER', 'JEU', 'VEN', 'SAM', 'DIM'];

export function computeSaleMargin(sale: Sale, products: Product[]): number {
  let unitCost = typeof sale.unitCost === 'number' && sale.unitCost >= 0 ? sale.unitCost : -1;
  if (unitCost < 0 && sale.productId) {
    const p = products.find((item) => item.id === sale.productId);
    if (p) unitCost = p.buyPrice;
  }
  if (unitCost < 0) {
    const matched = findMatchingProduct(products, sale.productName);
    if (matched) unitCost = matched.buyPrice;
  }
  if (unitCost < 0) {
    // Unknown buy price fallback: estimate 0 cost only if explicitly absent -> avoid inventing fake costs
    unitCost = 0;
  }
  return Math.round(sale.total - sale.quantity * unitCost);
}

/**
 * Computes true weekly profit over the last 7 days:
 *   profit = product margin (sale total - qty * buyPrice snapshot) - shop expenses
 */
export function computeWeeklyProfitSeries(
  sales: Sale[],
  expenses: Expense[],
  products: Product[] = [],
  now: Date = new Date()
): {
  bars: DailyProfitBar[];
  weekSales: number;
  weekMargin: number;
  weekExpenses: number;
  weekProfit: number;
} {
  const dayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const windowStart = new Date(dayStart);
  windowStart.setDate(dayStart.getDate() - 6);
  const windowEndMs = dayStart.getTime() + 86400000 - 1;

  let weekSales = 0;
  let weekMargin = 0;
  let weekExpenses = 0;
  const salesByKey = new Map<string, number>();
  const marginByKey = new Map<string, number>();
  const expensesByKey = new Map<string, number>();

  for (const s of sales) {
    const dt = new Date(s.date);
    const key = formatShortDateKey(dt);
    const margin = computeSaleMargin(s, products);
    salesByKey.set(key, (salesByKey.get(key) ?? 0) + s.total);
    marginByKey.set(key, (marginByKey.get(key) ?? 0) + margin);
    if (dt >= windowStart && dt.getTime() <= windowEndMs) {
      weekSales += s.total;
      weekMargin += margin;
    }
  }

  for (const e of expenses) {
    const dt = new Date(e.date);
    const key = formatShortDateKey(dt);
    expensesByKey.set(key, (expensesByKey.get(key) ?? 0) + e.amount);
    if (dt >= windowStart && dt.getTime() <= windowEndMs) {
      weekExpenses += e.amount;
    }
  }

  const todayKey = formatShortDateKey(dayStart);
  const bars: DailyProfitBar[] = [];
  let running = 0;

  for (let i = 6; i >= 0; i--) {
    const d = new Date(dayStart);
    d.setDate(dayStart.getDate() - i);
    const key = formatShortDateKey(d);
    const jsDay = d.getDay();
    const mondayIdx = jsDay === 0 ? 6 : jsDay - 1;
    const ds = salesByKey.get(key) ?? 0;
    const dm = marginByKey.get(key) ?? 0;
    const de = expensesByKey.get(key) ?? 0;
    const net = dm - de;
    running += net;
    bars.push({
      dayLabel: WEEKDAY_SHORT_LABELS[mondayIdx],
      dateKey: key,
      dailySales: ds,
      dailyMargin: dm,
      dailyExpenses: de,
      dailyProfit: net,
      cumulativeProfit: running,
      isToday: key === todayKey,
    });
  }

  return {
    bars,
    weekSales,
    weekMargin,
    weekExpenses,
    weekProfit: weekMargin - weekExpenses,
  };
}

export interface CustomerDebtGroup {
  customerId: string;
  customerName: string;
  totalAmount: number;
  debts: Debt[];
}

export function aggregateUnpaidDebts(debts: Debt[]): {
  total: number;
  groups: CustomerDebtGroup[];
} {
  const map = new Map<string, CustomerDebtGroup>();
  let total = 0;

  for (const d of debts) {
    if (d.paid || d.amount <= 0) continue;
    total += d.amount;
    const key = d.customerName.trim().toLowerCase();
    const existing = map.get(key);
    if (existing) {
      existing.totalAmount += d.amount;
      existing.debts.push(d);
    } else {
      map.set(key, {
        customerId: d.customerId,
        customerName: d.customerName,
        totalAmount: d.amount,
        debts: [d],
      });
    }
  }

  const groups = Array.from(map.values()).sort((a, b) => b.totalAmount - a.totalAmount);
  for (const g of groups) {
    g.debts.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }

  return { total, groups };
}

export function isLowStock(product: Product): boolean {
  return product.stock <= product.alertThreshold;
}

export function sortProductsByLowestStock(products: Product[]): Product[] {
  return [...products].sort((a, b) => {
    const aLow = isLowStock(a) ? 0 : 1;
    const bLow = isLowStock(b) ? 0 : 1;
    if (aLow !== bLow) return aLow - bLow;
    const aRatio = a.alertThreshold > 0 ? a.stock / a.alertThreshold : a.stock;
    const bRatio = b.alertThreshold > 0 ? b.stock / b.alertThreshold : b.stock;
    if (aRatio !== bRatio) return aRatio - bRatio;
    return a.stock - b.stock;
  });
}

export function buildWhatsAppReminderUrl(
  customerName: string,
  amount: number,
  shopName: string,
  phone?: string
): string {
  const cleanPhone = (phone || '').replace(/[^\d]/g, '');
  const formattedAmount = formatFCFA(amount, 'FCFA');
  const message = `Bonjour ${customerName}, petit rappel amical de la boutique ${shopName} concernant votre solde de ${formattedAmount}. Merci beaucoup pour votre confiance !`;
  const encoded = encodeURIComponent(message);
  if (cleanPhone.length >= 8) {
    return `https://wa.me/${cleanPhone}?text=${encoded}`;
  }
  return `https://wa.me/?text=${encoded}`;
}

export function normalizeText(input: string): string {
  return input
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

export function findMatchingProduct(
  products: Product[],
  queryName: string
): Product | null {
  const q = normalizeText(queryName);
  if (!q) return null;

  const exact = products.find((p) => normalizeText(p.name) === q);
  if (exact) return exact;

  const partial = products.find((p) => {
    const pn = normalizeText(p.name);
    return pn.includes(q) || q.includes(pn);
  });
  if (partial) return partial;

  const qTokens = q.split(/\s+/).filter((t) => t.length >= 3);
  if (qTokens.length > 0) {
    let best: Product | null = null;
    let bestScore = 0;
    for (const p of products) {
      const pn = normalizeText(p.name);
      const score = qTokens.reduce((acc, tok) => (pn.includes(tok) ? acc + 1 : acc), 0);
      if (score > bestScore) {
        bestScore = score;
        best = p;
      }
    }
    if (best && bestScore > 0) return best;
  }

  return null;
}

export function summarizeActionNotification(
  actions: AIAction[],
  nowIso: string = new Date().toISOString()
): LastActionNotification {
  const id = `notif-${Date.now()}`;

  if (actions.length === 1) {
    const a = actions[0];
    const amt = formatFCFA(a.total, 'FCFA');
    if (a.type === 'debt' || (a.type === 'sale' && !a.paid)) {
      const paidUpfront = Math.max(0, a.paid_amount ?? 0);
      const remaining = Math.max(0, a.total - paidUpfront);
      return {
        id,
        title: paidUpfront > 0 ? 'Vente partielle enregistrée\u00A0!' : 'Dette enregistrée\u00A0!',
        message:
          paidUpfront > 0
            ? `${a.customer || 'Client'} a payé ${formatFCFA(paidUpfront, 'F')}, reste ${formatFCFA(remaining, 'FCFA')}.`
            : `${a.customer || 'Un client'} vous doit ${amt}${a.product ? ` (${a.quantity} ${a.product})` : ''}.`,
        timestamp: nowIso,
        kind: 'debt',
      };
    }
    if (a.type === 'sale') {
      return {
        id,
        title: 'Vente enregistrée\u00A0!',
        message: `${a.quantity} ${a.product} vendu${a.quantity > 1 ? 's' : ''} pour ${amt}.`,
        timestamp: nowIso,
        kind: 'sale',
      };
    }
    if (a.type === 'purchase') {
      return {
        id,
        title: 'Achat enregistré\u00A0!',
        message: `Stock +${a.quantity} ${a.product} pour ${amt}.`,
        timestamp: nowIso,
        kind: 'purchase',
      };
    }
    if (a.type === 'expense') {
      return {
        id,
        title: 'Dépense enregistrée\u00A0!',
        message: `${a.product || 'Charge boutique'} : ${amt}.`,
        timestamp: nowIso,
        kind: 'expense',
      };
    }
    if (a.type === 'product') {
      const unitLabel = formatUnitPlural(a.unit || 'unité', a.quantity || 0);
      const sellLabel = a.sell_price && a.sell_price > 0 ? ` · vente ${formatFCFA(a.sell_price, 'F')}` : '';
      return {
        id,
        title: 'Produit ajouté\u00A0!',
        message: `${a.product} (${a.quantity} ${unitLabel}${sellLabel}).`,
        timestamp: nowIso,
        kind: 'product',
      };
    }
    return {
      id,
      title: 'Dette réglée\u00A0!',
      message: `${a.customer || 'Client'} a payé ${amt}.`,
      timestamp: nowIso,
      kind: 'debt_paid',
    };
  }

  const debtCount = actions.filter((a) => a.type === 'debt' || (a.type === 'sale' && !a.paid)).length;
  const saleCount = actions.filter((a) => a.type === 'sale' && a.paid).length;
  const purchaseCount = actions.filter((a) => a.type === 'purchase').length;
  const paidCount = actions.filter((a) => a.type === 'debt_paid').length;
  const expenseCount = actions.filter((a) => a.type === 'expense').length;
  const productCount = actions.filter((a) => a.type === 'product').length;

  const parts: string[] = [];
  if (productCount > 0) parts.push(`${productCount} produit${productCount > 1 ? 's' : ''}`);
  if (saleCount > 0) parts.push(`${saleCount} vente${saleCount > 1 ? 's' : ''}`);
  if (debtCount > 0) parts.push(`${debtCount} dette${debtCount > 1 ? 's' : ''}`);
  if (purchaseCount > 0) parts.push(`${purchaseCount} achat${purchaseCount > 1 ? 's' : ''}`);
  if (expenseCount > 0) parts.push(`${expenseCount} dépense${expenseCount > 1 ? 's' : ''}`);
  if (paidCount > 0) parts.push(`${paidCount} paiement${paidCount > 1 ? 's' : ''}`);

  const totalAmount = actions.reduce((sum, a) => sum + (a.total || 0), 0);

  return {
    id,
    title: `${actions.length} opérations enregistrées\u00A0!`,
    message: `${parts.join(', ')} (${formatFCFA(totalAmount, 'FCFA')}).`,
    timestamp: nowIso,
    kind: 'mixed',
  };
}

export interface RestockPlanItem {
  id: string;
  name: string;
  unit: string;
  currentStock: number;
  alertThreshold: number;
  suggestedQty: number;
  unitCost: number;
  estimatedCost: number;
}

/**
 * Generates a deterministic supplier restock list for low-stock products.
 */
export function computeRestockPlan(products: Product[]): {
  items: RestockPlanItem[];
  totalEstimatedCost: number;
} {
  const low = sortProductsByLowestStock(products).filter((p) => isLowStock(p));
  const items: RestockPlanItem[] = low.map((p) => {
    const targetStock = Math.max(p.alertThreshold * 3, p.alertThreshold + 5, 10);
    const suggestedQty = Math.max(1, targetStock - p.stock);
    const unitCost = Math.max(0, Number(p.buyPrice) || 0);
    return {
      id: p.id,
      name: p.name,
      unit: p.unit,
      currentStock: p.stock,
      alertThreshold: p.alertThreshold,
      suggestedQty,
      unitCost,
      estimatedCost: Math.round(suggestedQty * unitCost),
    };
  });
  const totalEstimatedCost = items.reduce((sum, item) => sum + item.estimatedCost, 0);
  return { items, totalEstimatedCost };
}

export function detectRelevantDataCard(
  questionText: string,
  _answerText = ''
): 'debts' | 'profit' | 'stock' | 'top_products' | 'daily_summary' | 'restock_plan' | null {
  // Intentionally inspect ONLY the user's question/transcript — never the assistant's reply —
  // so generic disclaimers like "ventes, dettes, stocks et bilans" don't pop up spurious cards.
  void _answerText;
  const q = normalizeText(questionText);
  if (!q) return null;
  if (/\b(commander|commande|reappro|reapprovisionn|fournisseur|courses|ravitaill)\b/.test(q)) {
    return 'restock_plan';
  }
  if (/\b(bilan|resume du jour|journee|cloture|soir|aujourd hui|lissafi)\b/.test(q) && /\b(vente|caisse|bilan|jour|resume|cloture|soir|lissafi|shago|bitikoo)\b/.test(q)) {
    return 'daily_summary';
  }
  if (/\b(meilleur|meilleures|top|plus vendu|plus vendus|rapporte le plus|best)\b/.test(q)) {
    return 'top_products';
  }
  if (/\b(dette|dettes|doit|doivent|credit|impaye|rappeler|debiteur|bashi|bashin|garaw)\b/.test(q)) {
    return 'debts';
  }
  if (/\b(stock|rupture|bas|manque|epuise|alerte|kaya|kayan|jinay)\b/.test(q)) {
    return 'stock';
  }
  if (/\b(benefice|gagne|gagner|profit|marge|depense|semaine|recette|riba|riiba)\b/.test(q)) {
    return 'profit';
  }
  return null;
}

/**
 * Computes top-selling products over the last `days` days ranked by revenue.
 */
export function computeTopProducts(
  sales: Sale[],
  products: Product[],
  days = 7,
  limit = 5,
  now: Date = new Date()
): TopProductStat[] {
  const cutoff = new Date(now);
  cutoff.setHours(0, 0, 0, 0);
  cutoff.setDate(cutoff.getDate() - Math.max(0, days - 1));

  const map = new Map<
    string,
    { productName: string; quantity: number; revenue: number; margin: number }
  >();
  let grandTotal = 0;

  for (const s of sales) {
    if (new Date(s.date) < cutoff) continue;
    const key = normalizeText(s.productName);
    const margin = computeSaleMargin(s, products);
    grandTotal += s.total;
    const prev = map.get(key);
    if (prev) {
      prev.quantity += s.quantity;
      prev.revenue += s.total;
      prev.margin += margin;
    } else {
      map.set(key, {
        productName: s.productName,
        quantity: s.quantity,
        revenue: s.total,
        margin,
      });
    }
  }

  return Array.from(map.values())
    .sort((a, b) => b.revenue - a.revenue)
    .slice(0, limit)
    .map((item) => ({
      ...item,
      sharePercent:
        grandTotal > 0 ? Math.round((item.revenue / grandTotal) * 100) : 0,
    }));
}

/**
 * Computes actual cash received today: fully paid sales today + partial/debt payments received today.
 */
export function computeTodayCashIn(
  sales: Sale[],
  debtPayments: DebtPayment[],
  now: Date = new Date()
): number {
  let cash = 0;
  for (const s of sales) {
    if (isSameLocalDay(s.date, now) && s.paid) {
      cash += s.total;
    }
  }
  for (const dp of debtPayments) {
    if (isSameLocalDay(dp.date, now)) {
      cash += dp.amount;
    }
  }
  return Math.round(cash);
}

export function escapeCsvCell(value: string | number | null | undefined): string {
  let str = String(value ?? '');
  if (typeof value === 'string' && /^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[;"\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * Exports sales into Excel-friendly French CSV (UTF-8 BOM + semicolon separator).
 */
export function exportSalesToCsv(sales: Sale[]): string {
  const header = [
    'Date',
    'Produit',
    'Quantité',
    'Prix unitaire (FCFA)',
    'Total (FCFA)',
    'Payé (FCFA)',
    'Statut',
    'Client',
    'Source',
  ];
  const rows = [...sales]
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
    .map((s) => [
      s.date.slice(0, 16).replace('T', ' '),
      s.productName,
      s.quantity,
      s.unitPrice,
      s.total,
      s.paid ? s.total : s.paidAmount ?? 0,
      s.paid ? 'Payé' : (s.paidAmount ?? 0) > 0 ? 'Partiel' : 'Crédit',
      s.customerName || '',
      s.source,
    ]);

  const lines = [header, ...rows].map((cols) =>
    cols.map((c) => escapeCsvCell(c)).join(';')
  );
  return `\uFEFF${lines.join('\r\n')}`;
}

export interface AllocatedCartSaleLine {
  productName: string;
  quantity: number;
  unitPrice: number;
  total: number;
  paidAmount: number;
  paid: boolean;
}

/**
 * Validates multi-item cart lines and allocates upfront partial/full payments cleanly in FCFA
 * without rounding drift (sum of line paidAmount equals exact upfront paidNow).
 */
export function allocateCartSaleItems(
  items: CartSaleLineInput[],
  mode: 'paid' | 'credit' | 'partial',
  paidAmountInput = 0
): {
  lines: AllocatedCartSaleLine[];
  grandTotal: number;
  paidTotal: number;
  remainingTotal: number;
} {
  const validLines = items
    .map((item) => {
      const productName = item.productName.trim();
      const quantity = Math.max(1, Math.round(Number(item.quantity) || 0));
      const unitPrice = Math.max(0, Math.round(Number(item.unitPrice) || 0));
      const total = quantity * unitPrice;
      return { productName, quantity, unitPrice, total };
    })
    .filter((item) => item.productName.length > 0 && item.total > 0);

  const grandTotal = validLines.reduce((sum, line) => sum + line.total, 0);
  if (grandTotal === 0 || validLines.length === 0) {
    return { lines: [], grandTotal: 0, paidTotal: 0, remainingTotal: 0 };
  }

  const paidTotal =
    mode === 'paid'
      ? grandTotal
      : mode === 'credit'
      ? 0
      : Math.max(0, Math.min(grandTotal, Math.round(paidAmountInput || 0)));

  let distributed = 0;
  const lines: AllocatedCartSaleLine[] = validLines.map((line, index) => {
    let linePaid = 0;
    if (mode === 'paid') {
      linePaid = line.total;
    } else if (mode === 'partial' && paidTotal > 0) {
      if (index === validLines.length - 1) {
        linePaid = Math.max(0, Math.min(line.total, paidTotal - distributed));
      } else {
        const share = Math.round((line.total / grandTotal) * paidTotal);
        linePaid = Math.max(0, Math.min(line.total, share, paidTotal - distributed));
      }
      distributed += linePaid;
    }

    return {
      ...line,
      paidAmount: linePaid,
      paid: linePaid >= line.total,
    };
  });

  // If rounding capped an earlier item, sweep any remaining FCFA onto lines with open balance
  if (mode === 'partial' && distributed < paidTotal) {
    let leftover = paidTotal - distributed;
    for (const line of lines) {
      if (leftover <= 0) break;
      const room = line.total - line.paidAmount;
      if (room > 0) {
        const add = Math.min(room, leftover);
        line.paidAmount += add;
        line.paid = line.paidAmount >= line.total;
        leftover -= add;
      }
    }
  }

  const finalPaid = lines.reduce((sum, l) => sum + l.paidAmount, 0);
  return {
    lines,
    grandTotal,
    paidTotal: finalPaid,
    remainingTotal: Math.max(0, grandTotal - finalPaid),
  };
}

