# FC Scan backend

Spring Boot API proxy for NEXON Open API FC Online.

## Run locally

PowerShell:

```powershell
$env:NEXON_API_KEY = (Get-Content 'D:\path\to\fckey.txt' -Raw).Trim()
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

넥슨 API 호출은 기본 400ms 간격으로 직렬화하고 검색·요약·매치 응답을 짧게 메모리 캐시합니다. 일시적인 429 응답에는 `Retry-After` 헤더와 지수 간격을 반영해 최대 3회까지 재시도합니다. `nexon.api.request-interval-millis`로 간격을 조정할 수 있지만, 이 값이 넥슨 계정의 호출 한도를 늘리지는 않습니다.

## API 로그

컨트롤러 API 요청은 AOP로 공통 기록합니다. 로그에는 한국 시간 기준 요청 시각, 클라이언트 IP, HTTP 메서드, 경로, 조회 파라미터, 응답 상태 코드, 처리 시간이 포함됩니다. 4xx 응답은 `WARN`, 5xx 응답과 처리되지 않은 예외는 `ERROR`로 기록하며 5xx에는 스택 트레이스도 남깁니다.

기본 로그 파일은 실행 위치 기준 `logs/fc-backend.log`이며 일별 롤링과 최대 30일 보관을 사용합니다. EC2에서는 외부 설정에서 아래처럼 운영 로그 경로를 지정할 수 있습니다.

```properties
app.logging.time-zone=Asia/Seoul
logging.file.name=/var/log/fc/fc-backend.log
```

로그 파일 디렉터리에 실행 계정의 쓰기 권한이 있어야 합니다. API 키처럼 민감할 수 있는 쿼리 파라미터는 로그에서 `***`로 마스킹합니다.

선수 이미지는 브라우저에서 넥슨 CDN을 직접 호출하지 않고 백엔드가 프록시합니다. CDN 요청에는 FC 온라인 공식 사이트 Referer/Origin과 브라우저 호환 User-Agent를 사용하며, 시즌 카드 이미지가 거부되면 선수 기본 ID 이미지로 한 번 더 조회합니다. 필요한 경우 `nexon.api.image-referer` 또는 `NEXON_IMAGE_REFERER`로 Referer를 변경할 수 있습니다. 넥슨 API 또는 이미지 서버가 오류 응답 본문을 반환하면 백엔드가 상태 코드와 본문을 그대로 전달합니다.

