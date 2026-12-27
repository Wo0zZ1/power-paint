import { AccessRole } from "@power-paint/contracts";

import { CONFIG } from "../config";

import type { ParsedDocumentName } from "./documentName";

export const resolveDocumentAccess = async (
  parsed: ParsedDocumentName,
  userId?: string,
): Promise<AccessRole> => {
  const baseUrl =
    parsed.kind === "board"
      ? CONFIG.BOARDS_SERVICE_URL
      : CONFIG.NOTEBOOKS_SERVICE_URL;
  const resource = parsed.kind === "board" ? "boards" : "notebook-pages";
  const url = new URL(`/internal/${resource}/${parsed.id}/access`, baseUrl);
  if (userId) url.searchParams.set("userId", userId);

  const response = await fetch(url, {
    signal: AbortSignal.timeout(CONFIG.ACCESS_CHECK_TIMEOUT_MS),
  }).catch(() => null);

  if (!response?.ok) return "NONE";
  const body = (await response.json().catch(() => null)) as {
    accessRole?: unknown;
  } | null;
  const role = body?.accessRole;
  return typeof role === "string" &&
    Object.prototype.hasOwnProperty.call(AccessRole, role)
    ? (role as AccessRole)
    : "NONE";
};
