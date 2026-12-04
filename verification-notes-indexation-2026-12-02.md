# Diagnóstico Search Console — pikidelivery.com

Fuente autenticada: https://search.google.com/u/4/search-console?resource_id=sc-domain%3Apikidelivery.com
Fecha de consulta: 2026-12-01/02.

## 404 (4)
- https://pikidelivery.com/comida-a-domicilio-canals — localidad no publicada/operativa; mantener 404 noindex, no crear redirect a una página no equivalente.
- https://pikidelivery.com/comida-a-domicilio-alberic — localidad no publicada/operativa; mantener 404 noindex, no inventar cobertura.
- https://pikidelivery.com/hazte-partner-gandia — landing antigua de captación; redirect permanente a /unete.
- https://app.pikidelivery.com/$ — subdominio externo/app; no controlable desde piki-customer, requiere configuración en app.pikidelivery.com.

## Rastreada: actualmente sin indexar (4 ejemplos)
- https://app.pikidelivery.com/unete — subdominio externo; no controlable desde este repositorio.
- https://pikidelivery.com/restaurantes/alibaba-kebab-xativa — página pública indexable; mejorar copy único de ficha, proceso de pedido y validación de disponibilidad.
- https://pikidelivery.com/noticias/rss.xml — feed RSS, no es una landing SEO; marcar X-Robots-Tag: noindex, follow.
- https://partners.pikidelivery.com/manifest-pda.json — subdominio externo/manifiesto operativo; no debe indexarse y requiere cabeceras en partners.pikidelivery.com.

## Bloqueadas por robots.txt (2)
- https://app.pikidelivery.com/partners — fuera de este repositorio, área operativa privada.
- https://app.pikidelivery.com/riders — fuera de este repositorio, área operativa privada.

Robots público de pikidelivery.com conserva bloqueos apropiados: /api/, /auth/, /checkout/, /admin, /fleet/, /rider/, /riders y /partners. No se desbloquea ninguna ruta operativa.

## Cambios aplicados en código
- vercel.json: redirect permanente /hazte-partner-gandia y /hazte-partner-gandia/ -> /unete.
- vercel.json: X-Robots-Tag: noindex, follow para /noticias/rss.xml.
- server/seo/hyperlocal.ts: ficha de restaurante con texto diferenciado basado solo en cuisine/category publicada y sección "Cómo pedir con PIKI".
