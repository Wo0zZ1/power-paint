import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";

import { ROUTES } from "@/shared/config";
import { getKnownSession } from "@/shared/session/server";

import { AccountSettingsBlock } from "@/widgets/account-settings";

export const metadata: Metadata = {
  title: "Settings",
  description: "Your profile and appearance settings",
};

export default async function SettingsPage() {
  const [t, session] = await Promise.all([
    getTranslations("settings"),
    getKnownSession(),
  ]);

  if (!session) redirect(ROUTES.SIGNIN);

  return (
    <div className="mx-auto my-8 flex w-full max-w-4xl grow flex-col px-4 sm:px-6">
      <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
        {t("title")}
      </h1>

      <p className="mt-1 mb-6 text-sm text-muted-foreground">
        {t("description")}
      </p>

      <AccountSettingsBlock />
    </div>
  );
}
