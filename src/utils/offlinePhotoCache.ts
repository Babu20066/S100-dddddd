import { User } from '../../types';
import { convertGoogleDriveUrlToDirect, extractGoogleDriveFileIdFromUrl } from './studentPhotoHelper';

export const STUDENT_PHOTO_CACHE_NAME = 's100-student-photos-v2';
const LEGACY_POISONED_CACHE_NAME = 's100-student-photos-v1';

let isWarmingPhotos = false;
let lastWarmTimestamp = 0;
let legacyPurgeTriggered = false;

/**
 * Purges legacy v1 cache that could have stored opaque 403/CORS-mismatched responses.
 */
async function purgeLegacyPoisonedPhotoCache(): Promise<void> {
  if (legacyPurgeTriggered || typeof window === 'undefined' || !('caches' in window)) return;
  legacyPurgeTriggered = true;
  try {
    await caches.delete(LEGACY_POISONED_CACHE_NAME);
  } catch {
    // ignore
  }
}

// Immediately schedule cleanup of any legacy poisoned v1 cache on module load
if (typeof window !== 'undefined' && 'caches' in window) {
  purgeLegacyPoisonedPhotoCache().catch(() => {});
}

/**
 * Verifies an image URL actually renders as a real image before writing to offline cache.
 */
function verifyImageLoads(url: string, timeoutMs = 4500): Promise<boolean> {
  return new Promise((resolve) => {
    if (typeof Image === 'undefined') {
      resolve(false);
      return;
    }
    let settled = false;
    const img = new Image();
    img.referrerPolicy = 'no-referrer';
    const timer = window.setTimeout(() => {
      if (!settled) {
        settled = true;
        resolve(false);
      }
    }, timeoutMs);
    img.onload = () => {
      if (!settled) {
        settled = true;
        window.clearTimeout(timer);
        resolve(img.naturalWidth > 0 && img.naturalHeight > 0);
      }
    };
    img.onerror = () => {
      if (!settled) {
        settled = true;
        window.clearTimeout(timer);
        resolve(false);
      }
    };
    img.src = url;
  });
}

/**
 * Convert a base64 Data URL into a Blob Response and store it inside CacheStorage
 * under the target remote URL so <img src={remoteUrl}> works immediately offline too.
 */
export async function cacheLocalPhotoBlobForUrl(remoteUrl: string, dataUrl: string): Promise<void> {
  if (typeof window === 'undefined' || !('caches' in window)) return;
  const cleanUrl = String(remoteUrl || '').trim();
  if (!cleanUrl || !dataUrl.startsWith('data:')) return;

  try {
    await purgeLegacyPoisonedPhotoCache();
    const res = await fetch(dataUrl);
    const blob = await res.blob();
    const cache = await caches.open(STUDENT_PHOTO_CACHE_NAME);
    const makeResponse = () =>
      new Response(blob, {
        status: 200,
        headers: {
          'Content-Type': blob.type || 'image/jpeg',
          'Cache-Control': 'public, max-age=5184000'
        }
      });

    if (cleanUrl.startsWith('http') || cleanUrl.startsWith('/')) {
      await cache.put(cleanUrl, makeResponse());
    }

    // Also cache under same-origin proxy key if it's a Google Drive photo
    const driveId = extractGoogleDriveFileIdFromUrl(cleanUrl);
    if (driveId) {
      await cache.put(`/api/photo-proxy?id=${encodeURIComponent(driveId)}`, makeResponse());
    }
  } catch {
    // CacheStorage quota or unsupported browser — silently ignore
  }
}

/**
 * Silently warms verified member profile photos into CacheStorage ('s100-student-photos-v2')
 * in small background batches when online so every member photo renders cleanly offline.
 * Never caches unverified 403/404 opaque responses.
 */
export async function warmAllMemberPhotosOffline(users: User[], force = false): Promise<{ cached: number; skipped: number }> {
  if (typeof window === 'undefined' || !('caches' in window)) {
    return { cached: 0, skipped: 0 };
  }
  await purgeLegacyPoisonedPhotoCache();

  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return { cached: 0, skipped: 0 };
  }
  if (isWarmingPhotos) {
    return { cached: 0, skipped: 0 };
  }
  const now = Date.now();
  if (!force && now - lastWarmTimestamp < 90_000) {
    return { cached: 0, skipped: 0 };
  }

  isWarmingPhotos = true;
  lastWarmTimestamp = now;
  let cached = 0;
  let skipped = 0;

  try {
    const cache = await caches.open(STUDENT_PHOTO_CACHE_NAME);
    const uniqueUrls = Array.from(
      new Set(
        (users || [])
          .map(u => {
            const raw = u?.photoUrl || u?.drivePhotoUrl || (u?.drivePhotoId ? `https://lh3.googleusercontent.com/d/${u.drivePhotoId}=w800` : '');
            return convertGoogleDriveUrlToDirect(raw);
          })
          .filter(url => Boolean(url && (url.startsWith('http') || url.startsWith('/api/photo-proxy'))))
      )
    );

    const BATCH_SIZE = 3;
    for (let i = 0; i < uniqueUrls.length; i += BATCH_SIZE) {
      if (typeof navigator !== 'undefined' && !navigator.onLine) break;
      const batch = uniqueUrls.slice(i, i + BATCH_SIZE);

      await Promise.all(
        batch.map(async (url) => {
          try {
            const existing = await cache.match(url);
            if (existing) {
              skipped++;
              return;
            }

            // First try verified direct load with no-referrer
            const directOk = await verifyImageLoads(url, 4000);
            if (directOk) {
              const req = new Request(url, { mode: 'no-cors', credentials: 'omit', referrerPolicy: 'no-referrer' });
              const res = await fetch(req);
              if (res && (res.ok || res.type === 'opaque')) {
                await cache.put(url, res);
                cached++;
                return;
              }
            }

            // Fallback: fetch real 200 image bytes through same-origin /api/photo-proxy for Drive files
            const driveId = extractGoogleDriveFileIdFromUrl(url);
            if (driveId) {
              const proxyUrl = `/api/photo-proxy?id=${encodeURIComponent(driveId)}`;
              const proxyRes = await fetch(proxyUrl);
              if (proxyRes.ok && (proxyRes.headers.get('content-type') || '').startsWith('image/')) {
                await cache.put(proxyUrl, proxyRes.clone());
                await cache.put(url, proxyRes);
                cached++;
              }
            }
          } catch {
            // Skip unreachable individual photo without failing batch
          }
        })
      );

      await new Promise(resolve => setTimeout(resolve, 60));
    }
  } catch {
    // Ignore storage quota issues
  } finally {
    isWarmingPhotos = false;
  }

  return { cached, skipped };
}

