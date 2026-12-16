'use client';

import { escapeHtml, formatDate, formatDateTime } from '@/lib/utils';
import type { Locale, TeamSettings } from '@/types/database';

export interface PdfTableColumn {
  header: string;
  key: string;
  align?: 'left' | 'center' | 'right';
  width?: string;
}

export interface PdfReportOptions {
  filename: string;
  title: string;
  subtitle?: string;
  locale: Locale;
  settings: Pick<TeamSettings, 'team_name' | 'team_name_ar' | 'logo_url'>;
  stats?: Array<{ label: string; value: string | number }>;
  columns: PdfTableColumn[];
  rows: Array<Record<string, string | number | null | undefined>>;
}

export interface PdfQrPosterOptions {
  filename: string;
  locale: Locale;
  settings: Pick<TeamSettings, 'team_name' | 'team_name_ar' | 'logo_url'>;
  sessionTitle: string;
  activityName: string;
  sessionDate: string;
  location?: string | null;
  timeRange?: string;
  qrMode: 'fixed' | 'dynamic';
  qrDataUrl: string;
  scanUrl: string;
}

async function resolveLogoForCanvas(logoUrl: string | null | undefined): Promise<string> {
  const target = logoUrl || '/brand/hu-one-logo.svg';
  try {
    const res = await fetch(target, { mode: 'cors' });
    if (!res.ok) return '/brand/hu-one-logo.svg';
    const blob = await res.blob();
    return await new Promise<string>((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () =>
        resolve(typeof reader.result === 'string' ? reader.result : '/brand/hu-one-logo.svg');
      reader.readAsDataURL(blob);
    });
  } catch {
    return '/brand/hu-one-logo.svg';
  }
}

async function renderHtmlPagesToPdf(
  pageHtmlList: string[],
  filename: string
): Promise<void> {
  const [{ default: html2canvas }, { jsPDF }] = await Promise.all([
    import('html2canvas-pro'),
    import('jspdf'),
  ]);

  if (document.fonts?.ready) {
    await document.fonts.ready;
  }

  const pdf = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  const container = document.createElement('div');
  container.style.position = 'fixed';
  container.style.left = '-10000px';
  container.style.top = '0';
  container.style.width = '794px'; // A4 at 96 DPI
  container.style.background = '#ffffff';
  container.style.zIndex = '-1';
  document.body.appendChild(container);

  try {
    for (let i = 0; i < pageHtmlList.length; i++) {
      container.innerHTML = pageHtmlList[i];
      const pageEl = container.firstElementChild as HTMLElement;
      // Wait for embedded images (logo / QR) to decode
      const imgs = Array.from(pageEl.querySelectorAll('img'));
      await Promise.all(
        imgs.map((img) =>
          img.complete
            ? Promise.resolve()
            : new Promise((res) => {
                img.onload = res;
                img.onerror = res;
              })
        )
      );

      const canvas = await html2canvas(pageEl, {
        scale: 2,
        useCORS: true,
        backgroundColor: '#ffffff',
        logging: false,
      });

      const imgData = canvas.toDataURL('image/png');
      if (i > 0) pdf.addPage('a4', 'portrait');
      pdf.addImage(imgData, 'PNG', 0, 0, 210, 297, undefined, 'FAST');
    }

    pdf.save(filename);
  } finally {
    document.body.removeChild(container);
  }
}

