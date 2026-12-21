/**
 * WebMCP adapter. Pages that already declare tools through the
 * [WebMCP](https://developer.chrome.com/docs/ai/webmcp) API — imperatively with
 * `document.modelContext.registerTool`, or declaratively with `toolname` /
 * `tooldescription` attributes on a `<form>` — can hand those same tools to Live Sync
 * instead of declaring them a second time as custom actions.
 *
 * Both WebMCP APIs register into one registry, so reading it covers imperative and
 * declarative tools alike, and invocations are dispatched back through `executeTool` so
 * declarative forms keep the browser's own pre-fill and submit behaviour.
 */

import { equals } from "ramda";

import type { LiveSyncCustomAction } from "../interface";
import { debug } from "./debug";

/**
 * Hints a WebMCP tool carries about what calling it does. All are optional and default
 * to `false`.
 * @category Live Sync
 */
export interface WebMcpToolAnnotations {
  /** The tool only reads state and has no side effects. */
  readOnlyHint?: boolean;
  /** Calling the tool is significant or hard to reverse, so it warrants confirmation. */
  consequentialHint?: boolean;
  /** The tool returns content the page does not control, such as user-generated text. */
  untrustedContentHint?: boolean;
  /**
   * The tool exists for developer tooling, so general-purpose agents are expected to
   * skip it. {@link adaptWebMcpTools} skips these by default.
   */
  debugging?: boolean;
}

/**
 * A WebMCP tool as the browser reports it. Only the fields the adapter reads are
 * described here; the browser may include more.
 * @category Live Sync
 */
export interface WebMcpToolDescriptor {
  /** Tool name, unique within the page. Becomes the Live Sync action name. */
  name: string;
  /**
   * What the tool does and when to call it. Live Sync only advertises actions that have
   * a description, so a tool without one is registered for dispatch but not offered to
   * the assistant.
   */
  description?: string;
  /** JSON Schema for the tool's input. Becomes the Live Sync action schema. */
  inputSchema?: any;
  /** JSON Schema for the tool's output, when the page declares one. */
  outputSchema?: any;
  /** Hints about the effect of calling the tool. */
  annotations?: WebMcpToolAnnotations;
  /** Origin that registered the tool. */
  origin?: string;
  /** Which WebMCP API the tool came from. */
  source?: string;
}

/**
 * The part of the WebMCP registry the adapter uses — `document.modelContext` in Chrome.
 * Declared structurally so the adapter compiles without WebMCP type definitions, and so
 * a polyfill or a test double can be passed in through
 * {@link WebMcpAdapterOptions.modelContext}.
 * @category Live Sync
 */
export interface WebMcpModelContext {
  /** Lists the tools currently registered on the page. */
  getTools: () => Promise<WebMcpToolDescriptor[]> | WebMcpToolDescriptor[];
  /**
   * Runs one of the tools {@link WebMcpModelContext.getTools} returned, passing the
   * input the assistant produced. The result is awaited, so returning a promise and
   * returning a value both work.
   */
  executeTool: (tool: WebMcpToolDescriptor, input?: unknown) => unknown;
  /** Subscribes to registry events; the adapter listens for `toolchange`. */
  addEventListener: (type: string, listener: () => void) => void;
  /** Removes a listener added with {@link WebMcpModelContext.addEventListener}. */
  removeEventListener: (type: string, listener: () => void) => void;
}

/**
 * The outcome of an adapted WebMCP tool call. Live Sync actions have no return channel,
 * so the result is reported here rather than sent to the assistant — see
 * {@link WebMcpAdapterOptions.onToolResult}.
 * @category Live Sync
 */
export interface WebMcpToolResult {
  /** The Live Sync action name the assistant invoked. */
  action: string;
  /** The WebMCP tool that ran. */
  tool: WebMcpToolDescriptor;
  /** The input the assistant produced, after Live Sync validated it against the schema. */
  input: unknown;
  /**
   * What the tool returned, when it succeeded. `executeTool` resolves with the JSON
   * serialization of the return value, so this is normally a string to be parsed.
   */
  output?: unknown;
  /** Why the tool failed, when it did. */
  error?: unknown;
}

/**
 * Options for exposing WebMCP tools to Live Sync as custom actions.
 * @category Live Sync
 */
