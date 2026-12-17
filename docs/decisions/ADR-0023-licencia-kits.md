# ADR-0023: licencia de los kits gratuitos de la biblioteca (DEV-17, etapa 2)

- **Estado:** decidida la forma de la licencia. Falta el texto de los términos propios, que tiene que aprobar el propietario. Ningún kit sale con licencia hasta entonces.
- **Fecha:** 2026-12-17.
- **Aprobación:** el propietario eligió la opción recomendada el 2026-12-17 («MIT + términos propios»).
- **Contexto:**
  - S03_P08 §8: los seis kits tienen `LICENSE-PENDING.md` y `license: null`. Que sean gratuitos no autoriza redistribuirlos, modificarlos con fines comerciales ni usarlos sin límites. No hay que poner MIT ni Creative Commons por defecto: la licencia se elige según los objetivos de la academia y se aprueba con el asesoramiento que corresponda.
  - Los kits son sobre todo guías y plantillas en Markdown. Algunos traen código de ejemplo: scripts `.py` y `.mjs`, hooks y configuraciones JSON.
  - ADR-0022 exige una licencia aprobada para publicar un recurso.

## Decisión

Cada kit lleva dos licencias, según el tipo de material:

1. **Código de ejemplo** (scripts, hooks y configuraciones): MIT. Así se puede pegar en cualquier repositorio sin dudas sobre su uso.
2. **Guías y plantillas:** términos propios de jonylif academy. Permiten usarlas y adaptarlas en proyectos personales y de clientes, también si son pagos. No permiten redistribuir el kit, ni original ni modificado, venderlo ni publicarlo en otro sitio. Para compartirlo, se comparte el enlace a la ficha.

Cada kit indica qué archivos quedan bajo cada licencia. El campo `license` del catálogo privado lleva un identificador corto de esta combinación, que se proyecta a la ficha.

## Opciones descartadas

- **CC BY 4.0 para todo:** permite redistribuir y vender el kit con solo citar a la academia. No protege el material.
- **MIT + CC BY-NC-SA 4.0:** «no comercial» es ambiguo para quien usa la plantilla en un trabajo pago para un cliente, que es justo el uso que se quiere permitir.
- **Términos propios también para el código:** le pone fricción a copiar hooks y scripts en un repositorio.

## Pendiente

- Redactar el texto de los términos propios y que lo apruebe el propietario. Se recomienda que lo revise un abogado (S03_P08 §8); Claude Code no da validación legal.
- Aplicarlo primero en la versión nueva de R03, el primer recurso que se publica (DEV-17, etapa 2).

## Consecuencias

- Hasta que esté aprobado el texto, ningún kit cumple la condición de licencia de ADR-0022 y la proyección los sigue excluyendo.
- Las fichas muestran la licencia del recurso tal como viene de la proyección pública.

## Agregado del 2026-12-17: titular de la MIT

- **Decisión del propietario:** el aviso de copyright de la MIT dice «Copyright (c) 2026 jonylif academy».
- Claude Code había recomendado poner el nombre del propietario, porque la marca no es una persona jurídica y el titular tiene que poder ejercer los derechos. El propietario eligió la marca. Conviene que lo confirme la misma revisión legal que se recomienda para los términos.
- Ya está aplicado en la fuente de R03 1.0.0. Sigue pendiente el texto de los términos.

## Agregado del 2026-12-17: texto de los términos aprobado

- **Aprobación del propietario:** el texto que redactó Claude Code («esta perfecto el borrador»). Se guarda en la carpeta privada de recursos y va dentro de cada kit como `TERMINOS.md`; R03 1.0.0 ya lo lleva.
- **Qué dice:** se puede usar y adaptar el kit, también en proyectos pagos para clientes, y entregar al cliente partes adaptadas dentro del proyecto; lo que la persona crea es suyo. No se puede redistribuir el kit (original o modificado), venderlo ni incluirlo en un producto propio, presentarlo como propio ni usar la marca. Para compartirlo, el enlace a la ficha. Sin garantías. Cada versión se rige por los términos que trae.
- **Sin revisión legal:** se recomendó (S03_P08 §8) y no se hizo. El texto no nombra un canal de contacto: dice «pide permiso por escrito a jonylif academy». Conviene revisar las dos cosas antes de abrir producción.
- Con esto, la licencia de R03 queda completa. Su único pendiente para el ZIP final es la fecha de publicación del CHANGELOG.
