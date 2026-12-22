import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { CrestMark } from '../Crest'
import { COLORS, EMBLEM_LIST, PATTERNS, SHAPES, randomCrest } from '../crests'
import type { CrestSpec } from '../data'
import { CopyButton, Section } from '../ui'

type Member = { name: string; crest: CrestSpec }
type Draft = { name: string; weeks: number; legs: number; penalty: string; members: Member[]; done?: string }

const KEY = 'fc-league-draft'
const crest = (i: number, shape: number, pattern: number, emblem: number): CrestSpec => ({ shape: SHAPES[shape][0], pattern: PATTERNS[pattern][0], emblem: EMBLEM_LIST[emblem][0], a: COLORS[i][1], b: COLORS[i][2], mark: COLORS[i][3] })
const START: Draft = {
  name: '우리끼리 리그', weeks: 4, legs: 2, penalty: '치킨 사기',
  members: [{ name: '', crest: crest(8, 0, 4, 8) }, { name: '', crest: crest(1, 1, 3, 1) }, { name: '', crest: crest(6, 2, 1, 9) }],
}
function load(): Draft {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? '') as Draft
    if (Array.isArray(saved.members) && saved.members.length) return { ...START, ...saved }
  } catch { /* 저장된 초안이 없거나 읽을 수 없으면 기본값으로 시작한다. */ }
  return START
}

