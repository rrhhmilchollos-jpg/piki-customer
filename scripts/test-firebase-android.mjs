import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { expectedPackage, selectFirebase, restoreFirebase } from './firebase-android.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const otherPackage = expectedPackage.endsWith('customer') ? 'com.pikidelivery.riders' : 'com.pikidelivery.customer';
function fixture() {
  const client = package_name => ({ client_info: { android_client_info: { package_name }, mobilesdk_app_id: '1:123456:android:abcdef123456' }, api_key: [{ current_key: 'AIza' + 'x'.repeat(35) }] });
  return { project_info: { project_id: 'piki-production-maps', project_number: '123456' }, client: [client(otherPackage), client(expectedPackage)], configuration_version: '1' };
}

test('canonical identity matches Gradle and Capacitor, including Rider plural', () => {
  const gradle = fs.readFileSync(path.join(root, 'android/app/build.gradle'), 'utf8');
  assert.ok(gradle.includes(`applicationId "${expectedPackage}"`));
  const capacitor = fs.readFileSync(path.join(root, 'capacitor.config.ts'), 'utf8');
  assert.ok(capacitor.includes(expectedPackage));
});
test('select matching client by package, not array index, remove other apps', () => {
  const selected = selectFirebase(fixture());
  assert.equal(selected.client.length, 1);
  assert.equal(selected.client[0].client_info.android_client_info.package_name, expectedPackage);
  assert.ok(!JSON.stringify(selected).includes(otherPackage));
});
test('reject other-app-only configuration and duplicate matching apps', () => {
  const data = fixture();
  data.client.pop();
  assert.throws(() => selectFirebase(data), /exactamente un cliente/);
  data.client = [fixture().client[1], fixture().client[1]];
  assert.throws(() => selectFirebase(data), /exactamente un cliente/);
});
test('reject wrong Firebase project, malformed app id and missing API key', () => {
  const data = fixture(); data.project_info.project_id = 'wrong-project';
  assert.throws(() => selectFirebase(data), /proyecto/);
  for (const appId of ['1:999:android:abcdef', '1:123456:ios:abcdef', '', undefined]) {
    const bad = fixture(); bad.client[1].client_info.mobilesdk_app_id = appId;
    assert.throws(() => selectFirebase(bad), /app id/);
  }
  const bad = fixture(); bad.client[1].api_key = [];
  assert.throws(() => selectFirebase(bad), /API key/);
});
test('PR without secret succeeds without Firebase; release fails closed; no stale file', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'firebase-test-'));
  const destination = path.join(dir, 'google-services.json');
  try {
    fs.writeFileSync(destination, 'stale');
    assert.equal(restoreFirebase({ secret: '', required: false, destination }), false);
    assert.equal(fs.existsSync(destination), false);
    assert.throws(() => restoreFirebase({ secret: '', destination }), /release bloqueada/);
    assert.throws(() => restoreFirebase({ secret: '{private-invalid', destination }), /JSON inválido/);
    assert.equal(fs.existsSync(destination), false);
    assert.equal(restoreFirebase({ secret: JSON.stringify(fixture()), destination }), true);
    assert.equal(fs.statSync(destination).mode & 0o777, 0o600);
    assert.equal(JSON.parse(fs.readFileSync(destination)).client.length, 1);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
test('native release still requires original signing guards and Firebase validation', () => {
  const gradle = fs.readFileSync(path.join(root, 'android/app/build.gradle'), 'utf8');
  assert.ok(gradle.includes('gradle.taskGraph.whenReady'));
  for (const name of ['PIKI_SIGNING_STORE_FILE', 'PIKI_SIGNING_STORE_PASSWORD', 'PIKI_SIGNING_KEY_ALIAS', 'PIKI_SIGNING_KEY_PASSWORD']) assert.ok(gradle.includes(name));
  assert.ok(gradle.includes("'../scripts/firebase-android.mjs'"));
  assert.ok(gradle.includes("'check'"));
  assert.ok(!gradle.includes('signingConfig signingConfigs.debug'));
});