export interface WebMcpAdapterOptions {
  /**
   * Chooses which tools to expose to the assistant. Defaults to every tool that is not
   * annotated `debugging`.
   *
   * Select by name, e.g. `` (tool) => ["search_flights", "list_flights"].includes(tool.name) ``
   * for an allowlist or `` (tool) => tool.name !== "book_flight" `` to name the exceptions,
   * or by annotation, e.g. `` (tool) => tool.annotations?.readOnlyHint === true `` to adapt
   * read-only tools only.
   */
  filter?: (tool: WebMcpToolDescriptor) => boolean;
  /**
   * Maps a tool to the Live Sync action name the assistant uses. Defaults to the tool's
   * own name. Useful to namespace adapted tools, e.g. `` (tool) => `webmcp_${tool.name}` ``.
   * Tools that map to a name already taken are skipped.
   */
  actionName?: (tool: WebMcpToolDescriptor) => string;
  /**
   * Called after each adapted tool call with what the tool returned or threw. Live Sync
   * actions return nothing to the assistant, so use this to decide what it should learn
   * next — typically pushing a fresh `scopes` / `fields` context, or rendering the
   * result on the page.
   */
  onToolResult?: (result: WebMcpToolResult) => void;
  /**
   * The WebMCP registry to read. Defaults to `document.modelContext`, falling back to
   * `navigator.modelContext`. When neither exists the adapter does nothing.
   */
  modelContext?: WebMcpModelContext | null;
  /**
   * Delays, in milliseconds, between attempts to advertise the adapted tools. A context
   * push fails until Amazon Connect has handed the contact to the application, so the
   * adapter retries. Defaults to `[1000, 2000, 4000]`; pass `[]` to disable retries.
   */
  retryDelays?: number[];
}

/** Tools meant for developer tooling are not offered to the assistant. */
const defaultFilter = (tool: WebMcpToolDescriptor): boolean =>
  tool.annotations?.debugging !== true;

const defaultRetryDelays = [1000, 2000, 4000];

/** `document.modelContext`, or the `navigator` spelling earlier drafts and polyfills use. */
const resolveModelContext = (): WebMcpModelContext | null => {
  const candidates: unknown[] = [
    (document as unknown as { modelContext?: unknown }).modelContext,
    (navigator as unknown as { modelContext?: unknown }).modelContext,
  ];
  for (const candidate of candidates) {
    const registry = candidate as Partial<WebMcpModelContext> | undefined;
    if (
      typeof registry?.getTools === "function" &&
      typeof registry.executeTool === "function" &&
      typeof registry.addEventListener === "function"
    ) {
      return registry as WebMcpModelContext;
    }
  }
  return null;
};

/**
 * Exposes the page's WebMCP tools to Live Sync as custom actions, keeping them in step
 * with the registry: the adapter reads the tools once, re-reads them on every
 * `toolchange`, and calls `onActions` whenever the resulting action list changes.
 *
 * Experimental, and named so in the configuration: WebMCP is behind an origin trial and its API
 * is still moving, so this adapter is outside the SDK's compatibility promise and may change or
 * be withdrawn in a minor release.
 *
 * Usually there is no need to call this directly — set `liveSync.experimentalWebMcp` in the
 * Touchpoint configuration and Touchpoint wires it up, merging adapted tools with any
 * actions the page declares itself. Call it directly to drive `sendContext` yourself.
 * @example
 * ```javascript
 * import { adaptWebMcpTools } from "@amazon-connect-touchpoint/web";
 *
 * const stop = adaptWebMcpTools((actions) => touchpoint.sendContext({ actions }), {
 *   filter: (tool) => tool.annotations?.consequentialHint !== true,
 *   onToolResult: ({ action, output }) => {
 *     console.log(`${action} returned`, output);
 *   },
 * });
 * ```
 * @param onActions - Called with the full list of adapted actions, handlers included.
 *   May return a promise; if it rejects, the adapter retries per
 *   {@link WebMcpAdapterOptions.retryDelays}.
 * @param options - How to select, name and report on the adapted tools.
 * @returns A teardown function that stops listening and cancels pending retries.
 * @category Live Sync
 */
