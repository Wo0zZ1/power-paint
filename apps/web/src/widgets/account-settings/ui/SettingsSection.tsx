import type { ReactNode } from "react";

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
} from "@/shared/ui/card";

interface SettingsSectionProps {
  title: string;
  description: string;
  children: ReactNode;
  className?: string;
}

export function SettingsSection({
  title,
  description,
  children,
  className,
}: SettingsSectionProps) {
  return (
    <section className={className}>
      <Card className="gap-5 sm:py-6">
        <CardHeader className="sm:px-6">
          <h2 className="text-lg font-semibold leading-tight tracking-tight">
            {title}
          </h2>
          <CardDescription className="leading-snug">
            {description}
          </CardDescription>
        </CardHeader>
        <CardContent className="min-w-0 sm:px-6">{children}</CardContent>
      </Card>
    </section>
  );
}
