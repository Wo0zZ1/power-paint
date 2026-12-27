import { getAutomaticVersionDueAt } from './automatic-version-due-at'

test.each([[0, 5], [4, 9], [25, 30], [28, 30]])(
	'После правки на минуте %i планирует снимок на минуту %i',
	(last, due) => {
		const date = (minute: number) => new Date(Date.UTC(2026, 11, 26, 12, minute))
		expect(getAutomaticVersionDueAt(date(0), date(last))).toEqual(date(due))
	},
)
