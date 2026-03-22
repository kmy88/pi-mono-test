# pi-mono POC - Windows 11 / OpenAI API 연동

pi-mono의 `@mariozechner/pi-ai` 패키지를 활용한 **Windows 11 환경** POC 코드입니다.

## 프로젝트 구조

```
poc/
├── src/
│   ├── poc.ts            # 메인 POC (단순 완료 + 스트리밍 + 멀티턴)
│   ├── chat.ts           # 인터랙티브 채팅 클라이언트
│   ├── tools-demo.ts     # Tool Calling 데모
│   └── streaming-demo.ts # 고급 스트리밍 데모
├── .env.example          # 환경변수 템플릿
├── package.json
├── tsconfig.json
└── setup-windows11.ps1   # Windows 11 자동 설치 스크립트
```

## 사전 요구사항

- **Windows 11** (22H2 이상 권장)
- **Node.js v20.0.0 이상** → [nodejs.org](https://nodejs.org)
- **OpenAI API 키** → [platform.openai.com/api-keys](https://platform.openai.com/api-keys)

## 빠른 시작 (Windows 11)

### 방법 1: PowerShell 자동 설치 스크립트

```powershell
# PowerShell을 관리자 권한으로 실행
cd <프로젝트 루트>/poc
.\setup-windows11.ps1
```

### 방법 2: 수동 설치

```powershell
# 1. 프로젝트 루트에서 의존성 설치
cd <프로젝트 루트>
npm install

# 2. pi-ai 패키지 빌드
cd packages/ai
npm run build

# 3. poc 폴더로 이동 및 의존성 설치
cd ../../poc
npm install

# 4. 환경변수 설정
copy .env.example .env
notepad .env  # OPENAI_API_KEY 값 입력
```

## 환경변수 설정

`.env` 파일을 생성하고 다음 내용을 입력:

```env
OPENAI_API_KEY=sk-your-actual-api-key-here
OPENAI_MODEL=gpt-4o
```

## 실행 방법

```powershell
# 전체 POC 데모 실행
npm run start

# 인터랙티브 채팅
npm run chat

# Tool Calling 데모
npm run tools

# 고급 스트리밍 데모
npm run streaming
```

## 데모 설명

### `npm run start` - 기본 POC

pi-ai의 핵심 기능 3가지를 순서대로 시연:

1. **단순 완료** (`completeSimple`) - 단일 요청/응답
2. **스트리밍** (`stream`) - 실시간 토큰 스트리밍
3. **멀티턴 대화** - 대화 히스토리 유지

### `npm run chat` - 인터랙티브 채팅

터미널에서 OpenAI와 직접 대화. 사용 가능한 명령어:

| 명령어 | 설명 |
|--------|------|
| `/help` | 도움말 표시 |
| `/clear` | 대화 기록 초기화 |
| `/history` | 현재 대화 기록 보기 |
| `/model` | 현재 모델 확인 |
| `/exit` | 종료 |

### `npm run tools` - Tool Calling

OpenAI Function Calling을 pi-ai의 `Tool` 인터페이스로 구현:

| 도구 | 설명 |
|------|------|
| `get_weather` | 도시별 날씨 조회 (모의 데이터) |
| `calculate` | 수식 계산 |
| `get_current_time` | 현재 KST 시간 |

### `npm run streaming` - 스트리밍 통계

`AssistantMessageEventStream`의 이벤트를 상세히 시각화:
- 첫 토큰까지 소요 시간 (TTFT)
- 토큰 생성 속도 (tokens/sec)
- 이벤트 타입별 처리

## 아키텍처

```
poc/src/*.ts
    └─ @mariozechner/pi-ai (packages/ai)
           ├─ stream() / complete() / completeSimple()
           ├─ OpenAI Completions Provider
           │    └─ openai SDK → api.openai.com
           └─ AssistantMessageEventStream
```

## 주요 pi-ai API

```typescript
import { stream, complete, completeSimple, getModel } from "@mariozechner/pi-ai";

// 스트리밍
const eventStream = stream(model, context, { apiKey });
for await (const event of eventStream) { ... }

// 비동기 완료
const result = await complete(model, context, { apiKey });

// 간단한 완료 (reasoning 레벨 지원)
const result = await completeSimple(model, context, {
    apiKey,
    reasoning: "medium",  // "minimal" | "low" | "medium" | "high" | "xhigh"
});
```

## Windows 11 특이사항

- **CRLF vs LF**: `.gitattributes`로 자동 처리됨
- **PowerShell 실행 정책**: 스크립트 실행 시 `Set-ExecutionPolicy RemoteSigned` 필요할 수 있음
- **Node.js 경로**: `%APPDATA%\npm` 이 PATH에 포함되어 있는지 확인
- **프록시**: 회사 네트워크 사용 시 `HTTPS_PROXY` 환경변수 설정 필요

## 라이선스

MIT
