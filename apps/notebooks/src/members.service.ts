import { BadRequestException, Injectable } from '@nestjs/common'
import type { PublicUser } from '@power-paint/contracts'

import { UsersClient } from './clients/users.client'

interface Member {
	userId: string
}

@Injectable()
export class MembersService {
	constructor(private readonly users: UsersClient) {}

	async enrich<T extends Member>(groups: T[][]): Promise<(T & { user: PublicUser })[][]> {
		const userIds = [...new Set(groups.flat().map(member => member.userId))]
		const profiles = await this.users.getMany(userIds)

		return groups.map(members =>
			members.flatMap(member => {
				const user = profiles.get(member.userId)
				if (!user) return []
				return [{ ...member, user }]
			}),
		)
	}

	async assertExist(userIds: string[]): Promise<void> {
		const unique = [...new Set(userIds)]
		const profiles = await this.users.getMany(unique)

		if (unique.some(userId => !profiles.has(userId)))
			throw new BadRequestException('errors.unknown_user')
	}
}
