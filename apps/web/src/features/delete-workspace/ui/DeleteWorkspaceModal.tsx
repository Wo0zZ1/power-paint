"use client";

import { useTranslations } from "next-intl";
import type { SubmitEvent } from "react";
import { useCallback, useEffect, useState } from "react";

import { cn } from "@/utils";

import {
  Field,
  Input,
  Button,
  Dialog,
  Label,
  FieldGroup,
  DialogClose,
  DialogTitle,
  DialogFooter,
  DialogHeader,
  DialogContent,
  DialogDescription,
  Spinner,
} from "@/shared/ui";

import type { WorkspaceWithAccess } from "@/entities/workspace";
import { useDeleteWorkspaceMutation } from "@/entities/workspace/model/mutations";

interface DeleteWorkspaceModalProps {
  workspace?: WorkspaceWithAccess;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  className?: string;
}

export function DeleteWorkspaceModal({
  workspace: _workspace,
  open,
  onOpenChange,
  className,
}: DeleteWorkspaceModalProps) {
  const t = useTranslations("");

  const deleteWorkspaceMutation = useDeleteWorkspaceMutation();

  const [workspaceName, setWorkspaceName] = useState<string>("");
  const [isMutating, setIsMutating] = useState<boolean>(false);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (open) setWorkspaceName("");
  }, [open, setWorkspaceName]);

  const handleDeleteWorkspace = useCallback(
    (e: SubmitEvent<HTMLFormElement>) => {
      if (!_workspace) return;

      e.preventDefault();

      setIsMutating(true);

      deleteWorkspaceMutation.mutate(_workspace.workspace.id, {
        onSuccess: () => onOpenChange(false),
        onSettled: () => setIsMutating(false),
      });
    },
    [deleteWorkspaceMutation, _workspace, onOpenChange],
  );

  if (!_workspace) return null;

  const { workspace } = _workspace;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className={cn(
          "max-h-[90dvh] gap-3 overflow-y-auto sm:max-w-md",
          className,
        )}
      >
        <form className="flex flex-col gap-3" onSubmit={handleDeleteWorkspace}>
          <DialogHeader className="gap-1">
            <DialogTitle className="font-semibold leading-5">
              {t("workspace.delete.title")}
            </DialogTitle>
            <DialogDescription className="text-sm leading-5">
              {t("workspace.delete.description")}
            </DialogDescription>
          </DialogHeader>

          <FieldGroup className="gap-3">
            <div className="space-y-1">
              <p className="font-medium leading-5 text-destructive">
                {t("workspace.delete.warning")}
              </p>
              <p className="leading-5 text-muted-foreground">
                {t("workspace.delete.warningDescription")}
              </p>
            </div>

            {deleteWorkspaceMutation.isError && (
              <p role="alert" className="text-sm leading-5 text-destructive">
                {t(
                  deleteWorkspaceMutation.error.message ===
                    "WORKSPACE_TRASH_CONFLICT"
                    ? "materials.workspaceBlocked"
                    : "materials.error",
                )}
              </p>
            )}
            <Field className="gap-1.5">
              <Label
                className="cursor-text text-sm font-medium leading-5"
                htmlFor="workspace-name"
              >
                {t("workspace.delete.inputLabel", {
                  workspaceName: workspace.name,
                })}
              </Label>
              <Input
                id="workspace-name"
                name="workspace-name"
                className="border-destructive"
                placeholder={t("workspace.delete.inputPlaceholder")}
                value={workspaceName}
                onChange={(e) => setWorkspaceName(e.target.value)}
              />
            </Field>
          </FieldGroup>

          <DialogFooter className="p-3">
            <DialogClose asChild>
              <Button variant="outline">{t("cancel")}</Button>
            </DialogClose>
            <Button
              disabled={workspaceName !== workspace.name || isMutating}
              className="transition-colors"
              variant="destructive"
              type="submit"
            >
              {isMutating && <Spinner />}
              {isMutating ? t("confirmation") : t("confirm")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
