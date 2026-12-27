import {
	createNotebookSchema,
	notebooksQuerySchema,
	notebooksSearchQuerySchema,
	updateNotebookSchema,
} from '@power-paint/contracts'
import { createZodDto } from 'nestjs-zod'

export class CreateNotebookDto extends createZodDto(createNotebookSchema) {}
export class NotebooksQueryDto extends createZodDto(notebooksQuerySchema) {}
export class NotebooksSearchQueryDto extends createZodDto(notebooksSearchQuerySchema) {}
export class UpdateNotebookDto extends createZodDto(updateNotebookSchema) {}
