import { MessageCircle, Phone } from "lucide-react";

type ContactTarget = { label: string; phone?: string | null; tone: string };

function digits(phone: string) {
  const value = phone.replace(/\D/g, "");
  return value.length === 9 ? `34${value}` : value;
}

function whatsapp(phone: string, orderCode: string) {
  const message = encodeURIComponent(`Hola, te contactamos desde PIKI Support por el pedido ${orderCode}.`);
  return `https://wa.me/${digits(phone)}?text=${message}`;
}

export default function SupportExtras({ orderCode, contacts }: { orderCode: string; contacts: ContactTarget[] }) {
  return <div className="mt-5 border-t border-white/15 pt-5">
    <p className="text-xs font-extrabold uppercase tracking-[.14em] text-[#bce1bc]">Contacto 1-clic</p>
    <div className="mt-3 space-y-2">
      {contacts.map((contact) => <div key={contact.label} className="flex items-center gap-2 rounded-xl bg-white/10 px-3 py-2.5">
        <span className="min-w-0 flex-1 truncate text-xs font-extrabold">{contact.label}</span>
        {contact.phone ? <>
          <a href={`tel:${contact.phone}`} aria-label={`Llamar a ${contact.label}`} className={`grid h-8 w-8 place-items-center rounded-lg ${contact.tone}`}><Phone className="h-4 w-4" /></a>
          <a href={whatsapp(contact.phone, orderCode)} target="_blank" rel="noreferrer" aria-label={`WhatsApp a ${contact.label}`} className="grid h-8 w-8 place-items-center rounded-lg bg-[#25d366] text-[#0c321d]"><MessageCircle className="h-4 w-4" /></a>
        </> : <span className="text-[11px] text-[#afc5ae]">Teléfono no disponible</span>}
      </div>)}
    </div>
  </div>;
}