export default function Create() {
  const [d, setD] = useState<Draft>(load)
  const [at, setAt] = useState(0)
  const [error, setError] = useState('')
  useEffect(() => { try { localStorage.setItem(KEY, JSON.stringify(d)) } catch { /* 저장이 막힌 브라우저에서도 작성은 계속된다. */ } }, [d])
  const set = (patch: Partial<Draft>) => setD((old) => ({ ...old, ...patch }))
  const me = d.members[Math.min(at, d.members.length - 1)]
  const setMember = (i: number, patch: Partial<Member>) => set({ members: d.members.map((m, k) => (k === i ? { ...m, ...patch } : m)) })
  const setCrest = (patch: Partial<CrestSpec>) => setMember(d.members.indexOf(me), { crest: { ...me.crest, ...patch } })
  const n = d.members.length
  const total = ((n * (n - 1)) / 2) * d.legs
  const label = (m: Member, i: number) => m.name.trim() || `구단주 ${i + 1}`

  const submit = (e: FormEvent) => {
    e.preventDefault()
    const typed = d.members.map((m) => m.name.trim())
    if (!d.name.trim()) return setError('리그 이름을 입력해 주세요.')
    if (typed.some((x) => !x)) return setError('비어 있는 구단주명이 있습니다. 모두 입력하거나 빈 줄을 지워 주세요.')
    if (new Set(typed).size !== typed.length) return setError('같은 구단주명이 두 번 들어 있습니다.')
    setError('')
    set({ done: Math.random().toString(36).slice(2, 8).toUpperCase() })
    window.scrollTo(0, 0)
  }

  if (d.done) return (
    <div className="wrap lobby">
      <div className="ticket">
        <div><h1>{d.name}</h1><p>{d.weeks}주 동안 서로 {d.legs}번씩, 모두 {total}경기</p><p>꼴찌 벌칙 <b>{d.penalty || '없음'}</b></p><div className="crest-row">{d.members.map((m, i) => <CrestMark key={i} spec={m.crest} size={52} title={m.name} />)}</div></div>
        <div className="stub"><span>초대 코드</span><b>{d.done}</b><CopyButton className="btn dark" text={() => `${d.name} 초대 코드 ${d.done}`}>코드 복사</CopyButton></div>
      </div>
      <Section title="아직 첫 경기 전입니다" more={<button type="button" className="btn" onClick={() => set({ done: undefined })}>설정 고치기</button>}>
        <table className="standing"><thead><tr><th>순위</th><th>구단</th><th>경기</th><th>득실</th><th>승점</th></tr></thead>
          <tbody>{d.members.map((m, i) => <tr key={i}><td className="num">–</td><td><span className="team-link"><CrestMark spec={m.crest} size={28} /><b>{m.name}</b></span></td><td>0</td><td>0</td><td className="pts">0</td></tr>)}</tbody></table>
        <p className="note">디자인 미리보기라 이 리그는 지금 쓰는 브라우저에만 저장됩니다. 초대와 경기 집계는 서버를 연결한 뒤에 동작합니다.</p>
      </Section>
    </div>
  )

  const seg = (id: string, title: string, value: number, options: number[], unit: string, on: (v: number) => void) => (
    <fieldset><legend>{title}</legend><div className="seg">{options.map((o) => <label key={o}><input type="radio" id={`${id}-${o}`} name={id} checked={value === o} onChange={() => on(o)} /><span>{o}{unit}</span></label>)}</div></fieldset>
  )
  return (
    <form className="wrap create" onSubmit={submit} noValidate>
      <div>
        <h1 className="big">새 리그 만들기</h1>
        <label className="field" htmlFor="league-name"><span>리그 이름</span><input id="league-name" value={d.name} maxLength={20} onChange={(e) => set({ name: e.target.value })} /></label>
        <div className="two">
          {seg('weeks', '기간', d.weeks, [2, 4, 6, 8], '주', (weeks) => set({ weeks }))}
          {seg('legs', '서로 몇 번씩 붙나요', d.legs, [1, 2, 3, 4], '번', (legs) => set({ legs }))}
        </div>
        <label className="field" htmlFor="penalty"><span>꼴찌 벌칙</span><input id="penalty" value={d.penalty} maxLength={24} placeholder="비워 두면 벌칙 없음" onChange={(e) => set({ penalty: e.target.value })} /></label>
        <div className="chips">{['치킨 사기', '커피 돌리기', '프로필 사진 일주일 바꾸기', 'PC방비 내기'].map((p) => <button key={p} type="button" aria-pressed={d.penalty === p} onClick={() => set({ penalty: p })}>{p}</button>)}</div>
        <fieldset><legend>참가 구단주 {n}명</legend>
          <ul className="members">{d.members.map((m, i) => (
            <li key={i} className={m === me ? 'on' : ''}>
              <button type="button" aria-label={`${label(m, i)} 엠블럼 고르기`} aria-pressed={m === me} onClick={() => setAt(i)}><CrestMark spec={m.crest} size={34} /></button>
              <input id={`member-${i}`} aria-label={`구단주명 ${i + 1}`} value={m.name} maxLength={16} placeholder="FC 온라인 구단주명" onFocus={() => setAt(i)} onChange={(e) => setMember(i, { name: e.target.value })} />
              {n > 2 && <button type="button" className="x" aria-label={`${label(m, i)} 빼기`} onClick={() => { set({ members: d.members.filter((_, k) => k !== i) }); setAt(0) }}>빼기</button>}
            </li>
          ))}</ul>
          {n < 12 && <button type="button" className="btn" onClick={() => { set({ members: [...d.members, { name: '', crest: randomCrest() }] }); setAt(n) }}>구단주 추가</button>}
        </fieldset>
        {error && <p className="error" role="alert">{error}</p>}
        <div className="submit"><button className="btn yellow" type="submit">리그 만들기</button><span>모두 {total}경기, 한 사람당 {(n - 1) * d.legs}경기</span></div>
      </div>
      <aside className="maker">
        <div className="maker-view"><CrestMark spec={me.crest} size={190} /><b>{label(me, d.members.indexOf(me))}</b><button type="button" className="btn ghost" onClick={() => setCrest(randomCrest())}>아무거나 뽑기</button></div>
        <div className="maker-opts">
          <h2>모양</h2><div className="opts">{SHAPES.map(([v, t]) => <button key={v} type="button" aria-label={t} title={t} aria-pressed={me.crest.shape === v} onClick={() => setCrest({ shape: v })}><CrestMark spec={{ ...me.crest, shape: v }} size={32} /></button>)}</div>
          <h2>무늬</h2><div className="opts">{PATTERNS.map(([v, t]) => <button key={v} type="button" aria-label={t} title={t} aria-pressed={me.crest.pattern === v} onClick={() => setCrest({ pattern: v })}><CrestMark spec={{ ...me.crest, pattern: v }} size={32} /></button>)}</div>
          <h2>문양</h2><div className="opts">{EMBLEM_LIST.map(([v, t]) => <button key={v} type="button" aria-label={t} title={t} aria-pressed={me.crest.emblem === v} onClick={() => setCrest({ emblem: v })}><CrestMark spec={{ ...me.crest, emblem: v }} size={32} /></button>)}</div>
          <h2>색</h2><div className="opts">{COLORS.map(([t, a, b, mark]) => <button key={t} type="button" className="swatch" aria-label={t} title={t} aria-pressed={me.crest.a === a} onClick={() => setCrest({ a, b, mark })}><i style={{ background: a }} /><i style={{ background: b }} /></button>)}</div>
        </div>
      </aside>
    </form>
  )
}
