jest.mock("../config", () => ({
  CONFIG: {
    COLLAB_INTERNAL_TOKEN: "test-token",
    NOTEBOOKS_SERVICE_URL: "http://notebooks.internal",
    ACCESS_CHECK_TIMEOUT_MS: 1000,
  },
}));
jest.mock("../pool", () => ({ getPool: jest.fn() }));

import { getPool } from "../pool";
import { dispatchPageChanges } from "./page-change-dispatcher";

const event = {
  sequence: "9007199254740993",
  page_id: crypto.randomUUID(),
  persisted_at: new Date("2026-12-26T12:00:00Z"),
  user_id: "editor",
  attempts: 1,
};
const successfulEvent = {
  ...event,
  sequence: "9007199254740994",
  page_id: crypto.randomUUID(),
  attempts: 2,
};
const failedEvent = {
  ...event,
  sequence: "9007199254740995",
  page_id: crypto.randomUUID(),
  attempts: 5,
};
const query = jest.fn();

describe("Page change dispatcher", () => {
  let notify: jest.SpiedFunction<typeof fetch>;

  beforeEach(() => {
    query.mockReset().mockResolvedValue(undefined);
    jest.mocked(getPool).mockReturnValue({ query } as unknown as ReturnType<typeof getPool>);
    notify = jest.spyOn(global, "fetch").mockRejectedValue(new Error("Unexpected fetch"));
    jest.spyOn(console, "warn").mockImplementation(() => {});
  });

  afterEach(() => jest.restoreAllMocks());

  test.each([200, 503])("Планирует повтор без удаления при HTTP %i", async status => {
    query.mockResolvedValueOnce({ rows: [event] });
    notify.mockResolvedValue(new Response(null, { status }));

    await dispatchPageChanges();

    const deletions = query.mock.calls.filter(([sql]) => String(sql).includes("DELETE FROM"));
    const retries = query.mock.calls.filter(([sql]) => String(sql).trimStart().startsWith("UPDATE collab.page_change_event"));
    expect(deletions).toHaveLength(0);
    expect(retries).toEqual([
      [expect.stringContaining("UPDATE collab.page_change_event"), [event.sequence, event.attempts]],
    ]);
  });

  test("Не отправляет уведомления для пустой пачки", async () => {
    query.mockResolvedValueOnce({ rows: [] });

    await dispatchPageChanges();

    expect(notify).not.toHaveBeenCalled();
    expect(query).toHaveBeenCalledTimes(1);
  });

  test("Удаляет только успешную последовательность и повторяет сетевой сбой с теми же попытками", async () => {
    query.mockResolvedValueOnce({ rows: [successfulEvent, failedEvent] });
    notify
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
      .mockRejectedValueOnce(new Error("Offline"));

    await dispatchPageChanges();

    const deletions = query.mock.calls.filter(([sql]) => String(sql).includes("DELETE FROM"));
    const retries = query.mock.calls.filter(([sql]) => String(sql).trimStart().startsWith("UPDATE collab.page_change_event"));
    expect(deletions).toEqual([
      [expect.stringContaining("DELETE FROM"), [successfulEvent.sequence, successfulEvent.attempts]],
    ]);
    expect(retries).toEqual([
      [expect.stringContaining("UPDATE collab.page_change_event"), [failedEvent.sequence, failedEvent.attempts]],
    ]);
    expect(query).toHaveBeenCalledTimes(3);
  });
});
