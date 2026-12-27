import { HocuspocusProvider } from "@hocuspocus/provider";
import { act, renderHook, waitFor } from "@testing-library/react";

import { bindPageContent } from "./offline/pagePersistence";
import { useNotebookProvider } from "./useNotebookProvider";

jest.mock("@hocuspocus/provider", () => ({ HocuspocusProvider: jest.fn() }));
jest.mock("./offline/pagePersistence", () => ({ bindPageContent: jest.fn() }));
test("Подключает комнату страницы, сообщает об отключении и уничтожает документ и provider", async () => {
  const destroy = jest.fn();
  const destroyPersistence = jest.fn();
  const setAwarenessField = jest.fn();
  const clearSynced = jest.fn().mockResolvedValue(undefined);
  const disconnect = jest.fn();
  (bindPageContent as jest.Mock).mockResolvedValue({
    destroy: destroyPersistence,
    clearSynced,
  });
  const user = { id: null, name: ["Guest"], image: null, color: "#000000" };
  (HocuspocusProvider as unknown as jest.Mock).mockImplementation(() => ({
    destroy,
    setAwarenessField,
    configuration: {
      websocketProvider: {
        disconnect,
        connect: jest.fn().mockResolvedValue(undefined),
      },
    },
  }));
  const { result, rerender, unmount } = renderHook(
    ({ id }) => useNotebookProvider(id, user),
    { initialProps: { id: "a" } },
  );
  await waitFor(() => expect(result.current).toBeTruthy());
  const options = (HocuspocusProvider as unknown as jest.Mock).mock.calls[0][0];
  expect(options.name).toBe("notebook-page:a");
  expect(bindPageContent).toHaveBeenCalledWith("a", null, options.document);
  expect(setAwarenessField).toHaveBeenCalledWith("user", user);
  expect(setAwarenessField).toHaveBeenCalledWith("activity", null);
  const release = jest.spyOn(options.document, "destroy");
  act(() => options.onSynced({ state: true }));
  expect(result.current?.status).toBe("synced");
  expect(clearSynced).not.toHaveBeenCalled();
  act(() => options.onAuthenticated({ scope: "readonly" }));
  act(() => options.onUnsyncedChanges({ number: 0 }));
  expect(clearSynced).not.toHaveBeenCalled();
  act(() => options.onAuthenticated({ scope: "read-write" }));
  act(() => options.onUnsyncedChanges({ number: 0 }));
  expect(clearSynced).toHaveBeenCalledTimes(1);
  act(() => options.onAuthenticationFailed());
  act(() => options.onDisconnect());
  expect(result.current?.status).toBe("denied");
  act(() => options.onAuthenticated({ scope: "read-write" }));
  act(() => options.onDisconnect());
  expect(result.current?.status).toBe("disconnected");
  act(() => window.dispatchEvent(new Event("offline")));
  expect(disconnect).toHaveBeenCalledTimes(1);
  rerender({ id: "b" });
  await waitFor(() => expect(result.current?.pageId).toBe("b"));
  expect(release).toHaveBeenCalledTimes(1);
  expect(destroy).toHaveBeenCalledTimes(1);
  expect(destroyPersistence).toHaveBeenCalledTimes(1);
  unmount();
  expect(destroy).toHaveBeenCalledTimes(2);
  expect(destroyPersistence).toHaveBeenCalledTimes(2);
});

test("Ожидает подтверждение создания после online и сохраняет provider при подключении", async () => {
  jest.clearAllMocks();
  jest.spyOn(navigator, "onLine", "get").mockReturnValue(true);
  const connect = jest.fn().mockResolvedValue(undefined);
  const provider = {
    destroy: jest.fn(),
    setAwarenessField: jest.fn(),
    configuration: { websocketProvider: { connect, disconnect: jest.fn() } },
  };
  (bindPageContent as jest.Mock).mockResolvedValue({ destroy: jest.fn() });
  (HocuspocusProvider as unknown as jest.Mock).mockReturnValue(provider);
  const alice = { id: "alice", name: ["Alice"], image: null, color: "#000000" };
  const connectableHook = useNotebookProvider as (
    pageId: string,
    user: typeof alice,
    canConnect?: boolean,
  ) => ReturnType<typeof useNotebookProvider>;
  const { result, rerender, unmount } = renderHook(
    ({ enabled }) => connectableHook("pending-page", alice, enabled),
    { initialProps: { enabled: false } },
  );

  await waitFor(() => expect(result.current).toBeTruthy());
  const room = result.current;
  const options = (HocuspocusProvider as unknown as jest.Mock).mock.calls[0][0];
  expect(options.autoConnect).toBe(false);
  act(() => window.dispatchEvent(new Event("online")));
  expect(connect).not.toHaveBeenCalled();

  rerender({ enabled: true });

  await waitFor(() => expect(connect).toHaveBeenCalledTimes(1));
  expect(result.current?.provider).toBe(room?.provider);
  expect(HocuspocusProvider).toHaveBeenCalledTimes(1);
  expect(bindPageContent).toHaveBeenCalledTimes(1);
  unmount();
});

test("При смене страницы не подключает уничтоженный сокет предыдущей комнаты", async () => {
  const pendingSocket = {
    connect: jest.fn().mockResolvedValue(undefined),
    disconnect: jest.fn(),
  };
  const activeSocket = {
    connect: jest.fn().mockResolvedValue(undefined),
    disconnect: jest.fn(),
  };
  const create = (socket: typeof pendingSocket) => ({
    destroy: jest.fn(),
    setAwarenessField: jest.fn(),
    configuration: { websocketProvider: socket },
  });
  (bindPageContent as jest.Mock).mockResolvedValue({ destroy: jest.fn() });
  (HocuspocusProvider as unknown as jest.Mock)
    .mockReturnValueOnce(create(pendingSocket))
    .mockReturnValueOnce(create(activeSocket));
  const actor = { id: "alice", name: ["Alice"], image: null, color: "#000000" };
  const { result, rerender, unmount } = renderHook(
    ({ id, enabled }) => useNotebookProvider(id, actor, enabled),
    { initialProps: { id: "local", enabled: false } },
  );
  await waitFor(() => expect(result.current?.pageId).toBe("local"));
  rerender({ id: "server", enabled: true });
  await waitFor(() => expect(result.current?.pageId).toBe("server"));
  expect(pendingSocket.connect).not.toHaveBeenCalled();
  expect(activeSocket.connect).toHaveBeenCalledTimes(1);
  unmount();
});
