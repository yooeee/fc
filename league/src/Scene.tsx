// 첫 화면의 야간 경기장. 관중은 색깔별 path 하나로 합쳐 DOM을 가볍게 유지한다.
const W = 1440
const H = 760
const HORIZON = 330

function crowd() {
  const colors = ['#1d6a4a', '#2c8059', '#ffd21f', '#d9e8dc', '#c4152f', '#2b43a8']
  const paths = colors.map(() => '')
  let s = 7
  const r = () => (s = (s * 16807) % 2147483647) / 2147483647
  for (let row = 0; row < 11; row++) {
    const y = 118 + row * 18
    for (let x = (row % 2) * 8; x < W; x += 16) {
      if (r() < 0.12) continue
      const k = r()
      const i = k < 0.46 ? 0 : k < 0.86 ? 1 : k < 0.91 ? 2 : k < 0.95 ? 3 : k < 0.975 ? 4 : 5
      paths[i] += `M${(x + r() * 4).toFixed(0)} ${(y + r() * 4).toFixed(0)}h0`
    }
  }
  return colors.map((color, i) => ({ color, d: paths[i] }))
}
const CROWD = crowd()
// 잔디 줄무늬는 하프라인(x=1008)을 소실점으로 삼아 퍼진다.
const STRIPES = Array.from({ length: 15 }, (_, i) => {
  const k = i * 2 - 21
  const near = (n: number) => 1008 + n * 180
  const far = (n: number) => 1008 + n * 52
  return `M${far(k)} ${HORIZON}L${far(k + 1)} ${HORIZON} ${near(k + 1)} ${H} ${near(k)} ${H}z`
}).join('')

export function Scene() {
  return (
    <svg className="scene" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMax slice" aria-hidden="true">
      <defs>
        <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#062a22" /><stop offset="1" stopColor="#0c4a37" /></linearGradient>
        <linearGradient id="turf" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#1c8a50" /><stop offset="1" stopColor="#0d6a3e" /></linearGradient>
        <radialGradient id="beam"><stop offset="0" stopColor="#f4ffe9" stopOpacity=".62" /><stop offset=".3" stopColor="#dff7dc" stopOpacity=".2" /><stop offset="1" stopColor="#dff7dc" stopOpacity="0" /></radialGradient>
        <linearGradient id="rail" x1="0" y1="0" x2="1" y2="0"><stop offset=".42" stopColor="#ffd21f" stopOpacity="0" /><stop offset=".56" stopColor="#ffd21f" /></linearGradient>
        <linearGradient id="fade" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor="#05251d" stopOpacity=".94" /><stop offset=".38" stopColor="#05251d" stopOpacity=".8" /><stop offset=".62" stopColor="#05251d" stopOpacity=".12" /><stop offset="1" stopColor="#05251d" stopOpacity="0" /></linearGradient>
      </defs>
      <rect width={W} height={HORIZON} fill="url(#sky)" />
      <path d={`M0 104h${W}v${HORIZON - 104}H0z`} fill="#0b4131" />
      {CROWD.map((p) => <path key={p.color} d={p.d} stroke={p.color} strokeWidth="10" strokeLinecap="round" />)}
      <path d={`M0 0h${W}v84q-720 34-1440 0z`} fill="#04211a" />
      <path d={`M0 84q720 34 1440 0v7q-720 34-1440 0z`} fill="#12664a" />
      <path d={`M0 ${HORIZON - 26}h${W}v26H0z`} fill="#06281f" />
      <path d={`M0 ${HORIZON - 26}h${W}v3H0z`} fill="url(#rail)" />
      <rect y={HORIZON} width={W} height={H - HORIZON} fill="url(#turf)" />
      <path d={STRIPES} fill="#ffffff" opacity=".07" />
      <g fill="none" stroke="#f3fbf2" strokeOpacity=".82">
        <path d={`M0 ${HORIZON + 26}h${W}`} strokeWidth="3" />
        <path d={`M1000 ${HORIZON + 26} 1016 ${H}`} strokeWidth="6" />
        <ellipse cx="1008" cy="585" rx="372" ry="104" strokeWidth="6" />
      </g>
      <ellipse cx="1008" cy="585" rx="10" ry="4" fill="#f3fbf2" />
      {[860, 1240].map((x) => (
        <g key={x}>
          <ellipse cx={x} cy="104" rx="330" ry="210" fill="url(#beam)" />
          <rect x={x - 58} y="92" width="116" height="24" rx="4" fill="#0a3a2c" />
          {[-44, -22, 0, 22, 44].map((k) => <circle key={k} cx={x + k} cy="104" r="8" fill="#fbfff0" />)}
        </g>
      ))}
      <rect width={W} height={H} fill="url(#fade)" />
    </svg>
  )
}

export function Ball({ size = 54 }: { size?: number }) {
  return (
    <svg className="ball" width={size} height={size * 1.12} viewBox="0 0 60 67" aria-hidden="true">
      <ellipse cx="33" cy="60" rx="25" ry="5" fill="#04211a" opacity=".45" />
      <circle cx="30" cy="30" r="27" fill="#fff" />
      <path d="M30 3a27 27 0 0 1 0 54 34 34 0 0 0 0-54z" fill="#b9c9c0" opacity=".7" />
      <path d="m30 19 11 8-4 13H23l-4-13zM30 3l8 5-8 5-8-5zM56 24l1 10-8-1-3-7zM4 24l10 2-3 7-8 1zM45 51l-7 4-1-8 6-5zM15 51l2-9 6 5-1 8z" fill="#14211b" />
    </svg>
  )
}
