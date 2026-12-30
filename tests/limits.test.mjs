// The connection behind a request, and the scrambled form limits and reports keep of it. No database needed.
import assert from "node:assert/strict";
import { clientIp } from "../lib/http.js";
import { keyed, reservedName } from "../lib/auth.js";
const ip = (v) => clientIp({ headers: { "x-forwarded-for": v } });
assert.equal(ip("203.0.113.9, 10.0.0.1"), "203.0.113.9");
assert.equal(ip("::ffff:203.0.113.9"), "203.0.113.9");
assert.equal(ip("2001:db8:1:2:aaaa:bbbb:cccc:dddd"), "2001:db8:1:2::"); assert.equal(ip("2001:DB8:0001:2::9"), "2001:db8:1:2::");
assert.equal(ip("2001:db8::1"), "2001:db8:0:0::"); assert.equal(ip("::1"), "0:0:0:0::");
assert.notEqual(ip("2001:db8:1:3::1"), ip("2001:db8:1:2::1")); assert.equal(clientIp({ headers: {} }), "unknown");
assert.match(keyed("a"), /^[0-9a-f]{32}$/); assert.equal(keyed("a"), keyed("a")); assert.notEqual(keyed("a"), keyed("b"));
const was = process.env.POSTGRES_URL, k = keyed("a"); process.env.POSTGRES_URL = "postgres://other"; assert.notEqual(keyed("a"), k);
if (was === undefined) delete process.env.POSTGRES_URL; else process.env.POSTGRES_URL = was;
for (const s of ["Edward Hill", "edward  hill", "EDWARD P. HILL", "E d w a r d Hill", "Edwárd Hill", "Edward Hi11", "Еdward Hill", "Edward\u200b Hill", "Edward Hill 2", "Admin", "ADM1N", "Site Admin", "Bob (admin)", "Moderator", "Tennessee Valley Angler", "TVAngler", "tvangler.com"]) assert.ok(reservedName(s), s);
for (const s of ["", "Edward", "Ed", "Edward Hillman", "Hill", "Bob Hill", "Angler", "Tennessee Angler", "Valley Angler", "Bob 4", "Madmin", "Ann-Marie O'Neil", "José", "Will Hill"]) assert.ok(!reservedName(s), s);
console.log("ok limits: connections are grouped and scrambled");
