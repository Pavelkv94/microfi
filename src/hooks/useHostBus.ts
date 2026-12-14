import { useEffect, useRef, useCallback } from "react";

// Define types for actions
interface Action {
  type: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  payload?: any; // Adjust this as needed based on your action payload structure
}

// Origins never end with a slash ("http://localhost:5001"), but URLs often do
const normalizeOrigin = (origin: string) => origin.replace(/\/+$/, "");

const isTrusted = (whiteList: string[], origin: string) => whiteList.map(normalizeOrigin).includes(normalizeOrigin(origin));

interface RegisteredIframe {
  window: Window;
  origin: string;
}

// Define the HostBus class
class HostBus {
  private originsWhiteList: string[];
  private iframes: RegisteredIframe[] = [];

  constructor(originsWhiteList: string[]) {
    this.originsWhiteList = originsWhiteList;
  }

  // Register an iframe
  registerIframe(event: MessageEvent) {
    const iframe = event.source as Window | null;
    const origin = normalizeOrigin(event.origin);

    if (!iframe || !isTrusted(this.originsWhiteList, origin)) {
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

  // Define the message handler with proper typing
  const messageHandler = useCallback(
    (event: MessageEvent) => {
      if (!isTrusted(originsWhiteList, event.origin)) {
        console.warn("Blocked message from untrusted origin:", event.origin);
        return; // Ignore messages from untrusted origins
      }

      try {
        const action: Action = JSON.parse(event.data);

        switch (action.type) {
          case "IFRAME-LOADED":
            hostBusRef.current?.registerIframe(event); // Register the iframe
            break;
          default:
            console.warn("Unhandled action type:", action.type);
        }
      } catch (error) {
        console.error("Failed to handle message:", error);
      }
    },
    [originsWhiteList]
  );

  useEffect(() => {
    // Add event listener for messages
    window.addEventListener("message", messageHandler);

    // Cleanup listener on component unmount
    return () => {
      window.removeEventListener("message", messageHandler);
    };
  }, [messageHandler]);

  // Expose HostBus methods
  const sendToRemote = (action: Action) => {
    hostBusRef.current?.sendToRemote(action);
  };

  const registerIframe = (event: MessageEvent) => {
    hostBusRef.current?.registerIframe(event);
  };

  return { sendToRemote, registerIframe };
};
