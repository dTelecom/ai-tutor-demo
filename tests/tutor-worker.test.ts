// @vitest-environment node
import { EventEmitter } from "node:events";
import type { ChildProcess } from "node:child_process";
import { spawn } from "node:child_process";
import { afterEach, describe, expect, it, vi } from "vitest";
import { startTutorWorker } from "@/lib/server/tutor-worker";

vi.mock("node:child_process", () => ({ spawn: vi.fn() }));

const childProcess = () => {
  const child = Object.assign(new EventEmitter(), {
    kill: vi.fn(), send: vi.fn(), connected: true, exitCode: null, signalCode: null,
  });
  vi.mocked(spawn).mockReturnValue(child as unknown as ChildProcess);
  return child;
};

afterEach(() => {
  vi.useRealTimers();
  vi.clearAllMocks();
  vi.unstubAllEnvs();
});

describe("tutor child process", () => {
  it("waits for ready, isolates the signing key and renews speech over IPC", async () => {
    vi.stubEnv("WALLET_PRIVATE_KEY", "must-stay-with-parent");
    const child = childProcess();
    const renew = vi.fn().mockResolvedValue({ token: "fresh", serverUrl: "wss://speech" });
    const onExit = vi.fn();
    const ready = startTutorWorker({ AGENT_ROOM: "lesson" }, renew, onExit);
    expect(spawn).toHaveBeenCalledWith(process.execPath,
      ["--import", "tsx", expect.stringContaining("agent/tutor-agent.ts")],
      expect.objectContaining({ env: expect.not.objectContaining({ WALLET_PRIVATE_KEY: expect.anything() }) }));
    child.emit("message", { type: "ready" });
    await ready;
    child.emit("message", { type: "renew-speech", requestId: "test", service: "tts" });
    await vi.waitFor(() => expect(child.send).toHaveBeenCalledWith({
      type: "speech-key", requestId: "test", sessionKey: "fresh", serverUrl: "wss://speech",
    }, expect.any(Function)));
    child.emit("exit", 0);
    expect(onExit).toHaveBeenCalledOnce();
  });

  it("rejects when the worker exits before joining", async () => {
    const child = childProcess();
    const ready = startTutorWorker({}, vi.fn(), vi.fn());
    child.emit("exit", 1);
    await expect(ready).rejects.toThrow("before it was ready");
  });

  it("stops a stuck startup and bounds the shutdown wait", async () => {
    vi.useFakeTimers();
    const child = childProcess();
    const ready = startTutorWorker({}, vi.fn(), vi.fn());
    const failure = expect(ready).rejects.toThrow("timed out");
    await vi.advanceTimersByTimeAsync(60_000);
    await failure;
    expect(child.kill).toHaveBeenCalledWith("SIGTERM");
    await vi.advanceTimersByTimeAsync(5_000);
    expect(child.kill).toHaveBeenCalledWith("SIGKILL");
  });
});
