import {
	createNotebookPageSchema,
	notebookPageMutationSchema,
	reorderNotebookPagesSchema,
	updateNotebookPageSchema,
} from '@power-paint/contracts'
import { createZodDto } from 'nestjs-zod'

export class CreateNotebookPageDto extends createZodDto(createNotebookPageSchema) {}
export class UpdateNotebookPageDto extends createZodDto(updateNotebookPageSchema) {}
export class NotebookPageMutationDto extends createZodDto(notebookPageMutationSchema) {}
export class ReorderNotebookPagesDto extends createZodDto(reorderNotebookPagesSchema) {}
