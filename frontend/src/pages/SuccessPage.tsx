import { useEffect } from 'react'
import { useNavigate, useLocation } from 'react-router-dom'
import { SummaryRow } from '@/shared'

interface Registration {
  ref_number: string
  member_name?: string
  shg_name?: string
  block_name?: string
  district_name?: string
  panchayat_name?: string
  plant_count?: number
  submitted_at?: string
}

export default function SuccessPage() {
  const navigate  = useNavigate()
  const { state } = useLocation() as { state: { registration?: Registration } | null }
  const registration = state?.registration

  useEffect(() => {
    if (!registration) { navigate('/reg', { replace: true }); return }
    // Always start at the top — React Router preserves scroll position on navigation
    window.scrollTo({ top: 0, behavior: 'instant' })
  }, [registration, navigate])

  if (!registration) return null

  return (
    <div className="card card-success">
      <div className="success-icon-wrap">
        <span className="success-icon">🌳</span>
      </div>
      <h2 className="success-title">Registration Successful!</h2>
      <p className="success-sub">The plantation registration has been saved.</p>

      <div className="summary-box summary-box--success">
        <div className="summary-grid">
          <SummaryRow label="Reference No."    value={registration.ref_number} mono highlight />
          <SummaryRow label="Member"           value={registration.member_name} />
          <SummaryRow label="SHG"              value={registration.shg_name} />
          {registration.panchayat_name && <SummaryRow label="GP" value={registration.panchayat_name} />}
          <SummaryRow label="Block"            value={registration.block_name} />
          <SummaryRow label="District"         value={registration.district_name} />
          <SummaryRow
            label="Plants Registered"
            value={registration.plant_count ? `${registration.plant_count} plants` : undefined}
            highlight
          />
          {registration.submitted_at && (
            <SummaryRow
              label="Registered On"
              value={new Date(registration.submitted_at).toLocaleString('en-IN', {
                day: '2-digit', month: 'short', year: 'numeric',
                hour: '2-digit', minute: '2-digit',
              })}
            />
          )}
        </div>
      </div>

      <div className="step-actions" style={{ justifyContent: 'center', marginTop: 24 }}>
        <button className="btn btn-primary" onClick={() => navigate('/reg')}>
          + Register Another Member
        </button>
      </div>
    </div>
  )
}
