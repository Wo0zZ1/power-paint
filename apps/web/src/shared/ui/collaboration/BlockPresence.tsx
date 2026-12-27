"use client";

import { useTranslations } from "next-intl";

import type { CollaborationAwarenessState } from "@/shared/lib/collaboration/types";
import { getParsedUsername } from "@/shared/lib/utils";
import { UserAvatar } from "@/shared/ui";

interface BlockPresenceProps {
  states: CollaborationAwarenessState[];
  className?: string;
  style?: React.CSSProperties;
}

export function BlockPresence({
  states,
  className,
  style,
}: BlockPresenceProps) {
  const t = useTranslations();
  const guestT = useTranslations("guestNameParts");

  return (
    <div
      role="group"
      aria-label={t("collaboration.editingHere")}
      className={className}
      style={style}
    >
      {states.map(({ user }, index) => {
        const name = getParsedUsername(user.name, user.id === null, guestT);
        return (
          <span
            key={`${user.id ?? "guest"}-${index}`}
            className="inline-flex rounded-full"
            style={{ color: user.color }}
          >
            <UserAvatar
              size="sm"
              className="border-2 border-current bg-background"
              fallback={name}
              src={user.image}
            />
          </span>
        );
      })}
    </div>
  );
}
