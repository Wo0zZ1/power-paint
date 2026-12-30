import { getSession } from "@/shared/session/server";

import { AuthenticatedMenu } from "./AuthenticatedMenu";
import { Notifications } from "./Notifications";
import { UnauthenticatedMenu } from "./UnauthenticatedMenu";

export async function HeaderActions() {
  const user = await getSession();

  if (!user) return <UnauthenticatedMenu />;

  return (
    <div className="flex items-center gap-3">
      <Notifications actor={user.id} key={user.id} />
      <AuthenticatedMenu user={user} />
    </div>
  );
}
