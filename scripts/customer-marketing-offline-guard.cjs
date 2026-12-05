// Full-suite guard: production/external I/O is forbidden. The existing HTTP
// regression tests may bind port 0 on 127.0.0.1 and call ONLY those own ports.
const fs = require('node:fs');
const net = require('node:net');
const allowedPorts = new Set();
const deny = operation => { throw new Error(`CUSTOMER_MARKETING_OFFLINE_GUARD: ${operation} blocked`); };
const destination = args => {
  if (Array.isArray(args[0])) return destination(args[0]);
  const first = args[0];
  if (first instanceof URL || typeof first === 'string' && /^https?:/.test(first)) {
    const url = new URL(first); return { host: url.hostname, port: Number(url.port || (url.protocol === 'https:' ? 443 : 80)) };
  }
  if (first && typeof first === 'object') return { host: first.hostname || first.host, port: Number(first.port) };
  return { port: Number(first), host: args[1] };
};
const assertLocal = (args, operation) => {
  const { host, port } = destination(args);
  if (host !== '127.0.0.1' || !allowedPorts.has(port)) deny(operation);
};
const listen = net.Server.prototype.listen;
net.Server.prototype.listen = function (...args) {
  const { host, port } = destination(args);
  if (host !== '127.0.0.1' || port !== 0) deny('non-fixture Server.listen');
  this.once('listening', () => {
    const address = this.address();
    if (address && typeof address === 'object') { allowedPorts.add(address.port); this.once('close', () => allowedPorts.delete(address.port)); }
  });
  return listen.apply(this, args);
};
const connect = net.Socket.prototype.connect;
net.Socket.prototype.connect = function (...args) { assertLocal(args, 'Socket.connect'); return connect.apply(this, args); };
for (const [name, methods] of Object.entries({
  'node:net': ['connect', 'createConnection'],
  'node:http': ['request', 'get'],
  'node:https': ['request', 'get'],
})) {
  const module = require(name);
  for (const method of methods) { const original = module[method]; module[method] = function (...args) { assertLocal(args, `${name}.${method}`); return original.apply(this, args); }; }
}
// Node also calls lookup for a literal address when binding its local fixtures.
// The original implementation resolves an IPv4 literal without DNS/network I/O.
const dns = require('node:dns');
const lookup = dns.lookup;
dns.lookup = function (hostname, ...args) {
  if (hostname !== '127.0.0.1') deny('node:dns.lookup');
  return lookup.call(this, hostname, ...args);
};
for (const [name, methods] of Object.entries({ 'node:tls': ['connect'], 'node:dns': ['resolve', 'resolve4', 'resolve6'], 'node:dgram': ['createSocket'] })) {
  const module = require(name); for (const method of methods) module[method] = () => deny(`${name}.${method}`);
}
const originalFetch = globalThis.fetch;
globalThis.fetch = function (input, init) {
  const url = typeof input === 'object' && input !== null && 'url' in input ? input.url : input;
  assertLocal([url], 'fetch'); return originalFetch(input, init);
};
for (const method of ['readFileSync', 'readFile', 'openSync', 'open', 'createReadStream']) {
  const original = fs[method];
  fs[method] = function (path, ...args) { if (/(?:^|[/\\])\.env(?:$|[.\/\\])/.test(String(path))) deny('.env read'); return original.call(this, path, ...args); };
}
for (const method of ['readFile', 'open']) {
  const original = fs.promises[method];
  fs.promises[method] = function (path, ...args) { if (/(?:^|[/\\])\.env(?:$|[.\/\\])/.test(String(path))) deny('.env read'); return original.call(this, path, ...args); };
}
require('node:module').syncBuiltinESMExports();
