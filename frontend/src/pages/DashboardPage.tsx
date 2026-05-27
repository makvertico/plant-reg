/**
 * Dashboard Page — Role-Differentiated Views with Auto-Refresh & Caching
 */
import { useState, useEffect, useCallback } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Spinner, ErrorBanner } from '@/shared'
import { useAuth, authFetch } from '@/auth/AuthContext'

// ── Types ─────────────────────────────────────────────────────────────────────

interface BlockSummary {
  block_id:     string
  block_name:   string
  member_count: number
  plant_count:  number
}

interface DistrictSummary {
  district_id:   string
  district_name: string
  member_count:  number
  plant_count:   number
  blocks:        BlockSummary[]
}

interface Summary {
  total_members:   number
  total_plants:    number
  total_districts: number
  total_blocks:    number
  districts:       DistrictSummary[]
}

interface MemberRow {
  id:              number
  ref_number:      string
  member_code:     string
  member_name:     string
  gender?:         string
  social_category?: string
  shg_code:        string
  shg_name:        string
  panchayat_name?: string
  village_name?:   string
  plant_count:     number
  status:          string
  submitted_at:    string
}

interface SHGNode {
  shg_code:     string
  shg_name:     string
  member_count: number
  plant_count:  number
}

interface VillageNode {
  village_id:   string
  village_name: string
  member_count: number
  plant_count:  number
  shgs:         SHGNode[]
}

interface GPNode {
  gp_id:        string
  gp_name:      string
  member_count: number
  plant_count:  number
  villages:     VillageNode[]
}

interface BlockGroupsTree {
  gps: GPNode[]
}

// ── Formatters ─────────────────────────────────────────────────────────────────

const fmt = (n: number | undefined) => Number(n ?? 0).toLocaleString('en-IN')

const fmtDate = (dt: string) =>
  dt ? new Date(dt).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—'

// ── Stat Card ─────────────────────────────────────────────────────────────────

function StatCard({
  value, label, icon, highlight = false,
}: {
  value: string; label: string; icon: string; highlight?: boolean
}) {
  return (
    <div className={`dash-stat ${highlight ? 'dash-stat--hl' : ''}`}>
      <div className="dash-stat-icon">{icon}</div>
      <div className="dash-stat-value">{value}</div>
      <div className="dash-stat-label">{label}</div>
    </div>
  )
}

// ── Chevron ───────────────────────────────────────────────────────────────────

function ChevronIcon({ open }: { open: boolean }) {
  return (
    <svg
      className={`dash-chevron ${open ? 'dash-chevron--open' : ''}`}
      viewBox="0 0 20 20" fill="currentColor" width="16" height="16"
    >
      <path
        fillRule="evenodd"
        d="M7.293 4.707a1 1 0 011.414 0L14 10l-5.293 5.293a1 1 0 01-1.414-1.414L11.586 10 6.586 5.414a1 1 0 010-1.414z"
        clipRule="evenodd"
      />
    </svg>
  )
}

// ── Refresh Badge ─────────────────────────────────────────────────────────────

function LastUpdatedBadge({
  lastUpdated, onRefresh, refreshing, showRefresh = true,
}: {
  lastUpdated: Date; onRefresh: () => void; refreshing: boolean; showRefresh?: boolean
}) {
  const [timeAgo, setTimeAgo] = useState('just now')

  useEffect(() => {
    const update = () => {
      const sec = Math.floor((Date.now() - lastUpdated.getTime()) / 1000)
      if (sec < 45) setTimeAgo('just now')
      else if (sec < 3600) setTimeAgo(`${Math.max(1, Math.floor(sec / 60))}m ago`)
      else setTimeAgo(`${Math.floor(sec / 3600)}h ago`)
    }
    update()
    const t = setInterval(update, 30_000)
    return () => clearInterval(t)
  }, [lastUpdated])

  return (
    <div className="dash-refresh-row">
      <span className="dash-last-updated">Updated {timeAgo}</span>
      {showRefresh && (
        <button
          type="button"
          className={`dash-refresh-btn${refreshing ? ' dash-refresh-btn--spin' : ''}`}
          onClick={onRefresh}
          disabled={refreshing}
          title="Refresh data"
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none"
            stroke="currentColor" strokeWidth="2.5"
            strokeLinecap="round" strokeLinejoin="round">
            <path d="M21.5 2v6h-6M21.34 15.57a10 10 0 1 1-.57-8.38l5.67-5.67" />
          </svg>
          Refresh
        </button>
      )}
    </div>
  )
}

