import http from "http";
import bcrypt from "bcrypt";
import { app } from "../app";
import { prisma } from "../lib/prisma";
import { redis } from "../lib/redis";

interface EndpointResult {
  name: string;
  requests: number;
  concurrency: number;
  success: number;
  failed: number;
  durationMs: number;
  rps: number;
  minMs: number;
  avgMs: number;
  p50Ms: number;
  p95Ms: number;
  p99Ms: number;
  maxMs: number;
}

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length));
  return Number(sorted[idx].toFixed(2));
}

async function runScenario(
  baseUrl: string,
  name: string,
  path: string,
  method: string,
  totalRequests: number,
  concurrency: number,
  headers: Record<string, string> = {},
  body?: string
): Promise<EndpointResult> {
  const latencies: number[] = [];
  let success = 0;
  let failed = 0;
  let nextIdx = 0;

  const startAll = performance.now();

  async function worker() {
    while (true) {
      const idx = nextIdx++;
      if (idx >= totalRequests) break;

      const t0 = performance.now();
      try {
        const res = await fetch(`${baseUrl}${path}`, {
          method,
          headers: {
            "Content-Type": "application/json",
            ...headers,
          },
          body,
        });
        await res.arrayBuffer();
        const dt = performance.now() - t0;
        latencies.push(dt);
        if (res.ok) success++;
        else failed++;
      } catch {
        const dt = performance.now() - t0;
        latencies.push(dt);
        failed++;
      }
    }
  }

  await Promise.all(Array.from({ length: concurrency }, () => worker()));
  const durationMs = performance.now() - startAll;

  latencies.sort((a, b) => a - b);
  const sum = latencies.reduce((a, b) => a + b, 0);

  return {
    name,
    requests: totalRequests,
    concurrency,
    success,
    failed,
    durationMs: Number(durationMs.toFixed(1)),
    rps: Number(((totalRequests / durationMs) * 1000).toFixed(1)),
    minMs: Number((latencies[0] || 0).toFixed(2)),
    avgMs: Number((sum / (latencies.length || 1)).toFixed(2)),
    p50Ms: percentile(latencies, 50),
    p95Ms: percentile(latencies, 95),
    p99Ms: percentile(latencies, 99),
    maxMs: Number((latencies[latencies.length - 1] || 0).toFixed(2)),
  };
}

async function main() {
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const addr = server.address() as any;
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  // Create a temporary verified candidate for authenticated load scenarios
  const loadEmail = `loadtest_${Date.now()}@example.com`;
  const loadPass = "LoadPass123";
  const hash = await bcrypt.hash(loadPass, 8);
  await prisma.user.create({
    data: {
      name: "Load Test Candidate",
      email: loadEmail,
      passwordHash: hash,
      role: "CANDIDATE",
      emailVerified: true,
    },
  });

  const loginRes = await fetch(`${baseUrl}/api/v1/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: loadEmail, password: loadPass }),
  });
  const loginJson: any = await loginRes.json();
  const token = loginJson?.data?.accessToken;
  if (!token) {
    throw new Error("Load test login failed: " + JSON.stringify(loginJson));
  }
  const authHeaders = { Authorization: `Bearer ${token}` };

  const scenarios: EndpointResult[] = [];
  scenarios.push(await runScenario(baseUrl, "GET /health", "/health", "GET", 200, 25));
  scenarios.push(
    await runScenario(baseUrl, "GET /api/v1/meta/options (Redis cached)", "/api/v1/meta/options", "GET", 200, 25)
  );
  scenarios.push(
    await runScenario(baseUrl, "GET /api/v1/dashboard/summary", "/api/v1/dashboard/summary", "GET", 100, 20, authHeaders)
  );
  scenarios.push(
    await runScenario(baseUrl, "GET /api/v1/coding/problems", "/api/v1/coding/problems?limit=20", "GET", 100, 20, authHeaders)
  );
  scenarios.push(
    await runScenario(baseUrl, "GET /api/v1/history", "/api/v1/history?limit=15", "GET", 100, 20, authHeaders)
  );

  console.log(JSON.stringify(scenarios, null, 2));

  await prisma.user.deleteMany({ where: { email: loadEmail } });
  server.close();
  await prisma.$disconnect();
  await redis.quit();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
