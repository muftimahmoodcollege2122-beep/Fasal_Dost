import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import { assertDatabaseConfigForRuntime } from '../../src/db/index';
import { StorageService } from '../../server/modules/storage/storage.service';
import { HybridRedisCache } from '../../server/core/redis';
import {
  AI_LIMITS,
  AiTimeoutError,
  OPENROUTER_FALLBACK_MODELS,
  ProviderCircuitTracker,
  VALID_GEMINI_TTS_MODELS,
  VALID_GEMINI_VISION_MODELS,
  buildTokenUsage,
  estimateCallCostUsd,
  retryWithBackoff,
  withTimeout,
} from '../../server/ai/ai.reliability';
import { AiOrchestratorService } from '../../server/ai/ai.orchestrator';

const VALID_SAMPLE_BASE64 = 'A'.repeat(600);
const VALID_CLINICAL_JSON = JSON.stringify({
  crop_detected_en: 'Wheat',
  crop_detected_localized: 'Wheat',
  is_healthy: false,
  overall_confidence: 92,
  rejection_code: 'NONE',
  diseases: [
    {
      disease_name_en: 'Leaf Rust',
      disease_name_localized: 'Leaf Rust',
      severity: 'high',
      confidence: 92,
      description_en: 'Pustules on upper leaf blade',
      description_localized: 'Pustules on upper leaf blade',
      symptoms_en: ['Orange-brown uredinia'],
      symptoms_localized: ['Orange-brown uredinia'],
      treatment_en: ['Apply Propiconazole foliar spray'],
      treatment_localized: ['Apply Propiconazole foliar spray'],
      urgency_en: 'Treat within 48 hours',
      urgency_localized: 'Treat within 48 hours',
    },
  ],
  prevention_en: 'Plant rust-resistant varieties.',
  prevention_localized: 'Plant rust-resistant varieties.',
});

// ── Priority 1: PostgreSQL Truth & Scoped Firestore ───────────────────────────

test('Priority 1: firebase-blueprint.json strictly scopes Firestore to ClientPreferences', () => {
  const blueprintPath = path.resolve(process.cwd(), 'firebase-blueprint.json');
  const raw = JSON.parse(fs.readFileSync(blueprintPath, 'utf8'));

  assert.deepEqual(Object.keys(raw.entities || {}), ['ClientPreferences']);
  assert.deepEqual(Object.keys(raw.firestore || {}), ['/client_preferences/{userId}']);
});

