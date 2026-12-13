// ─────────────────────────────────────────────────────────────────────────────
// server/core/redis.ts
// Distributed Redis Client (ioredis) with Production Safety Enforcement
// Critical distributed operations (quotas, locks, OTPs, cross-instance sync)
// MUST NOT silently depend on process-local memory in production.
// ─────────────────────────────────────────────────────────────────────────────

import crypto from 'crypto';
import Redis from 'ioredis';
import { AppError } from './types';

export interface RedisStatusSnapshot {
  mode: 'redis' | 'memory-fallback' | 'unavailable-production';
  configured: boolean;
  connected: boolean;
  distributedSafe: boolean;
  isProduction: boolean;
}

export interface ICacheService {
  get<T = any>(key: string): Promise<T | null>;
  set(key: string, value: any, ttlSeconds?: number): Promise<void>;
  del(key: string): Promise<void>;
  delPattern(pattern: string): Promise<void>;
  flush(): Promise<void>;
  getBackendMode(): 'redis' | 'memory-fallback' | 'unavailable-production';
  getDetailedStatus(): RedisStatusSnapshot;
  isRedisConnected(): boolean;
  verifyConnection(): Promise<RedisStatusSnapshot>;
  getDistributed<T = any>(key: string): Promise<T | null>;
  setDistributed(key: string, value: any, ttlSeconds?: number): Promise<void>;
  delDistributed(key: string): Promise<void>;
  incrWithTtl(key: string, ttlSeconds: number): Promise<number>;
  acquireLock(key: string, ttlMs?: number): Promise<string | null>;
  releaseLock(key: string, token: string): Promise<void>;
  disconnect(): Promise<void>;
}

export function isProductionRedisRuntime(
  env: Record<string, string | undefined> = process.env
): boolean {
  return (env.NODE_ENV || 'development').trim().toLowerCase() === 'production';
}

class InMemoryCache {
  private store = new Map<string, { value: string; expiresAt: number | null }>();
  private locks = new Map<string, { token: string; expiresAt: number }>();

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
    this.locks.clear();
  }

  async incrWithTtl(key: string, ttlSeconds: number): Promise<number> {
    const existing = await this.get<number>(key);
    const current = typeof existing === 'number' && Number.isFinite(existing) ? existing : 0;
    const next = current + 1;
    const currentItem = this.store.get(key);
    const expiresAt =
      currentItem?.expiresAt && currentItem.expiresAt > Date.now()
        ? currentItem.expiresAt
        : ttlSeconds > 0
          ? Date.now() + ttlSeconds * 1000
          : null;
    this.store.set(key, { value: String(next), expiresAt });
    return next;
  }

  async acquireLock(key: string, ttlMs: number = 5000): Promise<string | null> {
    const now = Date.now();
    const cur = this.locks.get(key);
    if (cur && cur.expiresAt > now) {
      return null;
    }
    const token = crypto.randomBytes(12).toString('hex');
    this.locks.set(key, { token, expiresAt: now + ttlMs });
    return token;
  }

  async releaseLock(key: string, token: string): Promise<void> {
    const cur = this.locks.get(key);
    if (cur && cur.token === token) {
      this.locks.delete(key);
    }
  }
}

export class HybridRedisCache implements ICacheService {
  private client: Redis | null = null;
  private redisReady = false;
  private readonly redisUrl: string;
  private readonly env: Record<string, string | undefined>;
  private fallback = new InMemoryCache();

  constructor(env: Record<string, string | undefined> = process.env) {
    this.env = env;
    this.redisUrl = env.REDIS_URL?.trim() || '';
    if (this.redisUrl) {
      try {
        this.client = new Redis(this.redisUrl, {
          lazyConnect: true,
          maxRetriesPerRequest: 2,
          enableOfflineQueue: false,
          retryStrategy: isProductionRedisRuntime(this.env)
            ? (times) => Math.min(times * 250, 3000)
            : () => null,
        });

        this.client.on('ready', () => {
          this.redisReady = true;
          console.log('[Redis] Connected to distributed Redis server');
        });

        this.client.on('error', (err) => {
          this.redisReady = false;
          if (isProductionRedisRuntime(this.env)) {
            console.error('[Redis] Production connection error:', err.message);
          } else {
            console.warn('[Redis] Connection warning (dev memory fallback):', err.message);
          }
        });

        this.client.on('end', () => {
          this.redisReady = false;
        });

        this.client.connect().catch(() => {
          this.redisReady = false;
        });
      } catch {
        this.client = null;
      }
    }
  }

