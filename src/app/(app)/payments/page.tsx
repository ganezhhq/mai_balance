import type { Metadata } from "next";
import { PaymentsView } from "@/features/payments/payments-view";
import { requireWorkspace } from "@/server/workspaces/http";
import { bankAccountRepository } from "@/server/balance/repository";
import { mailboxConfigFor } from "@/server/payments/mailbox-config";
import { paymentsRepository } from "@/server/payments/repository";

export const metadata: Metadata = { title: "Payments" };

export default async function PaymentsPage() {
  const { scope, user, personal } = await requireWorkspace();
  const [accounts, payments] = await Promise.all([
    bankAccountRepository.list(scope),
    paymentsRepository.list(scope),
  ]);

  const mailEnabled = personal && Boolean(mailboxConfigFor(user));
  return <PaymentsView accounts={accounts} payments={payments} mailEnabled={mailEnabled} showMailSetup={personal && user.role === "admin"} />;
}
