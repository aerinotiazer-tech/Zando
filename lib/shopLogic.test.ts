import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatFCFA,
  formatUnitPlural,
  computeWeeklyProfitSeries,
  computeSaleMargin,
  aggregateUnpaidDebts,
  isLowStock,
  sortProductsByLowestStock,
  buildWhatsAppReminderUrl,
  findMatchingProduct,
  summarizeActionNotification,
  getTodaySalesSummary,
  computeTopProducts,
  computeTodayCashIn,
  exportSalesToCsv,
  allocateCartSaleItems,
  computeRestockPlan,
  detectRelevantDataCard,
} from './shopLogic';
import {
  getAcquisitionSourceLabel,
  getBusinessTypeLabel,
  getGoalLabels,
  getShopSizeLabel,
} from './onboardingMeta';
import type { Debt, DebtPayment, Expense, Product, Sale } from '../types/shop';

test('formatFCFA separates thousands with non-breaking space', () => {
  assert.equal(formatFCFA(12000), '12\u00A0000 F');
  assert.equal(formatFCFA(150000, 'FCFA'), '150\u00A0000 FCFA');
  assert.equal(formatFCFA(-5000), '-5\u00A0000 F');
  assert.equal(formatFCFA(0), '0 F');
});

test('formatUnitPlural handles French irregular and invariable units', () => {
  assert.equal(formatUnitPlural('morceau', 4), 'morceaux');
  assert.equal(formatUnitPlural('morceau', 1), 'morceau');
  assert.equal(formatUnitPlural('kg', 18), 'kg');
  assert.equal(formatUnitPlural('sac', 3), 'sacs');
  assert.equal(formatUnitPlural('boîte', 2), 'boîtes');
});

test('getTodaySalesSummary only counts sales from today', () => {
  const now = new Date('2026-12-19T12:00:00Z');
  const sales: Sale[] = [
    {
      id: '1',
      productId: 'p1',
      productName: 'Riz',
      quantity: 1,
      unitPrice: 15000,
      unitCost: 13000,
      total: 15000,
      customerId: null,
      customerName: null,
      paid: true,
      date: '2026-12-19T09:00:00Z',
      source: 'demo',
    },
    {
      id: '2',
      productId: 'p2',
      productName: 'Huile',
      quantity: 2,
      unitPrice: 1400,
      unitCost: 1200,
      total: 2800,
      customerId: null,
      customerName: null,
      paid: true,
      date: '2026-12-18T18:00:00Z',
      source: 'demo',
    },
  ];
  const res = getTodaySalesSummary(sales, now);
  assert.equal(res.total, 15000);
  assert.equal(res.count, 1);
});

test('computeSaleMargin uses unitCost snapshot first then product buyPrice', () => {
  const products: Product[] = [
    { id: 'p1', name: 'Riz', unit: 'sac', stock: 10, buyPrice: 13500, sellPrice: 15000, alertThreshold: 4, updatedAt: '' },
  ];
  const sWithSnapshot: Sale = {
    id: 's1', productId: 'p1', productName: 'Riz', quantity: 2, unitPrice: 15000, unitCost: 13000, total: 30000,
    customerId: null, customerName: null, paid: true, date: '2026-12-19T10:00:00Z', source: 'demo',
  };
  const sFallback: Sale = {
    id: 's2', productId: 'p1', productName: 'Riz', quantity: 1, unitPrice: 15000, total: 15000,
    customerId: null, customerName: null, paid: true, date: '2026-12-19T10:00:00Z', source: 'demo',
  };
  assert.equal(computeSaleMargin(sWithSnapshot, products), 4000);
  assert.equal(computeSaleMargin(sFallback, products), 1500);
});

test('computeWeeklyProfitSeries calculates true margin minus shop expenses', () => {
  const now = new Date('2026-12-19T12:00:00Z');
  const sales: Sale[] = [
    {
      id: 's1', productId: 'p1', productName: 'Riz', quantity: 2, unitPrice: 15000, unitCost: 13000, total: 30000,
      customerId: null, customerName: null, paid: true, date: '2026-12-17T10:00:00Z', source: 'demo',
    },
    {
      id: 's2', productId: 'p2', productName: 'Huile', quantity: 10, unitPrice: 1400, unitCost: 1200, total: 14000,
      customerId: null, customerName: null, paid: true, date: '2026-12-19T10:00:00Z', source: 'demo',
    },
  ];
  const expenses: Expense[] = [
    { id: 'e1', label: 'Électricité', category: 'electricite', amount: 2500, date: '2026-12-18T10:00:00Z', source: 'demo' },
  ];

  const series = computeWeeklyProfitSeries(sales, expenses, [], now);
  assert.equal(series.bars.length, 7);
  assert.equal(series.weekSales, 44000);
  assert.equal(series.weekMargin, 6000); // 4000 + 2000
  assert.equal(series.weekExpenses, 2500);
  assert.equal(series.weekProfit, 3500);
  assert.equal(series.bars[6].isToday, true);
  assert.equal(series.bars[6].cumulativeProfit, 3500);
});

