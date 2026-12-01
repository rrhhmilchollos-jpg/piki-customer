import type { PostgisOperationalRepository } from "./postgisOperationalRepository";

export type DispatchWorker = { stop: () => void; runOnce: () => Promise<void> };

export function startPostgisDispatchWorker(repository: PostgisOperationalRepository): DispatchWorker | null {
  if (process.env.PIKI_DISPATCH_WORKER_ENABLED !== "true") return null;
  const intervalMs = Math.max(5_000, Number(process.env.PIKI_DISPATCH_POLL_MS ?? 5_000));
  let running = false;
  const runOnce = async () => {
    if (running) return;
    running = true;
    try {
      const orders = await repository.listDispatchOrders();
      for (const order of orders) {
        try { await repository.dispatchOne(order); }
        catch (error) { console.error(`[Dispatch] order ${order.id} failed`, error); }
      }
    } finally { running = false; }
  };
  const timer = setInterval(() => void runOnce(), intervalMs);
  void runOnce();
  return { stop: () => clearInterval(timer), runOnce };
}
