import type { CrestSpec, Emblem, Pattern, Shape } from './data'

export const SHAPES: [Shape, string][] = [['shield', '방패'], ['round', '원형'], ['swiss', '각진 방패'], ['hex', '육각']]
export const PATTERNS: [Pattern, string][] = [['plain', '하단 띠'], ['stripes', '세로줄'], ['hoops', '가로줄'], ['half', '반반'], ['sash', '사선'], ['quarters', '네 칸']]
export const EMBLEM_LIST: [Emblem, string][] = [['moon', '달'], ['ball', '축구공'], ['bolt', '번개'], ['cat', '고양이'], ['goal', '골대'], ['wall', '벽'], ['cup', '커피'], ['watch', '시계'], ['crown', '왕관'], ['star', '별']]
// 바탕색, 무늬색, 문양색을 묶어 두어 어떤 조합을 골라도 문양이 읽힌다.
export const COLORS: [string, string, string, string][] = [
  ['남색', '#1d2c78', '#16225f', '#ffd21f'], ['빨강', '#c4152f', '#ffffff', '#ffffff'], ['주황', '#f26a1b', '#1c1c1c', '#ffffff'], ['보라', '#6a3aa2', '#54298a', '#fff3dc'],
  ['청록', '#0c7f92', '#ffffff', '#ffffff'], ['자주', '#7c1d2e', '#5f1322', '#f0c862'], ['파랑', '#2a72d4', '#1f5bb0', '#ffffff'], ['검정', '#1b1b1d', '#ffffff', '#ffffff'],
  ['초록', '#0c5a39', '#ffd21f', '#ffffff'], ['노랑', '#f5c400', '#1b1b1d', '#1b1b1d'],
]
const any = <T,>(list: T[]) => list[Math.floor(Math.random() * list.length)]
export function randomCrest(): CrestSpec {
  const [, a, b, mark] = any(COLORS)
  return { shape: any(SHAPES)[0], pattern: any(PATTERNS)[0], emblem: any(EMBLEM_LIST)[0], a, b, mark }
}
