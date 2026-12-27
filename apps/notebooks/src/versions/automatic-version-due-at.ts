const MINUTE = 60_000

export function getAutomaticVersionDueAt(firstChangedAt: Date, lastChangedAt: Date) {
	return new Date(Math.min(lastChangedAt.getTime() + 5 * MINUTE, firstChangedAt.getTime() + 30 * MINUTE))
}