  public isRedisConnected(): boolean {
    return Boolean(this.redisReady && this.client);
  }

  public getBackendMode(): 'redis' | 'memory-fallback' | 'unavailable-production' {
    if (this.isRedisConnected()) return 'redis';
    return isProductionRedisRuntime(this.env) ? 'unavailable-production' : 'memory-fallback';
  }

  public getDetailedStatus(): RedisStatusSnapshot {
    const isProd = isProductionRedisRuntime(this.env);
    const connected = this.isRedisConnected();
    return {
      mode: this.getBackendMode(),
      configured: Boolean(this.redisUrl),
      connected,
      distributedSafe: connected,
      isProduction: isProd,
    };
  }

  public async verifyConnection(): Promise<RedisStatusSnapshot> {
    const isProd = isProductionRedisRuntime(this.env);
    if (!this.client || !this.redisUrl) {
      if (isProd) {
        throw new AppError(
          'Distributed Redis (REDIS_URL) is required in production. In-memory cache fallback is disabled.',
          503,
          'DISTRIBUTED_REDIS_UNAVAILABLE'
        );
      }
      return this.getDetailedStatus();
    }

    try {
      if (!this.redisReady) {
        await this.client.connect();
      }
      const pong = await this.client.ping();
      if (pong === 'PONG') {
        this.redisReady = true;
      }
    } catch (err: any) {
      this.redisReady = false;
      if (isProd) {
        throw new AppError(
          `Distributed Redis connection failed in production: ${err?.message || 'ping failed'}`,
          503,
          'DISTRIBUTED_REDIS_UNAVAILABLE'
        );
      }
    }

    return this.getDetailedStatus();
  }

  private assertDistributedAvailable(): Redis {
    if (this.isRedisConnected() && this.client) {
      return this.client;
    }
    throw new AppError(
      'Distributed Redis coordination is required in production and is currently unavailable.',
      503,
      'DISTRIBUTED_REDIS_UNAVAILABLE'
    );
  }

  /**
   * Non-critical response cache read.
   * In production without Redis, returns cache-miss (null) instead of diverging via local memory.
   */
  async get<T = any>(key: string): Promise<T | null> {
    if (this.isRedisConnected() && this.client) {
      try {
        const raw = await this.client.get(key);
        if (raw === null) return null;
        try {
          return JSON.parse(raw) as T;
        } catch {
          return raw as unknown as T;
        }
      } catch (err: any) {
        console.warn('[Redis] Cache get error:', err?.message);
      }
    }
    if (isProductionRedisRuntime(this.env)) {
      return null;
    }
    return this.fallback.get<T>(key);
  }

  async set(key: string, value: any, ttlSeconds: number = 300): Promise<void> {
    const serialized = typeof value === 'string' ? value : JSON.stringify(value);
    if (this.isRedisConnected() && this.client) {
      try {
        if (ttlSeconds > 0) {
          await this.client.set(key, serialized, 'EX', ttlSeconds);
        } else {
          await this.client.set(key, serialized);
        }
        return;
      } catch (err: any) {
        console.warn('[Redis] Cache set error:', err?.message);
      }
    }
    if (isProductionRedisRuntime(this.env)) {
      return;
    }
    return this.fallback.set(key, value, ttlSeconds);
  }

  async del(key: string): Promise<void> {
    if (this.isRedisConnected() && this.client) {
      try {
        await this.client.del(key);
      } catch {
        // Ignore
      }
    }
    if (!isProductionRedisRuntime(this.env)) {
      return this.fallback.del(key);
    }
  }

  async delPattern(pattern: string): Promise<void> {
    if (this.isRedisConnected() && this.client) {
      try {
        const stream = this.client.scanStream({ match: pattern, count: 100 });
        const keysToDelete: string[] = [];
        for await (const keys of stream) {
          if (Array.isArray(keys) && keys.length > 0) {
            keysToDelete.push(...keys);
          }
        }
        if (keysToDelete.length > 0) {
          await this.client.del(...keysToDelete);
        }
      } catch (err: any) {
        console.warn('[Redis] Scan delete error:', err?.message);
      }
    }
    if (!isProductionRedisRuntime(this.env)) {
      return this.fallback.delPattern(pattern);
    }
  }

