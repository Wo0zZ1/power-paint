import { defaultNotificationPreferences } from "@power-paint/contracts";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { inboxKeys } from "@/shared/api/queryKeys";

import { NotificationSettings } from "./NotificationSettings";

jest.mock("next-intl", () => ({
  useTranslations: () => (key: string) => key,
}));

const ok = (data: unknown) => ({
  ok: true,
  json: jest.fn().mockResolvedValue(data),
});
const originalFetch = global.fetch;
let send: jest.Mock;

function renderSettings() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  render(
    <QueryClientProvider client={client}>
      <NotificationSettings actor="user" />
    </QueryClientProvider>,
  );
  return client;
}

describe("NotificationSettings component", () => {
  beforeEach(() => {
    send = jest.fn();
    global.fetch = send;
  });

  afterEach(() => {
    global.fetch = originalFetch;
  });

  test("Каждый канал имеет понятное доступное имя и отдельный переключатель", async () => {
    send
      .mockResolvedValueOnce(ok(defaultNotificationPreferences))
      .mockResolvedValueOnce(ok({ mentions: true, replies: true }));
    renderSettings();

    expect(await screen.findAllByRole("switch")).toHaveLength(12);
    expect(
      screen.getByRole("switch", { name: "channels.invitations inApp" }),
    ).toBeChecked();
    expect(
      screen.getByRole("switch", { name: "channels.trash email" }),
    ).toBeChecked();
    expect(screen.getByText("securityNote")).toBeInTheDocument();
  });

  test("После ошибки сохранения повторяет обе записи и обновляет ленту только после успеха", async () => {
    send
      .mockResolvedValueOnce(ok(defaultNotificationPreferences))
      .mockResolvedValueOnce(ok({ mentions: true, replies: true }))
      .mockResolvedValueOnce({ ok: false })
      .mockResolvedValueOnce(ok(defaultNotificationPreferences))
      .mockResolvedValueOnce(ok({ mentions: true, replies: true }));
    const client = renderSettings();
    const inboxKey = inboxKeys.list("user", false);
    client.setQueryData(inboxKey, "cached");
    const user = userEvent.setup();

    await user.click(
      await screen.findByRole("switch", { name: "channels.mentions email" }),
    );

    expect(await screen.findByRole("alert")).toHaveTextContent("error");
    expect(client.getQueryState(inboxKey)?.isInvalidated).toBe(false);
    expect(send).toHaveBeenCalledTimes(3);

    await user.click(screen.getByRole("button", { name: "saveRetry" }));

    await waitFor(() =>
      expect(client.getQueryState(inboxKey)?.isInvalidated).toBe(true),
    );
    expect(send).toHaveBeenCalledTimes(5);
    expect(send.mock.calls[4][1]).toMatchObject({
      method: "PUT",
      body: JSON.stringify({ mentions: true, replies: true }),
    });
  });
});
