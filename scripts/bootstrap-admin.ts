import fs from 'fs';
import path from 'path';
import { createClient } from '@supabase/supabase-js';

function loadEnvLocal() {
  const envPath = path.resolve(process.cwd(), '.env.local');
  if (!fs.existsSync(envPath)) return;
  const content = fs.readFileSync(envPath, 'utf8');
  for (const line of content.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIndex = trimmed.indexOf('=');
    if (eqIndex === -1) continue;
    const key = trimmed.slice(0, eqIndex).trim();
    let value = trimmed.slice(eqIndex + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (!process.env[key]) {
      process.env[key] = value;
    }
  }
}

async function main() {
  loadEnvLocal();

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const email = (process.env.INITIAL_ADMIN_EMAIL || '').trim().toLowerCase();
  const password = process.env.INITIAL_ADMIN_PASSWORD || '';
  const fullName = (process.env.INITIAL_ADMIN_NAME || 'مدير النظام – حدباء ون').trim();

  if (!url || !serviceKey) {
    console.error('Error: NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required.');
    process.exit(1);
  }
  if (!email || !password || password.length < 8) {
    console.error('Error: Set INITIAL_ADMIN_EMAIL and INITIAL_ADMIN_PASSWORD (min 8 chars) in .env.local.');
    process.exit(1);
  }

  const supabase = createClient(url, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  // Check if profile already exists
  const { data: existingProfile } = await supabase
    .from('profiles')
    .select('id, email, role, membership_id')
    .eq('email', email)
    .maybeSingle();

  if (existingProfile) {
    console.log(`Administrator account already exists: ${existingProfile.email} (${existingProfile.membership_id}, role=${existingProfile.role})`);
    if (existingProfile.role !== 'admin') {
      const { error } = await supabase
        .from('profiles')
        .update({ role: 'admin', membership_status: 'active' })
        .eq('id', existingProfile.id);
      if (error) throw error;
      console.log('Promoted existing profile to admin.');
    }
    return;
  }

  const { data: created, error: createError } = await supabase.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name: fullName },
  });

  if (createError || !created.user) {
    console.error('Failed to create auth user:', createError?.message);
    process.exit(1);
  }

  const { data: profile, error: profileError } = await supabase
    .from('profiles')
    .insert({
      id: created.user.id,
      full_name: fullName,
      email,
      membership_id: 'HU-0001',
      role: 'admin',
      membership_status: 'active',
      must_change_password: false,
      joined_at: new Date().toISOString().slice(0, 10),
    })
    .select('id, email, membership_id, role')
    .single();

  if (profileError) {
    await supabase.auth.admin.deleteUser(created.user.id);
    console.error('Failed to create profile (auth user rolled back):', profileError.message);
    process.exit(1);
  }

  await supabase.from('audit_logs').insert({
    actor_id: profile.id,
    action: 'system.admin_bootstrapped',
    entity_type: 'profile',
    entity_id: profile.id,
    details: { email: profile.email, membership_id: profile.membership_id },
  });

  console.log('Initial H.U ONE administrator created successfully:');
  console.log(`  Email:         ${profile.email}`);
  console.log(`  Membership ID: ${profile.membership_id}`);
  console.log(`  Role:          ${profile.role}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
