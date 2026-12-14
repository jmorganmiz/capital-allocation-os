import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const read = (file) => fs.readFileSync(path.join(ROOT, file), 'utf8')
const migration = read('supabase/migrations/024_closed_loop_operations.sql')
const publicAccess = read('supabase/migrations/037_self_serve_underwriting.sql')
const sourcing = read('lib/actions/sourcing.ts')
const sourcingMatch = read('lib/sourcing-match.mjs')
const actuals = read('lib/actions/portfolio-actuals.ts')
const quality = read('components/settings/UnderwritingQualityLab.tsx')
const analyst = read('app/api/analyst/route.ts')
const sourcingPromotion = read('supabase/migrations/026_atomic_sourcing_promotion.sql')

test('new and existing firms receive three monthly Full Underwrites without enrollment', () => {
  assert.match(migration, /AFTER INSERT ON public\.firms/)
  assert.match(publicAccess, /VALUES \(NEW\.id, 'underwriting_pro', true, 3\)/)
  assert.match(publicAccess, /SELECT id, 'underwriting_pro', true, 3 FROM public\.firms/)
  assert.match(publicAccess, /ON CONFLICT \(firm_id\) DO UPDATE/)
  assert.match(publicAccess, /REVOKE EXECUTE ON FUNCTION public\.approve_underwriting_access_request/)
})

test('public allowance is atomic and survives deal deletion', () => {
  assert.match(publicAccess, /FOR UPDATE/)
  assert.match(publicAccess, /date_trunc\('month', now\(\), 'UTC'\)/)
  assert.match(publicAccess, /FROM public\.full_underwrite_allowance_usage/)
  assert.match(publicAccess, /AFTER DELETE ON public\.underwriting_runs/)
  assert.match(publicAccess, /security_invoker = true/)
  assert.match(publicAccess, /UNION ALL\s+SELECT firm_id, created_at, credits FROM public\.deleted_full_underwrite_credits/)
  assert.match(publicAccess, /NOT \(status IN \('failed', 'canceled'\) AND credits_settled = 0\)/)
  assert.match(publicAccess, /REVOKE ALL ON FUNCTION public\.reserve_full_underwrite_run.*FROM PUBLIC, anon, authenticated/)
})

test('property finder is controlled ingestion with duplicate and buy-box checks', () => {
  assert.match(sourcing, /\['http:', 'https:'\]/)
  assert.doesNotMatch(sourcing, /fetch\(/)
  assert.match(sourcing, /Possible duplicate in firm memory/)
  assert.match(sourcingMatch, /Asset type matches buy box/)
  assert.match(sourcing, /matchAgainstBuyBoxes/)
  assert.match(sourcing, /Resolve the possible duplicate before promoting/)
  assert.match(sourcingPromotion, /'sourcing_promoted'/)
  assert.match(sourcingPromotion, /FOR UPDATE/)
  assert.match(sourcingPromotion, /POSSIBLE_DUPLICATE/)
  assert.match(sourcingPromotion, /GRANT EXECUTE.*service_role/)
  assert.match(sourcing, /autoScoreDeal/)
  assert.match(analyst, /from\('sourcing_opportunities'\)/)
  assert.match(analyst, /answerSourcing/)
})

test('actuals preserve the underwritten case and create dated observations', () => {
  assert.match(migration, /UNIQUE \(deal_id, period_date\)/)
  assert.match(migration, /portfolio_actuals_select/)
  assert.doesNotMatch(migration, /portfolio_actuals_insert/)
  assert.match(actuals, /onConflict: 'deal_id,period_date'/)
  assert.match(actuals, /eq\('id', dealId\).*eq\('firm_id', profile\.firm_id\)/s)
  assert.match(analyst, /from\('portfolio_actuals'\)/)
  assert.match(analyst, /answerActuals/)
})

test('OM quality metrics are grounded in analyst-reviewed production facts', () => {
  assert.match(quality, /Production evidence only/)
  assert.match(quality, /metrics\.reviewed \/ metrics\.facts/)
  assert.match(quality, /metrics\.approved \/ metrics\.reviewed/)
  assert.match(quality, /20 real runs/)
})
