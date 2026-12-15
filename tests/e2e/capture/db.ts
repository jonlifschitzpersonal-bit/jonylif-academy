import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import pg from "pg";

/** Acceso de solo inspección a la base desechable del servidor E2E (scripts/e2e-capture-server.ts). */
type Harness = { superUrl: string; workerEnv: Record<string, string> };
const harness = (): Harness => JSON.parse(readFileSync("test-results/e2e-capture/db.json", "utf8")) as Harness;

export async function withDb<T>(fn: (c: pg.Client) => Promise<T>): Promise<T> {
  const { superUrl } = harness();
  const c = new pg.Client({ connectionString: superUrl });
  await c.connect();
  try {
    return await fn(c);
  } finally {
    await c.end();
  }
}

export async function stateFor(emailKey: string) {
  return withDb(async (c) => {
    const { rows } = await c.query(
      `select (select count(*) from academy.contacts where email_key = $1)::int as contacts,
              (select count(*) from academy.intents i join academy.contacts ct on ct.id = i.contact_id
                where ct.email_key = $1 and i.purpose <> 'marketing')::int as intents,
              (select count(*) from academy.consent_events e join academy.contacts ct on ct.id = e.contact_id
                where ct.email_key = $1 and e.purpose <> 'marketing')::int as purpose_events,
              (select count(*) from academy.consent_events e join academy.contacts ct on ct.id = e.contact_id
                where ct.email_key = $1 and e.purpose = 'marketing')::int as marketing_events,
              (select count(*) from academy.marketing_preferences p join academy.contacts ct on ct.id = p.contact_id
                where ct.email_key = $1)::int as prefs`,
      [emailKey],
    );
    return rows[0] as Record<"contacts" | "intents" | "purpose_events" | "marketing_events" | "prefs", number>;
  });
}

/**
 * Ejecuta el procesador real del outbox (`node scripts/outbox-worker.ts`, como `npm run outbox:work`) con la
 * configuración del servidor E2E. El correo fake deja los mensajes en test-results/e2e-capture/mail.
 */
export function runOutboxWorker(): string {
  const r = spawnSync(process.execPath, ["scripts/outbox-worker.ts"], {
    env: { ...process.env, ...harness().workerEnv },
    encoding: "utf8",
    timeout: 30_000,
  });
  if (r.status !== 0) throw new Error(`outbox-worker terminó con ${r.status}: ${r.stderr}`);
  return r.stdout;
}

export type FakeMail = { to: string; subject: string; text: string; html: string; idempotencyKey: string };

/** Mensajes que el correo fake «entregó» a esta dirección, en orden de envío. */
export function mailFor(address: string): FakeMail[] {
  const dir = harness().workerEnv.FAKE_EMAIL_DIR!;
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((f) => f.endsWith(".json"))
    .sort()
    .map((f) => JSON.parse(readFileSync(join(dir, f), "utf8")) as FakeMail)
    .filter((m) => m.to.toLowerCase() === address.toLowerCase());
}

/** Enlace de confirmación dentro del texto del correo. */
export function confirmLinkIn(mail: FakeMail): string {
  const m = /^(http\S+\/confirmar\?p=[a-z]+#[A-Za-z0-9_-]{43})$/m.exec(mail.text);
  if (!m) throw new Error("el correo no tiene enlace de confirmación");
  return m[1]!;
}

export async function verificationState(emailKey: string) {
  return withDb(async (c) => {
    const { rows } = await c.query(
      `select i.purpose, i.status,
              (select count(*) from academy.verifications v where v.intent_id = i.id)::int as links,
              (select count(*) from academy.verifications v where v.intent_id = i.id and v.used_at is not null)::int as used,
              (select count(*) from academy.consent_events e where e.contact_id = ct.id and e.choice = 'confirmed')::int as confirmed_events
         from academy.intents i join academy.contacts ct on ct.id = i.contact_id
        where ct.email_key = $1 order by i.purpose`,
      [emailKey],
    );
    return rows as { purpose: string; status: string; links: number; used: number; confirmed_events: number }[];
  });
}
