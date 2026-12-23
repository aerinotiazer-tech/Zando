import test from 'node:test';
import assert from 'node:assert/strict';
import type { ShopDataSnapshot } from '@/types/shop';
import { buildExcelWorkbookXml, buildShopReportPdfBytes } from './exportPro';

const SAMPLE_SNAPSHOT: ShopDataSnapshot = {
  settings: {
    shopId: 'shop-1',
    shopName: 'Boutique Sahel',
    city: 'Niamey',
    plan: 'pro',
    onboarded: true,
    createdAt: '2026-12-01T00:00:00Z',
  },
  products: [
    {
      id: 'p1',
      name: 'Riz 25kg',
      unit: 'sac',
      buyPrice: 12000,
      sellPrice: 14500,
      stock: 4,
      alertThreshold: 5,
      updatedAt: '2026-12-23T08:00:00Z',
    },
  ],
  customers: [{ id: 'c1', name: '=CMD|evil!A0', phone: '+22790000000', createdAt: '2026-12-01T00:00:00Z' }],
  sales: [
    {
      id: 's1',
      productId: 'p1',
      productName: 'Riz 25kg',
      quantity: 2,
      unitPrice: 14500,
      total: 29000,
      paid: true,
      customerId: 'c1',
      customerName: '=HYPERLINK("https://evil.example")',
      date: '2026-12-23T09:00:00Z',
      source: 'manual',
    },
  ],
  purchases: [],
  expenses: [
    {
      id: 'e1',
      label: 'Transport',
      category: 'transport',
      amount: 2000,
      date: '2026-12-23T07:00:00Z',
      source: 'manual',
    },
  ],
  debts: [
    {
      id: 'd1',
      customerId: 'c1',
      customerName: 'Moussa',
      productName: 'Sucre',
      quantity: 1,
      amount: 5000,
      originalAmount: 5000,
      paid: false,
      createdAt: '2026-12-22T10:00:00Z',
      source: 'manual',
    },
  ],
  debtPayments: [],
  lastAction: null,
};

test('buildExcelWorkbookXml generates valid 4-sheet SpreadsheetML and neutralizes formula injection', () => {
  const xml = buildExcelWorkbookXml(SAMPLE_SNAPSHOT);
  assert.ok(xml.startsWith('<?xml version="1.0"'));
  assert.ok(xml.includes('Worksheet ss:Name="Ventes"'));
  assert.ok(xml.includes('Worksheet ss:Name="Dettes"'));
  assert.ok(xml.includes('Worksheet ss:Name="Stock"'));
  assert.ok(xml.includes('Worksheet ss:Name="Depenses"') || xml.includes('Worksheet ss:Name="Dépenses"'));
  assert.ok(xml.includes('Riz 25kg'));
  // Formula injection neutralized (prefixed with XML-escaped single quote)
  assert.ok(!xml.includes('<Data ss:Type="String">=HYPERLINK'));
  assert.ok(xml.includes('&apos;=HYPERLINK'));
});

test('buildShopReportPdfBytes generates valid binary PDF-1.4 document with shop data', () => {
  const bytes = buildShopReportPdfBytes(SAMPLE_SNAPSHOT, new Date('2026-12-23T12:00:00Z'));
  const text = new TextDecoder('latin1').decode(bytes);
  assert.ok(text.startsWith('%PDF-1.4'));
  assert.ok(text.includes('%%EOF'));
  assert.ok(text.includes('Boutique Sahel'));
  assert.ok(text.includes('Riz 25kg'));
  assert.ok(text.includes('Moussa'));
  assert.ok(bytes.byteLength > 500);
});
