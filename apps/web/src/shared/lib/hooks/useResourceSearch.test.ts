import { act, renderHook } from "@testing-library/react";

import { useResourceSearch } from "./useResourceSearch";

beforeEach(()=>{window.history.replaceState(null,"","/dashboard?q=нет");jest.useFakeTimers()});
afterEach(()=>jest.useRealTimers());
test("При очистке сохраняет эффективный запрос 499 мс и сбрасывает его через 500 мс",()=>{
  const {result}=renderHook(()=>useResourceSearch());
  act(()=>result.current.setInput("   "));
  act(()=>jest.advanceTimersByTime(499));
  expect(result.current.filters.q).toBe("нет");
  act(()=>jest.advanceTimersByTime(1));
  expect(result.current.filters.q).toBeUndefined();
  expect(window.location.search).toBe("");
});
test("Возврат назад восстанавливает фильтры и отменяет отложенный ввод",()=>{
  const {result}=renderHook(()=>useResourceSearch());
  act(()=>result.current.setInput("другое"));
  act(()=>{window.history.replaceState(null,"","/dashboard?q=abc&type=board");window.dispatchEvent(new PopStateEvent("popstate"))});
  act(()=>jest.advanceTimersByTime(500));
  expect(result.current.input).toBe("abc");
  expect(result.current.filters).toMatchObject({q:"abc",type:"board"});
});
