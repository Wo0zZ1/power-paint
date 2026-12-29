import { CircleAlert } from "lucide-react";
import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

import { Button } from "./button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "./empty";
import { Spinner } from "./spinner";

type Layout = "page" | "list" | "row" | "panel";

interface ContentStateProps {
  layout: Layout;
  icon: ReactNode;
  title: string;
  description?: string;
  children?: ReactNode;
  error?: boolean;
}

export function ContentState({
  layout,
  icon,
  title,
  description,
  children,
  error,
}: ContentStateProps) {
  const page = layout === "page";
  const row = layout === "row";
  return (
    <Empty
      className={cn(
        "col-span-full gap-4",
        page && "grow gap-6 px-6 py-12",
        layout === "list" && "px-4 py-10",
        row &&
          "flex-row flex-wrap justify-start gap-3 bg-muted/45 px-4 py-3 text-left",
        layout === "panel" && "px-3 py-6",
      )}
    >
      <EmptyHeader
        role={error ? "alert" : "status"}
        className={cn(
          "min-w-0 gap-2",
          row && "max-w-none flex-auto basis-48 flex-row gap-3",
        )}
      >
        {icon && (
          <EmptyMedia
            aria-hidden="true"
            className={cn(
              "mb-1 size-14 rounded-2xl bg-muted text-muted-foreground [&_svg]:size-7 [&_svg]:stroke-[1.65]",
              page && "mb-3 size-18 text-foreground [&_svg]:size-10",
              row &&
                "mb-0 size-8 rounded-lg bg-background shadow-xs ring-1 ring-border/60 [&_svg]:size-4",
            )}
          >
            {icon}
          </EmptyMedia>
        )}
        <EmptyTitle
          className={cn(
            "min-w-0 [overflow-wrap:anywhere]",
            page && "text-xl font-semibold sm:text-2xl",
            layout === "list" && "text-base font-normal tracking-normal",
            row && !error && "font-normal text-muted-foreground",
          )}
        >
          {title}
        </EmptyTitle>
        {description && <EmptyDescription>{description}</EmptyDescription>}
      </EmptyHeader>
      {children && (
        <EmptyContent
          className={cn(
            "flex-row flex-wrap justify-center",
            row && "w-auto max-w-none",
          )}
        >
          {children}
        </EmptyContent>
      )}
    </Empty>
  );
}

export function RetryState({
  label,
  onRetry,
  busy,
  ...state
}: Omit<ContentStateProps, "icon" | "children" | "error"> & {
  label: string;
  onRetry: () => void;
  busy?: boolean;
}) {
  return (
    <ContentState
      {...state}
      error
      icon={state.layout === "page" ? null : <CircleAlert />}
    >
      <Button
        type="button"
        disabled={busy}
        onClick={onRetry}
        variant={state.layout === "page" ? "secondary" : "outline"}
        size={state.layout === "page" ? "lg" : "default"}
        aria-busy={busy}
      >
        {label}
      </Button>
    </ContentState>
  );
}

export function LoadingState({ label }: { label: string }) {
  return (
    <div
      role="status"
      aria-label={label}
      className="flex grow items-center justify-center gap-2 py-8 text-sm text-muted-foreground"
    >
      <Spinner role="presentation" aria-hidden="true" aria-label={undefined} />
      {label}
    </div>
  );
}
