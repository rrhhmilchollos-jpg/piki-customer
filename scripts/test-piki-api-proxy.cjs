// Run only after compiling pikiApiProxy.ts to CommonJS, with customer-offline-guard.cjs preloaded.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const { PassThrough, Writable } = require('node:stream');
const { finished } = require('node:stream/promises');
const { createPikiApiProxy, registerPikiApiProxy } = require(path.resolve(process.argv[2]));
const ORIGIN = 'https://stage.example.test';
const API = 'https://api-stage.example.test:8443';

class FakeResponse extends Writable {
  constructor() {
    super(); this.statusCode = 200; this.headers = {}; this.headersSent = false; this.chunks = [];
  }
  setHeader(name, value) { this.headers[name.toLowerCase()] = value; }
  flushHeaders() { this.headersSent = true; }
  _write(chunk, _encoding, done) { this.headersSent = true; this.chunks.push(Buffer.from(chunk)); done(); }
  get body() { return Buffer.concat(this.chunks).toString(); }
}
class FakeClient extends Writable {
  constructor() { super(); this.chunks = []; }
  _write(chunk, _encoding, done) { this.chunks.push(Buffer.from(chunk)); done(); }
  setTimeout(ms, callback) { this.timeoutMs = ms; this.timeoutCallback = callback; return this; }
}
function setup({ url = '/api/trpc/catalog.list?batch=1&input=%7B%220%22%3A%7B%22json%22%3A%7B%7D%7D%7D',
  method = 'GET', headers = {}, configured = API, action } = {}) {
  const req = new PassThrough();
  req.url = url; req.method = method;
  req.headers = { host: 'stage.example.test', ...headers };
  req.pipeCount = 0;
  const pipe = req.pipe;
  req.pipe = function (...args) { this.pipeCount++; return pipe.apply(this, args); };
  const res = new FakeResponse();
  const state = { req, res, calls: [], nextCount: 0 };
  const transport = (options, callback) => {
    const client = new FakeClient(); state.client = client; state.calls.push(options);
    state.reply = (status = 200, responseHeaders = {}, payload = '{"result":{"data":{"json":[]}}}') => {
      const incoming = new PassThrough();
      incoming.statusCode = status; incoming.headers = responseHeaders; incoming.complete = false;
      incoming.once('end', () => { incoming.complete = true; });
      state.incoming = incoming;
      callback(incoming);
      if (payload !== null) incoming.end(payload);
      return incoming;
    };
    client.once('finish', () => { if (action) action(state); else state.reply(); });
    return client;
  };
  state.proxy = createPikiApiProxy(configured, transport);
  if (state.proxy) state.proxy(req, res, () => { state.nextCount++; });
  else state.nextCount++;
  return state;
}
async function run(options, payload = '') {
  const state = setup(options);
  const done = finished(state.res);
  state.req.end(payload);
  await done;
  return state;
}

