import { useEffect, useRef, useCallback } from "react";

// Define types for actions
interface Action {
  type: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  payload?: any; // Adjust this as needed based on your action payload structure
}

// Origins never end with a slash ("http://localhost:5001"), but URLs often do
const normalizeOrigin = (origin: string) => origin.replace(/\/+$/, "");

const parseAction = (data: unknown): Action | null => {
  if (typeof data !== "string") {
    return null;
  }
  try {
    const action = JSON.parse(data);
    return action && typeof action.type === "string" ? action : null;
  } catch {
    return null;
  }
};

interface RegisteredIframe {
  window: Window;
  origin: string;
}

// Define the HostBus class
class HostBus {
  private originsWhiteList: string[];
  private iframes: RegisteredIframe[] = [];

  constructor(originsWhiteList: string[]) {
    this.originsWhiteList = originsWhiteList.map(normalizeOrigin);
  }

  setWhiteList(originsWhiteList: string[]) {
    this.originsWhiteList = originsWhiteList.map(normalizeOrigin);
  }

  isTrusted(origin: string) {
    return this.originsWhiteList.includes(normalizeOrigin(origin));
  }

  // Register an iframe
  registerIframe(event: MessageEvent) {
    const iframe = event.source as Window | null;
    const origin = normalizeOrigin(event.origin);

    if (!iframe || !this.isTrusted(origin)) {
      console.warn("Untrusted iframe origin:", origin);
      return;
    }

    const existing = this.iframes.find((registered) => registered.window === iframe);
    if (existing) {
      existing.origin = origin;
    } else {
      this.iframes.push({ window: iframe, origin });
    }
  }

  // Emit action to all registered iframes. Each message is addressed to the
  // origin the iframe registered from, so if an iframe has since navigated to
  // another site the browser drops the message instead of leaking the payload.
  sendToRemote(action: Action) {
    const message = JSON.stringify(action);
    this.iframes.forEach(({ window: iframe, origin }) => {
      iframe.postMessage(message, origin);
    });
  }
}

// Custom hook useHostBus
export const useHostBus = (originsWhiteList: string[]) => {
  const hostBusRef = useRef<HostBus | null>(null); // Ref to hold the HostBus instance

  // Initialize HostBus instance lazily
  if (!hostBusRef.current) {
    hostBusRef.current = new HostBus(originsWhiteList);
  }
  // Keep the whitelist current without re-subscribing: callers usually pass
  // an inline array literal, which is a new object on every render.
  hostBusRef.current.setWhiteList(originsWhiteList);

  useEffect(() => {
    const messageHandler = (event: MessageEvent) => {
      const bus = hostBusRef.current;
      if (!bus || !bus.isTrusted(event.origin)) {
        return; // not one of our microfrontends
      }

      if (parseAction(event.data)?.type === "IFRAME-LOADED") {
        bus.registerIframe(event);
      }
      // other action types are handled by the application's own listener
    };

    window.addEventListener("message", messageHandler);

    return () => {
      window.removeEventListener("message", messageHandler);
    };
  }, []);

  // Expose HostBus methods with stable identities
  const sendToRemote = useCallback((action: Action) => {
    hostBusRef.current?.sendToRemote(action);
  }, []);

  const registerIframe = useCallback((event: MessageEvent) => {
    hostBusRef.current?.registerIframe(event);
  }, []);

  return { sendToRemote, registerIframe };
};
