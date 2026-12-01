/** One line per startup milestone so browser and Docker logs can be matched by room. */
export function logTutorStartup(
  side: "browser" | "worker", room: string, event: string,
  details: Record<string, string | number | boolean> = {},
) {
  console.info("[Tutor startup]", JSON.stringify({ time: new Date().toISOString(), side, room, event, ...details }));
}
