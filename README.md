# 모두의 놀이터

보호자가 공공 실외 도시공원을 찾고 직접 선택한 친구와 놀이 약속을 잡는 Expo 앱이다. [1.0 설계](docs/design/2026-12-13-playground-meetup-v1/design.md)와 [출시 작업](https://github.com/seoleeapps/playground-meetup/issues/1)을 따른다.

## 격리된 개발 환경

Node 24, Java 21 이상, Firebase CLI와 Playwright Python의 Chromium이 필요하다. 운영 설정 없이 로컬에서 실행할 수 있다.

```sh
npm ci
npm ci --prefix server
npm run typecheck
npm test
npx firebase-tools@15.26.0 emulators:start --only auth,functions,firestore --project demo-playground
```

두 번째 터미널에서 개발 서버를 시작한다.

```sh
EXPO_PUBLIC_USE_EMULATORS=1 npm run web -- --localhost --port 18081
```

http://localhost:18081 에서 예시 공원 두 곳을 탐색한다. 세 번째 터미널에서 `python3 tests/journey.py`를 실행하면 격리 브라우저 두 개에서 이메일 인증, 친구 연결, 약속 생성과 참여, 차단, 탈퇴를 확인한다. 인증 메일은 로컬 에뮬레이터에서만 처리한다. 웹에서는 목록을 사용하고 지도 및 실제 푸시는 네이티브에서 검증한다.

## 운영 경계

- 공개 저장소에 키와 서명 파일을 넣지 않는다. Firebase 웹 구성은 EXPO_PUBLIC_FIREBASE_API_KEY, EXPO_PUBLIC_FIREBASE_APP_ID, EXPO_PUBLIC_FIREBASE_PROJECT_ID를 사용한다. 네이티브 앱의 프로젝트와 일치시킨다. Android 지도 키는 ANDROID_MAPS_KEY에 앱 제한을 설정해 공급한다.
- 서버와 수집 작업은 같은 CATALOG_BUCKET을 사용한다. 서버 전용 인증 설정이 필요하다. 수집 작업은 공식 시설, 기구, 검사 API의 도시공원 자료를 검증하고 새 버전 저장 후 마지막에 목록을 교체한다. 검증 실패 시 기존 목록을 유지한다. 운영 등록 전 수집과 메시지 발송을 금지한다.
- Firestore 직접 접근은 모두 거부한다. 인증된 함수에서 관계와 시간을 확인한다. SOCIAL_DISABLED=true로 소셜 서비스를 중지할 수 있다. 신고는 reports에서 별도 처리한다.
- 배포 전 API 전체 수집 및 사용량, 정책 페이지, 신고 운영, 위치 및 국외 이전 고지, Firebase와 지도 구성, 양대 스토어 서명과 검수 결과를 확인한다.
