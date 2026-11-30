import Link from "next/link";
import type { Language } from "@/lib/types";

interface SubjectCardProps {
  language: Language;
  completed: number;
  lessonCount: number;
}

const greetings: Record<string, string> = {
  es: "¡Hola!", ja: "こんにちは", fr: "Bonjour", de: "Hallo", it: "Ciao", pt: "Olá", en: "Hello",
};

export default function SubjectCard({ language, completed, lessonCount }: SubjectCardProps) {
  return (
    <Link className="subject" href={`/lessons/${language.id}`} data-language={language.id} aria-label={`Practice ${language.name}. ${completed} of ${lessonCount} lessons complete.`}>
      <div className="subject-art" aria-hidden="true"><span lang={language.id}>{greetings[language.id] || language.nativeName}</span></div>
      <div className="subject-body">
        <div><h2>{language.name}</h2><p>{completed ? `${completed} of ${lessonCount} complete` : language.name === language.nativeName ? `${lessonCount} beginner lessons` : language.nativeName}</p></div>
        <span className="arrow" aria-hidden="true">↗</span>
      </div>
    </Link>
  );
}
