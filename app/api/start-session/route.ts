import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { NextResponse } from "next/server";
import { defaultExplanationLanguage, getLanguage, getLesson, getLessonGreeting } from "@/lib/languages";
import type { Lesson, StartSessionResponse } from "@/lib/types";
import { claimStart, createGateway, reserveLesson } from "@/lib/server/tutor-gateway";
import { startTutorWorker } from "@/lib/server/tutor-worker";

const inFlight = new Map<string, { inputs: string; response: Promise<StartSessionResponse> }>();
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function error(message: string, status: number, restartRequired = false) {
  return NextResponse.json({ error: message, restartRequired }, { status });
}

async function startLesson(
  lesson: Lesson, studentName: string, userId: string, explanationLanguage: string,
  clientIp: string | undefined, onExit: () => void,
): Promise<StartSessionResponse> {
  const connection = createGateway();
  const prompt = await readFile(resolve("lessons", lesson.promptFile), "utf8");
  const durationMinutes = lesson.durationMin + 1;
  const roomName = `tutor-${lesson.id}-${randomUUID()}`;
  const studentIdentity = studentName === "tutor-agent" ? "student-tutor-agent" : studentName;
  const bundle = await reserveLesson(connection, {
    roomName, participantIdentity: "tutor-agent", clientIdentity: studentIdentity,
    clientIp,
    durationMinutes, language: lesson.languageId,
  });
  const { agent, client }: {
    agent: typeof bundle.webrtc.agent & { fallbackUrls?: string[] };
    client: typeof bundle.webrtc.client & { fallbackUrls?: string[] };
  } = bundle.webrtc;
  await startTutorWorker({
    AGENT_ROOM: roomName, AGENT_TOKEN: agent.token, AGENT_WS_URL: agent.wsUrl,
    AGENT_FALLBACK_URLS: JSON.stringify(agent.fallbackUrls ?? []),
    AGENT_STT_URL: bundle.stt.serverUrl, AGENT_STT_TOKEN: bundle.stt.token,
    AGENT_TTS_URL: bundle.tts.serverUrl, AGENT_TTS_TOKEN: bundle.tts.token,
    AGENT_LANGUAGE: lesson.languageId, AGENT_EXPLANATION_LANGUAGE: explanationLanguage,
    AGENT_GREETING: getLessonGreeting(lesson, explanationLanguage),
    AGENT_SYSTEM_PROMPT: prompt + "\n\nLesson vocabulary and objectives:\n" + lesson.objectives.join("\n"),
    AGENT_USER_ID: userId, AGENT_STUDENT_IDENTITY: studentIdentity,
    AGENT_LESSON_DURATION: String(lesson.durationMin * 60),
  }, async service => {
    const remainingMinutes = Math.ceil((Date.parse(bundle.expiresAt) - Date.now()) / 60_000);
    if (remainingMinutes <= 0) throw new Error("Lesson grants expired");
    if (service === "stt") {
      return connection.gateway.createSTTSession({ durationMinutes: remainingMinutes, language: lesson.languageId });
    }
    return connection.gateway.createTTSSession({ maxCharacters: 10_000, language: lesson.languageId });
  }, onExit);
  return { roomName, token: client.token, wsUrl: client.wsUrl, fallbackUrls: client.fallbackUrls ?? [] };
}

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const studentName = typeof body?.studentName === "string" ? body.studentName.trim() : "";
  if (!studentName || studentName.length > 64 || typeof body.lessonId !== "string") {
    return error("Choose a lesson and enter a name of up to 64 characters.", 400);
  }

  const lesson = getLesson(body.lessonId);
  if (!lesson) return error("Invalid lesson.", 400);

  const explanationLanguage = body.explanationLanguage ?? defaultExplanationLanguage(lesson.languageId);
  if (!getLanguage(explanationLanguage) || explanationLanguage === lesson.languageId) {
    return error("Choose a different explanation language.", 400);
  }

  // Older clients can still start a lesson without sending an idempotency key.
  const requestId = body.requestId === undefined ? randomUUID() : body.requestId;
  if (typeof requestId !== "string" || !uuid.test(requestId)) return error("Invalid lesson request ID.", 400);
  const userId = body.userId ?? "";
  if (typeof userId !== "string" || userId.length > 128) return error("Invalid student profile.", 400);
  const inputs = JSON.stringify([lesson.id, studentName, userId, explanationLanguage]);

  try {
    let entry = inFlight.get(requestId);
    if (entry && entry.inputs !== inputs) return error("Start a new request for this lesson.", 409, true);

    if (!entry) {
      const expires = Date.now() + (lesson.durationMin + 1) * 60_000;
      if (!claimStart(requestId, expires)) {
        return error("This lesson request has ended. Start a new lesson.", 409, true);
      }
      const clientIp = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
      const response = startLesson(lesson, studentName, userId, explanationLanguage, clientIp,
        () => inFlight.delete(requestId));
      entry = { inputs, response };
      inFlight.set(requestId, entry);
    }
    return NextResponse.json(await entry.response, { headers: { "Cache-Control": "no-store" } });
  } catch (cause) {
    inFlight.delete(requestId);
    // Errors from speech, wallet and room SDKs can contain signed request details.
    console.error("Tutor start failed", cause instanceof Error ? cause.name : "UnknownError");
    return error("Your tutor could not join. Please try starting the lesson again.", 503, true);
  }
}
