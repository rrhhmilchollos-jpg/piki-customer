import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { addBasketItem, basketQuoteInput, basketSubtotalCents, changeBasketQuantity, emptyBasket, reconcileBasket, selectionsAreValid } from './customerBasket';
import { belongsToMunicipality, expansionLocality, loadOfficialMunicipalities, mergeMunicipalities, queryMunicipalities, resolveMunicipality, searchMunicipalities, structuredMunicipality, usableDeliverySuggestion } from './municipalities';
import { visibleAnnouncements } from './customerAnnouncements';
import { quoteReadyForCheckout, validCanonicalQuote } from '../../../shared/customerQuote';
import { isRestaurantOrderable } from '../../../shared/catalogAvailability';
import { customerChatAvailable, customerChatFinished } from '../../../shared/customerChat';
import { mapPublicCataloguePayload } from '../../../server/publicCatalogAdapter';
import { matchesCatalogUpdateQuery } from './catalogRealtime';
import { catalogueBrowseFilter, filterCatalogue } from '../../../shared/catalogGeography';
import type { Restaurant } from '../../../server/catalog';
const a: Restaurant = { id: 'a', name: 'A', locality: 'Xàtiva', postalCode: '46800', availabilityStatus: 'available', isActive: true, onboardingStatus: 'approved', listingType: 'official_partner', canOrder: true, menu: [{ id: 'shared-id', name: 'A item', description: '', price: 10, modifierGroups: [{ id: 'extras', name: 'Extras', minSelections: 0, maxSelections: 1, options: [{ id: 'cheese', name: 'Queso', price: 0.1 }] }] }] };
const b: Restaurant = { ...a, id: 'b', name: 'B', locality: 'Algemesí', postalCode: '46680', menu: [{ id: 'shared-id', name: 'B item', description: '', price: 20 }] };
const read = (p: string) => readFileSync(new URL(p, import.meta.url), 'utf8');
afterEach(() => vi.unstubAllGlobals());

describe('atomic basket and central cents', () => {
  it('retains A on locality/category/address filtering, then replaces all A lines with B even with identical product IDs', () => {
    let basket = addBasketItem(emptyBasket, a, a.menu[0], []);
    expect(basket.restaurant?.id).toBe('a');
    expect(reconcileBasket(basket, [a, b])).toBe(basket);
    const inputA = basketQuoteInput(basket, { latitude: 38, longitude: -0.5 });
    const inputAddressChanged = basketQuoteInput(basket, { latitude: 39, longitude: -0.5 });
    expect(inputA.items).toEqual(inputAddressChanged.items);
    expect(inputA.deliveryLocation).not.toEqual(inputAddressChanged.deliveryLocation);
    basket = addBasketItem(basket, b, b.menu[0], []);
    expect(basket.restaurant?.id).toBe('b');
    expect(basket.lines).toHaveLength(1);
    expect(basket.lines[0].item.name).toBe('B item');
    expect(basketSubtotalCents(basket)).toBe(2000);
  });
  it('keeps removed/paused A explicitly invalid and never orphans its lines before adding B', () => {
    const basket = addBasketItem(emptyBasket, a, a.menu[0], []);
    const invalid = reconcileBasket(basket, [b]);
    expect(invalid.restaurant?.id).toBe('a');
    expect(invalid.invalidReason).toBeTruthy();
    expect(addBasketItem(invalid, b, b.menu[0], []).lines[0].item.name).toBe('B item');
    expect(reconcileBasket(basket, [{ ...a, canOrder: false }]).invalidReason).toBeTruthy();
  });
  it('refreshes price from global published menu and invalidates missing/paused options', () => {
    const selections = [{ groupId: 'extras', optionIds: ['cheese'] }];
    const basket = addBasketItem(emptyBasket, a, a.menu[0], selections, 3);
    expect(basketSubtotalCents(basket)).toBe(3030);
    const newItem = { ...a.menu[0], price: 11 };
    expect(basketSubtotalCents(reconcileBasket(basket, [{ ...a, menu: [newItem] }]))).toBe(3330);
    expect(reconcileBasket(basket, [{ ...a, menu: [] }]).invalidReason).toBeTruthy();
    expect(reconcileBasket(basket, [{ ...a, menu: [{ ...newItem, modifierGroups: [{ id: 'extras', name: 'Extras', options: [] }] }] }]).invalidReason).toBeTruthy();
    expect(selectionsAreValid({ ...newItem, modifierGroups: [{ id: 'extras', name: 'Extras', options: [{ id: 'cheese', name: 'Cheese', price: 1, available: false }] }] }, selections)).toBe(false);
  });
  it('clears restaurant and lines atomically at zero and preserves limits/required options', () => {
    const basket = addBasketItem(emptyBasket, a, a.menu[0], [], 20);
    expect(addBasketItem(basket, a, a.menu[0], [])).toBe(basket);
    expect(changeBasketQuantity(basket, basket.lines[0].key, 0)).toEqual(emptyBasket);
    expect(changeBasketQuantity(basket, basket.lines[0].key, 21)).toBe(basket);
    expect(selectionsAreValid({ ...a.menu[0], modifierGroups: [{ id: 'r', name: 'Required', minSelections: 1, options: [] }] }, [])).toBe(false);
  });
  it.each(['coming_soon', 'unavailable'])('blocks %s records without creating basket lines', availabilityStatus => {
    const soon = { ...a, availabilityStatus } as Restaurant;
    expect(addBasketItem(emptyBasket, soon, soon.menu[0], [])).toBe(emptyBasket);
  });
  it.each(['local_directory', 'unknown', null])('blocks listingType=%s and assisted purchase despite canOrder=true', listingType => {
    expect(isRestaurantOrderable({ ...a, listingType })).toBe(false);
    expect(isRestaurantOrderable({ ...a, listingType: undefined, fulfillmentMode: 'assisted_purchase' })).toBe(false);
    expect(isRestaurantOrderable({ ...a, listingType: undefined, fulfillmentMode: undefined })).toBe(true);
  });
  it.each([0, 1800, 2000])('public final prices stay final in the REST adapter with bps=%s', commissionRateBps => {
    const mapped = mapPublicCataloguePayload([{ ...a, priceIncludesCommission: true, commissionRateBps, menu: [{ ...a.menu[0], price: 11.8 }] }])![0];
    expect(mapped.menu[0].price).toBe(11.8);
    expect(mapped.priceIncludesCommission).toBe(true);
    expect(mapped.commissionRateBps).toBe(0);
    expect(basketSubtotalCents(addBasketItem(emptyBasket, mapped, mapped.menu[0], []))).toBe(1180);
    expect(mapped.fee).toBeUndefined();
  });
});

