/**
 * LoginPage — jurisdiction-selection login
 *
 * Three tabs:
 *   BMMU (Block)     — District dropdown → Block dropdown → password
 *   DMMU (District)  — District dropdown → password
 *   SMMU (State)     — password only
 *
 * Design matches the homepage light-cream glassmorphism theme.
 */
import { useState, useEffect, type FormEvent } from 'react'
import { useNavigate, useLocation } from 'react-router-dom'
import { useAuth, type Role } from '@/auth/AuthContext'

// ── Types ─────────────────────────────────────────────────────────────────────

interface District { id: string; name: string }
interface Block     { id: string; name: string }

// ── Small helper — calls the local proxy ─────────────────────────────────────

async function apiFetch<T>(path: string): Promise<T> {
  const res = await fetch(path, { headers: { Accept: 'application/json' } })
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  const body = await res.json() as { data: T }
  return body.data
}

// ── Tab config ────────────────────────────────────────────────────────────────

type Tab = 'block' | 'district' | 'state'

const TABS: { key: Tab; label: string; sublabel: string; role: Role; icon: string }[] = [
  { key: 'block',    label: 'BMMU', sublabel: 'Block Level',    role: 'block',    icon: '🏘️' },
  { key: 'district', label: 'DMMU', sublabel: 'District Level', role: 'district', icon: '🏛️' },
  { key: 'state',    label: 'SMMU', sublabel: 'State Level',    role: 'state',    icon: '🗺️' },
]

// ─────────────────────────────────────────────────────────────────────────────

