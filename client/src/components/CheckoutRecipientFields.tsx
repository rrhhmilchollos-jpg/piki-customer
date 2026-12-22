import { checkoutRecipient } from "@/lib/customerCheckout";
import { checkoutEmail } from "@/lib/checkoutEmail";

type Props = { name: string; phone: string; email: string; emailRequired?: boolean; onName: (value: string) => void; onPhone: (value: string) => void; onEmail: (value: string) => void };
export function CheckoutRecipientFields({ name, phone, email, emailRequired = true, onName, onPhone, onEmail }: Props) {
  const invalid = Boolean(name.trim() && phone.trim() && !checkoutRecipient(name, phone));
  const invalidEmail = Boolean(email.trim() && !checkoutEmail(email));
  return <section className="rounded-2xl border border-[#e9dfd5] bg-white p-4">
    <p className="text-sm font-extrabold text-[#314037]">Datos para entregar tu pedido</p>
    <p className="mt-1 text-xs leading-relaxed text-[#718076]">Necesitamos estos datos para entregarte el pedido.</p>
    <label className="mt-3 block text-xs font-bold text-[#69756a]">Nombre de quien recibe
      <input type="text" name="recipientName" autoComplete="name" value={name} onChange={event => onName(event.target.value)} maxLength={160} required className="mt-1 w-full rounded-xl border border-[#e1e7de] bg-[#fbfdf8] px-3 py-2.5 text-sm font-medium text-[#171715] outline-none focus:border-[#FFD72E]" placeholder="Nombre y apellidos" />
    </label>
    <label className="mt-3 block text-xs font-bold text-[#69756a]">Teléfono móvil
      <input type="tel" name="recipientPhone" autoComplete="tel" value={phone} onChange={event => onPhone(event.target.value)} maxLength={40} required aria-invalid={invalid} aria-describedby="checkout-recipient-help" className="mt-1 w-full rounded-xl border border-[#e1e7de] bg-[#fbfdf8] px-3 py-2.5 text-sm font-medium text-[#171715] outline-none focus:border-[#FFD72E]" placeholder="+34 600 000 000" />
    </label>
    <p id="checkout-recipient-help" role={invalid ? "alert" : undefined} className="mt-2 text-xs text-[#69756a]">{invalid ? "Revisa el nombre y el móvil. Para España, escribe 9 cifras empezando por 6 o 7; para otro país, incluye su prefijo." : "Te contactaremos en este móvil si necesitamos coordinar la entrega."}</p>
    {emailRequired && <label className="mt-3 block text-xs font-bold text-[#69756a]">Correo electrónico (obligatorio)
      <input type="email" name="customerEmail" autoComplete="email" inputMode="email" autoCapitalize="none" spellCheck={false} value={email} onChange={event => onEmail(event.target.value)} maxLength={254} required aria-invalid={invalidEmail} aria-describedby="checkout-email-help" className="mt-1 w-full rounded-xl border border-[#e1e7de] bg-[#fbfdf8] px-3 py-2.5 text-sm font-medium text-[#171715] outline-none focus:border-[#FFD72E]" placeholder="tu@correo.es" />
    </label>}
    {emailRequired && <p id="checkout-email-help" role={invalidEmail ? "alert" : undefined} className="mt-2 text-xs text-[#69756a]">{invalidEmail ? "Escribe un correo válido para recibir la confirmación." : "Enviaremos la confirmación y el enlace de seguimiento a este correo. No se creará una cuenta."}</p>}
  </section>;
}

export function GuestCheckoutNotice() {
  return <section className="rounded-2xl border border-[#e9dfd5] bg-[#fff8d9] p-4">
    <p className="text-sm font-extrabold text-[#314037]">Pide como invitado</p>
    <p className="mt-1 text-xs leading-relaxed text-[#718076]">Completa tus datos de entrega y continúa al pago, sin registro. BIENVENIDA está retirada y no se aplica a cuentas nuevas ni antiguas; solo cuentan los descuentos confirmados en el desglose. <a href="/condiciones-bienvenida" className="underline" target="_blank" rel="noopener noreferrer">Ver condiciones</a></p>
    <button type="button" onClick={() => window.dispatchEvent(new CustomEvent("piki:open-customer-auth", { detail: { mode: "login" } }))} className="mt-3 text-xs font-extrabold underline">Ya tengo cuenta (opcional)</button>
  </section>;
}
