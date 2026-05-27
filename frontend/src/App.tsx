import { useState, useEffect } from 'react'
import { Routes, Route, Navigate, NavLink, useLocation } from 'react-router-dom'
import './App.css'

import { useAuth } from '@/auth/AuthContext'

import HomePage         from '@/pages/HomePage'
import LoginPage        from '@/pages/LoginPage'
import LocationPage     from '@/pages/LocationPage'
import SHGListPage      from '@/pages/SHGListPage'
import MemberListPage   from '@/pages/MemberListPage'
import MemberDetailPage from '@/pages/MemberDetailPage'
import PlantsPage       from '@/pages/PlantsPage'
import SuccessPage      from '@/pages/SuccessPage'
import DashboardPage    from '@/pages/DashboardPage'

// ── Protected route — redirects to /login if not authenticated ────────────────

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { isAuth } = useAuth()
  const location   = useLocation()
  if (!isAuth) {
    return <Navigate to="/login" state={{ from: location.pathname }} replace />
  }
  return <>{children}</>
}

// ── App shell ─────────────────────────────────────────────────────────────────

export default function App() {
  const location  = useLocation()
  const { isAuth, user, logout } = useAuth()
  const isHome    = location.pathname === '/'
  const isLogin   = location.pathname === '/login'
  const hideShell = isHome || isLogin
  const [menuOpen, setMenuOpen] = useState(false)

  useEffect(() => { setMenuOpen(false) }, [location.pathname])

  return (
    <div className="app">
      {!hideShell && (
        <header className="app-header">
          <div className="header-inner">
            <div className="header-brand">
              <img src="/images/asrlm_logo.png" alt="ASRLM" className="header-logo-img" />
              <div>
                <h1 className="header-title">ASRLM</h1>
                <p className="header-sub">Assam State Rural Livelihood Mission</p>
              </div>
            </div>

            <nav className={`header-nav ${menuOpen ? 'header-nav--open' : ''}`}>
              <NavLink to="/"    className={({ isActive }) => `header-nav-link${isActive ? ' active' : ''}`} end>Home</NavLink>
              <NavLink to="/reg" className={({ isActive }) => `header-nav-link${isActive ? ' active' : ''}`}>Register</NavLink>
              {isAuth && (
                <NavLink to="/dashboard" className={({ isActive }) => `header-nav-link${isActive ? ' active' : ''}`}>Dashboard</NavLink>
              )}
              {isAuth ? (
                <button
                  className="header-nav-link"
                  onClick={logout}
                  style={{ background: 'none', border: 'none', cursor: 'pointer' }}
                >
                  Logout ({user?.full_name})
                </button>
              ) : (
                null   /* Login page still reachable at /login — button intentionally hidden */
              )}
            </nav>

            <button
              className={`header-hamburger ${menuOpen ? 'header-hamburger--open' : ''}`}
              onClick={() => setMenuOpen(m => !m)}
              aria-label="Toggle navigation"
            >
              <span className="ham-bar" />
              <span className="ham-bar" />
              <span className="ham-bar" />
            </button>
          </div>
        </header>
      )}

      <main className={hideShell ? '' : 'app-main'}>
        <Routes>
          {/* Public */}
          <Route path="/"         element={<HomePage />} />
          <Route path="/login"    element={<LoginPage />} />

          {/* Registration (public — field officers register on behalf of members) */}
          <Route path="/reg"      element={<LocationPage />} />
          <Route path="/reg/done" element={<SuccessPage />} />
          <Route path="/reg/:districtId/:blockId/:gpId/:villageId"                               element={<SHGListPage />} />
          <Route path="/reg/:districtId/:blockId/:gpId/:villageId/:shgCode"                      element={<MemberListPage />} />
          <Route path="/reg/:districtId/:blockId/:gpId/:villageId/:shgCode/:memberCode"          element={<MemberDetailPage />} />
          <Route path="/reg/:districtId/:blockId/:gpId/:villageId/:shgCode/:memberCode/plants"   element={<PlantsPage />} />

          {/* Dashboard — protected */}
          <Route
            path="/dashboard"
            element={
              <ProtectedRoute>
                <DashboardPage />
              </ProtectedRoute>
            }
          />

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>

      {!hideShell && (
        <footer className="app-footer">
          ASRLMS DAY-NRLM Plantation Drive · Powered by LokOS API
        </footer>
      )}
    </div>
  )
}
