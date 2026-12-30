import type { NotificationKind } from "@power-paint/contracts";

export interface Delivery {
  id: string;
  kind: NotificationKind;
  recipientId: string;
  lease: string;
  attempts: number;
  expiresAt: Date | null;
}

export type Recipient = { email: string; locale: "ru" | "en" | "de" | "fr" };
type Outcome = "sent" | "skipped" | "failed";
export interface DeliveryServices {
  recipient(userId: string): Promise<Recipient | null>;
  current(job: Delivery): Promise<boolean>;
  send(job: Delivery, recipient: Recipient): Promise<void>;
  finish(job: Delivery, status: Outcome): Promise<void>;
  retry(job: Delivery, seconds: number): Promise<void>;
}

export async function deliver(job: Delivery, services: DeliveryServices) {
  const expired = () =>
    job.expiresAt !== null && job.expiresAt.getTime() <= Date.now();
  if (expired()) return services.finish(job, "skipped");
  try {
    const user = await services.recipient(job.recipientId);
    if (!user || !(await services.current(job)) || expired())
      return services.finish(job, "skipped");
    await services.send(job, user);
  } catch {
    if (job.attempts >= 8) return services.finish(job, "failed");
    return services.retry(job, Math.min(3600, 60 * 2 ** (job.attempts - 1)));
  }
  // После подтверждения SMTP сбой записи в БД не должен сразу запускать повтор.
  return services.finish(job, "sent");
}
