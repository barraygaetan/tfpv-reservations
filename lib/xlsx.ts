import 'server-only';
import ExcelJS from 'exceljs';

export type Cell = string | number | null;

/** Classeur d'une feuille : en-tête en gras, filtre automatique, volets figés. */
export async function classeur(feuille: string, entete: string[], lignes: Cell[][], largeurs?: number[]): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Réservations TFPV';
  const ws = wb.addWorksheet(feuille.slice(0, 31));
  ws.addRow(entete).font = { bold: true };
  lignes.forEach((l) => ws.addRow(l));
  ws.views = [{ state: 'frozen', ySplit: 1 }];
  if (lignes.length) ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: entete.length } };
  entete.forEach((h, i) => {
    ws.getColumn(i + 1).width = largeurs?.[i] ?? Math.min(60, Math.max(10, h.length + 2, ...lignes.slice(0, 200).map((l) => String(l[i] ?? '').length + 2)));
  });
  return Buffer.from(await wb.xlsx.writeBuffer());
}

export function reponseXlsx(buf: Buffer, nom: string): Response {
  return new Response(new Uint8Array(buf), {
    headers: {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="${nom}"`,
      'Cache-Control': 'no-store'
    }
  });
}
