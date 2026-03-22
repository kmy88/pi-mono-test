/**
 * pi-mono POC - Windows 11 / OpenAI API 연동 데모
 *
 * 이 파일은 pi-mono의 @mariozechner/pi-ai 패키지를 사용하여
 * OpenAI API와 연동하는 기본 POC 코드입니다.
 *
 * 실행 방법:
 *   npm run start
 */

import "dotenv/config";
import { complete, completeSimple, getModel, stream } from "@mariozechner/pi-ai";

// ─── 환경변수 검증 ──────────────────────────────────────────────────────────

function validateEnv(): string {
	const apiKey = process.env.OPENAI_API_KEY;
	if (!apiKey || apiKey === "sk-your-openai-api-key-here") {
		console.error("❌ OPENAI_API_KEY 환경변수가 설정되지 않았습니다.");
		console.error("   .env.example을 참고하여 .env 파일을 생성하세요.");
		process.exit(1);
	}
	return apiKey;
}

// ─── 모델 설정 ───────────────────────────────────────────────────────────────

function createOpenAIModel(apiKey: string) {
	const modelId = process.env.OPENAI_MODEL ?? "gpt-4o";

	// pi-ai의 getModel()로 사전 등록된 OpenAI 모델을 가져올 수 있지만,
	// 직접 Model 객체를 정의하면 더 유연하게 커스텀 설정이 가능합니다.
	return {
		id: modelId,
		name: `OpenAI ${modelId}`,
		api: "openai-completions" as const,
		provider: "openai" as const,
		baseUrl: "https://api.openai.com/v1",
		reasoning: false,
		input: ["text", "image"] as ("text" | "image")[],
		cost: {
			input: 2.5,   // $2.50 / 1M tokens (gpt-4o 기준)
			output: 10.0, // $10.00 / 1M tokens
			cacheRead: 1.25,
			cacheWrite: 0,
		},
		contextWindow: 128000,
		maxTokens: 16384,
	};
}

// ─── 데모 1: 단순 완료 (completeSimple) ─────────────────────────────────────

async function demo1_simpleComplete(apiKey: string) {
	console.log("\n" + "═".repeat(60));
	console.log("🔹 데모 1: 단순 텍스트 완료");
	console.log("═".repeat(60));

	const model = createOpenAIModel(apiKey);

	const context = {
		systemPrompt: "당신은 친절한 AI 어시스턴트입니다. 한국어로 답변해 주세요.",
		messages: [
			{
				role: "user" as const,
				content: "안녕하세요! pi-mono 프레임워크로 Windows 11에서 OpenAI API 연동 테스트 중입니다. 간단히 자기소개 해주세요.",
				timestamp: Date.now(),
			},
		],
	};

	console.log("💬 사용자: " + (context.messages[0].content as string));
	console.log("\n🤖 AI 응답:");

	const result = await completeSimple(model, context, { apiKey });

	if (result.stopReason === "error") {
		console.error("❌ 오류:", result.errorMessage);
	} else {
		for (const block of result.content) {
			if (block.type === "text") {
				console.log(block.text);
			}
		}
		console.log(`\n📊 토큰 사용량: 입력 ${result.usage.input} / 출력 ${result.usage.output}`);
		console.log(`💰 비용: $${result.usage.cost.total.toFixed(6)}`);
	}
}

// ─── 데모 2: 스트리밍 응답 ───────────────────────────────────────────────────

async function demo2_streaming(apiKey: string) {
	console.log("\n" + "═".repeat(60));
	console.log("🔹 데모 2: 스트리밍 응답");
	console.log("═".repeat(60));

	const model = createOpenAIModel(apiKey);

	const context = {
		systemPrompt: "당신은 유용한 코딩 어시스턴트입니다. 한국어로 설명하되, 코드는 영어로 작성해 주세요.",
		messages: [
			{
				role: "user" as const,
				content: "TypeScript로 간단한 피보나치 수열 함수를 작성하고 설명해주세요.",
				timestamp: Date.now(),
			},
		],
	};

	console.log("💬 사용자: " + (context.messages[0].content as string));
	console.log("\n🤖 AI 응답 (스트리밍):\n");

	const eventStream = stream(model, context, { apiKey });
	let fullText = "";

	for await (const event of eventStream) {
		if (event.type === "text_delta") {
			process.stdout.write(event.delta);
			fullText += event.delta;
		} else if (event.type === "done") {
			console.log(`\n\n📊 토큰 사용량: 입력 ${event.message.usage.input} / 출력 ${event.message.usage.output}`);
			console.log(`💰 비용: $${event.message.usage.cost.total.toFixed(6)}`);
		} else if (event.type === "error") {
			console.error("\n❌ 스트리밍 오류:", event.error.errorMessage);
		}
	}
}

// ─── 데모 3: 멀티턴 대화 ────────────────────────────────────────────────────

async function demo3_multiTurn(apiKey: string) {
	console.log("\n" + "═".repeat(60));
	console.log("🔹 데모 3: 멀티턴 대화");
	console.log("═".repeat(60));

	const model = createOpenAIModel(apiKey);

	const messages: Array<{
		role: "user" | "assistant";
		content: string | Array<{ type: "text"; text: string }>;
		timestamp: number;
		api?: string;
		provider?: string;
		model?: string;
		usage?: any;
		stopReason?: string;
	}> = [];

	const conversation = [
		"한국의 수도는 어디인가요?",
		"그 도시의 인구는 얼마나 되나요?",
		"그곳의 유명한 관광지 3곳을 알려주세요.",
	];

	for (const userMessage of conversation) {
		messages.push({
			role: "user",
			content: userMessage,
			timestamp: Date.now(),
		});

		console.log(`\n💬 사용자: ${userMessage}`);

		const context = {
			systemPrompt: "당신은 지식이 풍부한 AI 어시스턴트입니다. 한국어로 답변해 주세요.",
			messages: messages as any,
		};

		const result = await completeSimple(model, context, { apiKey });

		if (result.stopReason === "error") {
			console.error("❌ 오류:", result.errorMessage);
			break;
		}

		const responseText = result.content
			.filter((b) => b.type === "text")
			.map((b) => (b as { type: "text"; text: string }).text)
			.join("");

		console.log(`🤖 AI: ${responseText}`);

		// 어시스턴트 메시지를 대화 히스토리에 추가
		messages.push({
			role: "assistant",
			content: result.content as any,
			timestamp: result.timestamp,
			api: result.api,
			provider: result.provider,
			model: result.model,
			usage: result.usage,
			stopReason: result.stopReason,
		} as any);
	}
}

// ─── 메인 실행 ───────────────────────────────────────────────────────────────

async function main() {
	console.log("┌" + "─".repeat(58) + "┐");
	console.log("│  🚀 pi-mono POC - Windows 11 / OpenAI API 연동 데모    │");
	console.log("│  패키지: @mariozechner/pi-ai                           │");
	console.log("└" + "─".repeat(58) + "┘");

	const apiKey = validateEnv();
	const model = process.env.OPENAI_MODEL ?? "gpt-4o";
	console.log(`\n✅ OpenAI API 키 확인됨`);
	console.log(`🎯 사용 모델: ${model}`);

	try {
		await demo1_simpleComplete(apiKey);
		await demo2_streaming(apiKey);
		await demo3_multiTurn(apiKey);

		console.log("\n" + "═".repeat(60));
		console.log("✅ 모든 데모 완료!");
		console.log("═".repeat(60));
	} catch (error) {
		console.error("\n❌ 예상치 못한 오류:", error);
		process.exit(1);
	}
}

main();
