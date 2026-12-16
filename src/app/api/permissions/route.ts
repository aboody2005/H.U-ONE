import { NextResponse } from 'next/server';
import { getAuthContext } from '@/lib/auth/session';
import { createAdminClient } from '@/lib/supabase/admin';
import {
  permissionFlagsSchema,
  supervisorOverrideSchema,
} from '@/lib/validation/schemas';
import { writeAuditLog } from '@/lib/audit';
import { getClientIp } from '@/lib/utils';

export async function GET() {
  const ctx = await getAuthContext();
  if (!ctx) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (ctx.profile.role !== 'admin') {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const admin = createAdminClient();
  const [{ data: defaults }, { data: supervisors }, { data: overrides }] =
    await Promise.all([
      admin
        .from('role_permissions')
        .select('*')
        .eq('role', 'supervisor')
        .maybeSingle(),
      admin
        .from('profiles')
        .select('id, full_name, email, membership_id, department, membership_status')
        .eq('role', 'supervisor')
        .order('full_name'),
      admin.from('supervisor_permissions').select('*'),
    ]);

  return NextResponse.json({
    defaults,
    supervisors: supervisors || [],
    overrides: overrides || [],
  });
}

export async function PUT(request: Request) {
  const ctx = await getAuthContext();
  if (!ctx) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (ctx.profile.role !== 'admin') {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  let body: { scope?: string; data?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload' }, { status: 400 });
  }

  const admin = createAdminClient();

  if (body.scope === 'default') {
    const parsed = permissionFlagsSchema.safeParse(body.data);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Validation failed', details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const { data, error } = await admin
      .from('role_permissions')
      .upsert({
        role: 'supervisor',
        ...parsed.data,
        updated_by: ctx.profile.id,
      })
      .select('*')
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    await writeAuditLog({
      actorId: ctx.profile.id,
      action: 'permissions.defaults_updated',
      entityType: 'role_permissions',
      entityId: 'supervisor',
      details: parsed.data,
      ipAddress: getClientIp(request.headers),
    });

    return NextResponse.json({ defaults: data });
  }

  if (body.scope === 'supervisor') {
    const parsed = supervisorOverrideSchema.safeParse(body.data);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Validation failed', details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const { supervisor_id, use_default, ...flags } = parsed.data;

    if (use_default) {
      const { error } = await admin
        .from('supervisor_permissions')
        .delete()
        .eq('supervisor_id', supervisor_id);
      if (error) return NextResponse.json({ error: error.message }, { status: 500 });

      await writeAuditLog({
        actorId: ctx.profile.id,
        action: 'permissions.override_removed',
        entityType: 'supervisor_permissions',
        entityId: supervisor_id,
        ipAddress: getClientIp(request.headers),
      });

      return NextResponse.json({ override: null });
    }

    const { data, error } = await admin
      .from('supervisor_permissions')
      .upsert({
        supervisor_id,
        ...flags,
        updated_by: ctx.profile.id,
      })
      .select('*')
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    await writeAuditLog({
      actorId: ctx.profile.id,
      action: 'permissions.override_updated',
      entityType: 'supervisor_permissions',
      entityId: supervisor_id,
      details: flags,
      ipAddress: getClientIp(request.headers),
    });

    return NextResponse.json({ override: data });
  }

  return NextResponse.json({ error: 'Invalid scope' }, { status: 400 });
}
