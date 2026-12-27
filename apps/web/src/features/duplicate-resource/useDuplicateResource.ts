"use client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { toast } from "sonner";

import { ROUTES } from "@/shared/config";
import { DASHBOARD_QUERY_KEY } from "@/shared/constants/queryKeys";

import {
  resourceData,
  type RecentResource,
} from "@/entities/resource/model/types";
import { WorkspacesApi } from "@/entities/workspace/model/api";

export function useDuplicateResource() {
  const t = useTranslations("resources");
  const router = useRouter();
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (item: RecentResource) => {
      const { items } = await WorkspacesApi.getAll({
        type: "personal",
        manageable: true,
      });
      const personal = items.find(
        (value) =>
          value.accessRole === "OWNER" && value.workspace.type === "personal",
      );
      if (!personal) throw new Error("Missing personal workspace");
      const row = resourceData(item);
      const name = t("copyName", { name: row.name })
        .slice(0, 25)
        .replace(/[\uD800-\uDBFF]$/, "")
        .trimEnd();
      const response = await fetch(
        "/api/" + item.kind + "s/" + row.id + "/duplicate",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name, workspaceId: personal.workspace.id }),
        },
      );
      if (!response.ok) throw new Error("Duplication failed");
      const result = await response.json();
      return item.kind === "board"
        ? ROUTES.BOARD(result.board.id)
        : ROUTES.NOTEBOOK(result.notebook.id);
    },
    onSuccess: (href) => {
      void client.invalidateQueries({ queryKey: [DASHBOARD_QUERY_KEY] });
      router.push(href);
    },
    onError: () => toast.error(t("copyFailed")),
  });
}
