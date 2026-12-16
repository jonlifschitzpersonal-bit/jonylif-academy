import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
// @ts-expect-error: el Worker es JavaScript plano (se despliega tal cual en Cloudflare)
import { handle, MAX_BYTES } from "../../workers/backup-intake/worker.js";
import { backupFileName, objectKeys } from "../../src/server/backup/storage.ts";

/** DEV-16, ADR-0021: el Worker que recibe copias solo escribe sobres cifrados, con el token de su entorno. */
const STAGING = "s".repeat(43);
const PRODUCTION = "p".repeat(43);
const sha = (t: string) => createHash("sha256").update(t).digest("hex");
const TOKENS = JSON.stringify({ staging: sha(STAGING), production: sha(PRODUCTION) });
const KEY = "daily/academy-staging-20261216T063000Z-s0006.jlab";
const ENVELOPE = new Uint8Array([...Buffer.from("JLAB1\n"), 0, 0, 0, 2, 123, 125, 9, 9]);

function bucket(existing: string[] = []) {
  const objects = new Map<string, Uint8Array>(existing.map((k) => [k, new Uint8Array([1])]));
  return {
    objects,
    head: async (k: string) => (objects.has(k) ? { key: k } : null),
    put: async (k: string, body: Uint8Array) => void objects.set(k, body),
  };
}

const put = (key: string, opts: { token?: string; body?: Uint8Array<ArrayBuffer>; method?: string; length?: string } = {}) => {
  const body = opts.body ?? ENVELOPE;
  return new Request(`https://intake.cuenta.workers.dev/${key}`, {
    method: opts.method ?? "PUT",
    headers: {
      ...(opts.token === undefined ? { authorization: `Bearer ${STAGING}` } : opts.token ? { authorization: `Bearer ${opts.token}` } : {}),
      "content-length": opts.length ?? String(body.byteLength),
    },
    ...(opts.method && opts.method !== "PUT" ? {} : { body }),
  });
};

describe("Worker de recepción de copias", () => {
  it("guarda un sobre cifrado con el token de su entorno (201)", async () => {
    const b = bucket();
    const res = await handle(put(KEY), { BUCKET: b, TOKENS });
    expect(res.status).toBe(201);
    expect(await res.text()).toBe("");
    expect(b.objects.get(KEY)).toEqual(ENVELOPE);
  });

  it("no lee, no lista ni borra: solo PUT", async () => {
    for (const method of ["GET", "HEAD", "DELETE", "POST"]) {
      expect((await handle(put(KEY, { method }), { BUCKET: bucket([KEY]), TOKENS })).status).toBe(405);
    }
  });

  it("rechaza sin token, con otro token o con el token de otro entorno", async () => {
    expect((await handle(put(KEY, { token: "" }), { BUCKET: bucket(), TOKENS })).status).toBe(401);
    expect((await handle(put(KEY, { token: "x".repeat(43) }), { BUCKET: bucket(), TOKENS })).status).toBe(401);
    expect((await handle(put(KEY, { token: PRODUCTION }), { BUCKET: bucket(), TOKENS })).status).toBe(401);
    const prodKey = KEY.replace("staging", "production");
    expect((await handle(put(prodKey, { token: STAGING }), { BUCKET: bucket(), TOKENS })).status).toBe(401);
    expect((await handle(put(prodKey, { token: PRODUCTION }), { BUCKET: bucket(), TOKENS })).status).toBe(201);
  });

  it("solo nombres de copia válidos", async () => {
    for (const k of ["otro/x.jlab", "daily/../x.jlab", "daily/academy-local-20261216T063000Z-s0006.jlab", "daily/academy-staging-x.jlab"]) {
      expect((await handle(put(k), { BUCKET: bucket(), TOKENS })).status, k).toBe(404);
    }
  });

  it("nunca pisa (412), solo sobres JLAB1 (415) y con un tamaño acotado (413)", async () => {
    expect((await handle(put(KEY), { BUCKET: bucket([KEY]), TOKENS })).status).toBe(412);
    expect((await handle(put(KEY, { body: new Uint8Array([80, 71, 68, 77, 80, 0]) }), { BUCKET: bucket(), TOKENS })).status).toBe(415);
    expect((await handle(put(KEY, { length: String(MAX_BYTES + 1) }), { BUCKET: bucket(), TOKENS })).status).toBe(413);
    expect((await handle(put(KEY, { length: "0" }), { BUCKET: bucket(), TOKENS })).status).toBe(413);
  });

  it("acepta exactamente los nombres que arma db:backup", async () => {
    for (const env of ["staging", "production"] as const) {
      const [key] = objectKeys(backupFileName(env, "2026-12-16T20:15:03.123Z", "0006"), new Date("2026-12-16T20:15:03Z"));
      const res = await handle(put(key!, { token: env === "staging" ? STAGING : PRODUCTION }), { BUCKET: bucket(), TOKENS });
      expect(res.status, key).toBe(201);
    }
  });

  it("con la configuración rota no acepta nada", async () => {
    expect((await handle(put(KEY), { BUCKET: bucket(), TOKENS: "{" })).status).toBe(503);
    expect((await handle(put(KEY), { BUCKET: bucket(), TOKENS: undefined })).status).toBe(401);
  });
});
