# BOMBLINK 멀티플레이 V0.6.1

V0.5.8 물풍선 경기 기반 온라인 대전 시험판입니다. 서버가 이동, 보급, 피해와 승패를 판정합니다. 한 방에 1대1부터 6대6까지 참가할 수 있습니다.

## Windows에서 더블클릭 실행

Node.js 20 이상을 설치한 Windows에서 압축을 푼 뒤 다음 파일을 더블클릭하세요. PowerShell과 npm 명령 입력이 필요 없습니다.

| 파일 | 기능 |
| --- | --- |
| Start_BOMBLINK.vbs | 백그라운드 서버 시작 및 브라우저 열기 |
| Enable_AutoStart.vbs | 현재 Windows 사용자 로그인 시 자동 시작 등록 |
| Disable_AutoStart.vbs | 자동 시작 등록 해제 |
| Stop_BOMBLINK.vbs | 현재 서버 및 재시작 감시 중지 |
| BOMBLINK_Status.vbs | 서버 실행 상태 확인 |
| Upload_GitHub.vbs | 테스트 후 BOMBLINK-Water main에 커밋 및 푸시 |

자동 시작을 등록하면 로그인 시 브라우저를 열지 않고 서버를 실행합니다. 서버가 비정상 종료되면 감시 프로세스가 재시작합니다. PC가 꺼지거나 절전 상태이면 접속할 수 없습니다. 인터넷 공개에는 별도 네트워크 설정과 HTTPS 호스팅이 필요합니다.

로그는 `%LOCALAPPDATA%\BOMBLINK\multiplayer`에 저장됩니다. 폴더를 옮기기 전 자동 시작을 해제하고 옮긴 폴더에서 다시 등록하세요. VBScript가 차단된 환경에서는 Node.js가 PATH에 있을 때 `Start_BOMBLINK.cmd`로 수동 실행할 수 있습니다. Windows 관리 정책에 따라 자동 시작 등록이 제한될 수 있습니다.

GitHub 업데이트는 `Upload_GitHub.vbs`를 더블클릭하세요. Git for Windows와 해당 저장소 쓰기 권한이 필요합니다. Git 인증 창이 열릴 수 있습니다. 기존 저장소를 임시 폴더에 복제하고 테스트한 프로젝트 파일을 반영한 뒤 main에 푸시합니다. GitHub Pages는 서버를 실행할 수 없으므로 GitHub Actions는 테스트만 수행합니다.

## 명령줄 실행

Node.js 20 이상이 필요합니다. 압축을 푼 폴더에서 PowerShell을 열고 실행합니다.

```powershell
node --version
npm start
```

브라우저에서 http://localhost:3000/?online=1 을 엽니다. 서버를 실행한 창은 계속 열어 두세요. 별도 패키지 설치는 필요하지 않습니다. WebSocket 라이브러리를 라이선스와 함께 포함했습니다.

## 같은 네트워크에서 참가

서버 PC에서 `ipconfig`로 IPv4 주소를 확인합니다. 예를 들어 주소가 192.168.0.10이면 같은 네트워크의 참가자는 http://192.168.0.10:3000/?online=1 에 접속합니다. Windows 방화벽에서 필요한 경우 신뢰하는 개인 네트워크의 Node.js 연결을 허용하세요. 초대 링크는 접속한 주소를 사용하므로 다른 사람에게 localhost 링크를 보내면 접속할 수 없습니다.

## 경기

1. 닉네임과 팀 인원, 경기장을 선택해 방을 만듭니다.
2. 참가자는 초대 링크나 방 코드로 참가합니다.
3. 전원이 준비를 누른 후 방장이 시작합니다. 빈자리는 선택적으로 AI로 채울 수 있습니다.
4. 방향키로 이동하고 스페이스바를 눌렀다 떼어 투척합니다. 터치 버튼도 지원합니다.

연결이 끊기면 30초 동안 재접속을 시도합니다. 경기 중 유예 시간이 지나면 해당 캐릭터는 AI가 이어서 조종합니다. 방장은 대기실에서 나가면 다음 참가자에게 이전됩니다.

## 인터넷 공개

인터넷에서 접속하려면 Node 서버를 실행할 호스트와 공개 HTTPS 주소가 필요합니다. GitHub Pages는 정적 파일만 제공하므로 이 서버를 실행할 수 없습니다. Docker 지원 호스트에서 이 폴더를 빌드하고 포트 3000을 서비스 포트로 지정할 수 있습니다.

```powershell
docker build -t bomblink-multiplayer .
docker run --rm -p 3000:3000 bomblink-multiplayer
```

공개 호스트의 HTTPS 프록시는 `/socket`의 WebSocket 업그레이드를 지원하고 원래 Host 헤더를 전달해야 합니다. 공개 주소로 접속해 방을 만든 뒤 링크를 공유하세요. 이 패키지에는 유료 호스팅이나 도메인이 포함되지 않습니다.

## 검증

```powershell
npm test
```

방 권한, 준비, 재접속, AI 대체, 두 WebSocket 클라이언트의 경기 접속을 검사합니다.

## 운영 범위

방과 경기는 메모리에 저장되며 서버 재시작 시 사라집니다. 단일 서버 프로세스용입니다. 계정과 영구 랭킹, 다중 서버 동기화, 전문적인 부하 방어는 포함하지 않습니다. 대규모 공개 전에 부하 테스트와 운영 모니터링을 추가하세요.

## 라이선스

포함된 WebSocket 라이브러리의 라이선스는 vendor/ws/LICENSE에 있습니다.
