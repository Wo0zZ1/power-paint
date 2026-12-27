"use client";

import { useShallow } from "zustand/react/shallow";

import { ActiveUsers as SharedActiveUsers } from "@/shared/ui/collaboration/ActiveUsers";

import { useBoardStore } from "../../model";

interface ActiveUsersProps {
  className?: string;
}

export function ActiveUsers({ className }: ActiveUsersProps) {
  const awareness = useBoardStore(useShallow((s) => s.awareness));

  return <SharedActiveUsers awareness={awareness} className={className} />;
}
