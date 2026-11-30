"use client";

import { useCallback, useEffect, useRef, useState, useReducer } from "react";
import {
  RoomAudioRenderer,
  useRemoteParticipants,
  useRoomContext,
} from "@dtelecom/components-react";
import { DataPacket_Kind, RoomEvent, Track } from "@dtelecom/livekit-client";
import type { LessonResult } from "@/lib/types";
import { initialTranscripts, receiveTranscript } from "@/lib/transcripts";
import { getLanguage, getLesson } from "@/lib/languages";
import { markLessonPassed } from "@/lib/progress";
import AgentAvatar from "./AgentAvatar";
import type { AgentStatus } from "./AgentAvatar";
import TranscriptPanel from "./TranscriptPanel";
import SessionControls from "./SessionControls";

interface TutorSessionProps {
  explanationLanguage?: string;
  onLeave: () => void;
  onResult: () => void;
  lessonId: string;
}

function formatTime(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${s.toString().padStart(2, "0")}`;
}

export default function TutorSession({ lessonId, explanationLanguage, onLeave, onResult }: TutorSessionProps) {
  const room = useRoomContext();
  const remoteParticipants = useRemoteParticipants();
  const agentParticipant = remoteParticipants.find(
    (p) => p.identity === "tutor-agent",
  );

  const lesson = getLesson(lessonId);

  const [transcripts, receive] = useReducer((state: typeof initialTranscripts, message: unknown) => receiveTranscript(state, message), initialTranscripts);
  const [agentStatus, setAgentStatus] = useState<AgentStatus>("preparing");
  const [interrupted, setInterrupted] = useState(false);
  const [timeRemaining, setTimeRemaining] = useState<number | null>(null);
  const [feedback, setFeedback] = useState("");
  const [lessonResult, setLessonResult] = useState<LessonResult | null>(null);

  // Track whether we've already saved the pass result
  const savedResult = useRef(false);

  const handleData = useCallback(
    (payload: Uint8Array, _participant?: unknown, _kind?: unknown, topic?: string) => {
      if (!topic || (_participant as { identity?: string } | undefined)?.identity !== "tutor-agent") return;

      try {
        const msg = JSON.parse(new TextDecoder().decode(payload));

        if (topic === "status") {
          const s = msg.status as string;
          if (s === "idle" || s === "preparing" || s === "listening" || s === "thinking" || s === "speaking") {
            if (s === "speaking" || s === "thinking") setInterrupted(false);
            setAgentStatus(s);
          }
          return;
        }

        if (topic === "interrupted") {
          setInterrupted(true);
          return;
        }

        if (topic === "timer") {
          setTimeRemaining(msg.remaining);
          return;
        }

        if (topic === "lesson-result") {
          const result = msg.result as LessonResult;
          if (result === "pass" || result === "fail" || result === "incomplete") {
            onResult();
            setFeedback(typeof msg.feedback === "string" ? msg.feedback : "");
            setLessonResult(result);
          }
          return;
        }

        if (topic === "transcript") {
          receive(msg);
        }
      } catch {
        // ignore malformed data
      }
    },
    [onResult],
  );

  useEffect(() => {
    room.on(RoomEvent.DataReceived, handleData);
    return () => {
      room.off(RoomEvent.DataReceived, handleData);
    };
  }, [room, handleData]);

  // Signal the agent that we've subscribed to its audio track.
  // Retries silently if the Publisher PeerConnection isn't ready yet.
  // Also checks on mount in case TrackSubscribed already fired during connection.
  const sentReady = useRef(false);
  useEffect(() => {
    let active = true;
    let pending = false;
    let retryTimer: ReturnType<typeof setTimeout>;

    const sendReady = async () => {
      if (!active || sentReady.current || pending) return;
      pending = true;
      try {
        const payload = new TextEncoder().encode(JSON.stringify({ ready: true }));
        await room.localParticipant.publishData(payload, DataPacket_Kind.RELIABLE, { topic: "client-ready" });
        sentReady.current = true;
      } catch {
        if (active) retryTimer = setTimeout(sendReady, 200);
      } finally {
        pending = false;
      }
    };

    // The audio subscription can already exist when React mounts this listener.
    if (agentParticipant && [...agentParticipant.audioTracks.values()].some(publication => publication.isSubscribed)) {
      void sendReady();
    }
    const onTrackSubscribed = (track: { kind: string }, _publication: unknown, participant: { identity: string }) => {
      if (track.kind === Track.Kind.Audio && participant.identity === "tutor-agent") void sendReady();
    };
    room.on(RoomEvent.TrackSubscribed, onTrackSubscribed);
    return () => {
      active = false;
      room.off(RoomEvent.TrackSubscribed, onTrackSubscribed);
      clearTimeout(retryTimer);
    };
  }, [room, agentParticipant]);

  // Save pass result to progress
  useEffect(() => {
    if (lessonResult === "pass" && lesson && !savedResult.current) {
      savedResult.current = true;
      markLessonPassed(lesson.languageId, lesson.number);
    }
  }, [lessonResult, lesson]);

  if (lessonResult) {
    const passed = lessonResult === "pass";
    return (
      <section className="result">
        <div className="result-mark" aria-hidden="true">{passed ? "✓" : "↻"}</div>
        <h1>{passed ? "Lesson complete" : lessonResult === "incomplete" ? "Lesson ended" : "Keep practicing"}</h1>
        <p>{lesson?.title}</p>
        {feedback && <p>{feedback}</p>}
        {passed && <ul>{lesson?.objectives.map(item => <li key={item}>{item}</li>)}</ul>}
        <button onClick={onLeave} className="action">Back to lessons</button>
        <RoomAudioRenderer />
      </section>
    );
  }

  return (
    <>
      <header className="room-heading">
        <div><p>{getLanguage(lesson?.languageId ?? "")?.name} · Lesson {lesson?.number}</p>
        <h1>{lesson?.title}</h1></div>
        <div className="room-details">
          {explanationLanguage && <span>Explained in {getLanguage(explanationLanguage)?.name}</span>}
          <span className="clock">{timeRemaining != null ? formatTime(timeRemaining) : lesson?.durationMin + " min"}</span>
        </div>
      </header>
      <div className="session-panels">
        <div className="tutor-panel">
          <AgentAvatar participant={agentParticipant} status={agentStatus} />
          <p role="status">{interrupted ? "Tutor interrupted. Your turn." : "Speak naturally. You can interrupt your tutor."}</p>
        </div>
        <TranscriptPanel entries={transcripts.entries} interimText={transcripts.draft?.text} finalizing={transcripts.draft?.finalizing} />
      </div>
      <SessionControls onLeave={onLeave} />
      <RoomAudioRenderer />
    </>
  );
}
