"use client";

import { useLocalParticipant } from "@dtelecom/components-react";
import { useState } from "react";

export default function SessionControls({ onLeave }: { onLeave: () => void }) {
  const { localParticipant, isMicrophoneEnabled } = useLocalParticipant();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function toggleMicrophone() {
    setBusy(true);
    setError("");
    try {
      await localParticipant.setMicrophoneEnabled(!isMicrophoneEnabled);
    } catch {
      setError("Check your microphone and browser permission, then try again.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <footer className="session-controls">
      {error && <span role="alert">{error}</span>}
      {!isMicrophoneEnabled && <span role="status">Microphone muted</span>}
      <button disabled={busy} onClick={toggleMicrophone} className="secondary-action">
        {isMicrophoneEnabled ? "Mute" : "Unmute"}
      </button>
      <button onClick={onLeave} className="end-action">End lesson</button>
    </footer>
  );
}
