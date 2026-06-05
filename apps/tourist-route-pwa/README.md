# 🧭 관광 동선 플래너 (Tourist Route PWA)

장소명을 구간별로 입력하면 **구글맵에서 좌표를 찾아** 구간별 **관광 동선**을 지도 위에 그려주는
설치형 웹앱입니다. 아이폰 Safari에서 **홈 화면에 추가**하면 일반 앱처럼 전체화면으로 실행됩니다(PWA).

## 주요 기능

- 장소명 입력 → 구글맵 **Places 자동완성** + **Geocoding**으로 좌표 탐색
- 구간(2개 이상)을 순서대로 연결한 **동선 폴리라인** + 번호 마커 표시
- 이동수단 선택: 🚶 도보 / 🚗 자동차 / 🚆 대중교통 / 🚲 자전거
- 구간별 거리·소요시간 및 **총 거리/총 시간** 요약
- **구글맵 앱에서 길찾기 열기** 딥링크 (실제 내비게이션)
- 장소·이동수단 자동 저장(localStorage), 오프라인 앱 셸 캐시
- 다크 테마, 아이폰 노치 대응(safe-area), iOS 입력 자동확대 방지

## 사용 전 준비 — 구글맵 API 키

이 앱은 구글맵 자바스크립트 SDK를 사용하므로 **본인의 Google Maps API 키**가 필요합니다.
키는 브라우저(이 기기)에만 저장되며 외부 서버로 전송되지 않습니다.

1. [Google Cloud Console → 사용자 인증 정보](https://console.cloud.google.com/google/maps-apis/credentials)에서 **API 키** 생성
2. 다음 API를 **사용 설정**:
   - Maps JavaScript API
   - Places API
   - Directions API
   - Geocoding API
3. (권장) 키 제한: **HTTP 리퍼러**에 앱을 호스팅한 도메인을 등록
4. 앱 첫 실행 시 또는 우측 상단 ⚙️ 에서 키를 입력

> 결제 계정 등록이 필요하지만 구글맵은 매월 무료 사용량을 제공합니다(소규모 개인 사용은 보통 무료 범위).

## 실행 방법

PWA는 **HTTPS(또는 localhost)** 에서만 서비스 워커가 동작합니다.

### 로컬에서 바로 확인
```bash
cd apps/tourist-route-pwa
npx serve .            # 또는: python3 -m http.server 8080
```
브라우저에서 표시된 주소(예: http://localhost:3000)를 엽니다.

### 아이폰에서 사용 (홈 화면 앱으로 설치)
1. 위 정적 파일을 HTTPS로 배포 (GitHub Pages, Netlify, Vercel, Cloudflare Pages 등 — 빌드 불필요)
2. 아이폰 **Safari**로 접속
3. 공유 버튼 → **홈 화면에 추가**
4. 홈 화면 아이콘으로 전체화면 실행

#### GitHub Pages로 배포 예시
이 폴더(`apps/tourist-route-pwa`)를 배포 루트로 지정하면 됩니다. 빌드 단계가 없습니다.

## 아이콘 다시 생성
아이콘은 의존성 없이 Node로 생성합니다.
```bash
node scripts/gen-icons.mjs
```

## 파일 구조
```
apps/tourist-route-pwa/
├── index.html              # UI
├── styles.css              # 스타일(다크/모바일)
├── app.js                  # 로직: 키 관리·좌표 탐색·동선 계산·렌더링
├── manifest.webmanifest    # PWA 매니페스트
├── sw.js                   # 서비스 워커(오프라인 셸 캐시)
├── icons/                  # 생성된 PNG 아이콘
└── scripts/gen-icons.mjs   # 아이콘 생성기(무의존성)
```

## 개인정보
- API 키와 입력한 장소는 **이 기기의 localStorage**에만 저장됩니다.
- 장소 좌표 탐색·동선 계산은 사용자의 키로 **구글맵 API에 직접** 요청합니다(별도 백엔드 없음).
