// @vitest-environment node
import { randomUUID } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/start-session/route";
import { claimStart, createGateway, reserveLesson } from "@/lib/server/tutor-gateway";
import { startTutorWorker } from "@/lib/server/tutor-worker";

vi.mock("@/lib/server/tutor-gateway", () => ({
  claimStart: vi.fn(), createGateway: vi.fn(), reserveLesson: vi.fn(),
}));
vi.mock("@/lib/server/tutor-worker", () => ({ startTutorWorker: vi.fn() }));

const bundle = {
  bundleId: "bundle", expiresAt: new Date(Date.now() + 16 * 60_000).toISOString(),
  webrtc: {
    client: { sessionId: "client", wsUrl: "wss://student", token: "student-token", fallbackUrls: ["wss://student-next"] },
    agent: { sessionId: "agent", wsUrl: "wss://tutor", token: "agent-token", fallbackUrls: ["wss://tutor-next"] },
  },
  tts: { sessionId: "tts", token: "tts-key", serverUrl: "wss://tts" },
  stt: { sessionId: "stt", token: "stt-key", serverUrl: "wss://stt" },
};

function post(extra: Record<string, unknown> = {}) {
  return POST(new Request("http://localhost/api/start-session", {
    method: "POST", headers: { "content-type": "application/json", "x-forwarded-for": "192.0.2.10" },
    body: JSON.stringify({ lessonId: "es-beginner-1", studentName: "Alice", ...extra }),
  }));
}

describe("starting a wallet-funded lesson", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(claimStart).mockReturnValue(true);
    vi.mocked(createGateway).mockReturnValue({ gateway: {}, wallet: "wallet" } as ReturnType<typeof createGateway>);
    vi.mocked(reserveLesson).mockResolvedValue(bundle);
    vi.mocked(startTutorWorker).mockResolvedValue();
  });

  it.each([{ lessonId: "unknown" }, { studentName: "" }, { studentName: "n".repeat(65) },
    { explanationLanguage: "unknown" }, { explanationLanguage: "es" }, { requestId: "bad" }])(
    "rejects invalid inputs before opening a paid session: %o", async (extra) => {
      expect((await post(extra)).status).toBe(400);
      expect(reserveLesson).not.toHaveBeenCalled();
    });

  it("returns the student grant only after the worker is ready and carries each ranked node list", async () => {
    let ready!: () => void;
    vi.mocked(startTutorWorker).mockImplementationOnce(() => new Promise(resolve => { ready = resolve; }));
    const requestId = randomUUID();
    const first = post({ requestId, explanationLanguage: "ja" });
    const second = post({ requestId, explanationLanguage: "ja" });
    await vi.waitFor(() => expect(startTutorWorker).toHaveBeenCalledTimes(1));
    expect(reserveLesson).toHaveBeenCalledExactlyOnceWith(expect.anything(), expect.objectContaining({
      participantIdentity: "tutor-agent", clientIdentity: "Alice", clientIp: "192.0.2.10", language: "es",
    }));
    const [grants] = vi.mocked(startTutorWorker).mock.calls[0];
    expect(grants).toMatchObject({
      AGENT_TOKEN: "agent-token", AGENT_LANGUAGE: "es", AGENT_EXPLANATION_LANGUAGE: "ja",
      AGENT_FALLBACK_URLS: '["wss://tutor-next"]', AGENT_TTS_TOKEN: "tts-key",
    });
    ready();
    const grant = await (await first).json();
    expect(grant).toEqual({ token: "student-token", wsUrl: "wss://student",
      fallbackUrls: ["wss://student-next"], roomName: expect.stringMatching(/^tutor-es-beginner-1-/) });
    expect(await (await second).json()).toEqual(grant);
    expect(await (await post({ requestId, explanationLanguage: "ja" })).json()).toEqual(grant);
    expect((await post({ requestId, studentName: "Bob" })).status).toBe(409);
    expect(reserveLesson).toHaveBeenCalledTimes(1);
  });

  it("does not return a student grant for a failed worker", async () => {
    vi.mocked(startTutorWorker).mockRejectedValue(new Error("example private upstream detail"));
    const response = await post();
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({
      error: "Your tutor could not join. Please try starting the lesson again.", restartRequired: true,
    });
  });

  it("does not reallocate a paid grant for an ended request after restarting the web process", async () => {
    vi.mocked(claimStart).mockReturnValue(false);
    const response = await post({ requestId: randomUUID() });
    expect(response.status).toBe(409);
    expect((await response.json()).restartRequired).toBe(true);
    expect(reserveLesson).not.toHaveBeenCalled();
  });

  it("requests fresh single-use speech keys on reconnect", async () => {
    const gateway = { createSTTSession: vi.fn(), createTTSSession: vi.fn() };
    vi.mocked(createGateway).mockReturnValue({ gateway, wallet: "wallet" } as unknown as ReturnType<typeof createGateway>);
    await post();
    const [, renew] = vi.mocked(startTutorWorker).mock.calls[0];
    await renew("stt");
    await renew("tts");
    expect(gateway.createSTTSession).toHaveBeenCalledWith({ durationMinutes: 16, language: "es" });
    expect(gateway.createTTSSession).toHaveBeenCalledWith({ maxCharacters: 10_000, language: "es" });
  });
});
