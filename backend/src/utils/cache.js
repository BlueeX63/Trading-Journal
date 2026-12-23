/**
 * Lightweight bounded in-memory TTL cache for single-node Express deployments.
 * Every user-owned entry MUST be keyed with `u:<userId>:` so tenant isolation is preserved.
 */
class TTLCache {
  constructor(maxEntries = 1000) {
    this.maxEntries = maxEntries;
    this.store = new Map();
  }

  get(key) {
    const entry = this.store.get(key);
    if (!entry) return undefined;
    if (Date.now() >= entry.expiresAt) {
      this.store.delete(key);
      return undefined;
    }
    return entry.value;
  }

  set(key, value, ttlMs) {
    if (ttlMs <= 0) return value;
    if (this.store.has(key)) {
      this.store.delete(key);
    } else if (this.store.size >= this.maxEntries) {
      // Evict oldest inserted entry (Map preserves insertion order)
      const firstKey = this.store.keys().next().value;
      if (firstKey !== undefined) this.store.delete(firstKey);
    }
    this.store.set(key, { value, expiresAt: Date.now() + ttlMs });
    return value;
  }

  delete(key) {
    this.store.delete(key);
  }

  deleteByPrefix(prefix) {
    for (const key of this.store.keys()) {
      if (key.startsWith(prefix)) {
        this.store.delete(key);
      }
    }
  }

  clear() {
    this.store.clear();
  }
}

export const authTokenCache = new TTLCache(500);
export const dataCache = new TTLCache(1000);
export const signedUrlCache = new TTLCache(2000);

export function userKey(userId, part) {
  return `u:${userId}:${part}`;
}

export function invalidateUserData(userId) {
  dataCache.deleteByPrefix(`u:${userId}:`);
}

export function invalidateUserTrades(userId) {
  dataCache.deleteByPrefix(`u:${userId}:analytics:`);
  dataCache.deleteByPrefix(`u:${userId}:trades:`);
}
