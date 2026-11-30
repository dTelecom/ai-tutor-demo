import { describe, it, expect } from "vitest";
import { languages, getLanguage, getLessonGreeting, defaultExplanationLanguage, lessons, getLesson, getLessonsForLanguage } from "@/lib/languages";

describe("languages", () => {
  it("each language has required fields", () => {
    for (const l of languages) {
      expect(l.id).toBeTruthy();
      expect(l.name).toBeTruthy();
      expect(l.nativeName).toBeTruthy();
      expect(l.icon).toBeTruthy();
      expect(l.description).toBeTruthy();
    }
  });

  it("has expected language ids", () => {
    const ids = languages.map((l) => l.id);
    expect(ids).toEqual(["es", "ja", "en", "fr", "de", "it", "pt"]);
  });
});

describe("getLanguage", () => {
  it("returns language by id", () => {
    const es = getLanguage("es");
    expect(es).toBeDefined();
    expect(es!.name).toBe("Spanish");
  });

  it("returns undefined for unknown id", () => {
    expect(getLanguage("unknown")).toBeUndefined();
  });
});

describe("lessons", () => {
  it("offers three separate beginner lessons in each target language", () => {
    expect(new Set(lessons.map(l => l.id)).size).toBe(lessons.length);
    for (const lang of languages) {
      expect(getLessonsForLanguage(lang.id).map(lesson => lesson.number)).toEqual([1, 2, 3]);
      expect(defaultExplanationLanguage(lang.id)).not.toBe(lang.id);
    }
  });

  it("greets in the selected explanation language, including when learning English", () => {
    const lesson = getLesson("en-beginner-1")!;
    expect(getLessonGreeting(lesson, "es")).toContain("inglés");
    expect(getLessonGreeting(getLesson("fr-beginner-1")!, "ja")).toContain("フランス語");
    const existing = getLesson("es-beginner-1")!;
    expect(getLessonGreeting(existing, "en")).toBe(existing.greeting);
  });

  it("each lesson has required fields", () => {
    for (const l of lessons) {
      expect(l.id).toBeTruthy();
      expect(l.languageId).toBeTruthy();
      expect(l.title).toBeTruthy();
      expect(l.greeting).toBeTruthy();
      expect(l.promptFile).toBeTruthy();
      expect(l.objectives.length).toBeGreaterThan(0);
      expect(l.durationMin).toBe(15);
    }
  });

  it("getLessonsForLanguage returns 3 beginner lessons", () => {
    const esLessons = getLessonsForLanguage("es");
    expect(esLessons).toHaveLength(3);
    expect(esLessons[0].number).toBe(1);
    expect(esLessons[2].number).toBe(3);
  });

  it("getLesson finds by id", () => {
    const lesson = getLesson("ja-beginner-2");
    expect(lesson).toBeDefined();
    expect(lesson!.title).toBe("At a Restaurant");
  });
});
