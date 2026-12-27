import { z } from "zod";

export const ATTACHMENT_MAX_FILE_SIZE_BYTES = 4 * 1024 * 1024;
export const ATTACHMENT_SIGNED_URL_TTL_SECONDS = 300;

export const attachmentFileSchema = z.object({
  providerFileKey: z.string().min(1).max(500),
  name: z.string().trim().min(1).max(255),
  mimeType: z.string().min(1).max(255),
  size: z.number().int().positive().max(ATTACHMENT_MAX_FILE_SIZE_BYTES),
});

export const createAttachmentSchema = attachmentFileSchema.extend({
  receipt: z.string().regex(/^[a-f0-9]{64}$/),
});

export function attachmentReceiptPayload(pageId: string, actorId: string, file: z.infer<typeof attachmentFileSchema>) {
  return JSON.stringify(["notebook-upload-v1", pageId, actorId, file.providerFileKey, file.name, file.mimeType, file.size]);
}

export type CreateAttachmentData = z.infer<typeof createAttachmentSchema>;
export interface Attachment {
  id: string;
  pageId: string;
  providerFileKey: string;
  name: string;
  mimeType: string;
  size: number;
  uploadedBy: string;
  createdAt: Date;
}
