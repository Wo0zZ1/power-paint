"use client";

import { useEffect, useRef } from "react";

import { type LibraryRef, updateLibrary } from "../model/library";

export function RecordOpen({ kind, resourceId, actorId }: LibraryRef & { actorId: string }) {
  const last = useRef<string | null>(null);
  useEffect(() => {
    const key = [actorId, kind, resourceId].join(":");
    if (last.current === key) return;
    last.current = key;
    void updateLibrary({ kind, resourceId }, "open").catch(() =>
      console.warn("Cannot record resource visit"),
    );
  }, [actorId, kind, resourceId]);
  return null;
}
