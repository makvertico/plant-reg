import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { Stepper, ErrorBanner } from '@/shared'
import { fetchDistricts, fetchBlocks, fetchPanchayats } from '@/api/lokos'
import type { District, Block, Panchayat, Village } from '@/types'

export default function LocationPage() {
  const navigate = useNavigate()
  const [error, setError] = useState<string | null>(null)

  const [districts, setDistricts]   = useState<District[]>([])
  const [blocks, setBlocks]         = useState<Block[]>([])
  const [gps, setGps]               = useState<Panchayat[]>([])
  const [villages, setVillages]     = useState<Village[]>([])

  const [loadingD, setLoadingD]     = useState(false)
  const [loadingB, setLoadingB]     = useState(false)
  const [loadingG, setLoadingG]     = useState(false)
  const [navigating, setNavigating] = useState(false)

  const [selectedDistrict, setSelectedDistrict] = useState<District | null>(null)
  const [selectedBlock, setSelectedBlock]       = useState<Block | null>(null)
  const [selectedGP, setSelectedGP]             = useState<Panchayat | null>(null)
  const [selectedVillage, setSelectedVillage]   = useState<Village | null>(null)

  // Load districts on mount
  useEffect(() => {
    const controller = new AbortController()
    setLoadingD(true)
    fetchDistricts()
      .then(d => setDistricts(d))
      .catch(e => { if (e.name !== 'AbortError') setError(`Could not load districts: ${e.message}`) })
      .finally(() => setLoadingD(false))
    return () => controller.abort()
  }, [])

  // Load blocks when district changes
  useEffect(() => {
    if (!selectedDistrict) { setBlocks([]); setSelectedBlock(null); return }
    const controller = new AbortController()
    setBlocks([]); setSelectedBlock(null)
    setGps([]); setSelectedGP(null)
    setVillages([]); setSelectedVillage(null)
    setLoadingB(true)
    fetchBlocks(selectedDistrict.district_id)
      .then(b => setBlocks(b))
      .catch(e => { if (e.name !== 'AbortError') setError(`Could not load blocks: ${e.message}`) })
      .finally(() => setLoadingB(false))
    return () => controller.abort()
  }, [selectedDistrict])

  // Load panchayats (which embed villagelists) when block changes
  useEffect(() => {
    if (!selectedDistrict || !selectedBlock) {
      setGps([]); setSelectedGP(null)
      setVillages([]); setSelectedVillage(null)
      return
    }
    const controller = new AbortController()
    setGps([]); setSelectedGP(null)
    setVillages([]); setSelectedVillage(null)
    setLoadingG(true)
    fetchPanchayats(selectedDistrict.district_id, selectedBlock.block_id)
      .then(p => setGps(p))
      .catch(e => { if (e.name !== 'AbortError') setError(`Could not load GPs: ${e.message}`) })
      .finally(() => setLoadingG(false))
    return () => controller.abort()
  }, [selectedBlock]) // eslint-disable-line react-hooks/exhaustive-deps

  // Populate village dropdown from embedded villagelist
  useEffect(() => {
    if (!selectedGP) { setVillages([]); setSelectedVillage(null); return }
    setVillages(selectedGP.villagelist as Village[] || [])
    setSelectedVillage(null)
  }, [selectedGP])

  const handleContinue = () => {
    if (!selectedDistrict || !selectedBlock || !selectedGP || !selectedVillage) return
    setNavigating(true)
    navigate(
      `/reg/${selectedDistrict.district_id}/${selectedBlock.block_id}/${selectedGP.panchayat_id}/${selectedVillage.villageId}`,
      {
        state: {
          districtName: selectedDistrict.district_name_en,
          blockName:    selectedBlock.block_name_en,
          gpName:       selectedGP.panchayat_name_en,
          villageName:  selectedVillage.villageNameEnglish,
        },
      }
    )
  }

  return (
    <>
      <Stepper current={1} />
      <ErrorBanner message={error} onDismiss={() => setError(null)} />
      <div className="card">
        <div className="step-head">
          <div className="step-num">1</div>
          <div>
            <h2>Select Location</h2>
            <p className="step-desc">Choose District → Block → Gram Panchayat → Village</p>
          </div>
        </div>

        <div className="form-grid">
          {/* District */}
          <div className="form-group">
            <label>
              District
              {loadingD && <span className="loading-tag">Loading…</span>}
            </label>
            <select
              value={selectedDistrict?.district_id ?? ''}
              onChange={e => {
                const d = districts.find(x => String(x.district_id) === e.target.value)
                setSelectedDistrict(d ?? null)
              }}
              disabled={loadingD}
            >
              <option value="">{loadingD ? 'Loading districts…' : 'Select District'}</option>
              {districts.map(d => (
                <option key={d.district_id} value={d.district_id}>{d.district_name_en}</option>
              ))}
            </select>
          </div>

          {/* Block */}
          <div className="form-group">
            <label>
              Block
              {loadingB && <span className="loading-tag">Loading…</span>}
            </label>
            <select
              value={selectedBlock?.block_id ?? ''}
              onChange={e => {
                const b = blocks.find(x => String(x.block_id) === e.target.value)
                setSelectedBlock(b ?? null)
              }}
              disabled={!selectedDistrict || loadingB}
            >
              <option value="">
                {!selectedDistrict ? 'Select District first' : loadingB ? 'Loading blocks…' : 'Select Block'}
              </option>
              {blocks.map(b => (
                <option key={b.block_id} value={b.block_id}>{b.block_name_en}</option>
              ))}
            </select>
          </div>

          {/* Gram Panchayat */}
          <div className="form-group">
            <label>
              Gram Panchayat
              {loadingG && <span className="loading-tag">Loading…</span>}
            </label>
            <select
              value={selectedGP?.panchayat_id ?? ''}
              onChange={e => {
                const g = gps.find(x => String(x.panchayat_id) === e.target.value)
                setSelectedGP(g ?? null)
              }}
              disabled={!selectedBlock || loadingG}
            >
              <option value="">
                {!selectedBlock ? 'Select Block first' : loadingG ? 'Loading GPs…' : 'Select Gram Panchayat'}
              </option>
              {gps.map(g => (
                <option key={g.panchayat_id} value={g.panchayat_id}>{g.panchayat_name_en}</option>
              ))}
            </select>
          </div>

          {/* Village */}
          <div className="form-group">
            <label>Village</label>
            <select
              value={selectedVillage?.villageId ?? ''}
              onChange={e => {
                const v = villages.find(x => String(x.villageId) === e.target.value)
                setSelectedVillage(v ?? null)
              }}
              disabled={!selectedGP || villages.length === 0}
            >
              <option value="">
                {!selectedGP ? 'Select Gram Panchayat first' : villages.length === 0 ? 'No villages available' : 'Select Village'}
              </option>
              {villages.map(v => (
                <option key={v.villageId} value={v.villageId}>{v.villageNameEnglish}</option>
              ))}
            </select>
          </div>
        </div>

        <div className="step-actions">
          <span />
          <button
            className="btn btn-primary"
            disabled={!selectedVillage || navigating}
            onClick={handleContinue}
          >
            {navigating
              ? <><span className="spinner-sm" style={{ marginRight: 6 }} />Loading…</>
              : 'Continue →'}
          </button>
        </div>
      </div>
    </>
  )
}
