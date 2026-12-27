"use server";

import { cookies } from "next/headers";

import { resolveLocale } from "@/shared/i18n";

export async function changeLocaleAction(locale: string) {
  const cookieStore = await cookies();

  cookieStore.set("locale", resolveLocale(locale));
}
