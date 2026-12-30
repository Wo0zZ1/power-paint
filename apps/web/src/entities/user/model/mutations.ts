import { useMutation, useQueryClient } from "@tanstack/react-query";

import { UsersApi } from "./api";
import { usersKeys } from "./queryKeys";

// PATCH отвечает публичным профилем без телефона и языка, поэтому свой профиль
// перезапрашивается, а не собирается из ответа.
export const useUpdateProfileMutation = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: UsersApi.updateOne,

    onSuccess: () => queryClient.invalidateQueries({ queryKey: usersKeys.all }),

    onError: (error, variables) => {
      console.error("Error updating profile:", error, variables);
    },
  });
};
