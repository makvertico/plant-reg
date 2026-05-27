/**
 * HomePage — Premium Environment Day Theme & Livelihoods Lighter Redesign
 */
import { Link } from 'react-router-dom'
import { useState, useEffect, useRef, useCallback } from 'react'
import { useAuth } from '@/auth/AuthContext'

// ── Animated counter ──────────────────────────────────────────────────────────

function useCountUp(target: number, duration = 2200): [number, React.RefObject<HTMLDivElement | null>] {
  const [count, setCount] = useState(0)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return
      observer.disconnect()
      let start: number | null = null
      const step = (ts: number) => {
        if (!start) start = ts
        const progress = Math.min((ts - start) / duration, 1)
        const ease = 1 - Math.pow(1 - progress, 3)
        setCount(Math.floor(ease * target))
        if (progress < 1) requestAnimationFrame(step)
      }
      requestAnimationFrame(step)
    }, { threshold: 0.3 })
    if (ref.current) observer.observe(ref.current)
    return () => observer.disconnect()
  }, [target, duration])
  return [count, ref]
}

function Counter({ value, label, suffix = '', icon }: { value: number; label: string; suffix?: string; icon: string }) {
  const [count, ref] = useCountUp(value)
  return (
    <div className="hp-counter" ref={ref}>
      <div className="hp-counter-icon">{icon}</div>
      <div className="hp-counter-value">{count.toLocaleString('en-IN')}{suffix}</div>
      <div className="hp-counter-label">{label}</div>
    </div>
  )
}

// Official brand assets loaded successfully

// ── World Environment Day Animated Badge ──────────────────────────────────────

function WorldEnvironmentDayBadge() {
  return (
    <div className="wed-animated-badge" aria-label="World Environment Day 2026 badge">
      <div className="wed-rotating-globe-leaves">
        <svg viewBox="0 0 100 100" className="wed-svg-spin" width="40" height="40">
          <circle cx="50" cy="50" r="42" stroke="rgba(22,163,74,.24)" strokeWidth="3.5" strokeDasharray="6, 6" fill="none" />
          <path d="M50 10 C54 22, 46 30, 50 40 C46 30, 38 22, 50 10 Z" fill="#16a34a" />
          <path d="M82 48 C72 52, 64 44, 54 48 C64 44, 72 36, 82 48 Z" fill="#15803d" transform="rotate(120, 50, 50)" />
          <path d="M18 48 C28 52, 36 44, 46 48 C36 44, 28 36, 18 48 Z" fill="#86efac" transform="rotate(240, 50, 50)" />
          <path d="M50 32 Q56 40 50 54 Q44 40 50 32 Z" fill="#22c55e" />
        </svg>
      </div>
      <div className="wed-text-wrap">
        <span className="wed-title">World Environment Day 2026</span>
        <span className="wed-subtitle">🍃 Mega Plantation Drive · June 5</span>
      </div>
    </div>
  )
}

// ── Abstract plantation tree SVG (Hero decoration) ─────────────────────────────

function AbstractTree() {
  return (
    <div className="hp-tree-wrap" aria-hidden="true">
      <svg className="hp-tree-svg" viewBox="0 0 320 500" fill="none" xmlns="http://www.w3.org/2000/svg">
        <rect x="148" y="320" width="24" height="160" rx="12" fill="rgba(22,163,74,.18)" />
        <path d="M160 478 Q128 468 94 482" stroke="rgba(22,163,74,.12)" strokeWidth="10" strokeLinecap="round" />
        <path d="M160 478 Q192 468 226 482" stroke="rgba(22,163,74,.12)" strokeWidth="10" strokeLinecap="round" />
        <path d="M156 338 Q112 298 68 270" stroke="rgba(22,163,74,.28)" strokeWidth="14" strokeLinecap="round" />
        <path d="M164 318 Q205 278 246 252" stroke="rgba(22,163,74,.24)" strokeWidth="12" strokeLinecap="round" />
        <path d="M154 360 Q118 330 80 322" stroke="rgba(22,163,74,.18)" strokeWidth="9" strokeLinecap="round" />
        <path d="M166 348 Q198 318 222 308" stroke="rgba(22,163,74,.16)" strokeWidth="8" strokeLinecap="round" />
        <path d="M68 270 Q46 240 26 230" stroke="rgba(22,163,74,.16)" strokeWidth="7" strokeLinecap="round" />
        <path d="M246 252 Q270 222 284 210" stroke="rgba(22,163,74,.15)" strokeWidth="7" strokeLinecap="round" />
        <ellipse cx="160" cy="195" rx="110" ry="86" fill="rgba(22,163,74,.05)" />
        <ellipse cx="160" cy="162" rx="90" ry="72" fill="rgba(22,163,74,.07)" />
        <ellipse cx="118" cy="175" rx="70" ry="56" fill="rgba(22,163,74,.07)" />
        <ellipse cx="202" cy="168" rx="74" ry="60" fill="rgba(22,163,74,.07)" />
        <ellipse cx="160" cy="128" rx="76" ry="62" fill="rgba(22,163,74,.09)" />
        <ellipse cx="160" cy="74" rx="50" ry="44" fill="rgba(22,163,74,.11)" />
      </svg>
    </div>
  )
}