  async flush(): Promise<void> {
    if (this.isRedisConnected() && this.client) {
      try {
        await this.client.flushdb();
      } catch {
        // Ignore
      }
    }
    if (!isProductionRedisRuntime(this.env)) {
      return this.fallback.flush();
    }
  }

  /**
   * Strict distributed state operations for quotas, OTP verification, and coordination.
   * NEVER silently fall back to process-local memory in production.
   */
  async getDistributed<T = any>(key: string): Promise<T | null> {
    if (isProductionRedisRuntime(this.env)) {
      const client = this.assertDistributedAvailable();
      const raw = await client.get(key);
      if (raw === null) return null;
      try {
        return JSON.parse(raw) as T;
      } catch {
        return raw as unknown as T;
      }
    }
    if (this.isRedisConnected() && this.client) {
      const raw = await this.client.get(key);
      if (raw === null) return null;
      try {
        return JSON.parse(raw) as T;
      } catch {
        return raw as unknown as T;
      }
    }
    return this.fallback.get<T>(key);
  }

  async setDistributed(key: string, value: any, ttlSeconds: number = 300): Promise<void> {
    const serialized = typeof value === 'string' ? value : JSON.stringify(value);
    if (isProductionRedisRuntime(this.env)) {
      const client = this.assertDistributedAvailable();
      if (ttlSeconds > 0) {
        await client.set(key, serialized, 'EX', ttlSeconds);
      } else {
        await client.set(key, serialized);
      }
      return;
    }
    if (this.isRedisConnected() && this.client) {
      if (ttlSeconds > 0) {
        await this.client.set(key, serialized, 'EX', ttlSeconds);
      } else {
        await this.client.set(key, serialized);
      }
      return;
    }
    return this.fallback.set(key, value, ttlSeconds);
  }

  async delDistributed(key: string): Promise<void> {
    if (isProductionRedisRuntime(this.env)) {
      const client = this.assertDistributedAvailable();
      await client.del(key);
      return;
    }
    if (this.isRedisConnected() && this.client) {
      await this.client.del(key);
      return;
    }
    return this.fallback.del(key);
  }

  async incrWithTtl(key: string, ttlSeconds: number): Promise<number> {
    const executeRedisIncr = async (client: Redis) => {
      const val = await client.incr(key);
      if (val === 1 && ttlSeconds > 0) {
        await client.expire(key, ttlSeconds);
      }
      return val;
    };

    if (isProductionRedisRuntime(this.env)) {
      const client = this.assertDistributedAvailable();
      return executeRedisIncr(client);
    }
    if (this.isRedisConnected() && this.client) {
      return executeRedisIncr(this.client);
    }
    return this.fallback.incrWithTtl(key, ttlSeconds);
  }

  async acquireLock(key: string, ttlMs: number = 5000): Promise<string | null> {
    const token = crypto.randomBytes(12).toString('hex');
    const lockKey = `lock:${key}`;

    if (isProductionRedisRuntime(this.env)) {
      const client = this.assertDistributedAvailable();
      const res = await client.set(lockKey, token, 'PX', ttlMs, 'NX');
      return res === 'OK' ? token : null;
    }
    if (this.isRedisConnected() && this.client) {
      const res = await this.client.set(lockKey, token, 'PX', ttlMs, 'NX');
      return res === 'OK' ? token : null;
    }
    return this.fallback.acquireLock(lockKey, ttlMs);
  }

  async releaseLock(key: string, token: string): Promise<void> {
    const lockKey = `lock:${key}`;
    const lua =
      'if redis.call("get", KEYS[1]) == ARGV[1] then return redis.call("del", KEYS[1]) else return 0 end';

    if (isProductionRedisRuntime(this.env)) {
      const client = this.assertDistributedAvailable();
      await client.eval(lua, 1, lockKey, token);
      return;
    }
    if (this.isRedisConnected() && this.client) {
      await this.client.eval(lua, 1, lockKey, token);
      return;
    }
    return this.fallback.releaseLock(lockKey, token);
  }

  async disconnect(): Promise<void> {
    if (this.client) {
      try {
        await this.client.quit();
      } catch {
        this.client.disconnect();
      }
      this.redisReady = false;
    }
  }
}

export const redisCache: ICacheService = new HybridRedisCache();
