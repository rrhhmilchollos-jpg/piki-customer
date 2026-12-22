type CustomerError = { message?: unknown; code?: unknown; data?: { code?: unknown; httpStatus?: unknown } };
const errorValue = (error: unknown): CustomerError => error && typeof error === "object" ? error as CustomerError : {};

export function geolocationErrorMessage(error: unknown): string {
  const value = errorValue(error);
  if (value.code === 1) return "No has permitido la ubicación. Puedes seguir explorando o escribir tu dirección sin GPS. Si quieres usarlo, cambia el permiso de ubicación en el navegador.";
  if (value.code === 2) return "No se ha podido obtener tu ubicación. Comprueba que el GPS esté activado o escribe tu dirección.";
  if (value.code === 3) return "El GPS ha tardado demasiado. Puedes intentarlo de nuevo o escribir tu dirección.";
  if (/accuracy|Precisión GPS insuficiente/i.test(String(value.message ?? ""))) return "La señal GPS no es suficientemente precisa. Acércate a una ventana o escribe tu dirección y revisa el punto en el mapa.";
  return "No hemos podido localizarte. Puedes seguir explorando o escribir tu dirección. Revisa la conexión si necesitas volver a intentarlo.";
}

export function customerAuthErrorMessage(error: unknown): string {
  const value = errorValue(error);
  const code = value.data?.code ?? value.code;
  if (code === "UNAUTHORIZED" || value.data?.httpStatus === 401) return "No se ha podido verificar el acceso. Revisa tu correo y contraseña o inicia sesión de nuevo si había caducado.";
  if (code === "CONFLICT") return "No se pudo crear la cuenta con estos datos. Si ya tienes una cuenta, inicia sesión o contacta con PIKI para recuperar el acceso.";
  if (code === "TOO_MANY_REQUESTS") return "Hay demasiados intentos. Espera unos minutos antes de volver a intentarlo.";
  if (code === "BAD_REQUEST") return "Revisa el correo, la contraseña y los datos solicitados antes de continuar.";
  return "No hemos podido comprobar tu sesión. Revisa la conexión y vuelve a intentarlo. Tu cesta se conserva; no repitas un pedido pendiente.";
}

export function customerPaymentErrorMessage(error: unknown): string {
  const value = errorValue(error);
  const code = value.data?.code ?? value.code;
  const message = String(value.message ?? "");
  const caution = " Revisa el seguimiento o contacta con PIKI antes de repetir la compra: el pedido podría haberse creado.";
  if (code === "UNAUTHORIZED" || value.data?.httpStatus === 401) return "Tu sesión no se ha podido verificar. Inicia sesión con la cuenta que realizó la compra." + caution;
  if (/coverage|cobertura|fuera.*zona/i.test(message)) return "No se ha podido confirmar el reparto a esta dirección. Revisa la dirección y el punto de entrega." + caution;
  if (/QUOTE_CHANGED|cotización|quote.*expired/i.test(message)) return "El importe o la disponibilidad han cambiado. Actualiza el desglose." + caution;
  if (/stripe|bizum|payment.*unavailable/i.test(message) || code === "SERVICE_UNAVAILABLE") return "El pago seguro no está disponible ahora. No podemos confirmar el cobro desde esta pantalla." + caution;
  return "No hemos podido iniciar o comprobar el pago. Tu cesta se conserva y el cobro no está confirmado." + caution;
}