test('Priority 1: firestore.rules denies canonical PostgreSQL collections and restricts client_preferences', () => {
  const rulesPath = path.resolve(process.cwd(), 'firestore.rules');
  const rules = fs.readFileSync(rulesPath, 'utf8');

  assert.match(rules, /match \/{document=\*\*} \{\s*allow read, write: if false;/);
  assert.match(rules, /match \/client_preferences\/\{userId\}/);
  for (const blocked of ['/users/{id}', '/listings/{id}', '/scans/{id}', '/farms/{id}', '/subscriptions/{id}']) {
    assert.ok(rules.includes(`match ${blocked}`), `Missing explicit deny block for ${blocked}`);
  }
});

// ── Priority 2: No Silent In-Memory DB Fallback in Production ─────────────────

test('Priority 2: production throws fatally when PostgreSQL config is missing; dev permits fallback', () => {
  assert.throws(
    () => assertDatabaseConfigForRuntime({ NODE_ENV: 'production' }),
    /PostgreSQL configuration.*required in production/i
  );

  const prodOk = assertDatabaseConfigForRuntime({
    NODE_ENV: 'production',
    DATABASE_URL: 'postgres://user:pass@db.internal:5432/fasaldost',
  });
  assert.deepEqual(prodOk, { isProduction: true, hasConfig: true });

  const devOk = assertDatabaseConfigForRuntime({ NODE_ENV: 'development' });
  assert.deepEqual(devOk, { isProduction: false, hasConfig: false });
});

// ── Priority 3: Durable S3 Storage Mandatory in Production ────────────────────

test('Priority 3: StorageService refuses local /public/uploads fallback in production', async () => {
  const prodWithoutS3 = new StorageService({ NODE_ENV: 'production' });
  const status = prodWithoutS3.getStorageStatus({ NODE_ENV: 'production' });

  assert.equal(status.mode, 'misconfigured-production');
  assert.equal(status.durable, false);
  assert.equal(status.ready, false);

  assert.throws(
    () => prodWithoutS3.assertDurableStorageForProduction({ NODE_ENV: 'production' }),
    (err: any) => err?.code === 'DURABLE_STORAGE_REQUIRED' && err?.statusCode === 503
  );

  await assert.rejects(
    () =>
      prodWithoutS3.uploadMedia(
        'crops',
        `data:image/jpeg;base64,${Buffer.from('fake-jpeg-bytes').toString('base64')}`,
        'leaf.jpg'
      ),
    (err: any) => err?.code === 'DURABLE_STORAGE_REQUIRED'
  );

  const prodWithS3 = new StorageService({
    NODE_ENV: 'production',
    S3_BUCKET: 'fasaldost-media',
    S3_ACCESS_KEY_ID: 'key',
    S3_SECRET_ACCESS_KEY: 'secret',
  });
  const readyStatus = prodWithS3.getStorageStatus({ NODE_ENV: 'production' });
  assert.equal(readyStatus.mode, 's3-cloud');
  assert.equal(readyStatus.durable, true);
  assert.equal(readyStatus.ready, true);

  const devStorage = new StorageService({ NODE_ENV: 'development' });
  assert.deepEqual(devStorage.getStorageStatus({ NODE_ENV: 'development' }), {
    mode: 'local-dev-only',
    durable: false,
    ready: true,
  });
});

// ── Priority 4: Distributed Redis Required for Critical Operations in Prod ────

test('Priority 4: HybridRedisCache rejects distributed ops in production when Redis is unavailable', async () => {
  const prodRedis = new HybridRedisCache({ NODE_ENV: 'production' });
  assert.equal(prodRedis.getBackendMode(), 'unavailable-production');
  assert.equal(prodRedis.getDetailedStatus().distributedSafe, false);

  // Non-critical cache returns null instead of divergent local memory
  assert.equal(await prodRedis.get('any-key'), null);

  await assert.rejects(
    () => prodRedis.verifyConnection(),
    (err: any) => err?.code === 'DISTRIBUTED_REDIS_UNAVAILABLE'
  );
  await assert.rejects(
    () => prodRedis.getDistributed('quota:u1'),
    (err: any) => err?.code === 'DISTRIBUTED_REDIS_UNAVAILABLE'
  );
  await assert.rejects(
    () => prodRedis.setDistributed('otp:a@b.com', { code: '123456' }, 300),
    (err: any) => err?.code === 'DISTRIBUTED_REDIS_UNAVAILABLE'
  );
  await assert.rejects(
    () => prodRedis.incrWithTtl('quota:ip:1.2.3.4', 86400),
    (err: any) => err?.code === 'DISTRIBUTED_REDIS_UNAVAILABLE'
  );
  await assert.rejects(
    () => prodRedis.acquireLock('lock:sub:1', 5000),
    (err: any) => err?.code === 'DISTRIBUTED_REDIS_UNAVAILABLE'
  );
});

test('Priority 4: HybridRedisCache dev mode supports atomic counters and lock mutual exclusion', async () => {
  const devRedis = new HybridRedisCache({ NODE_ENV: 'development' });
  assert.equal(devRedis.getBackendMode(), 'memory-fallback');

  const count1 = await devRedis.incrWithTtl('quota:test-ip', 60);
  const count2 = await devRedis.incrWithTtl('quota:test-ip', 60);
  assert.equal(count1, 1);
  assert.equal(count2, 2);

  const lock1 = await devRedis.acquireLock('lock:order:42', 5000);
  assert.ok(lock1);
  const lock2 = await devRedis.acquireLock('lock:order:42', 5000);
  assert.equal(lock2, null);

  await devRedis.releaseLock('lock:order:42', lock1);
  const lock3 = await devRedis.acquireLock('lock:order:42', 5000);
  assert.ok(lock3);
  await devRedis.releaseLock('lock:order:42', lock3);
});

// ── Priority 5: AI Reliability, Models, Timeouts, Circuits & Failover ─────────

test('Priority 5: Active Gemini/OpenRouter model lists exclude invalid model identifiers', () => {
  const allGemini = [...VALID_GEMINI_VISION_MODELS, ...VALID_GEMINI_TTS_MODELS];
  assert.ok(!allGemini.includes('gemini-3.8-flash' as any));
  assert.ok(!allGemini.includes('gemini-3.1-flash-lite' as any));
  assert.ok(VALID_GEMINI_VISION_MODELS.includes('gemini-4-hydrogen'));
  assert.ok(VALID_GEMINI_TTS_MODELS.includes('gemini-3.8-flash-lite-tts'));
  assert.ok(OPENROUTER_FALLBACK_MODELS.length >= 2);
});

test('Priority 5: withTimeout and retryWithBackoff handle timeouts and transient retries properly', async () => {
  await assert.rejects(
    () => withTimeout(new Promise((r) => setTimeout(() => r('ok'), 200)), 25, 'slow-op'),
    (err: any) => err instanceof AiTimeoutError && err.code === 'AI_TIMEOUT'
  );

  let transientAttempts = 0;
  const recovered = await retryWithBackoff(
    async () => {
      transientAttempts++;
      if (transientAttempts === 1) {
        const err: any = new Error('Rate limited');
        err.status = 429;
        throw err;
      }
      return 'success';
    },
    { maxAttempts: 3, baseDelayMs: 50 }
  );
  assert.equal(recovered, 'success');
  assert.equal(transientAttempts, 2);

  let clientErrAttempts = 0;
  await assert.rejects(
    () =>
      retryWithBackoff(
        async () => {
          clientErrAttempts++;
          const err: any = new Error('Bad Request');
          err.status = 400;
          throw err;
        },
        { maxAttempts: 3, baseDelayMs: 50 }
      ),
    /Bad Request/
  );
  assert.equal(clientErrAttempts, 1);
});

test('Priority 5: ProviderCircuitTracker opens after threshold, tracks USD costs, and recovers', () => {
  const tracker = new ProviderCircuitTracker(2, 5000);
  const t0 = 10_000;

  assert.equal(tracker.isAvailable('gemini', t0), true);
  tracker.recordFailure('gemini', 200, new AiTimeoutError('gemini', 25000), t0);
  assert.equal(tracker.isAvailable('gemini', t0 + 100), true);

  tracker.recordFailure('gemini', 300, new Error('503'), t0 + 200);
  assert.equal(tracker.isAvailable('gemini', t0 + 300), false);
  assert.equal(tracker.isAvailable('gemini', t0 + 5300), true);

  const usage = buildTokenUsage('gemini-4-hydrogen', 1000, 500, 1500);
  assert.equal(usage.estimatedCostUsd, estimateCallCostUsd('gemini-4-hydrogen', 1000, 500));
  tracker.recordSuccess('gemini', 450, usage);

  const [geminiSnap] = tracker.getSnapshots(['gemini'], t0 + 5400);
  assert.equal(geminiSnap.circuitState, 'closed');
  assert.equal(geminiSnap.timeouts, 1);
  assert.equal(geminiSnap.totalInputTokens, 1000);
  assert.equal(geminiSnap.totalOutputTokens, 500);
  assert.ok(geminiSnap.estimatedCostUsd > 0);
});

test('Priority 5: AiOrchestratorService caps oversized inputs and fails over cleanly on provider or schema failure', async () => {
  const tracker = new ProviderCircuitTracker(2, 60_000);
  let geminiCalls = 0;
  let openRouterCalls = 0;

  const orchestrator = new AiOrchestratorService({
    circuitTracker: tracker,
    externalServiceUrl: '',
    geminiProvider: {
      isConfigured: () => true,
      analyzeCropImage: async () => {
        geminiCalls++;
        if (geminiCalls === 1) {
          return {
            rawText: 'NOT VALID JSON AT ALL',
            provider: 'gemini',
            model: 'gemini-4-hydrogen',
          };
        }
        throw new AiTimeoutError('Gemini', AI_LIMITS.VISION_TIMEOUT_MS);
      },
      translateStructuredJson: async () => null,
      synthesizeSpeech: async () => null,
    },
    openRouterProvider: {
      analyzeCropImage: async () => {
        openRouterCalls++;
        return {
          rawText: VALID_CLINICAL_JSON,
          provider: 'openrouter',
          model: 'google/gemini-2.5-flash',
          usage: buildTokenUsage('google/gemini-2.5-flash', 800, 400, 1200),
        };
      },
    },
  });

  // Oversized image rejected before hitting AI providers
  const oversized = 'A'.repeat(AI_LIMITS.MAX_IMAGE_BASE64_CHARS + 10);
  await assert.rejects(
    () =>
      orchestrator.diagnoseCropLeaf({
        imageBase64: `data:image/jpeg;base64,${oversized}`,
        language: 'en',
        openRouterApiKey: '',
      }),
    (err: any) => err?.code === 'IMAGE_TOO_LARGE' && err?.statusCode === 413
  );

  // Call 1: Gemini returns invalid JSON -> schema validation triggers failover to OpenRouter
  const prevOrKey = process.env.OPENROUTER_API_KEY;
  process.env.OPENROUTER_API_KEY = 'sk-or-test-key-123456789';
  try {
    const res1 = await orchestrator.diagnoseCropLeaf({
      imageBase64: `data:image/jpeg;base64,${VALID_SAMPLE_BASE64}`,
      language: 'en',
    });
    assert.equal(res1.diagnosis.ai_provider, 'openrouter');
    assert.equal(res1.diagnosis.crop_detected_en, 'Wheat');
    assert.equal(res1.usage?.totalTokens, 1200);
    assert.equal(geminiCalls, 1);
    assert.equal(openRouterCalls, 1);

    // Call 2: Gemini throws timeout -> 2nd consecutive failure opens Gemini circuit, fails over to OpenRouter
    const res2 = await orchestrator.diagnoseCropLeaf({
      imageBase64: `data:image/jpeg;base64,${VALID_SAMPLE_BASE64}`,
      language: 'en',
    });
    assert.equal(res2.diagnosis.ai_provider, 'openrouter');
    assert.equal(geminiCalls, 2);
    assert.equal(openRouterCalls, 2);

    // Call 3: Gemini circuit is now OPEN -> skipped immediately, goes straight to OpenRouter
    const res3 = await orchestrator.diagnoseCropLeaf({
      imageBase64: `data:image/jpeg;base64,${VALID_SAMPLE_BASE64}`,
      language: 'en',
    });
    assert.equal(res3.diagnosis.ai_provider, 'openrouter');
    assert.equal(geminiCalls, 2, 'Open circuit should prevent calling failing Gemini again');
    assert.equal(openRouterCalls, 3);
  } finally {
    if (prevOrKey === undefined) {
      delete process.env.OPENROUTER_API_KEY;
    } else {
      process.env.OPENROUTER_API_KEY = prevOrKey;
    }
  }
});

// ── Delivery System: EAS + Vite CDN + NestJS Rolling Deployments ──────────────

test('Delivery System: Mobile uses fingerprint runtimeVersion and defines EAS Build/Update scripts', () => {
  const appJson = JSON.parse(
    fs.readFileSync(path.resolve(process.cwd(), 'mobile/app.json'), 'utf8')
  );
  const mobilePkg = JSON.parse(
    fs.readFileSync(path.resolve(process.cwd(), 'mobile/package.json'), 'utf8')
  );

  assert.equal(appJson.expo?.runtimeVersion?.policy, 'fingerprint');
  assert.equal(appJson.expo?.updates?.enabled, true);
  assert.ok(mobilePkg.scripts['build:android']);
  assert.ok(mobilePkg.scripts['build:ios']);
  assert.ok(mobilePkg.scripts['ota:production']);
});

test('Delivery System: Web CDN headers, Dockerfile rolling entrypoint, and CI/CD workflow exist', () => {
  const headers = fs.readFileSync(path.resolve(process.cwd(), 'public/_headers'), 'utf8');
  assert.match(headers, /\/version\.json[\s\S]*no-store/);
  assert.match(headers, /\/assets\/\*[\s\S]*immutable/);

  const dockerfile = fs.readFileSync(path.resolve(process.cwd(), 'Dockerfile'), 'utf8');
  assert.match(dockerfile, /COPY --from=builder \/app\/drizzle/);
  assert.match(dockerfile, /COPY --from=builder \/app\/shared/);
  assert.match(dockerfile, /docker-entrypoint\.sh/);
  assert.match(dockerfile, /HEALTHCHECK/);

  const workflow = fs.readFileSync(
    path.resolve(process.cwd(), '.github/workflows/delivery-pipeline.yml'),
    'utf8'
  );
  assert.match(workflow, /backend-deploy:/);
  assert.match(workflow, /web-cdn-deploy:/);
  assert.match(workflow, /mobile-eas-delivery:/);
});

