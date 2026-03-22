/**
 * pi-mono POC - 고급 스트리밍 데모
 *
 * AssistantMessageEventStream의 모든 이벤트 타입을 시각화하는 데모.
 * 스트리밍 중 토큰 속도 측정, 진행 표시줄, 통계를 보여줍니다.
 *
 * 실행 방법:
 *   npm run streaming
 */

import "dotenv/config";
import { stream } from "@mariozechner/pi-ai";
import type { Model } from "@mariozechner/pi-ai";

// ─── 설정 ────────────────────────────────────────────────────────────────────

const OPENAI_API_KEY = process.env.OPENAI_API_KEY ?? "";
if (!OPENAI_API_KEY || OPENAI_API_KEY === "sk-your-openai-api-key-here") {
	console.error("❌ .env 파일에 OPENAI_API_KEY를 설정해 주세요.");
	process.exit(1);
}

const MODEL_ID = process.env.OPENAI_MODEL ?? "gpt-4o";

const openAIModel: Model<"openai-completions"> = {
	id: MODEL_ID,
	name: `OpenAI ${MODEL_ID}`,
	api: "openai-completions",
	provider: "openai",
	baseUrl: "https://api.openai.com/v1",
	reasoning: false,
	input: ["text", "image"],
	cost: { input: 2.5, output: 10.0, cacheRead: 1.25, cacheWrite: 0 },
	contextWindow: 128000,
	maxTokens: 16384,
};

// ─── 스트리밍 통계 ───────────────────────────────────────────────────────────

interface StreamStats {
	startTime: number;
	firstTokenTime?: number;
	endTime?: number;
	totalTokens: number;
	totalChars: number;
}

function formatElapsed(ms: number): string {
	return `${(ms / 1000).toFixed(2)}s`;
}

// ─── 스트리밍 데모 ───────────────────────────────────────────────────────────

async function runStreamingDemo(
	title: string,
	prompt: string,
	maxTokens?: number
): Promise<void> {
	console.log(`\n${"═".repeat(60)}`);
	console.log(`📡 ${title}`);
	console.log("═".repeat(60));
	console.log(`💬 프롬프트: ${prompt}\n`);
	console.log("🤖 응답:\n");

	const stats: StreamStats = {
		startTime: Date.now(),
		totalTokens: 0,
		totalChars: 0,
	};

	const context = {
		systemPrompt: "당신은 유용한 AI 어시스턴트입니다. 한국어로 답변하세요.",
		messages: [
			{
				role: "user" as const,
				content: prompt,
				timestamp: Date.now(),
			},
		],
	};

	const options: { apiKey: string; maxTokens?: number } = { apiKey: OPENAI_API_KEY };
	if (maxTokens) options.maxTokens = maxTokens;

	const eventStream = stream(openAIModel, context, options);

	let eventCount = 0;

	for await (const event of eventStream) {
		eventCount++;

		switch (event.type) {
			case "start":
				console.log("[스트림 시작]\n");
				break;

			case "text_start":
				// 텍스트 블록 시작
				break;

			case "text_delta":
				if (!stats.firstTokenTime) {
					stats.firstTokenTime = Date.now();
				}
				process.stdout.write(event.delta);
				stats.totalChars += event.delta.length;
				break;

			case "text_end":
				// 텍스트 블록 종료
				break;

			case "done":
				stats.endTime = Date.now();
				stats.totalTokens = event.message.usage.output;

				const duration = stats.endTime - stats.startTime;
				const ttft = stats.firstTokenTime ? stats.firstTokenTime - stats.startTime : 0;
				const tokensPerSec = stats.totalTokens / (duration / 1000);

				console.log(`\n\n${"─".repeat(40)}`);
				console.log("📊 스트리밍 통계:");
				console.log(`   ⏱️  총 소요 시간: ${formatElapsed(duration)}`);
				console.log(`   ⚡ 첫 토큰까지: ${formatElapsed(ttft)}`);
				console.log(`   🔢 출력 토큰: ${stats.totalTokens}`);
				console.log(`   💨 토큰 속도: ${tokensPerSec.toFixed(1)} tokens/sec`);
				console.log(`   📝 총 문자 수: ${stats.totalChars}`);
				console.log(`   📦 이벤트 수: ${eventCount}`);
				console.log(`   💰 비용: $${event.message.usage.cost.total.toFixed(6)}`);
				break;

			case "error":
				console.error(`\n❌ 스트리밍 오류: ${event.error.errorMessage}`);
				break;
		}
	}
}

// ─── 청크 수집 데모 ──────────────────────────────────────────────────────────

async function runChunkCollectionDemo(): Promise<void> {
	console.log(`\n${"═".repeat(60)}`);
	console.log("📦 청크 수집 후 일괄 처리 데모");
	console.log("═".repeat(60));

	const prompt = "3가지 Python 디자인 패턴을 간단히 나열해주세요.";
	console.log(`💬 프롬프트: ${prompt}\n`);

	const context = {
		systemPrompt: "당신은 프로그래밍 전문가입니다.",
		messages: [
			{
				role: "user" as const,
				content: prompt,
				timestamp: Date.now(),
			},
		],
	};

	const chunks: string[] = [];
	const eventStream = stream(openAIModel, context, { apiKey: OPENAI_API_KEY });

	// 스트리밍 중에 진행 표시
	let dotCount = 0;
	process.stdout.write("⏳ 응답 수집 중");

	for await (const event of eventStream) {
		if (event.type === "text_delta") {
			chunks.push(event.delta);
			if (chunks.length % 10 === 0) {
				process.stdout.write(".");
				dotCount++;
			}
		} else if (event.type === "done") {
			console.log(` (${chunks.length}개 청크 수집 완료)\n`);

			// 전체 텍스트를 한 번에 출력
			const fullText = chunks.join("");
			console.log("🤖 수집된 전체 응답:\n");
			console.log(fullText);
			console.log(`\n📊 입력: ${event.message.usage.input} / 출력: ${event.message.usage.output} 토큰`);
		}
	}
}

// ─── 메인 실행 ───────────────────────────────────────────────────────────────

async function main() {
	console.log("┌" + "─".repeat(58) + "┐");
	console.log("│  📡 pi-mono 스트리밍 데모 - OpenAI API                 │");
	console.log("│  AssistantMessageEventStream 시각화                    │");
	console.log("└" + "─".repeat(58) + "┘");
	console.log(`\n✅ 모델: ${MODEL_ID}`);

	try {
		// 데모 1: 짧은 스트리밍 응답
		await runStreamingDemo(
			"짧은 응답 스트리밍",
			"한국의 4계절 특징을 각각 한 문장으로 설명해주세요.",
			500
		);

		// 데모 2: 긴 스트리밍 응답
		await runStreamingDemo(
			"긴 응답 스트리밍",
			"TypeScript의 주요 장점 5가지를 자세히 설명하고, 각각 코드 예제를 포함해주세요.",
		);

		// 데모 3: 청크 수집 방식
		await runChunkCollectionDemo();

		console.log(`\n${"═".repeat(60)}`);
		console.log("✅ 모든 스트리밍 데모 완료!");

	} catch (error) {
		console.error("\n❌ 오류:", error);
		process.exit(1);
	}
}

main();
