import type { NextRequest } from 'next/server';
import { updateSession } from '@/lib/supabase/middleware';

export async function middleware(request: NextRequest) {
  return updateSession(request);
}

export const config = {
  matcher: [
    /*
     * Match page routes only. Static assets, images, and /api/* handlers
     * (which each enforce getAuthContext() directly) are excluded to avoid
     * duplicate Supabase Auth round-trips.
     */
    '/((?!_next/static|_next/image|api/|favicon.ico|brand/|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)',
  ],
};
