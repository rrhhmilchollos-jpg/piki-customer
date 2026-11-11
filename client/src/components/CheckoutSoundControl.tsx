import { Volume2, VolumeX } from "lucide-react";

type Props = {
  soundEnabled: boolean;
  soundUnavailable: boolean;
  onToggle: () => void;
};

export function CheckoutSoundControl({ soundEnabled, soundUnavailable, onToggle }: Props) {
  const Icon = soundEnabled ? Volume2 : VolumeX;
  return (
    <section className="mt-4 rounded-xl border border-[#e9dfd5] bg-white p-3" aria-label="Sonido de espera del checkout">
      <button
        type="button"
        aria-pressed={soundEnabled}
        aria-describedby="checkout-sound-description"
        onClick={onToggle}
        className="flex w-full items-center justify-center gap-2 rounded-lg border border-[#e8d26a] bg-[#fff8d4] px-3 py-2 text-sm font-bold text-[#665300]"
      >
        <Icon className="h-4 w-4" aria-hidden="true" />
        {soundEnabled ? "Silenciar sonido de espera" : "Activar sonido de espera PIKI"}
      </button>
      <p id="checkout-sound-description" className="mt-2 text-xs leading-relaxed text-[#68756a]">
        Opcional. Solo mientras se inicia el checkout, hasta 30 s. No indica que el pago esté confirmado.
      </p>
      {soundUnavailable && <p role="status" className="mt-2 text-xs text-[#68756a]">El sonido no está disponible. Puedes continuar el pago sin audio.</p>}
    </section>
  );
}
