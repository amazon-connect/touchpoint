/**
 * Live Sync for agents on an Amazon Connect chat contact.
 *
 * The agent turns Live Sync for agents on mid-chat (UpdateContactCapability); the customer's chat
 * then receives a `contact.capability.enabled` event for `CapabilityType: "LiveSyncAgent"`.
 * Touchpoint asks the customer to share; on consent it requests a `LIVE_SYNC_AGENT`
 * participant connection (a Chime SDK meeting attendee) and hands it to the host's
 * Live Sync for agents SDK, which streams this page's DOM to the agent.
 *
 * Touchpoint does not bundle the Live Sync for agents SDK: the host page loads it and passes it in
 * as {@link ConnectLiveSyncAgentConfig.sdk}. Only the small structural surface below is used,
 * so any build exposing `DefaultLiveSyncAgentSession` works.
 */

import type { ScreenShareState } from "../voice";

/** Chime meeting attendee returned by CreateParticipantConnection for `LIVE_SYNC_AGENT`. */
export interface LiveSyncAgentMeeting {
  /** Chime meeting ID. */
  MeetingId: string;
  /** Where the Live Sync for agents SDK connects. */
  MediaPlacement: { SignalingUrl: string; EventIngestionUrl?: string };
  /** This customer's attendee in the meeting. */
  Attendee: { AttendeeId: string; JoinToken: string };
}

/** The Live Sync for agents SDK session (`new sdk.DefaultLiveSyncAgentSession(...)`), as far as Touchpoint uses it. */
export interface LiveSyncAgentSdkSession {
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

/** The part of the Live Sync for agents SDK Touchpoint uses. */
export interface LiveSyncAgentSdk {
  /** The Live Sync for agents session class. */
  DefaultLiveSyncAgentSession: new (options: {
    connectionData: unknown;
  }) => LiveSyncAgentSdkSession;
}

/**
 * Live Sync for agents on a chat contact. The StartChatContact proxy must request
 * `AllowedCapabilities: { Customer: { LiveSyncAgent: "SEND" } }`.
 * @category Basics
 */
export interface ConnectLiveSyncAgentConfig {
  /** The Live Sync for agents SDK, loaded by the host page. Touchpoint does not bundle it. */
  sdk: LiveSyncAgentSdk;
  /**
   * CSS selectors whose content is masked before the page leaves the browser.
   * Password fields are always masked.
   */
  maskSelectors?: string;
  /**
   * Advanced: obtains the `LIVE_SYNC_AGENT` connection yourself, for example when a
   * `customChatClient` keeps the participant token on your backend. Return
   * CreateParticipantConnection's `LiveSyncAgent.Meeting`. Defaults to calling the
   * participant service with the chat's participant token.
   */
  createConnection?: () => Promise<LiveSyncAgentMeeting>;
}

/** Event content type: the agent turned a capability on. */
export const capabilityEnabledContentType =
  "application/vnd.amazonaws.connect.event.contact.capability.enabled";
/** Event content type: the agent turned a capability off. */
export const capabilityDisabledContentType =
  "application/vnd.amazonaws.connect.event.contact.capability.disabled";

/**
 * Whether a capability event's body names Live Sync for agents.
 * @param content - the event's `Content`
 * @returns true for `CapabilityType: "LiveSyncAgent"`
 */
export const isLiveSyncAgentCapability = (content: unknown): boolean => {
  try {
    const parsed =
      typeof content === "string" ? JSON.parse(content) : (content ?? {});
    return (
      String(parsed?.CapabilityType ?? "").toLowerCase() === "livesyncagent"
    );
  } catch {
    return false;
  }
};

/** Where Live Sync for agents stands, in the shape the screen-share UI reads. */
export interface LiveSyncAgentState {
  /** Where sharing stands. */
  state: ScreenShareState;
  /** Set when the last start failed. */
  error?: "failed";
}

/** The Live Sync for agents state for a chat handler: one instance, {@link LiveSyncAgent.reset} between chats. */
export interface LiveSyncAgent {
  /** The current state. */
  getState: () => LiveSyncAgentState;
  /** Listens for state changes; returns the unsubscribe function. */
  subscribe: (listener: (state: LiveSyncAgentState) => void) => () => void;
  /** Start sharing this page (call from the customer's consent). */
  start: () => Promise<void>;
  /** Stop sharing; the agent can be offered it again while the capability stays on. */
  stop: () => Promise<void>;
  /** The agent turned Live Sync for agents on or off. */
  setCapability: (enabled: boolean) => void;
  /** The chat ended or was reset; clears the capability and any session. */
  reset: () => void;
}

/**
 * Calls the participant service's CreateParticipantConnection for `LIVE_SYNC_AGENT` with the
 * chat's participant token (bearer auth, no AWS credentials).
 * @param endpoint - the participant service endpoint
 * @param participantToken - the chat's participant token
 * @returns the Chime meeting attendee for Live Sync for agents
 */
export const createLiveSyncAgentConnection = async (
  endpoint: string,
  participantToken: string,
): Promise<LiveSyncAgentMeeting> => {
  const res = await fetch(
    `${endpoint.replace(/\/$/, "")}/participant/connection`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Amz-Bearer": participantToken,
      },
      body: JSON.stringify({ Type: ["LIVE_SYNC_AGENT"] }),
    },
  );
  if (!res.ok) {
    throw new Error(
      `CreateParticipantConnection(LIVE_SYNC_AGENT) returned ${res.status}`,
    );
  }
  const meeting = (await res.json())?.LiveSyncAgent?.Meeting;
  if (meeting == null) {
    throw new Error(
      "No LiveSyncAgent.Meeting: the agent has not enabled Live Sync for agents",
    );
  }
  return meeting as LiveSyncAgentMeeting;
};

/**
 * Reads whether the agent already turned Live Sync for agents on (DescribeContact
 * `CapabilitiesState.LiveSyncAgent`), for a page that reloads or reconnects mid-session.
 * @param endpoint - the participant service endpoint
 * @param connectionToken - the chat's connection token
 * @returns true when Live Sync for agents is enabled for the contact
 */
export const describeLiveSyncAgentEnabled = async (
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
  const state = (await res.json())?.Contact?.CapabilitiesState?.LiveSyncAgent;
  return String(state ?? "").toUpperCase() === "ENABLED";
};

/**
 * Creates the Live Sync for agents state machine for one chat.
 * @param config - the host's Live Sync for agents configuration
 * @param createConnection - the default way to get the LIVE_SYNC_AGENT connection
 * @returns the Live Sync for agents instance
 */
export const createLiveSyncAgent = (
  config: ConnectLiveSyncAgentConfig,
  createConnection: () => Promise<LiveSyncAgentMeeting>,
): LiveSyncAgent => {
  let current: LiveSyncAgentState = { state: "unavailable" };
  let session: LiveSyncAgentSdkSession | null = null;
  let capability = false;
  // Bumped on every teardown so a start that resolves late is discarded.
  let generation = 0;
  const listeners = new Set<(state: LiveSyncAgentState) => void>();

  const set = (next: LiveSyncAgentState): void => {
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
        const next = new config.sdk.DefaultLiveSyncAgentSession({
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
        console.error(
          "[touchpoint] Live Sync for agents failed to start",
          error,
        );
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
