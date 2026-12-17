import { beforeEach, describe, expect, it, vi } from "vitest";

import type { LiveSyncAgent, LiveSyncAgentSdk } from "./liveSyncAgent";
import { createConnectChatConversation } from "./conversation";

type Handlers = Record<string, (event: any) => void>;

const fakeChatSession = (withCapabilitySubscriptions: boolean) => {
  const handlers: Handlers = {};
  const on = (name: string) => (cb: (event: any) => void) => {
    handlers[name] = cb;
  };
  const session: Record<string, unknown> = {
    onMessage: on("message"),
    onConnectionEstablished: on("established"),
    onConnectionBroken: on("broken"),
    onTyping: on("typing"),
    onDeliveredReceipt: on("delivered"),
    onReadReceipt: on("read"),
    onEnded: on("ended"),
    connect: vi.fn(() => Promise.resolve()),
    getChatDetails: () => ({
      connectionDetails: { connectionToken: "conn-1" },
    }),
  };
  if (withCapabilitySubscriptions) {
    session.onContactCapabilityEnabled = on("capabilityEnabled");
    session.onContactCapabilityDisabled = on("capabilityDisabled");
  }
  return { session, handlers };
};

const sdk: LiveSyncAgentSdk = {
  DefaultLiveSyncAgentSession: class {
    start = () => Promise.resolve();
    startShare = () => undefined;
    stopShare = () => Promise.resolve();
    destroy = () => Promise.resolve();
  },
};

const event = (contentType: string, capability = "LiveSyncAgent") => ({
  data: {
    ContentType: contentType,
    ParticipantRole: "SYSTEM",
    Content: JSON.stringify({ CapabilityType: capability }),
  },
});

const setup = async (withCapabilitySubscriptions = false) => {
  const { session, handlers } = fakeChatSession(withCapabilitySubscriptions);
  const connect = (window as any).connect;
  vi.spyOn(connect.ChatSession, "setGlobalConfig").mockImplementation(
    () => undefined,
  );
  vi.spyOn(connect.ChatSession, "create").mockReturnValue(session);
  const handler = createConnectChatConversation({
    details: {
      contactId: "c-1",
      participantId: "p-1",
      participantToken: "t-1",
    },
    globalConfig: { endpoint: "https://participant.example" },
    liveSyncAgent: { sdk },
  }) as unknown as {
    liveSyncAgent: LiveSyncAgent;
    subscribe: (fn: (responses: unknown[]) => void) => void;
  };
  await vi.waitFor(() => expect(handlers.message).toBeDefined());
  return { handler, handlers };
};

describe("Live Sync for agents on a Connect chat", () => {
  beforeEach(() => vi.restoreAllMocks());

  it("ChatJS 5.x: capability events arrive through onMessage", async () => {
    const { handler, handlers } = await setup();
    let responses: unknown[] = [];
    handler.subscribe((next: unknown[]) => (responses = next));
    handlers.message(
      event(
        "application/vnd.amazonaws.connect.event.contact.capability.enabled",
      ),
    );
    expect(handler.liveSyncAgent.getState().state).toBe("available");
    handlers.message(
      event(
        "application/vnd.amazonaws.connect.event.contact.capability.disabled",
      ),
    );
    expect(handler.liveSyncAgent.getState().state).toBe("unavailable");
    // Capability events are not transcript messages.
    expect(responses).toHaveLength(0);
  });

  it("accepts the event whatever participant role Connect tags it with", async () => {
    const { handler, handlers } = await setup();
    const tagged = event(
      "application/vnd.amazonaws.connect.event.contact.capability.enabled",
    );
    tagged.data.ParticipantRole = "CUSTOMER";
    handlers.message(tagged);
    expect(handler.liveSyncAgent.getState().state).toBe("available");
  });

  it("ignores other capabilities", async () => {
    const { handler, handlers } = await setup();
    handlers.message(
      event(
        "application/vnd.amazonaws.connect.event.contact.capability.enabled",
        "Video",
      ),
    );
    expect(handler.liveSyncAgent.getState().state).toBe("unavailable");
  });

  it("newer ChatJS: dedicated capability subscriptions work too", async () => {
    const { handler, handlers } = await setup(true);
    handlers.capabilityEnabled(event("ignored"));
    expect(handler.liveSyncAgent.getState().state).toBe("available");
    handlers.capabilityDisabled(event("ignored"));
    expect(handler.liveSyncAgent.getState().state).toBe("unavailable");
  });

  it("the chat ending turns Live Sync for agents off", async () => {
    const { handler, handlers } = await setup();
    handlers.message(
      event(
        "application/vnd.amazonaws.connect.event.contact.capability.enabled",
      ),
    );
    handlers.ended({});
    expect(handler.liveSyncAgent.getState().state).toBe("unavailable");
  });

  it("after a reload, picks up Live Sync for agents the agent already turned on", async () => {
    vi.stubGlobal("fetch", () =>
      Promise.resolve(
        new Response(
          JSON.stringify({
            Contact: { CapabilitiesState: { LiveSyncAgent: "ENABLED" } },
          }),
        ),
      ),
    );
    const { handler, handlers } = await setup();
    handlers.established({});
    await vi.waitFor(() =>
      expect(handler.liveSyncAgent.getState().state).toBe("available"),
    );
    vi.unstubAllGlobals();
  });

  it("a failed DescribeContact leaves Live Sync for agents off", async () => {
    vi.stubGlobal("fetch", () =>
      Promise.resolve(new Response("denied", { status: 403 })),
    );
    const { handler, handlers } = await setup();
    handlers.established({});
    await new Promise((r) => setTimeout(r, 10));
    expect(handler.liveSyncAgent.getState().state).toBe("unavailable");
    vi.unstubAllGlobals();
  });
});
