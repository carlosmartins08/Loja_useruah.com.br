// Preload only in the isolated Next development process and its children.
const net = require('node:net');
const originalConnect = net.Socket.prototype.connect;
net.Socket.prototype.connect = function (...args) {
  const first = Array.isArray(args[0]) ? args[0][0] : args[0];
  const host = typeof first === 'object' ? first.host : args[1];
  const port = Number(typeof first === 'object' ? first.port : first);
  if (!['127.0.0.1','::1'].includes(host) || (port !== 3311 && port !== 33318 && port < 49152) || !Number.isInteger(port)) {
    console.error('04B_EGRESS_DENIED');
    throw new Error('04B_EGRESS_DENIED');
  }
  return originalConnect.apply(this,args);
};
