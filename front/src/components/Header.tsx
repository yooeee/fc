import { FormEvent, useState } from 'react'
import { Link, NavLink, useNavigate } from 'react-router-dom'

export default function Header() {
  const [nickname, setNickname] = useState('')
  const [menuOpen, setMenuOpen] = useState(false)
  const navigate = useNavigate()

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const value = nickname.trim()
    if (!value) return
    setMenuOpen(false)
    navigate(`/search?nickname=${encodeURIComponent(value)}`)
  }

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
          <NavLink to="/trades" onClick={() => setMenuOpen(false)}>
            거래 기록
          </NavLink>
        </nav>

        <form className="header-search" onSubmit={submit}>
          <span className="search-icon" aria-hidden="true">⌕</span>
          <input
            value={nickname}
            onChange={(event) => setNickname(event.target.value)}
            placeholder="닉네임 검색"
            aria-label="닉네임 검색"
          />
        </form>
      </div>
    </header>
  )
}

