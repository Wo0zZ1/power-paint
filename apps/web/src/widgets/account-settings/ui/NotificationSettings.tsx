"use client";

import {
  notificationChannels,
  type NotificationChannel,
  type NotificationPreferences,
} from "@power-paint/contracts";
import { useTranslations } from "next-intl";
import { Fragment } from "react";

import { Button, Switch } from "@/shared/ui";

import { useNotificationSettings } from "../model/notificationQueries";

import { SettingsSection } from "./SettingsSection";

type Delivery = keyof NotificationPreferences["mentions"];
const deliveries = ["inApp", "email"] as const;

export function NotificationSettings({ actor }: { actor: string }) {
  const t = useTranslations("library");
  const { query, change } = useNotificationSettings(actor);

  const handleChange = (
    field: NotificationChannel,
    delivery: Delivery,
    value: boolean,
  ) => {
    if (!query.data) return;
    change.mutate({
      ...query.data,
      [field]: { ...query.data[field], [delivery]: value },
    });
  };
  const handleRetry = () => {
    if (change.variables) change.mutate(change.variables);
  };

  return (
    <SettingsSection title={t("notifications")} description={t("description")}>
      {query.isPending && <p role="status">{t("loading")}</p>}
      {query.isError && (
        <Button variant="outline" onClick={() => void query.refetch()}>
          {t("retry")}
        </Button>
      )}
      {query.data && (
        <>
          <p className="mb-5 text-sm leading-snug text-muted-foreground">
            {t("securityNote")}
          </p>
          <div className="grid grid-cols-[minmax(0,1fr)_3.5rem_3.5rem] items-center gap-x-2 gap-y-4 sm:grid-cols-[minmax(0,1fr)_5rem_5rem]">
            <span />
            {deliveries.map((delivery) => (
              <span
                id={`notification-${delivery}`}
                className="text-center text-xs leading-tight text-muted-foreground"
                key={delivery}
              >
                {t(delivery)}
              </span>
            ))}
            {notificationChannels.map((field) => (
              <Fragment key={field}>
                <span
                  id={`notification-${field}`}
                  className="text-sm font-medium leading-snug"
                >
                  {t(`channels.${field}`)}
                </span>
                {deliveries.map((delivery) => (
                  <Switch
                    aria-labelledby={`notification-${field} notification-${delivery}`}
                    checked={query.data[field][delivery]}
                    className="justify-self-center"
                    disabled={change.isPending}
                    key={delivery}
                    onCheckedChange={(value) =>
                      handleChange(field, delivery, value)
                    }
                  />
                ))}
              </Fragment>
            ))}
          </div>
        </>
      )}
      {change.isError && (
        <div
          role="alert"
          className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm text-destructive"
        >
          <span>{t("error")}</span>
          <Button
            variant="outline"
            size="sm"
            disabled={change.isPending}
            onClick={handleRetry}
          >
            {t("saveRetry")}
          </Button>
        </div>
      )}
    </SettingsSection>
  );
}
