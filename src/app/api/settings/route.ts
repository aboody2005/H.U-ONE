import { NextResponse } from 'next/server';
import { revalidatePath, revalidateTag } from 'next/cache';
import { getAuthContext } from '@/lib/auth/session';
import { getTeamSettings } from '@/lib/data/public';
import { createAdminClient } from '@/lib/supabase/admin';
import { teamSettingsSchema } from '@/lib/validation/schemas';
import { writeAuditLog } from '@/lib/audit';
import { getClientIp } from '@/lib/utils';

export async function GET() {
  const settings = await getTeamSettings();
  return NextResponse.json({ settings });
}

export async function PATCH(request: Request) {
  const ctx = await getAuthContext();
  if (!ctx) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (ctx.profile.role !== 'admin') {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload' }, { status: 400 });
  }

  const parsed = teamSettingsSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Validation failed', details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const admin = createAdminClient();
  const { data, error } = await admin
    .from('team_settings')
    .update({
      ...parsed.data,
      updated_by: ctx.profile.id,
    })
    .eq('id', 1)
    .select('*')
    .single();

  if (error || !data) {
    return NextResponse.json(
      { error: error?.message || 'Failed to update settings' },
      { status: 500 }
    );
  }

  await writeAuditLog({
    actorId: ctx.profile.id,
    action: 'settings.updated',
    entityType: 'team_settings',
    entityId: '1',
    details: {
      team_name: data.team_name,
      team_name_ar: data.team_name_ar,
      has_logo: Boolean(data.logo_url),
    },
    ipAddress: getClientIp(request.headers),
  });

  revalidateTag('team-settings');
  revalidatePath('/', 'layout');
  return NextResponse.json({ settings: data });
}
