/**
 * pi-mono POC - Tool Calling (함수 호출) 데모
 *
 * OpenAI의 Function Calling 기능을 pi-ai의 Tool 인터페이스로 활용하는 예제.
 * 날씨 조회, 계산기, 한국 시간 등의 가상 도구를 정의합니다.
 *
 * 실행 방법:
 *   npm run tools
 */

import "dotenv/config";
import { Type } from "@mariozechner/pi-ai";
import { complete, completeSimple } from "@mariozechner/pi-ai";
import type { AssistantMessage, Context, Message, Model, Tool, ToolCall, ToolResultMessage } from "@mariozechner/pi-ai";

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

// ─── 도구(Tool) 정의 ─────────────────────────────────────────────────────────

const weatherTool: Tool = {
	name: "get_weather",
	description: "특정 도시의 현재 날씨 정보를 가져옵니다.",
	parameters: Type.Object({
		city: Type.String({ description: "날씨를 조회할 도시 이름 (한국어 또는 영어)" }),
		unit: Type.Optional(
			Type.Union([Type.Literal("celsius"), Type.Literal("fahrenheit")], {
				description: "온도 단위. 기본값: celsius",
			})
		),
	}),
};

const calculatorTool: Tool = {
	name: "calculate",
	description: "수학 계산을 수행합니다. 사칙연산 및 기본 수학 함수를 지원합니다.",
	parameters: Type.Object({
		expression: Type.String({
			description: "계산할 수식. 예: '3 + 4 * 2', 'sqrt(16)', '2 ** 10'",
		}),
	}),
};

const currentTimeTool: Tool = {
	name: "get_current_time",
	description: "현재 한국 시간(KST)을 반환합니다.",
	parameters: Type.Object({
		format: Type.Optional(
			Type.Union([Type.Literal("full"), Type.Literal("date"), Type.Literal("time")], {
				description: "반환 형식. 기본값: full",
			})
		),
	}),
};

const allTools = [weatherTool, calculatorTool, currentTimeTool];

// ─── 도구 실행기 ─────────────────────────────────────────────────────────────

// 실제 환경에서는 외부 API를 호출하지만, POC에서는 모의(mock) 데이터를 반환합니다.

function executeWeather(args: { city: string; unit?: "celsius" | "fahrenheit" }): string {
	const unit = args.unit ?? "celsius";
	const mockData: Record<string, { temp: number; condition: string; humidity: number }> = {
		서울: { temp: 22, condition: "맑음", humidity: 55 },
		seoul: { temp: 22, condition: "맑음", humidity: 55 },
		부산: { temp: 25, condition: "구름 조금", humidity: 70 },
		busan: { temp: 25, condition: "구름 조금", humidity: 70 },
		제주: { temp: 27, condition: "맑음", humidity: 65 },
		jeju: { temp: 27, condition: "맑음", humidity: 65 },
		뉴욕: { temp: 18, condition: "흐림", humidity: 60 },
		"new york": { temp: 18, condition: "흐림", humidity: 60 },
		도쿄: { temp: 24, condition: "맑음", humidity: 50 },
		tokyo: { temp: 24, condition: "맑음", humidity: 50 },
	};

	const key = args.city.toLowerCase();
	const data = mockData[key] ?? { temp: 20, condition: "정보 없음", humidity: 50 };
	const temp = unit === "fahrenheit" ? Math.round(data.temp * 9 / 5 + 32) : data.temp;
	const unitStr = unit === "fahrenheit" ? "°F" : "°C";

	return JSON.stringify({
		city: args.city,
		temperature: `${temp}${unitStr}`,
		condition: data.condition,
		humidity: `${data.humidity}%`,
		unit,
	});
}

function executeCalculate(args: { expression: string }): string {
	try {
		// 안전한 수식 평가 (실수/허용된 연산만)
		const safeExpr = args.expression
			.replace(/\bsqrt\b/g, "Math.sqrt")
			.replace(/\babs\b/g, "Math.abs")
			.replace(/\bpow\b/g, "Math.pow")
			.replace(/\bsin\b/g, "Math.sin")
			.replace(/\bcos\b/g, "Math.cos")
			.replace(/\btan\b/g, "Math.tan")
			.replace(/\bPI\b/g, "Math.PI")
			.replace(/\bE\b/g, "Math.E");

		// 허용 문자만 포함된 경우에만 실행 (주입 방지)
		if (!/^[0-9+\-*/().\s%^MathsqrabpoiwcntPIE]+$/.test(safeExpr)) {
			return JSON.stringify({ error: "허용되지 않은 문자가 포함된 수식입니다." });
		}

		// eslint-disable-next-line no-eval
		const result = Function(`"use strict"; return (${safeExpr})`)();
		return JSON.stringify({ expression: args.expression, result });
	} catch {
		return JSON.stringify({ error: "계산 오류: 올바른 수식을 입력해 주세요." });
	}
}

