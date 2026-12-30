"use client";
import { useTranslations } from "next-intl";

import { Button, Switch, Label } from "@/shared/ui";

import { useNotificationSettings } from "../model/notificationQueries";

import { SettingsSection } from "./SettingsSection";

export function NotificationSettings({ actor }: { actor: string }) {
  const t = useTranslations("library");
  const { query, change } = useNotificationSettings(actor);
  return (
    <SettingsSection title={t("notifications")} description={t("description")}>
      {query.isPending && <p role="status">{t("loading")}</p>}
      {query.isError && (
        <Button variant="outline" onClick={() => void query.refetch()}>
          {t("retry")}
        </Button>
      )}
      {query.data && (
        <div className="grid gap-4">
          {(["mentions", "replies"] as const).map((field) => (
            <div
              className="flex items-center justify-between gap-4"
              key={field}
            >
              <Label htmlFor={field}>{t(field)}</Label>
              <Switch
                id={field}
                checked={query.data[field]}
                disabled={change.isPending}
                onCheckedChange={(value) =>
                  change.mutate({ ...query.data!, [field]: value })
                }
              />
            </div>
          ))}
        </div>
      )}
      {change.isError && (
        <p role="alert" className="mt-3 text-sm text-destructive">
          {t("error")}
        </p>
      )}
    </SettingsSection>
  );
}
