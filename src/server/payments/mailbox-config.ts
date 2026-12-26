import type { User } from "../auth/repository";

export function statementMailboxOwner() {
  return process.env.STATEMENT_MAIL_OWNER?.trim().toLowerCase();
}

export function mailboxConfig() {
  const owner = statementMailboxOwner();
  const user = process.env.STATEMENT_MAIL_USER?.trim();
  const pass = process.env.STATEMENT_MAIL_APP_PASSWORD?.trim();
  const host = process.env.STATEMENT_MAIL_HOST?.trim() || "imap.gmail.com";
  const port = Number(process.env.STATEMENT_MAIL_PORT || 993);
  const folder = process.env.STATEMENT_MAIL_FOLDER?.trim() || "INBOX";
  const senders = new Map<string, "Axis Bank" | "SBI">();
  for (const [bank, addresses] of [
    ["Axis Bank", process.env.STATEMENT_MAIL_AXIS_SENDERS],
    ["SBI", process.env.STATEMENT_MAIL_SBI_SENDERS],
  ] as const) {
    for (const address of (addresses ?? "").toLowerCase().split(",").map((value) => value.trim())) {
      if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)) {
        if (senders.has(address) && senders.get(address) !== bank) return null;
        senders.set(address, bank);
      }
    }
  }
  if (!owner || !user || !pass || !senders.size || !Number.isInteger(port) || port < 1 || port > 65535) return null;
  return { owner, user, pass, host, port, folder, senders };
}

export type MailboxConfig = NonNullable<ReturnType<typeof mailboxConfig>>;

export function mailboxConfigFor(user: User) {
  if (user.selfRegistered || user.email !== statementMailboxOwner()) return null;
  return mailboxConfig();
}
