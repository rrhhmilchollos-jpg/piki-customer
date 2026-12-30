import fs from "node:fs";
import path from "node:path";
import { CUSTOMER_ACQUISITION_CHANNELS, CUSTOMER_MARKETING_FAQS, CUSTOMER_NEWSLETTER_COPY } from "../shared/customerMarketingContent";

// Local, deterministic source maintenance only; no API, browser or build services.
const root = path.resolve(import.meta.dirname, "..");
const file = path.join(root, "client/index.html");
const esc = (text: string) => text.replace(/[&<>\"]/g, value => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[value]!));
const html = `
          <!-- PIKI_CUSTOMER_MARKETING_START -->
          <div class="customer-marketing-footer" data-customer-marketing>
            <div class="customer-marketing-inner">
              <section class="customer-marketing-faqs" data-customer-faqs aria-labelledby="customer-faq-title">
                <h2 id="customer-faq-title">Lo que conviene saber</h2>
                ${CUSTOMER_MARKETING_FAQS.map(faq => `<details><summary>${esc(faq.question)}</summary><p>${esc(faq.answer)}</p></details>`).join("\n                ")}
              </section>
              <section class="customer-survey customer-survey-home" data-customer-survey="home" aria-labelledby="static-survey-title">
                <details class="customer-survey-disclosure"><summary><span id="static-survey-title" role="heading" aria-level="2">¿Cómo nos has conocido?</span><span class="customer-survey-summary-note">Opcional · varias respuestas</span></summary>
                <p class="customer-marketing-note">Puedes marcar varias opciones. Es opcional y no te suscribe a comunicaciones.</p><noscript><p class="customer-marketing-note">Para enviar la encuesta, activa JavaScript y carga PIKI.</p></noscript>
                <fieldset disabled style="opacity:.65"><legend class="sr-only">Canales por los que conociste PIKI</legend>
                  <div class="customer-survey-options">${CUSTOMER_ACQUISITION_CHANNELS.map(channel => `<label><input type="checkbox" value="${channel.value}"><span>${esc(channel.label)}</span></label>`).join("")}</div>
                  <div class="customer-survey-bottom"><label>Otro <span>(opcional)</span><input type="text" maxlength="200" placeholder="¿Dónde? No incluyas datos personales"></label><button type="button">Enviar respuesta</button></div>
                </fieldset>
                </details>
              </section>
              <section class="customer-newsletter" data-customer-newsletter aria-labelledby="static-newsletter-title">
                <div><h2 id="static-newsletter-title">${esc(CUSTOMER_NEWSLETTER_COPY)}</h2><p class="customer-marketing-note">El alta necesita confirmación por email en 48 h. Puedes darte de baja desde el enlace de ese correo o escribir a <a href="mailto:support@pikidelivery.com">support@pikidelivery.com</a>.</p><noscript><p class="customer-marketing-note">Para enviar la solicitud, activa JavaScript y carga PIKI.</p></noscript></div>
                <fieldset disabled style="opacity:.65"><legend class="sr-only">Suscripción al Club PIKI</legend>
                  <div class="customer-newsletter-fields"><label><span class="sr-only">Correo electrónico</span><input type="email" autocomplete="email" maxlength="254" required placeholder="Tu correo electrónico"></label><button type="button">Suscribirme</button></div>
                  <label class="customer-newsletter-consent"><input type="checkbox" required><span>He leído y acepto la <a href="/legal/privacidad">política de privacidad</a> y consiento recibir por email cupones y novedades del Club PIKI. Aceptar cookies no me suscribe.</span></label>
                </fieldset>
              </section>
            </div>
          </div>
          <a class="customer-help-link" href="tel:+34634038662" aria-label="Llamar a Soporte PIKI, 634 038 662"><span aria-hidden="true">?</span> Ayuda</a>
          <!-- PIKI_CUSTOMER_MARKETING_END -->
`;
const current = fs.readFileSync(file, "utf8");
const marker = /\n\s*<!-- PIKI_CUSTOMER_MARKETING_START -->[\s\S]*?<!-- PIKI_CUSTOMER_MARKETING_END -->\n/;
const updated = marker.test(current) ? current.replace(marker, html) : current.replace("        </main><footer", html + "        </main><footer");
if (updated === current && !marker.test(current)) throw new Error("Home footer insertion point missing");
fs.writeFileSync(file, updated);
console.log("Synced four closed FAQs, inert survey/newsletter and real support in the existing no-JS Home; no requests.");
