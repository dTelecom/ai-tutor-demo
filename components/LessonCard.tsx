"use client";

import type { Lesson } from "@/lib/types";

interface LessonCardProps {
  lesson: Lesson;
  unlocked: boolean;
  passed: boolean;
  loading: boolean;
  disabled: boolean;
  onStart: () => void;
}

export default function LessonCard({ lesson, unlocked, passed, loading, disabled, onStart }: LessonCardProps) {
  return (
    <article className="lesson-card" data-locked={!unlocked}>
      <div className="lesson-meta">Lesson {lesson.number} <span>·</span> <span>{lesson.durationMin} min</span>{passed && <span className="passed">Passed</span>}</div>
      <h3>{lesson.title}</h3>
      <p>{lesson.description}</p>
      <button onClick={onStart} disabled={disabled} className="lesson-action">
        {loading ? "Starting..." : passed ? "Retry" : !unlocked ? "Locked" : "Start"}
      </button>
    </article>
  );
}
