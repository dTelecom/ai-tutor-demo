"use client";

import { LiveKitRoom, StartAudio } from "@dtelecom/components-react";
import "@dtelecom/components-styles";
import Link from "next/link";
import { useRouter } from "next/navigation";
import TutorSession from "@/components/TutorSession";
import ConnectionStateOverlay from "@/components/ConnectionStateOverlay";
import { use, useState, useEffect, useCallback, useRef } from "react";
import { getLesson } from "@/lib/languages";
import type { StartSessionResponse } from "@/lib/types";

type SessionData = StartSessionResponse & { lessonId: string; explanationLanguage?: string };

export default function SessionPage({ params }: { params: Promise<{ roomName: string }> }) {
  const { roomName } = use(params);
  const router = useRouter();
  const [session, setSession] = useState<SessionData | null>(null);
  const [error, setError] = useState("");
  const [checked, setChecked] = useState(false);
  const leaving = useRef(false);
  const graded = useRef(false);
  const handleResult = useCallback(() => { graded.current = true; }, []);

  useEffect(() => {
    const key = `tutor:${roomName}`;
    const stored = sessionStorage.getItem(key);
    if (stored) {
      try {
        const value = JSON.parse(stored);
        if (value.token && value.wsUrl && getLesson(value.lessonId)) setSession(value);
      } catch {}
      sessionStorage.removeItem(key);
    }
    setChecked(true);
  }, [roomName]);

  const lessonUrl = session ? `/lessons/${getLesson(session.lessonId)!.languageId}` : "/";
  const handleLeave = useCallback(() => {
    leaving.current = true;
    router.replace(lessonUrl);
  }, [router, lessonUrl]);
  const handleDisconnected = useCallback(() => {
    if (!leaving.current && !graded.current) setError(previous => previous || "The connection to your lesson closed. Return to your lessons to start again.");
  }, []);
  const handleError = useCallback((cause: Error) => {
    if (leaving.current || graded.current) return;
    setError(cause.name === "NotAllowedError" || cause.name === "NotFoundError"
      ? "Microphone unavailable. Check your browser permission and try again."
      : "Couldn’t connect to your tutor. Check your connection and try again.");
  }, []);

  if (!checked) return <p className="page" role="status">Opening your lesson…</p>;
  if (!session || error) return (
    <main className="page notice"><h1>Lesson unavailable</h1><p role="alert">{error || "Start a lesson to open a new voice session."}</p><Link className="action" href={lessonUrl}>Back to lessons</Link></main>
  );

  return (
    <LiveKitRoom token={session.token} serverUrl={session.wsUrl}
      connectOptions={{ fallbackUrls: session.fallbackUrls ?? [] }} connect audio video={false}
      onDisconnected={handleDisconnected} onError={handleError} className="tutor-room">
      <div className="classroom">
        <ConnectionStateOverlay />
        <StartAudio className="audio-permission" label="Enable tutor audio" />
        <TutorSession roomName={roomName} lessonId={session.lessonId} explanationLanguage={session.explanationLanguage} onLeave={handleLeave} onResult={handleResult} />
      </div>
    </LiveKitRoom>
  );
}
