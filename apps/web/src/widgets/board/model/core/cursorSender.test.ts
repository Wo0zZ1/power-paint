import { createCursorSender } from "./cursorSender";

beforeEach(() => { jest.useFakeTimers(); });
afterEach(() => { jest.useRealTimers(); });

test("Передаёт последнюю позицию и ограничивает частоту до 20 Гц", () => {
  const send = jest.fn();
  const sender = createCursorSender(send);
  for (let i = 0; i < 1000; i++) {
    sender.move(i);
    if (i < 999) jest.advanceTimersByTime(1);
  }
  expect(send).toHaveBeenCalledTimes(20);
  jest.advanceTimersByTime(1);
  expect(send).toHaveBeenCalledTimes(21);
  expect(send).toHaveBeenNthCalledWith(1, 0);
  expect(send).toHaveBeenNthCalledWith(2, 49);
  expect(send).toHaveBeenLastCalledWith(999);
});

test("После ухода с доски отложенная позиция не восстанавливает курсор", () => {
  const send = jest.fn();
  const sender = createCursorSender(send);
  sender.move(1);
  sender.move(2);
  sender.cancel();
  jest.advanceTimersByTime(100);
  expect(send.mock.calls).toEqual([[1]]);
});
