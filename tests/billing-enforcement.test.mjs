import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

const read = path => readFile(new URL(`../${path}`, import.meta.url), 'utf8')

test('free workspace routes keep authentication and remove subscription gates', async () => {
  for (const file of ['lib/auth.ts', 'app/api/analyst/route.ts', 'app/api/analyst/memory/route.ts', 'app/api/import/deals/import/route.ts']) {
    const source = await read(file)
    assert.match(source, /auth\.getUser/)
    assert.match(source, /firm_id/)
    assert.doesNotMatch(source, /assertFirmAccess|stripe_subscription_status|trial_ends_at/)
  }
})

test('broker portal access depends on workspace opt-in', async () => {
  for (const file of ['app/api/portal/submit/route.ts', 'app/submit/[slug]/page.tsx']) {
    const source = await read(file)
    assert.match(source, /if \([^\n]+broker_portal_enabled/)
    assert.doesNotMatch(source, /getAccessState|stripe_subscription_status|trial_ends_at/)
  }
})

test('new customers have no checkout and legacy admins can manage subscriptions', async () => {
  assert.equal(existsSync(new URL('../app/api/stripe/checkout/route.ts', import.meta.url)), false)
  const settings = await read('app/(app)/settings/page.tsx')
  assert.match(settings, /const showBilling = isAdmin && Boolean\(subscriptionId\)/)
  assert.match(await read('components/settings/BillingSettings.tsx'), /\/api\/stripe\/cancel/)
})
