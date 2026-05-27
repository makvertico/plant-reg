/**
 * Auth context — stores the JWT token + user profile in localStorage.
 * Provides login(), logout(), and the current user everywhere in the app.
 *
 * Login is jurisdiction-selection based — no per-user accounts:
 *   Block/District → pick jurisdiction from dropdown + shared password
 *   State (SMMU)   → password only
 */
import { createContext, useContext, useState, useCallback, type ReactNode } from 'react'

// ── Types ─────────────────────────────────────────────────────────────────────

export type Role = 'state' | 'district' | 'block'

export interface AuthUser {
  username:          string        // jurisdiction_id or "smmu"
  full_name:         string        // jurisdiction_name or "SMMU"
  role:              Role
  jurisdiction_id:   string | null
  jurisdiction_name: string | null
  token:             string
}

interface AuthContextValue {
  user:    AuthUser | null
  login:   (
    role:              Role,
    jurisdictionId:    string | null,
    jurisdictionName:  string | null,
    password:          string,
  ) => Promise<void>
  logout:  () => void
  isAuth:  boolean
}

// ── Context ───────────────────────────────────────────────────────────────────

const AuthContext = createContext<AuthContextValue | null>(null)

const STORAGE_KEY = 'plantreg_auth'

function loadStored(): AuthUser | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    return raw ? (JSON.parse(raw) as AuthUser) : null
  } catch {
    return null
  }
}

// ── Provider ──────────────────────────────────────────────────────────────────

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(loadStored)

  const login = useCallback(async (
    role:             Role,
    jurisdictionId:   string | null,
    jurisdictionName: string | null,
    password:         string,
  ) => {
    const res = await fetch('/api/auth/login', {
      method:  'POST',
      headers: { 'Content-Type': 'application/json' },
      body:    JSON.stringify({
        role,
        jurisdiction_id:   jurisdictionId,
        jurisdiction_name: jurisdictionName,
        password,
      }),
    })

    if (!res.ok) {
      const err = await res.json().catch(() => ({ detail: 'Login failed' }))
      throw new Error((err as { detail?: string }).detail ?? 'Login failed')
    }

    const data = await res.json() as {
      access_token:      string
      full_name:         string
      role:              Role
      jurisdiction_id:   string | null
      jurisdiction_name: string | null
    }

    const authUser: AuthUser = {
      username:          data.jurisdiction_id ?? 'smmu',
      full_name:         data.full_name,
      role:              data.role,
      jurisdiction_id:   data.jurisdiction_id,
      jurisdiction_name: data.jurisdiction_name,
      token:             data.access_token,
    }

    localStorage.setItem(STORAGE_KEY, JSON.stringify(authUser))
    setUser(authUser)
  }, [])

  const logout = useCallback(() => {
    localStorage.removeItem(STORAGE_KEY)
    setUser(null)
  }, [])

  return (
    <AuthContext.Provider value={{ user, login, logout, isAuth: !!user }}>
      {children}
    </AuthContext.Provider>
  )
}

// ── Hook ──────────────────────────────────────────────────────────────────────

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>')
  return ctx
}

// ── Authenticated fetch helper ────────────────────────────────────────────────
// Use this inside pages that need auth — passes Bearer token automatically.

export async function authFetch(
  path: string,
  token: string,
  options: RequestInit = {},
): Promise<{ data: unknown; success: boolean; message: string }> {
  const res = await fetch(path, {
    ...options,
    headers: {
      'Accept':        'application/json',
      'Authorization': `Bearer ${token}`,
      ...options.headers,
    },
  })

  if (res.status === 401) throw new Error('Session expired. Please log in again.')
  if (res.status === 403) throw new Error('Access denied.')
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: res.statusText }))
    throw new Error((err as { detail?: string }).detail ?? `HTTP ${res.status}`)
  }
  return res.json()
}