describe('quote is the only checkout authority', () => {
  const amounts = { subtotalCents: 1010, deliveryFeeCents: 299, serviceFeeCents: 50, creditAppliedCents: 0, totalCents: 1359 };
  const quote = { ...amounts, minimumOrderCents: 0, minimumOrderMet: true, minimumOrderMessage: 'Pedido mínimo cumplido.', needsAddress: false, expectation: { ...amounts, quoteToken: 'a'.repeat(64) } };
  const ready = { quote, subtotalCents: 1010, hasDeliveryLocation: true, basketValid: true, fetching: false, error: false, dataUpdatedAt: 2000, catalogUpdatedAt: 1000, now: 2001 };
  it('accepts only integer canonical totals with matching current basket subtotal', () => {
    expect(validCanonicalQuote(quote, 1010)).toBe(true);
    expect(quoteReadyForCheckout(ready)).toBe(true);
    for (const broken of [{ ...quote, totalCents: 1360 }, { ...quote, subtotalCents: 1000 }, { ...quote, totalCents: null }, { ...quote, deliveryFeeCents: 299.1 }, { ...quote, serviceFeeCents: -1 }, { ...quote, needsAddress: true }]) expect(validCanonicalQuote(broken, 1010)).toBe(false);
  });
  it('blocks missing point, stale result, previous catalogue, background update, failed availability and errors', () => {
    for (const changes of [{ hasDeliveryLocation: false }, { now: 32000 }, { catalogUpdatedAt: 3000 }, { fetching: true }, { error: true }, { basketValid: false }, { quote: undefined }]) expect(quoteReadyForCheckout({ ...ready, ...changes })).toBe(false);
  });
  it('blocks server-declared payment policy refusal even with valid final amounts', () => {
    expect(quoteReadyForCheckout({ ...ready, quote: { ...quote, canCheckout: false } })).toBe(false);
    expect(quoteReadyForCheckout({ ...ready, quote: { ...quote, paymentAvailability: { available: false, reason: "CASH_ORDER_TOTAL_EXCEEDS_LIMIT" } } })).toBe(false);
    expect(quoteReadyForCheckout({ ...ready, quote: { ...quote, canCheckout: true, paymentAvailability: { available: true, reason: null } } })).toBe(true);
  });
  it('blocks checkout under the server-declared product minimum while keeping the quote structurally valid', () => {
    const underMinimum = { ...quote, subtotalCents: 799, totalCents: 1148, minimumOrderCents: 800, minimumOrderMet: false, minimumOrderMessage: 'El pedido mínimo de productos es 8,00 €.', expectation: { ...quote.expectation, subtotalCents: 799, totalCents: 1148 } };
    expect(validCanonicalQuote(underMinimum, 799)).toBe(true);
    expect(quoteReadyForCheckout({ ...ready, subtotalCents: 799, quote: underMinimum })).toBe(false);
  });
  it('shares exact items/selections/point between quote and checkout and guards before mutation', () => {
    const home = read('../pages/Home.tsx');
    expect(home).toContain('useCustomerOrderQuote(quoteInput, basketValid)');
    expect(read('../hooks/useCustomerOrderQuote.ts')).toContain('utils.client.order.quote.query(input, { signal })');
    expect(home).toContain('{ ...quoteInput, address, deliveryLocation');
    expect(home.indexOf('if (!quoteReady || checkoutMutation.isPending')).toBeLessThan(home.indexOf('checkoutMutation.mutate('));
    expect(home).not.toContain('* 1.23');
    const submitOrderStart = home.indexOf('const submitOrder =');
    const submitOrder = home.slice(submitOrderStart, home.indexOf('  return (', submitOrderStart));
    expect(submitOrder).not.toContain('deliveryFee');
    expect(home).not.toContain('setCartRestaurant');
    expect(read('../components/CheckoutBreakdown.tsx')).not.toContain('fetch(');
    expect(read('../components/CheckoutBreakdown.tsx')).not.toContain('creditsCents');
  });
  it('never uses draft GPS/suggestion coordinates for payment until explicit address confirmation', () => {
    const home = read('../pages/Home.tsx');
    const draft = home.slice(home.indexOf('const openAddressDialog'), home.indexOf('const cartCount'));
    const selection = draft.slice(0, draft.indexOf('const saveSelectedAddress'));
    expect(selection).not.toContain('setDeliveryLocation(');
    expect(draft.indexOf('addressConfirmationMatches(')).toBeLessThan(draft.indexOf('setDeliveryLocation(verifiedLocation)'));
    expect(draft).toContain('let verifiedLocation = draftDeliveryLocation');
    expect(home).toContain('basketQuoteInput(basket, deliveryLocation, effectivePaymentMethod)');
    expect(draft).toContain('setDraftDeliveryLocation(candidate.point)');
    expect(draft).toContain('addressConfirmationMatches(draftConfirmation, verifiedLocation');
    expect(home).toContain('checkoutMatchesQuote(response, submittedQuote)');
    expect(home).toContain('expectation: submittedQuote.expectation');
  });
  it('invalidates only the affected order.quote, not orders/accounts/payment mutations', () => {
    const quoteKey = [['order', 'quote'], { input: { restaurantId: 'a' } }];
    expect(matchesCatalogUpdateQuery(quoteKey, { restaurantId: 'a' })).toBe(true);
    expect(matchesCatalogUpdateQuery(quoteKey, { restaurantId: 'b' })).toBe(false);
    expect(matchesCatalogUpdateQuery([['customer', 'orders', 'list']])).toBe(false);
    expect(matchesCatalogUpdateQuery([['order', 'checkout']])).toBe(false);
  });
});

