# Auditoría customer: catálogo por localidad y permisos Android

- [x] Preparar exploración de localidades publicadas por la API sin modificar dirección ni afirmar cobertura/riders. Kazoku solo aparecerá si el backend publica su ficha; etiqueta fundador solo desde flags canónicos.
- [x] No inventar menús ni comercios. Fichas pendientes, cerradas o con carta vacía bloqueadas; productos pausados excluidos; error de catálogo diferenciado de ausencia de fichas.
- [x] Campos de dirección en edición separados de la consulta del catálogo; filtros por localidad/CP normalizados, sin que CP contradiga localidad explícita.
- [x] Meteorología sin solicitud GPS automática ni punto ficticio de Xàtiva; reutiliza ubicación elegida. Jingle solo por gesto, sin micrófono.
- [x] Revisar permisos Android existentes; probar push con mocks y guía de recuperación en ajustes. No añadir RECORD_AUDIO sin grabación.
- [x] Entregar evidencia CLI y contrato/importación en `/home/ubuntu/piki-expansion/customer-expansion.md`. Trabajo limitado a customer y al informe pedido; sin pagos/tarjetas, DB, secretos, firma, .github, commit/push, browser ni producción.
- [ ] Backend central: publicar Kazoku/Algemesí y conservar flags founder en tRPC; unificar presentación REST/tRPC. No se ha realizado importación ni expansión real.
- [ ] Android físico: validar ubicación precisa/aproximada/denegada, notificaciones y reproducción. No SDK/adb/dispositivo verificados en sandbox; ninguna compilación o firma APK/AAB realizada.
