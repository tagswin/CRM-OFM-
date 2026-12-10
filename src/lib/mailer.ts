import nodemailer from "nodemailer";

type Mail = { to: string; subject: string; text: string };

export async function sendMail(mail: Mail): Promise<void> {
  const from = process.env.EMAIL_FROM || process.env.SMTP_FROM || "Roster <noreply@localhost>";
  if (process.env.RESEND_API_KEY) {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ from, to: [mail.to], subject: mail.subject, text: mail.text }),
    });
    if (!res.ok) throw new Error("L'envoi de l'email a échoué.");
    return;
  }
  if (process.env.SMTP_HOST) {
    const transport = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT || 587),
      secure: Number(process.env.SMTP_PORT || 587) === 465,
      auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS || "" } : undefined,
    });
    await transport.sendMail({ from, to: mail.to, subject: mail.subject, text: mail.text });
    return;
  }
  if (process.env.NODE_ENV !== "production") {
    console.info(`[roster mail] to=${mail.to} subject=${mail.subject}\n${mail.text}`);
    return;
  }
  throw new Error("L'envoi de l'email a échoué.");
}
