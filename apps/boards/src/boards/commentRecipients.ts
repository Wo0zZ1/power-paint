type RecipientKind = 'mention' | 'reply'

function uniqueNames(names: Map<string, string>) {
	const byName = new Map<string, string | null>()
	for (const [id, name] of names) {
		const key = name.trim().normalize().toLowerCase()
		if (key) byName.set(key, byName.has(key) ? null : id)
	}
	return byName
}

export function resolveBoardCommentRecipients({
	text,
	participantIds,
	actor,
	names,
	allowed,
}: {
	text: string
	participantIds: string[]
	actor: string
	names: Map<string, string>
	allowed: Set<string>
}) {
	const recipients = new Map<string, RecipientKind>()
	for (const id of participantIds) {
		if (id !== actor && allowed.has(id)) recipients.set(id, 'reply')
	}

	const byName = uniqueNames(names)
	const candidates = [...byName.keys()].sort((a, b) => b.length - a.length)
	const normalized = text.normalize().toLowerCase()
	for (const token of normalized.matchAll(/(?:^|\s)@/gu)) {
		const tail = normalized.slice(token.index + token[0].length)
		const match = candidates.find(
			(name) =>
				tail.startsWith(name) &&
				!/^[\p{L}\p{N}_]/u.test(tail.slice(name.length)),
		)
		const recipient = match ? byName.get(match) : null
		if (recipient && recipient !== actor && allowed.has(recipient))
			recipients.set(recipient, 'mention')
	}
	return recipients
}
