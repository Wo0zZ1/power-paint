import { useQueryClient, useMutation } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { toast } from "sonner";

import { dashboardKeys } from "@/shared/api/queryKeys";

import { libraryKeys } from "@/entities/resource/model/queryKeys";

import { action, type Operation } from "./api";
import { materialsKeys } from "./model/queries";

export function useMaterialAction() {
  const client = useQueryClient(),
    router = useRouter(),
    t = useTranslations("materials");
  return useMutation({
    mutationFn: (input: Operation) => action(input),
    onSuccess: async (_, input) => {
      toast.success(t("done." + input.type));
      await Promise.all(
        [dashboardKeys.all, materialsKeys.all, libraryKeys.all].map(
          (queryKey) => client.invalidateQueries({ queryKey }),
        ),
      );
      router.refresh();
    },
    onError: () => toast.error(t("error")),
  });
}
