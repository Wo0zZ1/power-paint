import { queryOptions } from "@tanstack/react-query";

import { UsersApi } from "./api";
import { usersKeys } from "./queryKeys";

export const getUserQueryOption = ({
  userId,
  cookieString,
}: {
  userId: string;
  cookieString: string;
}) =>
  queryOptions({
    queryKey: usersKeys.detail(userId),
    queryFn: () => UsersApi.getOne({ userId, cookieString }),
  });

export const getOwnProfileQueryOption = ({
  cookieString,
}: {
  cookieString: string;
}) =>
  queryOptions({
    queryKey: usersKeys.me(),
    queryFn: () => UsersApi.getOwn({ cookieString }),
  });
