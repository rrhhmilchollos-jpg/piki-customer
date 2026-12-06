import { checkoutRecipient } from "@/lib/customerCheckout";

type Props = { name: string; phone: string; email?: string; guest?: boolean; onName: (value: string) => void; onPhone: (value: string) => void; onEmail?: (value: string) => void };
export function CheckoutRecipientFields({ name, phone, email = "", guest = false, onName, onPhone, onEmail }: Props) {
  const invalid = Boolean(name.trim() && phone.trim() && !checkoutRecipient(name, phone));
  return <section className="rounded-2xl border border-[#e9dfd5] bg-white p-4">
    <p className="text-sm font-extrabold text-[#314037]">Datos para entregar tu pedido</p>
    <p className="mt-1 text-xs leading-relaxed text-[#718076]">Necesitamos estos datos para entregarte el pedido. Puedes continuar sin crear una cuenta.</p>
    {guest && <label className="mt-3 block text-xs font-bold text-[#69756a]">Correo electrónico para confirmación y seguimiento
      <input type="email" name="customerEmail" autoComplete="email" value={email} onChange={event => onEmail?.(event.target.value)} maxLength={254} required aria-describedby="checkout-email-help" className="mt-1 w-full rounded-xl border border-[#e1e7de] bg-[#fbfdf8] px-3 py-2.5 text-sm font-medium text-[#171715] outline-none focus:border-[#FFD72E]" placeholder="nombre@ejemplo.com" />
      <span id="checkout-email-help" className="mt-1 block font-normal text-[#718076]">Te enviaremos la confirmación y el enlace de seguimiento del pedido.</span>
    </label>}
    <label className="mt-3 block text-xs font-bold text-[#69756a]">Nombre de quien recibe
      <input type="text" name="recipientName" autoComplete="name" value={name} onChange={event => onName(event.target.value)} maxLength={160} required className="mt-1 w-full rounded-xl border border-[#e1e7de] bg-[#fbfdf8] px-3 py-2.5 text-sm font-medium text-[#171715] outline-none focus:border-[#FFD72E]" placeholder="Nombre y apellidos" />
    </label>
    <label className="mt-3 block text-xs font-bold text-[#69756a]">Teléfono móvil
      <input type="tel" name="recipientPhone" autoComplete="tel" value={phone} onChange={event => onPhone(event.target.value)} maxLength={40} required aria-invalid={invalid} aria-describedby="checkout-recipient-help" className="mt-1 w-full rounded-xl border border-[#e1e7de] bg-[#fbfdf8] px-3 py-2.5 text-sm font-medium text-[#171715] outline-none focus:border-[#FFD72E]" placeholder="+34 600 000 000" />
    </label>
    <p id="checkout-recipient-help" role={invalid ? "alert" : undefined} className="mt-2 text-xs text-[#69756a]">{invalid ? "Revisa el nombre y el móvil. Para España, escribe 9 cifras empezando por 6 o 7; para otro país, incluye su prefijo." : "Te contactaremos en este móvil si necesitamos coordinar la entrega."}</p>
  </section>;
}

export function GuestCheckoutNotice() {
  return <section className="rounded-2xl border border-[#e9dfd5] bg-[#fff8d9] p-4">
    <p className="text-sm font-extrabold text-[#314037]">Pide como invitado</p>
    <p className="mt-1 text-xs leading-relaxed text-[#718076]">Completa tus datos de entrega y continúa al pago, sin registro. BIENVENIDA solo está disponible para cuentas elegibles; verás cualquier descuento confirmado en el desglose.</p>
    <button type="button" onClick={() => window.dispatchEvent(new CustomEvent("piki:open-customer-auth", { detail: { mode: "login" } }))} className="mt-3 text-xs font-extrabold underline">Ya tengo cuenta (opcional)</button>
  </section>;
}
