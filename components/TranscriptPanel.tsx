"use client";

import { useEffect, useRef } from "react";
import type { TranscriptEntry } from "@/lib/types";

interface TranscriptPanelProps {
  entries: TranscriptEntry[];
  interimText?: string | null;
  finalizing?: boolean;
}

export default function TranscriptPanel({ entries, interimText, finalizing }: TranscriptPanelProps) {
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (list.current) list.current.scrollTop = list.current.scrollHeight;
  }, [entries, interimText]);
  return (
    <section className="transcript">
      <h2>Transcript</h2>
      <div className="transcript-feed" ref={list} role="log" aria-label="Lesson transcript">
        {!entries.length && !interimText && <p className="empty-transcript">Your conversation will appear here.</p>}
        {entries.map(entry => <div className="utterance" key={entry.id} data-speaker={entry.speaker}>
          <strong>{entry.speaker === "tutor" ? "Tutor" : "You"}</strong><p>{entry.text}</p>
        </div>)}
        {interimText && <div className="utterance interim" data-speaker="student">
          <strong>You · {finalizing ? "Finishing…" : "Listening…"}</strong><p>{interimText}</p>
        </div>}
      </div>
    </section>
  );
}
