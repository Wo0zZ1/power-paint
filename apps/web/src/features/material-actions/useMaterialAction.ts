import { useQueryClient, useMutation } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { toast } from "sonner";

import { DASHBOARD_QUERY_KEY } from "@/shared/constants/queryKeys";

import { action, type Operation } from "./api";

export function useMaterialAction() {
  const client = useQueryClient(),
    router = useRouter(),
    t = useTranslations("materials");
  return useMutation({
    mutationFn: (input: Operation) => action(input),
    onSuccess: async (_, input) => {
      toast.success(t("done." + input.type));
      await Promise.all(
        [[DASHBOARD_QUERY_KEY], ["materials"], ["library"]].map((queryKey) =>
          client.invalidateQueries({ queryKey }),
        ),
      );
      router.refresh();
    },
    onError: () => toast.error(t("error")),
  });
}
