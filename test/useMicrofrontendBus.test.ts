import { afterEach, describe, expect, it, vi } from "vitest";
import { renderHook } from "@testing-library/react";
import { useMicrofrontendBus } from "../src";

const HOST = "http://host.test";

function receive(data: unknown, origin = HOST, source: MessageEventSource | null = window.parent) {
  window.dispatchEvent(new MessageEvent("message", { data, origin, source }));
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("useMicrofrontendBus", () => {
  it("registers itself in the host with the host origin", () => {
    const postMessage = vi.spyOn(window.parent, "postMessage").mockImplementation(() => {});
    const { result } = renderHook(() => useMicrofrontendBus(HOST));

    result.current.registerMeInHost();

    expect(postMessage).toHaveBeenCalledWith(JSON.stringify({ type: "IFRAME-LOADED" }), HOST);
  });

  it("sends actions to the host origin", () => {
    const postMessage = vi.spyOn(window.parent, "postMessage").mockImplementation(() => {});
    const { result } = renderHook(() => useMicrofrontendBus(HOST));

    result.current.sendToHost({ type: "CUSTOM", payload: { a: 1 } });

    expect(postMessage).toHaveBeenCalledWith(JSON.stringify({ type: "CUSTOM", payload: { a: 1 } }), HOST);
  });

  it("delivers host actions to subscribers of that type only", () => {
    const { result } = renderHook(() => useMicrofrontendBus(HOST));
    const onToken = vi.fn();
    const onOther = vi.fn();
    result.current.subscribe("TOKEN_CREATED", onToken);
    result.current.subscribe("OTHER", onOther);

    receive(JSON.stringify({ type: "TOKEN_CREATED", payload: { token: "t" } }));

    expect(onToken).toHaveBeenCalledWith({ type: "TOKEN_CREATED", payload: { token: "t" } });
    expect(onOther).not.toHaveBeenCalled();
  });

  it("stops delivering after unsubscribe", () => {
    const { result } = renderHook(() => useMicrofrontendBus(HOST));
    const callback = vi.fn();
    const unsubscribe = result.current.subscribe("PING", callback);

    unsubscribe();
    receive(JSON.stringify({ type: "PING" }));

    expect(callback).not.toHaveBeenCalled();
  });

  it("returns stable function identities across renders", () => {
    const { result, rerender } = renderHook(() => useMicrofrontendBus(HOST));
    const first = result.current;

    rerender();

    expect(result.current.subscribe).toBe(first.subscribe);
    expect(result.current.sendToHost).toBe(first.sendToHost);
  });

  describe("security", () => {
    const token = JSON.stringify({ type: "TOKEN_CREATED", payload: { token: "forged" } });

    it("ignores messages from any origin other than the host", () => {
      const { result } = renderHook(() => useMicrofrontendBus(HOST));
      const callback = vi.fn();
      result.current.subscribe("TOKEN_CREATED", callback);

      receive(token, "http://evil.test");

      expect(callback).not.toHaveBeenCalled();
    });

    it("ignores messages that do not come from the parent window", () => {
      const { result } = renderHook(() => useMicrofrontendBus(HOST));
      const callback = vi.fn();
      result.current.subscribe("TOKEN_CREATED", callback);

      receive(token, HOST, null);

      expect(callback).not.toHaveBeenCalled();
    });

    it("accepts a host origin written with a trailing slash", () => {
      const postMessage = vi.spyOn(window.parent, "postMessage").mockImplementation(() => {});
      const { result } = renderHook(() => useMicrofrontendBus(`${HOST}/`));
      const callback = vi.fn();
      result.current.subscribe("PING", callback);

      receive(JSON.stringify({ type: "PING" }));
      result.current.sendToHost({ type: "PONG" });

      expect(callback).toHaveBeenCalledTimes(1);
      expect(postMessage).toHaveBeenCalledWith(JSON.stringify({ type: "PONG" }), HOST);
    });

    it("silently ignores non-bus messages", () => {
      const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
      renderHook(() => useMicrofrontendBus(HOST));

      receive({ source: "react-devtools" });
      receive("not json");
      receive(JSON.stringify({ no: "type" }));

      expect(consoleError).not.toHaveBeenCalled();
    });
  });
});
