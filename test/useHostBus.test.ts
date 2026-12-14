import { describe, expect, it, vi } from "vitest";
import { renderHook } from "@testing-library/react";
import { useHostBus } from "../src";

const REMOTE = "http://remote.test";

function fakeIframe() {
  return { postMessage: vi.fn() } as unknown as Window & { postMessage: ReturnType<typeof vi.fn> };
}

function loaded(source: Window, origin = REMOTE) {
  window.dispatchEvent(new MessageEvent("message", { data: JSON.stringify({ type: "IFRAME-LOADED" }), origin, source }));
}

describe("useHostBus", () => {
  it("registers whitelisted iframes and broadcasts actions to them", () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const whitelist = [REMOTE];
    const { result } = renderHook(() => useHostBus(whitelist));
    const iframe = fakeIframe();

    loaded(iframe);
    result.current.sendToRemote({ type: "TOKEN_CREATED", payload: { token: "t" } });

    expect(iframe.postMessage).toHaveBeenCalledTimes(1);
    expect(JSON.parse(iframe.postMessage.mock.calls[0][0])).toEqual({ type: "TOKEN_CREATED", payload: { token: "t" } });
    expect(iframe.postMessage.mock.calls[0][1]).toBe(REMOTE);
  });

  it("ignores iframes from origins outside the whitelist", () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const whitelist = [REMOTE];
    const { result } = renderHook(() => useHostBus(whitelist));
    const iframe = fakeIframe();

    loaded(iframe, "http://evil.test");
    result.current.sendToRemote({ type: "TOKEN_CREATED" });

    expect(iframe.postMessage).not.toHaveBeenCalled();
  });

  it("registers the same iframe only once", () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const whitelist = [REMOTE];
    const { result } = renderHook(() => useHostBus(whitelist));
    const iframe = fakeIframe();

    loaded(iframe);
    loaded(iframe);
    result.current.sendToRemote({ type: "PING" });

    expect(iframe.postMessage).toHaveBeenCalledTimes(1);
  });

  it("addresses each iframe by its own registered origin", () => {
    const other = "http://other.test";
    const whitelist = [REMOTE, other];
    const { result } = renderHook(() => useHostBus(whitelist));
    const first = fakeIframe();
    const second = fakeIframe();

    loaded(first, REMOTE);
    loaded(second, other);
    result.current.sendToRemote({ type: "PING" });

    expect(first.postMessage).toHaveBeenCalledWith(JSON.stringify({ type: "PING" }), REMOTE);
    expect(second.postMessage).toHaveBeenCalledWith(JSON.stringify({ type: "PING" }), other);
  });

  it("matches whitelist entries written with a trailing slash", () => {
    const whitelist = [`${REMOTE}/`];
    const { result } = renderHook(() => useHostBus(whitelist));
    const iframe = fakeIframe();

    loaded(iframe);
    result.current.sendToRemote({ type: "PING" });

    expect(iframe.postMessage).toHaveBeenCalledWith(JSON.stringify({ type: "PING" }), REMOTE);
  });
});
