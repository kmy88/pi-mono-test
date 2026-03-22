/**
 * pi-mono POC - 인터랙티브 채팅 데모
 *
 * Windows 11 터미널(PowerShell/CMD/Windows Terminal)에서
 * OpenAI와 실시간으로 대화할 수 있는 인터랙티브 채팅 클라이언트.
 *
 * 실행 방법:
 *   npm run chat
 */

import "dotenv/config";
import * as readline from "readline";
import { stream } from "@mariozechner/pi-ai";
import type { AssistantMessage, Context, Message, Model } from "@mariozechner/pi-ai";

// ─── 설정 ────────────────────────────────────────────────────────────────────

const OPENAI_API_KEY = process.env.OPENAI_API_KEY ?? "";
const MODEL_ID = process.env.OPENAI_MODEL ?? "gpt-4o";

if (!OPENAI_API_KEY || OPENAI_API_KEY === "sk-your-openai-api-key-here") {
	console.error("❌ .env 파일에 OPENAI_API_KEY를 설정해 주세요.");
	process.exit(1);
}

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

// ─── 대화 히스토리 관리 ──────────────────────────────────────────────────────

const conversationHistory: Message[] = [];

function addUserMessage(text: string): void {
	conversationHistory.push({
		role: "user",
		content: text,
		timestamp: Date.now(),
	});
}

function addAssistantMessage(message: AssistantMessage): void {
	conversationHistory.push(message);
}

// ─── 스트리밍 응답 처리 ──────────────────────────────────────────────────────

async function sendMessage(userInput: string): Promise<void> {
	addUserMessage(userInput);

	const context: Context = {
		systemPrompt: `당신은 친절하고 유용한 AI 어시스턴트입니다.
한국어로 답변하며, 명확하고 간결하게 설명합니다.
코드 예제가 필요할 경우 적절한 마크다운 코드 블록을 사용합니다.`,
		messages: conversationHistory,
	};

	process.stdout.write("\n🤖 AI: ");

	const eventStream = stream(openAIModel, context, { apiKey: OPENAI_API_KEY });
	let assistantMessage: AssistantMessage | null = null;

	for await (const event of eventStream) {
		switch (event.type) {
			case "text_delta":
				process.stdout.write(event.delta);
				break;

			case "done":
				assistantMessage = event.message;
				console.log("\n");
				console.log(
					`   [토큰: 입력 ${event.message.usage.input} / 출력 ${event.message.usage.output} | ` +
					`비용: $${event.message.usage.cost.total.toFixed(6)}]`
				);
				break;

			case "error":
				console.error("\n❌ 오류:", event.error.errorMessage);
				conversationHistory.pop(); // 실패한 사용자 메시지 제거
				return;
		}
	}

	if (assistantMessage) {
		addAssistantMessage(assistantMessage);
	}
}

// ─── 커맨드 처리 ─────────────────────────────────────────────────────────────

function handleCommand(input: string): boolean {
	const cmd = input.trim().toLowerCase();

	switch (cmd) {
		case "/help":
			console.log(`
📌 사용 가능한 명령어:
  /help      - 이 도움말 표시
  /clear     - 대화 기록 초기화
  /history   - 현재 대화 기록 보기
  /model     - 현재 사용 중인 모델 확인
  /exit      - 프로그램 종료
`);
			return true;

		case "/clear":
			conversationHistory.length = 0;
			console.log("🗑️  대화 기록이 초기화되었습니다.\n");
			return true;

		case "/history":
			if (conversationHistory.length === 0) {
				console.log("📭 대화 기록이 없습니다.\n");
			} else {
				console.log("\n📜 대화 기록:");
				for (const msg of conversationHistory) {
					if (msg.role === "user") {
						const content = typeof msg.content === "string" ? msg.content : "[이미지/복합]";
						console.log(`  👤 사용자: ${content}`);
					} else if (msg.role === "assistant") {
						const text = msg.content
							.filter((b) => b.type === "text")
							.map((b) => (b as { type: "text"; text: string }).text)
							.join("")
							.slice(0, 80);
						console.log(`  🤖 AI: ${text}...`);
					}
				}
				console.log();
			}
			return true;

		case "/model":
			console.log(`🎯 현재 모델: ${openAIModel.id} (${openAIModel.provider})\n`);
			return true;

		case "/exit":
		case "/quit":
			console.log("\n👋 채팅을 종료합니다. 안녕히 계세요!");
			process.exit(0);

		default:
			return false;
	}
}

// ─── 메인 루프 ───────────────────────────────────────────────────────────────

async function main() {
	console.clear();
	console.log("┌" + "─".repeat(58) + "┐");
	console.log("│  💬 pi-mono 인터랙티브 채팅 - OpenAI API               │");
	console.log("│  Windows 11 호환 버전                                  │");
	console.log("└" + "─".repeat(58) + "┘");
	console.log(`\n✅ 모델: ${MODEL_ID}`);
	console.log("📌 /help를 입력하면 사용 가능한 명령어를 볼 수 있습니다.");
	console.log("📌 종료하려면 /exit를 입력하세요.\n");

	const rl = readline.createInterface({
		input: process.stdin,
		output: process.stdout,
	});

	const prompt = () => {
		rl.question("👤 사용자: ", async (input) => {
			const trimmed = input.trim();

			if (!trimmed) {
				prompt();
				return;
			}

			if (trimmed.startsWith("/")) {
				handleCommand(trimmed);
				prompt();
				return;
			}

			try {
				await sendMessage(trimmed);
			} catch (error) {
				console.error("❌ 오류 발생:", error);
			}

			prompt();
		});
	};

	prompt();
}

main();
