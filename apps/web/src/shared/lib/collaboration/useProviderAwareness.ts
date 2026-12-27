"use client";

import type { HocuspocusProvider } from "@hocuspocus/provider";
import { useEffect, useState } from "react";

import { PRESENCE_HEARTBEAT_MS } from "@/shared/constants";

import type {
  CollaborationAwarenessMap,
  CollaborationAwarenessState,
} from "./types";

export const useProviderAwareness = (provider?: HocuspocusProvider | null) => {
  const [states, setStates] = useState<CollaborationAwarenessMap>(new Map());
  const [clientId, setClientId] = useState(0);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!provider?.awareness) return;
    const awareness = provider.awareness;
    const update = () => {
      setStates(
        new Map(
          Array.from(awareness.getStates(), ([id, state]) => [
            id,
            state as CollaborationAwarenessState,
          ]),
        ),
      );
      setClientId(awareness.clientID);
      setNow(Date.now());
    };
    update();
    awareness.on("change", update);
    const heartbeat = setInterval(
      () => setNow(Date.now()),
      PRESENCE_HEARTBEAT_MS,
    );
    return () => {
      awareness.off("change", update);
      clearInterval(heartbeat);
    };
  }, [provider]);

  return { states, clientId, now };
};
