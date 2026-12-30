"use client";

import { useTranslations } from "next-intl";

import { Label } from "@/shared/ui";

import { useGetOwnProfileQuery } from "@/entities/user";

import { EditProfileForm } from "@/features/edit-profile";
import { LanguageSelect } from "@/features/switch-language";
import { ThemeSwitcher } from "@/features/switch-theme";

import { NotificationSettings } from "./NotificationSettings";
import { SettingsSection } from "./SettingsSection";

export function AccountSettings() {
  const t = useTranslations("settings");
  const { data: profile } = useGetOwnProfileQuery();

  if (!profile) return null;

  return (
    <div className="flex flex-col gap-5">
      <SettingsSection
        title={t("profile.title")}
        description={t("profile.description")}
      >
        <EditProfileForm profile={profile} />
      </SettingsSection>

      <SettingsSection
        title={t("appearance.title")}
        description={t("appearance.description")}
      >
        <div className="grid gap-x-6 gap-y-2 sm:grid-cols-[1fr_auto] sm:items-center sm:gap-y-4 sm:justify-items-end">
          <span className="justify-self-start text-sm font-medium">
            {t("theme")}
          </span>
          <ThemeSwitcher className="w-min" />

          <Label
            className="mt-2 justify-self-start sm:mt-0"
            htmlFor="settings-language"
          >
            {t("language")}
          </Label>
          <LanguageSelect id="settings-language" userId={profile.id} />
        </div>
      </SettingsSection>
      <NotificationSettings actor={profile.id} />
    </div>
  );
}
