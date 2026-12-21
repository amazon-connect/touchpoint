import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  adaptWebMcpTools,
  type WebMcpModelContext,
  type WebMcpToolDescriptor,
} from "./webmcp";
import type { LiveSyncCustomAction } from "../interface";

const tool = (
  name: string,
  overrides: Partial<WebMcpToolDescriptor> = {},
): WebMcpToolDescriptor => ({
  name,
  description: `Runs ${name}`,
  inputSchema: { type: "object", properties: { value: { type: "string" } } },
  ...overrides,
});

const fakeModelContext = (
  initial: WebMcpToolDescriptor[],
  overrides: {
    getTools?: () => Promise<WebMcpToolDescriptor[]>;
    executeTool?: (
      tool: WebMcpToolDescriptor,
      input?: unknown,
    ) => Promise<unknown>;
  } = {},
) => {
  let tools = initial;
  const listeners = new Set<() => void>();
  const executeTool = vi.fn<
    (tool: WebMcpToolDescriptor, input?: unknown) => Promise<unknown>
  >(overrides.executeTool ?? ((_tool, input) => Promise.resolve({ input })));
  const modelContext: WebMcpModelContext = {
    getTools: overrides.getTools ?? (() => Promise.resolve(tools)),
    executeTool,
    addEventListener: (type, listener) => {
      if (type === "toolchange") listeners.add(listener);
    },
    removeEventListener: (_type, listener) => {
      listeners.delete(listener);
    },
  };
  return {
    modelContext,
    executeTool,
    listenerCount: () => listeners.size,
    setTools: (next: WebMcpToolDescriptor[]) => {
      tools = next;
      listeners.forEach((listener) => {
        listener();
      });
    },
  };
};

/** Lets the adapter's internal promise chain settle. */
const settle = async (): Promise<void> => {
  for (let i = 0; i < 5; i++) {
    await Promise.resolve();
  }
};

