// ─────────────────────────────────────────────────────────────────────────────
// src/db/index.ts
// PostgreSQL Connection Pool & Drizzle ORM Bootstrap with In-Memory Fallback
// ─────────────────────────────────────────────────────────────────────────────

import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { getTableName, isTable } from 'drizzle-orm';
import { Pool } from 'pg';
import * as schema from './schema.ts';

declare global {
  var _postgresPool: Pool | undefined;
  var _inMemoryDbStore: Map<string, any[]> | undefined;
  var _inMemoryDbSeq: Map<string, number> | undefined;
  var _dbMode: 'postgresql' | 'in-memory-dev' | undefined;
}

export function isProductionDatabaseRuntime(env: Record<string, string | undefined> = process.env): boolean {
  return (env.NODE_ENV || 'development').trim().toLowerCase() === 'production';
}

export function hasPostgresConfig(env: Record<string, string | undefined> = process.env): boolean {
  return Boolean(
    env.DATABASE_URL?.trim() ||
      (env.SQL_HOST?.trim() && env.SQL_DB_NAME?.trim())
  );
}

export function assertDatabaseConfigForRuntime(env: Record<string, string | undefined> = process.env): {
  isProduction: boolean;
  hasConfig: boolean;
} {
  const isProduction = isProductionDatabaseRuntime(env);
  const hasConfig = hasPostgresConfig(env);
  if (isProduction && !hasConfig) {
    throw new Error(
      '[Database] FATAL: PostgreSQL configuration (DATABASE_URL or SQL_HOST + SQL_DB_NAME) is required in production. In-memory Drizzle fallback is disabled.'
    );
  }
  return { isProduction, hasConfig };
}

const { isProduction: isProdRuntime, hasConfig: hasDatabaseConfig } = assertDatabaseConfigForRuntime();

export const createPool = (): Pool => {
  if (!global._postgresPool) {
    global._postgresPool = process.env.DATABASE_URL?.trim()
      ? new Pool({
          connectionString: process.env.DATABASE_URL.trim(),
          max: 10,
          connectionTimeoutMillis: 15000,
        })
      : new Pool({
          host: process.env.SQL_HOST,
          user: process.env.SQL_USER,
          password: process.env.SQL_PASSWORD,
          database: process.env.SQL_DB_NAME,
          max: 10,
          connectionTimeoutMillis: 15000,
        });

    global._postgresPool.on('error', (err) => {
      console.error('[PostgreSQL Pool] Unexpected error on idle SQL client:', err);
    });
  }
  return global._postgresPool;
};

