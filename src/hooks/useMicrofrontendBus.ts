import { useRef, useCallback, useEffect } from "react";

// Define the type for actions
interface Action {
  type: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  payload?: any; // Adjust this based on your action payload structure
}

// Origins never end with a slash ("http://localhost:5000"), but URLs often do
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

// Define the MFBus class (message bus for communication with the host)
class MFBus {
  private subscribers: { [key: string]: ((action: Action) => void)[] } = {};

  private hostOrigin: string;

  constructor(hostOrigin: string) {
    this.hostOrigin = normalizeOrigin(hostOrigin);
  }

  setHostOrigin(hostOrigin: string) {
    this.hostOrigin = normalizeOrigin(hostOrigin);
  }

  // Start listening for host messages; returns a function that stops listening
  connect() {
    window.addEventListener("message", this.messageHandler);
    return () => window.removeEventListener("message", this.messageHandler);
  }

  // Message handler for incoming messages (an arrow function, so the same
  // reference can be passed to addEventListener and removeEventListener)
  private messageHandler = (event: MessageEvent) => {
    // Only the host may talk to us: any other window (another tab, a nested
    // iframe, an injected page) could otherwise forge actions such as tokens.
    if (event.origin !== this.hostOrigin || event.source !== window.parent) {
      return;
    }

    const action = parseAction(event.data);
    if (!action) {
      return; // not a bus message (e.g. from a browser extension or dev tools)
    }

    this.subscribers[action.type]?.forEach((subscriber) => {
      subscriber(action);
    });
  };

  // Register the iframe in the host
  registerMeInHost() {
    const action: Action = {
      type: "IFRAME-LOADED",
    };
    window.parent.postMessage(JSON.stringify(action), this.hostOrigin);
  }

  // Send an action to the parent window
  sendToHost(action: Action) {
    window.parent.postMessage(JSON.stringify(action), this.hostOrigin);
  }

  // Subscribe to a specific action type
  subscribe(actionType: string, callback: (action: Action) => void) {
    if (!this.subscribers[actionType]) {
      this.subscribers[actionType] = [];
    }
    this.subscribers[actionType].push(callback);

    // Return a function to unsubscribe
    return () => {
      this.subscribers[actionType] = this.subscribers[actionType].filter((s) => s !== callback);
    };
  }
}

// Create a custom hook for using the bus
export function useMicrofrontendBus(origin: string) {
  const busRef = useRef<MFBus | null>(null);

  // Initialize the bus once when the hook is first used
  if (!busRef.current) {
    busRef.current = new MFBus(origin);
  }
  busRef.current.setHostOrigin(origin);

  // Listen only while mounted: the listener used to be added in the
  // constructor and was never removed, so subscribers kept firing after unmount.
  useEffect(() => busRef.current?.connect(), []);

  // Define the methods to return
  const registerMeInHost = useCallback(() => {
    busRef.current?.registerMeInHost();
  }, []);

  const sendToHost = useCallback((action: Action) => {
    busRef.current?.sendToHost(action);
  }, []);

  const subscribe = useCallback((actionType: string, callback: (action: Action) => void) => {
    return busRef.current?.subscribe(actionType, callback) ?? (() => {});
  }, []);

  // Return an object containing the bus methods
  return {
    registerMeInHost,
    sendToHost,
    subscribe,
  };
}
