import { createHmac } from "node:crypto";

import { attachmentFileSchema, attachmentReceiptPayload } from "@power-paint/contracts";
import { createUploadthing, type FileRouter } from "uploadthing/next";
import { z } from "zod";

import { getSession } from "@/shared/session/server";

import { authorizeNotebookUpload } from "./authorizeUpload";

const f = createUploadthing();

export const notebookFileRouter = {
  notebookFileUploader: f({
    image: { maxFileSize: "4MB", maxFileCount: 1, acl: "private" },
    blob: { maxFileSize: "4MB", maxFileCount: 1, acl: "private" },
  })
    .input(z.object({ pageId: z.uuid() }))
    .middleware(async ({ req, input }) => {
      const session = await getSession();
      return authorizeNotebookUpload({
        userId: session?.id ?? null,
        pageId: input.pageId,
        cookieString: req.headers.get("cookie") ?? undefined,
      });
    })
    .onUploadComplete(async ({ file, metadata }) => {
      const token = process.env.UPLOADTHING_TOKEN;
      if (!token) throw new Error("Upload receipt signing unavailable");
      const data = attachmentFileSchema.parse({
      providerFileKey: file.key,
      name: file.name,
      mimeType: file.type,
      size: file.size,
      });
      const receipt = createHmac("sha256", token)
        .update(attachmentReceiptPayload(metadata.pageId, metadata.userId, data))
        .digest("hex");
      return { ...data, receipt };
    }),
} satisfies FileRouter;

export type NotebookFileRouter = typeof notebookFileRouter;
