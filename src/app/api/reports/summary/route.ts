import { NextResponse } from 'next/server';
import { getAuthContext, hasPermission } from '@/lib/auth/session';
import { getReportSummary } from '@/lib/reports/summary';

export async function GET(request: Request) {
  const ctx = await getAuthContext();
  if (!ctx) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (!hasPermission(ctx, 'can_view_reports')) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const { searchParams } = new URL(request.url);
  const summary = await getReportSummary(ctx, {
    from: searchParams.get('from') || '',
    to: searchParams.get('to') || '',
  });

  return NextResponse.json(summary);
}
