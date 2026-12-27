"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { useMemo } from "react";

import { ROUTES } from "@/shared/config";
import type { CollaborationAwarenessMap } from "@/shared/lib/collaboration/types";
import { cn, getParsedUsername } from "@/shared/lib/utils";
import {
  AvatarGroup,
  AvatarGroupCount,
  Tooltip,
  TooltipContent,
  TooltipTrigger,
  UserAvatar,
} from "@/shared/ui";

interface ActiveUsersProps<TCursor> {
  awareness: CollaborationAwarenessMap<TCursor>;
  className?: string;
}

export function ActiveUsers<TCursor>({
  awareness,
  className,
}: ActiveUsersProps<TCursor>) {
  const t = useTranslations();
  const guestT = useTranslations("guestNameParts");
  const sortedAwareness = useMemo(
    () =>
      Array.from(awareness.entries()).sort(
        (a, b) => Number(!!b[1].user.image) - Number(!!a[1].user.image),
      ),
    [awareness],
  );

  return (
    <div
      role="group"
      aria-label={t("collaboration.activeUsers")}
      className={cn("", className)}
    >
      <AvatarGroup className="-space-x-4 hover:-space-x-2 *:not-last:transition-[margin]">
        {sortedAwareness.slice(0, 3).map(([clientId, state]) => {
          const isGuest = state.user.id === null;
          const userName = getParsedUsername(state.user.name, isGuest, guestT);

          return (
            <Tooltip key={clientId}>
              <TooltipTrigger>
                {isGuest ? (
                  <UserAvatar
                    className="cursor-default border border-background"
                    fallback={userName}
                  />
                ) : (
                  <Link href={ROUTES.PROFILE(state.user.id!)}>
                    <UserAvatar
                      className="border border-background"
                      status="online"
                      fallback={userName}
                      src={state.user.image}
                    />
                  </Link>
                )}
              </TooltipTrigger>
              <TooltipContent>
                <p>{userName}</p>
              </TooltipContent>
            </Tooltip>
          );
        })}
        {sortedAwareness.length > 3 && (
          <AvatarGroupCount data-size="lg">
            +{sortedAwareness.length - 3}
          </AvatarGroupCount>
        )}
      </AvatarGroup>
    </div>
  );
}
