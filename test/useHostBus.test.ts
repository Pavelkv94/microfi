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
    vi.spyOn(console, "log").mockImplementation(() => {});
    const whitelist = [REMOTE];
    const { result } = renderHook(() => useHostBus(whitelist));
    const iframe = fakeIframe();

    loaded(iframe);
    result.current.sendToRemote({ type: "TOKEN_CREATED", payload: { token: "t" } });

    expect(iframe.postMessage).toHaveBeenCalledTimes(1);
    expect(JSON.parse(iframe.postMessage.mock.calls[0][0])).toEqual({ type: "TOKEN_CREATED", payload: { token: "t" } });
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
    vi.spyOn(console, "log").mockImplementation(() => {});
    const whitelist = [REMOTE];
    const { result } = renderHook(() => useHostBus(whitelist));
    const iframe = fakeIframe();

    loaded(iframe);
    loaded(iframe);
    result.current.sendToRemote({ type: "PING" });

    expect(iframe.postMessage).toHaveBeenCalledTimes(1);
  });
});
