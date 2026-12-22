# FC SCAN

FC 온라인 구단주 전적 검색 서비스입니다. 넥슨 Open API를 Spring Boot 백엔드에서 안전하게 호출하고, React 화면에서 반응형으로 제공합니다.

## 구조

- `front`: React + Vite + TypeScript
- `backend`: Spring Boot 3 + Java 17
- `league`: 친구 리그 "맞대결" 디자인 미리보기 (React + Vite, 예시 데이터)
- `docs`: `league` 빌드 결과, GitHub Pages로 배포

## 제공 기능

- 구단주 검색 및 레벨·최고 등급·최근 경기 흐름 요약
- 최근 경기 카드와 경기 상세 페이지
- 점유율·슈팅·유효 슈팅·코너킥·오프사이드·파울·패스 성공률 비교
- 슈팅 위치 맵, 슈팅 결과 선택, 골 타임라인
- 선수 메타 검색과 시즌별 카드 구분
- 선수·포지션을 선택하는 랭커 평균 스탯 비교
- 최근 검색 및 즐겨찾기 브라우저 저장
- PC·태블릿·스마트폰 반응형 화면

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

## 배포 빌드

프론트 정적 파일은 `front/dist`에 생성되고, 백엔드 실행 파일은 `backend/target/fc-backend.jar`에 생성됩니다.

```powershell
cd front
npm run build

cd ..\backend
mvn -q clean package -DskipTests
```

배포용 Nginx 설정과 외부 `application.properties` 예시는 `deploy` 폴더에 있습니다. EC2에서는 API 키가 들어간 실제 설정 파일을 `/etc/fc/application.properties`에 두고 다음처럼 실행합니다.

```bash
java -jar /var/www/fc/fc-backend.jar --spring.config.additional-location=file:/etc/fc/
```
