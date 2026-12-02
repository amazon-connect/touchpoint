import { afterEach, describe, expect, it, vi } from "vitest";

import {
  capabilityDisabledContentType,
  capabilityEnabledContentType,
  createCobrowseConnection,
  createCobrowseController,
  describeCobrowseEnabled,
  isCobrowseCapability,
  type CobrowseMeeting,
  type CobrowseSdk,
} from "./cobrowse";

const meeting: CobrowseMeeting = {
  MeetingId: "m-1",
  MediaPlacement: {
    SignalingUrl: "wss://signal",
    EventIngestionUrl: "https://events",
  },
  Attendee: { AttendeeId: "a-1", JoinToken: "join" },
};

const fakeSdk = (overrides: { start?: () => Promise<void> } = {}) => {
  const sessions: Array<Record<string, any>> = [];
  const sdk: CobrowseSdk = {
    DefaultCobrowseSession: class {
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

describe("isCobrowseCapability", () => {
  it("accepts the cobrowse capability in any case, as a string or object", () => {
    expect(isCobrowseCapability('{"CapabilityType":"Cobrowse"}')).toBe(true);
    expect(isCobrowseCapability({ CapabilityType: "COBROWSE" })).toBe(true);
  });
  it("rejects other capabilities and malformed bodies", () => {
    expect(isCobrowseCapability('{"CapabilityType":"Voice"}')).toBe(false);
    expect(isCobrowseCapability("{nope")).toBe(false);
    expect(isCobrowseCapability(undefined)).toBe(false);
  });
});

describe("createCobrowseController", () => {
  it("offers cobrowse only after the agent enables it, then shares on consent", async () => {
    const { sdk, sessions } = fakeSdk();
    const controller = createCobrowseController(
      { sdk, maskSelectors: ".pii" },
      () => Promise.resolve(meeting),
    );
    const seen: string[] = [];
    controller.subscribe((s) => seen.push(s.state));

    await controller.start();
    expect(controller.getState().state).toBe("unavailable");

    controller.setCapability(true);
    expect(controller.getState().state).toBe("available");

    await controller.start();
    expect(controller.getState().state).toBe("sharing");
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
    const controller = createCobrowseController(
      { sdk, createConnection: () => Promise.resolve(hostMeeting) },
      fallback,
    );
    controller.setCapability(true);
    await controller.start();
    expect(fallback).not.toHaveBeenCalled();
    expect(sessions[0].options).toEqual({ connectionData: hostMeeting });
  });

  it("stopping returns to available while the capability stays on", async () => {
    const { sdk, sessions } = fakeSdk();
    const controller = createCobrowseController({ sdk }, () =>
      Promise.resolve(meeting),
    );
    controller.setCapability(true);
    await controller.start();
    await controller.stop();
    expect(controller.getState().state).toBe("available");
    expect(sessions[0].destroy).toHaveBeenCalled();
  });

  it("the agent turning it off tears the session down", async () => {
    const { sdk, sessions } = fakeSdk();
    const controller = createCobrowseController({ sdk }, () =>
      Promise.resolve(meeting),
    );
    controller.setCapability(true);
    await controller.start();
    controller.setCapability(false);
    expect(controller.getState().state).toBe("unavailable");
    expect(sessions[0].destroy).toHaveBeenCalled();
  });

  it("a session that stops on its own goes back to available", async () => {
    const { sdk, sessions } = fakeSdk();
    const controller = createCobrowseController({ sdk }, () =>
      Promise.resolve(meeting),
    );
    controller.setCapability(true);
    await controller.start();
    sessions[0].stopped({ reason: "normal-disconnect" });
    expect(controller.getState().state).toBe("available");
  });

  it("a failed start reports the error and offers it again", async () => {
    const { sdk } = fakeSdk({ start: () => Promise.reject(new Error("boom")) });
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const controller = createCobrowseController({ sdk }, () =>
      Promise.resolve(meeting),
    );
    controller.setCapability(true);
    await controller.start();
    expect(controller.getState()).toEqual({
      state: "available",
      error: "failed",
    });
  });

  it("a start that resolves after the agent turned it off is discarded", async () => {
    const { sdk, sessions } = fakeSdk();
    let release: (m: CobrowseMeeting) => void = () => undefined;
    const controller = createCobrowseController(
      { sdk },
      () => new Promise<CobrowseMeeting>((resolve) => (release = resolve)),
    );
    controller.setCapability(true);
    const starting = controller.start();
    controller.setCapability(false);
    release(meeting);
    await starting;
    expect(controller.getState().state).toBe("unavailable");
    expect(sessions).toHaveLength(0);
  });

  it("destroy ends everything", async () => {
    const { sdk, sessions } = fakeSdk();
    const controller = createCobrowseController({ sdk }, () =>
      Promise.resolve(meeting),
    );
    controller.setCapability(true);
    await controller.start();
    controller.destroy();
    expect(controller.getState().state).toBe("unavailable");
    expect(sessions[0].destroy).toHaveBeenCalled();
  });
});

describe("createCobrowseConnection", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("calls CreateParticipantConnection(COBROWSE) with the participant token", async () => {
    const fetchMock = vi.fn(() =>
      Promise.resolve(
        new Response(JSON.stringify({ Cobrowse: { Meeting: meeting } })),
      ),
    );
    vi.stubGlobal("fetch", fetchMock);
    await expect(
      createCobrowseConnection("https://participant.example/", "token-1"),
    ).resolves.toEqual(meeting);
    expect(fetchMock).toHaveBeenCalledWith(
      "https://participant.example/participant/connection",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Amz-Bearer": "token-1",
        },
        body: JSON.stringify({ Type: ["COBROWSE"] }),
      },
    );
  });

  it("fails clearly before the agent has enabled cobrowse", async () => {
    vi.stubGlobal("fetch", () =>
      Promise.resolve(new Response(JSON.stringify({ Cobrowse: null }))),
    );
    await expect(createCobrowseConnection("https://p", "t")).rejects.toThrow(
      /not enabled/,
    );
  });

  it("surfaces HTTP errors", async () => {
    vi.stubGlobal("fetch", () =>
      Promise.resolve(new Response("denied", { status: 403 })),
    );
    await expect(createCobrowseConnection("https://p", "t")).rejects.toThrow(
      /403/,
    );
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

describe("describeCobrowseEnabled", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("reads CapabilitiesState.Cobrowse with the connection token", async () => {
    const fetchMock = vi.fn(() =>
      Promise.resolve(
        new Response(
          JSON.stringify({
            Contact: { CapabilitiesState: { Cobrowse: "ENABLED" } },
          }),
        ),
      ),
    );
    vi.stubGlobal("fetch", fetchMock);
    await expect(describeCobrowseEnabled("https://p/", "conn-1")).resolves.toBe(
      true,
    );
    expect(fetchMock).toHaveBeenCalledWith("https://p/participant/contact", {
      method: "GET",
      headers: { "X-Amz-Bearer": "conn-1" },
    });
  });

  it("is false when disabled or absent, and throws on HTTP errors", async () => {
    vi.stubGlobal("fetch", () =>
      Promise.resolve(new Response(JSON.stringify({ Contact: {} }))),
    );
    await expect(describeCobrowseEnabled("https://p", "c")).resolves.toBe(
      false,
    );
    vi.stubGlobal("fetch", () =>
      Promise.resolve(new Response("no", { status: 403 })),
    );
    await expect(describeCobrowseEnabled("https://p", "c")).rejects.toThrow(
      /403/,
    );
  });
});
