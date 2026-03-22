# ============================================================
# pi-mono POC - Windows 11 설치 및 실행 스크립트
# PowerShell 5.1+ 또는 PowerShell 7+ 에서 실행
#
# 사용법:
#   1. PowerShell을 관리자 권한으로 실행
#   2. cd <프로젝트 루트>/poc
#   3. .\setup-windows11.ps1
# ============================================================

$ErrorActionPreference = "Stop"

Write-Host ""
Write-Host "================================================================" -ForegroundColor Cyan
Write-Host "  pi-mono POC - Windows 11 환경 설정                          " -ForegroundColor Cyan
Write-Host "================================================================" -ForegroundColor Cyan
Write-Host ""

# ─── 1. Node.js 버전 확인 ─────────────────────────────────────────────────────

Write-Host "[ 1/5 ] Node.js 버전 확인..." -ForegroundColor Yellow

try {
    $nodeVersion = node --version 2>&1
    $nodeMajor = [int]($nodeVersion -replace 'v(\d+)\..*', '$1')
    if ($nodeMajor -lt 20) {
        Write-Host "  ❌ Node.js v20 이상이 필요합니다. 현재 버전: $nodeVersion" -ForegroundColor Red
        Write-Host "  👉 https://nodejs.org 에서 LTS 버전을 설치하세요." -ForegroundColor Red
        exit 1
    }
    Write-Host "  ✅ Node.js $nodeVersion (v20+ 확인됨)" -ForegroundColor Green
} catch {
    Write-Host "  ❌ Node.js가 설치되어 있지 않습니다." -ForegroundColor Red
    Write-Host "  👉 https://nodejs.org 에서 설치 후 다시 실행하세요." -ForegroundColor Red
    exit 1
}

# npm 버전 확인
$npmVersion = npm --version
Write-Host "  ✅ npm $npmVersion" -ForegroundColor Green

# ─── 2. .env 파일 생성 ────────────────────────────────────────────────────────

Write-Host ""
Write-Host "[ 2/5 ] 환경변수 설정..." -ForegroundColor Yellow

if (-not (Test-Path ".\.env")) {
    if (Test-Path ".\.env.example") {
        Copy-Item ".\.env.example" ".\.env"
        Write-Host "  📄 .env 파일이 생성되었습니다." -ForegroundColor Green
        Write-Host ""
        Write-Host "  ⚠️  중요: .env 파일을 열어 OPENAI_API_KEY를 설정하세요!" -ForegroundColor Yellow
        Write-Host "       .env 파일 경로: $(Resolve-Path .\.env)" -ForegroundColor Yellow
        Write-Host ""

        $editNow = Read-Host "  지금 .env 파일을 편집하시겠습니까? (y/N)"
        if ($editNow -eq "y" -or $editNow -eq "Y") {
            # Windows 기본 편집기로 열기
            if (Get-Command "notepad" -ErrorAction SilentlyContinue) {
                Start-Process notepad ".\.env" -Wait
            } else {
                Start-Process ".\.env"
            }
        }
    } else {
        Write-Host "  ❌ .env.example 파일을 찾을 수 없습니다." -ForegroundColor Red
        exit 1
    }
} else {
    Write-Host "  ✅ .env 파일이 이미 존재합니다." -ForegroundColor Green
}

# API 키 검증
$envContent = Get-Content ".\.env" -Raw
if ($envContent -match "OPENAI_API_KEY=sk-your-openai-api-key-here" -or
    $envContent -notmatch "OPENAI_API_KEY=sk-") {
    Write-Host ""
    Write-Host "  ⚠️  경고: OPENAI_API_KEY가 설정되지 않은 것 같습니다." -ForegroundColor Yellow
    Write-Host "       .env 파일에서 실제 API 키를 설정한 후 다시 실행하세요." -ForegroundColor Yellow
    $continueAnyway = Read-Host "  계속 진행하시겠습니까? (y/N)"
    if ($continueAnyway -ne "y" -and $continueAnyway -ne "Y") {
        exit 1
    }
}

# ─── 3. 루트 의존성 설치 ──────────────────────────────────────────────────────

Write-Host ""
Write-Host "[ 3/5 ] 루트 패키지 의존성 설치..." -ForegroundColor Yellow

Push-Location ".."
try {
    Write-Host "  📦 npm install (루트 모노레포)..." -ForegroundColor Gray
    npm install --prefer-offline 2>&1 | Out-Null
    if ($LASTEXITCODE -ne 0) {
        npm install 2>&1
    }
    Write-Host "  ✅ 루트 의존성 설치 완료" -ForegroundColor Green
} finally {
    Pop-Location
}

# ─── 4. pi-ai 패키지 빌드 ─────────────────────────────────────────────────────

Write-Host ""
Write-Host "[ 4/5 ] @mariozechner/pi-ai 패키지 빌드..." -ForegroundColor Yellow

Push-Location "..\packages\ai"
try {
    Write-Host "  🔨 빌드 중..." -ForegroundColor Gray
    npm run build 2>&1
    if ($LASTEXITCODE -ne 0) {
        Write-Host "  ❌ pi-ai 빌드 실패" -ForegroundColor Red
        exit 1
    }
    Write-Host "  ✅ pi-ai 빌드 완료" -ForegroundColor Green
} finally {
    Pop-Location
}

# ─── 5. POC 의존성 설치 ───────────────────────────────────────────────────────

Write-Host ""
Write-Host "[ 5/5 ] POC 의존성 설치..." -ForegroundColor Yellow

npm install
if ($LASTEXITCODE -ne 0) {
    Write-Host "  ❌ POC 의존성 설치 실패" -ForegroundColor Red
    exit 1
}
Write-Host "  ✅ POC 의존성 설치 완료" -ForegroundColor Green

# ─── 완료 및 실행 안내 ────────────────────────────────────────────────────────

Write-Host ""
Write-Host "================================================================" -ForegroundColor Green
Write-Host "  ✅ 설치 완료!                                               " -ForegroundColor Green
Write-Host "================================================================" -ForegroundColor Green
Write-Host ""
Write-Host "📌 사용 가능한 데모:" -ForegroundColor Cyan
Write-Host ""
Write-Host "  1. 전체 POC 데모 (단순 완료 + 스트리밍 + 멀티턴):" -ForegroundColor White
Write-Host "     npm run start" -ForegroundColor Yellow
Write-Host ""
Write-Host "  2. 인터랙티브 채팅 클라이언트:" -ForegroundColor White
Write-Host "     npm run chat" -ForegroundColor Yellow
Write-Host ""
Write-Host "  3. Tool Calling 데모 (날씨, 계산기, 시간):" -ForegroundColor White
Write-Host "     npm run tools" -ForegroundColor Yellow
Write-Host ""
Write-Host "  4. 고급 스트리밍 데모 (통계, 청크 수집):" -ForegroundColor White
Write-Host "     npm run streaming" -ForegroundColor Yellow
Write-Host ""
Write-Host "⚠️  실행 전 .env 파일에 OPENAI_API_KEY가 설정되어 있는지 확인하세요." -ForegroundColor Yellow
Write-Host ""

$runNow = Read-Host "지금 바로 poc 데모를 실행하시겠습니까? (y/N)"
if ($runNow -eq "y" -or $runNow -eq "Y") {
    Write-Host ""
    Write-Host "🚀 poc 실행 중..." -ForegroundColor Cyan
    npm run start
}