function buildHeaderHtml(
  logoSrc: string,
  settings: Pick<TeamSettings, 'team_name' | 'team_name_ar'>,
  title: string,
  subtitle: string | undefined,
  locale: Locale
) {
  const isAr = locale === 'ar';
  return `
    <div style="display:flex;align-items:center;justify-content:space-between;background:#12264F;color:#FFFFFF;padding:18px 24px;border-radius:10px;margin-bottom:18px;">
      <div style="display:flex;align-items:center;gap:14px;">
        <img src="${logoSrc}" alt="logo" style="width:48px;height:48px;border-radius:10px;background:#FFFFFF;object-fit:contain;padding:3px;" />
        <div>
          <div style="font-size:18px;font-weight:700;line-height:1.25;">${escapeHtml(settings.team_name_ar)}</div>
          <div dir="ltr" style="font-size:12px;font-weight:600;color:#BFDBFE;letter-spacing:1px;text-align:${isAr ? 'right' : 'left'};">${escapeHtml(settings.team_name)}</div>
        </div>
      </div>
      <div style="text-align:${isAr ? 'left' : 'right'};">
        <div style="font-size:15px;font-weight:700;">${escapeHtml(title)}</div>
        ${subtitle ? `<div style="font-size:11px;color:#DBEAFE;margin-top:3px;">${escapeHtml(subtitle)}</div>` : ''}
      </div>
    </div>
  `;
}

/**
 * Generates a crisp, multi-page A4 Arabic/English PDF report using the browser's
 * native HarfBuzz text shaping so Arabic ligatures & RTL alignment are exact.
 */
export async function downloadTablePdf(options: PdfReportOptions): Promise<void> {
  const { locale, settings, title, subtitle, stats, columns, rows, filename } = options;
  const isAr = locale === 'ar';
  const dir = isAr ? 'rtl' : 'ltr';
  const fontFamily = isAr
    ? "'IBM Plex Sans Arabic', 'Segoe UI', Tahoma, sans-serif"
    : "'Inter', 'IBM Plex Sans Arabic', 'Segoe UI', sans-serif";
  const logoSrc = await resolveLogoForCanvas(settings.logo_url);
  const generatedText = `${isAr ? 'تاريخ الإصدار' : 'Generated'}: ${formatDateTime(new Date(), locale)}`;

  const ROWS_FIRST_PAGE = stats && stats.length > 0 ? 20 : 25;
  const ROWS_NEXT_PAGE = 28;
  const chunks: Array<typeof rows> = [];

  if (rows.length === 0) {
    chunks.push([]);
  } else {
    chunks.push(rows.slice(0, ROWS_FIRST_PAGE));
    for (let i = ROWS_FIRST_PAGE; i < rows.length; i += ROWS_NEXT_PAGE) {
      chunks.push(rows.slice(i, i + ROWS_NEXT_PAGE));
    }
  }

  const totalPages = chunks.length;

  const statsHtml =
    stats && stats.length > 0
      ? `
      <div style="display:grid;grid-template-columns:repeat(${Math.min(4, stats.length)},1fr);gap:10px;margin-bottom:16px;">
        ${stats
          .map(
            (s) => `
          <div style="border:1px solid #E2E8F0;background:#F8FAFC;border-radius:8px;padding:10px 12px;">
            <div style="font-size:10px;color:#64748B;font-weight:600;">${escapeHtml(s.label)}</div>
            <div style="font-size:15px;color:#0F172A;font-weight:700;margin-top:3px;">${escapeHtml(String(s.value))}</div>
          </div>
        `
          )
          .join('')}
      </div>
    `
      : '';

  const pages = chunks.map((chunk, pageIdx) => {
    const startIndex =
      pageIdx === 0 ? 0 : ROWS_FIRST_PAGE + (pageIdx - 1) * ROWS_NEXT_PAGE;
    const thHtml = columns
      .map(
        (c) => `
        <th style="padding:8px 9px;background:#1D4ED8;color:#FFFFFF;font-size:11px;font-weight:700;text-align:${c.align || (isAr ? 'right' : 'left')};border:1px solid #1E40AF;${c.width ? `width:${c.width};` : ''}">
          ${escapeHtml(c.header)}
        </th>
      `
      )
      .join('');

    const tbodyHtml =
      chunk.length === 0
        ? `<tr><td colspan="${columns.length}" style="padding:28px;text-align:center;color:#64748B;font-size:12px;border:1px solid #E2E8F0;">${isAr ? 'لا توجد سجلات' : 'No records'}</td></tr>`
        : chunk
            .map((row, rIdx) => {
              const bg = rIdx % 2 === 1 ? '#F8FAFC' : '#FFFFFF';
              const tds = columns
                .map((c) => {
                  const raw = c.key === '__idx' ? startIndex + rIdx + 1 : row[c.key];
                  return `
                  <td style="padding:7px 9px;font-size:10.5px;color:#0F172A;text-align:${c.align || (isAr ? 'right' : 'left')};border:1px solid #E2E8F0;background:${bg};word-break:break-word;">
                    ${escapeHtml(raw === null || raw === undefined || raw === '' ? '—' : String(raw))}
                  </td>
                `;
                })
                .join('');
              return `<tr>${tds}</tr>`;
            })
            .join('');

    return `
      <div dir="${dir}" style="width:794px;height:1123px;padding:34px;box-sizing:border-box;background:#FFFFFF;font-family:${fontFamily};display:flex;flex-direction:column;justify-content:space-between;color:#0F172A;">
        <div>
          ${buildHeaderHtml(logoSrc, settings, title, subtitle, locale)}
          ${pageIdx === 0 ? statsHtml : ''}
          <table style="width:100%;border-collapse:collapse;">
            <thead><tr>${thHtml}</tr></thead>
            <tbody>${tbodyHtml}</tbody>
          </table>
        </div>
        <div style="display:flex;justify-content:space-between;align-items:center;border-top:1px solid #E2E8F0;padding-top:10px;font-size:10px;color:#64748B;">
          <span>${escapeHtml(generatedText)}</span>
          <span>${escapeHtml(settings.team_name_ar)} (${escapeHtml(settings.team_name)})</span>
          <span>${isAr ? `صفحة ${pageIdx + 1} من ${totalPages}` : `Page ${pageIdx + 1} of ${totalPages}`}</span>
        </div>
      </div>
    `;
  });

  await renderHtmlPagesToPdf(pages, filename);
}