describe('national municipalities, structured geocoder and honest announcements', () => {
  it('opens without a preset municipality and still filters the catalogue by explicit locality', () => {
    const home = read('../pages/Home.tsx');
    // Sin ciudad fijada al abrir: la cabecera no debe afirmar Xàtiva si el cliente está en Canals.
    expect(home).toContain('useState<Municipality | null>(null)');
    expect(home).not.toContain('useState<Municipality | null>({ code: "46145", name: "Xàtiva"');
    const filter = catalogueBrowseFilter('', 'Xàtiva', null);
    expect(filter).toEqual({ locality: 'Xàtiva' });
    expect(filterCatalogue([a, b], filter).map(item => item.id)).toEqual(['a']);
    expect(home).toContain('basketQuoteInput(basket, deliveryLocation');
    expect(home).toContain('if (!quoteReady || checkoutMutation.isPending');
  });
  it('contains all 8132 official unique codes, including small towns, 52 provinces and no centre coordinates', async () => {
    const items = await loadOfficialMunicipalities();
    expect(items).toHaveLength(8132);
    expect(new Set(items.map(p => p.code)).size).toBe(8132);
    expect(new Set(items.map(p => p.code!.slice(0, 2))).size).toBe(52);
    expect(items.every(p => p.population !== undefined && !('latitude' in p) && !('longitude' in p) && !('covered' in p))).toBe(true);
    for (const [query, code] of [['xativa', '46145'], ['algemesi', '46029'], ['Madrid', '28079'], ['Acoruña', '15030']]) expect(resolveMunicipality(items, query)?.code).toBe(code);
    expect(searchMunicipalities(items, 'Madrid')[0].code).toBe('28079');
    expect(searchMunicipalities(items, 'Ababuj')[0].population).toBeLessThan(30000);
    expect(resolveMunicipality(items, 'Comunitat Valenciana')).toBeNull();
  });
  it('disambiguates namesakes using province code rather than selecting the first name', () => {
    const items = [{ code: '01001', name: 'Igual', province: 'A' }, { code: '02001', name: 'Igual', province: 'B' }];
    expect(resolveMunicipality(items, 'Igual')).toBeNull();
    expect(resolveMunicipality(items, 'Igual', '02')?.code).toBe('02001');
    expect(belongsToMunicipality({ ...a, locality: 'Igual', postalCode: '01099' }, items[1], items)).toBe(false);
  });
  it('merges every published locality, including small comingSoon records, and uses official aliases', async () => {
    const items = await loadOfficialMunicipalities();
    expect(mergeMunicipalities(items, [{ name: 'Algemesi' }, { name: 'Entidad publicada fuera de catálogo municipal' }])).toHaveLength(8133);
    const place = resolveMunicipality(items, 'Algemesi')!;
    expect(belongsToMunicipality({ ...b, postalCode: undefined, availabilityStatus: 'coming_soon', menu: [] }, place, items)).toBe(true);
    expect(belongsToMunicipality({ ...b, locality: 'Otro municipio' }, place, items)).toBe(false);
  });
  it('incluye filas públicas sin provincia cuando el CP confirma la provincia del municipio único', async () => {
    const items = await loadOfficialMunicipalities();
    const canals = resolveMunicipality(items, 'Canals')!;
    expect(canals.code).toBe('46081');
    const hong = { ...b, name: 'Restaurante Chino Hong FaFa', locality: 'Canals', postalCode: '46650', province: undefined, provinceCode: undefined, localityCode: undefined };
    const doner = { ...b, name: 'Döner Kebab Canals', locality: 'Canals', postalCode: '46650', province: undefined, provinceCode: undefined, localityCode: undefined };
    expect(belongsToMunicipality(hong as any, canals, items)).toBe(true);
    expect(belongsToMunicipality(doner as any, canals, items)).toBe(true);
    // Un CP de otra provincia con el mismo nombre sigue excluido.
    expect(belongsToMunicipality({ ...hong, postalCode: '01001' } as any, canals, items)).toBe(false);
  });
  it('consumes both Expansion query names and preserves geocoder city/province, not España display suffix', () => {
    expect(expansionLocality(new URLSearchParams('locality=Xativa'))?.value).toBe('Xativa');
    expect(expansionLocality(new URLSearchParams('municipality=Algemesi&provinceCode=46'))).toEqual({ value: 'Algemesi', province: '46' });
    expect(structuredMunicipality({ label: 'Calle 12, A Coruña, Galicia, España', latitude: 43, longitude: -8, address: { city: 'A Coruña', province: 'Coruña, A' } })).toEqual({ name: 'A Coruña', province: 'Coruña, A', code: undefined });
    expect(structuredMunicipality({ label: 'España', latitude: 40, longitude: -3 })).toBeNull();
    expect(usableDeliverySuggestion({ label: 'Madrid', type: 'city', latitude: 40, longitude: -3 })).toBe(false);
    expect(usableDeliverySuggestion({ label: 'Calle 12, Madrid', type: 'house', latitude: 40, longitude: -3 })).toBe(true);
  });
  it('prefers public locality API and falls back lazily to the official asset with no fake coverage', async () => {
    const mock = vi.fn(async () => ({ ok: true, json: async () => ({ items: [{ code: '46145', name: 'Xàtiva', province: 'Valencia/València' }] }) }));
    vi.stubGlobal('fetch', mock);
    expect((await queryMunicipalities('https://api.example.test', 'xativa'))[0].code).toBe('46145');
    expect(mock.mock.calls[0][0]).toContain('/api/v1/catalog/localities?q=xativa&limit=50');
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('offline'); }));
    expect((await queryMunicipalities('https://api.example.test', 'algemesi'))[0].code).toBe('46029');
  });
  it('has no static Kazoku fallback and never merges pending information into the purchasing catalogue', () => {
    expect(visibleAnnouncements([], null)).toEqual([]);
    expect(visibleAnnouncements([], { name: 'Algemesi' }, 'kazoku')).toEqual([]);
    expect(visibleAnnouncements([{ ...b, name: 'Kazoku', slug: 'kazoku-algemesi', availabilityStatus: 'coming_soon' }], null)).toEqual([]);
    expect(visibleAnnouncements([], { code: '28079', name: 'Madrid' })).toHaveLength(0);
    expect(mapPublicCataloguePayload([{ ...b, availabilityStatus: 'coming_soon' }])).toHaveLength(1);
    // Próximamente: carta visible con precios, pero ningún plato seleccionable.
    const comingSoonMenu = mapPublicCataloguePayload([{ ...b, availabilityStatus: 'coming_soon' }])![0].menu;
    expect(comingSoonMenu.length).toBeGreaterThan(0);
    expect(comingSoonMenu.every(item => item.orderable === false && item.available === false)).toBe(true);
    expect(mapPublicCataloguePayload([{ ...b, onboardingStatus: 'pending_review', canOrder: false }])).toEqual([]);
    expect(read('./customerAnnouncements.ts')).not.toContain('export const kazokuAnnouncements');
  });
});

