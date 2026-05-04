/**
 * Log Simulator (for live demo)
 *
 * Sends random log events to your backend via tRPC "incident.ingest".
 *
 * Run:
 *   pnpm tsx scripts/log-simulator.ts --rate 3
 */

type Args = {
  ratePerSecond: number;
  endpoint: string;
  count: number | null;
};

function parseArgs(): Args {
  const rateIdx = process.argv.indexOf("--rate");
  const endpointIdx = process.argv.indexOf("--endpoint");
  const countIdx = process.argv.indexOf("--count");

  const rateRaw = rateIdx >= 0 ? process.argv[rateIdx + 1] : undefined;
  const endpointRaw = endpointIdx >= 0 ? process.argv[endpointIdx + 1] : undefined;
  const countRaw = countIdx >= 0 ? process.argv[countIdx + 1] : undefined;

  const parsedRate = rateRaw !== undefined ? Number(rateRaw) : NaN;
  const safeRatePerSecond = Number.isFinite(parsedRate) && parsedRate > 0 ? parsedRate : 2;

  return {
    ratePerSecond: Math.max(0.01, safeRatePerSecond),
    // IMPORTANT: the app uses httpBatchLink, so we must send batch-formatted requests.
    endpoint:
      endpointRaw ??
      "http://localhost:3000/api/trpc/incident.ingest?batch=1",
    count: countRaw ? Math.max(1, Number(countRaw)) : null,
  };
}

function rand<T>(items: T[]): T {
  return items[Math.floor(Math.random() * items.length)];
}

function randomIp() {
  return `${Math.floor(Math.random() * 223) + 1}.${Math.floor(
    Math.random() * 255
  )}.${Math.floor(Math.random() * 255)}.${Math.floor(Math.random() * 255)}`;
}

function buildLog() {
  const scenarios = [
    {
      eventType: "auth_failed",
      raw: () => `Multiple failed login attempts for user admin from ${randomIp()}`,
    },
    {
      eventType: "sql_injection",
      raw: () => `SQL injection attempt detected: SELECT * FROM users WHERE 1=1; source=${randomIp()}`,
    },
    {
      eventType: "phishing",
      raw: () => `Phishing email detected with malicious link http://evil.test/login from ${randomIp()}`,
    },
    {
      eventType: "malware",
      raw: () => `Malware signature detected in downloaded file on host ${randomIp()}`,
    },
    {
      eventType: "ddos",
      raw: () => `Traffic spike 100x normal from botnet, source=${randomIp()}`,
    },
  ] as const;

  const s = rand([...scenarios]);
  return {
    sourceIp: randomIp(),
    destinationIp: randomIp(),
    eventType: s.eventType,
    rawLog: s.raw(),
    timestamp: new Date().toISOString(),
  };
}

async function main() {
  const args = parseArgs();
  const intervalMs = Math.max(50, Math.floor(1000 / args.ratePerSecond));

  console.log("Log simulator started");
  console.log(`- endpoint: ${args.endpoint}`);
  console.log(`- rate: ${args.ratePerSecond}/sec (interval ~${intervalMs}ms)`);
  if (args.count) console.log(`- count: ${args.count}`);

  let sent = 0;
  // tRPC batch format: POST /api/trpc/<path>?batch=1 with {"0":{"json": <input>}}
  while (args.count == null || sent < args.count) {
    const payload = buildLog();
    const body = JSON.stringify({ 0: { json: payload } });

    try {
      const resp = await fetch(args.endpoint, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body,
      });
      if (!resp.ok) {
        const t = await resp.text().catch(() => "");
        console.error("Failed:", resp.status, resp.statusText, t);
      } else {
        // Response is an array for batch calls.
        // We don't need the payload for demo; just ensure it's OK.
        await resp.text().catch(() => "");
        sent++;
        console.log(`#${sent} sent`, payload.eventType, payload.sourceIp);
      }
    } catch (e) {
      console.error("Network error:", e);
    }

    await new Promise((r) => setTimeout(r, intervalMs));
  }

  console.log("Log simulator finished.");
}

main().catch((e) => {
  console.error("Fatal:", e);
  process.exit(1);
});

