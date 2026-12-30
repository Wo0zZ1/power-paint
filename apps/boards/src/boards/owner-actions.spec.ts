import { BoardsService } from './boards.service'

function setup() {
	const repo = {
		findById: jest.fn().mockResolvedValue({ownerId:'owner'}),
		restore: jest.fn().mockRejectedValue({code:'P2025'}),
		move: jest.fn(), invite: jest.fn(), remove: jest.fn(),
	}
	const access = {toWorkspace: async ()=>'VIEWER', toBoard:async ()=>'OWNER'}
	const service=new BoardsService(repo as never,access as never,{} as never,
		{client:{workspace:{findUnique:async()=>({})}}} as never,{} as never,{} as never)
	return {service,repo}
}

test('Владелец области не перемещает и не удаляет чужой материал',async()=>{
	const {service,repo}=setup()
	await expect(service.move('id','another','area')).rejects.toMatchObject({status:403})
	await expect(service.invite('id','another','guest')).rejects.toMatchObject({status:403})
	await expect(service.remove('id','another')).rejects.toMatchObject({status:403})
	expect(repo.remove).not.toHaveBeenCalled()
})

test('Нет доступа администратора к целевой области — перенос запрещён',async()=>{
	const {service,repo}=setup()
	await expect(service.move('id','owner','area')).rejects.toMatchObject({status:403})
	expect(repo.move).not.toHaveBeenCalled()
})

test('Восстановление отсутствующего или чужого материала возвращает 404',async()=>{
	await expect(setup().service.restore('id','another')).rejects.toMatchObject({status:404})
})
