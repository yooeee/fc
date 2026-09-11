# FC Scan backend

Spring Boot API proxy for NEXON Open API FC Online.

## Run locally

PowerShell:

```powershell
$env:NEXON_API_KEY = (Get-Content 'D:\기타\fc\fckey.txt' -Raw).Trim()
mvn spring-boot:run
```

The API starts on `http://localhost:8080` by default. Set `PORT` to use a different port.

The API key is not committed to GitHub. For EC2, an external `application.properties` file can override the packaged defaults.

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

`deploy/config/application.properties.example`를 `/etc/fc/application.properties`로 복사하고 API 키를 입력합니다.

```bash
sudo mkdir -p /etc/fc
sudo cp deploy/config/application.properties.example /etc/fc/application.properties
sudo nano /etc/fc/application.properties
sudo chmod 600 /etc/fc/application.properties
```

그 다음 `deploy/systemd/fc-backend.service`를 systemd에 등록합니다. 서비스는 `/etc/fc/application.properties`를 외부 설정으로 읽습니다.

```bash
sudo cp deploy/systemd/fc-backend.service /etc/systemd/system/fc-backend.service
sudo systemctl daemon-reload
sudo systemctl enable --now fc-backend
```

API 키가 없으면 `/api/health`는 정상이어도 전적 API는 오류를 반환합니다.

넥슨 API 호출은 기본 400ms 간격으로 직렬화하고 검색·요약·매치 응답을 짧게 메모리 캐시합니다. `nexon.api.request-interval-millis`로 간격을 조정할 수 있지만, 이 값이 넥슨 계정의 호출 한도를 늘리지는 않습니다.
