"use client";
import { FolderOpen, MoreHorizontal } from "lucide-react";
import Link from "next/link";
import { useFormatter, useTranslations } from "next-intl";
import { useState } from "react";

import { ROUTES } from "@/shared/config";
import { AccessRole } from "@/shared/constants";
import { useSession } from "@/shared/session";
import {
  Card,
  DropdownMenu,
  DropdownMenuItem,
  DropdownMenuTrigger,
  Button,
  DropdownMenuContent,
  Badge,
} from "@/shared/ui";

import { BoardCardImage } from "@/entities/board/ui/BoardCardImage";
import { canViewActivity, WorkspaceActivity } from "@/entities/workspace";

import { ChangeBoardAccessModal } from "@/features/change-board-access";
import { ChangeWorkspaceAccessModal } from "@/features/change-workspace-access";
import { DeleteBoardModal } from "@/features/delete-board";
import { DeleteWorkspaceModal } from "@/features/delete-workspace";
import { useDuplicateResource } from "@/features/duplicate-resource/useDuplicateResource";
import { NotebookActionDialog } from "@/features/manage-notebook/NotebookActionDialog";
import { MaterialDialog } from "@/features/material-actions/MaterialDialog";
import { FavoriteMenu } from "@/features/personal-library/FavoriteMenu";
import { RenameBoardModal } from "@/features/rename-board";
import { RenameWorkspaceModal } from "@/features/rename-workspace";

import type { SectionItem } from "../model/sections";

import { NotebookPreview } from "./NotebookPreview";

type Action = "rename" | "share" | "delete";
export function ResourceCard({
  item,
  workspaceName,
}: {
  item: SectionItem;
  workspaceName?: string;
}) {
  const t = useTranslations(),
    format = useFormatter();
  const { user } = useSession();
  const duplicate = useDuplicateResource();
  const canCopy = user && item.kind !== "workspace";
  const [action, setAction] = useState<Action>();
  const [activityOpen, setActivityOpen] = useState(false);
  const activity =
    user &&
    item.kind === "workspace" &&
    canViewActivity(item.value.workspace, user.id);
  const row =
    item.kind === "board"
      ? item.value.board
      : item.kind === "notebook"
        ? item.value.notebook
        : item.value.workspace;
  const href =
    item.kind === "board"
      ? ROUTES.BOARD(row.id)
      : item.kind === "notebook"
        ? ROUTES.NOTEBOOK(row.id)
        : ROUTES.DASHBOARD.WORKSPACE(row.id);
  const canManage =
    AccessRole[item.value.accessRole] >= AccessRole.ADMIN &&
    (item.kind !== "workspace" || item.value.workspace.type !== "personal");
  const [mode, setMode] = useState<"invite" | "move">();
  const owner = user && item.kind !== "workspace" && row.ownerId === user.id;
  const close = () => setAction(undefined);
  return (
    <article className="h-full">
      <Card className="relative h-full gap-0 overflow-hidden p-0 transition-shadow hover:shadow-md focus-within:ring-ring">
        {item.kind === "board" ? (
          <BoardCardImage boardId={row.id} updatedAt={row.updatedAt} />
        ) : item.kind === "workspace" ? (
          <div className="flex aspect-video items-center justify-center bg-muted/60">
            <FolderOpen
              aria-hidden
              className="size-14 stroke-[1.25] text-muted-foreground"
            />
          </div>
        ) : (
          <NotebookPreview titles={item.value.pageTitles} />
        )}
        <Badge
          variant="outline"
          className="pointer-events-none absolute top-3 left-3 rounded-md bg-background/95 text-foreground"
        >
          {t("resources." + item.kind)}
        </Badge>
        <div className="space-y-1.5 border-t px-4 py-3">
          <h3 className="truncate text-base font-medium tracking-tight">
            <Link href={href} className="after:absolute after:inset-0">
              {row.name}
            </Link>
          </h3>
          <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
            {workspaceName && (
              <span className="min-w-0 max-w-full truncate">
                {workspaceName}
              </span>
            )}
            {item.kind === "notebook" && (
              <span>
                {t("resources.pages", { count: item.value.pageCount })}
              </span>
            )}
            <time
              className="whitespace-nowrap"
              dateTime={new Date(row.updatedAt).toISOString()}
            >
              {format.dateTime(new Date(row.updatedAt), {
                dateStyle: "medium",
              })}
            </time>
          </div>
        </div>
        {(canManage || canCopy || activity) && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                size="icon-sm"
                variant="secondary"
                aria-label={t("resources.actions", { name: row.name })}
                className="absolute right-2 top-2 border bg-background/95 text-foreground shadow-xs hover:bg-accent"
              >
                <MoreHorizontal />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {activity && (
                <DropdownMenuItem onSelect={() => setActivityOpen(true)}>
                  {t("workspace.activity.title")}
                </DropdownMenuItem>
              )}
              {user && item.kind !== "workspace" && (
                <FavoriteMenu
                  actor={user.id}
                  target={{ kind: item.kind, resourceId: row.id }}
                />
              )}
              {owner &&
                (["invite", "move"] as const).map((key) => (
                  <DropdownMenuItem key={key} onSelect={() => setMode(key)}>
                    {t("materials." + key)}
                  </DropdownMenuItem>
                ))}
              {canCopy && (
                <DropdownMenuItem
                  disabled={duplicate.isPending}
                  onSelect={() => duplicate.mutate(item)}
                >
                  {t("resources.duplicate")}
                </DropdownMenuItem>
              )}
              {canManage &&
                (["rename", "share", "delete"] as const)
                  .filter((a) => a !== "delete" || row.ownerId === user?.id)
                  .map((a) => (
                    <DropdownMenuItem key={a} onSelect={() => setAction(a)}>
                      {t(a === "share" ? "resources.access" : a)}
                    </DropdownMenuItem>
                  ))}
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </Card>
      {activityOpen && activity && (
        <WorkspaceActivity
          workspace={item.value.workspace}
          actorId={user.id}
          onClose={() => setActivityOpen(false)}
        />
      )}
      {mode && owner && (
        <MaterialDialog
          mode={mode}
          actor={user.id}
          close={() => setMode(undefined)}
          target={{
            kind: item.kind,
            id: row.id,
            workspaceId:
              item.kind === "board"
                ? item.value.board.workspaceId
                : item.value.notebook.workspaceId,
            name: row.name,
          }}
        />
      )}
      {action && item.kind === "notebook" && (
        <NotebookActionDialog
          value={item.value}
          action={action}
          close={close}
        />
      )}
      {action &&
        item.kind === "board" &&
        (action === "rename" ? (
          <RenameBoardModal open board={item.value} onOpenChange={close} />
        ) : action === "share" ? (
          <ChangeBoardAccessModal
            open
            board={item.value}
            onOpenChange={close}
          />
        ) : (
          <DeleteBoardModal open board={item.value} onOpenChange={close} />
        ))}
      {action &&
        item.kind === "workspace" &&
        (action === "rename" ? (
          <RenameWorkspaceModal
            open
            workspace={item.value}
            onOpenChange={close}
          />
        ) : action === "share" ? (
          <ChangeWorkspaceAccessModal
            open
            workspace={item.value}
            onOpenChange={close}
          />
        ) : (
          <DeleteWorkspaceModal
            open
            workspace={item.value}
            onOpenChange={close}
          />
        ))}
    </article>
  );
}
