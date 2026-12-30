"use client";
import { Folder } from "lucide-react";
import { useTranslations } from "next-intl";

import { Button, ContentState, Spinner } from "@/shared/ui";

import {
  useGetWorkspacesInfiniteQuery,
  WorkspaceCard,
} from "@/entities/workspace";

import { ChangeWorkspaceAccessModal } from "@/features/change-workspace-access";
import { DeleteWorkspaceModal } from "@/features/delete-workspace";
import { RenameWorkspaceModal } from "@/features/rename-workspace";

import { useWorkspacesGrid } from "../model/useWorkspacesGrid";

import { ErrorWorkspaceGrid } from "./ErrorWorkspacesGrid";
import { LoadingWorkspaceGrid } from "./LoadingWorkspacesGrid";

export function WorkspacesGrid() {
  const t = useTranslations();

  const {
    data,
    isLoading,
    isError,
    hasNextPage,
    fetchNextPage,
    isFetchingNextPage,
  } = useGetWorkspacesInfiniteQuery({ type: "team" });
  const workspaces = data?.pages.flatMap((page) => page.items);

  const {
    selectedWorkspace,
    isRenameModalOpen,
    setIsRenameModalOpen,
    handleChangeWorkspaceName,
    isDeleteModalOpen,
    setIsDeleteModalOpen,
    handleDeleteWorkspace,
    isChangeAccessModalOpen,
    setIsChangeAccessModalOpen,
    handleChangeWorkspaceAccess,
  } = useWorkspacesGrid();

  if (isLoading) return <LoadingWorkspaceGrid />;

  if (isError) return <ErrorWorkspaceGrid />;

  return (
    <>
      <div className="grid grid-cols-1 gap-4 xs:grid-cols-2 md:grid-cols-3 xl:grid-cols-4">
        {workspaces && workspaces.length > 0 ? (
          workspaces.map(({ workspace, accessRole }) => (
            <WorkspaceCard
              key={workspace.id}
              workspace={workspace}
              accessRole={accessRole}
              buttonText={t("open")}
              onEditWorkspaceName={handleChangeWorkspaceName}
              onEditWorkspaceAccess={handleChangeWorkspaceAccess}
              onDeleteWorkspace={handleDeleteWorkspace}
            />
          ))
        ) : (
          <ContentState
            layout="row"
            icon={<Folder />}
            title={t("workspace.empty")}
          />
        )}
      </div>

      {hasNextPage && (
        <Button
          variant="secondary"
          className="mt-6 mx-auto flex"
          onClick={() => fetchNextPage()}
          disabled={isFetchingNextPage}
        >
          {isFetchingNextPage && <Spinner />}
          {t("workspace.load_more")}
        </Button>
      )}

      <RenameWorkspaceModal
        key={`rename-${selectedWorkspace?.workspace.id}`}
        workspace={selectedWorkspace!}
        open={isRenameModalOpen}
        onOpenChange={setIsRenameModalOpen}
      />

      <ChangeWorkspaceAccessModal
        key={`change-access-${selectedWorkspace?.workspace.id}`}
        workspace={selectedWorkspace}
        open={isChangeAccessModalOpen}
        onOpenChange={setIsChangeAccessModalOpen}
      />

      <DeleteWorkspaceModal
        key={`delete-${selectedWorkspace?.workspace.id}`}
        workspace={selectedWorkspace}
        open={isDeleteModalOpen}
        onOpenChange={setIsDeleteModalOpen}
      />
    </>
  );
}
