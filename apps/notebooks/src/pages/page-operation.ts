import { ConflictException, HttpException } from "@nestjs/common";
import type { NotebookPage, Prisma } from "@power-paint/db";

import type { PrismaService } from "../prisma.service";

export class PageConflictError extends HttpException {
  readonly statusCode = 409;
  readonly code = "REVISION_CONFLICT";

  constructor(readonly page: NotebookPage) {
    super({ statusCode: 409, code: "REVISION_CONFLICT", page }, 409);
  }
}

type PageAction =
  "create" | "rename" | "delete" | "restore" | "reorder" | "recovery";
type OperationScope = {
  operationId: string;
  action: PageAction;
  notebookId?: string;
  pageId?: string | null;
};
type StoredOperation = {
  notebookId: string;
  pageId: string | null;
  result: Prisma.JsonValue;
};

export const readOperation = <T>(
  row: StoredOperation,
  scope: OperationScope,
): T => {
  if (
    (scope.notebookId !== undefined && row.notebookId !== scope.notebookId) ||
    (scope.pageId !== undefined && row.pageId !== scope.pageId)
  )
    throw new ConflictException("Operation scope mismatch");

  const { result } = row;
  if (
    result &&
    typeof result === "object" &&
    !Array.isArray(result) &&
    "action" in result &&
    "value" in result
  ) {
    if (result.action !== scope.action)
      throw new ConflictException("Operation scope mismatch");
    return result.value as T;
  }
  return result as T;
};

export const serializeOperation = (
  action: PageAction,
  value: NotebookPage | NotebookPage[],
): Prisma.InputJsonValue => JSON.parse(JSON.stringify({ action, value }));

export const runPageOperation = async <T extends NotebookPage | NotebookPage[]>(
  prisma: PrismaService,
  scope: OperationScope,
  apply: (transaction: Prisma.TransactionClient) => Promise<{
    notebookId: string;
    pageId: string | null;
    value: T;
  }>,
): Promise<T> => {
  const where = { operationId: scope.operationId };
  try {
    return await prisma.client.$transaction(async (transaction) => {
      const saved = await transaction.notebookPageOperation.findUnique({
        where,
      });
      if (saved) return readOperation<T>(saved, scope);

      const { notebookId, pageId, value } = await apply(transaction);
      const result = serializeOperation(scope.action, value);
      await transaction.notebookPageOperation.create({
        data: { ...where, notebookId, pageId, result },
      });
      return value;
    });
  } catch (error) {
    const duplicate =
      error &&
      typeof error === "object" &&
      "code" in error &&
      error.code === "P2002";
    if (!duplicate && !(error instanceof PageConflictError)) throw error;
    const saved = await prisma.client.notebookPageOperation.findUnique({
      where,
    });
    if (saved) return readOperation<T>(saved, scope);
    throw error;
  }
};
