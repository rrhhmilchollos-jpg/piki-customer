import { checkoutRecipient } from "@/lib/customerCheckout";
import { checkoutEmail } from "@/lib/checkoutEmail";

type Props = { name: string; alias?: string; phone: string; email: string; emailRequired?: boolean; onName: (value: string) => void; onAlias?: (value: string) => void; onPhone: (value: string) => void; onEmail: (value: string) => void };
export function CheckoutRecipientFields({ name, alias, phone, email, emailRequired = true, onName, onAlias, onPhone, onEmail }: Props) {
  const invalid = Boolean(name.trim() && phone.trim() && !checkoutRecipient(name, phone));
  const invalidEmail = Boolean(email.trim() && !checkoutEmail(email));
  return <section aria-label="Tus datos">
    <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#a7adb8]">Tus datos {emailRequired ? "(sin registro)" : ""}</p>
    <p className="mt-1 text-xs leading-relaxed text-[#f5a623]">Para que el rider pueda contactarte</p>
    <label className="mt-3 block text-xs font-bold text-[#a7adb8]">Nombre completo
      <input type="text" name="recipientName" autoComplete="name" value={name} onChange={event => onName(event.target.value)} maxLength={160} required className="mt-1 w-full rounded-xl border border-[#2c2f36] bg-[#171a20] px-3 py-2.5 text-sm font-medium text-white outline-none placeholder:text-[#7d8593] focus:border-[#f5a623]" placeholder="Nombre y apellidos" />
    </label>
    <label className="mt-3 block text-xs font-bold text-[#a7adb8]">Alias visible para el rider <span className="font-normal text-[#7d8593]">(opcional)</span>
      <input type="text" name="recipientAlias" autoComplete="nickname" value={alias || ""} onChange={event => onAlias?.(event.target.value)} maxLength={80} className="mt-1 w-full rounded-xl border border-[#2c2f36] bg-[#171a20] px-3 py-2.5 text-sm font-medium text-white outline-none placeholder:text-[#7d8593] focus:border-[#f5a623]" placeholder="Ej.: María, Casa 2…" />
    </label>
    <p className="mt-2 text-xs text-[#a7adb8]">Si lo indicas, el rider y el ticket verán este alias en vez de tu nombre completo. PIKI conservará tus datos internos para la cuenta, facturación y soporte.</p>
    <label className="mt-3 block text-xs font-bold text-[#a7adb8]">Teléfono móvil
      <input type="tel" name="recipientPhone" autoComplete="tel" value={phone} onChange={event => onPhone(event.target.value)} maxLength={40} required aria-invalid={invalid} aria-describedby="checkout-recipient-help" className="mt-1 w-full rounded-xl border border-[#2c2f36] bg-[#171a20] px-3 py-2.5 text-sm font-medium text-white outline-none placeholder:text-[#7d8593] focus:border-[#f5a623]" placeholder="+34 600 000 000" />
    </label>
    <p id="checkout-recipient-help" role={invalid ? "alert" : undefined} className="mt-2 text-xs text-[#a7adb8]">{invalid ? "Revisa el nombre y el móvil. Para España, escribe 9 cifras empezando por 6 o 7; para otro país, incluye su prefijo." : "Te contactaremos en este móvil si necesitamos coordinar la entrega."}</p>
    {emailRequired && <label className="mt-3 block text-xs font-bold text-[#a7adb8]">Correo electrónico (obligatorio)
      <input type="email" name="customerEmail" autoComplete="email" inputMode="email" autoCapitalize="none" spellCheck={false} value={email} onChange={event => onEmail(event.target.value)} maxLength={254} required aria-invalid={invalidEmail} aria-describedby="checkout-email-help" className="mt-1 w-full rounded-xl border border-[#2c2f36] bg-[#171a20] px-3 py-2.5 text-sm font-medium text-white outline-none placeholder:text-[#7d8593] focus:border-[#f5a623]" placeholder="tu@correo.es" />
    </label>}
    {emailRequired && <p id="checkout-email-help" role={invalidEmail ? "alert" : undefined} className="mt-2 text-xs text-[#a7adb8]">{invalidEmail ? "Escribe un correo válido para recibir la confirmación." : "Enviaremos la confirmación y el enlace de seguimiento a este correo. No se creará una cuenta."}</p>}
  </section>;
}

export function GuestCheckoutNotice() {
  return <section className="rounded-2xl border border-[#2c2f36] bg-[#171a20] p-4">
    <p className="text-sm font-extrabold text-white">Pide como invitado</p>
    <button type="button" onClick={() => window.dispatchEvent(new CustomEvent("piki:open-customer-auth", { detail: { mode: "login" } }))} className="mt-3 text-xs font-extrabold underline">Ya tengo cuenta (opcional)</button>
  </section>;
}
