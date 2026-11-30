// @vitest-environment node
import { randomUUID } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, afterEach, describe, expect, it, vi } from "vitest";
import { GatewayError, InsufficientCreditsError } from "@dtelecom/x402-client";
import { claimStart, createGateway, reserveLesson } from "@/lib/server/tutor-gateway";

const directory = mkdtempSync(join(tmpdir(), "tutor-starts-"));
const options = { roomName: "room", participantIdentity: "tutor", durationMinutes: 16 };
const shortage = new InsufficientCreditsError("insufficient balance");

function fixture() {
  vi.spyOn(process, "cwd").mockReturnValue(directory);
  const gateway = { createAgentSession: vi.fn(), buyCredits: vi.fn() };
  const connection = { gateway, wallet: randomUUID() } as unknown as ReturnType<typeof createGateway>;
  return { gateway, reserve: () => reserveLesson(connection, options) };
}

afterEach(() => { vi.restoreAllMocks(); vi.unstubAllEnvs(); });
afterAll(() => rmSync(directory, { recursive: true, force: true }));

describe("lesson wallet funding", () => {
  it("uses prepaid funds first and shares one top-up across simultaneous starts", async () => {
    const { gateway, reserve } = fixture();
    gateway.createAgentSession.mockRejectedValueOnce(shortage).mockResolvedValue({});
    await Promise.all([reserve(), reserve()]);
    expect(gateway.buyCredits).toHaveBeenCalledExactlyOnceWith({ amountUsd: 1 });
    expect(gateway.createAgentSession).toHaveBeenCalledTimes(3);
  });

  it("opens an account only for the gateway's exact missing-wallet response", async () => {
    const { gateway, reserve } = fixture();
    gateway.createAgentSession.mockRejectedValueOnce(new GatewayError("Account not found for wallet", 401))
      .mockResolvedValue({});
    await reserve();
    expect(gateway.buyCredits).toHaveBeenCalledTimes(1);
  });

  it.each([new GatewayError("Invalid signature", 401), new GatewayError("Unavailable", 503), new Error("timeout")])(
    "does not purchase after a reservation or authentication error", async cause => {
      const { gateway, reserve } = fixture();
      gateway.createAgentSession.mockRejectedValue(cause);
      await expect(reserve()).rejects.toBe(cause);
      expect(gateway.buyCredits).not.toHaveBeenCalled();
    });

  it("preserves prepaid access after ambiguous settlement and blocks a second purchase", async () => {
    const { gateway, reserve } = fixture();
    gateway.createAgentSession.mockRejectedValue(shortage);
    gateway.buyCredits.mockRejectedValue(new Error("response lost"));
    await expect(reserve()).rejects.toThrow("response lost");
    await expect(reserve()).rejects.toThrow("reconciliation");
    gateway.createAgentSession.mockResolvedValueOnce({});
    await reserve();
    expect(gateway.buyCredits).toHaveBeenCalledTimes(1);
  });

  it("does not sign a payment in prepaid-only mode", async () => {
    vi.stubEnv("TUTOR_AUTO_TOP_UP", "false");
    const { gateway, reserve } = fixture();
    gateway.createAgentSession.mockRejectedValue(shortage);
    await expect(reserve()).rejects.toBe(shortage);
    expect(gateway.buyCredits).not.toHaveBeenCalled();
  });

  it("claims each browser request once for the lifetime of the reservation", () => {
    fixture();
    const id = randomUUID();
    expect(claimStart(id, Date.now() + 100_000)).toBe(true);
    expect(claimStart(id, Date.now() + 100_000)).toBe(false);
  });
});
