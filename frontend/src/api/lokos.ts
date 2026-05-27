/**
 * API client for the plant-reg backend (port 8001).
 * In development Vite proxies /api/* → http://localhost:8001
 * so all calls below use the relative /api path.
 */
import type {
  APIResponse,
  District,
  Block,
  Panchayat,
  Village,
  SHG,
  Member,
  RegistrationSubmitPayload,
  RegistrationResult,
} from '@/types'

// ── Low-level fetch ──────────────────────────────────────────────────────────

async function apiFetch<T>(
  path: string,
  options?: RequestInit,
): Promise<T> {
  const res = await fetch(path, {
    headers: { 'Content-Type': 'application/json', ...options?.headers },
    ...options,
  })
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: res.statusText }))
    throw new Error(
      (err as { detail?: string }).detail ?? `HTTP ${res.status}`,
    )
  }
  const body: APIResponse<T> = await res.json()
  if (!body.success) throw new Error(body.message ?? 'Request failed')
  return body.data
}

// ── Location ─────────────────────────────────────────────────────────────────

export async function fetchDistricts(): Promise<District[]> {
  return apiFetch<District[]>('/api/location/districts')
}

export async function fetchBlocks(districtId: number | string): Promise<Block[]> {
  return apiFetch<Block[]>(`/api/location/blocks/${districtId}`)
}

export async function fetchPanchayats(
  districtId: number | string,
  blockId: number | string,
): Promise<Panchayat[]> {
  return apiFetch<Panchayat[]>(
    `/api/location/panchayats/${districtId}/${blockId}`,
  )
}

export async function fetchVillages(
  districtId: number | string,
  blockId: number | string,
  panchayatId?: number | string,
): Promise<Village[]> {
  const params = panchayatId
    ? `?panchayat_id=${panchayatId}`
    : ''
  return apiFetch<Village[]>(
    `/api/location/villages/${districtId}/${blockId}${params}`,
  )
}

// ── SHG ──────────────────────────────────────────────────────────────────────

export async function fetchSHGs(
  blockId: number | string,
  options?: { vid?: string; pid?: string },
): Promise<SHG[]> {
  const params = new URLSearchParams({ block_id: String(blockId) })
  if (options?.vid) params.set('vid', options.vid)
  if (options?.pid) params.set('pid', options.pid)
  return apiFetch<SHG[]>(`/api/shg?${params}`)
}

/** Returns SHG object with a `members` array. */
export async function fetchSHGMembers(shgCode: string): Promise<{ members?: Member[] } & SHG> {
  return apiFetch<{ members?: Member[] } & SHG>(`/api/shg/${encodeURIComponent(shgCode)}/members`)
}

// ── Registration ──────────────────────────────────────────────────────────────

export async function submitRegistration(
  payload: RegistrationSubmitPayload,
): Promise<RegistrationResult> {
  return apiFetch<RegistrationResult>('/api/registration', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export async function fetchRegistration(refNumber: string): Promise<RegistrationResult> {
  return apiFetch<RegistrationResult>(
    `/api/registration/${encodeURIComponent(refNumber)}`,
  )
}

/** FIX #15: Returns set of member_codes that are already registered. */
export async function checkRegisteredMembers(
  shgCode: string,
  memberCodes: string[],
): Promise<string[]> {
  if (memberCodes.length === 0) return []
  const params = new URLSearchParams({
    member_codes: memberCodes.join(','),
  })
  return apiFetch<string[]>(
    `/api/shg/${encodeURIComponent(shgCode)}/registered-members?${params}`,
  )
}
