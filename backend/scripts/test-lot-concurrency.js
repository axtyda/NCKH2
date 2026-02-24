/**
 * Test script for Lot concurrency (TOCTOU / VersionError handling).
 *
 * Run with the backend server and DB available. Optionally set BASE_URL and AUTH_HEADER.
 *
 * Usage:
 *   node backend/scripts/test-lot-concurrency.js [lot_id] [zone_id]
 *
 * What it does:
 *   Fires two concurrent requests that both modify the same Lot (e.g. updateZone and
 *   updateSlot, or two updateZone calls). One should succeed (200) and the other
 *   either succeed on retry or return 409 Conflict. If you see both 200 with no
 *   409, the operations may not have conflicted (different zones/slots) or
 *   optimistic locking is not triggering.
 *
 * Example (after starting server and having a lot with at least one zone with a slot):
 *   BASE_URL=http://localhost:5000 AUTH_HEADER="Bearer <token>" node backend/scripts/test-lot-concurrency.js LOT123 ZONE-1
 */

const http = require("http");
const https = require("https");

const BASE_URL = process.env.BASE_URL || "http://localhost:5000";
const AUTH_HEADER = process.env.AUTH_HEADER || "";

const lotId = process.argv[2] || "LOT1";
const zoneId = process.argv[3] || "ZONE-1";

function request(method, path, body = null) {
  const url = new URL(path, BASE_URL);
  const isHttps = url.protocol === "https:";
  const options = {
    hostname: url.hostname,
    port: url.port || (isHttps ? 443 : 80),
    path: url.pathname + url.search,
    method,
    headers: {
      "Content-Type": "application/json",
      ...(AUTH_HEADER ? { Authorization: AUTH_HEADER } : {}),
    },
  };
  if (body && (method === "POST" || method === "PUT" || method === "PATCH"))
    options.headers["Content-Length"] = Buffer.byteLength(JSON.stringify(body));

  return new Promise((resolve, reject) => {
    const req = (isHttps ? https : http).request(options, (res) => {
      let data = "";
      res.on("data", (chunk) => (data += chunk));
      res.on("end", () =>
        resolve({
          statusCode: res.statusCode,
          body: data ? JSON.parse(data) : null,
        })
      );
    });
    req.on("error", reject);
    if (body && (method === "POST" || method === "PUT" || method === "PATCH"))
      req.write(JSON.stringify(body));
    req.end();
  });
}

async function run() {
  console.log("Lot concurrency test");
  console.log("BASE_URL:", BASE_URL);
  console.log("lot_id:", lotId, "zone_id:", zoneId);
  console.log("");

  // Two concurrent PUTs to the same zone — both do read-modify-save on the same Lot.
  // One should get 200; the other 200 (retry succeeded) or 409 (retry also conflicted).
  const pathZone = `/api/lots/${lotId}/zones/${zoneId}`;
  const ts = Date.now();
  const [resA, resB] = await Promise.all([
    request("PUT", pathZone, { zoneName: "Zone A " + ts }),
    request("PUT", pathZone, { zoneName: "Zone B " + (ts + 1) }),
  ]);

  console.log("Concurrent PUT zone (A):", resA.statusCode, resA.body?.message || "");
  console.log("Concurrent PUT zone (B):", resB.statusCode, resB.body?.message || "");

  const got409 = resA.statusCode === 409 || resB.statusCode === 409;
  const both200 = resA.statusCode === 200 && resB.statusCode === 200;

  if (got409) {
    console.log("\nExpected: one request got 409 Conflict (optimistic locking; retry exhausted).");
  } else if (both200) {
    console.log("\nBoth 200: one succeeded, the other succeeded on retry (same Lot, so one retry expected).");
  } else {
    console.log("\nCheck: one or both failed (404, 500). Ensure lot and zone exist.");
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
