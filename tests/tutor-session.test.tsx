import { act, fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { RoomEvent } from "@dtelecom/livekit-client";
import TutorSession from "@/components/TutorSession";

const rtc = vi.hoisted(() => {
  const listeners = new Map();
  const publishData = vi.fn().mockResolvedValue(undefined);
  const room = {
    on: (event: string, handler: unknown) => listeners.set(event, handler),
    off: (event: string) => listeners.delete(event),
    localParticipant: { publishData },
  };
  const tutor = { identity: "tutor-agent", audioTracks: new Map([["audio", { isSubscribed: true }]]) };
  return { room, tutor, listeners, publishData };
});
vi.mock("@dtelecom/components-react", () => ({
  RoomAudioRenderer: () => null,
  useRoomContext: () => rtc.room,
  useLocalParticipant: () => ({ localParticipant: {}, isMicrophoneEnabled: true }),
  useRemoteParticipants: () => [rtc.tutor],
}));

beforeEach(() => { rtc.listeners.clear(); rtc.publishData.mockClear(); localStorage.clear(); });

it("signals audio readiness, shows interruption and saves only a tutor-issued pass", async () => {
  const leave = vi.fn(), result = vi.fn();
  render(<TutorSession roomName="test-room" lessonId="es-beginner-1" explanationLanguage="ja" onLeave={leave} onResult={result} />);
  expect(rtc.publishData).toHaveBeenCalledOnce();
  const [payload, , options] = rtc.publishData.mock.calls[0];
  expect(JSON.parse(new TextDecoder().decode(payload))).toEqual({ ready: true });
  expect(options).toEqual({ topic: "client-ready" });
  const emit = (identity: string, topic: string, message: unknown) => {
    act(() => rtc.listeners.get(RoomEvent.DataReceived)(new TextEncoder().encode(JSON.stringify(message)), { identity }, undefined, topic));
  };
  emit("other", "lesson-result", { result: "pass" });
  expect(result).not.toHaveBeenCalled();
  emit("tutor-agent", "interrupted", {});
  expect(screen.getByText("Tutor interrupted. Your turn.")).toBeInTheDocument();
  emit("tutor-agent", "lesson-result", { result: "pass" });
  expect(result).toHaveBeenCalledOnce();
  expect(screen.getByRole("heading", { name: "Lesson complete" })).toBeInTheDocument();
  expect(JSON.parse(localStorage.getItem("tutor:es:progress")!).passedLessons).toEqual([1]);
  fireEvent.click(screen.getByRole("button", { name: "Back to lessons" }));
  expect(leave).toHaveBeenCalledOnce();
});

it("traces a delayed subscription and a failed send before a successful retry", async () => {
  const log = vi.spyOn(console, "info").mockImplementation(() => {});
  vi.useFakeTimers();
  rtc.tutor.audioTracks.set("audio", { isSubscribed: false });
  rtc.publishData.mockRejectedValueOnce(new Error("private connection detail"));
  try {
    render(<TutorSession roomName="trace-room" lessonId="es-beginner-1" onLeave={vi.fn()} onResult={vi.fn()} />);
    expect(rtc.publishData).not.toHaveBeenCalled();
    act(() => rtc.listeners.get(RoomEvent.TrackSubscriptionFailed)("test-track", rtc.tutor, 1));
    await act(async () => {
      rtc.listeners.get(RoomEvent.TrackSubscribed)({ kind: "audio" }, {}, rtc.tutor);
    });
    await act(() => vi.advanceTimersByTimeAsync(200));
    const events = log.mock.calls.filter(([prefix]) => prefix === "[Tutor startup]")
      .map(([, value]) => JSON.parse(String(value)));
    expect(events.map(e => e.event)).toEqual([
      "subscription-check", "tutor-subscription-failed", "audio-subscribed", "client-ready-sending",
      "client-ready-send-failed", "client-ready-sent",
    ]);
    expect(events[0]).toMatchObject({ room: "trace-room", tutorPresent: true, subscribed: false });
    expect(events.at(-1)).toMatchObject({ attempt: 2 });
    expect(JSON.stringify(events)).not.toContain("private connection detail");
  } finally {
    rtc.tutor.audioTracks.set("audio", { isSubscribed: true });
    vi.useRealTimers();
    log.mockRestore();
  }
});
