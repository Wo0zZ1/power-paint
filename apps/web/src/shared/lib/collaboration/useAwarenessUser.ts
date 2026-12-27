"use client";

import { useMemo, useState } from "react";

import {
  generateRandomHslColor,
  generateRandomUsername,
} from "@/shared/lib/utils";
import { useSession } from "@/shared/session";

import type { CollaborationUser } from "./types";

export const useAwarenessUser = (): CollaborationUser => {
  const { user } = useSession();
  const [guest] = useState(() => ({
    name: generateRandomUsername(),
    color: generateRandomHslColor(),
  }));

  return useMemo(
    () => ({
      name: user ? [user.name] : guest.name,
      image: user?.image ?? null,
      color: user?.preferredColor ?? guest.color,
      id: user?.id ?? null,
    }),
    [guest, user],
  );
};
