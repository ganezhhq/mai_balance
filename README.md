# Mai Balance

One Next.js application serves the UI and API. The project follows IamCandidate’s Next.js App Router, Tailwind, Base UI, Zod, and DynamoDB patterns. Route handlers call server-side services and repositories. The browser authenticates through an HTTP-only session cookie, and logout revokes the session in DynamoDB.

## Run locally

Use Node.js 22 or later.

```powershell
npm ci
npm run dev
```

Open [Mai Balance](http://localhost:3000). The development command starts the app and a loopback-only DynamoDB emulator. The emulator stores data under `.local/dynamodb`.

Open **Create account** on the sign-in page to register and sign in immediately. To provision an administrator from a second terminal, use the command below. In PowerShell 7, the password prompt masks your input and passes it through standard input.

```powershell
Read-Host "Choose a password of at least 15 characters" -MaskInput |
  npm run create-user -- admin@example.com "Your Name"
```

## Project layout

- `src/app` contains pages, the protected workspace, and API routes.
- `src/components` contains the shared UI primitives.
- `src/features/auth` contains the sign-in and sign-out UI.
- `src/server/auth` contains validation, session handling, services, and the DynamoDB repository.

The starter exposes `GET /api/health`, `POST /api/auth/login`, `GET /api/auth/me`, and `POST /api/auth/logout`.

## Shared workspaces

Your named workspace holds your existing financial records and statement inbox. Open the **Workspace** page to rename it or invite people directly. Members can view and edit its financial records. The statement inbox is accessible only to you. **New workspace** creates a separate space with its own records. Only the owner can invite people to a workspace.

Select **Invite people** and enter the recipient’s Mai Balance sign-in email. The recipient can accept or decline from **Workspace → Received invitations**. An accepted workspace opens immediately and appears in the workspace switcher. Invitations expire in seven days. People who are new to Mai Balance can create their account on the sign-in page before you invite them.

Owners can review invitation status under **Workspace → People and invitations**. **Cancel invite** withdraws a pending invitation. **Remove** revokes a member’s access and preserves the edits they made. The first visit to the Workspace page imports older invitations for existing accounts and restores the owner’s invitation history from records still stored in DynamoDB. This initial import uses DynamoDB Scan. Older invitations emailed to people who did not have an account can be sent again after the recipient registers.

For people to access Mai Balance outside your computer, run the app at an HTTPS address they can reach and set `APP_ORIGIN` to that address. Use the header switcher to pick your current workspace. Choose **Make default** next to any workspace under **Workspace → Your workspaces** to open it at your next sign-in.

## Axis Bank and SBI statement emails

Copy the `STATEMENT_MAIL_*` settings from `.env.example` into `.env.local` and uncomment them. Set `STATEMENT_MAIL_OWNER` to the sign-in email of an account provisioned by the administrator or created through an emailed invitation. Set `STATEMENT_MAIL_USER` to the mailbox login. Only the configured account can review these statements.

Use the mailbox provider’s IMAP host, TLS port, and app-specific password. The default host and port are for Gmail. [Google app password setup](https://support.google.com/mail/answer/185833)

Set the Axis and SBI sender values to the exact From addresses on genuine statements. Use a comma for multiple addresses from the same bank. To limit discovery to a separate IMAP folder or Gmail label, enter its name in `STATEMENT_MAIL_FOLDER`. The configured credential stays on the server.

Restart Mai Balance and open **Payments → Statement inbox**. When the server is running, it checks the mailbox every five minutes and lists recent matching PDF attachments from the past 90 days. It opens the mailbox in read-only mode and downloads an attachment when you choose to preview it.

Select **Review statement**, choose the bank account and date range, and enter the PDF password if required. Review the detected payments and select **Import selected**. You can reopen a reviewed statement for a different date range. Re-importing the same payments for the same bank account skips duplicates.

## Production configuration

Run `npm run build` and `npm start` with `APP_ORIGIN` set to the public HTTPS origin, `AWS_REGION` set to the table’s region, and `DYNAMODB_TABLE` set to the table name. Use the AWS SDK’s default credential chain. The table uses string keys `PK` and `SK`. Enable DynamoDB TTL on `ttl` to clean up expired session and login attempt records.
