import { useState } from 'react'
import { Link, NavLink } from 'react-router-dom'

export default function Header() {
  const [menuOpen, setMenuOpen] = useState(false)

  return (
    <header className="site-header">
      <div className="header-inner">
        <Link className="brand" to="/" onClick={() => setMenuOpen(false)}>
          <span className="brand-mark">FC</span>
          <span>SCAN</span>
        </Link>

        <button
          className="menu-toggle"
          type="button"
          aria-label="메뉴 열기"
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen((open) => !open)}
        >
          <span />
          <span />
          <span />
        </button>

        <nav className={`main-nav ${menuOpen ? 'is-open' : ''}`}>
          <NavLink to="/" end onClick={() => setMenuOpen(false)}>
            전적 검색
          </NavLink>
          <NavLink to="/players" onClick={() => setMenuOpen(false)}>
            선수 검색
          </NavLink>
          <NavLink to="/rankers" onClick={() => setMenuOpen(false)}>
            랭커 분석
          </NavLink>
          <NavLink to="/compare" onClick={() => setMenuOpen(false)}>
            구단주 비교
          </NavLink>
        </nav>

      </div>
    </header>
  )
}