// ── Scroll-to helper ──────────────────────────────────────────────────────────

function scrollTo(id: string) {
  document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}

// ── Main component ────────────────────────────────────────────────────────────

export default function HomePage() {
  const { isAuth } = useAuth()
  const [scrolled, setScrolled] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)

  useEffect(() => {
    const handler = () => setScrolled(window.scrollY > 56)
    window.addEventListener('scroll', handler, { passive: true })
    return () => window.removeEventListener('scroll', handler)
  }, [])

  const closeMenu = useCallback(() => setMenuOpen(false), [])

  return (
    <div className="hp">

      {/* ── Announcement bar ─────────────────────────── */}
      <div className="hp-announce">
        <span className="hp-announce-dot" />
        🌿 Mega Plantation Drive · World Environment Day 2026 · June 5, 2026 · ASRLM, Govt. of Assam
        <span className="hp-announce-dot" />
      </div>

      {/* ── Navbar ─────────────────────────────────── */}
      <nav className={`hp-nav ${scrolled ? 'hp-nav--scrolled' : ''}`}>
        <div className="hp-nav-inner">
          <div className="hp-nav-brand">
            <img src="/images/asrlm_logo.png" alt="ASRLM" className="hp-nav-logo" />
            <div className="hp-nav-brand-text">
              <div className="hp-nav-title">ASRLM</div>
              <div className="hp-nav-sub">Assam State Rural Livelihood Mission</div>
            </div>
          </div>

          <div className="hp-nav-links hp-nav-links--desk">
            <button className="hp-nav-link" onClick={() => scrollTo('about')}>About</button>
            <button className="hp-nav-link" onClick={() => scrollTo('process')}>How to Register</button>
            <button className="hp-nav-link" onClick={() => scrollTo('biodiversity')}>Biodiversity 2026</button>
          </div>

          <div className="hp-nav-actions">
            {isAuth && (
              <Link to="/dashboard" className="hp-nav-btn hp-nav-btn--outline">Dashboard</Link>
            )}
            <Link to="/reg" className="hp-nav-btn hp-nav-btn--solid">Register Now →</Link>
          </div>

          <button
            className={`hp-hamburger ${menuOpen ? 'hp-hamburger--open' : ''}`}
            onClick={() => setMenuOpen(m => !m)}
            aria-label="Toggle menu"
          >
            <span /><span /><span />
          </button>
        </div>

        {/* Mobile menu */}
        {menuOpen && (
          <div className="hp-mobile-menu" onClick={closeMenu}>
            <button className="hp-mobile-link" onClick={() => scrollTo('about')}>About the Drive</button>
            <button className="hp-mobile-link" onClick={() => scrollTo('process')}>How to Register</button>
            <button className="hp-mobile-link" onClick={() => scrollTo('biodiversity')}>Biodiversity 2026</button>
            {isAuth && (
              <Link to="/dashboard" className="hp-mobile-link">Dashboard</Link>
            )}
            <Link to="/reg" className="hp-mobile-cta">Register Now →</Link>
          </div>
        )}
      </nav>

      {/* ── Hero ─────────────────────────────────────── */}
      <section className="hp-hero">
        <AbstractTree />
        <div className="hp-hero-orb hp-hero-orb--1" />
        <div className="hp-hero-orb hp-hero-orb--2" />
        <div className="hp-hero-orb hp-hero-orb--3" />

        <div className="hp-hero-particles" aria-hidden="true">
          {[...Array(16)].map((_, i) => (
            <div key={i} className="hp-leaf" style={{
              left: `${3 + i * 6.1}%`,
              animationDelay: `${i * 0.44}s`,
              animationDuration: `${5.2 + (i % 5) * 0.9}s`,
              width:  `${8 + (i % 3) * 4}px`,
              height: `${10 + (i % 3) * 5}px`,
            }} />
          ))}
        </div>

        <div className="hp-hero-inner">
          {/* Left Column */}
          <div className="hp-hero-left">
            <WorldEnvironmentDayBadge />

            <h1 className="hp-hero-h1">
              Empowering Rural Assam,<br />
              <span className="hp-hero-accent">One Tree</span>{' '}
              <span className="hp-hero-accent">at a Time.</span>
            </h1>

            <p className="hp-hero-desc">
              ASRLMS mobilises over <strong>35+ lakh</strong> Self-Help Group members across Assam
              under DAY-NRLM to build resilient livelihoods and a greener future —
              register your SHG today.
            </p>

            <div className="hp-hero-actions">
              <Link to="/reg" className="hp-btn hp-btn--primary hp-btn--lg">
                Register Now →
              </Link>
              <button
                className="hp-btn hp-btn--glass hp-btn--lg"
                onClick={() => scrollTo('process')}
              >
                How It Works
              </button>
            </div>

            {/* Social proof row */}
            <div className="hp-social-proof">
              <div className="hp-avatars">
                {['🌱','🌿','🪴','🌳','🌲'].map((e, i) => (
                  <div key={i} className="hp-avatar-bubble" style={{ zIndex: 5 - i, marginLeft: i ? '-10px' : 0 }}>
                    {e}
                  </div>
                ))}
              </div>
              <div>
                <div className="hp-social-val">35+ Lakh SHG Members</div>
                <div className="hp-social-lab">mobilised across all 35 districts of Assam</div>
              </div>
            </div>

            {/* Partner chips */}
            <div className="hp-hero-partner-chips">
              <div className="hp-pchip">
                <img src="/images/asrlm_logo.png" alt="ASRLMS" className="hp-pchip-logo" />
                <span>ASRLMS</span>
              </div>
              <div className="hp-pchip">
                <img src="/images/Seal_of_Assam.svg" alt="P&amp;RD" className="hp-pchip-logo" />
                <span>P&amp;RD Dept</span>
              </div>
              <div className="hp-pchip">
                <img src="/images/nrlm.png" alt="DAY-NRLM" className="hp-pchip-logo" />
                <span>DAY-NRLM</span>
              </div>
            </div>

            {/* CM photo — mobile only (inside hero-left so it flows in the column) */}
            <div className="hp-hero-cm-mobile">
              <div className="hp-hero-cm-mobile-inner">
                <img
                  src="/images/cm_official_no3.png"
                  alt="Honourable Chief Minister of Assam"
                  className="hp-hero-cm-mobile-img"
                />
                <div className="hp-hero-cm-mobile-caption">
                  <span className="hp-cm-caption-tag" style={{ fontSize: '.6rem' }}>Green Assam Vision 2026</span>
                  <div className="hp-hero-cm-mobile-title">SHG Mega Plantation Drive</div>
                  <div className="hp-hero-cm-mobile-sub">🌿 Honourable Chief Minister of Assam</div>
                </div>
              </div>
            </div>
          </div>

          {/* Right Column — CM Portrait (desktop only) */}
          <div className="hp-hero-right">
            <div className="hp-cm-focal">
              <div className="hp-cm-img-wrap">
                <img
                  src="/images/cm_official_no3.png"
                  alt="Honourable Chief Minister of Assam"
                  className="hp-cm-img"
                />
                <div className="hp-cm-img-overlay" />
              </div>

              <div className="hp-glass-badge hp-glass-badge--tr">
                <div className="hp-glass-badge-icon">🌳</div>
                <div>
                  <div className="hp-glass-badge-val">50 Lakh+</div>
                  <div className="hp-glass-badge-lab">Trees to be Planted</div>
                </div>
              </div>

              <div className="hp-cm-caption">
                <div className="hp-cm-caption-tag">Green Assam Vision 2026</div>
                <div className="hp-cm-caption-title">SHG Mega Plantation Drive</div>
                <div className="hp-cm-caption-sub">🌿 Honourable Chief Minister of Assam</div>
              </div>

              <div className="hp-glass-badge hp-glass-badge--bl">
                <div className="hp-glass-badge-icon">📅</div>
                <div>
                  <div className="hp-glass-badge-val">June 5, 2026</div>
                  <div className="hp-glass-badge-lab">Environment Day</div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Wave transition */}
        <div className="hp-hero-wave" aria-hidden="true">
          <svg viewBox="0 0 1440 90" preserveAspectRatio="none">
            <path d="M0,45 C240,90 480,0 720,45 C960,90 1200,0 1440,45 L1440,90 L0,90 Z" fill="#fff" />
          </svg>
        </div>
      </section>

      {/* ── Official Partners Strip ────────────────────────────── */}
      <section className="hp-partners">
        <div className="hp-partners-inner">
          <div className="hp-partners-label">Supported By</div>
          <div className="hp-partners-list">

            <div className="hp-partner-item">
              <div className="hp-partner-emblem-wrap hp-partner-emblem-wrap--asrlm">
                <img src="/images/asrlm_logo.png" alt="ASRLMS" className="hp-partner-logo" />
              </div>
              <div>
                <div className="hp-partner-name">ASRLMS</div>
                <div className="hp-partner-sub">Assam State Rural Livelihoods Mission</div>
              </div>
            </div>

            <div className="hp-partner-divider" />

            <div className="hp-partner-item">
              <div className="hp-partner-emblem-wrap hp-partner-emblem-wrap--assam">
                <img src="/images/Seal_of_Assam.svg" alt="P&amp;RD" className="hp-partner-logo" />
              </div>
              <div>
                <div className="hp-partner-name">P&amp;RD Department</div>
                <div className="hp-partner-sub">Panchayat &amp; Rural Development, Assam</div>
              </div>
            </div>

            <div className="hp-partner-divider" />

            <div className="hp-partner-item">
              <div className="hp-partner-emblem-wrap hp-partner-emblem-wrap--nrlm">
                <img src="/images/nrlm.png" alt="DAY-NRLM" className="hp-partner-logo" />
              </div>
              <div>
                <div className="hp-partner-name">DAY-NRLM</div>
                <div className="hp-partner-sub">Ministry of Rural Development, GoI</div>
              </div>
            </div>

            <div className="hp-partner-divider" />

            <div className="hp-partner-item">
              <div className="hp-partner-emblem-wrap hp-partner-emblem-wrap--assam">
                <img src="/images/Seal_of_Assam.svg" alt="Govt. of Assam" className="hp-partner-logo" />
              </div>
              <div>
                <div className="hp-partner-name">Govt. of Assam</div>
                <div className="hp-partner-sub">Government of Assam</div>
              </div>
            </div>

          </div>
        </div>
      </section>

      {/* ── Impact Counters ──────────────────────────────────── */}
      <section className="hp-counters" id="districts">
        <div className="hp-section-inner">
          <Counter value={35}      suffix=""    icon="🗺️"  label="Districts of Assam" />
          <Counter value={200}     suffix="+"   icon="🏘️"  label="Blocks Covered" />
          <Counter value={3500000} suffix="+"   icon="👩‍🌾"  label="SHG Members" />
          <Counter value={5000000} suffix="+"   icon="🌳"  label="Trees to be Planted" />
        </div>
      </section>

      {/* ── Mission / About the Drive ─────────────────────────── */}
      <section className="hp-mission" id="about">
        <div className="hp-mission-inner">
          <div className="hp-mission-text">
            <div className="hp-section-tag">About the Drive</div>
            <h2 className="hp-section-h2" style={{ textAlign: 'left' }}>
              Mobilising Assam's SHGs<br />
              <span className="hp-green">for a Greener Tomorrow</span>
            </h2>
            <p className="hp-mission-desc">
              The <strong>Assam State Rural Livelihoods Mission Society (ASRLMS)</strong> under
              DAY-NRLM is spearheading Assam's largest SHG-driven plantation drive in 2026 —
              mobilising over <strong>35+ lakh women SHG members</strong> across all 35 districts to
              plant trees on their homesteads, community lands, and riverbanks.
            </p>
            <p className="hp-mission-desc">
              Jointly led by the <strong>Panchayat &amp; Rural Development (P&amp;RD) Department</strong>,
              Govt. of Assam, this drive contributes to India's national forest cover targets and
              climate commitments under the Paris Agreement — while generating long-term livelihood
              opportunities for rural families.
            </p>
            <div className="hp-mission-pills">
              {['35+ Lakh SHGs', '35 Districts', 'June 5, 2026', 'P&RD + ASRLMS', 'DAY-NRLM'].map(p => (
                <span key={p} className="hp-mission-pill">{p}</span>
              ))}
            </div>
            <Link to="/reg" className="hp-btn hp-btn--primary" style={{ marginTop: '28px', display: 'inline-flex' }}>
              Register Your SHG →
            </Link>
          </div>

          <div className="hp-mission-visual">
            <div className="hp-mission-img-wrap">
              <img src="/images/asrlm.jpg" alt="ASRLMS Drive" className="hp-mission-img" />
              <div className="hp-mission-img-overlay" />
              <div className="hp-mission-img-badge">
                <div className="hp-mission-badge-val">Est. 2012</div>
                <div className="hp-mission-badge-lab">ASRLMS Assam</div>
              </div>
            </div>
            <div className="hp-mission-blob" aria-hidden="true" />
          </div>
        </div>
      </section>

      {/* ── Three Pillars of Green Assam ──────────────────────── */}
      <section className="hp-section hp-what" id="what">
        <div className="hp-blob hp-blob--tl" aria-hidden="true" />
        <div className="hp-blob hp-blob--br" aria-hidden="true" />

        <div className="hp-section-inner hp-section-inner--col" style={{ position: 'relative', zIndex: 1 }}>
          <div className="hp-section-tag">What We Do</div>
          <h2 className="hp-section-h2">
            Three Pillars of{' '}
            <span className="hp-green">Green Assam</span>
          </h2>
          <p className="hp-section-sub">
            Each tree planted is a promise — to Assam's forests, its rivers, and the families who depend on them.
          </p>

          <div className="hp-what-grid">
            {[
              {
                icon: '🌳', iconBg: 'linear-gradient(135deg, #22c55e, #16a34a)',
                accent: '#16a34a', borderColor: 'rgba(22,163,74,.2)',
                title: 'Green Cover Restoration',
                desc: "Planting native species on degraded lands, riverbanks and homesteads across Assam's 35 districts to restore lost forest cover.",
                tags: ['Native Species', 'Homestead', 'River Banks'],
              },
              {
                icon: '💧', iconBg: 'linear-gradient(135deg, #38bdf8, #0284c7)',
                accent: '#0284c7', borderColor: 'rgba(2,132,199,.2)',
                title: 'Water Bodies & Wetlands',
                desc: "Assam's Brahmaputra and its tributaries are protected by trees. Plantation along waterways prevents erosion and maintains water quality.",
                tags: ['Brahmaputra', 'Wetlands', 'Anti-Erosion'],
              },
              {
                icon: '🌾', iconBg: 'linear-gradient(135deg, #eab308, #ca8a04)',
                accent: '#ca8a04', borderColor: 'rgba(202,138,4,.2)',
                title: 'SHG Livelihoods',
                desc: "Fruit trees, bamboo, and agro-forestry species provide long-term income, food security and nutrition for SHG member families.",
                tags: ['Fruit Trees', 'Bamboo', 'Agro-Forestry'],
              },
            ].map(c => (
              <div
                key={c.title}
                className="hp-what-card"
                style={{ '--card-accent': c.accent, '--card-border': c.borderColor } as React.CSSProperties}
              >
                <div className="hp-what-icon-wrap" style={{ background: c.iconBg }}>
                  <span className="hp-what-icon">{c.icon}</span>
                </div>
                <h4 className="hp-what-title">{c.title}</h4>
                <p className="hp-what-desc">{c.desc}</p>
                <div className="hp-what-tags">
                  {c.tags.map(t => <span key={t} className="hp-what-tag">{t}</span>)}
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── Assam Biodiversity 2026 ────────────────────────────── */}
      <section className="hp-biodiversity" id="biodiversity">
        <div className="hp-biodiversity-bg">
          <img src="/images/1.jpg" alt="Assam Nature" className="hp-biodiversity-img" />
          <div className="hp-biodiversity-overlay" />
        </div>

        <div className="hp-biodiversity-content">
          <div className="hp-bio-badge">
            <span className="hp-bio-badge-dot" />
            🌿 Featured · Assam Biodiversity 2026
          </div>

          <h2 className="hp-bio-h2">
            Assam Biodiversity <span className="hp-bio-accent">2026</span>
          </h2>

          <p className="hp-bio-sub">
            Assam — one of the world's 36 biodiversity hotspots — is home to over 5,000 plant species,
            the one-horned rhinoceros, Bengal tigers, river dolphins, and the mighty Brahmaputra.
            Our plantation drive directly contributes to protecting this irreplaceable natural heritage.
          </p>

          <div className="hp-bio-stats">
            <div className="hp-bio-stat">
              <div className="hp-bio-stat-val">5,000+</div>
              <div className="hp-bio-stat-lab">Plant Species</div>
            </div>
            <div className="hp-bio-stat-div" />
            <div className="hp-bio-stat">
              <div className="hp-bio-stat-val">#36</div>
              <div className="hp-bio-stat-lab">Global Biodiversity Hotspot</div>
            </div>
            <div className="hp-bio-stat-div" />
            <div className="hp-bio-stat">
              <div className="hp-bio-stat-val">2</div>
              <div className="hp-bio-stat-lab">UNESCO World Heritage Sites</div>
            </div>
            <div className="hp-bio-stat-div" />
            <div className="hp-bio-stat">
              <div className="hp-bio-stat-val">28%</div>
              <div className="hp-bio-stat-lab">Forest Cover of Assam</div>
            </div>
          </div>

          <div className="hp-bio-facts">
            {[
              { icon: '🦏', title: 'One-Horned Rhino',  desc: 'Kaziranga — UNESCO World Heritage Site' },
              { icon: '🐅', title: 'Bengal Tiger',       desc: 'Manas & Nameri Tiger Reserves' },
              { icon: '🌊', title: 'Brahmaputra River',  desc: "One of the world's great river systems" },
              { icon: '🍵', title: 'Tea Gardens',        desc: 'Over 800 tea estates — global heritage' },
            ].map(f => (
              <div key={f.title} className="hp-bio-fact">
                <div className="hp-bio-fact-icon">{f.icon}</div>
                <div className="hp-bio-fact-title">{f.title}</div>
                <div className="hp-bio-fact-desc">{f.desc}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── Gallery (local images only) ──────────────────────── */}
      <section className="hp-gallery">
        <div className="hp-gallery-header">
          <div className="hp-section-tag hp-section-tag--green">Green Moments</div>
          <h2 className="hp-section-h2">Assam's Natural Wealth</h2>
          <p className="hp-section-sub" style={{ marginBottom: 0 }}>
            Forests, communities, and biodiversity — the living heritage we protect.
          </p>
        </div>
        <div className="hp-gallery-grid">
          <div className="hp-gallery-item hp-gallery-item--tall">
            <img src="/images/1.jpg" alt="Assam Nature" />
            <div className="hp-gallery-overlay"><span>Assam's Natural Beauty</span></div>
          </div>
          <div className="hp-gallery-item">
            <img src="/images/2.jpg" alt="Plantation Drive" />
            <div className="hp-gallery-overlay"><span>Plantation Drive 2026</span></div>
          </div>
          <div className="hp-gallery-item hp-gallery-item--wide">
            <img src="/images/asrlm.jpg" alt="ASRLMS Team" />
            <div className="hp-gallery-overlay"><span>ASRLMS Team — On the Ground</span></div>
          </div>
        </div>
      </section>

      {/* ── How It Works ─────────────────────────────────────── */}
      <section className="hp-section hp-how" id="process">
        <div className="hp-section-inner hp-section-inner--col">
          <div className="hp-section-tag">Simple Process</div>
          <h2 className="hp-section-h2">
            Register in <span className="hp-green">3 Easy Steps</span>
          </h2>
          <p className="hp-section-sub">
            Follow our clean digital process to record plantation details and request native saplings.
          </p>

          <div className="hp-steps">
            {[
              {
                n: '01', icon: '📍', color: '#16a34a', bg: 'rgba(22,163,74,.06)',
                title: 'Select Location',
                desc: 'Choose your District → Block → Gram Panchayat → Village from cascading dropdowns.',
              },
              {
                n: '02', icon: '🏘️', color: '#0284c7', bg: 'rgba(2,132,199,.06)',
                title: 'Choose Your SHG',
                desc: 'Find your Self-Help Group from the live index of SHGs operating in your village.',
              },
              {
                n: '03', icon: '🌱', color: '#ca8a04', bg: 'rgba(202,138,4,.06)',
                title: 'Register for Plants',
                desc: 'Enter member profile details and select the number of native saplings needed.',
              },
            ].map((s, i) => (
              <div key={s.n} className="hp-step" style={{ '--step-bg': s.bg } as React.CSSProperties}>
                <div className="hp-step-num" style={{ background: s.color }}>{s.n}</div>
                {i < 2 && <div className="hp-step-connector" style={{ background: `linear-gradient(90deg, ${s.color}, transparent)` }} />}
                <div className="hp-step-icon-wrap" style={{ background: s.bg, border: `2px solid ${s.color}30` }}>
                  <span className="hp-step-icon">{s.icon}</span>
                </div>
                <h4 className="hp-step-title">{s.title}</h4>
                <p className="hp-step-desc">{s.desc}</p>
              </div>
            ))}
          </div>

        </div>
      </section>

      {/* ── Footer ──────────────────────────────────────────── */}
      <footer className="hp-footer">
        <div className="hp-footer-inner">
          <div className="hp-footer-col hp-footer-col--brand">
            <div className="hp-footer-brand">
              <img src="/images/asrlm_logo.png" alt="ASRLM" className="hp-footer-logo" />
              <div className="hp-footer-name">ASRLMS</div>
            </div>
            <p className="hp-footer-about">
              Assam State Rural Livelihoods Mission Society — empowering rural communities
              through SHG mobilisation, resilient livelihoods, and environmental stewardship.
            </p>
            <div className="hp-footer-govt">
              <span className="hp-footer-govt-badge">Govt. of Assam</span>
              <span className="hp-footer-govt-badge">P&amp;RD Department</span>
              <span className="hp-footer-govt-badge">DAY-NRLM</span>
            </div>
          </div>

          <div className="hp-footer-col">
            <div className="hp-footer-heading">Quick Links</div>
            <Link to="/reg"       className="hp-footer-link">Register for Plants</Link>
            <button className="hp-footer-link" onClick={() => scrollTo('about')}>About the Drive</button>
            <button className="hp-footer-link" onClick={() => scrollTo('process')}>How to Register</button>
            <button className="hp-footer-link" onClick={() => scrollTo('biodiversity')}>Biodiversity 2026</button>
          </div>

          <div className="hp-footer-col">
            <div className="hp-footer-heading">About</div>
            <div className="hp-footer-text">Plantation Registration Portal</div>
            <div className="hp-footer-text">World Environment Day 2026</div>
            <div className="hp-footer-text">SHG Mega Plantation Drive</div>
            <div className="hp-footer-text" style={{ marginTop: 12 }}>
              <strong style={{ color: '#86efac' }}>Information:</strong><br />
              Consult your Block/District ASRLMS nodal team.
            </div>
          </div>
        </div>

        <div className="hp-footer-bottom">
          <div className="hp-footer-bottom-inner">
            <span>© 2026 ASRLMS · Panchayat &amp; Rural Development Department, Government of Assam</span>
            <span>Plantation Drive · DAY-NRLM · World Environment Day</span>
          </div>
        </div>
      </footer>
    </div>
  )
}
