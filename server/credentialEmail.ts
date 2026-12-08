import nodemailer from "nodemailer";
import { passwordResetEmail } from "./emailTemplates";

type ResetEmailInput = {
  to: string;
  recipientName: string;
  resetUrl: string;
};

function smtpConfig() {
  const user = process.env.ZOHO_SMTP_USER || process.env.SMTP_USER;
  const password = process.env.ZOHO_SMTP_PASSWORD || process.env.SMTP_PASSWORD;
  const host = process.env.ZOHO_SMTP_HOST || process.env.SMTP_HOST;
  const port = Number(process.env.ZOHO_SMTP_PORT || process.env.SMTP_PORT || "465");
  const secure = (process.env.ZOHO_SMTP_SECURE || process.env.SMTP_SECURE || (port === 465 ? "true" : "false")) === "true";
  const from = process.env.PASSWORD_RESET_FROM_EMAIL || process.env.ZOHO_SMTP_FROM || user;

  if (!user || !password || !host || !Number.isInteger(port) || port < 1 || port > 65535 || !from) return null;
  return { user, password, host, port, secure, from };
}

/**
 * Sends transactional mail through the configured Zoho SMTP account.
 * No reset URL, token or password is logged by this module.
 */
export async function sendPasswordResetEmail(input: ResetEmailInput) {
  const config = smtpConfig();
  if (!config) return false;

  const template = passwordResetEmail(input);
  const transporter = nodemailer.createTransport({
    host: config.host,
    port: config.port,
    secure: config.secure,
    auth: { user: config.user, pass: config.password },
  });

  try {
    await transporter.sendMail({
      from: config.from,
      to: input.to,
      subject: template.subject,
      text: template.text,
      html: template.html,
    });
    return true;
  } catch (error) {
    console.error("Password reset email delivery failed", error instanceof Error ? error.message : "unknown error");
    return false;
  } finally {
    transporter.close();
  }
}
