import { cache } from 'react';
import { unstable_cache } from 'next/cache';
import { createClient as createSupabaseClient, type SupabaseClient } from '@supabase/supabase-js';
import { isSupabaseConfigured } from '@/lib/supabase/env';
import { DEFAULT_TEAM_SETTINGS } from '@/lib/utils';
import type { Activity, Announcement, TeamSettings } from '@/types/database';

let publicAnonClient: SupabaseClient | null = null;

function getPublicAnonClient(): SupabaseClient {
  if (!publicAnonClient) {
    publicAnonClient = createSupabaseClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      { auth: { persistSession: false, autoRefreshToken: false } }
    );
  }
  return publicAnonClient;
}

/**
 * Throws on transient Supabase errors so `unstable_cache` NEVER caches a
 * fallback empty result; callers outside `unstable_cache` handle fallbacks.
 */
const fetchTeamSettingsCached = unstable_cache(
  async (): Promise<TeamSettings> => {
    const supabase = getPublicAnonClient();
    const { data, error } = await supabase
      .from('team_settings')
      .select('*')
      .eq('id', 1)
      .maybeSingle<TeamSettings>();

    if (error) throw new Error(error.message);
    if (!data) return DEFAULT_TEAM_SETTINGS;

    return {
      ...DEFAULT_TEAM_SETTINGS,
      ...data,
      objectives: Array.isArray(data.objectives)
        ? data.objectives
        : DEFAULT_TEAM_SETTINGS.objectives,
      homepage_config: {
        ...DEFAULT_TEAM_SETTINGS.homepage_config,
        ...(data.homepage_config || {}),
      },
      social_links: {
        ...DEFAULT_TEAM_SETTINGS.social_links,
        ...(data.social_links || {}),
      },
      contact_information: {
        ...DEFAULT_TEAM_SETTINGS.contact_information,
        ...(data.contact_information || {}),
      },
    };
  },
  ['public-team-settings-v1'],
  { revalidate: 120, tags: ['team-settings'] }
);

export const getTeamSettings = cache(async (): Promise<TeamSettings> => {
  if (!isSupabaseConfigured()) return DEFAULT_TEAM_SETTINGS;
  try {
    return await fetchTeamSettingsCached();
  } catch {
    return DEFAULT_TEAM_SETTINGS;
  }
});

const fetchPublishedAnnouncementsCached = unstable_cache(
  async (limit: number): Promise<Announcement[]> => {
    const supabase = getPublicAnonClient();
    const nowIso = new Date().toISOString();
    const { data, error } = await supabase
      .from('announcements')
      .select('*')
      .eq('is_published', true)
      .or(`published_at.is.null,published_at.lte.${nowIso}`)
      .order('is_pinned', { ascending: false })
      .order('display_order', { ascending: true })
      .order('published_at', { ascending: false, nullsFirst: false })
      .order('created_at', { ascending: false })
      .limit(limit);

    if (error) throw new Error(error.message);
    return (data || []) as Announcement[];
  },
  ['public-announcements-v1'],
  { revalidate: 60, tags: ['announcements'] }
);

export const getPublishedAnnouncements = cache(
  async (limit = 12): Promise<Announcement[]> => {
    if (!isSupabaseConfigured()) return [];
    try {
      return await fetchPublishedAnnouncementsCached(limit);
    } catch {
      return [];
    }
  }
);

const fetchPublicActivitiesCached = unstable_cache(
  async (featuredOnly: boolean, limit: number): Promise<Activity[]> => {
    const supabase = getPublicAnonClient();
    let query = supabase
      .from('activities')
      .select('*')
      .eq('is_public', true)
      .order('is_featured', { ascending: false })
      .order('display_order', { ascending: true })
      .order('activity_date', { ascending: false, nullsFirst: false })
      .limit(limit);

    if (featuredOnly) {
      query = query.eq('is_featured', true);
    }

    const { data, error } = await query;
    if (error) throw new Error(error.message);
    return (data || []) as Activity[];
  },
  ['public-activities-v1'],
  { revalidate: 60, tags: ['activities'] }
);

export const getPublicActivities = cache(
  async (options?: { featuredOnly?: boolean; limit?: number }): Promise<Activity[]> => {
    if (!isSupabaseConfigured()) return [];
    try {
      return await fetchPublicActivitiesCached(
        Boolean(options?.featuredOnly),
        options?.limit ?? 20
      );
    } catch {
      return [];
    }
  }
);
