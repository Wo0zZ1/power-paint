"use client";

import { useState } from "react";

import { cn } from "@/utils";

import type { AccessRole } from "@/shared/constants";
import { useSession } from "@/shared/session";
import { Card } from "@/shared/ui";

import type { Workspace, WorkspaceWithAccess } from "../model/types";

import { canViewActivity, WorkspaceActivity } from "./WorkspaceActivity";
import { WorkspaceCardBadge } from "./WorkspaceCardBadge";
import { WorkspaceCardFooter } from "./WorkspaceCardFooter";
import { WorkspaceCardHeader } from "./WorkspaceCardHeader";
import { WorkspaceCardImage } from "./WorkspaceCardImage";
import { WorkspaceCardSettingsMenu } from "./WorkspaceCardSettingsMenu";

interface WorkspaceCardProps {
  workspace: Workspace;
  accessRole: AccessRole;
  buttonText: string;
  onEditWorkspaceName?: (workspace: WorkspaceWithAccess) => void;
  onEditWorkspaceAccess?: (workspace: WorkspaceWithAccess) => void;
  onDeleteWorkspace?: (workspace: WorkspaceWithAccess) => void;
  className?: string;
}

export function WorkspaceCard({
  workspace,
  accessRole,
  buttonText,
  onEditWorkspaceName,
  onEditWorkspaceAccess,
  onDeleteWorkspace,
  className,
}: WorkspaceCardProps) {
  const { user } = useSession();
  const [activityOpen, setActivityOpen] = useState(false);
  const activity = user && canViewActivity(workspace, user.id);
  return (
    <article className="p-0.5 h-full">
      <Card
        className={cn(
          "select-text relative h-full overflow-hidden pt-0",
          className,
        )}
      >
        <WorkspaceCardBadge accessRole={accessRole} />

        <WorkspaceCardSettingsMenu
          onActivity={activity ? () => setActivityOpen(true) : undefined}
          accessRole={accessRole}
          onEditWorkspaceName={(accessRole) =>
            onEditWorkspaceName?.({ workspace, accessRole })
          }
          onEditWorkspaceAccess={(accessRole) =>
            onEditWorkspaceAccess?.({ workspace, accessRole })
          }
          onDeleteWorkspace={(accessRole) =>
            onDeleteWorkspace?.({ workspace, accessRole })
          }
        />

        <WorkspaceCardImage workspaceId={workspace.id} />

        <WorkspaceCardHeader className="grow" name={workspace.name} />

        <WorkspaceCardFooter
          buttonText={buttonText}
          workspaceId={workspace.id}
        />
      </Card>
      {activityOpen && activity && (
        <WorkspaceActivity
          workspace={workspace}
          actorId={user.id}
          onClose={() => setActivityOpen(false)}
        />
      )}
    </article>
  );
}