test('aggregateUnpaidDebts groups unpaid debts by customer descending', () => {
  const debts: Debt[] = [
    {
      id: 'd1', customerId: 'c1', customerName: 'Moussa', productName: 'Riz', quantity: 1, amount: 15000,
      paid: false, createdAt: '2026-12-18T10:00:00Z', source: 'demo',
    },
    {
      id: 'd2', customerId: 'c2', customerName: 'Aïcha', productName: 'Huile', quantity: 5, amount: 6000,
      paid: false, createdAt: '2026-12-17T10:00:00Z', source: 'demo',
    },
    {
      id: 'd3', customerId: 'c1', customerName: 'Moussa', productName: 'Sucre', quantity: 2, amount: 1500,
      paid: false, createdAt: '2026-12-19T08:00:00Z', source: 'demo',
    },
    {
      id: 'd4', customerId: 'c3', customerName: 'Ibrahim', productName: 'Thé', quantity: 1, amount: 1000,
      paid: true, createdAt: '2026-12-15T10:00:00Z', source: 'demo',
    },
  ];
  const agg = aggregateUnpaidDebts(debts);
  assert.equal(agg.total, 22500);
  assert.equal(agg.groups.length, 2);
  assert.equal(agg.groups[0].customerName, 'Moussa');
  assert.equal(agg.groups[0].totalAmount, 16500);
});

test('low stock detection and sorting puts alert items first', () => {
  const products: Product[] = [
    { id: '1', name: 'Riz', unit: 'sac', stock: 12, buyPrice: 13000, sellPrice: 15000, alertThreshold: 4, updatedAt: '' },
    { id: '2', name: 'Lait', unit: 'boîte', stock: 2, buyPrice: 1800, sellPrice: 2200, alertThreshold: 5, updatedAt: '' },
    { id: '3', name: 'Savon', unit: 'morceau', stock: 3, buyPrice: 250, sellPrice: 350, alertThreshold: 6, updatedAt: '' },
  ];
  assert.equal(isLowStock(products[0]), false);
  assert.equal(isLowStock(products[1]), true);
  const sorted = sortProductsByLowestStock(products);
  assert.equal(sorted[0].name, 'Lait');
  assert.equal(sorted[1].name, 'Savon');
  assert.equal(sorted[2].name, 'Riz');
});

test('findMatchingProduct matches accented and partial French names', () => {
  const products: Product[] = [
    { id: '1', name: 'Tomate concentrée', unit: 'boîte', stock: 10, buyPrice: 400, sellPrice: 500, alertThreshold: 5, updatedAt: '' },
    { id: '2', name: 'Riz', unit: 'sac', stock: 10, buyPrice: 13000, sellPrice: 15000, alertThreshold: 4, updatedAt: '' },
  ];
  assert.equal(findMatchingProduct(products, 'tomate concentree')?.id, '1');
  assert.equal(findMatchingProduct(products, 'sacs de riz')?.id, '2');
  assert.equal(findMatchingProduct(products, 'inexistant'), null);
});

test('buildWhatsAppReminderUrl encodes polite French message safely', () => {
  const url = buildWhatsAppReminderUrl('Moussa', 15000, 'Boutique Sahel', '+227 90 12 34 56');
  assert.ok(url.startsWith('https://wa.me/22790123456?text='));
  assert.ok(decodeURIComponent(url).includes('Moussa'));
  const noPhoneUrl = buildWhatsAppReminderUrl('Aïcha', 5000, 'Boutique Sahel');
  assert.ok(noPhoneUrl.startsWith('https://wa.me/?text='));
});

