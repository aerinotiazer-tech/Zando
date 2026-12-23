import type { ShopDataSnapshot } from '@/types/shop';
import {
  aggregateUnpaidDebts,
  computeWeeklyProfitSeries,
  formatFCFA,
} from './shopLogic';

function escapeXml(value: unknown): string {
  let str = String(value ?? '');
  // Neutralize Excel formula injection on string cells
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function xmlCellString(val: unknown): string {
  return `<Cell><Data ss:Type="String">${escapeXml(val)}</Data></Cell>`;
}

function xmlCellNumber(val: number): string {
  const n = Number.isFinite(val) ? Math.round(val) : 0;
  return `<Cell><Data ss:Type="Number">${n}</Data></Cell>`;
}

/**
 * Generates a real multi-sheet Excel workbook (SpreadsheetML 2003 XML `.xls`)
 * opening cleanly in Microsoft Excel, LibreOffice Calc, and Google Sheets.
 * Zero external dependencies, works 100% offline.
 */
export function buildExcelWorkbookXml(snapshot: ShopDataSnapshot): string {
  const shopName = snapshot.settings.shopName || 'Boutique Zando';

  const salesRows = snapshot.sales
    .map(
      (s) =>
        `<Row>${xmlCellString(s.date.slice(0, 10))}${xmlCellString(
          s.productName
        )}${xmlCellNumber(s.quantity)}${xmlCellNumber(s.unitPrice)}${xmlCellNumber(
          s.total
        )}${xmlCellNumber(s.paid ? s.total : s.paidAmount ?? 0)}${xmlCellString(
          s.customerName || ''
        )}${xmlCellString(s.paid ? 'Paye' : 'Credit')}</Row>`
    )
    .join('');

  const debtRows = snapshot.debts
    .map(
      (d) =>
        `<Row>${xmlCellString(d.createdAt.slice(0, 10))}${xmlCellString(
          d.customerName
        )}${xmlCellString(d.productName || '')}${xmlCellNumber(
          d.originalAmount ?? d.amount
        )}${xmlCellNumber(d.amount)}${xmlCellString(
          d.paid ? 'Reglee' : 'En cours'
        )}</Row>`
    )
    .join('');

  const stockRows = snapshot.products
    .map(
      (p) =>
        `<Row>${xmlCellString(p.name)}${xmlCellNumber(p.stock)}${xmlCellString(
          p.unit
        )}${xmlCellNumber(p.buyPrice)}${xmlCellNumber(p.sellPrice)}${xmlCellNumber(
          p.alertThreshold
        )}</Row>`
    )
    .join('');

  const expenseRows = snapshot.expenses
    .map(
      (e) =>
        `<Row>${xmlCellString(e.date.slice(0, 10))}${xmlCellString(
          e.category
        )}${xmlCellString(e.label)}${xmlCellNumber(e.amount)}</Row>`
    )
    .join('');

  return `<?xml version="1.0" encoding="UTF-8"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
 <DocumentProperties xmlns="urn:schemas-microsoft-com:office:office">
  <Title>Rapport ${escapeXml(shopName)}</Title>
  <Author>Zando</Author>
 </DocumentProperties>
 <Worksheet ss:Name="Ventes">
  <Table>
   <Row>${xmlCellString('Date')}${xmlCellString('Produit')}${xmlCellString('Quantite')}${xmlCellString('Prix unitaire FCFA')}${xmlCellString('Total FCFA')}${xmlCellString('Encaisse FCFA')}${xmlCellString('Client')}${xmlCellString('Statut')}</Row>
   ${salesRows}
  </Table>
 </Worksheet>
 <Worksheet ss:Name="Dettes">
  <Table>
   <Row>${xmlCellString('Date')}${xmlCellString('Client')}${xmlCellString('Articles')}${xmlCellString('Montant initial FCFA')}${xmlCellString('Reste du FCFA')}${xmlCellString('Statut')}</Row>
   ${debtRows}
  </Table>
 </Worksheet>
 <Worksheet ss:Name="Stock">
  <Table>
   <Row>${xmlCellString('Produit')}${xmlCellString('Stock')}${xmlCellString('Unite')}${xmlCellString('Prix achat FCFA')}${xmlCellString('Prix vente FCFA')}${xmlCellString('Seuil alerte')}</Row>
   ${stockRows}
  </Table>
 </Worksheet>
 <Worksheet ss:Name="Depenses">
  <Table>
   <Row>${xmlCellString('Date')}${xmlCellString('Categorie')}${xmlCellString('Libelle')}${xmlCellString('Montant FCFA')}</Row>
   ${expenseRows}
  </Table>
 </Worksheet>
</Workbook>`;
}

/**
 * Strips accents & escapes PDF literal string characters so standard Helvetica Type1
 * renders cleanly on iOS, Android, macOS, and Windows PDF viewers.
 */
function toPdfSafeAscii(input: unknown): string {
  const normalized = String(input ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\u00A0|\u202F/g, ' ')
    .replace(/[^\x20-\x7E]/g, ' ');
  return normalized.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
}

function truncateLine(input: string, maxLen: number): string {
  return input.length > maxLen ? `${input.slice(0, maxLen - 1)}.` : input;
}

/**
 * Generates a real valid binary PDF (%PDF-1.4) report containing shop KPIs,
 * recent sales, unpaid debts, and low/current stock. Zero external deps, 100% offline.
 */
export function buildShopReportPdfBytes(
  snapshot: ShopDataSnapshot,
  now: Date = new Date()
): Uint8Array {
  const shopName = snapshot.settings.shopName || 'Boutique Zando';
  const city = snapshot.settings.city || 'Niamey';
  const dateStr = now.toISOString().slice(0, 10);

  const unpaid = aggregateUnpaidDebts(snapshot.debts);
  const weekly = computeWeeklyProfitSeries(
    snapshot.sales,
    snapshot.expenses,
    snapshot.products,
    now
  );
  const totalSalesAll = snapshot.sales.reduce((sum, s) => sum + (s.total || 0), 0);

  const lines: Array<{ text: string; size: number; bold?: boolean }> = [
    { text: `ZANDO - RAPPORT DE BOUTIQUE`, size: 16, bold: true },
    { text: `${shopName} (${city}) - Export du ${dateStr}`, size: 10 },
    { text: '--------------------------------------------------------------------------', size: 9 },
    { text: 'RESUME SUR 7 JOURS', size: 12, bold: true },
    { text: `Total ventes (historique): ${formatFCFA(totalSalesAll, 'FCFA')}`, size: 10 },
    { text: `Marge 7 jours: ${formatFCFA(weekly.weekMargin, 'FCFA')}`, size: 10 },
    { text: `Depenses 7 jours: ${formatFCFA(weekly.weekExpenses, 'FCFA')}`, size: 10 },
    { text: `Benefice net 7 jours: ${formatFCFA(weekly.weekProfit, 'FCFA')}`, size: 10, bold: true },
    { text: `Credits clients en cours: ${formatFCFA(unpaid.total, 'FCFA')}`, size: 10 },
    { text: ' ', size: 8 },
    { text: `DERNIERES VENTES (${Math.min(snapshot.sales.length, 20)} / ${snapshot.sales.length})`, size: 12, bold: true },
  ];

  const recentSales = snapshot.sales.slice(0, 20);
  if (recentSales.length === 0) {
    lines.push({ text: 'Aucune vente enregistree.', size: 9 });
  } else {
    for (const s of recentSales) {
      const label = truncateLine(
        `${s.date.slice(0, 10)} | ${s.quantity}x ${s.productName} | ${formatFCFA(
          s.total,
          'F'
        )} | ${s.paid ? 'Paye' : `Credit (${s.customerName || 'Client'})`}`,
        84
      );
      lines.push({ text: label, size: 9 });
    }
  }

  lines.push({ text: ' ', size: 8 });
  lines.push({
    text: `DETTES CLIENTS OUVERTES (${unpaid.groups.length})`,
    size: 12,
    bold: true,
  });
  if (unpaid.groups.length === 0) {
    lines.push({ text: 'Aucune dette ouverte.', size: 9 });
  } else {
    for (const g of unpaid.groups.slice(0, 15)) {
      lines.push({
        text: truncateLine(
          `${g.customerName} : ${formatFCFA(g.totalAmount, 'FCFA')}`,
          84
        ),
        size: 9,
      });
    }
  }

  lines.push({ text: ' ', size: 8 });
  lines.push({
    text: `STOCK ACTUEL (${Math.min(snapshot.products.length, 20)} / ${snapshot.products.length})`,
    size: 12,
    bold: true,
  });
  if (snapshot.products.length === 0) {
    lines.push({ text: 'Aucun produit en stock.', size: 9 });
  } else {
    for (const p of snapshot.products.slice(0, 20)) {
      lines.push({
        text: truncateLine(
          `${p.name} : ${p.stock} ${p.unit} (achat ${formatFCFA(
            p.buyPrice,
            'F'
          )} / vente ${formatFCFA(p.sellPrice, 'F')})`,
          84
        ),
        size: 9,
      });
    }
  }

  // Paginate cleanly (max ~46 lines per A4 page)
  const pageChunks: Array<typeof lines> = [];
  let currentPage: typeof lines = [];
  let y = 795;
  for (const line of lines) {
    const step = line.size + 5;
    if (y - step < 48) {
      pageChunks.push(currentPage);
      currentPage = [];
      y = 795;
    }
    currentPage.push(line);
    y -= step;
  }
  if (currentPage.length > 0) pageChunks.push(currentPage);

  // Build PDF objects
  // 1: Catalog, 2: Pages, 3: Helvetica, 4: Helvetica-Bold, then pairs of (Page, Content)
  const objects: string[] = [];
  objects.push('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');

  const pageObjectIds: number[] = [];
  for (let i = 0; i < pageChunks.length; i += 1) {
    pageObjectIds.push(5 + i * 2);
  }

  objects.push(
    `2 0 obj\n<< /Type /Pages /Kids [${pageObjectIds
      .map((id) => `${id} 0 R`)
      .join(' ')}] /Count ${pageObjectIds.length} >>\nendobj\n`
  );
  objects.push('3 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n');
  objects.push(
    '4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>\nendobj\n'
  );

  for (let i = 0; i < pageChunks.length; i += 1) {
    const pageId = 5 + i * 2;
    const contentId = pageId + 1;
    let streamBody = 'BT\n';
    let posY = 795;
    for (const line of pageChunks[i]) {
      const font = line.bold ? '/F2' : '/F1';
      streamBody += `${font} ${line.size} Tf\n1 0 0 1 42 ${posY} Tm\n(${toPdfSafeAscii(
        line.text
      )}) Tj\n`;
      posY -= line.size + 5;
    }
    streamBody += `ET\n`;

    objects.push(
      `${pageId} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentId} 0 R >>\nendobj\n`
    );
    objects.push(
      `${contentId} 0 obj\n<< /Length ${streamBody.length} >>\nstream\n${streamBody}endstream\nendobj\n`
    );
  }

  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [0];
  for (const obj of objects) {
    offsets.push(pdf.length);
    pdf += obj;
  }

  const xrefOffset = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += '0000000000 65535 f \n';
  for (let i = 1; i <= objects.length; i += 1) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;

  return new TextEncoder().encode(pdf);
}
