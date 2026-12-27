import { myFileRouter } from "@/shared/lib/uploadthing";

import { notebookFileRouter } from "@/features/upload-notebook-file/model/router";

export const uploadRouter = { ...myFileRouter, ...notebookFileRouter };
