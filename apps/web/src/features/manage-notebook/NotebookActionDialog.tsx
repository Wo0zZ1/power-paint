"use client";

import { AccessRole, type NotebookWithAccess } from "@power-paint/contracts";
import { useTranslations } from "next-intl";
import { useState, type ReactNode } from "react";

import { ROUTES } from "@/shared/config";
import { useMembersManagement } from "@/shared/lib/hooks";
import {
  AccessLevelSelect,
  Button,
  Dialog,
  DialogContent,
  DialogFooter,
  DialogTitle,
  Input,
  MembersCombobox,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/shared/ui";
import { CopyButton } from "@/shared/ui/CopyButton";

import {
  useDeleteNotebookMutation,
  useUpdateNotebookMutation,
} from "@/entities/notebook";
import { useUsersSearchQuery } from "@/entities/user";

interface NotebookActionDialogProps {
  value: NotebookWithAccess;
  action: "rename" | "share" | "delete";
  close(): void;
  online?: boolean;
  exportContent?: ReactNode;
  initialTab?: "share" | "export";
}

export function NotebookActionDialog({
  value,
  action,
  close,
  online = true,
  exportContent,
  initialTab = "share",
}: NotebookActionDialogProps) {
  const t = useTranslations();
  const { notebook, accessRole } = value;
  const [name, setName] = useState(notebook.name);
  const [access, setAccess] = useState(notebook.accessLevel);
  const users = useUsersSearchQuery({ debounce: 500 });
  const members = useMembersManagement({ initialMembers: notebook.members });
  const update = useUpdateNotebookMutation();
  const remove = useDeleteNotebookMutation();
  const canShare = online && AccessRole[accessRole] >= AccessRole.ADMIN;
  const showSave = action !== "share" || canShare;

  const save = () => {
    if (!online) return;
    if (action === "delete") {
      remove.mutate({ notebookId: notebook.id }, { onSuccess: close });
      return;
    }
    if (action === "share" && !canShare) return;
    const data =
      action === "rename"
        ? { name: name.trim() }
        : {
            accessLevel: access,
            members: members.selectedMembers.map(({ user, role }) => ({
              userId: user.id,
              role,
            })),
          };
    update.mutate({ notebookId: notebook.id, data }, { onSuccess: close });
  };

  const share = (
    <div className="flex flex-col gap-4">
      <CopyButton
        content={
          new URL(ROUTES.NOTEBOOK(notebook.id), window.location.origin).href
        }
        withTitle
        variant="outline"
      />
      {canShare && (
        <>
          <AccessLevelSelect access={access} onSelectAccess={setAccess} />
          <MembersCombobox
            {...users}
            {...members}
            selectMember={(user) => {
              members.addMember(user);
              users.setUsersQuery("");
            }}
          />
        </>
      )}
    </div>
  );
  const footer = (
    <DialogFooter>
      <Button variant="outline" onClick={close}>
        {t("cancel")}
      </Button>
      {showSave && (
        <Button
          variant={action === "delete" ? "destructive" : "default"}
          onClick={save}
          disabled={
            !online ||
            update.isPending ||
            remove.isPending ||
            (action === "rename" && name.trim().length < 3)
          }
        >
          {t(action === "delete" ? "delete" : "save")}
        </Button>
      )}
    </DialogFooter>
  );
  const error = (update.isError || remove.isError) && (
    <p role="alert">{t("errors.unknown_error")}</p>
  );

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) close();
      }}
    >
      <DialogContent
        className="max-h-[90dvh] overflow-y-auto"
        aria-describedby={undefined}
      >
        <DialogTitle>{t(`resources.${action}Notebook`)}</DialogTitle>
        {action === "rename" && (
          <Input
            aria-label={t("resources.name")}
            value={name}
            onChange={(event) => setName(event.target.value)}
            maxLength={25}
          />
        )}
        {action === "delete" && <p>{t("materials.trashNotice",{name:notebook.name})}</p>}
        {action === "share" && exportContent && (
          <Tabs defaultValue={initialTab}>
            <TabsList className="w-full">
              <TabsTrigger value="share">
                {t("board.share.tabs.share")}
              </TabsTrigger>
              <TabsTrigger value="export">
                {t("board.share.tabs.export")}
              </TabsTrigger>
            </TabsList>
            <TabsContent value="share" className="flex flex-col gap-4">
              {share}
              {error}
              {footer}
            </TabsContent>
            <TabsContent value="export">{exportContent}</TabsContent>
          </Tabs>
        )}
        {!(action === "share" && exportContent) && (
          <>
            {action === "share" && share}
            {error}
            {footer}
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
