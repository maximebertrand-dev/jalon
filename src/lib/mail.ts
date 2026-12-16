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
    // Neutralise line breaks and control characters so user-provided values cannot forge log lines.
    const clean = (value: string) =>
      value
        .replace(/\n|\r/g, " ⏎ ")
        .replace(/[\u0000-\u001f\u007f]/g, "")
        .slice(0, 2000);
    console.info(`[mail] SMTP not configured, would send to ${clean(to)}: ${clean(subject)} — ${clean(text)}`);
    return;
  }
  await transport.sendMail({ from: env.SMTP_FROM, to, subject, text });
}
