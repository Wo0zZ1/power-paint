import { redirect } from "next/navigation";
import type { ReactNode } from "react";

import { ROUTES } from "@/shared/config";
import { getKnownSession } from "@/shared/session/server";

export default async function DashboardLayout({
  children,
}: {
  children: ReactNode;
}) {
  if (!(await getKnownSession())) redirect(ROUTES.SIGNIN);
  return (
    <div className="container mx-auto my-8 flex grow flex-col px-4">
      {children}
    </div>
  );
}
