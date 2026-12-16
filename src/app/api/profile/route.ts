import { NextResponse } from 'next/server';
import { getAuthContext } from '@/lib/auth/session';
import { createClient } from '@/lib/supabase/server';
import { updateOwnProfileSchema } from '@/lib/validation/schemas';
import { signAvatarUrls } from '@/lib/storage/avatars';
import { writeAuditLog } from '@/lib/audit';
import { getClientIp } from '@/lib/utils';

export async function GET() {
  const ctx = await getAuthContext();
  if (!ctx) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const signed = ctx.profile.avatar_url
    ? await signAvatarUrls([ctx.profile.avatar_url])
    : {};

  return NextResponse.json({
    profile: {
      ...ctx.profile,
      avatar_signed_url: ctx.profile.avatar_url
        ? signed[ctx.profile.avatar_url] ?? null
        : null,
    },
  });
}

export async function PATCH(request: Request) {
  const ctx = await getAuthContext();
  if (!ctx) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (ctx.profile.membership_status !== 'active') {
    return NextResponse.json({ error: 'Account inactive' }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload' }, { status: 400 });
  }

  const parsed = updateOwnProfileSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Validation failed', details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  // Strictly update ONLY permitted self-service fields using the user's RLS-bound client
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('profiles')
    .update({
      full_name: parsed.data.full_name,
      phone: parsed.data.phone,
      department: parsed.data.department,
      avatar_url: parsed.data.avatar_url,
    })
    .eq('id', ctx.profile.id)
    .select('*')
    .single();

  if (error || !data) {
    return NextResponse.json(
      { error: error?.message || 'Failed to update profile' },
      { status: 400 }
    );
  }

  await writeAuditLog({
    actorId: ctx.profile.id,
    action: 'profile.updated_self',
    entityType: 'profile',
    entityId: ctx.profile.id,
    ipAddress: getClientIp(request.headers),
  });

  return NextResponse.json({ profile: data });
}
