import { requirePageAuth } from '@/lib/auth/session';
import { QrScannerClient } from './QrScannerClient';

export const dynamic = 'force-dynamic';

export default async function ScannerPage() {
  await requirePageAuth();
  return <QrScannerClient />;
}
