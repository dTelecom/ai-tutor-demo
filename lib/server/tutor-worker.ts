import { spawn } from "node:child_process";
import { resolve } from "node:path";

type SpeechService = "stt" | "tts";
type SpeechKey = { token: string; serverUrl: string };

export async function startTutorWorker(
  grants: Record<string, string>,
  renew: (service: SpeechService) => Promise<SpeechKey>,
  onExit: () => void,
) {
  // The wallet key stays with the gateway client in the parent process.
  const env: NodeJS.ProcessEnv = { ...grants, NODE_ENV: process.env.NODE_ENV };
  for (const key of [
    "PATH", "HOME", "TMPDIR", "NODE_EXTRA_CA_CERTS", "HTTPS_PROXY", "NO_PROXY",
    "OPENROUTER_API_KEY", "LLM_MODEL", "MEMORY_DB_PATH", "DEBUG", "DUMP_AUDIO",
  ]) {
    if (process.env[key] !== undefined) env[key] = process.env[key];
  }
  const child = spawn(process.execPath, ["--import", "tsx", resolve("agent/tutor-agent.ts")], {
    env, stdio: ["ignore", "inherit", "inherit", "ipc"],
  });
  await new Promise<void>((resolveReady, reject) => {
    const startupTimeout = setTimeout(() => {
      child.kill("SIGTERM");
      const force = setTimeout(() => {
        if (child.exitCode === null && child.signalCode === null) child.kill("SIGKILL");
      }, 5_000);
      force.unref();
      reject(new Error("Tutor startup timed out"));
    }, 60_000);
    const ended = () => {
      clearTimeout(startupTimeout);
      onExit();
      reject(new Error("Tutor exited before it was ready"));
    };
    child.once("error", ended);
    child.once("exit", ended);
    child.on("message", async (message) => {
      if (typeof message !== "object" || message === null || !("type" in message)) return;
      if (message.type === "ready") {
        clearTimeout(startupTimeout);
        resolveReady();
        return;
      }
      if (message.type !== "renew-speech" || !("service" in message)
        || (message.service !== "stt" && message.service !== "tts")
        || !("requestId" in message) || typeof message.requestId !== "string") return;
      const header = { type: "speech-key", requestId: message.requestId };
      let reply;
      try {
        const key = await renew(message.service);
        reply = { ...header, sessionKey: key.token, serverUrl: key.serverUrl };
      } catch {
        reply = { ...header, error: "Speech could not reconnect." };
      }
      // The student can leave while renewal is in flight, closing the IPC channel.
      if (child.connected) child.send(reply, () => {});
    });
  });
}
