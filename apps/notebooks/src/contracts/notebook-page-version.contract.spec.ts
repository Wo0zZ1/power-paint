import {
	createNamedPageVersionSchema,
	restorePageVersionSchema,
} from '@power-paint/contracts'

describe('Notebook page version contracts', () => {
	test('Обрезает пробелы в имени создаваемой версии', () => {
		const result = createNamedPageVersionSchema.safeParse({ name: '  Конспект  ' })

		expect(result).toEqual({ success: true, data: { name: 'Конспект' } })
	})

	test.each([
		{ label: 'отсутствующее name', input: {} },
		{ label: 'пустое name', input: { name: '' } },
		{ label: 'пробельное name', input: { name: '   ' } },
		{ label: 'NUL в name', input: { name: 'Конспект\0черновик' } },
		{ label: 'число вместо name', input: { name: 1 } },
	])('Отклоняет создание версии: $label', ({ input }) => {
		expect(createNamedPageVersionSchema.safeParse(input).success).toBe(false)
	})

	test('Принимает положительную целую ревизию без других полей', () => {
		const input = { expectedRevision: 1 }

		expect(restorePageVersionSchema.safeParse(input)).toEqual({
			success: true,
			data: input,
		})
	})

	test.each([
		{ label: 'отсутствующую expectedRevision', input: {} },
		{ label: 'нулевую expectedRevision', input: { expectedRevision: 0 } },
		{ label: 'отрицательную expectedRevision', input: { expectedRevision: -1 } },
		{ label: 'дробную expectedRevision', input: { expectedRevision: 1.5 } },
		{ label: 'строковую expectedRevision', input: { expectedRevision: '1' } },
	])('Отклоняет восстановление версии: $label', ({ input }) => {
		expect(restorePageVersionSchema.safeParse(input).success).toBe(false)
	})
})
