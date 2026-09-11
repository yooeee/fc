# FC SCAN front

React + Vite front-end for the FC Online statistics search service.

```powershell
npm install
npm run dev
```

The Vite development server proxies `/api` requests to `http://localhost:8080`.

Production builds use `/api` by default. When the front-end and back-end are served on different origins, set `VITE_API_BASE_URL` before building, including the `/api` path, for example `https://api.example.com/api`.

## 제공 화면

- 구단주 최근 전적과 최근 5·10·20경기 공격 분석
- 최근 경기 종합 슈팅맵, 결과 필터, 선수별 득점 순위, 경기 추이
- 경기 상세 슈팅맵과 연장전·승부차기 타임라인
- 선수 시즌 검색, 선수 상세 카드, 일반·액션 이미지
- 랭커 공격·패스·수비 지표 비교
- 구단주 비교와 거래 기록 화면

