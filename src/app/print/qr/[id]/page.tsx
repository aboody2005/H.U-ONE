import QRCode from 'qrcode';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { hasPermission, requirePageAuth } from '@/lib/auth/session';
import { createAdminClient } from '@/lib/supabase/admin';
import { getTeamSettings } from '@/lib/data/public';
import { getActiveFixedToken, issueSessionToken } from '@/lib/attendance/service';
import { getServerLocale } from '@/lib/i18n/server';
import { formatDate, formatTime, getSiteUrl } from '@/lib/utils';
import { PrintToolbar } from '@/components/ui/PrintToolbar';

export const dynamic = 'force-dynamic';

export default async function PrintQrPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const [{ id }, ctx, settings, locale, hdrs] = await Promise.all([
    params,
    requirePageAuth(),
    getTeamSettings(),
    getServerLocale(),
    headers(),
  ]);

  if (!hasPermission(ctx, 'can_manage_attendance')) {
    redirect('/dashboard');
  }

  const admin = createAdminClient();
  const { data: session } = await admin
    .from('attendance_sessions')
    .select('*')
    .eq('id', id)
    .maybeSingle();

  if (!session) redirect('/dashboard/attendance');

  let issued =
    session.qr_mode === 'fixed'
      ? await getActiveFixedToken(session.id)
      : session.status !== 'closed'
        ? await issueSessionToken({
            sessionId: session.id,
            mode: 'dynamic',
            actorId: ctx.profile.id,
            refreshSeconds: session.qr_refresh_seconds,
          })
        : null;

  if (!issued && session.qr_mode === 'fixed') {
    issued = null;
  }

  const scanUrl = issued
    ? `${getSiteUrl(hdrs)}/attendance/scan/${issued.rawToken}`
    : null;
  const qrDataUrl = scanUrl
    ? await QRCode.toDataURL(scanUrl, {
        width: 720,
        margin: 2,
        errorCorrectionLevel: 'M',
        color: { dark: '#0B1933', light: '#FFFFFF' },
      })
    : null;

  const isAr = locale === 'ar';
  const steps = isAr
    ? [
        'افتح كاميرا الهاتف أو Google Lens أو الماسح الداخلي من لوحة العضو.',
        'وجّه الكاميرا نحو رمز QR الظاهر أدناه.',
        'افتح الرابط، وسجّل دخولك بحسابك عند الطلب ليتم إرجاعك وتسجيل حضورك تلقائياً.',
        'انتظر رسالة التأكيد التي تثبت توثيق حضورك.',
      ]
    : [
        'Open your phone camera, Google Lens, or the in-app QR scanner.',
        'Point your camera at the QR code below.',
        'Open the link and sign in if prompted — you will be returned automatically.',
        'Wait for the confirmation message confirming your attendance.',
      ];

  return (
    <div data-force-light="true" className="min-h-screen bg-slate-100 print:bg-white">
      <PrintToolbar backHref={`/dashboard/attendance/${id}`} />

      <div className="mx-auto my-8 max-w-[210mm] rounded-2xl bg-white p-10 shadow-lg print:my-0 print:max-w-none print:rounded-none print:p-2 print:shadow-none">
        {/* Header */}
        <div className="flex items-center justify-between rounded-xl bg-brand-900 px-7 py-6 text-white">
          <div className="flex items-center gap-4">
            <img
              src={settings.logo_url || '/brand/hu-one-logo.svg'}
              alt={settings.team_name}
              className="h-16 w-16 rounded-xl bg-white object-contain p-1"
            />
            <div>
              <h2 className="text-2xl font-bold">{settings.team_name_ar}</h2>
              <p className="font-latin text-sm font-semibold tracking-widest text-brand-200">
                <span dir="ltr" className="inline-block">
                  {settings.team_name}
                </span>
              </p>
            </div>
          </div>
          <span className="rounded-full bg-brand-600 px-4 py-1.5 text-xs font-bold">
            {isAr ? 'تسجيل الحضور الإلكتروني' : 'QR Attendance Check-In'}
          </span>
        </div>

        {/* Session Info */}
        <div className="mt-10 text-center">
          <p className="text-sm font-semibold text-brand-600">
            {session.activity_name}
          </p>
          <h1 className="mt-2 text-3xl font-bold text-slate-900">
            {session.title}
          </h1>
          <div className="mt-4 inline-flex flex-wrap items-center justify-center gap-4 rounded-xl bg-slate-100 px-6 py-2.5 text-sm font-medium text-slate-700">
            <span>{formatDate(session.session_date, locale)}</span>
            {(session.starts_at || session.ends_at) && (
              <>
                <span className="text-slate-400">|</span>
                <span>
                  {formatTime(session.starts_at, locale)} –{' '}
                  {formatTime(session.ends_at, locale)}
                </span>
              </>
            )}
            {session.location && (
              <>
                <span className="text-slate-400">|</span>
                <span>{session.location}</span>
              </>
            )}
          </div>
        </div>

        {/* QR Box */}
        <div className="mx-auto mt-10 flex w-fit flex-col items-center rounded-3xl border-4 border-brand-900 bg-white p-6">
          {qrDataUrl ? (
            <>
              <img src={qrDataUrl} alt="Attendance QR" className="h-80 w-80" />
              <p className="mt-3 text-sm font-semibold text-brand-800">
                {isAr ? 'امسح الرمز لتسجيل حضورك' : 'Scan to register attendance'}
              </p>
            </>
          ) : (
            <p className="p-16 text-sm text-slate-500">
              {isAr
                ? 'لا يوجد رمز QR نشط لهذه الجلسة.'
                : 'No active QR code for this session.'}
            </p>
          )}
        </div>

        {/* Instructions */}
        <div className="mt-10 rounded-xl border border-slate-200 bg-slate-50 p-6">
          <h3 className="text-sm font-bold text-brand-900">
            {isAr ? 'تعليمات التسجيل:' : 'Scanning Instructions:'}
          </h3>
          <ol className="mt-3 list-decimal space-y-2 ps-5 text-sm text-slate-700">
            {steps.map((step, i) => (
              <li key={i}>{step}</li>
            ))}
          </ol>
          {session.qr_mode === 'dynamic' && (
            <p className="mt-4 text-xs font-medium text-amber-800">
              {isAr
                ? 'ملاحظة: هذه الجلسة مضبوطة على الوضع الديناميكي؛ الرمز المطبوع تنتهي صلاحيته تلقائياً خلال ثوانٍ. للطباعة الدائمة استخدم الوضع الثابت.'
                : 'Note: This session uses Dynamic QR mode; printed codes expire rapidly. Switch to Fixed QR for printed posters.'}
            </p>
          )}
        </div>

        <footer className="mt-10 flex items-center justify-between border-t border-slate-200 pt-4 text-xs text-slate-500">
          <span>
            {settings.team_name_ar} — {settings.team_name}
          </span>
          <span>
            {session.qr_mode === 'fixed'
              ? isAr
                ? 'رمز QR ثابت'
                : 'Fixed QR'
              : isAr
                ? 'رمز QR ديناميكي'
                : 'Dynamic QR'}
          </span>
        </footer>
      </div>
    </div>
  );
}
