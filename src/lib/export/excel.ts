import ExcelJS from 'exceljs';
import type { Locale, TeamSettings } from '@/types/database';
import { formatDateTime } from '@/lib/utils';

/**
 * Guards against Excel formula injection in exported user-supplied text.
 */
export function safeExcelCell(value: string | number | null | undefined): string | number {
  if (value === null || value === undefined) return '—';
  if (typeof value === 'number') return value;
  const str = String(value);
  if (/^[=+\-@\t\r]/.test(str)) {
    return `'${str}`;
  }
  return str;
}

export interface ExcelColumn {
  header: string;
  key: string;
  width: number;
  align?: 'left' | 'center' | 'right';
}

export interface ExcelReportConfig {
  sheetName: string;
  title: string;
  subtitle?: string;
  locale: Locale;
  settings: Pick<TeamSettings, 'team_name' | 'team_name_ar' | 'logo_url'>;
  meta?: Array<{ label: string; value: string | number }>;
  columns: ExcelColumn[];
  rows: Array<Record<string, string | number | null | undefined>>;
}

async function tryFetchRasterLogo(
  logoUrl: string | null | undefined
): Promise<{ base64: string; extension: 'png' | 'jpeg' } | null> {
  if (!logoUrl || !logoUrl.startsWith('http')) return null;
  try {
    const res = await fetch(logoUrl, { signal: AbortSignal.timeout(4000) });
    if (!res.ok) return null;
    const contentType = res.headers.get('content-type') || '';
    let extension: 'png' | 'jpeg' | null = null;
    if (contentType.includes('png')) extension = 'png';
    else if (contentType.includes('jpeg') || contentType.includes('jpg'))
      extension = 'jpeg';
    if (!extension) return null;
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length > 2 * 1024 * 1024) return null;
    return { base64: `data:image/${extension};base64,${buf.toString('base64')}`, extension };
  } catch {
    return null;
  }
}

