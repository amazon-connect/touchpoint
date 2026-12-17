import { afterEach, describe, expect, it, vi } from "vitest";

import {
  capabilityDisabledContentType,
  capabilityEnabledContentType,
  createLiveSyncAgentConnection,
  createLiveSyncAgent,
  describeLiveSyncAgentEnabled,
  isLiveSyncAgentCapability,
  type LiveSyncAgentMeeting,
  type LiveSyncAgentSdk,
} from "./liveSyncAgent";

const meeting: LiveSyncAgentMeeting = {
  MeetingId: "m-1",
  MediaPlacement: {
    SignalingUrl: "wss://signal",
    EventIngestionUrl: "https://events",
  },
  Attendee: { AttendeeId: "a-1", JoinToken: "join" },
};

const fakeSdk = (overrides: { start?: () => Promise<void> } = {}) => {
  const sessions: Array<Record<string, any>> = [];
  const sdk: LiveSyncAgentSdk = {
    DefaultLiveSyncAgentSession: class {
      stopped?: (event: { reason?: string }) => void;
      constructor(options: { connectionData: unknown }) {
        sessions.push(this);
        (this as any).options = options;
      }
      start = vi.fn(overrides.start ?? (() => Promise.resolve()));
      startShare = vi.fn();
      stopShare = vi.fn(() => Promise.resolve());
      destroy = vi.fn(() => Promise.resolve());
      onSessionStopped = (cb: (event: { reason?: string }) => void) => {
        this.stopped = cb;
      };
    },
  };
  return { sdk, sessions };
};

describe("isLiveSyncAgentCapability", () => {
  it("accepts the Live Sync for agents capability in any case, as a string or object", () => {
    expect(
      isLiveSyncAgentCapability('{"CapabilityType":"LiveSyncAgent"}'),
    ).toBe(true);
    expect(isLiveSyncAgentCapability({ CapabilityType: "LIVESYNCAGENT" })).toBe(
      true,
    );
  });
  it("rejects other capabilities and malformed bodies", () => {
    expect(isLiveSyncAgentCapability('{"CapabilityType":"Voice"}')).toBe(false);
    expect(isLiveSyncAgentCapability("{nope")).toBe(false);
    expect(isLiveSyncAgentCapability(undefined)).toBe(false);
  });
});

describe("createLiveSyncAgent", () => {
  it("offers Live Sync for agents only after the agent enables it, then shares on consent", async () => {
    const { sdk, sessions } = fakeSdk();
    const liveSyncAgent = createLiveSyncAgent(
      { sdk, maskSelectors: ".pii" },
      () => Promise.resolve(meeting),
    );
    const seen: string[] = [];
    liveSyncAgent.subscribe((s) => seen.push(s.state));

    await liveSyncAgent.start();
    expect(liveSyncAgent.getState().state).toBe("unavailable");

    liveSyncAgent.setCapability(true);
    expect(liveSyncAgent.getState().state).toBe("available");

    await liveSyncAgent.start();
    expect(liveSyncAgent.getState().state).toBe("sharing");
    expect(seen).toEqual(["available", "starting", "sharing"]);
    expect(sessions).toHaveLength(1);
    expect(sessions[0].options).toEqual({ connectionData: meeting });
    expect(sessions[0].startShare).toHaveBeenCalledWith({
      piiMask: { maskCssSelectors: ".pii" },
    });
  });

  it("prefers the host's createConnection over the default", async () => {
    const { sdk, sessions } = fakeSdk();
    const fallback = vi.fn(() => Promise.resolve(meeting));
    const hostMeeting = { ...meeting, MeetingId: "host" };
    const liveSyncAgent = createLiveSyncAgent(
      { sdk, createConnection: () => Promise.resolve(hostMeeting) },
      fallback,
    );
    liveSyncAgent.setCapability(true);
    await liveSyncAgent.start();
    expect(fallback).not.toHaveBeenCalled();
    expect(sessions[0].options).toEqual({ connectionData: hostMeeting });
  });

  it("stopping returns to available while the capability stays on", async () => {
    const { sdk, sessions } = fakeSdk();
    const liveSyncAgent = createLiveSyncAgent({ sdk }, () =>
      Promise.resolve(meeting),
    );
    liveSyncAgent.setCapability(true);
    await liveSyncAgent.start();
    await liveSyncAgent.stop();
    expect(liveSyncAgent.getState().state).toBe("available");
    expect(sessions[0].destroy).toHaveBeenCalled();
  });

  it("the agent turning it off tears the session down", async () => {
    const { sdk, sessions } = fakeSdk();
    const liveSyncAgent = createLiveSyncAgent({ sdk }, () =>
      Promise.resolve(meeting),
    );
    liveSyncAgent.setCapability(true);
    await liveSyncAgent.start();
    liveSyncAgent.setCapability(false);
    expect(liveSyncAgent.getState().state).toBe("unavailable");
    expect(sessions[0].destroy).toHaveBeenCalled();
  });

  it("a session that stops on its own goes back to available", async () => {
    const { sdk, sessions } = fakeSdk();
    const liveSyncAgent = createLiveSyncAgent({ sdk }, () =>
      Promise.resolve(meeting),
    );
    liveSyncAgent.setCapability(true);
    await liveSyncAgent.start();
    sessions[0].stopped({ reason: "normal-disconnect" });
    expect(liveSyncAgent.getState().state).toBe("available");
  });

  it("a failed start reports the error and offers it again", async () => {
    const { sdk } = fakeSdk({ start: () => Promise.reject(new Error("boom")) });
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const liveSyncAgent = createLiveSyncAgent({ sdk }, () =>
      Promise.resolve(meeting),
    );
    liveSyncAgent.setCapability(true);
    await liveSyncAgent.start();
    expect(liveSyncAgent.getState()).toEqual({
      state: "available",
      error: "failed",
    });
  });

  it("a start that resolves after the agent turned it off is discarded", async () => {
    const { sdk, sessions } = fakeSdk();
    let release: (m: LiveSyncAgentMeeting) => void = () => undefined;
    const liveSyncAgent = createLiveSyncAgent(
      { sdk },
      () => new Promise<LiveSyncAgentMeeting>((resolve) => (release = resolve)),
    );
    liveSyncAgent.setCapability(true);
    const starting = liveSyncAgent.start();
    liveSyncAgent.setCapability(false);
    release(meeting);
    await starting;
    expect(liveSyncAgent.getState().state).toBe("unavailable");
    expect(sessions).toHaveLength(0);
  });

  it("reset ends everything", async () => {
    const { sdk, sessions } = fakeSdk();
    const liveSyncAgent = createLiveSyncAgent({ sdk }, () =>
      Promise.resolve(meeting),
    );
    liveSyncAgent.setCapability(true);
    await liveSyncAgent.start();
    liveSyncAgent.reset();
    expect(liveSyncAgent.getState().state).toBe("unavailable");
    expect(sessions[0].destroy).toHaveBeenCalled();
  });
});

