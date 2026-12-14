import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import test from 'node:test'
import * as cryptoModule from 'node:crypto'
import ts from 'typescript'
import { fileURLToPath } from 'node:url'

const { generateKeyPairSync, sign, timingSafeEqual } = cryptoModule
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const read = (file) => fs.readFileSync(path.join(ROOT, file), 'utf8')
const route = fs.readFileSync(path.join(ROOT, 'app/api/cron/underwriting/route.ts'), 'utf8')
const preflight = fs.readFileSync(path.join(ROOT, 'lib/actions/underwriting-room.ts'), 'utf8')
const full = fs.readFileSync(path.join(ROOT, 'lib/actions/full-underwrite.ts'), 'utf8')
const capability = fs.readFileSync(path.join(ROOT, 'lib/internal/underwriting-worker.ts'), 'utf8')
const vercel = JSON.parse(fs.readFileSync(path.join(ROOT, 'vercel.json'), 'utf8'))

test('underwriting cron is authenticated and bounded', () => {
  assert.match(route, /process\.env\.CRON_SECRET/)
  assert.match(route, /timingSafeEqual/)
  assert.match(route, /MAX_RUNS_PER_SWEEP = 8/)
  assert.match(route, /MAX_STEPS_PER_RUN = 12/)
  assert.match(route, /MAX_SWEEP_MS = 45 \* 1000/)
  assert.deepEqual(vercel.crons, [{ path: '/api/cron/underwriting', schedule: '0 5 * * *' }])
})

test('stalled work is requeued atomically and stops after three attempts', () => {
  assert.match(route, /WORKER_STALE_REQUEUED/)
  assert.match(route, /WORKER_STALLED_MAX_ATTEMPTS/)
  assert.match(route, /\.eq\('id', step\.id\)\.eq\('status', 'running'\)/)
  assert.match(route, /step\.attempts >= 3/)
})

test('recovery processes a Full Underwrite left queued before its first step', async () => {
  const token = 'local-test-recovery-token'
  const workerCapability = Symbol('test worker')
  const processed = []
  const admin = {
    from(table) {
      const query = {
        status: null,
        parentStatuses: [],
        select() { return this },
        eq(column, value) { if (column === 'status') this.status = value; return this },
        in(column, values) { if (column === 'underwriting_runs.status') this.parentStatuses = values; return this },
        lt() { return this },
        order() { return this },
        async limit() {
          return {
            data: table === 'underwriting_steps' && this.status === 'queued' && this.parentStatuses.includes('queued')
              ? [{ run_id: 'queued-run' }]
              : [],
          }
        },
        async single() { return { data: { run_type: 'full_underwrite', status: 'queued' } } },
      }
      return query
    },
  }
  const imports = {
    'node:crypto': { timingSafeEqual },
    'next/server': { NextResponse: { json: Response.json } },
    '@/lib/internal/github-recovery-auth': { isGitHubRecoveryToken: async () => false },
    '@/lib/supabase/server': { createAdminClient: () => admin },
    '@/lib/internal/underwriting-worker': { INTERNAL_UNDERWRITING_WORKER: workerCapability },
    '@/lib/actions/underwriting-room': { processNextUnderwritingStep: assert.fail },
    '@/lib/actions/full-underwrite': {
      async processNextFullUnderwriteStep(id, capability) {
        assert.equal(capability, workerCapability)
        processed.push(id)
        return { steps: [{ status: 'completed' }] }
      },
    },
  }
  const compiled = ts.transpileModule(route, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText
  const exports = {}
  new Function('require', 'exports', 'process', compiled)(
    (name) => imports[name], exports, { env: { CRON_SECRET: token } },
  )
  const response = await exports.GET(new Request('https://example.test/api/cron/underwriting', {
    headers: { authorization: `Bearer ${token}` },
  }))
  const result = await response.json()

  assert.equal(response.status, 200)
  assert.deepEqual(processed, ['queued-run'])
  assert.equal(result.runsVisited, 1)
  assert.equal(result.stepsProcessed, 1)
})

test('background processing uses a non-serializable internal capability', () => {
  assert.match(capability, /Symbol\('internal-underwriting-worker'\)/)
  assert.match(preflight, /workerContext === INTERNAL_UNDERWRITING_WORKER/)
  assert.match(full, /workerContext === INTERNAL_UNDERWRITING_WORKER/)
  assert.match(route, /processNextUnderwritingStep\(runId, INTERNAL_UNDERWRITING_WORKER\)/)
  assert.match(route, /processNextFullUnderwriteStep\(runId, INTERNAL_UNDERWRITING_WORKER\)/)
})
test('platform admins can monitor and requeue underwriting runs', () => {
  const adminPage = read('app/admin/underwriting/page.tsx')
  const monitor = read('components/admin/UnderwritingOpsMonitor.tsx')
  const platformAdmin = read('lib/actions/platform-admin.ts')

  assert.match(adminPage, /UnderwritingOpsMonitor/)
  assert.match(adminPage, /Underwriting operations/)
  assert.match(monitor, /Underwriting operations/)
  assert.match(monitor, /runNeedsAttention/)
  assert.match(monitor, /Requeue run/)
  assert.match(platformAdmin, /requeueUnderwritingRun/)
  assert.match(platformAdmin, /ADMIN_REQUEUED_STALE/)
  assert.match(platformAdmin, /eq\('run_id', runId\)/)
})

test('GitHub recovery authentication verifies the signature and pins the workflow identity', async () => {
  const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 })
  const mockJwk = { ...publicKey.export({ format: 'jwk' }), kid: 'test-key' }
  const url = 'https://token.actions.githubusercontent.com'
  const source = read('lib/internal/github-recovery-auth.ts')
  const compiled = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText
  const exports = {}
  const mockFetch = async (endpoint) => {
    assert.equal(endpoint, `${url}/.well-known/jwks`)
    return Response.json({ keys: [mockJwk] })
  }
  new Function('require', 'exports', 'fetch', compiled)(
    (name) => { assert.equal(name, 'node:crypto'); return cryptoModule },
    exports, mockFetch,
  )
  const b64 = (value) => Buffer.from(JSON.stringify(value)).toString('base64url')
  const now = Math.floor(Date.now() / 1000)
  const claims = {
    iss: url, aud: 'https://getdealstash.com/api/cron/underwriting', repository_id: '1172885962',
    workflow_ref: 'jmorganmiz/capital-allocation-os/.github/workflows/underwriting-recovery.yml@refs/heads/main',
    ref: 'refs/heads/main', event_name: 'schedule', nbf: now, exp: now + 300,
  }
  const token = (overrides = {}) => {
    const data = `${b64({ alg: 'RS256', kid: mockJwk.kid })}.${b64({ ...claims, ...overrides })}`
    return `${data}.${sign('RSA-SHA256', Buffer.from(data), privateKey).toString('base64url')}`
  }
  assert.equal(await exports.isGitHubRecoveryToken(token()), true)
  assert.equal(await exports.isGitHubRecoveryToken(token({ repository_id: '123' })), false)
  assert.equal(await exports.isGitHubRecoveryToken(token({ aud: 'other' })), false)
  assert.equal(await exports.isGitHubRecoveryToken(token({ exp: now - 1 })), false)
  assert.equal(await exports.isGitHubRecoveryToken(token({ event_name: 'pull_request' })), false)
  assert.equal(await exports.isGitHubRecoveryToken(token().replace(/\.[^.]+$/, '.invalid')), false)
})
