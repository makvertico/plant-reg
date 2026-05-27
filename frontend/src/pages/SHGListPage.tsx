import { useState, useEffect } from 'react'
import { useParams, useNavigate, useLocation } from 'react-router-dom'
import { Stepper, EmptyState } from '@/shared'
import { fetchSHGs } from '@/api/lokos'
import type { SHG } from '@/types'

function SHGSkeleton() {
  return (
    <div className="list">
      {Array.from({ length: 6 }).map((_, i) => (
        <div key={i} className="list-item skeleton-row">
          <div className="list-item-body">
            <div className="skeleton skeleton-line" style={{ width: `${50 + (i % 4) * 12}%` }} />
            <div style={{ display: 'flex', gap: 8, marginTop: 6 }}>
              <div className="skeleton skeleton-line-sm" style={{ width: 90 }} />
              <div className="skeleton skeleton-line-sm" style={{ width: 60 }} />
            </div>
          </div>
          <div className="skeleton" style={{ width: 10, height: 18, borderRadius: 4 }} />
        </div>
      ))}
    </div>
  )
}

interface RouteState {
  districtName?: string
  blockName?: string
  gpName?: string
  villageName?: string
}

export default function SHGListPage() {
  const { districtId, blockId, gpId, villageId } = useParams<{
    districtId: string; blockId: string; gpId: string; villageId: string
  }>()
  const navigate = useNavigate()
  const { state: routeState } = useLocation() as { state: RouteState | null }

  const [shgs, setShgs]           = useState<SHG[]>([])
  const [loading, setLoading]     = useState(true)
  const [error, setError]         = useState<string | null>(null)
  const [retry, setRetry]         = useState(0)
  const [search, setSearch]       = useState('')
  const [loadingShg, setLoadingShg] = useState<string | null>(null)

  const effectiveGpId = gpId === 'none' ? undefined : gpId

  const locationCrumb = [
    routeState?.districtName,
    routeState?.blockName,
    routeState?.gpName,
    routeState?.villageName,
  ].filter(Boolean).join(' › ')

  useEffect(() => {
    if (!blockId) return
    let cancelled = false
    setLoading(true); setError(null); setShgs([])
    fetchSHGs(blockId, { pid: effectiveGpId })
      .then(data => { if (!cancelled) setShgs(data) })
      .catch(e  => { if (!cancelled) setError(`Could not load SHGs: ${e.message}`) })
      .finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [blockId, effectiveGpId, retry]) // eslint-disable-line react-hooks/exhaustive-deps

  const handleSelectShg = (shg: SHG) => {
    setLoadingShg(shg.shg_code)
    navigate(
      `/reg/${districtId}/${blockId}/${gpId}/${villageId}/${encodeURIComponent(shg.shg_code)}`,
      { state: { ...routeState, shgName: shg.shg_name } }
    )
  }

  const filtered = shgs.filter(s => {
    const q = search.toLowerCase()
    return !q || s.shg_name?.toLowerCase().includes(q) || s.shg_code?.toLowerCase().includes(q)
  })

  return (
    <>
      <Stepper current={2} />
      <div className="card">
        <div className="step-head">
          <div className="step-num">2</div>
          <div>
            <h2>Select SHG</h2>
            <p className="step-desc breadcrumb">{locationCrumb || `Block ${blockId}`}</p>
          </div>
        </div>

        {loading ? (
          <SHGSkeleton />
        ) : error ? (
          <div className="fetch-error">
            <div className="fetch-error-icon">⚠️</div>
            <p className="fetch-error-title">Could not load SHGs</p>
            <p className="fetch-error-sub">
              The government API is temporarily unavailable. Please try again.
            </p>
            <button className="btn btn-primary btn-sm" onClick={() => { setError(null); setRetry(r => r + 1) }}>
              Retry
            </button>
          </div>
        ) : shgs.length === 0 ? (
          <EmptyState icon="🏘️" message="No SHGs found for this location." />
        ) : (
          <>
            <div className="search-bar">
              <svg className="search-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <circle cx="11" cy="11" r="8" /><path d="M21 21l-4.35-4.35" />
              </svg>
              <input
                type="text"
                className="search-input"
                placeholder="Search by SHG name or code…"
                value={search}
                onChange={e => setSearch(e.target.value)}
              />
              {search && <button className="search-clear" onClick={() => setSearch('')}>✕</button>}
            </div>
            <p className="list-count">
              {filtered.length} SHG{filtered.length !== 1 ? 's' : ''}
              {search ? ` of ${shgs.length}` : ''}
            </p>
            <div className="list">
              {filtered.map((shg, i) => (
                <button
                  key={i}
                  className="list-item"
                  onClick={() => handleSelectShg(shg)}
                  disabled={loadingShg === shg.shg_code}
                >
                  <div className="list-item-body">
                    <div className="list-item-name">{shg.shg_name}</div>
                    <div className="list-item-meta">
                      <code className="code-tag">{shg.shg_code}</code>
                      {shg.social_category ? <span className="badge">{String(shg.social_category)}</span> : null}
                      {shg.formation_date  ? <span className="meta-text">Est. {String(shg.formation_date)}</span> : null}
                    </div>
                  </div>
                  <span className="chevron">
                    {loadingShg === shg.shg_code ? <span className="spinner-sm" /> : '›'}
                  </span>
                </button>
              ))}
            </div>
          </>
        )}

        <div className="step-actions">
          <button className="btn btn-ghost" onClick={() => navigate('/reg')}>← Back</button>
        </div>
      </div>
    </>
  )
}
