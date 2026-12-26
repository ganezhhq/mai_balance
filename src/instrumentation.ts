export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs" && process.env.STATEMENT_MAIL_OWNER) {
    const { scheduleStatementMail } = await import("./server/payments/mailbox");
    scheduleStatementMail();
  }
}
