import { LandingFeatures } from "@/widgets/landing/landing-features";

import { LandingCta } from "@/widgets/landing/landing-cta";
import { LandingHero } from "@/widgets/landing/landing-hero";
import { LandingShowcase } from "@/widgets/landing/landing-showcase";
import { ScrollDownButton } from "@/widgets/landing/scroll-down-button";

export default async function Home() {
  return (
    <main className="bg-background">
      <div className="mx-auto flex min-h-[calc(100svh-4.5rem)] max-w-5xl flex-col items-center justify-center px-5 pt-20 pb-5 sm:px-10 sm:pt-24">
        <LandingHero />
        <LandingFeatures />

        <ScrollDownButton />
      </div>

      <LandingShowcase />
      <LandingCta />
    </main>
  );
}
