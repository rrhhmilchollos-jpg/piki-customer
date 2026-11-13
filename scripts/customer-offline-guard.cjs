const fs = require('node:fs');
const blocked = (operation) => function () { throw new Error(`CUSTOMER_OFFLINE_GUARD: ${operation} blocked`); };
for (const [name, methods] of Object.entries({
  'node:net': ['connect', 'createConnection'], 'node:tls': ['connect'],
  'node:http': ['request', 'get'], 'node:https': ['request', 'get'],
  'node:dns': ['lookup', 'resolve', 'resolve4', 'resolve6'],
  'node:dgram': ['createSocket'],
})) {
  const module = require(name);
  for (const method of methods) module[method] = blocked(`${name}.${method}`);
}
const net = require('node:net');
net.Socket.prototype.connect = blocked('Socket.connect');
net.Server.prototype.listen = blocked('Server.listen');
globalThis.fetch = blocked('fetch');
for (const method of ['readFileSync', 'readFile', 'openSync', 'open', 'createReadStream']) {
  const original = fs[method];
  fs[method] = function (path, ...args) {
    const value = String(path);
    if (/(?:^|[/\\])\.env(?:$|[.\/\\])/.test(value)) throw new Error('CUSTOMER_OFFLINE_GUARD: .env read blocked');
    return original.call(this, path, ...args);
  };
}
const promises = fs.promises;
for (const method of ['readFile', 'open']) {
  const original = promises[method];
  promises[method] = function(path, ...args) {
    if (/(?:^|[/\\])\.env(?:$|[.\/\\])/.test(String(path))) throw new Error('CUSTOMER_OFFLINE_GUARD: .env read blocked');
    return original.call(this, path, ...args);
  };
}
require('node:module').syncBuiltinESMExports();
