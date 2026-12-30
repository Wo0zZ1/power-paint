import { CircleAlert } from "lucide-react";
import { getTranslations } from "next-intl/server";

import { ContentState } from "@/shared/ui";

import { searchResources } from "@/entities/resource/model/searchResources";
import { resourceData } from "@/entities/resource/model/types";
import { WorkspacesApi } from "@/entities/workspace/model/api";

import { ResourceCard } from "@/widgets/dashboard/ui/ResourceCard";

import { profileResources } from "./loadProfileResources";

export async function ProfileResources({
  viewerId,
  userId,
  cookieString,
}: {
  viewerId: string;
  userId: string;
  cookieString: string;
}) {
  const t = await getTranslations("user_profile");
  const own = viewerId === userId;
  const data = await profileResources(
    viewerId,
    userId,
    (cursor) =>
      WorkspacesApi.getAll({ cookieString, cursor, type: "team", limit: 100 }),
    (cursor) =>
      searchResources(
        { cursor, sort: "updated", limit: 6, profileId: userId },
        cookieString,
      ),
  ).catch(() => null);
  if (!data)
    return (
      <ContentState
        layout="list"
        icon={<CircleAlert />}
        title={t("unavailable")}
        error
      />
    );
  const { workspaces, recent } = data;
  const names = new Map(
    workspaces.map(({ workspace }) => [workspace.id, workspace.name]),
  );
  const grid = "grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3";
  return (
    <>
      {recent.length > 0 && (
        <section>
          <h2 className="mb-4 text-lg font-semibold leading-tight tracking-tight sm:text-xl">
            {t(own ? "activity" : "shared_activity")}
          </h2>
          <div className={grid}>
            {recent.map((item) => {
              const { id, workspaceId } = resourceData(item);
              return (
                <ResourceCard
                  key={item.kind + id}
                  item={item}
                  workspaceName={names.get(workspaceId)}
                />
              );
            })}
          </div>
        </section>
      )}
      {workspaces.length > 0 && (
        <section>
          <h2 className="mb-4 text-lg font-semibold leading-tight tracking-tight sm:text-xl">
            {t(own ? "workspaces" : "shared_workspaces")}
          </h2>
          <div className={grid}>
            {workspaces.map((value) => (
              <ResourceCard
                key={value.workspace.id}
                item={{ kind: "workspace", value }}
              />
            ))}
          </div>
        </section>
      )}
    </>
  );
}
