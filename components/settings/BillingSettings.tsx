'use client'

import { useState } from 'react'

interface Props {
  cancelAtPeriodEnd: boolean
  currentPeriodEnd: number | null
}

export default function BillingSettings({ cancelAtPeriodEnd: initialCancelAtPeriodEnd, currentPeriodEnd: initialPeriodEnd }: Props) {
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [showCancelConfirm, setShowCancelConfirm] = useState(false)
  const [cancelAtPeriodEnd, setCancelAtPeriodEnd] = useState(initialCancelAtPeriodEnd)
  const [currentPeriodEnd, setCurrentPeriodEnd] = useState(initialPeriodEnd)

  async function handleCancel() {
    setLoading(true)
    setError(null)
    try {
      const res = await fetch('/api/stripe/cancel', { method: 'POST' })
      const data = await res.json()
      if (data.ok) {
        setCancelAtPeriodEnd(true)
        setCurrentPeriodEnd(data.currentPeriodEnd ?? null)
        setShowCancelConfirm(false)
      } else {
        setError(data.error ?? 'Failed to cancel subscription.')
      }
    } catch {
      setError('Failed to cancel subscription.')
    } finally {
      setLoading(false)
    }
  }

  const periodEndDate = currentPeriodEnd
    ? new Date(currentPeriodEnd * 1000).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })
    : null


  return (
    <section>
      <div className="app-settings-section-header">
        <div>
          <p>Subscription</p>
          <h2>Billing</h2>
        </div>


      </div>
      <p className="app-settings-section-copy">
        Manage your existing Stripe subscription. Your workspace is free to use.
      </p>

      <div className="app-settings-billing-card">
        <div className="app-settings-plan-row">
          <div>
            <p>Current plan</p>
            <h3>Existing subscription</h3>
          </div>
          <em data-tone={cancelAtPeriodEnd ? 'amber' : 'green'}>
            {cancelAtPeriodEnd ? 'Canceling' : 'Active'}
          </em>
        </div>

        {cancelAtPeriodEnd && (
          <div className="app-settings-cancel-box" data-tone="amber">
            <strong>Cancellation scheduled</strong>
            <span>
              Your subscription will cancel at the end of your billing period.
              {periodEndDate ? ` Your final billing period ends ${periodEndDate}.` : ''}
            </span>
          </div>
        )}


        {!cancelAtPeriodEnd && !showCancelConfirm && (
          <div className="app-settings-billing-action">
            <button
              onClick={() => setShowCancelConfirm(true)}
              className="app-settings-danger-link"
            >
              Cancel subscription
            </button>
          </div>
        )}

        {showCancelConfirm && (
          <div className="app-settings-cancel-box">
            <strong>Cancel subscription?</strong>
            <span>Your subscription will end at the close of this billing period.</span>
            <div className="app-settings-form-actions">
              <button
                onClick={handleCancel}
                disabled={loading}
                data-danger="true"
              >
                {loading ? 'Canceling...' : 'Yes, cancel subscription'}
              </button>
              <button
                onClick={() => setShowCancelConfirm(false)}
                disabled={loading}
              >
                Never mind
              </button>
            </div>
          </div>
        )}

        {error && <p className="app-settings-status error">{error}</p>}
      </div>
    </section>
  )
}
