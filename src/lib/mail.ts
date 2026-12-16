import nodemailer, { type Transporter } from "nodemailer";
import { env } from "@/lib/env";

let transporter: Transporter | null | undefined;

function mailer(): Transporter | null {
  if (transporter === undefined) transporter = env.SMTP_URL ? nodemailer.createTransport(env.SMTP_URL) : null;
  return transporter;
}

export function isEmailConfigured() {
  return Boolean(env.SMTP_URL);
}

/** Sends an e-mail, or logs it when SMTP is not configured (development, air-gapped installs). */
export async function sendEmail(to: string, subject: string, text: string) {
  const transport = mailer();
  if (!transport) {
    // No user-provided value is written to the logs (log injection); invitation links are shown in the UI instead.
    console.info("[mail] SMTP is not configured: an e-mail was not sent. Set SMTP_URL to enable e-mail delivery.");
    return;
  }
  await transport.sendMail({ from: env.SMTP_FROM, to, subject, text });
}
