import { resolveBoardCommentRecipients } from './commentRecipients'

const actor = '1a50e42e-b91f-45f7-b88f-8b4b1e46824c'
const previous = 'e1009a08-eb03-4a3f-86cb-77db20562f75'
const mentioned = '0d85f7db-e59a-4db3-b1dd-1ec2e30b3e5a'
const former = 'a92a62a5-0cb4-41d3-95b7-bfb5b22b3570'

test('Ответ получают прежние участники, а упоминание имеет приоритет', () => {
	const names = new Map([
		[previous, 'Иван'],
		[mentioned, 'Анна'],
		[former, 'Бывший участник'],
	])
	const result = resolveBoardCommentRecipients({
		text: 'Согласен, @Анна посмотри',
		participantIds: [previous, mentioned, former, actor],
		actor,
		names,
		allowed: new Set([previous, mentioned, actor]),
	})

	expect([...result]).toEqual([
		[previous, 'reply'],
		[mentioned, 'mention'],
	])
})

test('Unicode нормализуется, а неоднозначное или частичное имя не угадывается', () => {
	const first = 'f90bd7f1-c65d-4639-a64f-33ecdc26f93d'
	const second = '22f83f88-e1ec-4a13-b38e-ea7c5a8ea32c'
	const names = new Map([
		[first, 'Éléonore'],
		[second, 'Éléonore'],
		[mentioned, 'Анна'],
	])

	expect([
		...resolveBoardCommentRecipients({
			text: '@E\u0301le\u0301onore',
			participantIds: [],
			actor,
			names: new Map([[first, 'Éléonore']]),
			allowed: new Set([first]),
		}),
	]).toEqual([[first, 'mention']])
	expect([
		...resolveBoardCommentRecipients({
			text: '@Éléonore',
			participantIds: [],
			actor,
			names,
			allowed: new Set([first, second, mentioned]),
		}),
	]).toEqual([])
	expect([
		...resolveBoardCommentRecipients({
			text: '@Аннамария',
			participantIds: [],
			actor,
			names,
			allowed: new Set([mentioned]),
		}),
	]).toEqual([])
})

test('Новая тема без упоминания не создаёт массовую рассылку', () => {
	expect(
		resolveBoardCommentRecipients({
			text: 'Просто новое обсуждение',
			participantIds: [],
			actor,
			names: new Map([[mentioned, 'Анна']]),
			allowed: new Set([mentioned]),
		}).size,
	).toBe(0)
})
