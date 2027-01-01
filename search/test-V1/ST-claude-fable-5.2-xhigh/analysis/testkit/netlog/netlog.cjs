// Test-kit network recorder for Node processes (NODE_OPTIONS="--require .../netlog.cjs").
// Logs every TCP connect, UDP send and DNS lookup to NETLOG_FILE. Behaviour is unchanged.
const fs = require("fs");
const LOG = process.env.NETLOG_FILE;
if (LOG) {
  const rec = (kind, addr) => {
    try {
      fs.appendFileSync(LOG, JSON.stringify({ t: Date.now() / 1000, pid: process.pid, rt: "node", kind, addr: String(addr) }) + "\n");
    } catch {}
  };
  const net = require("net");
  const origConnect = net.Socket.prototype.connect;
  net.Socket.prototype.connect = function (...args) {
    try {
      let o = args[0];
      if (Array.isArray(o)) o = o[0];
      if (o && typeof o === "object") rec("connect", o.path ? `unix:${o.path}` : `${o.host || "localhost"}:${o.port}`);
      else rec("connect", `${args[1] || "localhost"}:${o}`);
    } catch {}
    return origConnect.apply(this, args);
  };
  const dns = require("dns");
  const origLookup = dns.lookup;
  dns.lookup = function (host, ...rest) {
    rec("resolve", host);
    return origLookup.call(this, host, ...rest);
  };
  const dgram = require("dgram");
  const origSend = dgram.Socket.prototype.send;
  dgram.Socket.prototype.send = function (...args) {
    try {
      const nums = args.filter((a) => typeof a === "number");
      const strs = args.filter((a) => typeof a === "string");
      rec("sendto", `${strs[strs.length - 1] || "?"}:${nums[nums.length - 1] || "?"}`);
    } catch {}
    return origSend.apply(this, args);
  };
}
