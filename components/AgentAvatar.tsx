"use client";

import type { Participant } from "@dtelecom/livekit-client";

export type AgentStatus = "waiting" | "preparing" | "idle" | "listening" | "thinking" | "speaking";
const statusText: Record<AgentStatus, string> = {
  waiting: "Waiting for tutor to join...", preparing: "Preparing...", idle: "Ready",
  listening: "Listening...", thinking: "Thinking...", speaking: "Speaking...",
};

export default function AgentAvatar({ participant, status }: { participant?: Participant; status: AgentStatus }) {
  const active = participant ? status : "waiting";
  return (
    <div className="avatar" data-status={active}>
      <div className="voice-orb" aria-hidden="true"><i /><i /><i /><i /><i /></div>
      <h2>AI Tutor</h2>
      <p role="status">{statusText[active]}</p>
    </div>
  );
}
