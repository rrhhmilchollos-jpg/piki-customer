export function CheckoutReferralCode({ code, onChange }: { code: string; onChange: (code: string) => void }) {
  return (
    <section className="rounded-2xl border border-[#23262e] bg-[#12141a] p-4">
      <label htmlFor="checkout-referral-bonus" className="block text-sm font-extrabold text-white">Código de bono de referido (opcional)</label>
      <input id="checkout-referral-bonus" value={code} onChange={event => onChange(event.target.value.toUpperCase())} maxLength={64} autoComplete="off" spellCheck={false} aria-describedby="checkout-referral-bonus-help" placeholder="Introduce el código de tu bono" className="mt-3 w-full rounded-xl border border-[#2c2f36] bg-[#171a20] px-3 py-2.5 text-sm text-white placeholder:text-[#7d8593] focus:border-[#f5a623] outline-none" />
      <p id="checkout-referral-bonus-help" className="mt-2 text-xs text-[#a7adb8]">Puedes usar un bono por pedido con al menos 15 € en productos. El descuento solo se aplica si PIKI lo confirma en el desglose; no es el código del enlace de invitación.</p>
      {code && <button type="button" onClick={() => onChange("")} className="mt-2 text-xs font-bold text-[#f5a623] underline">Quitar código</button>}
    </section>
  );
}
