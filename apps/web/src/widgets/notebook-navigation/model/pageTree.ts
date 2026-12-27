export function pageTree<T extends { id: string; parentId?: string | null }>(
  pages: T[],
  exclude?: string,
) {
  const ids = new Set(pages.map((page) => page.id));
  const children = new Map<string, T[]>();
  for (const page of pages) {
    const key = page.parentId && ids.has(page.parentId) ? page.parentId : "";
    const siblings = children.get(key) ?? [];
    siblings.push(page);
    children.set(key, siblings);
  }
  const rows: { page: T; depth: number }[] = [];
  const seen = new Set<string>();
  function visit(roots: T[], omit: boolean) {
    const stack = roots.map((page) => ({ page, depth: 0 })).reverse();
    while (stack.length) {
      const row = stack.pop()!;
      if (seen.has(row.page.id)) continue;
      seen.add(row.page.id);
      if (!omit) rows.push(row);
      const nested = children.get(row.page.id) ?? [];
      for (let i = nested.length - 1; i >= 0; i--)
        stack.push({ page: nested[i], depth: row.depth + 1 });
    }
  }
  if (exclude)
    visit(
      pages.filter((page) => page.id === exclude),
      true,
    );
  visit(children.get("") ?? [], false);
  if (seen.size !== pages.length) visit(pages, false);
  return rows;
}
