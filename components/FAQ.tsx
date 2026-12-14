'use client'

import { useState } from 'react'

const FAQS = [
  {
    q: 'Is Dealstash free?',
    a: 'Yes. Anyone can create a free workspace without a credit card. Your workspace includes unlimited Quick Pencils and three Full Underwrites per month.',
  },
  {
    q: 'How does the AI parse offering memorandums?',
    a: 'Forward a broker email with an attached PDF to your firm\'s unique inbox address. Dealstash extracts the deal name, market, asset type, key financials, and scores it against your buy box automatically — typically within a minute.',
  },
  {
    q: 'What is a buy box?',
    a: 'A buy box is a set of rules that defines your ideal acquisition criteria — asset types, markets, unit counts, price ranges, cap rates, and more. Dealstash uses your buy box to score every incoming deal so you can prioritize quickly.',
  },
  {
    q: 'Can I import our existing deal history?',
    a: 'Yes. The CSV import wizard lets you map columns from any spreadsheet into Dealstash deals in a few minutes. It handles messy headers and previews the data before you commit.',
  },
  {
    q: 'Is our deal data private?',
    a: 'Your data is isolated to your firm. No other firm can see your deals, contacts, notes, or scoring criteria. Data is encrypted at rest and in transit.',
  },
  {
    q: 'Can I invite my team?',
    a: 'Yes. Invite teammates from your workspace settings.',
  },
  {
    q: 'Does AI calculate the underwriting returns?',
    a: 'No. AI helps extract and organize document facts, but a deterministic, versioned financial model calculates returns. Material assumptions remain cited and require explicit analyst approval before they become part of the locked underwriting package.',
  },
  {
    q: 'What counts as a Full Underwrite?',
    a: 'A completed Full Underwrite includes the initial approved run, two included revisions, and an IC memo package. Failed or canceled runs do not consume the monthly allowance.',
  },
]

export function FAQ() {
  const [open, setOpen] = useState<number | null>(null)

  return (
    <section className="section reveal" id="faq">
      <div className="sec-eye">FAQ</div>
      <h2 className="sec-title">Common <strong>questions</strong></h2>

      <div style={{
        maxWidth: '680px',
        marginTop: '48px',
        display: 'flex',
        flexDirection: 'column',
        gap: '0',
        border: '1px solid rgba(112,112,125,0.18)',
        borderRadius: '8px',
        overflow: 'hidden',
      }}>
        {FAQS.map((faq, i) => {
          const isOpen = open === i
          return (
            <div
              key={i}
              style={{
                borderTop: i > 0 ? '1px solid rgba(112,112,125,0.12)' : 'none',
              }}
            >
              <button
                onClick={() => setOpen(isOpen ? null : i)}
                style={{
                  width: '100%',
                  background: 'transparent',
                  border: 'none',
                  padding: '20px 24px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '16px',
                  cursor: 'pointer',
                  fontFamily: 'inherit',
                  textAlign: 'left',
                }}
              >
                <span style={{
                  fontSize: '15px',
                  fontWeight: 500,
                  color: isOpen ? 'var(--starlight)' : 'var(--silver)',
                  transition: 'color 0.15s',
                  lineHeight: 1.4,
                }}>
                  {faq.q}
                </span>
                <span style={{
                  flexShrink: 0,
                  width: '20px',
                  height: '20px',
                  borderRadius: '50%',
                  border: '1px solid rgba(112,112,125,0.3)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: 'var(--lead)',
                  fontSize: '14px',
                  lineHeight: 1,
                  transition: 'transform 0.2s, border-color 0.15s',
                  transform: isOpen ? 'rotate(45deg)' : 'none',
                }}>
                  +
                </span>
              </button>

              {isOpen && (
                <div style={{
                  padding: '0 24px 20px',
                  color: 'var(--silver)',
                  fontSize: '14px',
                  lineHeight: 1.7,
                }}>
                  {faq.a}
                </div>
              )}
            </div>
          )
        })}
      </div>
    </section>
  )
}
