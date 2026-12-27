import 'reflect-metadata'

import type { INestApplication } from '@nestjs/common'
import { NestFactory } from '@nestjs/core'
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger'
import { json } from 'express'

import { AppModule } from './app.module'
import { CONFIG } from './config'

const RECOVERY_COPY_BODY_LIMIT_BYTES = 45 * 1024 * 1024

export const configureBodyLimits = (app: INestApplication) => {
	app.use(
		'/api/notebook-pages/:id/recovery-copy',
		json({ limit: RECOVERY_COPY_BODY_LIMIT_BYTES }),
	)
	app.use(json())
}

async function bootstrap() {
	const app = await NestFactory.create(AppModule, { bodyParser: false })
	configureBodyLimits(app)
	const document = SwaggerModule.createDocument(
		app,
		new DocumentBuilder()
			.setTitle('Power Paint Notebooks')
			.setDescription('Тетради, страницы и права участников')
			.setVersion('1.0')
			.build(),
	)

	SwaggerModule.setup('api/notebooks/docs', app, document)
	await app.listen(CONFIG.PORT)
}

bootstrap()
