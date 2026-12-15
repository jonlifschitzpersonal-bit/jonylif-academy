// La única importación directa de zod: el resto del código usa este módulo (regla de ESLint).
// eslint-disable-next-line no-restricted-imports
import { z } from "zod";

/**
 * Zod 4 prueba si puede compilar validadores con `Function("")`. La política de contenido del sitio no admite
 * eval (ADR-0016): la prueba falla sin romper nada, pero el navegador la registra como violación y error de
 * consola. En modo jitless Zod no la intenta. Se aplica también en el servidor, con esquemas chicos.
 */
z.config({ jitless: true });

export { z };
