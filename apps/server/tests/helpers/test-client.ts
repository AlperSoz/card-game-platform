import type {
  ClientToServerEvents,
  ServerToClientEvents,
  SessionReadyEvent
} from "@talo/protocol";
import { io, type Socket } from "socket.io-client";

export type TestSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

type EventPayloads = {
  [K in keyof ClientToServerEvents]: ClientToServerEvents[K] extends (
    ack?: (res: infer _R) => void
  ) => void
    ? []
    : ClientToServerEvents[K] extends (
          payload: infer P,
          ack?: (res: infer _R) => void
        ) => void
      ? [P]
      : never;
};

type EventAckResponses = {
  [K in keyof ClientToServerEvents]: ClientToServerEvents[K] extends (
    ack?: (res: infer R) => void
  ) => void
    ? R
    : ClientToServerEvents[K] extends (
          payload: infer _P,
          ack?: (res: infer R) => void
        ) => void
      ? R
      : never;
};

export function waitForEvent<K extends keyof ServerToClientEvents>(
  socket: TestSocket,
  event: K,
  predicate?: (
    payload: Parameters<ServerToClientEvents[K]>[0]
  ) => boolean,
  timeoutMs = 5000
): Promise<Parameters<ServerToClientEvents[K]>[0]> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off(event, listener as never);
      reject(new Error(`Timed out waiting for socket event '${String(event)}'`));
    }, timeoutMs);

    const listener = (payload: Parameters<ServerToClientEvents[K]>[0]) => {
      if (predicate && !predicate(payload)) {
        return;
      }
      clearTimeout(timer);
      socket.off(event, listener as never);
      resolve(payload);
    };

    socket.on(event, listener as never);
  });
}

export async function connectGuestClient(
  baseUrl: string,
  auth: { displayName?: string; token?: string },
  socketsToTrack?: TestSocket[]
): Promise<{ socket: TestSocket; ready: SessionReadyEvent }> {
  const socket: TestSocket = io(baseUrl, {
    auth,
    transports: ["websocket"],
    reconnection: false
  });
  if (socketsToTrack) {
    socketsToTrack.push(socket);
  }

  const readyPromise = waitForEvent(socket, "session:ready");
  await new Promise<void>((resolve, reject) => {
    const onConnect = () => {
      socket.off("connect_error", onError);
      resolve();
    };
    const onError = (err: Error) => {
      socket.off("connect", onConnect);
      reject(err);
    };
    socket.once("connect", onConnect);
    socket.once("connect_error", onError);
  });

  const ready = await readyPromise;
  return { socket, ready };
}

export async function emitAck<E extends keyof ClientToServerEvents>(
  socket: TestSocket,
  event: E,
  ...args: EventPayloads[E]
): Promise<EventAckResponses[E]> {
  return new Promise((resolve) => {
    const callback = (res: unknown) => {
      resolve(res as EventAckResponses[E]);
    };
    (socket.emit as (...a: unknown[]) => void)(event, ...args, callback);
  });
}
