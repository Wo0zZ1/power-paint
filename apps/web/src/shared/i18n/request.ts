import { cookies } from "next/headers";
import { getRequestConfig } from "next-intl/server";

import { getMessageFallback, resolveLocale } from "./config";

export default getRequestConfig(async () => {
  const cookieStore = await cookies();
  const locale = resolveLocale(cookieStore.get("locale")?.value);

  return {
    locale,
    messages: (await import(`../../../public/i18n/${locale}.json`)).default,
    getMessageFallback: getMessageFallback,
  };
});
