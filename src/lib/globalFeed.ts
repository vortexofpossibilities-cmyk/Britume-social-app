import { supabase } from './supabase';

export type GlobalContentType = 'video' | 'post' | 'news';
export type GlobalFeedItem = {
  id: string;
  title: string;
  description: string | null;
  content_type: GlobalContentType;
  source_name: string;
  source_url: string;
  media_url: string | null;
  thumbnail_url: string | null;
  published_at: string | null;
  provider: string;
  embed_url: string | null;
  country_code?: string | null;
  category?: string | null;
};

const FEED_ENDPOINT = process.env.EXPO_PUBLIC_BRITUME_GLOBAL_FEED_URL?.trim();

function normalizeItem(value: any): GlobalFeedItem | null {
  if (!value || typeof value !== 'object') return null;
  const type = value.content_type ?? value.type;
  if (!['video', 'post', 'news'].includes(type)) return null;
  const sourceUrl = value.source_url ?? value.url;
  if (typeof sourceUrl !== 'string' || !/^https:\/\//i.test(sourceUrl)) return null;
  const safeUrl = (v: unknown) => typeof v === 'string' && /^https:\/\//i.test(v) ? v : null;
  return {
    id: String(value.id ?? `${value.provider ?? 'source'}-${sourceUrl}`),
    title: String(value.title ?? 'Untitled content').slice(0, 240),
    description: typeof value.description === 'string' ? value.description.slice(0, 3000) : null,
    content_type: type,
    source_name: String(value.source_name ?? value.provider ?? 'External source').slice(0, 100),
    source_url: sourceUrl,
    media_url: safeUrl(value.media_url),
    thumbnail_url: safeUrl(value.thumbnail_url),
    published_at: typeof value.published_at === 'string' ? value.published_at : null,
    provider: String(value.provider ?? 'external').slice(0, 80),
    embed_url: safeUrl(value.embed_url),
    country_code: typeof value.country_code === 'string' ? value.country_code.toUpperCase() : null,
    category: typeof value.category === 'string' ? value.category.toLowerCase() : null,
  };
}

/**
 * External content is delivered by YOUR backend, not fetched with secret API keys
 * from the mobile app. The backend must enforce provider terms, licensing,
 * attribution, moderation, caching and rate limits.
 */
export async function fetchGlobalExternalContent(options?: { kind?: GlobalContentType; countryCode?: string | null; categories?: string[] }): Promise<GlobalFeedItem[]> {
  let endpointItems: GlobalFeedItem[] = [];
  if (FEED_ENDPOINT) {
    const params: string[] = [];
    if (options?.countryCode) params.push(`country=${encodeURIComponent(options.countryCode)}`);
    if (options?.categories?.length) params.push(`categories=${encodeURIComponent(options.categories.join(','))}`);
    if (options?.kind) params.push(`type=${encodeURIComponent(options.kind)}`);
    const separator = FEED_ENDPOINT.includes('?') ? '&' : '?';
    const requestUrl = params.length ? `${FEED_ENDPOINT}${separator}${params.join('&')}` : FEED_ENDPOINT;
    const response = await fetch(requestUrl, { headers: { Accept: 'application/json' } });
    if (!response.ok) throw new Error(`Global feed service returned ${response.status}.`);
    const payload = await response.json();
    const raw = Array.isArray(payload) ? payload : payload.items;
    if (!Array.isArray(raw)) throw new Error('Global feed response must contain an items array.');
    endpointItems = raw.map(normalizeItem).filter((x: GlobalFeedItem | null): x is GlobalFeedItem => Boolean(x));
  } else if (supabase) {
    const query = supabase.from('external_feed_items')
      .select('id,title,description,content_type,source_name,source_url,media_url,thumbnail_url,published_at,provider,embed_url,country_code,category')
      .eq('is_published', true)
      .order('published_at', { ascending: false })
      .limit(60);
    if (options?.countryCode) query.or(`country_code.eq.${options.countryCode},country_code.is.null`);
    if (options?.categories?.length) query.in('category', options.categories);
    if (options?.kind) query.eq('content_type', options.kind);
    const { data, error } = await query;
    if (error) {
      if (/does not exist|schema cache/i.test(error.message)) return [];
      throw new Error(`Could not load external feed: ${error.message}`);
    }
    endpointItems = (data ?? []).map(normalizeItem).filter((x: GlobalFeedItem | null): x is GlobalFeedItem => Boolean(x));
  }
  return endpointItems.filter(item => {
    if (options?.kind && item.content_type !== options.kind) return false;
    if (options?.countryCode && item.country_code && item.country_code !== options.countryCode) return false;
    if (options?.categories?.length && item.category && !options.categories.includes(item.category)) return false;
    return true;
  });
}

export const globalFeedConnection = {
  endpointConfigured: Boolean(FEED_ENDPOINT),
  supabaseConfigured: Boolean(supabase),
};
