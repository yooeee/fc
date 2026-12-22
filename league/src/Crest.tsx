import { useId } from 'react'
import type { ReactNode } from 'react'
import type { CrestSpec, Emblem, Pattern, Shape, Team } from './data'

const OUTLINE: Record<Shape, string> = {
  shield: 'M50 3 95 14v45c0 29-20 46-45 54C25 105 5 88 5 59V14z',
  round: 'M50 6a52 52 0 1 1 0 104A52 52 0 1 1 50 6z',
  swiss: 'M7 6h86v56c0 27-20 42-43 51C27 104 7 89 7 62z',
  hex: 'M50 2 95 25v66l-45 23L5 91V25z',
}

const pattern = (kind: Pattern, b: string): ReactNode => {
  if (kind === 'stripes') return [8, 40, 72].map((x) => <rect key={x} x={x + 2} width="16" height="116" fill={b} />)
  if (kind === 'hoops') return [22, 56, 90].map((y) => <rect key={y} y={y} x="-4" width="108" height="17" fill={b} />)
  if (kind === 'half') return <rect x="50" width="54" height="116" fill={b} />
  if (kind === 'sash') return <path d="M-4 84 78-4h30v24L18 120H-4z" fill={b} />
  if (kind === 'quarters') return <path d="M50-2h56v60H50zM-6 58h56v62H-6z" fill={b} />
  return <path d="M-4 78h108v40H-4z" fill={b} />
}

const star = (cx: number, cy: number, r: number) =>
  'M' + Array.from({ length: 10 }, (_, i) => {
    const a = (Math.PI / 5) * i - Math.PI / 2
    const k = i % 2 ? r * 0.42 : r
    return `${(cx + k * Math.cos(a)).toFixed(1)} ${(cy + k * Math.sin(a)).toFixed(1)}`
  }).join('L') + 'z'

// 채움(f)과 구멍(h: 바탕색으로 덮는 부분)만으로 그려 어떤 색 조합에서도 읽히게 한다.
const EMBLEMS: Record<Emblem, (f: string, h: string) => ReactNode> = {
  moon: (f) => <><path d="M58 30a27 27 0 1 0 15 40 22 22 0 0 1-15-40z" fill={f} /><path d={star(69, 42, 8)} fill={f} /></>,
  ball: (f, h) => <><circle cx="50" cy="57" r="25" fill={f} /><path d="m50 45 11 8-4 13H43l-4-13z" fill={h} /><path d="M50 45V33m11 20 12-4M57 66l7 11M43 66l-7 11m3-24-12-4" stroke={h} strokeWidth="4" /></>,
  bolt: (f) => <path d="M58 24 30 62h16l-6 30 30-41H53z" fill={f} />,
  cat: (f, h) => <><path d="M27 32l15 9h16l15-9v28c0 14-10 23-23 23S27 74 27 60z" fill={f} /><path d="M35 57q5-6 10 0zm20 0q5-6 10 0z" fill={h} /><path d="m46 66 4 4 4-4z" fill={h} /></>,
  goal: (f) => <><path d="M24 82V38h52v44" fill="none" stroke={f} strokeWidth="7" /><path d="M37 42v34m13-34v34m13-34v34M28 53h44M28 66h44" stroke={f} strokeWidth="2.4" /></>,
  wall: (f) => <path d="M25 37h23v13H25zm27 0h23v13H52zM25 54h10v13H25zm14 0h22v13H39zm26 0h10v13H65zM25 71h23v13H25zm27 0h23v13H52z" fill={f} />,
  cup: (f) => <><path d="M29 46h34v26a11 11 0 0 1-11 11H40a11 11 0 0 1-11-11z" fill={f} /><path d="M63 52h5a8 8 0 0 1 0 17h-5" fill="none" stroke={f} strokeWidth="5" /><path d="M39 40q-4-5 0-10m13 10q-4-5 0-10" fill="none" stroke={f} strokeWidth="4" strokeLinecap="round" /></>,
  watch: (f, h) => <><path d="M44 25h12v10H44zM70 35l6 6-6 5-5-5z" fill={f} /><circle cx="50" cy="60" r="25" fill={f} /><circle cx="50" cy="60" r="17" fill={h} /><path d="M50 60V47m0 13 8 6" stroke={f} strokeWidth="5" strokeLinecap="round" /></>,
  crown: (f) => <path d="M25 38l13 12 12-20 12 20 13-12-5 32H30zM30 75h40v8H30z" fill={f} />,
  star: (f) => <path d={star(50, 58, 28)} fill={f} />,
}

const brightness = (hex: string) => {
  const full = hex.length === 4 ? hex.replace(/[0-9a-f]/gi, '$&$&') : hex
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(full.slice(i, i + 2), 16))
  return r * 0.3 + g * 0.59 + b * 0.11
}

export function CrestMark({ spec, size = 32, title }: { spec: CrestSpec; size?: number; title?: string }) {
  const id = useId().replace(/:/g, '')
  const d = OUTLINE[spec.shape]
  // 밝은 줄무늬 위의 밝은 문양이 묻히지 않도록 가운데에 바탕색 판을 깐다.
  const plate = ['stripes', 'hoops', 'sash'].includes(spec.pattern) || Math.abs(brightness(spec.b) - brightness(spec.mark)) < 90
  return (
    <svg className="crest" width={size} height={size * 1.16} viewBox="0 0 100 116" role={title ? 'img' : undefined} aria-label={title} aria-hidden={title ? undefined : true}>
      <clipPath id={id}><path d={d} /></clipPath>
      <g clipPath={`url(#${id})`}>
        <path d={d} fill={spec.a} />
        {pattern(spec.pattern, spec.b)}
        {plate && <circle cx="50" cy="58" r="35" fill={spec.a} />}
        {EMBLEMS[spec.emblem](spec.mark, spec.a)}
        <path d="M50-4h60v124H50z" fill="#000" opacity=".1" />
        <path d={d} fill="none" stroke={spec.mark} strokeWidth="11" />
        <path d={d} fill="none" stroke={spec.a} strokeWidth="6" />
      </g>
      <path d={d} fill="none" stroke="#0a120e" strokeOpacity=".28" strokeWidth="1.5" />
    </svg>
  )
}

export const Crest = ({ team, size }: { team: Team; size?: number }) => <CrestMark spec={team.crest} size={size} />