export default function LoginPage() {
  const { login }  = useAuth()
  const navigate   = useNavigate()
  const location   = useLocation()
  const from       = (location.state as { from?: string })?.from ?? '/dashboard'

  const [tab,        setTab]        = useState<Tab>('block')
  const [districts,  setDistricts]  = useState<District[]>([])
  const [blocks,     setBlocks]     = useState<Block[]>([])
  const [districtId, setDistrictId] = useState('')
  const [blockId,    setBlockId]    = useState('')
  const [password,   setPassword]   = useState('')
  const [showPw,     setShowPw]     = useState(false)
  const [loading,    setLoading]    = useState(false)
  const [loadingLoc, setLoadingLoc] = useState(false)
  const [error,      setError]      = useState<string | null>(null)

  // Load districts once on mount
  useEffect(() => {
    apiFetch<{ district_id: number; district_name_en: string }[]>('/api/location/districts')
      .then(rows => setDistricts(rows.map(r => ({ id: String(r.district_id), name: r.district_name_en }))))
      .catch(() => { /* non-fatal */ })
  }, [])

  // Load blocks when districtId changes (block tab only)
  useEffect(() => {
    if (tab !== 'block' || !districtId) { setBlocks([]); setBlockId(''); return }
    setLoadingLoc(true)
    apiFetch<{ block_id: number; block_name_en: string }[]>(`/api/location/blocks/${districtId}`)
      .then(rows => setBlocks(rows.map(r => ({ id: String(r.block_id), name: r.block_name_en }))))
      .catch(() => setBlocks([]))
      .finally(() => setLoadingLoc(false))
    setBlockId('')
  }, [tab, districtId])

  // Reset fields when switching tabs
  const switchTab = (t: Tab) => {
    setTab(t); setDistrictId(''); setBlockId(''); setPassword(''); setError(null)
  }

  const currentTab = TABS.find(t => t.key === tab)!

  // Determine what jurisdiction to pass
  const getJurisdiction = (): { id: string | null; name: string | null } => {
    if (tab === 'state') return { id: null, name: null }
    if (tab === 'district') {
      const d = districts.find(x => x.id === districtId)
      return { id: districtId || null, name: d?.name ?? null }
    }
    // block
    const b = blocks.find(x => x.id === blockId)
    return { id: blockId || null, name: b?.name ?? null }
  }

  const isFormReady = (): boolean => {
    if (!password) return false
    if (tab === 'district') return !!districtId
    if (tab === 'block')    return !!districtId && !!blockId
    return true  // state: password only
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (!isFormReady()) return
    setLoading(true); setError(null)
    const { id, name } = getJurisdiction()
    try {
      await login(currentTab.role, id, name, password)
      navigate(from, { replace: true })
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="lp-root">
      {/* Decorative orbs */}
      <div className="lp-orb lp-orb--1" />
      <div className="lp-orb lp-orb--2" />

      <div className="lp-container">

        {/* Logo + title */}
        <div className="lp-brand">
          <div className="lp-logo-wrap">
            <img
              src="/images/asrlm_logo.png"
              alt="ASRLM"
              className="lp-logo"
            />
          </div>
          <h1 className="lp-title">Plantation Dashboard</h1>
          <p className="lp-sub">ASRLM · Assam State Rural Livelihood Mission</p>
        </div>

        {/* Card */}
        <div className="lp-card">

          {/* Tab strip */}
          <div className="lp-tabs">
            {TABS.map(t => (
              <button
                key={t.key}
                type="button"
                onClick={() => switchTab(t.key)}
                className={`lp-tab${tab === t.key ? ' lp-tab--active' : ''}`}
              >
                <span className="lp-tab-icon">{t.icon}</span>
                <span className="lp-tab-label">{t.label}</span>
                <span className="lp-tab-sub">{t.sublabel}</span>
              </button>
            ))}
          </div>

          {/* Form body */}
          <div className="lp-body">

            {/* Error banner */}
            {error && (
              <div className="alert alert-error" style={{ marginBottom: 16 }}>
                <span>⚠ {error}</span>
                <button className="alert-close" onClick={() => setError(null)}>✕</button>
              </div>
            )}

            <form onSubmit={handleSubmit} className="lp-form">

              {/* District dropdown — shown for block + district tabs */}
              {tab !== 'state' && (
                <div className="form-group">
                  <label htmlFor="district-select">District</label>
                  <div className="lp-select-wrap">
                    <select
                      id="district-select"
                      className="lp-select"
                      value={districtId}
                      onChange={e => setDistrictId(e.target.value)}
                      disabled={loading || districts.length === 0}
                    >
                      <option value="">— Select district —</option>
                      {districts.map(d => (
                        <option key={d.id} value={d.id}>{d.name}</option>
                      ))}
                    </select>
                    <span className="lp-select-arrow">▾</span>
                  </div>
                </div>
              )}

              {/* Block dropdown — shown for block tab only */}
              {tab === 'block' && (
                <div className="form-group">
                  <label htmlFor="block-select">Block</label>
                  <div className="lp-select-wrap">
                    <select
                      id="block-select"
                      className="lp-select"
                      value={blockId}
                      onChange={e => setBlockId(e.target.value)}
                      disabled={loading || !districtId || loadingLoc}
                    >
                      <option value="">
                        {loadingLoc
                          ? 'Loading blocks…'
                          : !districtId
                            ? '— Select district first —'
                            : blocks.length === 0
                              ? 'No blocks found'
                              : '— Select block —'}
                      </option>
                      {blocks.map(b => (
                        <option key={b.id} value={b.id}>{b.name}</option>
                      ))}
                    </select>
                    <span className="lp-select-arrow">▾</span>
                  </div>
                </div>
              )}

              {/* Password */}
              <div className="form-group">
                <label htmlFor="password">Password</label>
                <div className="lp-pw-wrap">
                  <input
                    id="password"
                    type={showPw ? 'text' : 'password'}
                    className="lp-input"
                    autoComplete="current-password"
                    placeholder="Enter password"
                    value={password}
                    onChange={e => setPassword(e.target.value)}
                    disabled={loading}
                  />
                  <button
                    type="button"
                    className="lp-pw-toggle"
                    onClick={() => setShowPw(s => !s)}
                    tabIndex={-1}
                  >
                    {showPw ? '🙈' : '👁️'}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                className="btn btn-primary btn-lg lp-submit"
                disabled={!isFormReady() || loading}
              >
                {loading
                  ? <><span className="spinner-sm" style={{ marginRight: 8 }} />Logging in…</>
                  : 'Login →'}
              </button>
            </form>
          </div>
        </div>

        {/* Role legend */}
        <div className="lp-legend">
          {[
            { role: 'BMMU', desc: 'Block Management Unit' },
            { role: 'DMMU', desc: 'District Management Unit' },
            { role: 'SMMU', desc: 'State Management Unit' },
          ].map(r => (
            <div key={r.role} className="lp-legend-chip">
              <div className="lp-legend-role">{r.role}</div>
              <div className="lp-legend-desc">{r.desc}</div>
            </div>
          ))}
        </div>

      </div>
    </div>
  )
}
