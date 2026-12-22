import test from 'node:test';
import assert from 'node:assert/strict';
import {
  aggregateUnpaidDebts,
  computeTopProducts,
  escapeCsvCell,
  exportSalesToCsv,
  getTodaySalesSummary,
} from './shopLogic';
import { translateAuthError } from './supabaseSync';
import type { Debt, Sale } from '@/types/shop';

test('escapeCsvCell neutralizes spreadsheet formula injection', () => {
  assert.equal(escapeCsvCell('=cmd|"/C calc"!A0'), `"'=cmd|""/C calc""!A0"`);
  assert.equal(escapeCsvCell('+22790000000'), "'+22790000000");
  assert.equal(escapeCsvCell('-100'), "'-100");
  assert.equal(escapeCsvCell('@SUM(A1:A2)'), "'@SUM(A1:A2)");
  assert.equal(escapeCsvCell('Riz 25kg'), 'Riz 25kg');
  assert.equal(escapeCsvCell(15000), '15000');
});

test('exportSalesToCsv includes UTF-8 BOM, semicolon delimiter, and neutralizes formulas', () => {
  const sales: Sale[] = [
    {
      id: 'sal-1',
      productId: null,
      productName: '=HYPERLINK("https://evil.example","Clique")',
      quantity: 2,
      unitPrice: 1500,
      unitCost: 1000,
      total: 3000,
      paidAmount: 3000,
      customerId: null,
      customerName: 'Moussa',
      paid: true,
      debtId: null,
      date: '2026-12-20T10:30:00.000Z',
      source: 'manual',
    },
  ];
  const csv = exportSalesToCsv(sales);
  assert.ok(csv.startsWith('\uFEFFDate;Produit;'));
  assert.ok(csv.includes(`"'=HYPERLINK("`));
});

test('translateAuthError avoids account enumeration on duplicate email', () => {
  const msg = translateAuthError('User already registered');
  assert.ok(!/un compte existe déjà/i.test(msg));
  assert.ok(/si cet e-mail/i.test(msg));
});

test('1,000-row aggregation benchmark stays fast (< 100ms)', () => {
  const now = new Date('2026-12-20T12:00:00.000Z');
  const sales: Sale[] = Array.from({ length: 1000 }, (_, i) => ({
    id: `sal-${i}`,
    productId: `prd-${i % 20}`,
    productName: `Produit ${i % 20}`,
    quantity: (i % 5) + 1,
    unitPrice: 1500,
    unitCost: 1100,
    total: ((i % 5) + 1) * 1500,
    paidAmount: i % 4 === 0 ? 0 : ((i % 5) + 1) * 1500,
    customerId: i % 4 === 0 ? `cus-${i % 50}` : null,
    customerName: i % 4 === 0 ? `Client ${i % 50}` : null,
    paid: i % 4 !== 0,
    debtId: i % 4 === 0 ? `dbt-${i}` : null,
    date: new Date(now.getTime() - (i % 14) * 86_400_000).toISOString(),
    source: 'manual',
  }));
  const debts: Debt[] = Array.from({ length: 250 }, (_, i) => ({
    id: `dbt-${i}`,
    customerId: `cus-${i % 50}`,
    customerName: `Client ${i % 50}`,
    productName: `Produit ${i % 20}`,
    quantity: 1,
    originalAmount: 5000,
    amount: 2500,
    paid: false,
    createdAt: new Date(now.getTime() - (i % 20) * 86_400_000).toISOString(),
    paidAt: null,
    saleId: null,
    source: 'manual',
  }));

  const t0 = performance.now();
  const daily = getTodaySalesSummary(sales, now);
  const top = computeTopProducts(sales, [], 5);
  const unpaid = aggregateUnpaidDebts(debts);
  const elapsedMs = performance.now() - t0;

  assert.equal(Number.isInteger(daily.total), true);
  assert.ok(top.length > 0);
  assert.equal(unpaid.total, 250 * 2500);
  assert.ok(elapsedMs < 100, `Expected <100ms, got ${elapsedMs.toFixed(2)}ms`);
});
