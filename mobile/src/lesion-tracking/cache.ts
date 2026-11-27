import { isObject } from '../auth/contracts.ts';
import type { ProfileStorage } from '../profile/cache.ts';
import { lesionTrackingRetention } from './contracts.ts';
import type {
  LesionEpisode,
  LesionLocation,
  LesionPhoto,
  LesionPhotoAnalysis,
} from './contracts.ts';

export type CachedList<T> = {
  items: T[];
  fetchedAt: number;
};

export type CachedAnalysis = {
  analysis: LesionPhotoAnalysis;
  fetchedAt: number;
};

export type LesionTrackingCacheData = {
  episodes: Record<string, CachedList<LesionEpisode>>;
  locations: Record<string, CachedList<LesionLocation>>;
  photos: Record<string, CachedList<LesionPhoto>>;
  analyses: Record<string, CachedAnalysis>;
};

export function emptyLesionTrackingCache(): LesionTrackingCacheData {
  return { episodes: {}, locations: {}, photos: {}, analyses: {} };
}

function isRecent(at: number, now: number): boolean {
  return Number.isSafeInteger(at) && at <= now && now - at < lesionTrackingRetention;
}

export function pruneLesionTrackingCache(data: LesionTrackingCacheData, now: number): LesionTrackingCacheData {
  const episodes: Record<string, CachedList<LesionEpisode>> = {};
  for (const [key, entry] of Object.entries(data.episodes)) {
    if (entry && Array.isArray(entry.items) && isRecent(entry.fetchedAt, now)) {
      episodes[key] = { items: [...entry.items], fetchedAt: entry.fetchedAt };
    }
  }
  const locations: Record<string, CachedList<LesionLocation>> = {};
  for (const [key, entry] of Object.entries(data.locations)) {
    if (entry && Array.isArray(entry.items) && isRecent(entry.fetchedAt, now)) {
      locations[key] = { items: [...entry.items], fetchedAt: entry.fetchedAt };
    }
  }
  const photos: Record<string, CachedList<LesionPhoto>> = {};
  for (const [key, entry] of Object.entries(data.photos)) {
    if (entry && Array.isArray(entry.items) && isRecent(entry.fetchedAt, now)) {
      photos[key] = { items: [...entry.items], fetchedAt: entry.fetchedAt };
    }
  }
  const analyses: Record<string, CachedAnalysis> = {};
  for (const [key, entry] of Object.entries(data.analyses)) {
    if (entry && entry.analysis && isRecent(entry.fetchedAt, now)) {
      analyses[key] = { analysis: { ...entry.analysis }, fetchedAt: entry.fetchedAt };
    }
  }
  return { episodes, locations, photos, analyses };
}

export class LesionTrackingCache {
  private queue = Promise.resolve();
  private readonly storage: ProfileStorage;

  constructor(storage: ProfileStorage) {
    this.storage = storage;
  }

  async load(key: string, scope: string, now: number): Promise<LesionTrackingCacheData> {
    await this.queue;
    const raw = await this.storage.load(key, scope);
    if (!raw) return emptyLesionTrackingCache();
    const parsed: unknown = JSON.parse(raw);
    if (!isObject(parsed) || parsed.version !== 1 || parsed.scope !== scope || !isObject(parsed.data)) {
      throw new Error('Invalid F20 cache');
    }
    const { episodes, locations, photos, analyses } = parsed.data;
    if (!isObject(episodes) || !isObject(locations) || !isObject(photos) || !isObject(analyses)) {
      throw new Error('Invalid F20 cache structure');
    }
    return pruneLesionTrackingCache(
      {
        episodes: episodes as Record<string, CachedList<LesionEpisode>>,
        locations: locations as Record<string, CachedList<LesionLocation>>,
        photos: photos as Record<string, CachedList<LesionPhoto>>,
        analyses: analyses as Record<string, CachedAnalysis>,
      },
      now,
    );
  }

  save(key: string, scope: string, data: LesionTrackingCacheData): Promise<void> {
    const json = JSON.stringify({ version: 1, scope, data });
    return this.enqueue(() => this.storage.save(key, scope, json));
  }

  clear(): Promise<void> {
    return this.enqueue(() => this.storage.clear());
  }

  private enqueue(operation: () => Promise<void>): Promise<void> {
    const next = this.queue.then(operation);
    this.queue = next.catch(() => undefined);
    return next;
  }
}
