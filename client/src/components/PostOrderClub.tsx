import { useEffect, useState } from "react";
import { fetchWheelState, type WheelState } from "@/lib/pikiClub";
import { PikiWheel } from "@/components/PikiWheel";

/**
 * Shows the prize wheel right where the Customer has just received the order.
 * It only renders when the API confirms this exact order still has its spin
 * available, so the wheel never appears twice or on a cancelled order.
 */
export function PostOrderClub({ orderId }: { orderId: string }) {
  const [state, setState] = useState<WheelState | null>(null);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    let active = true;
    fetchWheelState().then((next) => { if (active) setState(next); }).catch(() => undefined);
    return () => { active = false; };
  }, [orderId]);

  if (!state?.canSpin || !state.order || state.order.id !== orderId || dismissed) return null;

  return (
    <section className="mt-5">
      <PikiWheel orderId={state.order.id} compact onFinished={() => setDismissed(true)} />
    </section>
  );
}
