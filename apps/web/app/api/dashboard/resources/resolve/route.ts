import { AccessRole, parseResourceLink } from "@power-paint/contracts";

import { fetchInitWithCookies } from "@/shared/api/fetchInitWithCookies";

const headers = { "Cache-Control": "private, no-store" };
const unavailable = () => Response.json(null, { status: 404, headers });

export async function GET(request: Request) {
  const href = new URL(request.url).searchParams.get("href") ?? "";
  const target = parseResourceLink(href);
  if (!target || target.href !== href)
    return Response.json(null, { status: 400, headers });

  const path = target.pageId ? `/notebook-pages/${target.pageId}` : target.href;
  try {
    const response = await fetch(process.env.GATEWAY_URL + "/api" + path, {
      ...fetchInitWithCookies({
        cookieString: request.headers.get("cookie") ?? "",
      }),
      redirect: "error",
      signal: request.signal,
    });
    if ([401, 403, 404].includes(response.status)) return unavailable();
    if (!response.ok) return Response.json(null, { status: 502, headers });

    const data = await response.json();
    const role: keyof typeof AccessRole = data.accessRole;
    const item = data[target.key];
    if (
      !(AccessRole[role] >= AccessRole.VIEWER) ||
      item?.id !== (target.pageId ?? target.id) ||
      (target.pageId && item.notebookId !== target.id)
    )
      return unavailable();

    const name = target.pageId ? item.title : item.name;
    if (typeof name !== "string") return unavailable();
    return Response.json({ href, name }, { headers });
  } catch {
    return Response.json(null, { status: 502, headers });
  }
}
