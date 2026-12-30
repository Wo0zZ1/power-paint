import type { NotificationKind } from "@power-paint/contracts";

import type { Delivery, Recipient } from "./delivery";

type Language = Recipient["locale"];
type Copy = Record<
  NotificationKind | "open" | "trash" | "settings" | "deadline",
  string
>;

const messages: Record<Language, Copy> = {
  ru: {
    invitation: "Вас пригласили к совместной работе",
    access: "Изменились ваши права доступа",
    revoked: "Ваш прямой доступ отозван",
    mention: "Вас упомянули в комментарии",
    reply: "Вам ответили в обсуждении",
    board_reminder: "Доска скоро будет удалена навсегда",
    notebook_reminder: "Тетрадь скоро будет удалена навсегда",
    board_deleted: "Доска удалена навсегда",
    notebook_deleted: "Тетрадь удалена навсегда",
    password_changed: "Пароль вашего аккаунта изменён",
    new_device: "Вход в аккаунт с нового устройства",
    open: "Открыть Power Paint",
    trash: "Открыть корзину",
    settings: "Настройки аккаунта",
    deadline: "Восстановить можно до",
  },
  en: {
    invitation: "You have been invited to collaborate",
    access: "Your access has changed",
    revoked: "Your direct access was revoked",
    mention: "You were mentioned in a comment",
    reply: "Someone replied to your comment",
    board_reminder: "Your board will be permanently deleted soon",
    notebook_reminder: "Your notebook will be permanently deleted soon",
    board_deleted: "Your board was permanently deleted",
    notebook_deleted: "Your notebook was permanently deleted",
    password_changed: "Your account password was changed",
    new_device: "Sign-in from a new device",
    open: "Open Power Paint",
    trash: "Open trash",
    settings: "Account settings",
    deadline: "Restore by",
  },
  de: {
    invitation: "Sie wurden zur Zusammenarbeit eingeladen",
    access: "Ihre Zugriffsrechte haben sich geändert",
    revoked: "Ihr direkter Zugriff wurde entzogen",
    mention: "Sie wurden in einem Kommentar erwähnt",
    reply: "Sie haben eine Antwort auf Ihren Kommentar erhalten",
    board_reminder: "Ihre Tafel wird bald endgültig gelöscht",
    notebook_reminder: "Ihr Notizbuch wird bald endgültig gelöscht",
    board_deleted: "Ihre Tafel wurde endgültig gelöscht",
    notebook_deleted: "Ihr Notizbuch wurde endgültig gelöscht",
    password_changed: "Ihr Passwort wurde geändert",
    new_device: "Anmeldung auf einem neuen Gerät",
    open: "Power Paint öffnen",
    trash: "Papierkorb öffnen",
    settings: "Kontoeinstellungen",
    deadline: "Wiederherstellung möglich bis",
  },
  fr: {
    invitation: "Vous avez reçu une invitation à collaborer",
    access: "Vos droits d’accès ont changé",
    revoked: "Votre accès direct a été révoqué",
    mention: "Vous avez été mentionné dans un commentaire",
    reply: "Vous avez reçu une réponse à votre commentaire",
    board_reminder: "Votre tableau sera bientôt supprimé définitivement",
    notebook_reminder: "Votre carnet sera bientôt supprimé définitivement",
    board_deleted: "Votre tableau a été supprimé définitivement",
    notebook_deleted: "Votre carnet a été supprimé définitivement",
    password_changed: "Votre mot de passe a été modifié",
    new_device: "Connexion depuis un nouvel appareil",
    open: "Ouvrir Power Paint",
    trash: "Ouvrir la corbeille",
    settings: "Paramètres du compte",
    deadline: "Restauration possible jusqu’au",
  },
};

export function message(job: Delivery, locale: Language, base: string) {
  const t = messages[locale];
  const security = job.kind === "password_changed" || job.kind === "new_device";
  let path = security ? "/settings" : "/dashboard";
  if (job.kind === "invitation") path = "/dashboard?panel=invitations";
  if (job.expiresAt) path = "/dashboard?panel=trash";
  const url = new URL(path, base);
  const title = t[job.kind];
  let action = t.open;
  if (security) action = t.settings;
  if (job.expiresAt) action = t.trash;
  const description = job.expiresAt
    ? t.deadline +
      " " +
      new Intl.DateTimeFormat(locale, {
        dateStyle: "long",
        timeStyle: "short",
        timeZone: "UTC",
      })
        .format(job.expiresAt)
        .replace(/(\d{4})\sг\.\sв\s/, "$1\u00a0г. в\u00a0") +
      "\u00a0UTC"
    : "";
  const settings = new URL("/settings", base);
  return {
    subject: "Power Paint · " + title,
    messageId: "<" + job.id + "@" + url.hostname + ">",
    text: [
      title,
      description,
      action + " " + url.href,
      security ? "" : t.settings + " " + settings.href,
    ]
      .filter(Boolean)
      .join("\n\n"),
    html: `<!doctype html><html lang="${locale}"><head><meta name="viewport" content="width=device-width, initial-scale=1"></head>
<body style="font:16px/1.5 Inter,Arial,sans-serif;color:#18181b;background:#fafafa;margin:0;padding:24px 12px">
<div style="max-width:480px;margin:auto;background:white;border:1px solid #e4e4e7;border-radius:12px;padding:24px">
<strong>Power Paint</strong><h1 style="font-size:22px;line-height:1.3;margin:24px 0 16px">${title}</h1>
${description ? "<p>" + description + "</p>" : ""}
<a href="${url.href}" style="display:inline-block;background:#18181b;color:white;padding:10px 16px;border-radius:8px;text-decoration:none">${action}</a>
${security ? "" : '<p style="margin:24px 0 0"><a style="color:#52525b;font-size:14px" href="' + settings.href + '">' + t.settings + "</a></p>"}
</div></body></html>`,
  };
}
