"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import type { Workspace } from "@power-paint/db";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useCallback, useEffect } from "react";
import { useForm } from "react-hook-form";

import { cn } from "@/utils";

import { ROUTES } from "@/shared/config";
import { useOnlineStatus } from "@/shared/lib/hooks";
import {
  Button,
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Field,
  FieldGroup,
  FieldLabel,
  Input,
  Spinner,
} from "@/shared/ui";

import type { CreateNotebookData } from "@/entities/notebook";
import {
  createNotebookSchema,
  useCreateNotebookMutation,
} from "@/entities/notebook";

const createNotebookFormSchema = createNotebookSchema.pick({ name: true });

type CreateNotebookFormData = Pick<CreateNotebookData, "name">;

interface CreateNotebookModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  workspace: Workspace;
  className?: string;
}

export function CreateNotebookModal({
  open,
  onOpenChange,
  workspace,
  className,
}: CreateNotebookModalProps) {
  const t = useTranslations();
  const router = useRouter();
  const online = useOnlineStatus();
  const createNotebookMutation = useCreateNotebookMutation();

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isValid, isSubmitting },
  } = useForm({
    mode: "onChange",
    defaultValues: {
      name: "",
    },
    resolver: zodResolver(createNotebookFormSchema),
    disabled: createNotebookMutation.isPending,
  });

  useEffect(() => {
    if (open) reset({ name: "" });
  }, [open, reset]);

  const handleCreateNotebook = useCallback(
    async (data: CreateNotebookFormData) => {
      const { notebook } = await createNotebookMutation.mutateAsync({
        ...data,
        workspaceId: workspace.id,
      });
      router.push(ROUTES.NOTEBOOK(notebook.id));
      onOpenChange(false);
    },
    [createNotebookMutation, onOpenChange, router, workspace.id],
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className={cn("sm:max-w-sm", className)}>
        <form
          className="flex flex-col gap-4"
          onSubmit={handleSubmit(handleCreateNotebook)}
        >
          <DialogHeader>
            <DialogTitle>{t("notebook.create.title")}</DialogTitle>
            <DialogDescription>
              {t("notebook.create.description")}
            </DialogDescription>
          </DialogHeader>

          <FieldGroup>
            <Field>
              <FieldLabel htmlFor="notebook-name">
                {t("notebook.create.nameInputLabel")}
              </FieldLabel>
              <Input
                autoComplete="off"
                placeholder={t("notebook.create.nameInputPlaceholder")}
                aria-invalid={!!errors.name}
                id="notebook-name"
                {...register("name", { required: true })}
              />
              {errors.name?.message && (
                <span className="text-sm text-destructive">
                  {t(errors.name.message)}
                </span>
              )}
            </Field>
          </FieldGroup>

          {!online && <p role="status">{t("offlineNotebook")}</p>}
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="outline">
                {t("cancel")}
              </Button>
            </DialogClose>

            <Button
              disabled={isSubmitting || !isValid || !online}
              className="transition-colors"
              data-icon="inline-start"
              type="submit"
            >
              {isSubmitting && <Spinner />}
              {isSubmitting ? t("creating") : t("create")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
