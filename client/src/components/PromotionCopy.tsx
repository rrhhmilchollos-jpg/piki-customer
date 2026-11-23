import { Copy } from "lucide-react";
import { useEffect, useId, useRef, useState, type RefObject } from "react";

export type CopyStatus = "idle" | "copied" | "manual";

/** A rejected or unavailable Clipboard API never reports a false success. */
export async function copyPromotionCode(code: string, clipboard?: Pick<Clipboard, "writeText">): Promise<CopyStatus> {
  if (!clipboard || typeof clipboard.writeText !== "function") return "manual";
  try {
    await clipboard.writeText(code);
    return "copied";
  } catch {
    return "manual";
  }
}

export function PromotionCopy({ code }: { code: string }) {
  const [status, setStatus] = useState<CopyStatus>("idle");
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (status === "manual") {
      input.current?.focus();
      input.current?.select();
    }
  }, [status]);
  const copy = async () => {
    try {
      const clipboard = typeof navigator === "undefined" ? undefined : navigator.clipboard;
      setStatus(await copyPromotionCode(code, clipboard));
    } catch {
      setStatus("manual");
    }
  };
  return <PromotionCopyView code={code} status={status} onCopy={copy} inputRef={input} />;
}

export function PromotionCopyView({ code, status, onCopy, inputRef }: { code: string; status: CopyStatus; onCopy: () => void; inputRef?: RefObject<HTMLInputElement | null> }) {
  const inputId = useId();
  return (
    <span className="inline-flex max-w-full flex-wrap items-center justify-center gap-x-2 gap-y-1">
      <button type="button" onClick={onCopy} aria-label={`Copiar código ${code}`} className="inline-flex min-h-9 items-center gap-1 rounded-md px-2 font-extrabold underline underline-offset-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#171715]">
        <Copy aria-hidden="true" className="h-3.5 w-3.5" /> Copiar {code}
      </button>
      <span role="status" aria-live="polite" className="text-xs font-bold">
        {status === "copied" ? "Código copiado" : status === "manual" ? "No se pudo copiar automáticamente. Selecciona y copia el código:" : ""}
      </span>
      {status === "manual" && <span className="inline-flex items-center gap-1"><label htmlFor={inputId} className="sr-only">Código de promoción para copiar manualmente</label><input ref={inputRef} id={inputId} readOnly value={code} onFocus={(event) => event.currentTarget.select()} className="w-32 rounded border border-[#806c25] bg-white px-2 py-1 text-center font-mono text-xs text-[#171715]" /></span>}
    </span>
  );
}
