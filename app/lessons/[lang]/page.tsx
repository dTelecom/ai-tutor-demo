"use client";

import { use, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { defaultExplanationLanguage, getLanguage, getLessonsForLanguage, languages } from "@/lib/languages";
import { getProgress, saveStudentName, getUserId } from "@/lib/progress";
import LessonCard from "@/components/LessonCard";
import { startSession, TutorStartError } from "@/lib/api";

export default function LessonsPage({ params }: { params: Promise<{ lang: string }> }) {
  const { lang } = use(params);
  const router = useRouter();
  const language = getLanguage(lang);
  const lessons = getLessonsForLanguage(lang);
  const [studentName, setStudentName] = useState("");
  const [explanationLanguage, setExplanationLanguage] = useState(defaultExplanationLanguage(lang));
  const [passed, setPassed] = useState<number[]>([]);
  const [starting, setStarting] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const inFlight = useRef(false);
  const attempt = useRef<{ key: string; id: string } | null>(null);

  useEffect(() => {
    const progress = getProgress(lang);
    setStudentName(progress.studentName);
    setPassed(progress.passedLessons);
    let selected = defaultExplanationLanguage(lang);
    try {
      const saved = localStorage.getItem("tutor:explanation-language");
      if (saved && saved !== lang && getLanguage(saved)) selected = saved;
    } catch {}
    setExplanationLanguage(selected);
  }, [lang]);

  if (!language) return <main className="page notice"><h1>Language unavailable</h1><Link href="/">Choose a language</Link></main>;

  async function handleStart(lessonId: string) {
    const name = studentName.trim();
    if (!name || inFlight.current) return;
    inFlight.current = true;
    setStarting(lessonId);
    setError(null);
    try {
      // Ask before allocating a paid room or starting a worker.
      if (!navigator.mediaDevices?.getUserMedia) throw new Error("Microphone access requires a secure browser connection.");
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      } catch {
        throw new Error("Microphone unavailable. Allow microphone access in your browser, then start the lesson again.");
      }
      stream.getTracks().forEach(track => track.stop());
      saveStudentName(lang, name);
      const userId = getUserId(lang);
      const key = JSON.stringify([lessonId, name, userId, explanationLanguage]);
      if (attempt.current?.key !== key) attempt.current = { key, id: crypto.randomUUID() };
      const grant = await startSession(lessonId, name, userId, explanationLanguage, attempt.current.id);
      sessionStorage.setItem(`tutor:${grant.roomName}`, JSON.stringify({ ...grant, lessonId, explanationLanguage }));
      router.push(`/session/${encodeURIComponent(grant.roomName)}`);
    } catch (err) {
      if (err instanceof TutorStartError && err.restartRequired) attempt.current = null;
      setError(err instanceof Error ? err.message : "Couldn’t start the lesson. Please try again.");
      setStarting(null);
      inFlight.current = false;
    }
  }

  return (
    <main className="page">
      <Link href="/" className="back-link">← Languages</Link>
      <header className="page-heading lesson-heading">
        <h1>{language.name} <em>lessons</em></h1>
        <p>{language.description}</p>
      </header>
      <div className="lesson-layout">
        <section className="lesson-settings" aria-label="Lesson settings">
          <h2>Your lesson</h2>
          <label htmlFor="name">Your name</label>
          <input id="name" autoComplete="given-name" maxLength={64} value={studentName} disabled={!!starting} onChange={e => setStudentName(e.target.value)} placeholder="Enter your name" />
          <label htmlFor="explain">Explain things in</label>
          <select id="explain" value={explanationLanguage} disabled={!!starting} onChange={e => {
            setExplanationLanguage(e.target.value);
            try { localStorage.setItem("tutor:explanation-language", e.target.value); } catch {}
          }}>
            {languages.filter(l => l.id !== lang).map(l => <option key={l.id} value={l.id}>{l.name === l.nativeName ? l.name : `${l.name} · ${l.nativeName}`}</option>)}
          </select>
          <p>Your tutor uses this language for instructions and feedback.</p>
        </section>
        <section className="lesson-list" aria-label="Beginner lessons">
          <header><h2>Beginner</h2><span>{passed.length} of {lessons.length} complete</span></header>
          {error && <p className="alert" role="alert">{error}</p>}
          {lessons.map(lesson => {
            const unlocked = lesson.number === 1 || passed.includes(lesson.number - 1);
            return <LessonCard key={lesson.id} lesson={lesson} unlocked={unlocked} passed={passed.includes(lesson.number)} loading={starting === lesson.id} disabled={!unlocked || !studentName.trim() || !!starting} onStart={() => handleStart(lesson.id)} />;
          })}
        </section>
      </div>
    </main>
  );
}
