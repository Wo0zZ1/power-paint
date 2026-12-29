import { CalendarDays, Settings } from "lucide-react";
import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";

import { ROUTES } from "@/shared/config";
import { cn } from "@/shared/lib/utils";
import type { PublicUser } from "@/shared/types";
import { Button, ColorSwatch, UserAvatar } from "@/shared/ui";

interface UserProfileProps {
  user: PublicUser;
  viewer: { id: string; email: string } | null;
  className?: string;
}

export async function UserProfile({
  user,
  viewer,
  className,
}: UserProfileProps) {
  const isOwn = viewer?.id === user.id;
  const [t, format] = await Promise.all([
    getTranslations("user_profile"),
    getFormatter(),
  ]);

  return (
    <article
      className={cn(
        "grid grid-cols-[auto_1fr] items-center gap-x-4 gap-y-5 border-b pb-6 sm:grid-cols-[auto_1fr_auto] sm:gap-y-3",
        className,
      )}
    >
      <UserAvatar
        size="default"
        src={user.image}
        fallback={user.name}
        className="size-16 sm:row-span-2 sm:size-24 **:data-[slot=avatar-fallback]:text-2xl"
      />

      <div className="min-w-0 space-y-1">
        <h1 className="text-xl sm:text-2xl font-semibold tracking-tight break-words">
          {user.name}
        </h1>
        {isOwn && (
          <p className="text-sm text-muted-foreground break-all">
            {viewer.email}
          </p>
        )}
      </div>

      {isOwn && (
        <Button
          className="col-span-full row-start-3 w-full sm:col-span-1 sm:col-start-3 sm:row-span-2 sm:row-start-1 sm:w-auto"
          variant="outline"
          data-icon="inline-start"
          asChild
        >
          <Link href={ROUTES.SETTINGS}>
            <Settings />
            {t("edit")}
          </Link>
        </Button>
      )}

      <dl className="col-span-full flex flex-wrap gap-x-6 gap-y-3 text-sm sm:col-start-2 sm:col-end-3">
        <div>
          <dt className="text-xs text-muted-foreground">{t("cursor_color")}</dt>
          <dd className="mt-1 flex items-center gap-2">
            <ColorSwatch
              color={user.preferredColor}
              className="size-4 rounded-full"
            />
            {user.preferredColor}
          </dd>
        </div>

        <div>
          <dt className="text-xs text-muted-foreground">{t("joined")}</dt>
          <dd className="flex items-center gap-2 mt-1">
            <CalendarDays className="size-4 text-muted-foreground" />
            {format.dateTime(new Date(user.created_at), { dateStyle: "long" })}
          </dd>
        </div>
      </dl>
    </article>
  );
}
