import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const expectedPackage = 'com.pikidelivery.customer';
const expectedProject = 'piki-production-maps';

export function selectFirebase(data) {
  const project = data?.project_info;
  if (project?.project_id !== expectedProject || !/^\d+$/.test(project?.project_number ?? '')) {
    throw new Error('Firebase: proyecto Android incorrecto o incompleto.');
  }
  const matches = (Array.isArray(data.client) ? data.client : []).filter(
    c => c?.client_info?.android_client_info?.package_name === expectedPackage,
  );
  if (matches.length !== 1) throw new Error('Firebase: debe existir exactamente un cliente para la identidad Android de este repositorio.');
  const client = matches[0];
  const appId = client.client_info.mobilesdk_app_id;
  if (typeof appId !== 'string' || !new RegExp(`^1:${project.project_number}:android:[a-f0-9]+$`).test(appId)) {
    throw new Error('Firebase: app id Android ausente o incompatible con el proyecto.');
  }
  if (!Array.isArray(client.api_key) || client.api_key.length === 0 || !client.api_key.every(k => /^AIza[\w-]{35}$/.test(k?.current_key ?? ''))) {
    throw new Error('Firebase: falta una API key Android válida.');
  }
  if (data.configuration_version !== '1') throw new Error('Firebase: versión de configuración no soportada.');
  // Keep only this Android app. Never package another app's client configuration.
  return { ...data, client: [client] };
}

function parse(text) {
  try { return JSON.parse(text); }
  catch { throw new Error('Firebase: JSON inválido (contenido omitido).'); }
}

export function restoreFirebase({ secret, required = true, destination }) {
  // A missing/invalid secret must not leave stale configuration from a prior run.
  fs.rmSync(destination, { force: true });
  if (!secret?.trim()) {
    if (required) throw new Error('Falta FIREBASE_GOOGLE_SERVICES_JSON de este repositorio; release bloqueada.');
    return false;
  }
  const selected = selectFirebase(parse(secret));
  fs.mkdirSync(path.dirname(destination), { recursive: true });
  fs.writeFileSync(destination, `${JSON.stringify(selected)}\n`, { mode: 0o600 });
  return true;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const mode = process.argv[2];
    const destination = path.join(root, 'android/app/google-services.json');
    if (mode === 'check') {
      const gradle = fs.readFileSync(path.join(root, 'android/app/build.gradle'), 'utf8');
      if (!gradle.includes(`applicationId "${expectedPackage}"`)) throw new Error('Firebase: applicationId del proyecto no coincide con la identidad canónica.');
      selectFirebase(parse(fs.readFileSync(destination, 'utf8')));
      console.log('Firebase Android: identidad, proyecto y app id validados (sin mostrar configuración).');
    } else if (mode === 'required' || mode === 'optional') {
      const restored = restoreFirebase({ secret: process.env.FIREBASE_GOOGLE_SERVICES_JSON, required: mode === 'required', destination });
      console.log(restored ? 'Firebase Android restaurado para esta app; configuración privada omitida.' : 'Firebase ausente: solo compilación Debug, no evidencia de push nativo.');
    } else {
      throw new Error('Uso: node scripts/firebase-android.mjs required|optional|check');
    }
  } catch (error) {
    // Do not print JSON, API keys, paths from parsing errors or secret values.
    console.error(error.code ? 'Firebase: archivo de configuración no disponible; release bloqueada.' : error.message);
    process.exitCode = 1;
  }
}
