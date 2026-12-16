import { requirePageAuth } from '@/lib/auth/session';
import { PasswordUpdateCard } from '@/components/auth/PasswordUpdateCard';

export const dynamic = 'force-dynamic';

export default async function ChangePasswordPage() {
  await requirePageAuth({ allowPasswordChangePending: true });
  return <PasswordUpdateCard mode="must_change" />;
}
