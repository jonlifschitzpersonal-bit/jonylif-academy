import { readFileSync } from "node:fs";
import pg from "pg";

/** Acceso de solo inspección a la base desechable del servidor E2E (scripts/e2e-capture-server.ts). */
export async function withDb<T>(fn: (c: pg.Client) => Promise<T>): Promise<T> {
  const { superUrl } = JSON.parse(readFileSync("test-results/e2e-capture/db.json", "utf8")) as { superUrl: string };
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
                where ct.email_key = $1)::int as intents,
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
