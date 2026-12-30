import { NotebookRepository } from './notebook.repository'

test('Принятие приглашения ограничено получателем и не снижает прежнюю роль',async()=>{
 const deleteMany=jest.fn().mockResolvedValue({count:1})
 const createMany=jest.fn()
 const tx={notebookTrash:{findUnique:async()=>null},notebookInvitation:{findFirst:jest.fn().mockResolvedValue({resourceId:'id',senderId:'owner'}),deleteMany},notebookMember:{createMany},$queryRaw:jest.fn().mockResolvedValue([{owner_id:'owner'}])}
 const repository=new NotebookRepository({client:{$transaction:async (run:Function)=>run(tx)}} as never)
 await repository.accept('invite','actor')
 expect(deleteMany).toHaveBeenCalledWith({where:{id:'invite',recipientId:'actor'}})
 expect(createMany).toHaveBeenCalledWith({data:{notebookId:'id',userId:'actor',role:'viewer'},skipDuplicates:true})
})

const update = jest.fn()
const findMany = jest.fn()
const repo = new NotebookRepository({client:{ notebook: {update,findMany} }} as never)

test('Корзина скрывает материал до ограничения выдачи',async()=>{
 await repo.search({where:{ownerId:'owner'},take:6,orderBy:{updatedAt:'desc'}})
 expect(findMany).toHaveBeenCalledWith(expect.objectContaining({where:{ownerId:'owner',trash:null},take:6}))
})

test('Удаление сохраняет данные, перенос и восстановление проверяют владельца при записи',async()=>{
 await repo.remove('id','owner')
 expect(update).toHaveBeenLastCalledWith(expect.objectContaining({where:{id:'id',ownerId:'owner',trash:null},data:{trash:{create:{}}}}))
 await repo.move('id','owner','area')
 expect(update).toHaveBeenLastCalledWith(expect.objectContaining({where:{id:'id',ownerId:'owner',trash:null},data:{workspaceId:'area'}}))
 await repo.restore('id','owner')
 expect(update).toHaveBeenLastCalledWith(expect.objectContaining({where:{id:'id',ownerId:'owner',trash:{deletedAt:{gt:expect.any(Date)}}},data:{trash:{delete:true}}}))
})

test('ровно через 30 суток удалённый материал нельзя вернуть или увидеть в корзине', async () => {
 jest.useFakeTimers({now:new Date('2026-03-15T12:15:17.001Z')})
 try {
  const live = {deletedAt:{gt:new Date('2026-02-13T12:15:17.001Z')}}
  await repo.trashed('owner')
  expect(findMany).toHaveBeenLastCalledWith(expect.objectContaining({where:{ownerId:'owner',trash:live}}))
  await repo.restore('id','owner')
  expect(update).toHaveBeenLastCalledWith(expect.objectContaining({where:{id:'id',ownerId:'owner',trash:live}}))
 } finally { jest.useRealTimers() }
})
