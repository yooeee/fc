# FC//SCAN

FC 온라인 구단주 전적 검색 서비스입니다. 넥슨 Open API를 Spring Boot 백엔드에서 안전하게 호출하고, React 화면에서 반응형으로 제공합니다.

## 구조

- `front`: React + Vite + TypeScript
- `backend`: Spring Boot 3 + Java 17

## 실행

### 백엔드

```powershell
cd backend
$env:NEXON_API_KEY = (Get-Content 'D:\기타\fc\fckey.txt' -Raw).Trim()
mvn spring-boot:run
```

### 프론트엔드

```powershell
cd front
npm install
npm run dev
```

브라우저에서 `http://localhost:5173`을 열면 됩니다. 프론트의 `/api` 요청은 개발 중 `http://localhost:8080`으로 프록시됩니다.

API 키는 환경변수로만 읽으며 저장소에 포함하지 않습니다.
