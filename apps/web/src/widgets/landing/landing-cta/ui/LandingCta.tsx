import { RocketIcon, Star } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";

import { ROUTES } from "@/shared/config";
import { Button } from "@/shared/ui/button";

export function LandingCta() {
  const t = useTranslations("Landing.CTA");

  return (
    <section className="relative min-h-[75svh] py-28 bg-background flex flex-col items-center justify-center px-4">
      <div className="w-full max-w-xl text-center">
        <h2 className="text-4xl md:text-6xl font-bold tracking-tighter mb-6">
          {t("ready_title")}
        </h2>
        <p className="text-base sm:text-lg text-muted-foreground mb-8 text-balance">
          {t("ready_desc")}
        </p>
        <Button
          asChild
          variant="default"
          size="lg"
          className="rounded-full h-12 px-8 text-base"
        >
          <Link href={ROUTES.DASHBOARD.ROOT}>{t("start_free")}</Link>
        </Button>
      </div>

      <div className="absolute inset-0 hidden sm:block pointer-events-none">
        <Star className="size-12 text-foreground rotate-12 absolute top-[12%] left-[12%]" />
        <Star className="size-12 text-foreground rotate-6 absolute bottom-[16%] right-[12%]" />
        <Star className="size-12 text-foreground -rotate-18 absolute bottom-[10%] left-1/4" />

        <RocketIcon className="size-16 absolute top-[8%] right-[14%] text-foreground" />
      </div>
    </section>
  );
}
