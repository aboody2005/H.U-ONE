import Link from 'next/link';
import { BrandLogo } from '@/components/ui/BrandLogo';

export default function NotFound() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-slate-50 px-4 text-center">
      <BrandLogo size="md" />
      <p className="mt-8 font-mono text-sm font-bold text-brand-600">404</p>
      <h1 className="mt-2 text-2xl font-bold text-slate-900">
        الصفحة غير موجودة
      </h1>
      <p className="mt-2 max-w-md text-sm text-slate-600">
        تعذر العثور على الصفحة المطلوبة. ربما تم نقلها أو حذفها.
      </p>
      <div className="mt-6 flex items-center gap-3">
        <Link href="/" className="btn-primary">
          الرئيسية
        </Link>
        <Link href="/dashboard" className="btn-secondary">
          لوحة التحكم
        </Link>
      </div>
    </div>
  );
}