function createInMemoryDrizzleMock(): NodePgDatabase<typeof schema> {
  if (!global._inMemoryDbStore) {
    global._inMemoryDbStore = new Map<string, any[]>();
  }
  if (!global._inMemoryDbSeq) {
    global._inMemoryDbSeq = new Map<string, number>();
  }

  const store = global._inMemoryDbStore;
  const seq = global._inMemoryDbSeq;

  const tableColMap = new Map<string, Map<string, string>>();
  for (const exportVal of Object.values(schema)) {
    if (isTable(exportVal)) {
      const tName = getTableName(exportVal);
      const colMap = new Map<string, string>();
      for (const [propKey, colVal] of Object.entries(exportVal as Record<string, any>)) {
        if (colVal && typeof colVal === 'object' && typeof colVal.name === 'string') {
          colMap.set(colVal.name, propKey);
        }
      }
      tableColMap.set(tName, colMap);
      if (!store.has(tName)) {
        store.set(tName, []);
      }
    }
  }

  if ((store.get('advisory_mandi_rates')?.length ?? 0) === 0) {
    store.set('advisory_mandi_rates', [
      {
        id: 1,
        crop: 'Wheat',
        mandi: 'Lahore Grain Market',
        province: 'Punjab',
        minPrice: '3900',
        maxPrice: '4150',
        modalPrice: '4025',
        unit: 'per 40kg maund',
        priceTrend: 'up',
        changePercent: '1.8',
        updatedAt: new Date(),
      },
      {
        id: 2,
        crop: 'Cotton',
        mandi: 'Multan Cotton Mandi',
        province: 'Punjab',
        minPrice: '8200',
        maxPrice: '8750',
        modalPrice: '8500',
        unit: 'per 40kg maund',
        priceTrend: 'stable',
        changePercent: '0.2',
        updatedAt: new Date(),
      },
      {
        id: 3,
        crop: 'Rice (Basmati)',
        mandi: 'Gujranwala Mandi',
        province: 'Punjab',
        minPrice: '4600',
        maxPrice: '5100',
        modalPrice: '4850',
        unit: 'per 40kg maund',
        priceTrend: 'up',
        changePercent: '2.4',
        updatedAt: new Date(),
      },
    ]);
    seq.set('advisory_mandi_rates', 3);
  }

  if ((store.get('advisory_weather_alerts')?.length ?? 0) === 0) {
    store.set('advisory_weather_alerts', [
      {
        id: 1,
        alertCode: 'ADV-HUMIDITY-GLOBAL',
        severity: 'warning',
        title: 'High Morning Humidity Advisory',
        description: 'Elevated morning dew increases risk of fungal rust and blight in standing crops.',
        affectedCrops: ['Wheat', 'Potato', 'Tomato'],
        recommendedAction: 'Avoid evening overhead irrigation and inspect lower leaves for lesions.',
        issuedAt: new Date(),
      },
    ]);
    seq.set('advisory_weather_alerts', 1);
  }

  const nextId = (tableName: string): number => {
    const next = (seq.get(tableName) || 0) + 1;
    seq.set(tableName, next);
    return next;
  };

  const getRows = (tableName: string): any[] => {
    if (!store.has(tableName)) store.set(tableName, []);
    return store.get(tableName)!;
  };

  const resolvePropKey = (tableName: string, col: any): string => {
    const colName = col?.name;
    const mapped = colName ? tableColMap.get(tableName)?.get(colName) : undefined;
    return mapped || colName || '';
  };

  const matchesCondition = (row: any, cond: any, tableName: string): boolean => {
    if (!cond || !Array.isArray(cond.queryChunks)) return true;
    const chunks = cond.queryChunks;

    const hasNestedSql = chunks.some((c: any) => c && Array.isArray(c.queryChunks));
    if (hasNestedSql) {
      const isOr = chunks.some(
        (c: any) => Array.isArray(c?.value) && c.value.some((v: string) => /\bor\b/i.test(v))
      );
      const subSqls = chunks.filter((c: any) => c && Array.isArray(c.queryChunks));
      return isOr
        ? subSqls.some((sub: any) => matchesCondition(row, sub, tableName))
        : subSqls.every((sub: any) => matchesCondition(row, sub, tableName));
    }

    const colChunk = chunks.find((c: any) => c && typeof c.name === 'string' && c.table);
    const paramChunks = chunks.filter((c: any) => c && c.constructor?.name === 'Param');
    const opText = chunks
      .filter((c: any) => Array.isArray(c?.value))
      .map((c: any) => c.value.join(''))
      .join(' ')
      .toLowerCase();

    if (!colChunk) return true;
    const propKey = resolvePropKey(tableName, colChunk);
    const rowVal = row[propKey];

    if (opText.includes('is null')) return rowVal === null || rowVal === undefined;
    if (opText.includes('is not null')) return rowVal !== null && rowVal !== undefined;
    if (paramChunks.length === 0) return true;

    if (opText.includes(' not in ')) {
      const list = paramChunks.flatMap((p: any) => (Array.isArray(p.value) ? p.value : [p.value]));
      return !list.includes(rowVal);
    }
    if (opText.includes(' in ')) {
      const list = paramChunks.flatMap((p: any) => (Array.isArray(p.value) ? p.value : [p.value]));
      return list.includes(rowVal);
    }

    const targetVal = paramChunks[0].value;
    if (opText.includes('ilike') || opText.includes('like')) {
      const pattern = String(targetVal ?? '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/%/g, '.*').replace(/_/g, '.');
      return new RegExp(`^${pattern}$`, 'i').test(String(rowVal ?? ''));
    }
    if (opText.includes('!=') || opText.includes('<>')) {
      return rowVal !== targetVal;
    }

    return rowVal === targetVal;
  };

  const applyDefaults = (tableName: string, values: Record<string, any>) => {
    const now = new Date();
    const record: Record<string, any> = { ...values };
    if (tableName !== 'countries' && record.id === undefined) {
      record.id = nextId(tableName);
    }
    if (record.createdAt === undefined) {
      record.createdAt = now;
    }
    if (record.updatedAt === undefined) {
      record.updatedAt = now;
    }
    if (tableName === 'countries') {
      record.isActive = record.isActive ?? true;
      record.defaultLanguages = record.defaultLanguages ?? [];
      record.adminHierarchySchema = record.adminHierarchySchema ?? [];
      record.sourceDataset = record.sourceDataset ?? 'ISO_3166_1';
      record.dataVersion = record.dataVersion ?? '2024.1';
      record.lastUpdatedAt = record.lastUpdatedAt ?? now;
    }
    if (tableName === 'administrative_areas') {
      record.dataVersion = record.dataVersion ?? '2024.1';
      record.lastUpdatedAt = record.lastUpdatedAt ?? now;
    }
    if (tableName === 'administrative_area_names') {
      record.nameType = record.nameType ?? 'display';
      record.isAuthoritative = record.isAuthoritative ?? false;
    }
    if (tableName === 'users') {
      record.role = record.role ?? 'farmer';
      record.platform = record.platform ?? 'web';
      record.plan = record.plan ?? 'free';
      record.billingCycle = record.billingCycle ?? 'monthly';
      record.monthlyScanQuota = record.monthlyScanQuota ?? 0;
      record.monthlyScansUsed = record.monthlyScansUsed ?? 0;
      record.isActive = record.isActive ?? true;
    }
    if (tableName === 'farmer_profiles') {
      record.preferredLanguage = record.preferredLanguage ?? 'en';
      record.primaryCrops = record.primaryCrops ?? [];
      record.residenceAdminHierarchy = record.residenceAdminHierarchy ?? [];
      record.locationSkipped = record.locationSkipped ?? false;
      record.ttsEnabled = record.ttsEnabled ?? true;
      record.notificationsEnabled = record.notificationsEnabled ?? true;
    }
    if (tableName === 'farms') {
      record.sizeUnit = record.sizeUnit ?? 'hectares';
      record.crops = record.crops ?? [];
      record.isPrimary = record.isPrimary ?? false;
    }
    if (tableName === 'farm_locations') {
      record.adminHierarchy = record.adminHierarchy ?? [];
      record.locationSource = record.locationSource ?? 'manual_selection';
      record.confirmedByUser = record.confirmedByUser ?? false;
      record.isCurrent = record.isCurrent ?? true;
    }
    if (tableName === 'image_locations') {
      record.adminAreas = record.adminAreas ?? [];
      record.locationSource = record.locationSource ?? 'unavailable';
      record.serverUploadedAt = record.serverUploadedAt ?? now;
      record.userConsented = record.userConsented ?? false;
    }
    if (tableName === 'marketplace_listings') {
      record.unit = record.unit ?? 'Kg';
      record.qualityGrade = record.qualityGrade ?? 'Grade A';
      record.status = record.status ?? 'available';
      record.images = record.images ?? [];
      record.videos = record.videos ?? [];
      record.viewsCount = record.viewsCount ?? 0;
    }
    return record;
  };

  const makeSelectBuilder = (projection?: Record<string, any>) => {
    let targetTable = '';
    let whereCond: any = null;
    let orderExprs: any[] = [];
    let limitNum: number | null = null;

    const execute = async () => {
      let rows = [...getRows(targetTable)];
      if (whereCond) {
        rows = rows.filter((r) => matchesCondition(r, whereCond, targetTable));
      }
      if (projection && 'count' in projection) {
        return [{ count: rows.length }];
      }
      if (orderExprs.length > 0) {
        rows.sort((a, b) => {
          for (const orderExpr of orderExprs) {
            if (!orderExpr || !Array.isArray(orderExpr.queryChunks)) continue;
            const colChunk = orderExpr.queryChunks.find((c: any) => c && typeof c.name === 'string');
            const isDesc = orderExpr.queryChunks.some(
              (c: any) => Array.isArray(c?.value) && c.value.join('').toLowerCase().includes('desc')
            );
            if (!colChunk) continue;
            const propKey = resolvePropKey(targetTable, colChunk);
            const av = a[propKey] instanceof Date ? a[propKey].getTime() : a[propKey];
            const bv = b[propKey] instanceof Date ? b[propKey].getTime() : b[propKey];
            if (av === bv) continue;
            if (av === undefined || av === null) return 1;
            if (bv === undefined || bv === null) return -1;
            return isDesc ? (av < bv ? 1 : -1) : av > bv ? 1 : -1;
          }
          return 0;
        });
      }
      if (limitNum !== null) {
        rows = rows.slice(0, limitNum);
      }
      return rows;
    };

    const builder: any = {
      from(table: any) {
        targetTable = getTableName(table);
        return builder;
      },
      where(cond: any) {
        whereCond = cond;
        return builder;
      },
      orderBy(...exprs: any[]) {
        orderExprs = exprs;
        return builder;
      },
      limit(n: number) {
        limitNum = n;
        return builder;
      },
      then(onFulfilled: any, onRejected: any) {
        return execute().then(onFulfilled, onRejected);
      },
    };
    return builder;
  };

  const makeInsertBuilder = (table: any) => {
    const targetTable = getTableName(table);
    let payload: any[] = [];
    let conflictMode: 'none' | 'nothing' | 'update' = 'none';
    let conflictTargetProps: string[] = [];
    let conflictSet: Record<string, any> = {};

    const defaultConflictKeys = (tName: string): string[] => {
      if (tName === 'countries') return ['alpha2'];
      if (tName === 'administrative_areas') return ['countryCode', 'sourceDataset', 'sourceCode'];
      if (tName === 'administrative_area_names') return ['areaId', 'languageCode', 'nameType'];
      if (tName === 'users') return ['uid'];
      if (tName === 'farmer_profiles') return ['userId'];
      if (tName === 'farms') return ['farmCode'];
      if (tName === 'diagnostic_scans') return ['scanCode'];
      if (tName === 'marketplace_listings') return ['listingCode'];
      if (tName === 'geocoding_records') return ['recordUuid'];
      return [];
    };

    const execute = async () => {
      const rows = getRows(targetTable);
      const affected: any[] = [];

      for (const rawItem of payload) {
        const item = applyDefaults(targetTable, rawItem);
        const matchKeys =
          conflictTargetProps.length > 0 ? conflictTargetProps : defaultConflictKeys(targetTable);

        const existingIdx =
          matchKeys.length > 0 && matchKeys.every((k) => item[k] !== undefined)
            ? rows.findIndex((r) => matchKeys.every((k) => r[k] === item[k]))
            : -1;

        if (existingIdx !== -1) {
          if (conflictMode === 'nothing') {
            continue;
          }
          if (conflictMode === 'update') {
            const updated = { ...rows[existingIdx] };
            for (const [k, v] of Object.entries(conflictSet)) {
              if (v !== undefined) updated[k] = v;
            }
            updated.updatedAt = new Date();
            rows[existingIdx] = updated;
            affected.push(updated);
            continue;
          }
        }

        rows.push(item);
        affected.push(item);
      }
      return affected;
    };

    const builder: any = {
      values(vals: any) {
        payload = Array.isArray(vals) ? vals : [vals];
        return builder;
      },
      onConflictDoNothing() {
        conflictMode = 'nothing';
        return builder;
      },
      onConflictDoUpdate(opts: { target: any; set: Record<string, any> }) {
        conflictMode = 'update';
        const targets = Array.isArray(opts?.target) ? opts.target : opts?.target ? [opts.target] : [];
        conflictTargetProps = targets
          .map((t) => resolvePropKey(targetTable, t))
          .filter(Boolean);
        conflictSet = opts?.set || {};
        return builder;
      },
      returning() {
        return builder;
      },
      then(onFulfilled: any, onRejected: any) {
        return execute().then(onFulfilled, onRejected);
      },
    };
    return builder;
  };

  const makeUpdateBuilder = (table: any) => {
    const targetTable = getTableName(table);
    let setVals: Record<string, any> = {};
    let whereCond: any = null;

    const execute = async () => {
      const rows = getRows(targetTable);
      const updatedRows: any[] = [];
      for (let i = 0; i < rows.length; i++) {
        if (!whereCond || matchesCondition(rows[i], whereCond, targetTable)) {
          const next = { ...rows[i] };
          for (const [k, v] of Object.entries(setVals)) {
            if (v !== undefined) next[k] = v;
          }
          rows[i] = next;
          updatedRows.push(next);
        }
      }
      return updatedRows;
    };

    const builder: any = {
      set(vals: Record<string, any>) {
        setVals = vals || {};
        return builder;
      },
      where(cond: any) {
        whereCond = cond;
        return builder;
      },
      returning() {
        return builder;
      },
      then(onFulfilled: any, onRejected: any) {
        return execute().then(onFulfilled, onRejected);
      },
    };
    return builder;
  };

  const makeDeleteBuilder = (table: any) => {
    const targetTable = getTableName(table);
    let whereCond: any = null;

    const execute = async () => {
      const rows = getRows(targetTable);
      const remaining: any[] = [];
      const deleted: any[] = [];
      for (const r of rows) {
        if (!whereCond || matchesCondition(r, whereCond, targetTable)) {
          deleted.push(r);
        } else {
          remaining.push(r);
        }
      }
      store.set(targetTable, remaining);
      return deleted;
    };

    const builder: any = {
      where(cond: any) {
        whereCond = cond;
        return builder;
      },
      returning() {
        return builder;
      },
      then(onFulfilled: any, onRejected: any) {
        return execute().then(onFulfilled, onRejected);
      },
    };
    return builder;
  };

  return {
    select: (projection?: any) => makeSelectBuilder(projection),
    insert: (table: any) => makeInsertBuilder(table),
    update: (table: any) => makeUpdateBuilder(table),
    delete: (table: any) => makeDeleteBuilder(table),
  } as unknown as NodePgDatabase<typeof schema>;
}

let db: NodePgDatabase<typeof schema>;
let dbInitError: string | undefined;

if (hasDatabaseConfig) {
  try {
    const pool = createPool();
    db = drizzle(pool, { schema });
    global._dbMode = 'postgresql';
    pool
      .query(`ALTER TABLE diagnostic_scans ADD COLUMN IF NOT EXISTS client_ip text;`)
      .catch((err) => {
        console.warn('[PostgreSQL Pool] Auto-migration notice:', err.message);
      });
  } catch (err: any) {
    dbInitError = err?.message || String(err);
    if (isProdRuntime) {
      throw new Error(
        `[Database] FATAL: PostgreSQL initialization failed in production (${dbInitError}). In-memory Drizzle fallback is disabled.`
      );
    }
    console.warn('[AI Studio] Database initialization failed — using in-memory dev store:', err);
    global._dbMode = 'in-memory-dev';
    db = createInMemoryDrizzleMock();
  }
} else {
  if (isProdRuntime) {
    throw new Error(
      '[Database] FATAL: PostgreSQL is not configured in production. In-memory Drizzle fallback is disabled.'
    );
  }
  console.warn('[AI Studio] Database not connected — using in-memory Drizzle store (dev/test only)');
  global._dbMode = 'in-memory-dev';
  db = createInMemoryDrizzleMock();
}

export function getDatabaseStatus(): {
  mode: 'postgresql' | 'in-memory-dev';
  configured: boolean;
  isProduction: boolean;
  initError?: string;
} {
  return {
    mode: global._dbMode || 'in-memory-dev',
    configured: hasDatabaseConfig,
    isProduction: isProdRuntime,
    ...(dbInitError ? { initError: dbInitError } : {}),
  };
}

export async function verifyDatabaseConnection(): Promise<{
  mode: 'postgresql' | 'in-memory-dev';
  connected: boolean;
  latencyMs: number;
  error?: string;
}> {
  const start = Date.now();
  if (global._dbMode === 'postgresql' && global._postgresPool) {
    try {
      await global._postgresPool.query('SELECT 1');
      return {
        mode: 'postgresql',
        connected: true,
        latencyMs: Date.now() - start,
      };
    } catch (err: any) {
      const msg = err?.message || 'PostgreSQL ping failed';
      if (isProdRuntime) {
        throw new Error(`[Database] FATAL: PostgreSQL connection unavailable in production: ${msg}`);
      }
      return {
        mode: 'postgresql',
        connected: false,
        latencyMs: Date.now() - start,
        error: msg,
      };
    }
  }

  if (isProdRuntime) {
    throw new Error('[Database] FATAL: PostgreSQL pool unavailable in production.');
  }

  return {
    mode: 'in-memory-dev',
    connected: true,
    latencyMs: Date.now() - start,
  };
}

export async function closeDatabasePool(): Promise<void> {
  if (global._postgresPool) {
    await global._postgresPool.end();
    global._postgresPool = undefined;
  }
}

export { db };
