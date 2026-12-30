import { PrismaPg } from "@prisma/adapter-pg";
import { Pool } from "pg";

import { PrismaClient } from "./generated";

export {
  startTrashWorker,
  trashCutoff,
  purgeExpired,
  claimDocuments,
} from "./trash";
export { accountNotices, markNoticeRead } from "./notices";

export const createPrismaClient = (
  connectionString = process.env.DATABASE_URL,
) =>
  new PrismaClient({
    // PrismaPg сериализует Date для сессии: при не-UTC TimeZone запись TIMESTAMPTZ сдвигается.
    adapter: new PrismaPg(
      new Pool({ connectionString, options: "-c TimeZone=UTC" }),
    ),
  });
