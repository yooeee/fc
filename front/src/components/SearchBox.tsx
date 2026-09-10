import { FormEvent, useState } from 'react'
import { useNavigate } from 'react-router-dom'

type SearchBoxProps = {
  large?: boolean
}

export default function SearchBox({ large = false }: SearchBoxProps) {
  const [nickname, setNickname] = useState('')
  const navigate = useNavigate()

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const value = nickname.trim()
    if (!value) return
    navigate(`/search?nickname=${encodeURIComponent(value)}`)
  }

  return (
    <form className={`search-box ${large ? 'search-box-large' : ''}`} onSubmit={submit}>
      <span className="search-box-icon" aria-hidden="true">⌕</span>
      <input
        value={nickname}
        onChange={(event) => setNickname(event.target.value)}
        placeholder="검색할 구단주명을 입력하세요"
        aria-label="검색할 구단주명"
      />
      <button type="submit">검색 <span aria-hidden="true">↗</span></button>
    </form>
  )
}