test('summarizeActionNotification supports expense and partial payment messages', () => {
  const expenseNotif = summarizeActionNotification([
    { type: 'expense', product: 'Électricité', quantity: 1, unit_price: 4500, total: 4500, customer: null, paid: true, category: 'electricite' },
  ]);
  assert.equal(expenseNotif.title, 'Dépense enregistrée\u00A0!');

  const partialNotif = summarizeActionNotification([
    { type: 'debt', product: 'Riz', quantity: 2, unit_price: 15000, total: 30000, paid_amount: 10000, customer: 'Moussa', paid: false },
  ]);
  assert.equal(partialNotif.title, 'Vente partielle enregistrée\u00A0!');
  assert.ok(partialNotif.message.includes('10'));
  assert.ok(partialNotif.message.includes('20'));

  const productNotif = summarizeActionNotification([
    {
      type: 'product',
      product: 'Café 250g',
      quantity: 12,
      unit_price: 2000,
      total: 18000,
      customer: null,
      paid: true,
      unit: 'boîte',
      buy_price: 1500,
      sell_price: 2000,
      alert_threshold: 4,
    },
  ]);
  assert.equal(productNotif.title, 'Produit ajouté\u00A0!');
  assert.ok(productNotif.message.includes('Café 250g'));
  assert.ok(productNotif.message.includes('12 boîtes'));
});

test('computeTopProducts ranks products by revenue with margin and share percent', () => {
  const now = new Date('2026-12-19T12:00:00Z');
  const sales: Sale[] = [
    { id: '1', productId: 'p1', productName: 'Riz', quantity: 2, unitPrice: 15000, unitCost: 13000, total: 30000, customerId: null, customerName: null, paid: true, date: '2026-12-19T08:00:00Z', source: 'demo' },
    { id: '2', productId: 'p2', productName: 'Huile', quantity: 5, unitPrice: 2000, unitCost: 1600, total: 10000, customerId: null, customerName: null, paid: true, date: '2026-12-18T10:00:00Z', source: 'demo' },
  ];
  const top = computeTopProducts(sales, [], 7, 5, now);
  assert.equal(top.length, 2);
  assert.equal(top[0].productName, 'Riz');
  assert.equal(top[0].margin, 4000);
  assert.equal(top[0].sharePercent, 75);
});

test('computeTodayCashIn counts paid sales today plus debt payments received today', () => {
  const now = new Date('2026-12-19T12:00:00Z');
  const sales: Sale[] = [
    { id: '1', productId: 'p1', productName: 'Riz', quantity: 1, unitPrice: 15000, total: 15000, customerId: null, customerName: null, paid: true, date: '2026-12-19T09:00:00Z', source: 'manual' },
    { id: '2', productId: 'p2', productName: 'Huile', quantity: 2, unitPrice: 5000, total: 10000, paidAmount: 4000, customerId: 'c1', customerName: 'Moussa', paid: false, date: '2026-12-19T10:00:00Z', source: 'manual' },
  ];
  const payments: DebtPayment[] = [
    { id: 'dp1', debtId: 'd1', customerId: 'c1', customerName: 'Moussa', amount: 4000, date: '2026-12-19T10:00:00Z' },
    { id: 'dp2', debtId: 'd2', customerId: 'c2', customerName: 'Aïcha', amount: 3000, date: '2026-12-18T10:00:00Z' },
  ];
  assert.equal(computeTodayCashIn(sales, payments, now), 19000);
});

test('exportSalesToCsv generates UTF-8 BOM semicolon CSV safely', () => {
  const csv = exportSalesToCsv([
    { id: '1', productId: 'p1', productName: 'Riz "spécial"', quantity: 2, unitPrice: 15000, total: 30000, paidAmount: 30000, customerId: null, customerName: 'Moussa', paid: true, date: '2026-12-19T09:30:00Z', source: 'manual' },
  ]);
  assert.ok(csv.startsWith('\uFEFFDate;Produit;'));
  assert.ok(csv.includes('"Riz ""spécial"""'));
  assert.ok(csv.includes(';Payé;Moussa;manual'));
});

test('allocateCartSaleItems computes multi-item totals and exact partial payment allocation', () => {
  const full = allocateCartSaleItems(
    [
      { productName: 'Riz', quantity: 2, unitPrice: 15000 },
      { productName: 'Huile', quantity: 3, unitPrice: 1400 },
    ],
    'paid'
  );
  assert.equal(full.grandTotal, 34200);
  assert.equal(full.paidTotal, 34200);
  assert.equal(full.remainingTotal, 0);
  assert.equal(full.lines.every((l) => l.paid), true);

  const partial = allocateCartSaleItems(
    [
      { productName: 'Riz', quantity: 1, unitPrice: 15000 },
      { productName: 'Huile', quantity: 1, unitPrice: 5000 },
      { productName: 'Sucre', quantity: 1, unitPrice: 3000 },
    ],
    'partial',
    10000
  );
  assert.equal(partial.grandTotal, 23000);
  assert.equal(partial.paidTotal, 10000);
  assert.equal(partial.remainingTotal, 13000);
  assert.equal(
    partial.lines.reduce((s, l) => s + l.paidAmount, 0),
    10000
  );

  const credit = allocateCartSaleItems(
    [
      { productName: ' ', quantity: 1, unitPrice: 1000 },
      { productName: 'Thé', quantity: 2, unitPrice: 1000 },
    ],
    'credit'
  );
  assert.equal(credit.lines.length, 1);
  assert.equal(credit.grandTotal, 2000);
  assert.equal(credit.paidTotal, 0);
  assert.equal(credit.remainingTotal, 2000);
  assert.equal(credit.lines[0].paid, false);
});

