import crypto from 'crypto';
import { NextResponse } from 'next/server';
import { getAuthContext, hasPermission } from '@/lib/auth/session';
import { createAdminClient } from '@/lib/supabase/admin';
import { writeAuditLog } from '@/lib/audit';
import { getClientIp } from '@/lib/utils';

type AllowedBucket = 'team-assets' | 'announcements' | 'avatars';

const BUCKET_RULES: Record<
  AllowedBucket,
  { maxBytes: number; mimes: string[]; isPublic: boolean }
> = {
  'team-assets': {
    maxBytes: 2 * 1024 * 1024,
    mimes: ['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml'],
    isPublic: true,
  },
  announcements: {
    maxBytes: 5 * 1024 * 1024,
    mimes: ['image/png', 'image/jpeg', 'image/webp'],
    isPublic: true,
  },
  avatars: {
    maxBytes: 3 * 1024 * 1024,
    mimes: ['image/png', 'image/jpeg', 'image/webp'],
    isPublic: false,
  },
};

const MIME_TO_EXT: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
  'image/svg+xml': 'svg',
};

function matchesMagicBytes(buf: Buffer, mime: string): boolean {
  if (mime === 'image/png') {
    return buf.length >= 8 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
  }
  if (mime === 'image/jpeg') {
    return buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  }
  if (mime === 'image/webp') {
    return (
      buf.length >= 12 &&
      buf.toString('ascii', 0, 4) === 'RIFF' &&
      buf.toString('ascii', 8, 12) === 'WEBP'
    );
  }
  if (mime === 'image/svg+xml') {
    const head = buf.toString('utf8', 0, Math.min(buf.length, 4096)).toLowerCase();
    // Reject obvious SVG script injection payloads
    if (head.includes('<script') || head.includes('javascript:') || /\bon\w+\s*=/.test(head)) {
      return false;
    }
    return head.includes('<svg');
  }
  return false;
}

export async function POST(request: Request) {
  const ctx = await getAuthContext();
  if (!ctx) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (ctx.profile.membership_status !== 'active') {
    return NextResponse.json({ error: 'Account inactive' }, { status: 403 });
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json({ error: 'Invalid form data' }, { status: 400 });
  }

  const file = formData.get('file');
  const bucket = formData.get('bucket') as AllowedBucket | null;
  const targetUserId = (formData.get('targetUserId') as string | null)?.trim();

  if (!(file instanceof File) || !bucket || !(bucket in BUCKET_RULES)) {
    return NextResponse.json({ error: 'Invalid file or bucket' }, { status: 400 });
  }

  // Enforce RBAC per bucket
  if (bucket === 'team-assets' && ctx.profile.role !== 'admin') {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }
  if (
    bucket === 'announcements' &&
    !hasPermission(ctx, 'can_manage_announcements') &&
    !hasPermission(ctx, 'can_manage_activities')
  ) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }
  if (
    bucket === 'avatars' &&
    targetUserId &&
    targetUserId !== ctx.profile.id &&
    ctx.profile.role !== 'admin'
  ) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const rule = BUCKET_RULES[bucket];
  if (!rule.mimes.includes(file.type)) {
    return NextResponse.json(
      { error: `Unsupported file type. Allowed: ${rule.mimes.join(', ')}` },
      { status: 400 }
    );
  }
  if (file.size === 0 || file.size > rule.maxBytes) {
    return NextResponse.json(
      { error: `File size must be under ${Math.round(rule.maxBytes / (1024 * 1024))} MB.` },
      { status: 400 }
    );
  }

  const arrayBuffer = await file.arrayBuffer();
  const buffer = Buffer.from(arrayBuffer);
  if (!matchesMagicBytes(buffer, file.type)) {
    return NextResponse.json(
      { error: 'File contents do not match the declared image format.' },
      { status: 400 }
    );
  }

  const ext = MIME_TO_EXT[file.type];
  const uniqueName = `${Date.now()}-${crypto.randomBytes(8).toString('hex')}.${ext}`;
  const folder =
    bucket === 'avatars' ? targetUserId || ctx.profile.id : 'uploads';
  const storagePath = `${folder}/${uniqueName}`;

  const admin = createAdminClient();
  const { error: uploadError } = await admin.storage
    .from(bucket)
    .upload(storagePath, buffer, {
      contentType: file.type,
      cacheControl: '3600',
      upsert: false,
    });

  if (uploadError) {
    return NextResponse.json({ error: uploadError.message }, { status: 500 });
  }

  await writeAuditLog({
    actorId: ctx.profile.id,
    action: 'storage.uploaded',
    entityType: bucket,
    entityId: storagePath,
    details: { size: file.size, mime: file.type },
    ipAddress: getClientIp(request.headers),
  });

  if (rule.isPublic) {
    const { data: pub } = admin.storage.from(bucket).getPublicUrl(storagePath);
    return NextResponse.json({ url: pub.publicUrl, path: storagePath });
  }

  const { data: signed } = await admin.storage
    .from(bucket)
    .createSignedUrl(storagePath, 3600);

  return NextResponse.json({
    url: storagePath, // store relative path in profiles.avatar_url for private signing
    path: storagePath,
    signedUrl: signed?.signedUrl || '',
  });
}