export const adaptWebMcpTools = (
  onActions: (actions: LiveSyncCustomAction[]) => void | Promise<void>,
  options: WebMcpAdapterOptions = {},
): (() => void) => {
  const modelContext = options.modelContext ?? resolveModelContext();
  if (modelContext == null) {
    debug(
      "No WebMCP registry found on this page, so no WebMCP tools are exposed to Live Sync. In Chrome this needs the WebMCP origin trial, or chrome://flags/#enable-webmcp-testing for local development; elsewhere, install a WebMCP polyfill before creating Touchpoint.",
    );
    return () => {};
  }

  const filter = options.filter ?? defaultFilter;
  const toActionName = options.actionName ?? ((tool) => tool.name);
  const retryDelays = options.retryDelays ?? defaultRetryDelays;

  let stopped = false;
  // Bumped on every sync so a slow `getTools` or a pending retry from an earlier
  // registry state cannot overwrite a newer one.
  let generation = 0;
  // The definitions Live Sync has accepted, so an unchanged tool set is not pushed twice.
  let advertised: Array<Omit<LiveSyncCustomAction, "handler">> | null = null;
  const retries = new Set<ReturnType<typeof setTimeout>>();

  /**
   * The descriptor to dispatch on, looked up afresh. A page may replace a tool with an identical
   * one — a declarative `<form>` that re-renders unregisters its descriptor and registers a new
   * one — and the registry then rejects the descriptor read earlier, in Chrome with
   * `NotFoundError: The requested tool was not found or is not accessible`. The action definition
   * is unchanged, so nothing prompts a re-advertise and the adapter would keep handing over a dead
   * handle for the life of the conversation. Falls back to the captured descriptor, which is what
   * a registry keyed on the object itself needs.
   */
  const liveDescriptor = async (
    tool: WebMcpToolDescriptor,
  ): Promise<WebMcpToolDescriptor> => {
    try {
      const tools = await modelContext.getTools();
      return tools.find((candidate) => candidate.name === tool.name) ?? tool;
    } catch (error) {
      debug("Could not re-read the WebMCP tools before dispatch", error);
      return tool;
    }
  };

  const toAction = (
    tool: WebMcpToolDescriptor,
    action: string,
  ): LiveSyncCustomAction => ({
    action,
    description: tool.description,
    schema: tool.inputSchema,
    handler: (value: unknown) => {
      void (async () => {
        const target = await liveDescriptor(tool);
        try {
          const output = await modelContext.executeTool(target, value);
          debug("WebMCP tool ran", { action, input: value, output });
          options.onToolResult?.({
            action,
            tool: target,
            input: value,
            output,
          });
        } catch (error) {
          debug("WebMCP tool failed", { action, input: value, error });
          options.onToolResult?.({ action, tool: target, input: value, error });
        }
      })();
    },
  });

  const advertise = (
    actions: LiveSyncCustomAction[],
    definitions: Array<Omit<LiveSyncCustomAction, "handler">>,
    mine: number,
    attempt: number,
  ): void => {
    void Promise.resolve()
      .then(() => onActions(actions))
      .then(() => {
        if (stopped || mine !== generation) {
          return;
        }
        // Only a push that landed counts as advertised. Recording it up front would let a sync
        // that reads the same tools mid-retry — a declarative form re-registering, say — skip
        // itself as a duplicate, while its newer generation has already stopped the retry.
        advertised = definitions;
        debug("WebMCP tools exposed to Live Sync", definitions);
      })
      .catch((error) => {
        if (stopped || mine !== generation) {
          return;
        }
        const delay: number | undefined = retryDelays[attempt];
        if (delay == null) {
          debug("Could not advertise WebMCP tools to Live Sync", error);
          return;
        }
        const retry = setTimeout(() => {
          retries.delete(retry);
          if (stopped || mine !== generation) {
            return;
          }
          advertise(actions, definitions, mine, attempt + 1);
        }, delay);
        retries.add(retry);
      });
  };

  const sync = (): void => {
    const mine = ++generation;
    void (async () => {
      let tools: WebMcpToolDescriptor[];
      try {
        tools = Array.from(await modelContext.getTools());
      } catch (error) {
        debug("Could not read the WebMCP tools on this page", error);
        return;
      }
      if (stopped || mine !== generation) {
        return;
      }

      const actions: LiveSyncCustomAction[] = [];
      const names = new Set<string>();
      for (const tool of tools.filter(filter)) {
        const action = toActionName(tool);
        if (names.has(action)) {
          debug(
            "Two WebMCP tools map to the %o Live Sync action; keeping the first.",
            action,
          );
          continue;
        }
        if (tool.description == null) {
          debug(
            "The %o WebMCP tool has no description, so Live Sync will not offer it to the assistant.",
            action,
          );
        }
        names.add(action);
        actions.push(toAction(tool, action));
      }

      // Handlers are new objects on every sync, so compare the definitions alone.
      const definitions = actions.map(
        ({ handler: _handler, ...definition }) => definition,
      );
      if (advertised != null && equals(advertised, definitions)) {
        return;
      }
      advertise(actions, definitions, mine, 0);
    })();
  };

  modelContext.addEventListener("toolchange", sync);
  sync();

  return () => {
    stopped = true;
    modelContext.removeEventListener("toolchange", sync);
    retries.forEach((retry) => {
      clearTimeout(retry);
    });
    retries.clear();
  };
};
