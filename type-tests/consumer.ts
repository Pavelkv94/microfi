// Compile-only checks for the public types (run with `npm run typecheck`).
import { useHostBus, useMicrofrontendBus, type Action } from "../src";

declare const hostOrigin: string;

export function Consumer() {
  const { subscribe, sendToHost } = useMicrofrontendBus(hostOrigin);
  const { sendToRemote } = useHostBus(["http://localhost:5001"]);

  // untyped payloads keep working as before
  subscribe("ANY", (action) => action.payload.anything);

  // typed payloads are checked
  subscribe<{ token: string }>("TOKEN_CREATED", (action) => {
    const token: string | undefined = action.payload?.token;
    // @ts-expect-error `user` is not part of the payload type
    void action.payload?.user;
    return token;
  });

  const action: Action<{ token: string }> = { type: "TOKEN_CREATED", payload: { token: "t" } };
  sendToRemote(action);
  sendToHost({ type: "PING" });

  // @ts-expect-error actions need a string type
  sendToHost({ payload: 1 });
}
