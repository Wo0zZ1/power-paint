import {checkParent} from "./page-tree";
import { createHash } from "node:crypto";

import {
  ConflictException,
  HttpException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import type {
  CreateNotebookPageData,
  NotebookPageMutation,
  ReorderNotebookPagesData,
  UpdateNotebookPageData,
} from "@power-paint/contracts";
import type { NotebookPage, Prisma } from "@power-paint/db";

import { PrismaService } from "../prisma.service";

export class PageConflictError extends HttpException {
  readonly statusCode = 409;
  readonly code = "REVISION_CONFLICT";

  constructor(readonly page: NotebookPage) {
    super({ statusCode: 409, code: "REVISION_CONFLICT", page }, 409);
  }
}

type PageAction = "create" | "rename" | "delete" | "restore" | "reorder" | "recovery";
// Скрываем копию существующим фильтром доступа до подтверждения содержимого.
const RECOVERY_PENDING_AT = new Date(0);

export const isRecoveryPending = (deletedAt: Date | null) =>
  deletedAt !== null && new Date(deletedAt).getTime() === RECOVERY_PENDING_AT.getTime();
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

function copiedAttachmentId(pageId: string, attachmentId: string) {
  const id = createHash("sha256")
    .update(`notebook-attachment-copy:${pageId}:${attachmentId}`)
    .digest()
    .subarray(0, 16);
  id[6] = (id[6] & 0x0f) | 0x80;
  id[8] = (id[8] & 0x3f) | 0x80;
  const hex = id.toString("hex");
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    hex.slice(12, 16),
    hex.slice(16, 20),
    hex.slice(20),
  ].join("-");
}

