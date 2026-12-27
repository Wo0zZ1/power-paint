import { loadLibraryPage, updateLibrary } from "./library";

const board = { kind: "board" as const, resourceId: "a" };
const notebook = { kind: "notebook" as const, resourceId: "a" };

test("Имена берутся только из актуальных ответов, отозванный доступ скрыт", async () => {
  const request = jest.fn()
    .mockResolvedValueOnce({ status: 403 })
    .mockResolvedValueOnce({ ok: true, json: async () => ({notebook: { name: "План" }}) });
  expect(await loadLibraryPage([board,notebook],request)).toEqual([{...notebook,name:"План"}]);
  expect(request.mock.calls.map(([url]) => url)).toEqual(["/api/boards/a","/api/notebooks/a"]);
});
test("Временная недоступность не выглядит пустым списком", async () => {
  await expect(loadLibraryPage([board],jest.fn().mockResolvedValue({status:503}))).rejects.toThrow();
});
test("В историю отправляются только тип и идентификатор ресурса", async () => {
  const request = jest.fn().mockResolvedValue({ok:true});
  const resource = {...board,name:"Закрыто"};
  await updateLibrary(resource,"open",request);
  expect(JSON.parse(request.mock.calls[0][1].body)).toEqual({...board,action:"open"});
});