describe('release and chat safety wiring', () => {
  it('has one coordinator, embedded build, native guard, checks again before activation and no foreign cache deletion', () => {
    expect(read('../App.tsx')).not.toContain('<UpdateGate');
    const unsafe = read('../components/UpdateGate.tsx');
    expect(unsafe).not.toContain('caches.delete');
    expect(unsafe).not.toContain('location.reload');
    const gate = read('../pikiRelease.tsx');
    const update = gate.slice(gate.indexOf('const update = useCallback'), gate.indexOf('const setSensitiveActivity'));
    expect(update).toContain('Capacitor.isNativePlatform()');
    // Actualización manual explícita; la navegación automática conserva la barrera del pago.
    expect(update).toContain('postMessage(message)');
    expect(update).toContain('reloadPikiPage()');
    const automatic = gate.slice(gate.indexOf('const navigateToTarget = useCallback'), gate.indexOf('const check = useCallback'));
    expect(automatic).toContain('if (!canApplyPwaUpdate(isSafeToReload()))');
    expect(automatic.indexOf('if (!canApplyPwaUpdate')).toBeLessThan(automatic.indexOf('window.location.replace'));
    expect(gate).toContain('hasSensitiveActivity: stripeCheckoutOpenRef.current');
    expect(gate).toContain('PIKI_RELEASE');
    expect(read('../pages/Home.tsx')).toContain('data-piki-sensitive-activity={cart.length > 0 || checkoutMutation.isPending');
    expect(read('../../public/sw.template.js')).toContain('key.startsWith(');
  });
  it('allows on_the_way chat to reopen, blocks all other states and displays send failure without losing draft', () => {
    expect(customerChatAvailable('on_the_way')).toBe(true);
    expect(customerChatAvailable('picked_up')).toBe(true);
    for (const status of ['assigned', 'delivering', 'delivered', 'cancelled', undefined]) expect(customerChatAvailable(status)).toBe(false);
    expect(read('../pages/Home.tsx')).toContain('disabled={!customerChatAvailable(liveTracking?.status)}');
    // Al entregar o cancelar, el chat se cierra y desaparece; el siguiente pedido abre uno nuevo.
    for (const status of ['delivered', 'cancelled']) expect(customerChatFinished(status)).toBe(true);
    for (const status of ['picked_up', 'on_the_way', 'assigned', undefined]) expect(customerChatFinished(status)).toBe(false);
    expect(read('../pages/Home.tsx')).toContain('{(isAuthenticated || trackingGuestToken) && !customerChatFinished(liveTracking?.status) && <button onClick={() => setChatOpen(true)}');
    expect(read('../pages/Home.tsx')).toContain('{chatOpen && !customerChatFinished(liveTracking?.status) && <OrderChat');
    expect(read('../pages/Home.tsx')).toContain('toast.error("Mensaje no enviado"');
  });
});