/**
 * Removes any cached student photos from CacheStorage ('s100-student-photos-v2')
 * and Drive verification index whose member/photo URL no longer exists in live Google Sheets.
 */
export async function pruneOrphanedMemberPhotos(activeUsers: User[]): Promise<{ prunedCount: number; keptCount: number }> {
  let prunedCount = 0;
  let keptCount = 0;

  if (typeof window === 'undefined' || !Array.isArray(activeUsers)) {
    return { prunedCount, keptCount };
  }

  // Build normalized set of all valid URLs & Drive file IDs belonging to currently existing members
  const validUrls = new Set<string>();
  const validDriveIds = new Set<string>();

  for (const u of activeUsers) {
    if (!u) continue;
    const candidates = [
      u.photoUrl,
      u.drivePhotoUrl,
      u.drivePhotoId ? `https://lh3.googleusercontent.com/d/${u.drivePhotoId}=w800` : ''
    ];
    for (const raw of candidates) {
      const trimmed = String(raw || '').trim();
      if (!trimmed) continue;
      validUrls.add(trimmed);
      const direct = convertGoogleDriveUrlToDirect(trimmed);
      if (direct) validUrls.add(direct);
      const driveId = u.drivePhotoId || extractGoogleDriveFileIdFromUrl(trimmed) || extractGoogleDriveFileIdFromUrl(direct);
      if (driveId) {
        validDriveIds.add(String(driveId).trim());
        validUrls.add(`/api/photo-proxy?id=${encodeURIComponent(String(driveId).trim())}`);
      }
    }
  }

  // 1. Prune orphaned photo entries from CacheStorage ('s100-student-photos-v2')
  if ('caches' in window) {
    try {
      const cache = await caches.open(STUDENT_PHOTO_CACHE_NAME);
      const cachedRequests = await cache.keys();

      for (const req of cachedRequests) {
        const reqUrl = String(req.url || '');
        let pathnameWithQuery = '';
        try {
          const parsed = new URL(reqUrl, window.location.origin);
          pathnameWithQuery = `${parsed.pathname}${parsed.search}`;
        } catch {
          pathnameWithQuery = reqUrl;
        }

        const driveIdFromKey =
          extractGoogleDriveFileIdFromUrl(reqUrl) ||
          (() => {
            try {
              const parsed = new URL(reqUrl, window.location.origin);
              return parsed.pathname === '/api/photo-proxy' ? (parsed.searchParams.get('id') || '') : '';
            } catch {
              return '';
            }
          })();

        const isStillValid =
          validUrls.has(reqUrl) ||
          validUrls.has(pathnameWithQuery) ||
          (driveIdFromKey && validDriveIds.has(driveIdFromKey));

        if (isStillValid) {
          keptCount++;
        } else {
          const deleted = await cache.delete(req);
          if (deleted) prunedCount++;
        }
      }
    } catch {
      // Ignore cache access errors in restricted contexts
    }
  }

  // 2. Prune orphaned photo URLs from Drive verification index in localStorage
  try {
    const DRIVE_IDX_KEY = 'SUPER100_DRIVE_PHOTO_VERIFY_INDEX_V1';
    const rawIdx = localStorage.getItem(DRIVE_IDX_KEY);
    if (rawIdx) {
      const parsed = JSON.parse(rawIdx);
      if (parsed && typeof parsed === 'object') {
        let idxChanged = false;
        const cleaned: Record<string, number> = {};
        for (const [urlKey, ts] of Object.entries(parsed)) {
          const dId = extractGoogleDriveFileIdFromUrl(urlKey);
          if (validUrls.has(urlKey) || (dId && validDriveIds.has(dId))) {
            cleaned[urlKey] = Number(ts) || Date.now();
          } else {
            idxChanged = true;
          }
        }
        if (idxChanged) {
          localStorage.setItem(DRIVE_IDX_KEY, JSON.stringify(cleaned));
        }
      }
    }
  } catch {
    // Ignore storage errors
  }

  return { prunedCount, keptCount };
}

