import { useInfiniteQuery } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react";

import { ResourceSection } from "./ResourceSection";

jest.mock("next-intl", () => ({
  useTranslations: () => (key: string) => "#" + key,
}));

jest.mock("@tanstack/react-query", () => ({
  ...jest.requireActual("@tanstack/react-query"),
  useInfiniteQuery: jest.fn(),
}));
jest.mock("@/entities/workspace", () => ({
  useGetWorkspacesQuery: () => ({}),
}));
jest.mock("./ResourceCard", () => ({
  ResourceCard: () => <article>Алгебра</article>,
}));

test("При сбое догрузки оставляет карточки и повторяет запрос следующей страницы", () => {
  const fetchNextPage = jest.fn();
  (useInfiniteQuery as jest.Mock).mockReturnValue({
    data: {
      pages: [{ items: [{ kind: "board", value: { board: { id: "a" } } }] }],
    },
    isError: true,
    isFetchNextPageError: true,
    hasNextPage: true,
    fetchNextPage,
  });
  render(<ResourceSection section="boards" filters={{}} full />);
  expect(screen.getByRole("article")).toHaveTextContent("Алгебра");
  expect(screen.getByRole("alert")).toBeInTheDocument();
  fireEvent.click(
    screen.getByRole("button", { name: "#errors.unavailable.retry" }),
  );
  expect(fetchNextPage).toHaveBeenCalledTimes(1);
});

test("Пустой поиск сообщает об отсутствии совпадений без сообщения об ошибке", () => {
  (useInfiniteQuery as jest.Mock).mockReturnValue({
    data: { pages: [{ items: [] }] },
  });
  render(<ResourceSection section="boards" filters={{ q: "abc" }} full />);
  expect(screen.getByRole("status")).toHaveTextContent("#resources.noResults");
  expect(screen.queryByRole("alert")).toBeNull();
});

test("При ошибке обновления самого списка скрывает устаревшие карточки и повторяет загрузку", () => {
  const refetch = jest.fn();
  (useInfiniteQuery as jest.Mock).mockReturnValue({
    data: {
      pages: [{ items: [{ kind: "board", value: { board: { id: "a" } } }] }],
    },
    isError: true,
    isFetchNextPageError: false,
    refetch,
  });
  render(<ResourceSection section="boards" filters={{}} full />);
  expect(screen.queryByRole("article")).toBeNull();
  fireEvent.click(
    screen.getByRole("button", { name: "#errors.unavailable.retry" }),
  );
  expect(refetch).toHaveBeenCalledTimes(1);
});
