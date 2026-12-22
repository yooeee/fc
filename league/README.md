# 맞대결 (친구 리그 디자인 미리보기)

FC 온라인 친구끼리 붙은 경기를 모아 순위표, 득점 순위, 상대 전적을 보여주는 화면입니다. 기존 FC SCAN(`front`)과는 따로 동작합니다.

- 화면의 리그와 기록은 `src/data.ts`에서 만드는 예시 데이터입니다. 순위, 득점, 상대 전적은 모두 경기 목록에서 계산합니다.
- 새로 만든 리그는 브라우저 `localStorage`에만 저장됩니다. 초대와 경기 집계는 백엔드를 연결해야 동작합니다.

```bash
cd league
npm install
npm run dev
```

## GitHub Pages 배포

`npm run build` 결과는 저장소의 `docs` 폴더에 생성됩니다. GitHub의 Settings → Pages에서 `Deploy from a branch`를 고르고 배포할 브랜치와 `/docs`를 지정하면 됩니다. 화면을 고친 뒤에는 다시 빌드해서 `docs`까지 커밋해야 반영됩니다.
