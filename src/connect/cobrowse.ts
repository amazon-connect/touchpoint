/**
 * Cobrowse on an Amazon Connect chat contact.
 *
 * The agent turns cobrowse on mid-chat (UpdateContactCapability); the customer's chat
 * then receives a `contact.capability.enabled` event for `CapabilityType: "Cobrowse"`.
 * Touchpoint asks the customer to share; on consent it requests a `COBROWSE`
 * participant connection (a Chime SDK meeting attendee) and hands it to the host's
 * cobrowse SDK, which streams this page's DOM to the agent.
 *
 * Touchpoint does not bundle the cobrowse SDK: the host page loads it and passes it in
 * as {@link ConnectCobrowseConfig.sdk}. Only the small structural surface below is used,
 * so any build exposing `DefaultCobrowseSession` works.
 */

import type { ScreenShareState } from "../voice";

/** Chime meeting attendee returned by CreateParticipantConnection for `COBROWSE`. */
export interface CobrowseMeeting {
  /** Chime meeting ID. */
  MeetingId: string;
  /** Where the cobrowse SDK connects. */
  MediaPlacement: { SignalingUrl: string; EventIngestionUrl?: string };
  /** This customer's attendee in the meeting. */
  Attendee: { AttendeeId: string; JoinToken: string };
}

/** The cobrowse SDK session (`new sdk.DefaultCobrowseSession(...)`), as far as Touchpoint uses it. */
export interface CobrowseSdkSession {
  /** Connects to signaling. */
  start: () => Promise<void>;
  /** Starts streaming this page. */
  startShare: (config?: Record<string, unknown>) => void;
  /** Stops streaming but keeps the connection. */
  stopShare: () => Promise<void>;
  /** Disconnects and releases the session. */
  destroy: () => Promise<void>;
  /** Called when the session stops for any reason. */
  onSessionStopped?: (callback: (event: { reason?: string }) => void) => void;
}

/** The part of the cobrowse SDK Touchpoint uses. */
export interface CobrowseSdk {
  /** The cobrowse session class. */
  DefaultCobrowseSession: new (options: {
    connectionData: unknown;
  }) => CobrowseSdkSession;
}

/**
 * Cobrowse on a chat contact. The StartChatContact proxy must request
 * `AllowedCapabilities: { Customer: { Cobrowse: "SEND" } }`.
 * @category Basics
 */
export interface ConnectCobrowseConfig {
  /** The cobrowse SDK, loaded by the host page. Touchpoint does not bundle it. */
  sdk: CobrowseSdk;
  /**
   * CSS selectors whose content is masked before the page leaves the browser.
   * Password fields are always masked.
   */
  maskSelectors?: string;
  /**
   * Advanced: obtains the `COBROWSE` connection yourself, for example when a
   * `customChatClient` keeps the participant token on your backend. Return
   * CreateParticipantConnection's `Cobrowse.Meeting`. Defaults to calling the
   * participant service with the chat's participant token.
   */
  createConnection?: () => Promise<CobrowseMeeting>;
}

/** Event content type: the agent turned a capability on. */
export const capabilityEnabledContentType =
  "application/vnd.amazonaws.connect.event.contact.capability.enabled";
/** Event content type: the agent turned a capability off. */
export const capabilityDisabledContentType =
  "application/vnd.amazonaws.connect.event.contact.capability.disabled";

/**
 * Whether a capability event's body names cobrowse.
 * @param content - the event's `Content`
 * @returns true for `CapabilityType: "Cobrowse"`
 */
export const isCobrowseCapability = (content: unknown): boolean => {
  try {
    const parsed =
      typeof content === "string" ? JSON.parse(content) : (content ?? {});
    return String(parsed?.CapabilityType ?? "").toLowerCase() === "cobrowse";
  } catch {
    return false;
  }
};

/** Where cobrowse stands, in the shape the screen-share UI reads. */
export interface CobrowseState {
  /** Where sharing stands. */
  state: ScreenShareState;
  /** Set when the last start failed. */
  error?: "failed";
}

/** Cobrowse for a chat handler: one instance, {@link Cobrowse.reset} between chats. */
export interface Cobrowse {
  /** The current state. */
  getState: () => CobrowseState;
  /** Listens for state changes; returns the unsubscribe function. */
  subscribe: (listener: (state: CobrowseState) => void) => () => void;
  /** Start sharing this page (call from the customer's consent). */
  start: () => Promise<void>;
  /** Stop sharing; the agent can be offered it again while the capability stays on. */
  stop: () => Promise<void>;
  /** The agent turned cobrowse on or off. */
  setCapability: (enabled: boolean) => void;
  /** The chat ended or was reset; clears the capability and any session. */
  reset: () => void;
}

