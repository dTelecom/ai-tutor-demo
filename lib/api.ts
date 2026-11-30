import type { StartSessionResponse } from "./types";

export class TutorStartError extends Error {
  constructor(message: string, readonly restartRequired: boolean) { super(message); }
}

export async function startSession(
  lessonId: string,
  studentName: string,
  userId: string,
  explanationLanguage: string,
  requestId: string,
): Promise<StartSessionResponse> {
  const res = await fetch("/api/start-session", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ lessonId, studentName, userId, explanationLanguage, requestId }),
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new TutorStartError(err.error || "Couldn’t start the lesson. Please try again.", err.restartRequired === true);
  }
  return res.json();
}
