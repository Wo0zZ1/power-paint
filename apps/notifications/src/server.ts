import "dotenv/config";
import nodemailer from "nodemailer";
import { Pool } from "pg";
import { z } from "zod";

import { createApp } from "./api";
import { queue, startWorker } from "./queue";
import { mailTransport } from "./transport";

const config = z
  .object({
    PORT: z.coerce.number().int().positive().default(3007),
    DATABASE_URL: z.string().min(1),
    AUTH_SERVICE_URL: z.httpUrl(),
    PUBLIC_BASE_URL: z.httpUrl(),
    EMAIL_HOST: z.string().min(1),
    EMAIL_PORT: z.coerce.number().int().positive(),
    EMAIL_LOGIN: z.string().min(1),
    EMAIL_PASSWORD: z.string().min(1),
  })
  .parse(process.env);

const db = new Pool({
  connectionString: config.DATABASE_URL,
  connectionTimeoutMillis: 5000,
  statement_timeout: 15000,
});
db.on("error", () => console.error("[notifications] Database connection lost"));
const smtp = nodemailer.createTransport({
  host: config.EMAIL_HOST,
  port: config.EMAIL_PORT,
  secure: config.EMAIL_PORT === 465,
  requireTLS: config.EMAIL_PORT !== 465,
  auth: { user: config.EMAIL_LOGIN, pass: config.EMAIL_PASSWORD },
  connectionTimeout: 10000,
  greetingTimeout: 10000,
  socketTimeout: 30000,
});
const transport = mailTransport(
  smtp,
  config.EMAIL_LOGIN,
  config.AUTH_SERVICE_URL,
  config.PUBLIC_BASE_URL,
);
const server = createApp(db).listen(config.PORT);
const stop = startWorker(queue(db, transport));

async function shutdown() {
  server.close();
  await stop();
  smtp.close();
  await db.end();
}
process.once("SIGTERM", shutdown);
process.once("SIGINT", shutdown);
