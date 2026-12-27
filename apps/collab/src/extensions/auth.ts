import type { Context, onAuthenticatePayload } from "@hocuspocus/server";
import type { AccessRole } from "@power-paint/contracts";

import { resolveDocumentAccess } from "../documents/access.client";
import { parseDocumentName } from "../documents/documentName";

declare module "@hocuspocus/server" {
  export interface Context {
    accessRole: AccessRole;
    userId?: string;
  }
}

const throwUnauthorized = (): never => {
  throw new Error("Unauthorized");
};

export async function onAuthenticate({
  documentName,
  requestHeaders,
  connectionConfig,
}: onAuthenticatePayload): Promise<Context> {
  const header = requestHeaders["x-user-id"];
  const userId = Array.isArray(header) ? header[0] : header;
  const parsed = parseDocumentName(documentName);
  if (!parsed) return throwUnauthorized();

  const accessRole = await resolveDocumentAccess(parsed, userId);
  if (accessRole === "NONE") throwUnauthorized();
  if (accessRole === "VIEWER") connectionConfig.readOnly = true;

  return { accessRole, userId };
}
