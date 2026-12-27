import { HocuspocusProvider } from "@hocuspocus/provider";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { Doc } from "yjs";

import type { CollaborationUser } from "@/shared/lib/collaboration/types";

import { bindPageContent } from "./offline/pagePersistence";

type Status = "connecting" | "synced" | "disconnected" | "denied";
interface Room {
  pageId: string;
  actorId: string | null;
  provider: HocuspocusProvider;
  status: Status;
}
export function useNotebookProvider(
  pageId: string,
  user?: CollaborationUser,
  canConnect = true,
) {
  const [room, setRoom] = useState<Room | null>(null);
  const activeProvider = useRef<HocuspocusProvider | null>(null);
  const canConnectNow = useEffectEvent(() => canConnect);
  const actorId = user?.id ?? null;
  useEffect(() => {
    const document = new Doc();
    let closed = false;
    let denied = false;
    let mayWrite = false;
    let release: (() => void) | undefined;
    const report = (status: Status) =>
      setRoom((current) =>
        !closed && current?.pageId === pageId && current.actorId === actorId
          ? { ...current, status }
          : current,
      );
    async function connect() {
      const persistence = await bindPageContent(
        pageId,
        actorId,
        document,
      ).catch((error: unknown) => {
        console.error("Notebook offline storage unavailable", error);
        return null;
      });
      if (closed) {
        persistence?.destroy();
        document.destroy();
        return;
      }
      const socketOptions = {
        url:
          process.env.NEXT_PUBLIC_WS_URL ||
          `${location.protocol === "https:" ? "wss:" : "ws:"}//${location.host}/collab`,
        autoConnect: canConnectNow() && navigator.onLine,
      };
      const provider = new HocuspocusProvider({
        ...socketOptions,
        name: `notebook-page:${pageId}`,
        document,
        onConnect: () => {
          if (!denied) report("connecting");
        },
        onAuthenticated: ({ scope }) => {
          denied = false;
          mayWrite = scope === "read-write";
          report("connecting");
        },
        onSynced: ({ state }) => report(state ? "synced" : "connecting"),
        onUnsyncedChanges: ({ number }) => {
          if (!number && mayWrite && !denied && navigator.onLine)
            void persistence?.clearSynced().catch(console.error);
        },
        onDisconnect: () => report(denied ? "denied" : "disconnected"),
        onAuthenticationFailed: () => {
          denied = true;
          report("denied");
        },
      });
      if (user) provider.setAwarenessField("user", user);
      provider.setAwarenessField("activity", null);
      const socket = provider.configuration.websocketProvider;
      const goOffline = () => {
        mayWrite = false;
        socket.disconnect();
        report(denied ? "denied" : "disconnected");
      };
      const goOnline = () => {
        if (!canConnectNow()) {
          socket.disconnect();
          report("disconnected");
          return;
        }
        if (!denied) report("connecting");
        void socket.connect().catch(console.error);
      };
      window.addEventListener("offline", goOffline);
      window.addEventListener("online", goOnline);
      activeProvider.current = provider;
      setRoom({
        pageId,
        actorId,
        provider,
        status:
          navigator.onLine && canConnectNow() ? "connecting" : "disconnected",
      });
      release = () => {
        activeProvider.current = null;
        window.removeEventListener("offline", goOffline);
        window.removeEventListener("online", goOnline);
        provider.destroy();
        persistence?.destroy();
        document.destroy();
      };
    }
    void connect();
    return () => {
      closed = true;
      release?.();
    };
  }, [pageId, actorId, user]);
  useEffect(() => {
    const provider = room?.provider;
    if (!provider || activeProvider.current !== provider) return;
    const socket = provider.configuration.websocketProvider;
    if (!canConnect) {
      socket.disconnect();
      return;
    }
    if (navigator.onLine) void socket.connect().catch(console.error);
  }, [canConnect, room?.provider]);
  if (room?.pageId !== pageId || room.actorId !== actorId) return null;
  return !canConnect && room.status !== "disconnected"
    ? { ...room, status: "disconnected" }
    : room;
}