function executeGetCurrentTime(args: { format?: "full" | "date" | "time" }): string {
	const now = new Date();
	const kstOffset = 9 * 60 * 60 * 1000; // KST = UTC+9
	const kst = new Date(now.getTime() + kstOffset);

	const pad = (n: number) => String(n).padStart(2, "0");
	const dateStr = `${kst.getUTCFullYear()}-${pad(kst.getUTCMonth() + 1)}-${pad(kst.getUTCDate())}`;
	const timeStr = `${pad(kst.getUTCHours())}:${pad(kst.getUTCMinutes())}:${pad(kst.getUTCSeconds())}`;

	const format = args.format ?? "full";
	let result: string;

	switch (format) {
		case "date":
			result = dateStr;
			break;
		case "time":
			result = timeStr;
			break;
		default:
			result = `${dateStr} ${timeStr} KST`;
	}

	return JSON.stringify({ timezone: "KST (UTC+9)", datetime: result });
}

function executeTool(toolCall: ToolCall): string {
	switch (toolCall.name) {
		case "get_weather":
			return executeWeather(toolCall.arguments as { city: string; unit?: "celsius" | "fahrenheit" });
		case "calculate":
			return executeCalculate(toolCall.arguments as { expression: string });
		case "get_current_time":
			return executeGetCurrentTime(toolCall.arguments as { format?: "full" | "date" | "time" });
		default:
			return JSON.stringify({ error: `알 수 없는 도구: ${toolCall.name}` });
	}
}

// ─── 에이전트 루프 ───────────────────────────────────────────────────────────

async function runWithTools(userQuestion: string): Promise<void> {
	console.log(`\n💬 사용자: ${userQuestion}`);

	const messages: Message[] = [
		{
			role: "user",
			content: userQuestion,
			timestamp: Date.now(),
		},
	];

	let iteration = 0;
	const maxIterations = 5; // 무한 루프 방지

	while (iteration < maxIterations) {
		iteration++;

		const context: Context = {
			systemPrompt: `당신은 유용한 AI 어시스턴트입니다.
필요한 경우 제공된 도구를 사용하여 정확한 정보를 제공하세요.
한국어로 답변하세요.`,
			messages,
			tools: allTools,
		};

		const result = await complete(openAIModel, context, { apiKey: OPENAI_API_KEY });

		if (result.stopReason === "error") {
			console.error("❌ 오류:", result.errorMessage);
			break;
		}

		// 어시스턴트 메시지 추가
		messages.push(result);

		if (result.stopReason === "toolUse") {
			// 도구 호출 처리
			const toolCalls = result.content.filter((b) => b.type === "toolCall") as ToolCall[];

			for (const toolCall of toolCalls) {
				console.log(`\n🔧 도구 호출: ${toolCall.name}(${JSON.stringify(toolCall.arguments)})`);

				const toolResult = executeTool(toolCall);
				console.log(`   결과: ${toolResult}`);

				const toolResultMsg: ToolResultMessage = {
					role: "toolResult",
					toolCallId: toolCall.id,
					toolName: toolCall.name,
					content: [{ type: "text", text: toolResult }],
					isError: false,
					timestamp: Date.now(),
				};

				messages.push(toolResultMsg);
			}

			// 다음 반복에서 도구 결과를 바탕으로 최종 답변 생성
			continue;
		}

		// 최종 텍스트 응답
		const responseText = result.content
			.filter((b) => b.type === "text")
			.map((b) => (b as { type: "text"; text: string }).text)
			.join("");

		console.log(`\n🤖 AI: ${responseText}`);
		console.log(`\n📊 토큰: 입력 ${result.usage.input} / 출력 ${result.usage.output} | 비용: $${result.usage.cost.total.toFixed(6)}`);
		break;
	}
}

// ─── 메인 실행 ───────────────────────────────────────────────────────────────

async function main() {
	console.log("┌" + "─".repeat(58) + "┐");
	console.log("│  🔧 pi-mono Tool Calling 데모 - OpenAI API             │");
	console.log("└" + "─".repeat(58) + "┘");
	console.log(`\n✅ 모델: ${MODEL_ID}`);
	console.log("📌 사용 가능한 도구: get_weather, calculate, get_current_time\n");

	const testQuestions = [
		"서울의 현재 날씨는 어떤가요?",
		"2의 10제곱은 얼마인가요? 그리고 현재 한국 시간도 알려주세요.",
		"도쿄와 부산의 날씨를 비교해주세요.",
	];

	for (const question of testQuestions) {
		console.log("\n" + "─".repeat(60));
		await runWithTools(question);
	}

	console.log("\n" + "═".repeat(60));
	console.log("✅ Tool Calling 데모 완료!");
}

main();
