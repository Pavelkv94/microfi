import { StrictMode, createElement, type ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { renderHook } from "@testing-library/react";
import { useHostBus, useMicrofrontendBus } from "../src";

const HOST = "http://host.test";
const REMOTE = "http://remote.test";

const strict = ({ children }: { children: ReactNode }) => createElement(StrictMode, null, children);

function fromHost(data: unknown) {
  window.dispatchEvent(new MessageEvent("message", { data: JSON.stringify(data), origin: HOST, source: window.parent }));
}

function iframeLoaded(source: Window, origin = REMOTE) {
  window.dispatchEvent(new MessageEvent("message", { data: JSON.stringify({ type: "IFRAME-LOADED" }), origin, source }));
}

const fakeIframe = () => ({ postMessage: vi.fn() }) as unknown as Window & { postMessage: ReturnType<typeof vi.fn> };

afterEach(() => {
  vi.restoreAllMocks();
});

describe("useMicrofrontendBus lifecycle", () => {
  it("stops listening after unmount", () => {
    const removeListener = vi.spyOn(window, "removeEventListener");
    const { result, unmount } = renderHook(() => useMicrofrontendBus(HOST));
    const callback = vi.fn();
    result.current.subscribe("PING", callback);

    unmount();
    fromHost({ type: "PING" });

    expect(callback).not.toHaveBeenCalled();
    expect(removeListener).toHaveBeenCalledWith("message", expect.any(Function));
  });

  it("delivers each message once under StrictMode", () => {
    const { result } = renderHook(() => useMicrofrontendBus(HOST), { wrapper: strict });
    const callback = vi.fn();
    result.current.subscribe("PING", callback);

    fromHost({ type: "PING" });

    expect(callback).toHaveBeenCalledTimes(1);
  });

  it("follows a changed host origin", () => {
    const { result, rerender } = renderHook(({ origin }) => useMicrofrontendBus(origin), {
      initialProps: { origin: "http://old.test" },
    });
    const callback = vi.fn();
    result.current.subscribe("PING", callback);

    rerender({ origin: HOST });
    fromHost({ type: "PING" });

    expect(callback).toHaveBeenCalledTimes(1);
  });
});

describe("useHostBus lifecycle", () => {
  it("does not re-subscribe when re-rendered with a new array literal", () => {
    const addListener = vi.spyOn(window, "addEventListener");
    const { rerender } = renderHook(() => useHostBus([REMOTE]));
    const subscriptions = addListener.mock.calls.filter(([type]) => type === "message").length;

    rerender();
    rerender();

    expect(addListener.mock.calls.filter(([type]) => type === "message").length).toBe(subscriptions);
  });

  it("uses the latest whitelist", () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const { result, rerender } = renderHook(({ list }) => useHostBus(list), { initialProps: { list: ["http://a.test"] } });
    const iframe = fakeIframe();

    rerender({ list: [REMOTE] });
    iframeLoaded(iframe);
    result.current.sendToRemote({ type: "PING" });

    expect(iframe.postMessage).toHaveBeenCalledWith(JSON.stringify({ type: "PING" }), REMOTE);
  });

  it("returns stable callbacks", () => {
    const { result, rerender } = renderHook(() => useHostBus([REMOTE]));
    const first = result.current;

    rerender();

    expect(result.current.sendToRemote).toBe(first.sendToRemote);
    expect(result.current.registerIframe).toBe(first.registerIframe);
  });

  it("does not log application-specific actions", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    renderHook(() => useHostBus([REMOTE]));

    window.dispatchEvent(new MessageEvent("message", { data: JSON.stringify({ type: "CUSTOM_ACTION" }), origin: REMOTE }));

    expect(warn).not.toHaveBeenCalled();
  });
});
