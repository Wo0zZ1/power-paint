"use client";
import { useInfiniteQuery } from "@tanstack/react-query";
import {
  BookOpen,
  ChevronRight,
  Clock3,
  Folder,
  LayoutDashboard,
  SearchX,
} from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";

import {
  filterParams,
  type ResourceFilters,
} from "@/shared/api/dashboard/resourceQuery";
import {
  ContentState,
  RetryState,
  Button,
  Carousel,
  CarouselContent,
  CarouselItem,
  CarouselNext,
  CarouselPrevious,
  Skeleton,
} from "@/shared/ui";

import { useGetWorkspacesQuery } from "@/entities/workspace";

import { sectionOptions, type Section } from "../model/sections";

import { ResourceCard } from "./ResourceCard";

const sectionIcons = {
  boards: LayoutDashboard,
  notebooks: BookOpen,
  recent: Clock3,
  workspaces: Folder,
};
export function ResourceSection({
  section,
  filters,
  full = false,
}: {
  section: Section;
  filters: ResourceFilters;
  full?: boolean;
}) {
  const t = useTranslations();
  const query = useInfiniteQuery(
    sectionOptions(section, filters, full ? 24 : 9),
  );
  const areas = useGetWorkspacesQuery({ limit: 100 });
  const items = query.data?.pages.flatMap((page) => page.items) ?? [];
  const filtered = !!(filters.q || filters.access || filters.workspaceId);
  const Icon = filtered ? SearchX : sectionIcons[section];
  const cards = items.map((item) => {
    const row =
      item.kind === "board"
        ? item.value.board
        : item.kind === "notebook"
          ? item.value.notebook
          : item.value.workspace;
    const workspace =
      "workspaceId" in row
        ? areas.data?.items.find((w) => w.workspace.id === row.workspaceId)
            ?.workspace.name
        : undefined;
    return (
      <ResourceCard
        key={item.kind + row.id}
        item={item}
        workspaceName={workspace}
      />
    );
  });
  const failure = query.isError && (
    <RetryState
      layout={full && !query.isFetchNextPageError ? "list" : "row"}
      title={t("errors.unknown_error")}
      label={t("errors.unavailable.retry")}
      busy={query.isFetching}
      onRetry={() => {
        if (query.isFetchNextPageError) void query.fetchNextPage();
        else void query.refetch();
      }}
    />
  );
  return (
    <section
      aria-label={t("resources." + section)}
      className={full ? "flex grow flex-col gap-3" : "min-w-0 space-y-3"}
    >
      {!full && (
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold tracking-tight sm:text-xl">
            {t("resources." + section)}
          </h2>
          <Button
            variant="ghost"
            size="sm"
            className="shrink-0 text-muted-foreground"
            asChild
          >
            <Link href={"/dashboard/" + section + "?" + filterParams(filters)}>
              {t("view_all")}
              <ChevronRight />
            </Link>
          </Button>
        </div>
      )}
      {query.isPending ? (
        <div
          aria-label={t("loading")}
          role="status"
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4"
        >
          {[0, 1, 2].map((n) => (
            <Skeleton
              key={n}
              className="aspect-video rounded-xl sm:max-lg:last:hidden"
            />
          ))}
        </div>
      ) : !cards.length || (query.isError && !query.isFetchNextPageError) ? (
        failure || (
          <ContentState
            layout={full ? "list" : "row"}
            icon={<Icon />}
            title={t(
              filtered ? "resources.noResults" : "resources.empty" + section,
            )}
          />
        )
      ) : (
        <>
          {full ? (
            <>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {cards}
              </div>
              {!query.isError && query.hasNextPage && (
                <Button
                  variant="outline"
                  className="self-start"
                  disabled={query.isFetchingNextPage}
                  onClick={() => query.fetchNextPage()}
                >
                  {t("resources.more")}
                </Button>
              )}
            </>
          ) : (
            <Carousel opts={{ align: "start" }}>
              <CarouselContent>
                {cards.map((card) => (
                  <CarouselItem
                    key={card.key}
                    className="basis-[86%] sm:basis-1/2 lg:basis-1/3"
                  >
                    {card}
                  </CarouselItem>
                ))}
              </CarouselContent>
              <CarouselPrevious className="left-1" />
              <CarouselNext className="right-1" />
            </Carousel>
          )}
          {failure}
        </>
      )}
    </section>
  );
}
