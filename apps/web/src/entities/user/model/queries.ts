import { useQuery } from "@tanstack/react-query";

import type { PublicUser } from "@/shared/types";

import { UsersApi } from "./api";
import { usersKeys } from "./queryKeys";

interface UseGetUsersQueryProps {
  query?: string;
}

export const useGetUsersQuery = ({
  query = "",
}: UseGetUsersQueryProps = {}) => {
  return useQuery<PublicUser[]>({
    queryKey: usersKeys.search(query),
    queryFn: () => UsersApi.getAll({ query }),
    // Без строки users отвечает 400: список всех пользователей не отдаётся.
    enabled: query.length > 0,
    staleTime: 1000 * 60,
  });
};

export const useGetOwnProfileQuery = () =>
  useQuery({
    queryKey: usersKeys.me(),
    queryFn: () => UsersApi.getOwn(),
  });
