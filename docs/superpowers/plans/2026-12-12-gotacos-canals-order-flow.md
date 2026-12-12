# Go Tacos Canals Order Flow Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Permitir que una clienta llegue a Go Tacos Canals desde la Home sin seleccionar manualmente otra localidad.

**Architecture:** Añadir un CTA explícito en `client/src/pages/Home.tsx` que navegue a `/?municipality=Canals#restaurantes`. La Home ya interpreta `municipality` mediante `expansionLocality`, resuelve la localidad oficial y filtra el catálogo sin crear pedidos ni modificar el estado del partner. Validar con el build y las pruebas existentes.

**Tech Stack:** React, TypeScript, Vite, React Query, catálogo público PIKI.

**Spec:** Incidente de disponibilidad de Go Tacos Canals verificado en producción el 12-12-2026.

## Global Constraints

- No crear pedidos reales durante la verificación.
- No cambiar datos fiscales, pagos, alérgenos ni flags operativos del partner.
- Mantener Canals como municipio y `46650` como código postal.
- El CTA debe llevar al catálogo filtrado por localidad y no prometer cobertura de una dirección no verificada.

## Review Focus

- Home sin localidad seleccionada: el CTA debe abrir Canals, no Xàtiva.
- Catálogo con Go Tacos aprobado y abierto: debe mostrar la ficha y permitir abrir la carta.
- Dirección final no confirmada: el copy debe seguir indicando que hay que confirmar la dirección completa.
- Fallo o ausencia del catálogo: el flujo existente de error y reintento debe permanecer intacto.

---

### Task 1: Acceso directo de Go Tacos Canals

**Files:**
- Modify: `client/src/pages/Home.tsx` en el bloque entre promociones y exploración.
- Test/verification: build y suite existente del repositorio.

**Interfaces:**
- Consumes: `expansionLocality` y resolución de municipios ya existentes en `Home.tsx`.
- Produces: navegación pública `/?municipality=Canals#restaurantes`.

- [ ] **Step 1: Add the CTA**

Añadir un bloque visible con el texto “Go Tacos ya está disponible en Canals” y un botón que use `window.location.assign("/?municipality=Canals#restaurantes")`. El copy debe indicar que la dirección completa confirma el reparto.

- [ ] **Step 2: Run verification**

Run: `pnpm run check && pnpm test && pnpm run build`

Expected: PASS, sin errores TypeScript, tests ni build.

- [ ] **Step 3: Smoke-test the public flow**

Abrir la Home publicada, activar el CTA y confirmar que la URL contiene `municipality=Canals`, que aparece Go Tacos y que su carta se abre sin añadir productos.

- [ ] **Step 4: Commit and publish through the configured repository workflow**

Usar un commit acotado y el despliegue automático ya configurado para Customer. No modificar API, MongoDB ni flags de disponibilidad.
