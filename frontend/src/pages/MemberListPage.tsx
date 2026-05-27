import { useState, useEffect } from 'react'
import { useParams, useNavigate, useLocation } from 'react-router-dom'
import { Stepper } from '@/shared'
import { fetchSHGMembers, checkRegisteredMembers } from '@/api/lokos'
import type { Member } from '@/types'

// ── Deterministic Woman Avatar SVGs (Women in DP) ─────────────────────────────

function getWomanAvatarSvg(code: string, isRegistered: boolean) {
  if (isRegistered) {
    return (
      <svg viewBox="0 0 100 100" className="woman-avatar-svg done">
        <circle cx="50" cy="50" r="46" fill="var(--g100)" stroke="var(--g300)" strokeWidth="3" />
        <path d="M35 50 L45 60 L65 40" stroke="var(--g700)" strokeWidth="8" strokeLinecap="round" strokeLinejoin="round" fill="none" />
      </svg>
    )
  }

  // Simple string hashing
  let hash = 0
  for (let i = 0; i < code.length; i++) {
    hash = code.charCodeAt(i) + ((hash << 5) - hash)
  }
  const index = Math.abs(hash) % 4 // 4 diverse abstract designs

  if (index === 0) {
    // Design A: Sleek bob hairstyle profile
    return (
      <svg viewBox="0 0 100 100" className="woman-avatar-svg">
        <defs>
          <linearGradient id={`bg-${code}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#fdf2f8" />
            <stop offset="100%" stopColor="#fbcfe8" />
          </linearGradient>
        </defs>
        <circle cx="50" cy="50" r="46" fill={`url(#bg-${code})`} stroke="#f472b6" strokeWidth="1.5" />
        <path d="M30 45 C30 25, 70 25, 70 45 C70 55, 66 65, 62 70 C58 75, 42 75, 38 70 C34 65, 30 55, 30 45 Z" fill="#db2777" />
        <circle cx="50" cy="48" r="16" fill="#fbcfe8" />
        <path d="M46 62 L54 62 L54 70 L46 70 Z" fill="#f9a8d4" />
        <path d="M30 42 C32 30, 68 30, 70 42 C64 34, 36 34, 30 42 Z" fill="#9d174d" />
        <path d="M30 42 C30 56, 35 58, 35 58" stroke="#9d174d" strokeWidth="4" strokeLinecap="round" fill="none" />
        <path d="M70 42 C70 56, 65 58, 65 58" stroke="#9d174d" strokeWidth="4" strokeLinecap="round" fill="none" />
      </svg>
    )
  } else if (index === 1) {
    // Design B: Top bun hairstyle profile
    return (
      <svg viewBox="0 0 100 100" className="woman-avatar-svg">
        <defs>
          <linearGradient id={`bg-${code}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#ecfeff" />
            <stop offset="100%" stopColor="#cffafe" />
          </linearGradient>
        </defs>
        <circle cx="50" cy="50" r="46" fill={`url(#bg-${code})`} stroke="#22d3ee" strokeWidth="1.5" />
        <circle cx="50" cy="24" r="12" fill="#0891b2" />
        <path d="M46 60 L54 60 L54 70 L46 70 Z" fill="#a5f3fc" />
        <circle cx="50" cy="46" r="18" fill="#cffafe" />
        <path d="M32 44 C34 28, 66 28, 68 44 C68 44, 60 36, 50 36 C40 36, 32 44, 32 44 Z" fill="#0e7490" />
      </svg>
    )
  } else if (index === 2) {
    // Design C: Flowing locks profile with leaf accent
    return (
      <svg viewBox="0 0 100 100" className="woman-avatar-svg">
        <defs>
          <linearGradient id={`bg-${code}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#f0fdf4" />
            <stop offset="100%" stopColor="#dcfce7" />
          </linearGradient>
        </defs>
        <circle cx="50" cy="50" r="46" fill={`url(#bg-${code})`} stroke="#4ade80" strokeWidth="1.5" />
        <path d="M26 50 C26 28, 74 28, 74 50 C74 68, 68 76, 68 76 L32 76 C32 76, 26 68, 26 50 Z" fill="#16a34a" />
        <path d="M46 62 L54 62 L54 72 L46 72 Z" fill="#bbf7d0" />
        <circle cx="50" cy="46" r="17" fill="#dcfce7" />
        <path d="M30 45 C35 32, 65 32, 70 45 C70 45, 62 38, 50 38 C38 38, 30 45, 30 45 Z" fill="#15803d" />
        <path d="M72 32 C66 32, 66 26, 72 26 C78 26, 78 32, 72 32 Z" fill="#22c55e" />
      </svg>
    )
  } else {
    // Design D: Ponytail / side-sweep profile
    return (
      <svg viewBox="0 0 100 100" className="woman-avatar-svg">
        <defs>
          <linearGradient id={`bg-${code}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#fffbeb" />
            <stop offset="100%" stopColor="#fef3c7" />
          </linearGradient>
        </defs>
        <circle cx="50" cy="50" r="46" fill={`url(#bg-${code})`} stroke="#fbbf24" strokeWidth="1.5" />
        <path d="M64 44 Q76 44 72 64 Q64 54 64 44" fill="#d97706" />
        <path d="M46 62 L54 62 L54 70 L46 70 Z" fill="#fde68a" />
        <circle cx="50" cy="46" r="17" fill="#fef3c7" />
        <path d="M32 44 Q50 30 68 44 Q50 36 32 44" fill="#b45309" />
      </svg>
    )
  }
}

export function WomanAvatar({ code, name: _name, isRegistered }: { code: string; name: string; isRegistered: boolean }) {
  return (
    <div className="member-avatar-sm-new">
      {getWomanAvatarSvg(code, isRegistered)}
    </div>
  )
}

function MemberSkeleton() {
  return (
    <div className="list">
      {Array.from({ length: 5 }).map((_, i) => (
        <div key={i} className="list-item skeleton-row">
          <div className="skeleton skeleton-avatar" />
          <div className="list-item-body">
            <div className="skeleton skeleton-line" style={{ width: `${55 + (i % 3) * 15}%` }} />
            <div className="skeleton skeleton-line-sm" style={{ width: `${30 + (i % 2) * 20}%`, marginTop: 6 }} />
          </div>
        </div>
      ))}
    </div>
  )
}

function MembersEmpty({ shgName, onBack }: { shgName: string; onBack: () => void }) {
  return (
    <div className="members-empty">
      <div className="members-empty-icon">
        <svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
          <circle cx="32" cy="22" r="12" stroke="currentColor" strokeWidth="3" />
          <path d="M8 54c0-13.255 10.745-24 24-24s24 10.745 24 24" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
          <line x1="44" y1="44" x2="56" y2="56" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
          <line x1="56" y1="44" x2="44" y2="56" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
        </svg>
      </div>
      <p className="members-empty-title">No members found</p>
      <p className="members-empty-sub">
        <strong>{shgName}</strong> has no member roster available at this time.
        Try a different SHG or check back later.
      </p>
      <button className="btn btn-ghost btn-sm" onClick={onBack}>← Choose a different SHG</button>
    </div>
  )
}

interface RouteState {
  districtName?: string; blockName?: string; gpName?: string; villageName?: string; shgName?: string
}

export default function MemberListPage() {
  const { districtId, blockId, gpId, villageId, shgCode } = useParams<{
    districtId: string; blockId: string; gpId: string; villageId: string; shgCode: string
  }>()
  const navigate  = useNavigate()
  const { state: routeState } = useLocation() as { state: RouteState | null }

  const [members, setMembers]           = useState<Member[]>([])
  const [loading, setLoading]           = useState(true)
  const [error, setError]               = useState<string | null>(null)
  const [retry, setRetry]               = useState(0)
  const [search, setSearch]             = useState('')
  const [loadingMember, setLoadingMember] = useState<string | null>(null)
  // FIX #15: set of member_codes that are already registered
  const [registeredCodes, setRegisteredCodes] = useState<Set<string>>(new Set())

  const decodedShgCode = decodeURIComponent(shgCode ?? '')

  useEffect(() => {
    if (!decodedShgCode) return
    let cancelled = false
    setLoading(true); setError(null); setMembers([]); setRegisteredCodes(new Set())

    fetchSHGMembers(decodedShgCode)
      .then(async shg => {
        if (cancelled) return
        const memberList: Member[] = shg.members ?? []
        setMembers(memberList)

        // FIX #15: after loading member list, bulk-check which are already registered
        const codes = memberList.map(m => m.member_code).filter(Boolean) as string[]
        if (codes.length > 0) {
          try {
            const already = await checkRegisteredMembers(decodedShgCode, codes)
            if (!cancelled) setRegisteredCodes(new Set(already))
          } catch {
            // non-fatal — degrade gracefully, show no badges rather than crashing
          }
        }
      })
      .catch(e => { if (!cancelled) setError(`Could not load members: ${e.message}`) })
      .finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [decodedShgCode, retry])

  const handleSelectMember = (m: Member) => {
    // FIX #15: block navigation for already-registered members
    if (registeredCodes.has(m.member_code ?? '')) return
    setLoadingMember(m.member_code ?? null)
    navigate(
      `/reg/${districtId}/${blockId}/${gpId}/${villageId}/${shgCode}/${encodeURIComponent(m.member_code ?? '')}`,
      { state: { ...routeState, member: m } }
    )
  }

  const filtered = members.filter(m => {
    const q = search.toLowerCase()
    return !q || m.member_name?.toLowerCase().includes(q) || m.member_code?.toLowerCase().includes(q)
  })

  const shgName = routeState?.shgName ?? decodedShgCode

  return (
    <>
      <Stepper current={3} />
      <div className="card">
        <div className="step-head">
          <div className="step-num">3</div>
          <div>
            <h2>Select Member</h2>
            <p className="step-desc">
              SHG: <strong>{shgName}</strong>
              <code className="code-tag" style={{ marginLeft: 6 }}>{decodedShgCode}</code>
            </p>
          </div>
        </div>

        {loading ? (
          <MemberSkeleton />
        ) : error ? (
          <div className="fetch-error">
            <div className="fetch-error-icon">⚠️</div>
            <p className="fetch-error-title">Could not load members</p>
            <p className="fetch-error-sub">
              The government API is temporarily unavailable. Please try again.
            </p>
            <button className="btn btn-primary btn-sm" onClick={() => { setError(null); setRetry(r => r + 1) }}>
              Retry
            </button>
          </div>
        ) : members.length === 0 ? (
          <MembersEmpty shgName={shgName} onBack={() => navigate(-1)} />
        ) : (
          <>
            <div className="search-bar">
              <svg className="search-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <circle cx="11" cy="11" r="8" /><path d="M21 21l-4.35-4.35" />
              </svg>
              <input
                type="text"
                className="search-input"
                placeholder="Search member by name or code…"
                value={search}
                onChange={e => setSearch(e.target.value)}
              />
              {search && <button className="search-clear" onClick={() => setSearch('')}>✕</button>}
            </div>
            <p className="list-count">
              {filtered.length} member{filtered.length !== 1 ? 's' : ''}
              {search ? ` of ${members.length}` : ''}
              {registeredCodes.size > 0 && (
                <span className="already-reg-note"> · {registeredCodes.size} already registered</span>
              )}
            </p>
            <div className="list">
              {filtered.map((m, i) => {
                const isRegistered = registeredCodes.has(m.member_code ?? '')
                return (
                  <button
                    key={i}
                    className={`list-item${isRegistered ? ' list-item--registered' : ''}`}
                    onClick={() => handleSelectMember(m)}
                    disabled={loadingMember === m.member_code || isRegistered}
                    title={isRegistered ? 'Already registered' : undefined}
                  >
                    <WomanAvatar
                      code={m.member_code ?? `mbr-${i}`}
                      name={m.member_name ?? ''}
                      isRegistered={isRegistered}
                    />
                    <div className="list-item-body">
                      <div className="list-item-name" style={isRegistered ? { color: 'var(--gray400)' } : {}}>
                        {m.member_name}
                        {isRegistered && (
                          <span className="reg-badge">Registered</span>
                        )}
                      </div>
                      <div className="list-item-meta">
                        <code className="code-tag">{m.member_code}</code>
                        {m.gender          && <span className="meta-text">{m.gender}</span>}
                        {m.social_category && <span className="meta-text">{m.social_category}</span>}
                      </div>
                    </div>
                    <span className="chevron">
                      {isRegistered
                        ? <span className="reg-tick">✓</span>
                        : loadingMember === m.member_code
                          ? <span className="spinner-sm" />
                          : '›'}
                    </span>
                  </button>
                )
              })}
            </div>
          </>
        )}

        <div className="step-actions">
          <button className="btn btn-ghost" onClick={() => navigate(-1)}>← Back</button>
        </div>
      </div>
    </>
  )
}