describe("createLiveSyncAgentConnection", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("calls CreateParticipantConnection(LIVE_SYNC_AGENT) with the participant token", async () => {
    const fetchMock = vi.fn(() =>
      Promise.resolve(
        new Response(JSON.stringify({ LiveSyncAgent: { Meeting: meeting } })),
      ),
    );
    vi.stubGlobal("fetch", fetchMock);
    await expect(
      createLiveSyncAgentConnection("https://participant.example/", "token-1"),
    ).resolves.toEqual(meeting);
    expect(fetchMock).toHaveBeenCalledWith(
      "https://participant.example/participant/connection",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Amz-Bearer": "token-1",
        },
        body: JSON.stringify({ Type: ["LIVE_SYNC_AGENT"] }),
      },
    );
  });

  it("fails clearly before the agent has enabled Live Sync for agents", async () => {
    vi.stubGlobal("fetch", () =>
      Promise.resolve(new Response(JSON.stringify({ LiveSyncAgent: null }))),
    );
    await expect(
      createLiveSyncAgentConnection("https://p", "t"),
    ).rejects.toThrow(/not enabled/);
  });

  it("surfaces HTTP errors", async () => {
    vi.stubGlobal("fetch", () =>
      Promise.resolve(new Response("denied", { status: 403 })),
    );
    await expect(
      createLiveSyncAgentConnection("https://p", "t"),
    ).rejects.toThrow(/403/);
  });
});

describe("capability event content types", () => {
  it("match the Connect event names", () => {
    expect(capabilityEnabledContentType).toBe(
      "application/vnd.amazonaws.connect.event.contact.capability.enabled",
    );
    expect(capabilityDisabledContentType).toBe(
      "application/vnd.amazonaws.connect.event.contact.capability.disabled",
    );
  });
});

describe("describeLiveSyncAgentEnabled", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("reads CapabilitiesState.LiveSyncAgent with the connection token", async () => {
    const fetchMock = vi.fn(() =>
      Promise.resolve(
        new Response(
          JSON.stringify({
            Contact: { CapabilitiesState: { LiveSyncAgent: "ENABLED" } },
          }),
        ),
      ),
    );
    vi.stubGlobal("fetch", fetchMock);
    await expect(
      describeLiveSyncAgentEnabled("https://p/", "conn-1"),
    ).resolves.toBe(true);
    expect(fetchMock).toHaveBeenCalledWith("https://p/participant/contact", {
      method: "GET",
      headers: { "X-Amz-Bearer": "conn-1" },
    });
  });

  it("is false when disabled or absent, and throws on HTTP errors", async () => {
    vi.stubGlobal("fetch", () =>
      Promise.resolve(new Response(JSON.stringify({ Contact: {} }))),
    );
    await expect(describeLiveSyncAgentEnabled("https://p", "c")).resolves.toBe(
      false,
    );
    vi.stubGlobal("fetch", () =>
      Promise.resolve(new Response("no", { status: 403 })),
    );
    await expect(
      describeLiveSyncAgentEnabled("https://p", "c"),
    ).rejects.toThrow(/403/);
  });
});
