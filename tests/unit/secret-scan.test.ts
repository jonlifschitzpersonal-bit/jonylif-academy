import { describe, expect, it } from "vitest";
import { SYNTHETIC_MARKER, findSecrets } from "../../scripts/lib/secret-scan";

/** Los valores se arman por partes para que este archivo no dispare el propio escaneo. */
const j = (...p: string[]) => p.join("");

describe("escaneo de secretos (DEV-14)", () => {
  it.each([
    ["clave privada", j("-----BEGIN ", "RSA PRIVATE KEY-----")],
    ["token JWT (p. ej. clave de Supabase)", j("ey", "JhbGciOiJIUzI1NiJ9.", "ey", "Jyb2xlIjoic2VydmljZV9yb2xlIn0.", "abcdefghijklmnop")],
    ["clave de Supabase", j("sb_", "secret_", "a".repeat(24))],
    ["clave de Resend", j("re_", "AbCd1234", "_", "EfGh5678xyz")],
    ["token de GitHub", j("gh", "p_", "A".repeat(36))],
    ["clave de AWS", j("AK", "IA", "ABCDEFGHIJKLMNOP")],
    ["clave de Anthropic u OpenAI", j("sk-", "ant-", "x".repeat(30))],
    ["URL de base de datos con contraseña", j("postgres://", "app:", "S3cr3tValue", "@127.0.0.1:5432/academy")],
    ["correo fuera de los dominios de ejemplo", j("persona", "@", "gmail.com")],
  ])("detecta %s", (kind, value) => {
    expect(findSecrets("x.ts", `const v = "${value}";`)).toEqual([{ kind, line: 1 }]);
  });

  it.each([
    ["plantilla de conexión", "postgres://${user}:${password}@127.0.0.1:5432/db"],
    ["marcador de conexión", "postgres://user:<password>@host/db"],
    ["correo de ejemplo", j("ana", "@", "example.test")],
    ["TLD reservado", j("hola", "@", "academia.example")],
    ["texto de ayuda del formulario", "debe tener la forma nombre@dominio.com."],
    ["paquete npm con alcance", "@axe-core/playwright@4.14.1"],
    ["coautoría de commits", j("noreply", "@", "anthropic.com")],
  ])("no marca %s", (_, value) => {
    expect(findSecrets("x.ts", value)).toEqual([]);
  });

  it("el marcador sintético excluye solo su línea y el número de línea es exacto", () => {
    const real = j("persona", "@", "gmail.com");
    const text = [`ok`, `"${real}" // ${SYNTHETIC_MARKER}`, `"${real}"`].join("\n");
    expect(findSecrets("x.ts", text)).toEqual([{ kind: "correo fuera de los dominios de ejemplo", line: 3 }]);
  });

  it("el lockfile no se revisa por correos pero sí por credenciales", () => {
    expect(findSecrets("package-lock.json", j("persona", "@", "gmail.com"))).toEqual([]);
    expect(findSecrets("package-lock.json", j("gh", "p_", "A".repeat(36)))).toHaveLength(1);
  });
});
