export function CheckoutReferralCode({ code, onChange }: { code: string; onChange: (code: string) => void }) {
  return (
    <section className="rounded-2xl border border-[#e9dfd5] bg-white p-4">
      <label htmlFor="checkout-referral-bonus" className="block text-sm font-extrabold">Código de bono de referido (opcional)</label>
      <input id="checkout-referral-bonus" value={code} onChange={event => onChange(event.target.value.toUpperCase())} maxLength={64} autoComplete="off" spellCheck={false} aria-describedby="checkout-referral-bonus-help" placeholder="Introduce el código de tu bono" className="mt-3 w-full rounded-xl border border-[#e1e7de] px-3 py-2.5 text-sm" />
      <p id="checkout-referral-bonus-help" className="mt-2 text-xs text-[#68756a]">Puedes usar un bono por pedido con al menos 15 € en productos. El descuento solo se aplica si PIKI lo confirma en el desglose; no es el código del enlace de invitación.</p>
      {code && <button type="button" onClick={() => onChange("")} className="mt-2 text-xs font-bold underline">Quitar código</button>}
    </section>
  );
}
