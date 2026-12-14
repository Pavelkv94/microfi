# microfi

Two React hooks for talking between a host application and microfrontends embedded in iframes, over `postMessage`.

- **`useHostBus`**: used in the host; registers trusted iframes and broadcasts actions to them.
- **`useMicrofrontendBus`**: used inside an iframe; registers itself in the host, sends actions to it and subscribes to actions from it.

## Installation

```bash
npm install @pavelkv94/microfi
# or
yarn add @pavelkv94/microfi
```

`react` (16.8+) is a peer dependency.

## Messages

Every message is an `Action`:

```ts
import type { Action } from "@pavelkv94/microfi";

// interface Action<P = any> { type: string; payload?: P }
const action: Action<{ token: string }> = { type: "TOKEN_CREATED", payload: { token: "XXX-YYYY" } };
```

`IFRAME-LOADED` is reserved for registration; all other types are yours.

## Host: `useHostBus(originsWhiteList)`

```tsx
import { useEffect, useState } from "react";
import { useHostBus, type Action } from "@pavelkv94/microfi";

const REMOTES = ["http://localhost:5001", "http://localhost:5002"]; // trusted microfrontend origins

export function App() {
  const { sendToRemote } = useHostBus(REMOTES);
  const [dataFromRemote, setDataFromRemote] = useState<string>();

  // Actions sent by microfrontends are handled by your own listener.
  // Registration (IFRAME-LOADED) is handled by the hook.
  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (!REMOTES.includes(event.origin) || typeof event.data !== "string") return;

      const action: Action<{ data: string }> = JSON.parse(event.data);
      if (action.type === "CUSTOM_ACTION") {
        setDataFromRemote(action.payload?.data);
      }
    };

    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, []);

  return (
    <div>
      <p>Data from remote: {dataFromRemote}</p>
      <button onClick={() => sendToRemote({ type: "TOKEN_CREATED", payload: { token: "XXX-YYYY" } })}>
        Send token to all iframes
      </button>
      <iframe src="http://localhost:5001/" title="remote" />
    </div>
  );
}
```

| Returns | Description |
|---|---|
| `sendToRemote(action)` | Sends `action` to every registered iframe, addressed to the origin it registered from |
| `registerIframe(event)` | Registers `event.source` manually (normally not needed) |

The whitelist may change between renders and may contain trailing slashes (`"http://localhost:5001/"`).

## Microfrontend: `useMicrofrontendBus(hostOrigin)`

```tsx
import { useEffect, useState } from "react";
import { useMicrofrontendBus } from "@pavelkv94/microfi";

export function App() {
  const [token, setToken] = useState<string>();
  const { registerMeInHost, sendToHost, subscribe } = useMicrofrontendBus("http://localhost:5000"); // trusted host origin

  useEffect(() => {
    registerMeInHost();

    const unsubscribe = subscribe<{ token: string }>("TOKEN_CREATED", (action) => {
      setToken(action.payload?.token);
    });
    return unsubscribe;
  }, [registerMeInHost, subscribe]);

  return (
    <>
      <p>Token from host: {token}</p>
      <button onClick={() => sendToHost({ type: "CUSTOM_ACTION", payload: { data: "some data" } })}>Notify host</button>
    </>
  );
}
```

| Returns | Description |
|---|---|
| `registerMeInHost()` | Tells the host this iframe is ready (`IFRAME-LOADED`) |
| `sendToHost(action)` | Sends an action to the host origin |
| `subscribe(type, callback)` | Calls `callback` for host actions of `type`; returns an unsubscribe function |

All returned functions keep the same identity between renders, so they are safe in effect dependencies. Listeners are removed when the component unmounts, and React StrictMode is supported.

## Security

- The microfrontend only accepts messages whose `origin` equals `hostOrigin` **and** whose source is `window.parent`.
- The host only registers iframes from whitelisted origins and posts to each iframe's own origin, never `"*"`. If an iframe navigates elsewhere, the browser drops the message.
- Treat payloads as untrusted input anyway: validate them before use.

## Development

```bash
npm run lint
npm run typecheck
npm test
npm run build
```