describe("adaptWebMcpTools", () => {
  let debugSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    debugSpy = vi.spyOn(console, "debug").mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it("maps WebMCP tools onto Live Sync custom actions", async () => {
    const { modelContext } = fakeModelContext([tool("apply_coupon")]);
    const onActions = vi.fn();

    adaptWebMcpTools(onActions, { modelContext });
    await settle();

    expect(onActions).toHaveBeenCalledTimes(1);
    const [actions] = onActions.mock.calls[0] as [LiveSyncCustomAction[]];
    expect(actions).toHaveLength(1);
    expect(actions[0].action).toBe("apply_coupon");
    expect(actions[0].description).toBe("Runs apply_coupon");
    expect(actions[0].schema).toEqual({
      type: "object",
      properties: { value: { type: "string" } },
    });
  });

  it("does nothing when the page has no WebMCP registry", async () => {
    const onActions = vi.fn();

    const stop = adaptWebMcpTools(onActions, { modelContext: null });
    await settle();

    expect(onActions).not.toHaveBeenCalled();
    expect(debugSpy).toHaveBeenCalled();
    expect(stop).not.toThrow();
  });

  it("runs the tool through executeTool and reports the result", async () => {
    const { modelContext, executeTool } = fakeModelContext([
      tool("apply_coupon"),
    ]);
    const onToolResult = vi.fn();
    const onActions = vi.fn();

    adaptWebMcpTools(onActions, { modelContext, onToolResult });
    await settle();

    const [actions] = onActions.mock.calls[0] as [LiveSyncCustomAction[]];
    actions[0].handler({ value: "SAVE10" });
    await settle();

    expect(executeTool).toHaveBeenCalledWith(
      expect.objectContaining({ name: "apply_coupon" }),
      { value: "SAVE10" },
    );
    expect(onToolResult).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "apply_coupon",
        input: { value: "SAVE10" },
        output: { input: { value: "SAVE10" } },
      }),
    );
  });

  it("dispatches on the registry's current descriptor, not the one read earlier", async () => {
    // What a declarative <form> does when the page re-renders: same tool, new descriptor. A
    // registry keyed on the object rejects the old one — Chrome with NotFoundError — and the
    // definition is unchanged, so nothing makes the adapter re-advertise.
    const first = tool("search_flights");
    const replacement = tool("search_flights");
    const { modelContext, executeTool, setTools } = fakeModelContext([first], {
      executeTool: (candidate, input) =>
        candidate === replacement
          ? Promise.resolve({ input })
          : Promise.reject(
              new Error(
                "The requested tool was not found or is not accessible.",
              ),
            ),
    });
    const onToolResult = vi.fn();
    const onActions = vi.fn();

    adaptWebMcpTools(onActions, { modelContext, onToolResult });
    await settle();

    const [actions] = onActions.mock.calls[0] as [LiveSyncCustomAction[]];
    setTools([replacement]);
    await settle();
    // Identical definitions, so the adapter pushed once and the handler is the original.
    expect(onActions).toHaveBeenCalledTimes(1);

    actions[0].handler({ value: "SEA" });
    await settle();

    expect(executeTool).toHaveBeenCalledWith(replacement, { value: "SEA" });
    expect(onToolResult).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "search_flights",
        output: { input: { value: "SEA" } },
      }),
    );
  });

  it("reports a failing tool instead of throwing", async () => {
    const failure = new Error("seat taken");
    const { modelContext } = fakeModelContext([tool("pick_seat")], {
      executeTool: () => Promise.reject(failure),
    });
    const onToolResult = vi.fn();
    const onActions = vi.fn();

    adaptWebMcpTools(onActions, { modelContext, onToolResult });
    await settle();

    const [actions] = onActions.mock.calls[0] as [LiveSyncCustomAction[]];
    expect(() => actions[0].handler({})).not.toThrow();
    await settle();

    expect(onToolResult).toHaveBeenCalledWith(
      expect.objectContaining({ action: "pick_seat", error: failure }),
    );
  });

  it("skips debugging tools by default and honours a custom filter", async () => {
    const { modelContext } = fakeModelContext([
      tool("inspect_state", { annotations: { debugging: true } }),
      tool("read_cart", { annotations: { readOnlyHint: true } }),
      tool("place_order", { annotations: { consequentialHint: true } }),
    ]);

    const defaults = vi.fn();
    adaptWebMcpTools(defaults, { modelContext });
    await settle();
    expect(
      (defaults.mock.calls[0] as [LiveSyncCustomAction[]])[0].map(
        (action) => action.action,
      ),
    ).toEqual(["read_cart", "place_order"]);

    const readOnly = vi.fn();
    adaptWebMcpTools(readOnly, {
      modelContext,
      filter: (candidate) => candidate.annotations?.readOnlyHint === true,
    });
    await settle();
    expect(
      (readOnly.mock.calls[0] as [LiveSyncCustomAction[]])[0].map(
        (action) => action.action,
      ),
    ).toEqual(["read_cart"]);
  });

  it("renames actions and drops ones that collide", async () => {
    const { modelContext } = fakeModelContext([tool("first"), tool("second")]);
    const onActions = vi.fn();

    adaptWebMcpTools(onActions, {
      modelContext,
      actionName: () => "same_name",
    });
    await settle();

    expect(
      (onActions.mock.calls[0] as [LiveSyncCustomAction[]])[0].map(
        (action) => action.action,
      ),
    ).toEqual(["same_name"]);
  });

  it("re-reads the registry on toolchange, and only pushes real changes", async () => {
    const { modelContext, setTools } = fakeModelContext([tool("one")]);
    const onActions = vi.fn();

    adaptWebMcpTools(onActions, { modelContext });
    await settle();
    expect(onActions).toHaveBeenCalledTimes(1);

    // Same tools: nothing new to advertise.
    setTools([tool("one")]);
    await settle();
    expect(onActions).toHaveBeenCalledTimes(1);

    setTools([tool("one"), tool("two")]);
    await settle();
    expect(onActions).toHaveBeenCalledTimes(2);
    expect(
      (onActions.mock.calls[1] as [LiveSyncCustomAction[]])[0].map(
        (action) => action.action,
      ),
    ).toEqual(["one", "two"]);
  });

  it("stops listening and ignores later changes after teardown", async () => {
    const { modelContext, setTools, listenerCount } = fakeModelContext([
      tool("one"),
    ]);
    const onActions = vi.fn();

    const stop = adaptWebMcpTools(onActions, { modelContext });
    await settle();
    expect(listenerCount()).toBe(1);

    stop();
    expect(listenerCount()).toBe(0);
    setTools([tool("one"), tool("two")]);
    await settle();
    expect(onActions).toHaveBeenCalledTimes(1);
  });

  it("retries a rejected context push, which happens before the contact exists", async () => {
    vi.useFakeTimers();
    const { modelContext } = fakeModelContext([tool("one")]);
    const onActions = vi
      .fn<(actions: LiveSyncCustomAction[]) => Promise<void>>()
      .mockRejectedValueOnce(new Error("Conversation not found"))
      .mockResolvedValue(undefined);

    adaptWebMcpTools(onActions, { modelContext, retryDelays: [1000] });
    await vi.advanceTimersByTimeAsync(0);
    expect(onActions).toHaveBeenCalledTimes(1);

    await vi.advanceTimersByTimeAsync(1000);
    expect(onActions).toHaveBeenCalledTimes(2);
  });

  it("re-pushes when the same tools are read again while a push is being retried", async () => {
    vi.useFakeTimers();
    const { modelContext, setTools } = fakeModelContext([tool("one")]);
    const onActions = vi
      .fn<(actions: LiveSyncCustomAction[]) => Promise<void>>()
      .mockRejectedValueOnce(new Error("Conversation not found"))
      .mockResolvedValue(undefined);

    adaptWebMcpTools(onActions, { modelContext, retryDelays: [1000] });
    await vi.advanceTimersByTimeAsync(0);
    expect(onActions).toHaveBeenCalledTimes(1);

    // A declarative form re-registers the same tool before the retry is due. The pending retry
    // belongs to an older generation and stops, so this sync has to push in its place rather
    // than treating the failed attempt as already advertised.
    setTools([tool("one")]);
    await vi.advanceTimersByTimeAsync(0);
    expect(onActions).toHaveBeenCalledTimes(2);

    // That push landed, so an identical change afterwards is still skipped, and the retry left
    // over from the first attempt does not fire.
    setTools([tool("one")]);
    await vi.advanceTimersByTimeAsync(2000);
    expect(onActions).toHaveBeenCalledTimes(2);
  });

  it("gives up after the configured retries and re-advertises on the next change", async () => {
    const { modelContext, setTools } = fakeModelContext([tool("one")]);
    const onActions = vi
      .fn<(actions: LiveSyncCustomAction[]) => Promise<void>>()
      .mockRejectedValueOnce(new Error("Conversation not found"))
      .mockResolvedValue(undefined);

    adaptWebMcpTools(onActions, { modelContext, retryDelays: [] });
    await settle();
    expect(onActions).toHaveBeenCalledTimes(1);

    // Identical tools would normally be skipped; a failed push must not be sticky.
    setTools([tool("one")]);
    await settle();
    expect(onActions).toHaveBeenCalledTimes(2);
  });

  it("survives a registry that cannot be read", async () => {
    const { modelContext } = fakeModelContext([], {
      getTools: () => Promise.reject(new Error("no permission")),
    });
    const onActions = vi.fn();

    adaptWebMcpTools(onActions, { modelContext });
    await settle();

    expect(onActions).not.toHaveBeenCalled();
    expect(debugSpy).toHaveBeenCalled();
  });
});
