import { createClient } from '@/lib/supabase/server'
import StagesSettings from '@/components/settings/StagesSettings'
import KillReasonsSettings from '@/components/settings/KillReasonsSettings'
import TeamSettings from '@/components/settings/TeamSettings'
import BillingSettings from '@/components/settings/BillingSettings'
import ScoringCriteriaSettings from '@/components/settings/ScoringCriteriaSettings'
import { getAllScoringCriteria } from '@/lib/actions/scoring'
import { getStripe } from '@/lib/stripe'
import BuyBoxSettings from '@/components/settings/BuyBoxSettings'
import { getBuyBoxes } from '@/lib/actions/buybox'
import FirmMemorySettings from '@/components/settings/FirmMemorySettings'
import UnderwritingAccessCard from '@/components/settings/UnderwritingAccessCard'
import UnderwritingQualityLab from '@/components/settings/UnderwritingQualityLab'
import BrokerPortalSettings from '@/components/settings/BrokerPortalSettings'

export default async function SettingsPage() {
  const supabase = await createClient()

  const { data: { user } } = await supabase.auth.getUser()

  const { data: profile } = await supabase
    .from('profiles')
    .select('firm_id, role, firms(name, stripe_subscription_id, broker_portal_enabled, inbox_slug)')
    .eq('id', user?.id ?? '')
    .single()

  const firmId = profile?.firm_id ?? ''
  const firmName = (profile?.firms as any)?.name ?? 'My Firm'
  const subscriptionId = (profile?.firms as any)?.stripe_subscription_id as string | null
  const isAdmin = profile?.role === 'admin'
  const showBilling = isAdmin && Boolean(subscriptionId)
  const inboxSlug = (profile?.firms as any)?.inbox_slug as string | null
  const brokerPortalEnabled = Boolean((profile?.firms as any)?.broker_portal_enabled)
  const portalUrl = inboxSlug
    ? `${process.env.NEXT_PUBLIC_SITE_URL ?? 'https://getdealstash.com'}/submit/${inboxSlug}`
    : null

  // Check if cancellation is already scheduled
  let cancelAtPeriodEnd = false
  let currentPeriodEnd: number | null = null
  if (showBilling && subscriptionId) {
    try {
      const stripe = getStripe()
      const sub = await stripe.subscriptions.retrieve(subscriptionId)
      cancelAtPeriodEnd = sub.cancel_at_period_end
      // current_period_end moved to subscription item level in Stripe v16+
      currentPeriodEnd = sub.items.data[0]?.current_period_end ?? null
    } catch {
      // Stripe unavailable or invalid subscription — degrade gracefully
    }
  }

  const [
    { data: stages },
    { data: killReasons },
    { data: members },
    { data: invites },
    { data: checklistItems },
    scoringResult,
    buyBoxResult,
    { data: firmMemories },
    { data: underwritingEntitlement },
    { data: underwritingAccessRequest },
    { data: underwritingFacts },
  ] = await Promise.all([
    supabase.from('deal_stages').select('*').order('position'),
    supabase.from('kill_reasons').select('*').order('position'),
    supabase.from('profiles').select('id, full_name, email, role, created_at').eq('firm_id', firmId),
    supabase.from('invites').select('id, email, created_at, accepted_at').eq('firm_id', firmId).order('created_at', { ascending: false }),
    supabase.from('stage_checklist_items').select('*').order('position'),
    getAllScoringCriteria(),
    getBuyBoxes(),
    supabase
      .from('firm_memories')
      .select('id, source_question, content, feedback_type, tags, created_at, updated_at')
      .eq('firm_id', firmId)
      .in('feedback_type', ['saved', 'correction', 'firm_rule'])
      .order('updated_at', { ascending: false }),
    supabase.from('firm_entitlements').select('*').eq('firm_id', firmId).maybeSingle(),
    supabase.from('underwriting_access_requests').select('*').eq('firm_id', firmId).maybeSingle(),
    supabase.from('underwriting_assumptions').select('run_id, approval_status, source_type, confidence').eq('firm_id', firmId).limit(5000),
  ])
  const underwritingPeriodStart = underwritingEntitlement?.current_period_start ?? new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString()
  const underwritingPeriodEnd = underwritingEntitlement?.current_period_end ?? new Date(new Date().getFullYear(), new Date().getMonth() + 1, 1).toISOString()
  const { data: underwritingUsageRuns } = underwritingEntitlement?.underwriting_enabled
    ? await supabase.from('underwriting_runs')
      .select('status, credits_reserved, credits_settled')
      .eq('run_type', 'full_underwrite')
      .like('model_version', 'full-underwrite-billable-%')
      .gte('created_at', underwritingPeriodStart)
      .lt('created_at', underwritingPeriodEnd)
    : { data: [] }
  const underwritingAllowance = underwritingEntitlement?.monthly_underwrite_allowance ?? 0
  const underwritingCreditsUsed = (underwritingUsageRuns ?? [])
    .filter((item) => !(item.status === 'failed' || item.status === 'canceled') || item.credits_settled > 0)
    .reduce((total, item) => total + Number(item.credits_reserved), 0)
  const documentFacts = (underwritingFacts ?? []).filter((fact) => ['om_stated', 'rent_roll', 't12', 'public_record', 'analyst_override'].includes(fact.source_type))
  const reviewedFacts = documentFacts.filter((fact) => fact.approval_status !== 'needs_review')
  const confidenceValues = documentFacts.map((fact) => Number(fact.confidence)).filter(Number.isFinite)
  const qualityMetrics = {
    runs: new Set(documentFacts.map((fact) => fact.run_id)).size,
    facts: documentFacts.length,
    reviewed: reviewedFacts.length,
    approved: reviewedFacts.filter((fact) => fact.approval_status === 'approved').length,
    rejected: reviewedFacts.filter((fact) => fact.approval_status === 'rejected').length,
    revised: documentFacts.filter((fact) => fact.source_type === 'analyst_override').length,
    averageConfidence: confidenceValues.length ? confidenceValues.reduce((total, value) => total + value, 0) / confidenceValues.length : null,
  }

  return (
    <div className="app-page">
      <div className="app-page-header">
        <p className="app-eyebrow">Workspace</p>
        <h1 className="app-title">Settings</h1>
        <p className="app-subtitle">Manage your firm configuration, team, and pipeline rules.</p>
      </div>

      <div className="app-settings-grid">
        <nav className="app-settings-nav" aria-label="Settings sections">
          <div className="px-3 py-2">
            <p style={{ color: 'var(--app-faint)', fontSize: '10px', fontWeight: 700, letterSpacing: '0.12em', textTransform: 'uppercase' }}>Configuration</p>
          </div>
          {showBilling && <a href="#billing">Billing</a>}
          <a href="#underwriting-beta">Underwriting Pro</a>
          <a href="#quality-lab">OM Quality</a>
          <a href="#team">Team</a>
          <a href="#broker-portal">Broker Portal</a>
          <a href="#buy-box">Buy Box</a>
          <a href="#firm-memory">Firm Memory</a>
          <a href="#pipeline-rules">Pipeline</a>
          <a href="#kill-reasons">Kill Reasons</a>
          <a href="#scoring">Scoring</a>
          <div className="mt-2 rounded-lg p-3" style={{ background: 'rgba(82,102,235,0.08)', border: '1px solid rgba(82,102,235,0.18)' }}>
            <p style={{ color: 'var(--ghost-blue)', fontSize: '12px', fontWeight: 600 }}>Workspace rules</p>
            <p style={{ color: 'var(--app-faint)', fontSize: '11px', lineHeight: 1.5, marginTop: '4px' }}>These settings control how every deal is scored, staged, and remembered.</p>
          </div>
        </nav>

        <div className="app-settings-stack">
          {showBilling && (
            <section id="billing" className="app-section-anchor">
              <BillingSettings cancelAtPeriodEnd={cancelAtPeriodEnd} currentPeriodEnd={currentPeriodEnd} />
            </section>
          )}
          <section id="underwriting-beta" className="app-section-anchor">
            <UnderwritingAccessCard enabled={Boolean(underwritingEntitlement?.underwriting_enabled)} initialRequest={underwritingAccessRequest ?? null} />
            {underwritingEntitlement?.underwriting_enabled && (
              <div className="app-underwriting-usage">
                <div>
                  <p>Full Underwrite allowance</p>
                  <strong>{Math.max(0, underwritingAllowance - underwritingCreditsUsed)} remaining</strong>
                  <span>{underwritingCreditsUsed} of {underwritingAllowance} used or reserved this period</span>
                </div>
                <div className="app-underwriting-usage-track"><span style={{ width: `${underwritingAllowance ? Math.min(100, (underwritingCreditsUsed / underwritingAllowance) * 100) : 0}%` }} /></div>
                <small>Each approved package includes one Full Underwrite and two revisions. Failed or canceled runs do not consume the allowance.</small>
              </div>
            )}
          </section>
          <section id="quality-lab" className="app-section-anchor">
            <UnderwritingQualityLab metrics={qualityMetrics} />
          </section>
          <section id="team" className="app-section-anchor">
            <TeamSettings
              members={members ?? []}
              invites={invites ?? []}
              firmName={firmName}
            />
          </section>
          <section id="broker-portal" className="app-section-anchor">
            <BrokerPortalSettings enabled={brokerPortalEnabled} portalUrl={portalUrl} isAdmin={isAdmin} />
          </section>
          <section id="buy-box" className="app-section-anchor">
            <BuyBoxSettings buyBoxes={buyBoxResult.buyBoxes ?? []} />
          </section>
          <section id="firm-memory" className="app-section-anchor">
            <FirmMemorySettings initialMemories={(firmMemories ?? []) as any} />
          </section>
          <section id="pipeline-rules" className="app-section-anchor">
            <StagesSettings stages={stages ?? []} checklistItems={checklistItems ?? []} />
          </section>
          <section id="kill-reasons" className="app-section-anchor">
            <KillReasonsSettings killReasons={killReasons ?? []} />
          </section>
          <section id="scoring" className="app-section-anchor">
            <ScoringCriteriaSettings criteria={(scoringResult.criteria ?? []) as any} />
          </section>
        </div>
      </div>
    </div>
  )
}
