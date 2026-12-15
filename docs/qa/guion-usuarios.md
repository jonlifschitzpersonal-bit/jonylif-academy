# Prueba formativa con usuarios (QA-15) — guion y ficha

**Estado:** preparado en DEV-14, **sin ejecutar**. Lo recluta y autoriza el propietario. Este documento no es una validación: hasta que haya sesiones reales, el gate UX sigue pendiente. No se inventan participantes, resultados ni citas.

Fuente: protocolo de `specs/release-gates.md` (S04 P05) y S05_P04 §11.

## Antes de empezar
- **Participantes:** 5 a 8 orientativos, repartidos entre principiante, persona que ya usa Claude Code e interesada en formación. Es una muestra formativa: no da significancia estadística.
- **Consentimiento:** pedir permiso para observar, explicar que se prueba el sitio y no a la persona, y que puede cortar cuando quiera. **No grabar** sin un permiso aparte y explícito. Anotar solo citas anonimizadas.
- **Datos:** solo ficticios. Cada participante usa una dirección `pN@example.test` que da el moderador; nunca su correo real.
- **Duración:** 25 a 35 minutos.
- **Entorno local, rotulado y sin publicar** (ver «Cómo levantar el entorno»). No usar producción ni staging sin autorización.

## Cómo levantar el entorno (moderador)
1. Laboratorio (tareas 1 y 2): `npm run dev` y abrir `http://127.0.0.1:3000/laboratorio/recursos`. Tiene kits y guía **ficticios** con su rótulo. El formulario del roadmap está en `/laboratorio/flujos`, con respuestas del servidor **simuladas**: R00 no está aprobado y su entrega real no se puede probar.
2. Captación real local (tareas 3 a 5): `npm run build` y después `node scripts/e2e-capture-server.ts 3120`. Levanta la base desechable y el correo fake. Abrir `http://127.0.0.1:3120/curso/claude-code`.
   - Para «recibir» el correo, correr `node scripts/outbox-worker.ts` con la configuración del servidor (`test-results/e2e-capture/db.json`, campo `workerEnv`). El mensaje queda en `test-results/e2e-capture/mail/`; el moderador abre el enlace en el navegador del participante.
   - Al cerrar el servidor se borra todo. Nada sale de la máquina.
3. Antes de cada sesión, ventana privada nueva y la página de inicio que corresponda a la tarea.

## Tareas
Leer la consigna tal cual. Antes de ayudar preguntar **«¿Qué esperabas que pasara?»**. Ayudar solo si la persona lo pide o se traba más de 2 minutos, y anotarlo como «con ayuda».

| # | Consigna | Entorno | Éxito sin ayuda si… |
|---|---|---|---|
| 1 | «Llegaste desde un video de YouTube. Encontrá un kit para optimizar el contexto y contame qué incluye.» | Laboratorio: `/laboratorio/recursos` | Abre «Kit ficticio de contexto» y explica su contenido con sus palabras |
| 2 | «Buscá el roadmap. ¿Qué podés ver sin registrarte? Pedí la guía sin suscribirte a novedades.» | Laboratorio: `/laboratorio/recursos/roadmap` y `/laboratorio/flujos` | Distingue el mapa libre de la guía por correo y envía sin marcar novedades |
| 3 | «Mirá el programa del curso y anotate en la lista de espera, sin comprar nada.» | Captación local: `/curso/claude-code` | Llega al formulario, se anota, confirma desde el correo y dice que no compró ni reservó |
| 4 | «Este enlace ya no sirve (el moderador abre un enlace ya usado). Conseguí uno nuevo.» | Captación local | Llega a «Solicita un nuevo enlace» y pide otro |
| 5 | «Contame qué quedó hecho: ¿estás registrado?, ¿recibiste una guía?, ¿vas a recibir novedades?» | Conversación | Responde bien las tres: lista sí, guía solo simulada, novedades no |

## Ficha de observación (una por participante)
Copiar en un archivo privado, **fuera del repo**. Al repo solo llegan los totales anonimizados.

```
Participante: P__   Perfil: principiante / usa Claude Code / interesado   Fecha: ____   Moderador: ____
Consentimiento para observar: sí / no      Grabación: no / sí (permiso aparte)

Tarea | Primer clic | Éxito: solo / con ayuda / no | Tiempo aprox. | Errores o dudas | ¿Qué esperaba? | Cita anonimizada
1     |             |                              |               |                 |                |
2     |             |                              |               |                 |                |
3     |             |                              |               |                 |                |
4     |             |                              |               |                 |                |
5     |             |                              |               |                 |                |

Comprensión (sí/no): entiende que no compró __ · entiende que novedades es opcional y aparte __ · distingue guía y lista __
Bloqueo crítico (impide terminar una tarea principal): ____
```

## Criterios propuestos (revisar tras el piloto)
- 80 % o más de éxito sin ayuda en las tareas principales (1 a 4).
- Cero bloqueos críticos.
- 100 % entiende que no compra nada y que el consentimiento de novedades es independiente.

Si no se cumplen: corregir, registrar el defecto con severidad P0/P1/P2 y repetir la prueba con otras personas. Informar porcentajes solo con la muestra real y su tamaño, sin extrapolar.
