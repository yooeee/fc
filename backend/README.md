# FC Scan backend

Spring Boot API proxy for NEXON Open API FC Online.

## Run locally

PowerShell:

```powershell
$env:NEXON_API_KEY = (Get-Content 'D:\기타\fc\fckey.txt' -Raw).Trim()
mvn spring-boot:run
```

The API starts on `http://localhost:8080` by default. Set `PORT` to use a different port.

The API key is intentionally read from an environment variable and is not committed to GitHub.

## Main endpoints

- `GET /api/players/search?nickname=닉네임`
- `GET /api/players/{ouid}/summary`
- `GET /api/players/{ouid}/matches?matchType=50&limit=20`
- `GET /api/matches/{matchId}`
- `GET /api/rankers/stats?matchType=52&players=%5B...%5D`
- `GET /api/meta/{matchtypes|players|seasons|positions|divisions|volta-divisions}`
- `GET /api/trades?tradeType=buy&limit=20`
- `GET /api/images/players/{spid}`
- `GET /api/health`

거래 기록 API는 넥슨 API 키 발급자의 본인 거래 기록을 반환하므로 기본 비활성화되어 있습니다. 별도 인증을 구성한 뒤 `FC_TRADE_ENABLED=true`로 명시적으로 활성화해야 합니다.

## EC2 실행

JAR 파일과 같은 서버에서 환경변수를 설정한 뒤 실행합니다.

```bash
export NEXON_API_KEY='실제_API_KEY'
java -jar fc-backend.jar
```

운영용 systemd 예시는 `deploy/systemd/fc-backend.service`와 `fc-backend.env.example`를 참고하세요. API 키가 없으면 `/api/health`는 정상이어도 전적 API는 오류를 반환합니다.
