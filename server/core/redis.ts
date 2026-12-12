// ─────────────────────────────────────────────────────────────────────────────
// server/core/redis.ts
// Redis Cache Client (ioredis) with High-Performance Memory Fallback
// ─────────────────────────────────────────────────────────────────────────────

import Redis from 'ioredis';

export interface ICacheService {
  get<T = any>(key: string): Promise<T | null>;
  set(key: string, value: any, ttlSeconds?: number): Promise<void>;
  del(key: string): Promise<void>;
  delPattern(pattern: string): Promise<void>;
  flush(): Promise<void>;
  getBackendMode(): 'redis' | 'memory-fallback';
}

class InMemoryCache implements ICacheService {
  private store = new Map<string, { value: string; expiresAt: number | null }>();

  getBackendMode(): 'redis' | 'memory-fallback' {
    return 'memory-fallback';
  }

  async get<T = any>(key: string): Promise<T | null> {
    const item = this.store.get(key);
    if (!item) return null;

    if (item.expiresAt && Date.now() > item.expiresAt) {
      this.store.delete(key);
      return null;
    }

    try {
      return JSON.parse(item.value) as T;
    } catch {
      return item.value as unknown as T;
    }
  }

  async set(key: string, value: any, ttlSeconds: number = 300): Promise<void> {
    const serialized = typeof value === 'string' ? value : JSON.stringify(value);
    const expiresAt = ttlSeconds > 0 ? Date.now() + ttlSeconds * 1000 : null;
    this.store.set(key, { value: serialized, expiresAt });
  }

  async del(key: string): Promise<void> {
    this.store.delete(key);
  }

  async delPattern(pattern: string): Promise<void> {
    const regex = new RegExp('^' + pattern.replace(/\*/g, '.*') + '$');
    for (const key of this.store.keys()) {
      if (regex.test(key)) {
        this.store.delete(key);
      }
    }
  }

  async flush(): Promise<void> {
    this.store.clear();
  }
}

class HybridRedisCache implements ICacheService {
  private client: Redis | null = null;
  private redisReady = false;
  private fallback = new InMemoryCache();

  constructor() {
    const redisUrl = process.env.REDIS_URL?.trim();
    if (redisUrl) {
      try {
        this.client = new Redis(redisUrl, {
          lazyConnect: true,
          maxRetriesPerRequest: 1,
          enableOfflineQueue: false,
          retryStrategy: () => null,
        });

        this.client.on('ready', () => {
          this.redisReady = true;
          console.log('[Redis] Connected to Redis server');
        });

        this.client.on('error', (err) => {
          this.redisReady = false;
          console.warn('[Redis] Connection warning (using memory fallback):', err.message);
        });

        this.client.connect().catch(() => {
          this.redisReady = false;
        });
      } catch {
        this.client = null;
      }
    }
  }

  getBackendMode(): 'redis' | 'memory-fallback' {
    return this.redisReady && this.client ? 'redis' : 'memory-fallback';
  }

  async get<T = any>(key: string): Promise<T | null> {
    if (this.redisReady && this.client) {
      try {
        const raw = await this.client.get(key);
        if (raw === null) return null;
        try {
          return JSON.parse(raw) as T;
        } catch {
          return raw as unknown as T;
        }
      } catch {
        // Fall through to memory cache
      }
    }
    return this.fallback.get<T>(key);
  }

  async set(key: string, value: any, ttlSeconds: number = 300): Promise<void> {
    const serialized = typeof value === 'string' ? value : JSON.stringify(value);
    if (this.redisReady && this.client) {
      try {
        if (ttlSeconds > 0) {
          await this.client.set(key, serialized, 'EX', ttlSeconds);
        } else {
          await this.client.set(key, serialized);
        }
        return;
      } catch {
        // Fall through to memory cache
      }
    }
    return this.fallback.set(key, value, ttlSeconds);
  }

  async del(key: string): Promise<void> {
    if (this.redisReady && this.client) {
      try {
        await this.client.del(key);
      } catch {
        // Ignore
      }
    }
    return this.fallback.del(key);
  }

  async delPattern(pattern: string): Promise<void> {
    if (this.redisReady && this.client) {
      try {
        const keys = await this.client.keys(pattern);
        if (keys.length > 0) {
          await this.client.del(...keys);
        }
      } catch {
        // Ignore
      }
    }
    return this.fallback.delPattern(pattern);
  }

  async flush(): Promise<void> {
    if (this.redisReady && this.client) {
      try {
        await this.client.flushdb();
      } catch {
        // Ignore
      }
    }
    return this.fallback.flush();
  }
}

export const redisCache: ICacheService = new HybridRedisCache();
