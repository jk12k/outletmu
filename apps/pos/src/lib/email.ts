import nodemailer from "nodemailer";

type SendEmailInput = {
  to: string;
  subject: string;
  text: string;
  html?: string;
};

type SmtpConfig = {
  host: string;
  port: number;
  user?: string;
  password?: string;
  from: string;
};

export function hasSmtpConfig() {
  return Boolean(getSmtpConfig());
}

export async function sendEmail({ to, subject, text, html }: SendEmailInput) {
  const config = getSmtpConfig();
  if (!config) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("SMTP is not configured.");
    }

    console.info(`[DEV EMAIL] To: ${to}`);
    console.info(`[DEV EMAIL] Subject: ${subject}`);
    console.info(`[DEV EMAIL] ${text}`);
    return { delivered: false };
  }

  const transporter = nodemailer.createTransport({
    host: config.host,
    port: config.port,
    secure: config.port === 465,
    ...(config.user && config.password
      ? {
          auth: {
            user: config.user,
            pass: config.password
          }
        }
      : {})
  });

  await transporter.sendMail({
    from: config.from,
    to,
    subject,
    text,
    html
  });

  return { delivered: true };
}

function getSmtpConfig(): SmtpConfig | null {
  const host = process.env.SMTP_HOST?.trim();
  const from = process.env.SMTP_FROM?.trim();
  const rawPort = process.env.SMTP_PORT?.trim() || "587";

  if (!host || !from) return null;

  const port = Number.parseInt(rawPort, 10);
  if (!Number.isInteger(port) || port <= 0) return null;

  return {
    host,
    port,
    user: process.env.SMTP_USER?.trim() || undefined,
    password: process.env.SMTP_PASSWORD || undefined,
    from
  };
}
