jest.mock("@/entities/notebook-page/model/mutations", () => ({
  useRestoreNotebookVersionMutation: jest.fn(),
}));

import { act, renderHook } from "@testing-library/react";

import { NotebookPageConflictError } from "@/entities/notebook-page/model/api";
import { useRestoreNotebookVersionMutation } from "@/entities/notebook-page/model/mutations";

import { useRestoreNotebookVersion } from "./useRestoreNotebookVersion";

describe("useRestoreNotebookVersion hook", () => {
  test("Блокирует offline и возвращает conflict с актуальной ревизией", async () => {
    const mutateAsync = jest
      .fn()
      .mockRejectedValue(
        new NotebookPageConflictError({ id: "page-1", revision: 7 } as never),
      );
    (useRestoreNotebookVersionMutation as jest.Mock).mockReturnValue({
      mutateAsync,
      isPending: false,
    });
    const { result, rerender } = renderHook(
      ({ online }) =>
        useRestoreNotebookVersion({
          pageId: "page-1",
          versionId: "v1",
          revision: 3,
          online,
        }),
      { initialProps: { online: false } },
    );

    await act(() => result.current.restore());
    expect(mutateAsync).not.toHaveBeenCalled();
    expect(result.current.error).toBe("offline");

    rerender({ online: true });
    await act(() => result.current.restore());
    expect(result.current.error).toBe("conflict");
    expect(result.current.latestRevision).toBe(7);
  });
});
