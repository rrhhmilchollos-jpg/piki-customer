import { isValidElement, type ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import JoinPiki from "./JoinPiki";
import { joinDictionaries, joinLanguages } from "./join-i18n/messages";
import { getJoinLanguage } from "./join-i18n/useJoinI18n";
import { PIKI_LANGUAGE_CHANGE_EVENT, PIKI_LANGUAGE_STORAGE_KEY, savePikiLanguage } from "@/lib/localization";

// Deliberately use a small deterministic hook harness, not a browser/DOM or an
// extra dependency. It invokes the real component handlers and page helpers.
// All effects, state and requests are local; fetch is always a mandatory mock.
const hooks = vi.hoisted(() => ({
  contexts: new Map<string, { slots: any[]; index: number }>(),
  active: null as null | { slots: any[]; index: number },
  effects: [] as Array<() => void>,
}));
vi.mock("react", async importOriginal => {
  const actual = await importOriginal<typeof import("react")>();
  const slot = () => {
    if (!hooks.active) throw new Error("Hook called outside the test harness");
    return { slots: hooks.active.slots, index: hooks.active.index++ };
  };
  const same = (a: unknown[] | undefined, b: unknown[] | undefined) => a && b && a.length === b.length && a.every((value, index) => Object.is(value, b[index]));
  return {
    ...actual,
    useState(initial: any) {
      const { slots, index } = slot();
      if (!(index in slots)) slots[index] = typeof initial === "function" ? initial() : initial;
      return [slots[index], (value: any) => { slots[index] = typeof value === "function" ? value(slots[index]) : value; }];
    },
    useRef(initial: any) {
      const { slots, index } = slot();
      return slots[index] ??= { current: initial };
    },
    useCallback(callback: any, dependencies: unknown[]) {
      const { slots, index } = slot();
      if (!slots[index] || !same(slots[index].dependencies, dependencies)) slots[index] = { callback, dependencies };
      return slots[index].callback;
    },
    useEffect(callback: () => void | (() => void), dependencies?: unknown[]) {
      const { slots, index } = slot();
      const previous = slots[index];
      if (!previous || !same(previous.dependencies, dependencies)) {
        const effect = { dependencies, cleanup: undefined as void | (() => void) };
        slots[index] = effect;
        hooks.effects.push(() => { previous?.cleanup?.(); effect.cleanup = callback(); });
      }
    },
  };
});
vi.mock("wouter", async () => {
  const { createElement } = await import("react");
  return { Link: (props: any) => createElement("a", props) };
});
vi.mock("sonner", () => ({ toast: { error: vi.fn(() => "mock-error-toast"), success: vi.fn(() => "mock-success-toast") } }));
import { toast } from "sonner";

type TestNode = { type: string; props: Record<string, any>; children: Array<TestNode | string> };
function expand(element: ReactNode, path: string): Array<TestNode | string> {
  if (element === null || element === undefined || typeof element === "boolean") return [];
  if (Array.isArray(element)) return element.flatMap((child, index) => expand(child, `${path}.${index}`));
  if (typeof element === "string" || typeof element === "number") return [String(element)];
  if (!isValidElement<Record<string, any>>(element)) return [];
  if (typeof element.type === "function") {
    const context = hooks.contexts.get(path) ?? { slots: [], index: 0 };
    hooks.contexts.set(path, context);
    context.index = 0;
    const previous = hooks.active;
    hooks.active = context;
    let result: ReactNode;
    try { result = (element.type as (props: any) => ReactNode)(element.props); }
    finally { hooks.active = previous; }
    return expand(result, `${path}.render`);
  }
  if (typeof element.type !== "string") return []; // Decorative forwarded icons.
  return [{ type: element.type, props: element.props, children: expand(element.props.children, `${path}.children`) }];
}
function render(): TestNode {
  const context = hooks.contexts.get("page") ?? { slots: [], index: 0 };
  hooks.contexts.set("page", context);
  context.index = 0;
  hooks.active = context;
  let result: ReactNode;
  try { result = JoinPiki(); } finally { hooks.active = null; }
  const tree = expand(result, "root")[0] as TestNode;
  hooks.effects.splice(0).forEach(effect => effect());
  return tree;
}
function nodes(tree: TestNode): TestNode[] {
  return [tree, ...tree.children.flatMap(child => typeof child === "string" ? [] : nodes(child))];
}
function text(tree: TestNode): string { return tree.children.map(child => typeof child === "string" ? child : text(child)).join(""); }
function byId(tree: TestNode, id: string): TestNode {
  const node = nodes(tree).find(candidate => candidate.props.id === id);
  if (!node) throw new Error(`Missing #${id}`);
  return node;
}
function input(tree: TestNode, label: string): TestNode {
  const node = nodes(tree).find(candidate => candidate.type === "label" && text(candidate).trim() === label);
  if (!node) throw new Error(`Missing label ${label}`);
  return nodes(node).find(candidate => candidate.type === "input")!;
}
function change(node: TestNode, value: string | boolean): void {
  node.props.onChange({ target: typeof value === "boolean" ? { checked: value } : { value } });
}
function form(tree: TestNode, target: "riders" | "partners"): TestNode {
  return nodes(byId(tree, target)).find(candidate => candidate.type === "form")!;
}
async function settle(): Promise<TestNode> {
  for (let index = 0; index < 8; index++) await Promise.resolve();
  return render();
}
function choose(tree: TestNode, target: "riders" | "partners"): TestNode {
  const button = nodes(tree).find(node => node.type === "button" && node.props["data-join-target"] === target);
  if (!button) throw new Error(`Missing ${target} choice`);
  button.props.onClick();
  return render();
}

const operational = {
  code: "46257", name: "Xàtiva", provinceCode: "46", zoneSlug: "xativa-centre",
  acceptingRiders: true, acceptingPartners: true, priorityRecruitment: true,
  coverage: "partial", coverageCheck: "coordinates_required", intakeMode: "operational_area", aliases: ["Játiva"],
};
const national = { ...operational, zoneSlug: null, priorityRecruitment: false, coverage: "not_operational", coverageCheck: "not_operational", intakeMode: "national_interest" };
const areasPayload = { provinces: [{ code: "46", name: "València", localities: [operational, national] }] };
const operationalKey = JSON.stringify([operational.code, operational.zoneSlug]);
const nationalKey = JSON.stringify([national.code, null]);
const receipt = { lead: { id: "mock-lead", status: "received" } };
let fetchMock: ReturnType<typeof vi.fn>;
let replaceState: ReturnType<typeof vi.fn>;
let storage: Map<string, string>;
let honeypot: string;
let fakeUrl: URL;

beforeEach(() => {
  hooks.contexts.clear(); hooks.effects = []; hooks.active = null;
  vi.clearAllMocks();
  fakeUrl = new URL("https://pikidelivery.com/unete");
  storage = new Map(); honeypot = "";
  const events = new EventTarget();
  replaceState = vi.fn((_state, _title, path: string) => { fakeUrl.href = new URL(path, fakeUrl).href; });
  vi.stubGlobal("window", {
    location: fakeUrl, history: { state: { preserved: true }, replaceState },
    setTimeout, clearTimeout,
    addEventListener: events.addEventListener.bind(events), removeEventListener: events.removeEventListener.bind(events), dispatchEvent: events.dispatchEvent.bind(events),
  });
  vi.stubGlobal("location", fakeUrl);
  vi.stubGlobal("document", { documentElement: { lang: "", dataset: {} }, getElementById: vi.fn(() => null) });
  vi.stubGlobal("localStorage", { getItem: (key: string) => storage.get(key) ?? null, setItem: (key: string, value: string) => storage.set(key, value) });
  vi.stubGlobal("requestAnimationFrame", vi.fn(() => 1));
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
  vi.stubGlobal("FormData", class { get() { return honeypot; } });
  fetchMock = vi.fn(async (_url: string, init?: RequestInit) => ({ ok: true, json: async () => init?.method === "POST" ? receipt : areasPayload }));
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => {
  hooks.contexts.forEach(context => context.slots.forEach(slot => slot?.cleanup?.()));
  vi.useRealTimers(); vi.unstubAllGlobals();
});

async function ready(search = ""): Promise<TestNode> {
  fakeUrl.search = search;
  render();
  return settle();
}
async function fill(target: "riders" | "partners", code = "es", localityKey = operationalKey): Promise<TestNode> {
  const dictionary = joinDictionaries[code as keyof typeof joinDictionaries];
  let tree = choose(render(), target);
  change(input(byId(tree, target), dictionary[target === "riders" ? "join.rider.fields.name" : "join.partner.fields.name"]), "Nombre ya escrito");
  tree = render();
  change(input(byId(tree, target), dictionary[target === "riders" ? "join.rider.fields.email" : "join.partner.fields.email"]), "mock@example.invalid");
  tree = render(); change(input(byId(tree, target), dictionary["join.fields.phone"]), "+34 600000000");
  tree = render();
  if (target === "riders") {
    change(input(byId(tree, target), dictionary["join.rider.fields.availability"]), "Lunes por la mañana, texto mío");
    tree = render();
    const vehicle = nodes(byId(tree, target)).find(candidate => candidate.type === "select" && !candidate.props.id)!;
    change(vehicle, "motorcycle");
  }
  tree = render();
  change(byId(tree, target === "riders" ? "rider-province" : "partner-province"), "46");
  tree = render();
  change(byId(tree, target === "riders" ? "rider-locality" : "partner-locality"), localityKey);
  tree = render();
  for (let boxIndex = 0; boxIndex < 2; boxIndex++) {
    const fresh = nodes(byId(render(), target)).filter(candidate => candidate.props.type === "checkbox");
    change(fresh[boxIndex]!, true);
  }
  return render();
}
async function submit(tree: TestNode, target: "riders" | "partners"): Promise<TestNode> {
  await form(tree, target).props.onSubmit({ preventDefault: vi.fn(), currentTarget: {} });
  return settle();
}

describe("JoinPiki · idiomas y contrato con solicitudes simuladas", () => {
  it("muestra una elección inicial y nunca renderiza los dos formularios a la vez", async () => {
    let tree = await ready();
    expect(nodes(tree).some(node => node.props.id === "riders" || node.props.id === "partners")).toBe(false);
    tree = choose(tree, "riders");
    expect(byId(tree, "riders")).toBeDefined();
    expect(() => byId(tree, "partners")).toThrow("Missing #partners");
    tree = choose(tree, "partners");
    expect(byId(tree, "partners")).toBeDefined();
    expect(() => byId(tree, "riders")).toThrow("Missing #riders");
  });

  it("prioriza ?lang=, normaliza, persiste y cae a español para valores no admitidos", async () => {
    storage.set(PIKI_LANGUAGE_STORAGE_KEY, "de");
    expect(getJoinLanguage("")).toBe("de");
    expect(getJoinLanguage("?lang=FR")).toBe("fr");
    expect(getJoinLanguage("?lang=xx")).toBe("es");
    storage.set(PIKI_LANGUAGE_STORAGE_KEY, "ca");
    expect(getJoinLanguage("")).toBe("es");
    const tree = await ready("?lang=PT");
    expect(tree.props.lang).toBe("pt");
    expect(document.documentElement.lang).toBe("pt");
    expect(storage.get(PIKI_LANGUAGE_STORAGE_KEY)).toBe("pt");
  });

  it("ofrece los seis vehículos solicitados en el formulario y los traduce en todos los idiomas", async () => {
    const tree = choose(await ready(), "riders");
    const selector = nodes(byId(tree, "riders")).find(node => node.type === "select" && !node.props.id)!;
    const values = nodes(selector).filter(node => node.type === "option").map(node => node.props.value);
    for (const vehicle of ["bicycle", "electric_bike", "electric_scooter", "motorbike", "motorcycle", "car"]) expect(values).toContain(vehicle);
    for (const { code } of joinLanguages) for (const vehicle of ["bicycle", "motorbike"]) {
      expect(joinDictionaries[code][`join.vehicles.${vehicle}` as keyof typeof joinDictionaries.es]).toBeTruthy();
    }
  });

  it.each(["#riders", "#partners"])("conserva %s, todos los datos, consentimientos, búsqueda y selecciones al recorrer seis idiomas", async hash => {
    fakeUrl.hash = hash;
    let tree = await ready("?campaign=local&lang=es");
    tree = await fill("riders");
    change(byId(tree, "rider-locality-search"), "Játiva"); tree = render();
    const before = nodes(tree).filter(node => node.type === "input" || (node.type === "select" && node.props.id !== "join-language"))
      .map(node => ({ value: node.props.value, checked: node.props.checked, required: node.props.required, maxLength: node.props.maxLength, type: node.props.type, name: node.props.name }));
    expect(nodes(byId(tree, "join-language")).filter(node => node.type === "option").map(text)).toEqual(joinLanguages.map(language => language.label));
    expect(byId(tree, "join-language").props["aria-describedby"]).toBe("join-language-notice");
    for (const { code } of joinLanguages) {
      change(byId(tree, "join-language"), code); tree = render();
      expect(tree.props.lang).toBe(code);
      expect(text(tree)).toContain(joinDictionaries[code]["join.privacy.link"]);
      expect(fakeUrl.hash).toBe(hash);
      expect(fakeUrl.searchParams.get("campaign")).toBe("local");
      expect(fakeUrl.searchParams.get("lang")).toBe(code);
      expect(storage.get(PIKI_LANGUAGE_STORAGE_KEY)).toBe(code);
      const after = nodes(tree).filter(node => node.type === "input" || (node.type === "select" && node.props.id !== "join-language"))
        .map(node => ({ value: node.props.value, checked: node.props.checked, required: node.props.required, maxLength: node.props.maxLength, type: node.props.type, name: node.props.name }));
      expect(after).toEqual(before);
      expect(byId(tree, "rider-locality").props.value).toBe(operationalKey);
    }
    change(byId(tree, "join-language"), "es"); tree = render();
    tree = await fill("partners", "es", nationalKey);
    expect(byId(tree, "partner-locality").props.value).toBe(nationalKey);
    tree = choose(tree, "riders");
    expect(byId(tree, "rider-locality").props.value).toBe(operationalKey);
    expect(fetchMock).toHaveBeenCalledTimes(1); // Changing language never fetches or submits.
    expect(replaceState).toHaveBeenCalledWith({ preserved: true }, "", expect.stringContaining(hash));
  });

  it.each(joinLanguages)("$code mantiene payload canónico para riders y partners, incluido interés nacional", async ({ code }) => {
    let tree = await ready(`?lang=${code}`);
    tree = await fill("riders", code);
    tree = await submit(tree, "riders");
    expect(text(byId(tree, "riders"))).toContain(joinDictionaries[code]["join.status.receivedHeading"]);
    tree = await fill("partners", code, nationalKey);
    tree = await submit(tree, "partners");
    const posts = fetchMock.mock.calls.filter(([, init]) => init?.method === "POST");
    expect(posts).toHaveLength(2);
    expect(posts[0][0]).toBe("https://api.pikidelivery.com/api/v1/public/rider-leads");
    expect(posts[1][0]).toBe("https://api.pikidelivery.com/api/v1/public/partner-leads");
    expect(JSON.parse(String(posts[0][1]?.body))).toEqual({
      name: "Nombre ya escrito", email: "mock@example.invalid", phone: "+34 600000000", vehicle: "motorcycle", employmentStatus: "indiferente", availability: "Lunes por la mañana, texto mío", privacyNoticeAccepted: true, responsibleDeclarationAccepted: true,
      city: "Xàtiva", provinceCode: "46", localityCode: "46257", requestedZoneSlug: "xativa-centre", website: "",
    });
    expect(JSON.parse(String(posts[1][1]?.body))).toEqual({
      name: "Nombre ya escrito", email: "mock@example.invalid", phone: "+34 600000000", privacyNoticeAccepted: true, responsibleDeclarationAccepted: true,
      city: "Xàtiva", provinceCode: "46", localityCode: "46257", website: "",
    });
    expect(toast.success).toHaveBeenCalledWith(joinDictionaries[code]["join.status.receivedToast"], expect.objectContaining({ description: joinDictionaries[code]["join.partner.receiptFallback"] }));
  });

  it.each(joinLanguages)("$code conserva datos y muestra fallback traducido para errores remotos desconocidos", async ({ code }) => {
    let tree = await ready(`?lang=${code}`); tree = await fill("riders", code);
    fetchMock.mockResolvedValueOnce({ ok: false, json: async () => ({ error: "INVALID_RECRUITMENT_AREA" }) });
    tree = await submit(tree, "riders");
    const alerts = nodes(byId(tree, "riders")).filter(node => node.props.role === "alert");
    expect(alerts).toHaveLength(1);
    expect(text(alerts[0])).toBe(`${joinDictionaries[code]["join.errors.submitFallback"]} INVALID_RECRUITMENT_AREA`);
    expect(input(byId(tree, "riders"), joinDictionaries[code]["join.rider.fields.name"]).props.value).toBe("Nombre ya escrito");
    expect(nodes(byId(tree, "riders")).filter(node => node.props.type === "checkbox").every(node => node.props.checked === true)).toBe(true);
    expect(toast.success).not.toHaveBeenCalled();
  });

  it("un 2xx sin recibo válido no muestra éxito y retraduce el error propio ya visible sin reenviar", async () => {
    let tree = await ready(); tree = await fill("riders");
    fetchMock.mockResolvedValueOnce({ ok: true, json: async () => ({ message: "ok" }) });
    tree = await submit(tree, "riders");
    expect(text(tree)).toContain(joinDictionaries.es["join.receipt.errors.unconfirmed"]);
    change(byId(tree, "join-language"), "fr"); tree = render();
    expect(text(tree)).toContain(joinDictionaries.fr["join.receipt.errors.unconfirmed"]);
    expect(toast.error).toHaveBeenLastCalledWith(joinDictionaries.fr["join.errors.submitToast"], expect.objectContaining({ id: "mock-error-toast", description: joinDictionaries.fr["join.receipt.errors.unconfirmed"] }));
    expect(form(tree, "riders")).toBeDefined();
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(toast.success).not.toHaveBeenCalled();
  });

  it("mantiene privacidad, área y honeypot como barreras sin relajar validación", async () => {
    let tree = choose(await ready("?lang=de"), "riders");
    expect(nodes(form(tree, "riders")).find(node => node.type === "button")!.props.disabled).toBe(true);
    tree = await submit(tree, "riders");
    expect(toast.error).toHaveBeenCalledWith(joinDictionaries.de["join.validation.privacyRequired"], expect.any(Object));
    change(nodes(byId(tree, "riders")).find(node => node.props.type === "checkbox")!, true); tree = render();
    tree = await submit(tree, "riders");
    expect(toast.error).toHaveBeenCalledWith(joinDictionaries.de["join.validation.declarationRequired"], expect.any(Object));
    change(nodes(byId(tree, "riders")).filter(node => node.props.type === "checkbox")[1]!, true); tree = render();
    tree = await submit(tree, "riders");
    expect(toast.error).toHaveBeenCalledWith(joinDictionaries.de["join.validation.areaRequired"].replace("{target}", "riders"), expect.any(Object));
    tree = await fill("riders", "de"); honeypot = "bot";
    await submit(tree, "riders");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const trap = nodes(tree).find(node => node.props.name === "website")!;
    expect(trap.props.tabIndex).toBe(-1);
    expect(nodes(tree).some(node => node.props["aria-hidden"] === "true" && nodes(node).includes(trap))).toBe(true);
  });

  it("traduce carga, retry, ausencia de zonas y error de áreas sin fabricar datos", async () => {
    fakeUrl.search = "?lang=it";
    fetchMock.mockResolvedValueOnce({ ok: true, json: async () => ({ invalid: true }) });
    let tree = choose(render(), "riders");
    expect(text(tree)).toContain(joinDictionaries.it["join.areas.loading"]);
    tree = await settle();
    expect(text(tree)).toContain(joinDictionaries.it["join.areas.errors.invalidResponse"]);
    expect(text(tree)).toContain(joinDictionaries.it["join.areas.retry"]);
    change(byId(tree, "join-language"), "pt"); tree = render();
    expect(text(tree)).toContain(joinDictionaries.pt["join.areas.errors.invalidResponse"]);
    fetchMock.mockResolvedValueOnce({ ok: true, json: async () => ({ provinces: [] }) });
    const retry = nodes(tree).find(node => node.type === "button" && node.props.type === "button" && text(node).includes(joinDictionaries.pt["join.areas.retry"]))!;
    await retry.props.onClick(); tree = await settle();
    expect(text(tree)).toContain(joinDictionaries.pt["join.areas.noAvailability"].replace("{target}", "estafetas"));
    expect(nodes(byId(tree, "rider-province")).filter(node => node.type === "option")).toHaveLength(1);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("traduce cobertura parcial/prioridad/interés sin traducir topónimos ni identidad compuesta", async () => {
    let tree = await ready("?lang=en"); tree = await fill("riders", "en");
    expect(text(byId(tree, "riders"))).toContain(joinDictionaries.en["join.areas.coverage.partial"]);
    expect(text(byId(tree, "riders"))).toContain(joinDictionaries.en["join.areas.priorityRecruitment"]);
    expect(text(byId(tree, "rider-province"))).toContain("València");
    const options = nodes(byId(tree, "rider-locality")).filter(node => node.type === "option");
    expect(options.map(node => node.props.value)).toEqual(["", operationalKey, nationalKey]);
    expect(text(options[2])).toBe(joinDictionaries.en["join.areas.localityNationalInterestOption"].replace("{locality}", "Xàtiva"));
    change(byId(tree, "rider-locality"), nationalKey); tree = render();
    expect(text(byId(tree, "riders"))).toContain(joinDictionaries.en["join.areas.coverage.nationalInterest"]);
    expect(text(byId(tree, "riders"))).not.toContain(joinDictionaries.en["join.areas.priorityRecruitment"]);
    expect(text(byId(tree, "riders"))).not.toContain(joinDictionaries.en["join.areas.coverage.partial"]);
  });

  it("usa el idioma al terminar una solicitud pendiente sin repetirla ni borrar formulario al cambiar", async () => {
    let tree = await ready(); tree = await fill("riders");
    let finish!: (value: any) => void;
    fetchMock.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
    const pending = form(tree, "riders").props.onSubmit({ preventDefault: vi.fn(), currentTarget: {} });
    tree = render();
    expect(text(byId(tree, "riders"))).toContain(joinDictionaries.es["join.status.sending"]);
    change(byId(tree, "join-language"), "de"); tree = render();
    expect(text(byId(tree, "riders"))).toContain(joinDictionaries.de["join.status.sending"]);
    expect(input(byId(tree, "riders"), joinDictionaries.de["join.rider.fields.availability"]).props.value).toBe("Lunes por la mañana, texto mío");
    finish({ ok: true, json: async () => receipt }); await pending; tree = await settle();
    expect(toast.success).toHaveBeenCalledWith(joinDictionaries.de["join.status.receivedToast"], expect.objectContaining({ description: joinDictionaries.de["join.rider.receiptFallback"] }));
    expect(text(byId(tree, "riders"))).toContain(joinDictionaries.de["join.status.receivedHeading"]);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("localiza el default inicial pero no lo convierte al cambiar idioma, aun sin editarlo", async () => {
    let tree = choose(await ready("?lang=fr"), "riders");
    expect(input(byId(tree, "riders"), joinDictionaries.fr["join.rider.fields.availability"]).props.value)
      .toBe(joinDictionaries.fr["join.rider.availability.default"]);
    change(byId(tree, "join-language"), "en"); tree = render();
    expect(input(byId(tree, "riders"), joinDictionaries.en["join.rider.fields.availability"]).props.value)
      .toBe(joinDictionaries.fr["join.rider.availability.default"]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("no revive toasts descartados o expirados al cambiar idioma", async () => {
    let tree = choose(await ready(), "riders"); tree = await submit(tree, "riders");
    const firstOptions = vi.mocked(toast.error).mock.calls[0][1]!;
    firstOptions.onDismiss?.({} as never);
    const callsAfterDismiss = vi.mocked(toast.error).mock.calls.length;
    change(byId(tree, "join-language"), "en"); tree = render();
    expect(toast.error).toHaveBeenCalledTimes(callsAfterDismiss);
    tree = await submit(tree, "riders");
    const callsBeforeExpiry = vi.mocked(toast.error).mock.calls.length;
    const future = Date.now() + 5_000;
    const clock = vi.spyOn(Date, "now").mockReturnValue(future);
    change(byId(tree, "join-language"), "it"); render();
    expect(toast.error).toHaveBeenCalledTimes(callsBeforeExpiry);
    clock.mockRestore();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("full sigue sin mensaje de cobertura parcial ni interés nacional", async () => {
    fetchMock.mockResolvedValueOnce({ ok: true, json: async () => ({ provinces: [{ code: "46", name: "València", localities: [{ ...operational, coverage: "full" }] }] }) });
    let tree = await ready("?lang=it"); tree = await fill("riders", "it");
    expect(text(byId(tree, "riders"))).not.toContain(joinDictionaries.it["join.areas.coverage.partial"]);
    expect(text(byId(tree, "riders"))).not.toContain(joinDictionaries.it["join.areas.coverage.nationalInterest"]);
    expect(text(byId(tree, "riders"))).toContain(joinDictionaries.it["join.areas.coverageNotice"]);
  });

  it("timeout conserva datos y usa el idioma seleccionado sin reintentar el POST", async () => {
    vi.useFakeTimers();
    window.setTimeout = setTimeout;
    window.clearTimeout = clearTimeout;
    let tree = await ready("?lang=en"); tree = await fill("riders", "en");
    fetchMock.mockImplementationOnce((_url, init) => new Promise((_resolve, reject) => {
      init?.signal?.addEventListener("abort", () => reject(new DOMException("Aborted", "AbortError")), { once: true });
    }));
    const pending = form(tree, "riders").props.onSubmit({ preventDefault: vi.fn(), currentTarget: {} });
    tree = render(); change(byId(tree, "join-language"), "fr"); tree = render();
    await vi.advanceTimersByTimeAsync(15_000); await pending; tree = await settle();
    expect(text(byId(tree, "riders"))).toContain(joinDictionaries.fr["join.errors.submitTimeout"]);
    expect(input(byId(tree, "riders"), joinDictionaries.fr["join.rider.fields.availability"]).props.value).toBe("Lunes por la mañana, texto mío");
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(toast.success).not.toHaveBeenCalled();
  });

  it("responde al evento global y popstate; almacenamiento bloqueado no impide cambiar", async () => {
    let tree = await ready();
    savePikiLanguage("fr"); tree = render();
    expect(tree.props.lang).toBe("fr");
    fakeUrl.search = "?lang=en"; window.dispatchEvent(new Event("popstate")); tree = render();
    expect(tree.props.lang).toBe("en");
    vi.stubGlobal("localStorage", { getItem() { throw new Error("blocked"); }, setItem() { throw new Error("blocked"); } });
    change(byId(tree, "join-language"), "pt"); tree = render();
    expect(tree.props.lang).toBe("pt");
    expect(document.documentElement.lang).toBe("pt");
    window.dispatchEvent(new CustomEvent(PIKI_LANGUAGE_CHANGE_EVENT, { detail: { language: "ca" } })); tree = render();
    expect(tree.props.lang).toBe("es");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
