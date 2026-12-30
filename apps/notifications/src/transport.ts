import type { Transporter } from "nodemailer";
import { z } from "zod";

import type { DeliveryServices } from "./delivery";
import { message } from "./message";

const recipientSchema = z.object({
  email: z.email(),
  locale: z.enum(["ru", "en", "de", "fr"]),
});

export function mailTransport(
  smtp: Transporter,
  from: string,
  auth: string,
  base: string,
): Pick<DeliveryServices, "recipient" | "send"> {
  return {
    async recipient(id) {
      const result = await fetch(
        new URL("/internal/mail-recipients/" + z.guid().parse(id), auth),
        {
          signal: AbortSignal.timeout(6000),
          redirect: "error",
          cache: "no-store",
        },
      );
      if (result.status === 404) return null;
      if (!result.ok) throw new Error("Cannot resolve mail recipient");
      return recipientSchema.parse(await result.json());
    },
    async send(job, user) {
      await smtp.sendMail({
        from,
        to: user.email,
        ...message(job, user.locale, base),
      });
    },
  };
}