/**
 * Calls the participant service's CreateParticipantConnection for `COBROWSE` with the
 * chat's participant token (bearer auth, no AWS credentials).
 * @param endpoint - the participant service endpoint
 * @param participantToken - the chat's participant token
 * @returns the Chime meeting attendee for cobrowse
 */
export const createCobrowseConnection = async (
  endpoint: string,
  participantToken: string,
): Promise<CobrowseMeeting> => {
  const res = await fetch(
    `${endpoint.replace(/\/$/, "")}/participant/connection`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Amz-Bearer": participantToken,
      },
      body: JSON.stringify({ Type: ["COBROWSE"] }),
    },
  );
  if (!res.ok) {
    throw new Error(
      `CreateParticipantConnection(COBROWSE) returned ${res.status}`,
    );
  }
  const meeting = (await res.json())?.Cobrowse?.Meeting;
  if (meeting == null) {
    throw new Error("No Cobrowse.Meeting: the agent has not enabled cobrowse");
  }
  return meeting as CobrowseMeeting;
};

/**
 * Reads whether the agent already turned cobrowse on (DescribeContact
 * `CapabilitiesState.Cobrowse`), for a page that reloads or reconnects mid-session.
 * @param endpoint - the participant service endpoint
 * @param connectionToken - the chat's connection token
 * @returns true when cobrowse is enabled for the contact
 */
export const describeCobrowseEnabled = async (
  endpoint: string,
  connectionToken: string,
): Promise<boolean> => {
  const res = await fetch(
    `${endpoint.replace(/\/$/, "")}/participant/contact`,
    { method: "GET", headers: { "X-Amz-Bearer": connectionToken } },
  );
  if (!res.ok) {
    throw new Error(`DescribeContact returned ${res.status}`);
  }
  const state = (await res.json())?.Contact?.CapabilitiesState?.Cobrowse;
  return String(state ?? "").toUpperCase() === "ENABLED";
};

/**
 * Creates the cobrowse state machine for one chat.
 * @param config - the host's cobrowse configuration
 * @param createConnection - the default way to get the COBROWSE connection
 * @returns the cobrowse instance
 */
export const createCobrowse = (
  config: ConnectCobrowseConfig,
  createConnection: () => Promise<CobrowseMeeting>,
): Cobrowse => {
  let current: CobrowseState = { state: "unavailable" };
  let session: CobrowseSdkSession | null = null;
  let capability = false;
  // Bumped on every teardown so a start that resolves late is discarded.
  let generation = 0;
  const listeners = new Set<(state: CobrowseState) => void>();

  const set = (next: CobrowseState): void => {
    current = next;
    listeners.forEach((listener) => listener(next));
  };

  const teardown = (): void => {
    generation += 1;
    const old = session;
    session = null;
    void old?.destroy().catch(() => undefined);
  };

  return {
    getState: () => current,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    setCapability: (enabled) => {
      capability = enabled;
      if (enabled) {
        if (current.state === "unavailable") set({ state: "available" });
      } else {
        teardown();
        set({ state: "unavailable" });
      }
    },
    start: async () => {
      if (current.state !== "available") return;
      const mine = ++generation;
      set({ state: "starting" });
      try {
        const meeting = await (config.createConnection ?? createConnection)();
        if (mine !== generation) return;
        const next = new config.sdk.DefaultCobrowseSession({
          connectionData: meeting,
        });
        session = next;
        next.onSessionStopped?.(() => {
          if (session !== next) return;
          session = null;
          set({ state: capability ? "available" : "unavailable" });
        });
        await next.start();
        if (mine !== generation) return;
        next.startShare({
          ...(config.maskSelectors != null && config.maskSelectors !== ""
            ? { piiMask: { maskCssSelectors: config.maskSelectors } }
            : {}),
        });
        set({ state: "sharing" });
      } catch (error) {
        if (mine !== generation) return;
        // eslint-disable-next-line no-console
        console.error("[touchpoint] cobrowse failed to start", error);
        teardown();
        set({
          state: capability ? "available" : "unavailable",
          error: "failed",
        });
      }
    },
    stop: async () => {
      if (current.state !== "sharing" && current.state !== "starting") return;
      teardown();
      set({ state: capability ? "available" : "unavailable" });
    },
    reset: () => {
      capability = false;
      teardown();
      set({ state: "unavailable" });
    },
  };
};
