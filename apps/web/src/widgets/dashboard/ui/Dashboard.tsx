"use client";
import { useTranslations } from "next-intl";

import type { ResourceFilters } from "@/shared/api/dashboard/resourceQuery";
import { useResourceSearch } from "@/shared/lib/hooks/useResourceSearch";
import { useSession } from "@/shared/session";

import { visibleSections, type View } from "../model/sections";

import { DashboardCreate } from "./DashboardCreate";
import { DashboardFilters } from "./DashboardFilters";
import { PersonalNavigation } from "./PersonalNavigation";
import { ResourceSection } from "./ResourceSection";
export function Dashboard({
  initial,
  initialPanel,
  view,
}: {
  initial: ResourceFilters;
  initialPanel?: "invitations" | "trash";
  view: View;
}) {
  const { user } = useSession();
  const search = useResourceSearch(initial);
  const t = useTranslations("resources");
  return (
    <main className="flex min-w-0 grow flex-col gap-6">
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-3xl font-semibold tracking-tight">{t(view)}</h1>
        <DashboardCreate workspaceId={search.filters.workspaceId} />
      </div>
      {user && view === "home" && (
        <PersonalNavigation actor={user.id} initialPanel={initialPanel} />
      )}
      <DashboardFilters
        filters={search.filters}
        input={search.input}
        onInput={search.setInput}
        onChange={search.setFilters}
        view={view}
      />
      {visibleSections(view, search.filters.type).map((section) => (
        <ResourceSection
          key={section}
          section={section}
          filters={search.filters}
          full={view !== "home"}
        />
      ))}
    </main>
  );
}
