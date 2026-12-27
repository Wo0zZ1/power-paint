"use client";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";

import { Button, Switch, Label } from "@/shared/ui";

import { preferences, type Preferences } from "../model/preferences";

import { SettingsSection } from "./SettingsSection";

export function NotificationSettings({ actor }: { actor: string }) {
  const t = useTranslations("library");
  const client = useQueryClient();
  const key = ["notification-settings", actor];
  const query = useQuery({
    queryKey: key,
    queryFn: ({ signal }) => preferences(undefined, fetch, signal),
  });
  const change = useMutation({
    mutationFn: (data: Preferences) => preferences(data),
    onSuccess: (data) => {
      client.setQueryData(key, data);
    },
  });
  return (
    <SettingsSection title={t("notifications")} description={t("description")}>
      {query.isPending && <p role="status">{t("loading")}</p>}
      {query.isError && (
        <Button variant="outline" onClick={() => void query.refetch()}>
          {t("retry")}
        </Button>
      )}
      {query.data && (
        <div className="grid gap-5">
          {(["mentions", "replies"] as const).map((field) => (
            <div
              className="flex items-center justify-between gap-4 sm:max-w-sm"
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
