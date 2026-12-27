import 'dotenv/config'
import { z } from 'zod'

const envSchema = z.object({
	DATABASE_URL: z.string().min(1),
	BOARDS_SERVICE_URL: z.string().min(1),
	COLLAB_SERVICE_URL: z.string().min(1).default('http://collab:3005'),
	COLLAB_INTERNAL_TOKEN: z.preprocess(value => value || undefined, z.string().min(32).optional()),
	USERS_SERVICE_URL: z.string().min(1),
	PORT: z.coerce.number().default(3006),
	ACCESS_CHECK_TIMEOUT_MS: z.coerce.number().default(3000),
})

const parsed = envSchema.safeParse(process.env)

if (!parsed.success)
	throw new Error(`Env not configured: ${z.prettifyError(parsed.error)}`)

export const CONFIG = parsed.data
