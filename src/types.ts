/**
 * A message exchanged between the host and its microfrontends.
 *
 * `P` types the payload. It defaults to `any` so existing code keeps
 * compiling; pass a concrete type to get checked payloads:
 *
 *   subscribe<{ token: string }>("TOKEN_CREATED", (action) => action.payload?.token);
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export interface Action<P = any> {
  type: string;
  payload?: P;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type ActionHandler<P = any> = (action: Action<P>) => void;