/**
 * Generates a print-ready A4 QR attendance poster PDF with H.U ONE branding,
 * session metadata, high-resolution QR code, and bilingual scanning instructions.
 */
export async function downloadQrPosterPdf(
  options: PdfQrPosterOptions
): Promise<void> {
  const { locale, settings, qrDataUrl } = options;
  const isAr = locale === 'ar';
  const dir = isAr ? 'rtl' : 'ltr';
  const fontFamily = isAr
    ? "'IBM Plex Sans Arabic', 'Segoe UI', Tahoma, sans-serif"
    : "'Inter', 'IBM Plex Sans Arabic', 'Segoe UI', sans-serif";
  const logoSrc = await resolveLogoForCanvas(settings.logo_url);

  const steps = isAr
    ? [
        'افتح كاميرا الهاتف أو تطبيق Google Lens أو الماسح الداخلي من لوحة العضو.',
        'وجّه الكاميرا نحو رمز QR الظاهر في منتصف هذه الصفحة.',
        'افتح الرابط، وفي حال لم تكن مسجلاً للدخول سجل دخولك بحسابك الخاص وسيُعاد توجيهك تلقائياً.',
        'ستظهر رسالة تأكيد فور توثيق حضورك في الجلسة.',
      ]
    : [
        'Open your phone camera, Google Lens, or the in-app QR scanner from your dashboard.',
        'Point the camera at the QR code centered on this sheet.',
        'Open the link. If prompted, sign in with your member account and you will return automatically.',
        'Wait for the confirmation message indicating your attendance is recorded.',
      ];

  const html = `
    <div dir="${dir}" style="width:794px;height:1123px;padding:42px;box-sizing:border-box;background:#FFFFFF;font-family:${fontFamily};display:flex;flex-direction:column;justify-content:space-between;color:#0F172A;">
      <div>
        <div style="display:flex;align-items:center;justify-content:space-between;background:#12264F;color:#FFFFFF;padding:24px 28px;border-radius:14px;">
          <div style="display:flex;align-items:center;gap:16px;">
            <img src="${logoSrc}" alt="logo" style="width:62px;height:62px;border-radius:12px;background:#FFFFFF;object-fit:contain;padding:4px;" />
            <div>
              <div style="font-size:24px;font-weight:700;">${escapeHtml(settings.team_name_ar)}</div>
              <div dir="ltr" style="font-size:14px;font-weight:600;color:#BFDBFE;letter-spacing:1.5px;text-align:${isAr ? 'right' : 'left'};">${escapeHtml(settings.team_name)}</div>
            </div>
          </div>
          <div style="background:#1D4ED8;padding:8px 16px;border-radius:999px;font-size:12px;font-weight:700;">
            ${isAr ? 'تسجيل الحضور الإلكتروني' : 'QR Attendance Check-In'}
          </div>
        </div>

        <div style="text-align:center;margin-top:34px;">
          <div style="font-size:14px;font-weight:600;color:#1D4ED8;margin-bottom:6px;">
            ${escapeHtml(options.activityName)}
          </div>
          <h1 style="font-size:28px;font-weight:700;color:#0F172A;margin:0;line-height:1.3;">
            ${escapeHtml(options.sessionTitle)}
          </h1>
          <div style="display:inline-flex;gap:18px;margin-top:16px;padding:10px 22px;background:#F1F5F9;border-radius:10px;font-size:13px;color:#334155;font-weight:600;">
            <span>${isAr ? 'التاريخ:' : 'Date:'} ${escapeHtml(formatDate(options.sessionDate, locale))}</span>
            ${options.timeRange ? `<span>| &nbsp;${escapeHtml(options.timeRange)}</span>` : ''}
            ${options.location ? `<span>| &nbsp;${escapeHtml(options.location)}</span>` : ''}
          </div>
        </div>

        <div style="margin:36px auto 0;width:390px;padding:24px;border:3px solid #12264F;border-radius:20px;background:#FFFFFF;text-align:center;">
          <img src="${qrDataUrl}" alt="Attendance QR Code" style="width:340px;height:340px;display:block;margin:0 auto;" />
          <div style="margin-top:12px;font-size:12px;font-weight:600;color:#1E40AF;">
            ${isAr ? 'امسح الرمز لتسجيل حضورك' : 'Scan to record your attendance'}
          </div>
        </div>

        <div style="margin-top:36px;border:1px solid #CBD5E1;background:#F8FAFC;border-radius:12px;padding:20px 24px;">
          <div style="font-size:14px;font-weight:700;color:#12264F;margin-bottom:10px;">
            ${isAr ? 'تعليمات المسح:' : 'Scanning Instructions:'}
          </div>
          <ol style="margin:0;padding-${isAr ? 'right' : 'left'}:20px;font-size:12.5px;color:#334155;line-height:1.9;">
            ${steps.map((s) => `<li>${escapeHtml(s)}</li>`).join('')}
          </ol>
        </div>
      </div>

      <div style="display:flex;justify-content:space-between;align-items:center;border-top:1px solid #E2E8F0;padding-top:12px;font-size:10px;color:#64748B;">
        <span>${escapeHtml(settings.team_name_ar)} — ${escapeHtml(settings.team_name)}</span>
        <span>${options.qrMode === 'fixed' ? (isAr ? 'رمز QR ثابت' : 'Fixed QR') : isAr ? 'رمز QR مؤقت' : 'Dynamic QR'}</span>
        <span>${isAr ? 'أُصدر في' : 'Issued'}: ${escapeHtml(formatDateTime(new Date(), locale))}</span>
      </div>
    </div>
  `;

  await renderHtmlPagesToPdf([html], options.filename);
}
