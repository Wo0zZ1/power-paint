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
    <article className={cn("border-b pb-6", className)}>
      <div className="flex flex-wrap items-center gap-4">
        <UserAvatar
          size="default"
          src={user.image}
          fallback={user.name}
          className="size-16 sm:size-20 **:data-[slot=avatar-fallback]:text-2xl"
        />

        <div className="min-w-0 flex-1 basis-40">
          <h1 className="text-xl sm:text-2xl font-semibold break-words">
            {user.name}
          </h1>
          {isOwn && (
            <p className="text-sm text-muted-foreground break-all">
              {viewer.email}
            </p>
          )}
        </div>

        {isOwn && (
          <Button className="w-full sm:w-auto" variant="outline" data-icon="inline-start" asChild>
            <Link href={ROUTES.SETTINGS}>
              <Settings />
              {t("edit")}
            </Link>
          </Button>
        )}
      </div>

      <dl className="mt-5 flex flex-wrap gap-x-8 gap-y-3 text-sm sm:pl-24">
        <div>
          <dt className="text-muted-foreground">{t("cursor_color")}</dt>
          <dd className="mt-1 flex items-center gap-2">
            <ColorSwatch
              color={user.preferredColor}
              className="size-4 rounded-full"
            />
            {user.preferredColor}
          </dd>
        </div>

        <div>
          <dt className="text-muted-foreground">{t("joined")}</dt>
          <dd className="flex items-center gap-2 mt-1">
            <CalendarDays className="size-4 text-muted-foreground" />
            {format.dateTime(new Date(user.created_at), { dateStyle: "long" })}
          </dd>
        </div>
      </dl>
    </article>
  );
}
