import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import SessionControls from "@/components/SessionControls";
const state = vi.hoisted(() => ({ isMicrophoneEnabled: true, localParticipant: { setMicrophoneEnabled: vi.fn() } }));
vi.mock("@dtelecom/components-react", () => ({ useLocalParticipant: () => state }));

describe("SessionControls", () => {
  beforeEach(() => { state.isMicrophoneEnabled = true; state.localParticipant.setMicrophoneEnabled.mockReset(); });

  it("reflects the actual microphone state and lets the learner leave", async () => {
    const leave = vi.fn();
    const { rerender } = render(<SessionControls onLeave={leave} />);
    fireEvent.click(screen.getByRole("button", { name: "Mute" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Mute" })).toBeEnabled());
    expect(state.localParticipant.setMicrophoneEnabled).toHaveBeenCalledWith(false);
    state.isMicrophoneEnabled = false;
    rerender(<SessionControls onLeave={leave} />);
    expect(screen.getByText("Microphone muted")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Unmute" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "End lesson" }));
    expect(leave).toHaveBeenCalledOnce();
  });

  it("shows a recoverable microphone error", async () => {
    state.localParticipant.setMicrophoneEnabled.mockRejectedValueOnce(new Error("device failed"));
    render(<SessionControls onLeave={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Mute" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("microphone");
  });
});
