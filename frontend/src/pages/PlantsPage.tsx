import { useState, useRef } from 'react'
import { useParams, useNavigate, useLocation } from 'react-router-dom'
import { Stepper, ErrorBanner, SummaryRow, STATE_NAME, STATE_ID } from '@/shared'
import { submitRegistration } from '@/api/lokos'
import type { Member } from '@/types'

// FIX #6: dropdown options 1-15
const PLANT_OPTIONS = Array.from({ length: 15 }, (_, i) => i + 1)

interface RouteState {
  districtName?: string; blockName?: string; gpName?: string; villageName?: string
  shgName?: string; member?: Member
}

export default function PlantsPage() {
  const { districtId, blockId, gpId, villageId, shgCode } = useParams<{
    districtId: string; blockId: string; gpId: string; villageId: string
    shgCode: string; memberCode: string
  }>()
  const navigate  = useNavigate()
  const { state: routeState } = useLocation() as { state: RouteState | null }

  // FIX #6: use number state instead of string; start empty so user must choose
  const [plantCount, setPlantCount]   = useState<number | ''>('')
  const [submitting, setSubmitting]   = useState(false)
  const [error, setError]             = useState<string | null>(null)
  // FIX #7: ref guard prevents double-submit on rapid clicks / slow network
  const submittingRef = useRef(false)

  const member         = routeState?.member
  const decodedShgCode = decodeURIComponent(shgCode ?? '')
  // FIX #9: treat 'none' placeholder as absent rather than storing the literal string
  const effectiveGpId      = gpId === 'none' ? undefined : gpId
  const effectiveVillageId = villageId === 'none' ? undefined : String(villageId)

  if (!member) {
    return (
      <div className="card" style={{ textAlign: 'center', padding: '2rem' }}>
        <p>Session expired. Please start again.</p>
        <button className="btn btn-primary" style={{ marginTop: '1rem' }} onClick={() => navigate('/reg')}>
          Start Over
        </button>
      </div>
    )
  }

  // FIX #1: guard null member_code / member_name before ever reaching submit
  if (!member.member_code || !member.member_name) {
    return (
      <div className="card" style={{ textAlign: 'center', padding: '2rem' }}>
        <p>Member data is incomplete. Please go back and re-select the member.</p>
        <button className="btn btn-ghost" style={{ marginTop: '1rem' }} onClick={() => navigate(-1)}>
          ← Back
        </button>
      </div>
    )
  }

  const handleSubmit = async () => {
    // FIX #7: hard ref-guard — blocks concurrent invocations regardless of React render timing
    if (submittingRef.current) return
    if (!plantCount) { setError('Please select the number of plants'); return }

    submittingRef.current = true
    setSubmitting(true)
    setError(null)

    try {
      const result = await submitRegistration({
        state_id:        STATE_ID,
        state_short:     'AS',
        district_id:     String(districtId),
        district_name:   routeState?.districtName ?? String(districtId),
        block_id:        String(blockId),
        block_name:      routeState?.blockName ?? String(blockId),
        panchayat_id:    effectiveGpId,
        panchayat_name:  routeState?.gpName,
        // FIX #9: never pass the literal string "none" as village_id
        village_id:      effectiveVillageId,
        village_name:    routeState?.villageName,
        shg_code:        decodedShgCode,
        shg_name:        routeState?.shgName ?? decodedShgCode,
        // FIX #1: member_code / member_name are guaranteed non-null by the guard above
        member_code:     member.member_code,
        member_name:     member.member_name,
        gender:          member.gender,
        social_category: member.social_category,
        plant_count:     plantCount as number,
      })
      navigate('/reg/done', {
        state: {
          registration: {
            // FIX #8: spread the full API result first so server timestamp is used
            ...result,
            member_name:    member.member_name,
            shg_name:       routeState?.shgName ?? decodedShgCode,
            block_name:     routeState?.blockName ?? String(blockId),
            district_name:  routeState?.districtName ?? String(districtId),
            panchayat_name: routeState?.gpName,
            plant_count:    plantCount,
            // FIX #8: use server-provided submitted_at if present; do NOT override with client clock
            submitted_at:   result.submitted_at ?? new Date().toISOString(),
          },
        },
        replace: true,
      })
    } catch (e) {
      const msg = (e as Error).message ?? 'Unknown error'
      if (msg.toLowerCase().includes('already registered')) {
        setError('This member is already registered. Please select a different member.')
      } else {
        setError(`Registration failed: ${msg}`)
      }
    } finally {
      submittingRef.current = false
      setSubmitting(false)
    }
  }

  return (
    <>
      <Stepper current={5} />
      <ErrorBanner message={error} onDismiss={() => setError(null)} />
      <div className="card">
        <div className="step-head">
          <div className="step-num">5</div>
          <div>
            <h2>Plantation Details</h2>
            <p className="step-desc">
              Enter the number of plants required for <strong>{member.member_name}</strong>
            </p>
          </div>
        </div>

        {/* Registration summary */}
        <div className="summary-box">
          <h4 className="summary-title">Registration Summary</h4>
          <div className="summary-grid">
            <SummaryRow label="State"       value={STATE_NAME} />
            <SummaryRow label="District"    value={routeState?.districtName} />
            <SummaryRow label="Block"       value={routeState?.blockName} />
            {routeState?.gpName       && <SummaryRow label="GP"      value={routeState.gpName} />}
            {routeState?.villageName  && <SummaryRow label="Village" value={routeState.villageName} />}
            <SummaryRow label="SHG Code"    value={decodedShgCode} mono />
            <SummaryRow label="SHG"         value={routeState?.shgName} />
            <SummaryRow label="Member Code" value={member.member_code} mono />
            <SummaryRow label="Member"      value={member.member_name} highlight />
          </div>
        </div>

        {/* FIX #6: Dropdown 1-15 instead of free-form number input */}
        <div className="plants-section">
          <div className="form-group">
            <label htmlFor="plants-select">Number of Plants Needed *</label>
            <p className="step-desc" style={{ marginBottom: '0.75rem', marginTop: '0.25rem' }}>
              Select between 1 and 15 plants
            </p>
            <div className="plants-dropdown-wrap">
              <select
                id="plants-select"
                className="plants-select"
                value={plantCount}
                onChange={e => setPlantCount(e.target.value === '' ? '' : Number(e.target.value))}
              >
                <option value="">— select —</option>
                {PLANT_OPTIONS.map(n => (
                  <option key={n} value={n}>{n} plant{n !== 1 ? 's' : ''}</option>
                ))}
              </select>
              <span className="plants-select-icon">▾</span>
            </div>
          </div>
        </div>

        <div className="step-actions">
          <button className="btn btn-ghost" onClick={() => navigate(-1)}>← Back</button>
          <button
            className="btn btn-success btn-lg"
            disabled={!plantCount || submitting}
            onClick={handleSubmit}
          >
            {submitting ? '⏳ Saving…' : '✓ Submit Registration'}
          </button>
        </div>
      </div>
    </>
  )
}
