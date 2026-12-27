import {
  AccessRole,
  type AccessRole as AccessRoleType,
} from "@power-paint/contracts";
import { UploadThingError } from "uploadthing/server";

import { GET_BASE_API_URL, fetchInitWithCookies } from "@/shared/api";

const forbidden = () => {
  throw new UploadThingError({
    code: "FORBIDDEN",
    message: "Upload forbidden",
  });
};

export const authorizeNotebookUpload = async ({
  userId,
  pageId,
  cookieString,
}: {
  userId: string | null;
  pageId: string;
  cookieString?: string;
}) => {
  if (!userId) return forbidden();

  const response = await fetch(
    `${GET_BASE_API_URL()}/notebook-pages/${pageId}`,
    fetchInitWithCookies({ cookieString }),
  );
  if (!response.ok) forbidden();
  const { accessRole } = (await response.json()) as {
    accessRole: AccessRoleType;
  };
  if (!(AccessRole[accessRole] >= AccessRole.EDITOR)) forbidden();

  return { userId, pageId };
};
