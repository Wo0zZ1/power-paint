import 'dotenv/config'
import { z } from 'zod'

const envSchema = z.object({
	DATABASE_URL: z.string().min(1),
	USERS_SERVICE_URL: z.string().min(1),
	REDIS_URL: z.string().min(1),
	PORT: z.coerce.number().default(3004),
	COLLAB_SERVICE_URL: z.string().default('http://collab:3005'),
	COLLAB_INTERNAL_TOKEN: z.preprocess(value => value || undefined, z.string().min(32).optional()),
})

const parsed = envSchema.safeParse(process.env)

if (!parsed.success)
	throw new Error(`Env not configured: ${z.prettifyError(parsed.error)}`)

export const CONFIG = parsed.data
