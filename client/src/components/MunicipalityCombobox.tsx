import { useEffect, useId, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { MapPin, Search } from "lucide-react";
import { municipalityComboboxOptions, municipalityKey, queryMunicipalities, type Municipality } from "../lib/municipalities";

export function MunicipalityCombobox({ value, published, apiUrl, onChange }: { value: Municipality | null; published: Municipality[]; apiUrl: string; onChange: (value: Municipality | null) => void }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [debounced, setDebounced] = useState("");
  const [active, setActive] = useState(0);
  useEffect(() => { const timer = setTimeout(() => { setDebounced(query); setActive(0); }, 200); return () => clearTimeout(timer); }, [query]);
  const results = useQuery({ queryKey: ["piki-municipalities", apiUrl, debounced], queryFn: ({ signal }) => queryMunicipalities(apiUrl, debounced, signal), enabled: open, staleTime: 86_400_000, retry: false });
  const options = useMemo(() => municipalityComboboxOptions(results.data || [], [...published, ...(value ? [value] : [])], query, debounced), [results.data, published, value, query, debounced]);
  const choose = (place: Municipality | null) => { onChange(place); setQuery(""); setOpen(false); setActive(0); };
  return <div className="relative max-w-xl" onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false); }}>
    <label htmlFor={id} className="mb-2 block text-sm font-bold">Explorar municipio de España</label>
    <div className="flex items-center gap-2 rounded-xl border border-[#e9dfd5] bg-white px-3 py-2">
      <Search className="h-4 w-4 shrink-0 text-[#718073]" />
      <input id={id} role="combobox" aria-autocomplete="list" aria-controls={`${id}-list`} aria-expanded={open} aria-activedescendant={open && options[active] ? `${id}-option-${active}` : undefined} value={open ? query : value ? `${value.name}${value.province ? ` · ${value.province}` : ""}` : ""} placeholder="Busca municipio, provincia o código INE" maxLength={120} onFocus={() => { setOpen(true); setQuery(""); }} onChange={event => { setQuery(event.target.value); setOpen(true); }} onKeyDown={event => {
        if (event.key === "ArrowDown" || event.key === "ArrowUp") { event.preventDefault(); setOpen(true); setActive(current => Math.max(0, Math.min(options.length - 1, current + (event.key === "ArrowDown" ? 1 : -1)))); }
        if (event.key === "Escape") { setOpen(false); setQuery(""); }
        if (event.key === "Enter" && open && options[active]) { event.preventDefault(); choose(options[active]); }
      }} className="min-w-0 flex-1 bg-transparent text-sm outline-none" />
      <button type="button" onClick={() => choose(null)} className="text-xs font-bold underline">Según dirección</button>
    </div>
    {open && <div className="absolute z-30 mt-1 w-full overflow-hidden rounded-xl border border-[#e9dfd5] bg-white shadow-xl">
      {results.isFetching && <p role="status" className="p-3 text-xs">Buscando municipios…</p>}
      {results.isError && <p role="alert" className="p-3 text-xs">No se pudo cargar el catálogo municipal. Puedes reintentar.</p>}
      <ul id={`${id}-list`} role="listbox" className="max-h-64 overflow-y-auto">
        {options.map((p, index) => <li id={`${id}-option-${index}`} role="option" aria-selected={value ? municipalityKey(p) === municipalityKey(value) : false} key={municipalityKey(p)}><button type="button" tabIndex={-1} onMouseDown={event => event.preventDefault()} onClick={() => choose(p)} className={`flex w-full items-start gap-2 px-3 py-2 text-left text-sm ${active === index ? "bg-[#fff4be]" : "hover:bg-[#fff8d9]"}`}><MapPin className="mt-1 h-4 w-4 shrink-0" /><span><strong>{p.name}</strong><span className="block text-xs text-[#68746a]">{p.province || "Localidad de ficha publicada"}{p.code ? ` · INE ${p.code}` : ""}</span></span></button></li>)}
      </ul>
      {!options.length && !results.isFetching && <p role="status" className="p-3 text-sm">Sin municipios para esta búsqueda.</p>}
      <p className="border-t p-3 text-xs text-[#68746a]">Municipios INE, no todas las aldeas o barrios. Seleccionar no acredita cobertura ni reparto.</p>
    </div>}
    <p className="mt-2 text-xs text-[#68746a]">Explorar un municipio no cambia la dirección de entrega ni confirma reparto.</p>
  </div>;
}