const readOperation = <T>(row: StoredOperation, scope: OperationScope): T => {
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

const serializeOperation = (action: PageAction, value: NotebookPage | NotebookPage[]): Prisma.InputJsonValue =>
  JSON.parse(JSON.stringify({ action, value }));

const getPage = async (
  transaction: Prisma.TransactionClient,
  id: string,
  notebookId?: string,
) => {
  const page = await transaction.notebookPage.findUnique({ where: { id } });
  if (!page || (notebookId !== undefined && page.notebookId !== notebookId))
    throw new NotFoundException("Page not found");
  return page;
};

async function restoreLocation(transaction: Prisma.TransactionClient, id: string) {
  const { notebookId, parentId } = await getPage(transaction, id);
  const parent = parentId && await transaction.notebookPage.findFirst({
    where: { id: parentId, notebookId, deletedAt: null },
    select: { id: true },
  });
  const last = await transaction.notebookPage.findFirst({
    where: { notebookId, deletedAt: null },
    orderBy: { position: "desc" },
    select: { position: true },
  });
  return { parentId: parent ? parent.id : null, position: (last?.position ?? 0) + 1 };
}

@Injectable()
export class NotebookPageRepository {
  constructor(private readonly prisma: PrismaService) {}

  findMany(notebookId: string) {
    return this.prisma.client.notebookPage.findMany({
      where: { notebookId, deletedAt: null },
      orderBy: [{ position: "asc" }, { createdAt: "asc" }],
    });
  }

  findDeleted(notebookId: string) {
    return this.prisma.client.notebookPage.findMany({
      where: { notebookId, deletedAt: { gt: RECOVERY_PENDING_AT } },
      orderBy: [{ deletedAt: "desc" }, { id: "desc" }],
    });
  }

  findById(id: string) {
    return this.prisma.client.notebookPage.findUnique({ where: { id } });
  }

  async copyAttachments(
    sourcePageId: string,
    pageId: string,
    attachmentIds: string[],
  ) {
    const { attachment } = this.prisma.client;
    const originals = await attachment.findMany({
      where: {
        pageId: sourcePageId,
        verified: true,
        id: { in: attachmentIds },
      },
    });
    const ids = new Map(
      originals.map(({ id }) => [id, copiedAttachmentId(pageId, id)]),
    );
    if (originals.length) {
      await attachment.createMany({
        data: originals.map(
          ({ id, name, mimeType, size, providerFileKey, uploadedBy }) => ({
            id: ids.get(id),
            pageId,
            name,
            mimeType,
            size,
            providerFileKey,
            uploadedBy,
            verified: true,
          }),
        ),
        skipDuplicates: true,
      });
    }
    return ids;
  }

  createPage(notebookId: string, data: CreateNotebookPageData, userId: string) {
    return this.createWithOperation(notebookId, data, userId, "create");
  }

  reserveRecoveryPage(notebookId: string, data: CreateNotebookPageData, userId: string) {
    return this.createWithOperation(notebookId, data, userId, "recovery");
  }

  async publishRecoveryPage(id: string, operationId: string) {
    const scope = { pageId: id, action: "recovery", operationId } as const;
    return this.prisma.client.$transaction(async (transaction) => {
      const readResult = async () => {
        const operation = await transaction.notebookPageOperation.findUnique({ where: { operationId } });
        if (!operation) throw new NotFoundException("Recovery operation not found");
        return readOperation<NotebookPage>(operation, scope);
      };
      const reserved = await readResult();
      if (!isRecoveryPending(reserved.deletedAt)) return reserved;
      const updated = await transaction.notebookPage.updateMany({
        where: { id, revision: reserved.revision, deletedAt: RECOVERY_PENDING_AT },
        data: { deletedAt: null },
      });
      if (!updated.count) {
        const latest = await readResult();
        if (!isRecoveryPending(latest.deletedAt)) return latest;
        throw new ConflictException("Recovery copy could not be published");
      }
      const published = await getPage(transaction, id, reserved.notebookId);
      await transaction.notebookPageOperation.update({
        where: { operationId },
        data: { result: serializeOperation("recovery", published) },
      });
      return published;
    });
  }

  private createWithOperation(
    notebookId: string,
    data: CreateNotebookPageData,
    userId: string,
    action: "create" | "recovery",
  ) {
    return this.runOperation(
      {
        notebookId,
        action,
        pageId: data.clientPageId,
        operationId: data.operationId,
      },
      async (transaction) => {
        if(data.parentId)await checkParent(transaction,notebookId,data.clientPageId,data.parentId);
        const lastPage = await transaction.notebookPage.findFirst({
          where: { notebookId },
          orderBy: { position: "desc" },
          select: { position: true },
        });
        const page = await transaction.notebookPage.create({
          data: {
            id: data.clientPageId,
            ...(data.parentId && {parentId:data.parentId}),
            notebookId,
            title: data.title,
            createdBy: userId,
            position: (lastPage?.position ?? 0) + 1,
            ...(action === "recovery" && { deletedAt: RECOVERY_PENDING_AT }),
          },
        });
        return { notebookId, pageId: page.id, value: page };
      },
    );
  }

  renamePage(id: string, data: UpdateNotebookPageData) {
    return this.runOperation(
      { pageId: id, action: "rename", operationId: data.operationId },
      async (transaction) => {
        if(data.parentId!==undefined){const current=await getPage(transaction,id); await checkParent(transaction,current.notebookId,id,data.parentId)}
        const updated = await transaction.notebookPage.updateMany({
          where: { id, revision: data.expectedRevision, deletedAt: null },
          data: {
            ...(data.title !== undefined && { title: data.title }),
            ...(data.parentId !== undefined && { parentId: data.parentId }),
            revision: { increment: 1 },
          },
        });
        const page = await getPage(transaction, id);
        if (updated.count === 0) throw new PageConflictError(page);
        return { notebookId: page.notebookId, pageId: id, value: page };
      },
    );
  }

  setDeleted(id: string, data: NotebookPageMutation, deleted: boolean) {
    return this.runOperation(
      {
        pageId: id,
        action: deleted ? "delete" : "restore",
        operationId: data.operationId,
      },
      async (transaction) => {
        const updated = await transaction.notebookPage.updateMany({
          where: {
            id,
            revision: data.expectedRevision,
            deletedAt: deleted ? null : { not: null },
            ...(!deleted && { NOT: { deletedAt: RECOVERY_PENDING_AT } }),
          },
          data: {
            deletedAt: deleted ? new Date() : null,
            ...(!deleted && await restoreLocation(transaction, id)),
            revision: { increment: 1 },
          },
        });
        const page = await getPage(transaction, id);
        if (updated.count === 0) throw new PageConflictError(page);
        await transaction.versionJob.upsert({
          where: { pageId: id },
          create: { pageId: id, ignoreBefore: new Date() },
          update: {
            ignoreBefore: new Date(),
            firstChange: null, lastChange: null, nextChange: null,
            availableAt: null, lease: null, attempts: 0,
          },
        });
        return { notebookId: page.notebookId, pageId: id, value: page };
      },
    );
  }

  reorderPages(notebookId: string, data: ReorderNotebookPagesData) {
    return this.runOperation(
      {
        notebookId,
        pageId: null,
        action: "reorder",
        operationId: data.operationId,
      },
      async (transaction) => {
        for (const item of data.pages) {
          const updated = await transaction.notebookPage.updateMany({
            where: {
              id: item.id,
              notebookId,
              revision: item.expectedRevision,
              deletedAt: null,
            },
            data: { position: item.position, revision: { increment: 1 } },
          });
          if (updated.count === 0)
            throw new PageConflictError(
              await getPage(transaction, item.id, notebookId),
            );
        }

        const pages = await transaction.notebookPage.findMany({
          where: { notebookId, deletedAt: null },
          orderBy: [{ position: "asc" }, { createdAt: "asc" }],
        });
        return { notebookId, pageId: null, value: pages };
      },
    );
  }

  private async runOperation<T extends NotebookPage | NotebookPage[]>(
    scope: OperationScope,
    apply: (transaction: Prisma.TransactionClient) => Promise<{
      notebookId: string;
      pageId: string | null;
      value: T;
    }>,
  ): Promise<T> {
    const where = { operationId: scope.operationId };
    try {
      return await this.prisma.client.$transaction(async (transaction) => {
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
      const saved = await this.prisma.client.notebookPageOperation.findUnique({
        where,
      });
      if (saved) return readOperation<T>(saved, scope);
      throw error;
    }
  }
}
