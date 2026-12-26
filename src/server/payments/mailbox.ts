import { createHash } from "node:crypto";
import { ImapFlow, type FetchMessageObject, type MessageStructureObject } from "imapflow";
import { maxStatementBytes, type StatementEmail } from "@/lib/payments";
import { mailboxConfig, type MailboxConfig } from "./mailbox-config";
import { StatementError } from "./statement";

export const mailCheckInterval = 5 * 60_000;
const lookback = 90 * 24 * 60 * 60_000;
const fetchLimit = 60;

type MailEntry = Omit<StatementEmail, "reviewed"> & { uid: number; validity: string; part: string };
type MailResult = { checkedAt: number; entries: MailEntry[] };
type MailState = { result?: MailResult; pending?: Promise<MailResult>; timer?: ReturnType<typeof setInterval> };
const server = globalThis as typeof globalThis & { maiStatementMail?: MailState };
const state = server.maiStatementMail ??= {};

async function withMailbox<T>(config: MailboxConfig, operation: (client: ImapFlow, validity: string) => Promise<T>) {
  const client = new ImapFlow({
    host: config.host,
    port: config.port,
    secure: true,
    auth: { user: config.user, pass: config.pass },
    logger: false,
    disableAutoIdle: true,
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 20_000,
  });
  // Commands report connection errors to the caller.
  client.on("error", () => {});
  try {
    await client.connect();
    const lock = await client.getMailboxLock(config.folder, { readOnly: true });
    try {
      if (!client.mailbox) throw new Error("Statement mailbox unavailable");
      return await operation(client, client.mailbox.uidValidity.toString());
    } finally {
      lock.release();
    }
  } finally {
    client.close();
  }
}

function pdfParts(node: MessageStructureObject | undefined): Array<{ part: string; filename: string }> {
  if (!node) return [];
  if (node.childNodes?.length) return node.childNodes.flatMap(pdfParts);
  const filename = node.dispositionParameters?.filename ?? node.parameters?.name;
  if (!(node.type === "application/pdf" || (filename && /\.pdf$/i.test(filename)))) return [];
  if (node.size !== undefined && node.size > Math.ceil(maxStatementBytes * 1.5)) return [];
  return [{ part: node.part || "1", filename: filename?.slice(0, 160) || "Bank statement.pdf" }];
}

function messageEntries(message: FetchMessageObject, validity: string, config: MailboxConfig): MailEntry[] {
  const from = message.envelope?.from;
  const bank = from?.length === 1 ? config.senders.get(from[0].address?.toLowerCase() ?? "") : undefined;
  const receivedAt = new Date(message.internalDate ?? "").getTime();
  if (!bank || !Number.isFinite(receivedAt)) return [];
  return pdfParts(message.bodyStructure).map(({ part, filename }) => ({
    id: createHash("sha256").update(JSON.stringify([config.host, config.port, config.user, config.folder, validity, message.uid, part])).digest("hex"),
    uid: message.uid,
    validity,
    part,
    filename,
    receivedAt,
    bank,
  }));
}

const metadata = { envelope: true, bodyStructure: true, internalDate: true } as const;

async function discover(config: MailboxConfig): Promise<MailResult> {
  const since = new Date(Date.now() - lookback);
  const entries = await withMailbox(config, async (client, validity) => {
    const matches = await client.search({
      since,
      deleted: false,
      or: [...config.senders.keys()].map((from) => ({ from })),
    }, { uid: true });
    if (!matches || !matches.length) return [];
    const recent = matches.sort((a, b) => b - a).slice(0, fetchLimit);
    const messages = await client.fetchAll(recent, metadata, { uid: true });
    return messages.flatMap((message) => messageEntries(message, validity, config))
      .sort((a, b) => b.receivedAt - a.receivedAt);
  });
  return { checkedAt: Date.now(), entries };
}

export async function checkStatementMail(config: MailboxConfig, maxAge = mailCheckInterval) {
  if (state.pending) return state.pending;
  if (state.result && Date.now() - state.result.checkedAt < maxAge) return state.result;
  state.pending = discover(config);
  try {
    state.result = await state.pending;
    return state.result;
  } finally {
    state.pending = undefined;
  }
}

export function scheduleStatementMail() {
  const config = mailboxConfig();
  if (!config || state.timer) return;
  const check = () => {
    void checkStatementMail(config, 0).catch(() => console.error("Statement mailbox check failed."));
  };
  state.timer = setInterval(check, mailCheckInterval);
  state.timer.unref();
  check();
}

export async function downloadStatementEmail(config: MailboxConfig, id: string) {
  const scan = await checkStatementMail(config);
  const entry = scan.entries.find((item) => item.id === id);
  if (!entry) throw new StatementError("This statement is no longer listed. Check your mailbox again.");
  return withMailbox(config, async (client, validity) => {
    if (validity !== entry.validity) throw new StatementError("The mailbox changed. Check your mailbox again.");
    const message = await client.fetchOne(entry.uid, metadata, { uid: true });
    if (!message || !messageEntries(message, validity, config).some((item) => item.id === id)) {
      throw new StatementError("This attachment is no longer available in the statement mailbox.");
    }
    const { content } = await client.download(entry.uid, entry.part, { uid: true, maxBytes: maxStatementBytes + 1 });
    if (!content) throw new StatementError("The statement PDF couldn’t be downloaded.");
    const chunks: Buffer[] = [];
    let size = 0;
    for await (const chunk of content) {
      size += chunk.length;
      if (size > maxStatementBytes) throw new StatementError("This statement PDF is larger than 10 MB.");
      chunks.push(chunk);
    }
    return new Uint8Array(Buffer.concat(chunks, size));
  });
}
