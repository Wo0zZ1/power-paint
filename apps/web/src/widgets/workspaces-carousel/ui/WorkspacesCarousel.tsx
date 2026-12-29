"use client";
import { Folder } from "lucide-react";
import { useTranslations } from "next-intl";

import { CAROUSEL_ITEMS_LIMIT } from "@/shared/constants";
import { cn } from "@/shared/lib/utils";
import {
  ContentState,
  Carousel,
  CarouselItem,
  CarouselNext,
  CarouselContent,
  CarouselPrevious,
} from "@/shared/ui";

import { WorkspaceCard, useGetWorkspacesQuery } from "@/entities/workspace";

import { ChangeWorkspaceAccessModal } from "@/features/change-workspace-access";
import { DeleteWorkspaceModal } from "@/features/delete-workspace";
import { RenameWorkspaceModal } from "@/features/rename-workspace";

import { useWorkspacesCarousel } from "../model/useWorkspacesCarousel";

import { ErrorWorkspacesCarousel } from "./ErrorWorkspacesCarousel";
import { LoadingWorkspacesCarousel } from "./LoadingWorkspacesCarousel";

interface WorkspacesCarouselProps {
  className?: string;
}

export function WorkspacesCarousel({ className }: WorkspacesCarouselProps) {
  const t = useTranslations();

  const { data, isLoading, isError } = useGetWorkspacesQuery({
    type: "team",
    limit: CAROUSEL_ITEMS_LIMIT,
  });
  const workspaces = data?.items;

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
  } = useWorkspacesCarousel();

  if (isLoading) return <LoadingWorkspacesCarousel />;

  if (isError) return <ErrorWorkspacesCarousel />;

  return (
    <>
      <Carousel
        opts={{ align: "start", skipSnaps: true }}
        className={cn(className)}
      >
        {workspaces && workspaces.length > 0 ? (
          <CarouselContent>
            {workspaces.map(({ workspace, accessRole }) => (
              <CarouselItem
                key={workspace.id}
                className="basis-1/1 xs:basis-1/2 md:basis-1/3 lg:basis-1/3 xl:basis-1/4"
              >
                <WorkspaceCard
                  workspace={workspace}
                  accessRole={accessRole}
                  buttonText={t("open")}
                  onEditWorkspaceName={handleChangeWorkspaceName}
                  onEditWorkspaceAccess={handleChangeWorkspaceAccess}
                  onDeleteWorkspace={handleDeleteWorkspace}
                />
              </CarouselItem>
            ))}
          </CarouselContent>
        ) : (
          <ContentState
            layout="row"
            icon={<Folder />}
            title={t("workspace.empty")}
          />
        )}

        <CarouselPrevious
          variant="secondary"
          className="bg-secondary/75 left-6 size-10"
        />

        <CarouselNext
          variant="secondary"
          className="bg-secondary/75 right-6 size-10"
        />
      </Carousel>

      <RenameWorkspaceModal
        key={`rename-${selectedWorkspace?.workspace.id}`}
        workspace={selectedWorkspace}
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