// ── Dashboard Page Header ─────────────────────────────────────────────────────

function DashHeader({
  title, subtitle, roleLabel, lastUpdated, onRefresh, refreshing, showRefresh = true,
}: {
  title: string; subtitle: string; roleLabel: string
  lastUpdated: Date; onRefresh: () => void; refreshing: boolean; showRefresh?: boolean
}) {
  return (
    <div className="dash-page-header">
      <div className="dash-page-header-left">
        <div className="dash-page-header-top">
          <h1 className="dash-page-title">{title}</h1>
          <span className="dash-role-badge">{roleLabel}</span>
        </div>
        <p className="dash-page-sub">{subtitle}</p>
      </div>
      <div className="dash-page-header-right">
        <LastUpdatedBadge lastUpdated={lastUpdated} onRefresh={onRefresh} refreshing={refreshing} showRefresh={showRefresh} />
        <Link to="/reg" className="btn btn-primary btn-sm">+ New Registration</Link>
      </div>
    </div>
  )
}

// ── BMMU Member Sub-list ──────────────────────────────────────────────────────

function BMMUMemberSublist({
  blockId, shgCode, token,
}: {
  blockId: string; shgCode: string; token: string
}) {
  const [members, setMembers] = useState<MemberRow[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError]    = useState<string | null>(null)
  const [page, setPage]      = useState(1)
  const [total, setTotal]    = useState(0)
  const [totalPages, setTotalPages] = useState(1)
  const pageSize = 15

  useEffect(() => {
    let cancelled = false
    setLoading(true); setError(null)
    authFetch(`/api/dashboard/block/${blockId}?shg_code=${shgCode}&page=${page}&page_size=${pageSize}`, token)
      .then(body => {
        if (!cancelled) {
          const p = body.data as { members: MemberRow[]; total: number; page: number; total_pages: number }
          setMembers(p.members ?? [])
          setTotal(p.total ?? 0)
          setTotalPages(p.total_pages ?? 1)
        }
      })
      .catch(e => { if (!cancelled) setError(e.message) })
      .finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [blockId, shgCode, token, page])

  if (loading) return (
    <div className="bmmu-sub-loader"><Spinner label="Loading members…" /></div>
  )
  if (error) return (
    <div className="bmmu-sub-error">Failed to load members: {error}</div>
  )
  if (members.length === 0) return (
    <div className="bmmu-sub-empty">No members registered in this SHG yet.</div>
  )

  const startIdx = (page - 1) * pageSize

  return (
    <div className="bmmu-member-table-wrap">
      <table className="dash-table">
        <thead>
          <tr>
            <th>#</th>
            <th>Member Name</th>
            <th>Member Code</th>
            <th>Gender</th>
            <th>Category</th>
            <th style={{ textAlign: 'right' }}>Plants</th>
            <th>Registered On</th>
          </tr>
        </thead>
        <tbody>
          {members.map((m, i) => (
            <tr key={m.id ?? i}>
              <td className="dash-td-num">{startIdx + i + 1}</td>
              <td className="dash-td-name">
                <div className="dash-avatar">{m.member_name?.charAt(0) ?? '?'}</div>
                {m.member_name}
              </td>
              <td><code className="code-tag">{m.member_code}</code></td>
              <td>{m.gender || '—'}</td>
              <td>{m.social_category || '—'}</td>
              <td className="dash-td-plants">{fmt(m.plant_count)}</td>
              <td className="dash-td-date">{fmtDate(m.submitted_at)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      {totalPages > 1 && (
        <div className="dash-pagination">
          <button className="btn btn-ghost btn-xs"
            disabled={page <= 1}
            onClick={() => setPage(p => Math.max(1, p - 1))}>← Prev</button>
          <span className="dash-page-info">
            Page {page} of {totalPages} · {fmt(total)} members
          </span>
          <button className="btn btn-ghost btn-xs"
            disabled={page >= totalPages}
            onClick={() => setPage(p => Math.min(totalPages, p + 1))}>Next →</button>
        </div>
      )}
    </div>
  )
}

// ── BMMU (Block-Level) Dashboard ──────────────────────────────────────────────

function BMMUDashboard({
  user, lastUpdated, onRefresh, refreshing, token,
}: {
  user: any; lastUpdated: Date; onRefresh: () => void; refreshing: boolean; token: string
}) {
  const [tree,     setTree]     = useState<BlockGroupsTree | null>(null)
  const [loading,  setLoading]  = useState(true)
  const [error,    setError]    = useState<string | null>(null)
  const [search,   setSearch]   = useState('')

  const [openGps,     setOpenGps]     = useState<Set<string>>(new Set())
  const [openVillages,setOpenVillages]= useState<Set<string>>(new Set())
  const [openShgs,    setOpenShgs]    = useState<Set<string>>(new Set())

  const fetchTree = useCallback(() => {
    if (!user?.jurisdiction_id) return
    setLoading(true); setError(null)
    authFetch(`/api/dashboard/block/${user.jurisdiction_id}/groups`, token)
      .then(body => {
        const data = body.data as BlockGroupsTree
        setTree(data)
        if (data?.gps?.length > 0) setOpenGps(new Set([data.gps[0].gp_id]))
      })
      .catch(e => setError(e.message))
      .finally(() => setLoading(false))
  }, [user, token])

  useEffect(() => { fetchTree() }, [fetchTree])

  const toggleGp = (id: string) => setOpenGps(prev => {
    const n = new Set(prev); n.has(id) ? n.delete(id) : n.add(id); return n
  })
  const toggleVillage = (gp: string, vil: string) => {
    const key = `${gp}|${vil}`
    setOpenVillages(prev => { const n = new Set(prev); n.has(key) ? n.delete(key) : n.add(key); return n })
  }
  const toggleShg = (gp: string, vil: string, shg: string) => {
    const key = `${gp}|${vil}|${shg}`
    setOpenShgs(prev => { const n = new Set(prev); n.has(key) ? n.delete(key) : n.add(key); return n })
  }

  const q = search.toLowerCase().trim()
  const filteredGps = tree?.gps?.filter(gp =>
    !q || gp.gp_name.toLowerCase().includes(q) ||
    gp.villages.some(v =>
      v.village_name.toLowerCase().includes(q) ||
      v.shgs.some(s => s.shg_name.toLowerCase().includes(q) || s.shg_code.toLowerCase().includes(q))
    )
  ) ?? []

  const blockTotal  = tree?.gps?.reduce((s, g) => s + g.member_count, 0) ?? 0
  const blockPlants = tree?.gps?.reduce((s, g) => s + g.plant_count, 0) ?? 0
  const activeGps   = tree?.gps?.length ?? 0
  const activeVils  = tree?.gps?.reduce((s, g) => s + g.villages.length, 0) ?? 0

  if (loading && !tree) return (
    <div className="dash-center-loader"><Spinner label="Loading block hierarchy…" /></div>
  )

  return (
    <div className="dash">
      <ErrorBanner message={error} onDismiss={() => setError(null)} />

      <DashHeader
        title="Block Plantation Summary"
        subtitle={`Block: ${user?.jurisdiction_name ?? user?.jurisdiction_id} · ${user?.full_name}`}
        roleLabel="BMMU"
        lastUpdated={lastUpdated}
        onRefresh={onRefresh}
        refreshing={refreshing}
        showRefresh={false}
      />

      <div className="dash-stats">
        <StatCard icon="👥" value={fmt(blockTotal)}  label="Members Registered" />
        <StatCard icon="🏘️" value={fmt(activeGps)}   label="GPs Active" />
        <StatCard icon="🌾" value={fmt(activeVils)}  label="Villages Active" />
        <StatCard icon="🌳" value={fmt(blockPlants)} label="Plants Requested" highlight />
      </div>

      <div className="search-bar" style={{ marginBottom: 20 }}>
        <svg className="search-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <circle cx="11" cy="11" r="8" /><path d="M21 21l-4.35-4.35" />
        </svg>
        <input
          className="search-input"
          placeholder="Search by GP, Village, or SHG name / code…"
          value={search}
          onChange={e => setSearch(e.target.value)}
        />
        {search && <button className="search-clear" onClick={() => setSearch('')}>✕</button>}
      </div>

      {filteredGps.length === 0 ? (
        <div className="dash-empty">
          <div className="dash-empty-icon">🌱</div>
          <p className="dash-empty-title">No results found</p>
          <p className="dash-empty-sub">Try a different GP, Village or SHG name.</p>
        </div>
      ) : (
        <div className="bmmu-tree">
          {filteredGps.map(gp => {
            const gpOpen = q.length > 0 || openGps.has(gp.gp_id)
            const gpVillages = q
              ? gp.villages.filter(v =>
                  v.village_name.toLowerCase().includes(q) ||
                  gp.gp_name.toLowerCase().includes(q) ||
                  v.shgs.some(s => s.shg_name.toLowerCase().includes(q) || s.shg_code.toLowerCase().includes(q))
                )
              : gp.villages

            return (
              <div key={gp.gp_id} className="bmmu-gp-node">
                <button type="button" className="bmmu-gp-row" onClick={() => toggleGp(gp.gp_id)}>
                  <ChevronIcon open={gpOpen} />
                  <span className="bmmu-level-icon">🏛️</span>
                  <div className="dash-row-body">
                    <span className="bmmu-gp-title">{gp.gp_name}</span>
                    <div className="dash-row-pills">
                      <span className="dash-pill">👥 {fmt(gp.member_count)}</span>
                      <span className="dash-pill dash-pill--green">🌳 {fmt(gp.plant_count)}</span>
                      <span className="dash-pill">{gp.villages.length} villages</span>
                    </div>
                  </div>
                </button>

                {gpOpen && gpVillages.map(village => {
                  const vilKey  = `${gp.gp_id}|${village.village_id}`
                  const vilOpen = q.length > 0 || openVillages.has(vilKey)
                  const vilShgs = q
                    ? village.shgs.filter(s =>
                        s.shg_name.toLowerCase().includes(q) ||
                        s.shg_code.toLowerCase().includes(q) ||
                        village.village_name.toLowerCase().includes(q)
                      )
                    : village.shgs

                  return (
                    <div key={village.village_id} className="bmmu-village-node">
                      <button type="button" className="bmmu-village-row" onClick={() => toggleVillage(gp.gp_id, village.village_id)}>
                        <ChevronIcon open={vilOpen} />
                        <span className="bmmu-level-icon">🌾</span>
                        <div className="dash-row-body">
                          <span className="bmmu-village-title">{village.village_name}</span>
                          <div className="dash-row-pills">
                            <span className="dash-pill">👥 {fmt(village.member_count)}</span>
                            <span className="dash-pill dash-pill--green">🌳 {fmt(village.plant_count)}</span>
                            <span className="dash-pill">{village.shgs.length} SHGs</span>
                          </div>
                        </div>
                      </button>

                      {vilOpen && vilShgs.map(shg => {
                        const shgKey  = `${gp.gp_id}|${village.village_id}|${shg.shg_code}`
                        const shgOpen = openShgs.has(shgKey)

                        return (
                          <div key={shg.shg_code} className="bmmu-shg-node">
                            <button type="button" className="bmmu-shg-row" onClick={() => toggleShg(gp.gp_id, village.village_id, shg.shg_code)}>
                              <ChevronIcon open={shgOpen} />
                              <span className="bmmu-level-icon">🤝</span>
                              <div className="dash-row-body">
                                <span className="bmmu-shg-title">
                                  {shg.shg_name}
                                  <code className="bmmu-shg-code">({shg.shg_code})</code>
                                </span>
                                <div className="dash-row-pills">
                                  <span className="dash-pill">👥 {fmt(shg.member_count)}</span>
                                  <span className="dash-pill dash-pill--green">🌳 {fmt(shg.plant_count)}</span>
                                </div>
                              </div>
                            </button>

                            {shgOpen && (
                              <BMMUMemberSublist
                                blockId={user.jurisdiction_id}
                                shgCode={shg.shg_code}
                                token={token}
                              />
                            )}
                          </div>
                        )
                      })}
                    </div>
                  )
                })}
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

// ── Aggregate (SMMU / DMMU) Dashboard ────────────────────────────────────────

function AggregateDashboard({
  user, lastUpdated, onRefresh, refreshing, token,
}: {
  user: any; lastUpdated: Date; onRefresh: () => void; refreshing: boolean; token: string
}) {
  const navigate = useNavigate()
  const { logout } = useAuth()

  const [summary,        setSummary]        = useState<Summary | null>(null)
  const [loading,        setLoading]        = useState(true)
  const [error,          setError]          = useState<string | null>(null)
  const [search,         setSearch]         = useState('')
  const [openDistricts,  setOpenDistricts]  = useState<Set<string>>(new Set())

  const fetchSummary = useCallback(() => {
    setLoading(true); setError(null)
    authFetch('/api/dashboard/summary', token)
      .then(body => {
        const data = body.data as Summary
        setSummary(data)
        if (data?.districts?.length > 0) setOpenDistricts(new Set([data.districts[0].district_id]))
      })
      .catch(e => {
        if (e.message.includes('Session expired')) { logout(); navigate('/login') }
        else setError(e.message)
      })
      .finally(() => setLoading(false))
  }, [token, logout, navigate])

  useEffect(() => { fetchSummary() }, [fetchSummary])

  const toggleDistrict = useCallback((id: string) => {
    setOpenDistricts(prev => {
      const n = new Set(prev); n.has(id) ? n.delete(id) : n.add(id); return n
    })
  }, [])

  const q = search.toLowerCase().trim()
  const filteredDistricts = summary?.districts?.filter(d =>
    !q || d.district_name.toLowerCase().includes(q) ||
    d.blocks.some(b => b.block_name.toLowerCase().includes(q))
  ) ?? []

  const isState   = user?.role === 'state'
  const roleLabel = isState ? 'SMMU' : 'DMMU'
  const subtitle  = isState
    ? `State-wide view (all Assam) · ${user?.full_name}`
    : `District: ${user?.jurisdiction_name ?? user?.jurisdiction_id} · ${user?.full_name}`

  if (loading && !summary) return (
    <div className="dash-center-loader"><Spinner label="Loading dashboard…" /></div>
  )

  return (
    <div className="dash">
      <ErrorBanner message={error} onDismiss={() => setError(null)} />

      <DashHeader
        title="Plantation Dashboard"
        subtitle={subtitle}
        roleLabel={roleLabel}
        lastUpdated={lastUpdated}
        onRefresh={onRefresh}
        refreshing={refreshing}
        showRefresh={isState}
      />

      <div className="dash-stats">
        <StatCard icon="👥" value={fmt(summary?.total_members)}   label="Members Registered" />
        <StatCard icon="🗺️" value={fmt(summary?.total_districts)} label="Districts Active" />
        <StatCard icon="🏘️" value={fmt(summary?.total_blocks)}    label="Blocks Active" />
        <StatCard icon="🌳" value={fmt(summary?.total_plants)}    label="Plants Requested" highlight />
      </div>

      <div className="search-bar" style={{ marginBottom: 20 }}>
        <svg className="search-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <circle cx="11" cy="11" r="8" /><path d="M21 21l-4.35-4.35" />
        </svg>
        <input
          className="search-input"
          placeholder="Search by district or block name…"
          value={search}
          onChange={e => setSearch(e.target.value)}
        />
        {search && <button className="search-clear" onClick={() => setSearch('')}>✕</button>}
      </div>

      {filteredDistricts.length === 0 ? (
        <div className="dash-empty">
          <div className="dash-empty-icon">🌱</div>
          <p className="dash-empty-title">No results found</p>
        </div>
      ) : (
        <div className="dash-tree">
          {filteredDistricts.map(district => {
            const distOpen     = q.length > 0 || openDistricts.has(district.district_id)
            const visibleBlocks = q
              ? district.blocks.filter(b =>
                  b.block_name.toLowerCase().includes(q) ||
                  district.district_name.toLowerCase().includes(q)
                )
              : district.blocks

            return (
              <div key={district.district_id} className="dash-district">
                {/* District header row */}
                <button
                  type="button"
                  className="dash-row dash-row--district"
                  onClick={() => toggleDistrict(district.district_id)}
                >
                  <ChevronIcon open={distOpen} />
                  <span className="dash-dist-icon">🗺️</span>
                  <div className="dash-row-body">
                    <span className="dash-row-title">{district.district_name}</span>
                    <div className="dash-row-pills">
                      <span className="dash-pill dash-pill--white">👥 {fmt(district.member_count)}</span>
                      <span className="dash-pill dash-pill--lime">🌳 {fmt(district.plant_count)}</span>
                      <span className="dash-pill dash-pill--white">{district.blocks.length} blocks</span>
                    </div>
                  </div>
                </button>

                {/* Blocks */}
                {distOpen && (
                  <div className="dash-blocks-list">
                    {visibleBlocks.map((block, idx) => (
                      <div
                        key={block.block_id}
                        className={`dash-block-row${idx === visibleBlocks.length - 1 ? ' dash-block-row--last' : ''}`}
                      >
                        <span className="dash-block-dot" />
                        <div className="dash-row-body">
                          <span className="dash-block-title">{block.block_name}</span>
                          <div className="dash-row-pills">
                            <span className="dash-pill">👥 {fmt(block.member_count)}</span>
                            <span className="dash-pill dash-pill--green">🌳 {fmt(block.plant_count)}</span>
                          </div>
                        </div>
                      </div>
                    ))}
                    {visibleBlocks.length === 0 && (
                      <div className="dash-blocks-empty">No active blocks.</div>
                    )}
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

// ── Main Container ────────────────────────────────────────────────────────────

export default function DashboardPage() {
  const { user } = useAuth()
  const [lastUpdated,    setLastUpdated]    = useState<Date>(new Date())
  const [refreshing,     setRefreshing]     = useState(false)
  const [refreshTrigger, setRefreshTrigger] = useState(0)

  // 5-hour auto-refresh
  useEffect(() => {
    const id = setInterval(() => {
      setLastUpdated(new Date()); setRefreshTrigger(p => p + 1)
    }, 5 * 60 * 60 * 1000)
    return () => clearInterval(id)
  }, [])

  const handleManualRefresh = useCallback(async () => {
    if (!user) return
    setRefreshing(true)
    try {
      await authFetch('/api/dashboard/cache/invalidate', user.token, { method: 'POST' })
    } catch (e) {
      console.warn('Cache invalidation failed:', e)
    } finally {
      setLastUpdated(new Date()); setRefreshTrigger(p => p + 1); setRefreshing(false)
    }
  }, [user])

  if (!user) return null

  if (user.role === 'block') {
    return (
      <BMMUDashboard
        key={`bmmu-${refreshTrigger}`}
        user={user}
        lastUpdated={lastUpdated}
        onRefresh={handleManualRefresh}
        refreshing={refreshing}
        token={user.token}
      />
    )
  }

  return (
    <AggregateDashboard
      key={`agg-${refreshTrigger}`}
      user={user}
      lastUpdated={lastUpdated}
      onRefresh={handleManualRefresh}
      refreshing={refreshing}
      token={user.token}
    />
  )
}