test('computeRestockPlan computes deterministic supplier order quantities and total budget', () => {
  const products: Product[] = [
    { id: '1', name: 'Riz 25kg', unit: 'sac', stock: 12, buyPrice: 13000, sellPrice: 15000, alertThreshold: 4, updatedAt: '' },
    { id: '2', name: 'Lait', unit: 'boîte', stock: 2, buyPrice: 1800, sellPrice: 2200, alertThreshold: 5, updatedAt: '' },
    { id: '3', name: 'Sucre', unit: 'kg', stock: 0, buyPrice: 600, sellPrice: 750, alertThreshold: 4, updatedAt: '' },
  ];
  const plan = computeRestockPlan(products);
  assert.equal(plan.items.length, 2);
  assert.equal(plan.items[0].name, 'Sucre'); // ratio 0/4 = 0 first
  assert.equal(plan.items[0].suggestedQty, 12); // max(12, 9, 10) - 0
  assert.equal(plan.items[0].estimatedCost, 7200);
  assert.equal(plan.items[1].name, 'Lait');
  assert.equal(plan.items[1].suggestedQty, 13); // max(15, 10, 10) - 2
  assert.equal(plan.items[1].estimatedCost, 23400);
  assert.equal(plan.totalEstimatedCost, 30600);
});

test('detectRelevantDataCard routes new AI intents to the right live card', () => {
  assert.equal(detectRelevantDataCard('Prépare ma liste fournisseur', ''), 'restock_plan');
  assert.equal(detectRelevantDataCard('Fais-moi le bilan du soir', ''), 'daily_summary');
  assert.equal(detectRelevantDataCard('Quels sont mes produits les plus vendus ?', ''), 'top_products');
  assert.equal(detectRelevantDataCard('Qui me doit de l’argent ?', ''), 'debts');
  assert.equal(detectRelevantDataCard('Quoi en rupture de stock ?', ''), 'stock');
  assert.equal(detectRelevantDataCard('Combien ai-je gagné cette semaine ?', ''), 'profit');
  assert.equal(detectRelevantDataCard('Bonjour comment vas-tu', ''), null);
});

test('detectRelevantDataCard ignores assistant boilerplate and supports Hausa/Zarma queries', () => {
  // Exact screenshot regression: "En haussa" + boilerplate mentioning "dettes, stocks et bilans"
  assert.equal(
    detectRelevantDataCard(
      'En haussa',
      'Je comprends un peu le haussa, mais je peux vous aider surtout en français simple pour vos ventes, dettes, stocks et bilans.'
    ),
    null
  );
  assert.equal(detectRelevantDataCard('Merci.', 'Comment puis-je vous aider ?'), null);
  assert.equal(detectRelevantDataCard('Nawa ne bashin da ake bi na?', ''), 'debts');
  assert.equal(detectRelevantDataCard('Garaw wala ay gonda?', ''), 'debts');
  assert.equal(detectRelevantDataCard('Yaya riba ta wannan mako?', ''), 'profit');
  assert.equal(detectRelevantDataCard('Kayan da suka kusa karewa', ''), 'stock');
});

test('onboardingMeta label helpers return readable French labels and safe fallbacks', () => {
  assert.equal(getBusinessTypeLabel('epicerie'), 'Épicerie / alimentation');
  assert.equal(getBusinessTypeLabel(undefined), 'Commerce général');
  assert.equal(getAcquisitionSourceLabel('tiktok'), 'TikTok');
  assert.equal(getAcquisitionSourceLabel(undefined), 'Non renseigné');
  assert.equal(getShopSizeLabel('multi'), 'Gros stock / multi-points');
  assert.deepEqual(getGoalLabels(['dettes', 'unknown', 'voix']), [
    'Suivre les crédits clients',
    'Dicter mes ventes à la voix',
  ]);
});

