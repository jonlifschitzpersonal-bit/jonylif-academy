# Lector de pantalla (QA-11) — guion

**Estado:** preparado en DEV-14, **sin ejecutar**. En la máquina de desarrollo no hay NVDA y una prueba automática no la reemplaza. Hasta que una persona la haga, QA-11 queda BLOCKED.

## Combinaciones válidas (al menos una)
- NVDA (última estable) con Firefox o Chrome, en Windows.
- VoiceOver con Safari, en macOS o iOS.

Anotar la versión del lector, el navegador y el sistema.

## Entorno
Build local con la captación encendida sobre la base desechable: `npm run build` y `node scripts/e2e-capture-server.ts 3120` (ver `guion-usuarios.md`). Datos ficticios `@example.test`. Sin mouse ni trackpad durante todo el recorrido.

## Recorridos
**A. Inicio → curso → lista de espera → confirmación**
1. En `/`: se anuncia «Saltar al contenido»; el título de la página está en español y el H1 es «Aprende a construir con inteligencia artificial.».
2. Lista de encabezados (NVDA: `H` / Insert+F7; VoiceOver: rotor): orden lógico, sin saltos de nivel.
3. Ir a «Formación» → curso. Abrir y cerrar un nivel del programa con Enter o Espacio: se anuncian el estado expandido o contraído y los módulos.
4. Ir al formulario. El campo se anuncia como «Correo electrónico (obligatorio)», junto con su descripción. La casilla de novedades se anuncia **sin marcar** y como opcional.
5. Enviar con un correo inválido: el error se anuncia, el foco vuelve al campo y el error queda asociado.
6. Enviar uno válido: se anuncia «Revisa tu correo.» sin tener que buscarlo.
7. Abrir el enlace del correo fake. Se anuncia la página de confirmación; el botón «Confirmar mi correo» confirma y se anuncia «Ya estás en la lista de espera.».

**B. Enlace usado → recuperación**
1. Abrir de nuevo el mismo enlace: se anuncia que ya no es válido y la salida para pedir otro.
2. Pedir otro: la respuesta neutral se anuncia una vez, sin repetirse.

**C. 404 y ayuda**
1. Abrir una ruta inexistente: «No encontramos esa página.» y enlaces de salida descriptivos.
2. En `/ayuda`: preguntas navegables y enlaces con nombre propio (nada de «clic aquí»).

## Registro
| Paso | Esperado | Anunciado (resumen) | Resultado (PASS/FAIL) | Severidad si falla |
|---|---|---|---|---|

Un fallo que impide terminar el recorrido es P0. Un anuncio faltante o confuso que no lo impide es P1. Las anotaciones van a un archivo privado; al informe llegan los resultados sin datos personales.
