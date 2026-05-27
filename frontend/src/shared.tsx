// Shared utilities, constants and components for the plant-reg frontend
// Mirrors the reference lokos-api frontend's shared.jsx but in TypeScript.

export const STATE_ID    = '04'
export const STATE_SHORT = 'AS'
export const STATE_NAME  = 'Assam'

// ── Low-level fetch (wraps the plant-reg APIResponse envelope) ───────────────

export async function apiFetch(path: string, options: RequestInit = {}): Promise<{ data: unknown }> {
  const headers: HeadersInit = { Accept: 'application/json', ...options.headers }
  const res = await fetch(path, { ...options, headers })
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: res.statusText }))
    throw new Error((err as { detail?: string }).detail ?? `HTTP ${res.status}`)
  }
  return res.json()
}

// ── Stepper ──────────────────────────────────────────────────────────────────

const STEPS = [
  { num: 1, label: 'Location' },
  { num: 2, label: 'SHG' },
  { num: 3, label: 'Member' },
  { num: 4, label: 'Details' },
  { num: 5, label: 'Plants' },
]

export function Stepper({ current }: { current: number }) {
  return (
    <div className="stepper">
      {STEPS.map((s, idx) => (
        <div key={s.num} className="stepper-item">
          <div className={`stepper-circle ${
            current > s.num ? 'done' : current === s.num ? 'active' : ''
          }`}>
            {current > s.num ? '✓' : s.num}
          </div>
          <span className={`stepper-label ${current === s.num ? 'active' : ''}`}>{s.label}</span>
          {idx < STEPS.length - 1 && (
            <div className={`stepper-line ${current > s.num ? 'done' : ''}`} />
          )}
        </div>
      ))}
    </div>
  )
}

// ── Spinner ──────────────────────────────────────────────────────────────────

export function Spinner({ label = 'Loading…' }: { label?: string }) {
  return (
    <div className="loading-state">
      <div className="spinner" />
      <p>{label}</p>
    </div>
  )
}

// ── EmptyState ───────────────────────────────────────────────────────────────

export function EmptyState({ icon = '🔍', message }: { icon?: string; message: string }) {
  return (
    <div className="empty-state">
      <span className="empty-icon">{icon}</span>
      <p>{message}</p>
    </div>
  )
}

// ── ErrorBanner ──────────────────────────────────────────────────────────────

export function ErrorBanner({
  message,
  onDismiss,
}: {
  message: string | null
  onDismiss: () => void
}) {
  if (!message) return null
  return (
    <div className="alert alert-error">
      <span>⚠ {message}</span>
      <button className="alert-close" onClick={onDismiss}>✕</button>
    </div>
  )
}

// ── SummaryRow ───────────────────────────────────────────────────────────────

export function SummaryRow({
  label,
  value,
  mono = false,
  highlight = false,
}: {
  label: string
  value?: string | number | null
  mono?: boolean
  highlight?: boolean
}) {
  if (!value && value !== 0) return null
  return (
    <div className={`summary-row ${highlight ? 'summary-row--highlight' : ''}`}>
      <span className="summary-key">{label}</span>
      <span className={`summary-val${highlight ? ' summary-val--highlight' : ''}${mono ? ' summary-val--mono' : ''}`}>
        {value}
      </span>
    </div>
  )
}
