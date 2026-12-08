import { PASSWORD_RESET_TTL_MINUTES } from "./passwordResetPolicy";

type PasswordResetTemplateInput = {
  recipientName: string;
  resetUrl: string;
};

function escapeHtml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export function passwordResetEmail(input: PasswordResetTemplateInput) {
  const recipientName = input.recipientName.trim() || "partner";
  const safeName = escapeHtml(recipientName);
  const safeUrl = escapeHtml(input.resetUrl);

  return {
    subject: "Restablece tu contraseña de PIKI Partner",
    text: [
      `Hola ${recipientName},`,
      "",
      "Hemos recibido una solicitud para restablecer la contraseña de tu cuenta de PIKI Partner.",
      "",
      `Abre este enlace para crear una contraseña nueva: ${input.resetUrl}`,
      "",
      `El enlace caduca en ${PASSWORD_RESET_TTL_MINUTES} minutos y solo puede utilizarse una vez.`,
      "Si no has solicitado este cambio, puedes ignorar este correo.",
      "",
      "PIKI Delivery",
    ].join("\n"),
    html: `<!doctype html>
<html lang="es">
  <body style="margin:0;background:#f5f7f2;color:#203654;font-family:Arial,Helvetica,sans-serif;line-height:1.55">
    <div style="max-width:600px;margin:0 auto;padding:32px 18px">
      <div style="background:#ffffff;border:1px solid #e1e9df;border-radius:18px;padding:32px;box-shadow:0 12px 30px rgba(32,54,84,.08)">
        <p style="margin:0 0 18px;color:#668a31;font-size:12px;font-weight:700;letter-spacing:.12em;text-transform:uppercase">PIKI Partner</p>
        <h1 style="margin:0 0 18px;color:#203654;font-size:28px;line-height:1.15">Crea una contraseña nueva</h1>
        <p style="margin:0 0 14px">Hola ${safeName},</p>
        <p style="margin:0 0 24px">Hemos recibido una solicitud para restablecer la contraseña de tu cuenta de PIKI Partner.</p>
        <p style="margin:0 0 28px"><a href="${safeUrl}" style="display:inline-block;border-radius:10px;background:#203654;color:#ffffff;padding:13px 20px;text-decoration:none;font-weight:700">Restablecer contraseña</a></p>
        <p style="margin:0 0 8px;color:#687990;font-size:13px">Este enlace caduca en ${PASSWORD_RESET_TTL_MINUTES} minutos y solo puede utilizarse una vez.</p>
        <p style="margin:0;color:#687990;font-size:13px">Si no has solicitado este cambio, puedes ignorar este correo.</p>
      </div>
      <p style="margin:18px 0 0;text-align:center;color:#8997a8;font-size:12px">PIKI Delivery · PIKI Partner</p>
    </div>
  </body>
</html>`,
  };
}