// Ensure this test process really is offline, rather than merely promising not to connect.
test('offline guard blocks network, server bootstrap and .env reads', () => {
  assert.throws(() => require('node:https').request('https://example.test'), /CUSTOMER_OFFLINE_GUARD/);
  assert.throws(() => require('node:net').createServer().listen(0), /CUSTOMER_OFFLINE_GUARD/);
  assert.throws(() => fs.readFileSync('.env'), /CUSTOMER_OFFLINE_GUARD/);
});
test('unset configuration retains legacy, no production default', () => {
  for (const value of [undefined, '', '   ']) {
    // An explicit empty value avoids reading the parent's runtime configuration.
    assert.equal(createPikiApiProxy(value === undefined ? '' : value), undefined);
  }
  const saved = process.env.PIKI_API_URL;
  delete process.env.PIKI_API_URL;
  const app = { use() { assert.fail('must not register a proxy'); } };
  try { registerPikiApiProxy(app); } finally {
    if (saved === undefined) delete process.env.PIKI_API_URL; else process.env.PIKI_API_URL = saved;
  }
});
test('only explicit HTTPS origins; credentials and URL ambiguity fail without disclosure', () => {
  for (const value of ['http://example.test', 'https://user:secret@example.test', 'https://example.test/api',
    'https://example.test/api/..', 'https://example.test/?q=secret', 'https://example.test/#secret',
    '//example.test', 'https://example.test\\private']) {
    assert.throws(() => createPikiApiProxy(value), error => !error.message.includes('secret') && /explicit HTTPS origin/.test(error.message));
  }
  assert.equal(typeof createPikiApiProxy('https://example.test/'), 'function');
});
test('catalog path/query, upstream Host and verbatim JSON are preserved', async () => {
  const payload = ' {"result":{"data":{"json":[{"id":"synthetic","price":2.10}]}}}\n';
  const s = await run({ action: s => s.reply(200, { 'content-type': 'application/json' }, payload) });
  assert.equal(s.calls[0].path, s.req.url);
  assert.equal(s.calls[0].hostname, 'api-stage.example.test');
  assert.equal(s.calls[0].port, '8443');
  assert.equal(s.calls[0].headers.host, 'api-stage.example.test:8443');
  assert.equal(s.res.body, payload); assert.equal(s.nextCount, 0); assert.equal(s.calls.length, 1);
});
test('401, 409 and 503 status and bytes are unchanged; authentication/cookies retain names and scope', async () => {
  const cookies = ['piki_customer_session=synthetic; Path=/; HttpOnly; Secure; SameSite=None',
    'other_session=synthetic; Path=/api/v1; Domain=stage.example.test; Secure'];
  for (const status of [401, 409, 503]) {
    const payload = ` {"error":{"json":{"message":"synthetic","data":{"httpStatus":${status}}}}}\n`;
    const s = await run({ headers: { authorization: 'Bearer synthetic-token', cookie: 'piki_customer_session=synthetic',
      origin: ORIGIN, referer: `${ORIGIN}/`, 'x-csrf-token': 'synthetic-csrf', 'x-piki-surface': 'customer' },
      action: s => s.reply(status, { 'set-cookie': cookies, 'www-authenticate': 'Bearer realm="synthetic"',
        'content-type': 'application/json', 'access-control-allow-origin': ORIGIN }, payload) });
    assert.equal(s.res.statusCode, status); assert.equal(s.res.body, payload);
    assert.deepEqual(s.res.headers['set-cookie'], cookies);
    for (const name of ['authorization', 'cookie', 'origin', 'referer', 'x-csrf-token', 'x-piki-surface']) {
      assert.equal(s.calls[0].headers[name], s.req.headers[name]);
    }
    assert.equal(s.res.headers['www-authenticate'], 'Bearer realm="synthetic"');
    assert.equal(s.res.headers['access-control-allow-origin'], ORIGIN);
    assert.equal(s.calls[0].headers['x-admin-key'], undefined);
    assert.equal(s.calls[0].headers['x-piki-customer-sync-secret'], undefined);
  }
});
test('hop-by-hop and Connection-nominated headers removed in both directions', async () => {
  const s = await run({ headers: { connection: 'keep-alive, x-internal-hop', 'x-internal-hop': 'drop',
    'keep-alive': 'timeout=2', 'transfer-encoding': 'chunked', 'proxy-authorization': 'drop', 'content-type': 'application/json' },
    action: s => s.reply(200, { connection: 'x-private-hop, keep-alive', 'x-private-hop': 'drop',
      'transfer-encoding': 'chunked', 'content-type': 'application/json' }) });
  for (const name of ['connection', 'x-internal-hop', 'keep-alive', 'transfer-encoding', 'proxy-authorization']) {
    assert.equal(s.calls[0].headers[name], undefined);
  }
  for (const name of ['connection', 'x-private-hop', 'transfer-encoding']) assert.equal(s.res.headers[name], undefined);
  assert.equal(s.res.headers['content-type'], 'application/json');
});
test('raw POST forwards exactly once, preserving length and binary bytes', async () => {
  const body = Buffer.from([0, 1, 2, 255, 13, 10, 123, 125]);
  const s = await run({ method: 'POST', headers: { origin: ORIGIN, 'sec-fetch-site': 'same-origin',
    'content-type': 'application/octet-stream', 'content-length': String(body.length) } }, body);
  assert.equal(s.req.pipeCount, 1); assert.equal(s.calls.length, 1); assert.equal(s.calls[0].method, 'POST');
  assert.deepEqual(Buffer.concat(s.client.chunks), body);
  assert.equal(s.calls[0].headers['content-length'], String(body.length));
});
test('unsafe POST rejected before upstream; missing Origin, cross-site, spoofed Forwarded-Host and native rejected', async () => {
  for (const headers of [{}, { origin: 'https://evil.example.test' },
    { origin: ORIGIN, 'sec-fetch-site': 'cross-site' }, { origin: 'https://evil.example.test', 'x-forwarded-host': 'evil.example.test' },
    { origin: 'null' }, { origin: 'https://stage.example.test/evil' }, { origin: 'https://user@stage.example.test' },
    { origin: 'http://stage.example.test' }, { origin: 'capacitor://localhost' }]) {
    const s = await run({ method: 'POST', headers }, 'synthetic');
    assert.equal(s.res.statusCode, 403); assert.equal(s.calls.length, 0); assert.equal(s.req.pipeCount, 0);
    assert.equal(s.nextCount, 0); assert.equal(JSON.parse(s.res.body).error, 'CSRF_ORIGIN_REJECTED');
  }
});
test('own HTTPS Host normalized (case/default port), no forwarded-host trust', async () => {
  const s = await run({ method: 'POST', headers: { host: 'STAGE.EXAMPLE.TEST:443', origin: ORIGIN,
    'x-forwarded-host': 'unrelated.example.test' } }, 'synthetic');
  assert.equal(s.calls.length, 1); assert.equal(s.res.statusCode, 200);
});
test('explicit CSRF allowlist is strict HTTPS, no wildcard, path, native or cross-site bypass', async () => {
  const saved = process.env.CSRF_ALLOWED_ORIGINS;
  process.env.CSRF_ALLOWED_ORIGINS = 'https://trusted.example.test, *, https://*.wild.example.test, http://insecure.example.test, https://path.example.test/path, capacitor://localhost';
  try {
    const s = await run({ method: 'POST', headers: { origin: 'https://trusted.example.test' } });
    assert.equal(s.calls.length, 1);
    for (const origin of ['https://child.wild.example.test', 'http://insecure.example.test', 'https://path.example.test', 'capacitor://localhost']) {
      const denied = await run({ method: 'POST', headers: { origin } });
      assert.equal(denied.res.statusCode, 403); assert.equal(denied.calls.length, 0);
    }
    const crossSite = await run({ method: 'POST', headers: { origin: 'https://trusted.example.test', 'sec-fetch-site': 'cross-site' } });
    assert.equal(crossSite.res.statusCode, 403);
  } finally {
    if (saved === undefined) delete process.env.CSRF_ALLOWED_ORIGINS; else process.env.CSRF_ALLOWED_ORIGINS = saved;
  }
});
test('API/v1 SSE path preserved and chunks emitted immediately without a total deadline', async () => {
  const s = setup({ url: '/api/v1/realtime/events?cursor=a%2Fb', action: s => s.reply(200,
    { 'content-type': 'text/event-stream', 'cache-control': 'no-cache, no-transform', connection: 'keep-alive' }, null) });
  s.req.end();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(s.calls[0].path, '/api/v1/realtime/events?cursor=a%2Fb');
  assert.equal(s.res.headersSent, true); assert.equal(s.res.headers.connection, undefined);
  s.incoming.write(': heartbeat\n\n');
  assert.equal(s.res.body, ': heartbeat\n\n');
  const done = finished(s.res);
  s.incoming.end('event: ready\ndata: {"synthetic":true}\n\n'); await done;
  assert.equal(s.res.body, ': heartbeat\n\nevent: ready\ndata: {"synthetic":true}\n\n');
  assert.equal(s.client.timeoutMs, 30_000); assert.equal(s.nextCount, 0);
});
test('unscoped routes never forward root/private API, OAuth, Stripe, piki-api or unknown routes', () => {
  for (const url of ['/api', '/api/admin', '/health', '/private', '/api/trpc-other', '/api/v10/orders',
    '/api/stripe/webhook', '/api/oauth/callback', '/piki-api/catalog.list', '//other.example.test/api/v1', '/unknown']) {
    const s = setup({ url });
    assert.equal(s.calls.length, 0); assert.equal(s.nextCount, 1); s.req.destroy(); s.res.destroy();
  }
});
test('encoded or normalized traversal cannot escape scoped routes', async () => {
  for (const url of ['/api/v1/../admin', '/api/v1/%2e%2e/admin', '/api/v1/a%2F..%2Fadmin',
    '/api/v1/%252e%252e/admin', '/api/trpc/..\\admin', '/api/v1//admin', '/api/v1/%ZZ', '/api/v1/%00private']) {
    const s = await run({ url });
    assert.equal(s.res.statusCode, 400); assert.equal(s.calls.length, 0); assert.equal(s.nextCount, 0);
  }
});
test('request error/constructor failure yields sanitized 502, once, never next/fallback/retry or logging', async () => {
  const logs = []; const saved = [console.log, console.warn, console.error];
  console.log = console.warn = console.error = (...args) => logs.push(args);
  try {
    const s = await run({ action: s => s.client.emit('error', new Error('secret Bearer synthetic-token')) });
    assert.equal(s.res.statusCode, 502); assert.equal(s.res.body, '{"error":"UPSTREAM_UNAVAILABLE"}');
    assert.equal(s.calls.length, 1); assert.equal(s.nextCount, 0); assert.equal(s.client.destroyed, true);
    const req = new PassThrough(); req.url = '/api/trpc/catalog.list'; req.method = 'GET'; req.headers = { host: 'stage.example.test' };
    const res = new FakeResponse(); let next = 0;
    const done = finished(res);
    createPikiApiProxy(API, () => { throw new Error('secret'); })(req, res, () => next++);
    await done; req.destroy(); assert.equal(res.statusCode, 502); assert.equal(next, 0);
    assert.deepEqual(logs, []);
  } finally { [console.log, console.warn, console.error] = saved; }
});
test('upstream socket timeout produces 504 and no fallback/retry', async () => {
  const s = await run({ action: s => s.client.timeoutCallback() });
  assert.equal(s.res.statusCode, 504); assert.equal(s.res.body, '{"error":"UPSTREAM_TIMEOUT"}');
  assert.equal(s.calls.length, 1); assert.equal(s.nextCount, 0); assert.equal(s.client.destroyed, true);
});
test('DNS/connect/header deadline is bounded without real timers or network', async () => {
  const saved = global.setTimeout; let deadline;
  global.setTimeout = (callback, ms) => { assert.equal(ms, 30_000); deadline = callback; return { unref() {} }; };
  let s;
  try { s = setup({ action() {} }); } finally { global.setTimeout = saved; }
  const done = finished(s.res); deadline(); await done; s.req.destroy();
  assert.equal(s.res.statusCode, 504); assert.equal(s.calls.length, 1); assert.equal(s.nextCount, 0);
});
test('partial upstream stream errors destroy downstream rather than replacing status/payload', async () => {
  const s = setup({ action: s => s.reply(409, { 'content-type': 'application/json' }, null) });
  s.req.end(); await new Promise(resolve => setImmediate(resolve));
  s.incoming.write('{"partial":');
  s.incoming.emit('error', new Error('secret'));
  assert.equal(s.res.statusCode, 409); assert.equal(s.res.body, '{"partial":');
  assert.equal(s.res.destroyed, true); assert.equal(s.client.destroyed, true); assert.equal(s.nextCount, 0);
});
test('client abort, raw input error and SSE disconnect release upstream, no fallback', async () => {
  const abort = setup({ action() {} }); abort.req.emit('aborted');
  assert.equal(abort.client.destroyed, true); assert.equal(abort.nextCount, 0); abort.res.destroy(); abort.req.destroy();
  const inputError = setup({ action() {} }); const done = finished(inputError.res);
  inputError.req.emit('error', new Error('synthetic input error')); await done;
  assert.equal(inputError.res.statusCode, 502); assert.equal(inputError.client.destroyed, true); inputError.req.destroy();
  const stream = setup({ action: s => s.reply(200, { 'content-type': 'text/event-stream' }, null) });
  stream.req.end(); await new Promise(resolve => setImmediate(resolve)); stream.res.destroy();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(stream.incoming.destroyed, true); assert.equal(stream.client.destroyed, true); assert.equal(stream.nextCount, 0);
});
test('registration precedes every body parser, local realtime and local tRPC without altering Stripe/OAuth', () => {
  const source = fs.readFileSync(path.join(__dirname, '../server/_core/index.ts'), 'utf8');
  const registration = source.indexOf('registerPikiApiProxy(app)');
  assert.ok(registration > 0);
  for (const marker of ['express.raw(', 'express.json(', 'express.urlencoded(', 'registerCustomerRealtime(app)', 'app.use("/api/trpc"']) {
    assert.ok(registration < source.indexOf(marker), marker);
  }
  assert.match(source, /registerStripeWebhook\(app\)/); assert.match(source, /registerOAuthRoutes\(app\)/);
});

test('staging uses individual httpLink requests matching its single-procedure API contract', () => {
  const source = fs.readFileSync(path.join(__dirname, '../client/src/main.tsx'), 'utf8');
  assert.match(source, /import\s*\{\s*httpLink,\s*TRPCClientError\s*\}\s*from\s*["']@trpc\/client["']/);
  assert.match(source, /links:\s*\[httpLink\(\{/);
  assert.doesNotMatch(source, /httpBatchLink/);
  assert.match(source, /transformer:\s*superjson/);
});
