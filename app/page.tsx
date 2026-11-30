"use client";

import { useEffect, useState } from "react";
import SubjectCard from "@/components/SubjectCard";
import { languages, getLessonsForLanguage } from "@/lib/languages";
import { getProgress } from "@/lib/progress";

export default function Home() {
  const [completed, setCompleted] = useState<Record<string, number>>({});
  useEffect(() => {
    setCompleted(Object.fromEntries(languages.map(({ id }) => [id, getProgress(id).passedLessons.length])));
  }, []);

  return (
    <main className="page home">
      <header className="page-heading">
        <h1>What would you like<br />to <em>practice?</em></h1>
        <p>Choose a language for a voice lesson with your AI tutor.</p>
      </header>
      <div className="language-grid">
        {languages.map((language) => (
          <SubjectCard key={language.id} language={language} completed={completed[language.id] ?? 0} lessonCount={getLessonsForLanguage(language.id).length} />
        ))}
      </div>
    </main>
  );
}