export async function buildStyledExcelReport(
  config: ExcelReportConfig
): Promise<Uint8Array> {
  const isRtl = config.locale === 'ar';
  const workbook = new ExcelJS.Workbook();
  workbook.creator = `${config.settings.team_name} (${config.settings.team_name_ar})`;
  workbook.created = new Date();

  const cleanSheetName = config.sheetName.replace(/[\\/*?:[\]]/g, ' ').slice(0, 31) || 'Report';
  const ws = workbook.addWorksheet(cleanSheetName, {
    pageSetup: {
      paperSize: 9, // A4
      orientation: config.columns.length > 6 ? 'landscape' : 'portrait',
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
    },
  });

  const colCount = Math.max(config.columns.length, 4);
  const lastColLetter = ws.getColumn(colCount).letter;

  // Set column widths upfront
  config.columns.forEach((col, idx) => {
    ws.getColumn(idx + 1).width = col.width;
  });

  // Brand banner row
  ws.mergeCells(`A1:${lastColLetter}1`);
  const brandCell = ws.getCell('A1');
  brandCell.value = `${config.settings.team_name_ar} — ${config.settings.team_name}`;
  brandCell.font = { name: 'Arial', size: 15, bold: true, color: { argb: 'FFFFFFFF' } };
  brandCell.fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FF12264F' },
  };
  brandCell.alignment = {
    horizontal: isRtl ? 'right' : 'left',
    vertical: 'middle',
    indent: 1,
  };
  ws.getRow(1).height = 34;

  // Optional embedded logo on the opposite edge
  const logo = await tryFetchRasterLogo(config.settings.logo_url);
  if (logo) {
    const imgId = workbook.addImage({
      base64: logo.base64,
      extension: logo.extension,
    });
    ws.addImage(imgId, {
      tl: { col: isRtl ? 0.15 : colCount - 0.85, row: 0.15 },
      ext: { width: 32, height: 32 },
    });
  }

  // Title row
  ws.mergeCells(`A2:${lastColLetter}2`);
  const titleCell = ws.getCell('A2');
  titleCell.value = safeExcelCell(config.title);
  titleCell.font = { name: 'Arial', size: 13, bold: true, color: { argb: 'FF0F172A' } };
  titleCell.fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FFEFF6FF' },
  };
  titleCell.alignment = {
    horizontal: isRtl ? 'right' : 'left',
    vertical: 'middle',
    indent: 1,
  };
  ws.getRow(2).height = 26;

  // Subtitle + generation date
  ws.mergeCells(`A3:${lastColLetter}3`);
  const generatedLabel = isRtl ? 'تاريخ الإصدار' : 'Generated';
  const subParts = [
    config.subtitle,
    `${generatedLabel}: ${formatDateTime(new Date(), config.locale)}`,
  ].filter(Boolean);
  const subCell = ws.getCell('A3');
  subCell.value = safeExcelCell(subParts.join('  |  '));
  subCell.font = { name: 'Arial', size: 10, color: { argb: 'FF475569' } };
  subCell.alignment = {
    horizontal: isRtl ? 'right' : 'left',
    vertical: 'middle',
    indent: 1,
  };
  ws.getRow(3).height = 20;

  let currentRow = 4;

  // Metadata / stats rows
  if (config.meta && config.meta.length > 0) {
    currentRow += 1;
    const perRow = Math.min(4, Math.max(1, Math.floor(colCount / 2)));
    for (let i = 0; i < config.meta.length; i += perRow) {
      const slice = config.meta.slice(i, i + perRow);
      slice.forEach((item, idx) => {
        const labelCell = ws.getCell(currentRow, idx * 2 + 1);
        const valCell = ws.getCell(currentRow, idx * 2 + 2);
        labelCell.value = safeExcelCell(item.label);
        labelCell.font = { name: 'Arial', size: 10, bold: true, color: { argb: 'FF1E3A8A' } };
        labelCell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: 'FFF1F5F9' },
        };
        labelCell.alignment = { horizontal: isRtl ? 'right' : 'left', vertical: 'middle' };

        valCell.value = safeExcelCell(item.value);
        valCell.font = { name: 'Arial', size: 10, color: { argb: 'FF0F172A' } };
        valCell.alignment = { horizontal: isRtl ? 'right' : 'left', vertical: 'middle' };

        [labelCell, valCell].forEach((c) => {
          c.border = {
            top: { style: 'thin', color: { argb: 'FFE2E8F0' } },
            bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } },
            left: { style: 'thin', color: { argb: 'FFE2E8F0' } },
            right: { style: 'thin', color: { argb: 'FFE2E8F0' } },
          };
        });
      });
      ws.getRow(currentRow).height = 21;
      currentRow += 1;
    }
  }

  currentRow += 1;
  const headerRowIdx = currentRow;

  // Table header
  const headerRow = ws.getRow(headerRowIdx);
  config.columns.forEach((col, idx) => {
    const cell = headerRow.getCell(idx + 1);
    cell.value = col.header;
    cell.font = { name: 'Arial', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FF1D4ED8' },
    };
    cell.alignment = {
      horizontal: col.align || (isRtl ? 'right' : 'left'),
      vertical: 'middle',
      wrapText: true,
    };
    cell.border = {
      top: { style: 'thin', color: { argb: 'FF1E40AF' } },
      bottom: { style: 'medium', color: { argb: 'FF12264F' } },
      left: { style: 'thin', color: { argb: 'FF2563EB' } },
      right: { style: 'thin', color: { argb: 'FF2563EB' } },
    };
  });
  headerRow.height = 24;

  // Data rows
  config.rows.forEach((rowData, rIdx) => {
    const row = ws.getRow(headerRowIdx + 1 + rIdx);
    const isEven = rIdx % 2 === 1;
    config.columns.forEach((col, cIdx) => {
      const cell = row.getCell(cIdx + 1);
      cell.value = safeExcelCell(rowData[col.key]);
      cell.font = { name: 'Arial', size: 10, color: { argb: 'FF0F172A' } };
      if (isEven) {
        cell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: 'FFF8FAFC' },
        };
      }
      cell.alignment = {
        horizontal: col.align || (isRtl ? 'right' : 'left'),
        vertical: 'middle',
        wrapText: true,
      };
      cell.border = {
        top: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        left: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        right: { style: 'thin', color: { argb: 'FFE2E8F0' } },
      };
    });
    row.height = 20;
  });

  ws.views = [
    {
      rightToLeft: isRtl,
      state: 'frozen',
      ySplit: headerRowIdx,
    },
  ];

  ws.autoFilter = {
    from: { row: headerRowIdx, column: 1 },
    to: { row: headerRowIdx, column: config.columns.length },
  };

  const buffer = await workbook.xlsx.writeBuffer();
  return new Uint8Array(buffer as ArrayBuffer);
}
