import { Crown } from "lucide-react";
import * as motion from "motion/react-client";
import Link from "next/link";
import { useTranslations } from "next-intl";

import { ROUTES } from "@/shared/config";
import { Button } from "@/shared/ui/button";

export function LandingHero() {
  const t = useTranslations("Landing.Hero");

  return (
    <motion.section
      initial={{ opacity: 0, y: 16, filter: "blur(10px)" }}
      whileInView={{ opacity: 1, y: 0, filter: "blur(0px)" }}
      viewport={{ once: true, amount: 0.5 }}
      transition={{ duration: 0.55, type: "spring", bounce: 0.2 }}
      className="relative flex w-full max-w-3xl flex-col items-center px-4 pt-14 pb-8 sm:px-10 sm:pt-20 sm:pb-12"
    >
      <h1 className="relative text-[clamp(2rem,11.5vw,6rem)] leading-none font-bold mb-5 text-center tracking-tighter">
        {t("title")}
        <span className="text-red-500 dark:invert">.</span>
        <Crown
          aria-hidden
          className="pointer-events-none absolute top-0 left-0 size-[0.86em] -translate-x-1/2 -translate-y-2/3 -rotate-30 fill-yellow-400 text-yellow-300"
        />
      </h1>
      <p className="max-w-xl text-base leading-relaxed md:text-xl text-muted-foreground mb-8 text-center text-balance">
        {t("description")}
      </p>
      <div className="flex">
        <Button
          asChild
          variant="default"
          size="lg"
          className="rounded-full h-12 px-8 text-base"
        >
          <Link href={ROUTES.DASHBOARD.ROOT}>{t("start_free")}</Link>
        </Button>
      </div>

      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.4 }}
        aria-hidden
        className="absolute inset-0 border border-dashed border-blue-500 pointer-events-none"
      >
        <div className="absolute -translate-x-1/2 -translate-y-full h-10 border-l border-blue-500 border-dashed top-0 left-1/2" />
        <div className="absolute -translate-x-1/2 -translate-y-1/2 w-3 h-3 border-2 border-blue-500 rounded-full bg-background -top-10 left-1/2" />

        <div className="absolute translate-x-1/2 -translate-y-1/2 w-3 h-3 border-2 border-blue-500 rounded-full bg-background top-0 right-0" />
        <div className="absolute -translate-x-1/2 -translate-y-1/2 w-3 h-3 border-2 border-blue-500 rounded-full bg-background top-0 left-0" />
        <div className="absolute -translate-x-1/2 translate-y-1/2 w-3 h-3 border-2 border-blue-500 rounded-full bg-background bottom-0 left-0" />
        <div className="absolute translate-x-1/2 translate-y-1/2 w-3 h-3 border-2 border-blue-500 rounded-full bg-background bottom-0 right-0" />
      </motion.div>
    </motion.section>
  );
}
