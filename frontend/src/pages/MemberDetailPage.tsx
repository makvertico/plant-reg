import { useParams, useNavigate, useLocation } from 'react-router-dom'
import { Stepper } from '@/shared'
import type { Member } from '@/types'

interface RouteState {
  districtName?: string; blockName?: string; gpName?: string; villageName?: string
  shgName?: string; member?: Member
}

export default function MemberDetailPage() {
  const { districtId, blockId, gpId, villageId, shgCode, memberCode } = useParams<{
    districtId: string; blockId: string; gpId: string; villageId: string
    shgCode: string; memberCode: string
  }>()
  const navigate  = useNavigate()
  const { state: routeState } = useLocation() as { state: RouteState | null }

  const member         = routeState?.member
  const decodedShgCode = decodeURIComponent(shgCode ?? '')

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

  const locationCrumb = [
    routeState?.districtName,
    routeState?.blockName,
    routeState?.gpName,
    routeState?.villageName,
  ].filter(Boolean).join(' › ')

  const handleOptForPlantation = () => {
    navigate(
      `/reg/${districtId}/${blockId}/${gpId}/${villageId}/${shgCode}/${memberCode}/plants`,
      { state: routeState }
    )
  }

  // Member may have extra fields from the full APISETU response
  const m = member as Member & Record<string, unknown>

  return (
    <>
      <Stepper current={4} />
      <div className="card">
        <div className="step-head">
          <div className="step-num">4</div>
          <div>
            <h2>Member Details</h2>
            <p className="step-desc">Review the member information before opting for plantation</p>
          </div>
        </div>

        {/* Avatar + name */}
        <div className="member-profile">
          <div className="member-avatar-lg">{member.member_name?.charAt(0) ?? '?'}</div>
          <div className="member-profile-info">
            <h3 className="member-name">{member.member_name}</h3>
            <code className="member-code">{member.member_code}</code>
          </div>
        </div>

        {/* Detail grid */}
        <div className="detail-grid">
          {([
            { label: 'Gender',             value: member.gender },
            { label: 'Social Category',    value: member.social_category },
            { label: 'Primary Occupation', value: m.primary_occupation as string | undefined },
          ] as { label: string; value: string | undefined }[])
            .filter(row => row.value)
            .map(row => (
              <div key={row.label} className="detail-item">
                <span className="detail-label">{row.label}</span>
                <span className="detail-value">{row.value}</span>
              </div>
            ))}
        </div>

        {/* Context */}
        <div className="context-section">
          <div className="context-row">
            <span className="context-key">SHG</span>
            <span className="context-val">
              {routeState?.shgName}
              <code className="code-tag" style={{ marginLeft: 6 }}>{decodedShgCode}</code>
            </span>
          </div>
          <div className="context-row">
            <span className="context-key">Location</span>
            <span className="context-val">{locationCrumb}</span>
          </div>
        </div>

        <div className="step-actions">
          <button className="btn btn-ghost" onClick={() => navigate(-1)}>← Back</button>
          <button className="btn btn-primary btn-lg" onClick={handleOptForPlantation}>
            🌱 Opt for Plantation
          </button>
        </div>
      </div>
    </>
  )
}
