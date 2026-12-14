import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import UnderwritingOpsMonitor from '@/components/admin/UnderwritingOpsMonitor'
import { createAdminClient, createClient } from '@/lib/supabase/server'
import { isPlatformAdmin } from '@/lib/platform-admin'

export default async function UnderwritingAdminPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')
  if (!isPlatformAdmin(user.email)) notFound()

  const admin = createAdminClient()
  const { data: recentRuns } = await admin
    .from('underwriting_runs')
    .select('id, run_type, status, error_code, error_message, credits_reserved, credits_settled, created_at, updated_at, started_at, completed_at, firms(name), deals(title, market), underwriting_steps(status, attempts, started_at, error_code, error_message)')
    .in('run_type', ['preflight', 'full_underwrite'])
    .order('updated_at', { ascending: false })
    .limit(30)

  return (
    <div className="app-root min-h-screen">
      <main className="app-page">
        <div className="app-page-header">
          <p className="app-eyebrow">Platform operations</p>
          <h1 className="app-title">Underwriting operations</h1>
          <p className="app-subtitle">Monitor recent underwriting runs and requeue interrupted work.</p>
          <Link href="/settings" className="app-admin-back">Return to workspace</Link>
        </div>
        <UnderwritingOpsMonitor initialRuns={(recentRuns ?? []) as any} />
      </main>
    </div>
  )
}
