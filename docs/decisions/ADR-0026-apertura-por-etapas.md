# ADR-0026: abrir producción en dos etapas, primero el sitio informativo (DEV-16)

**Fecha:** 2026-12-17. **Estado:** aprobada por el propietario el 2026-12-17 («si»). **Complementa:** ADR-0021 (producción cerrada) y el informe de gates.

## Contexto
Producción está lista y cerrada desde la etapa 3. Para abrirla faltan gates que dependen del propietario (curso, legal), de sus dispositivos (QA-07) o de personas que hoy no están (QA-11 y QA-15). Si la primera apertura incluye la lista de espera, también hacen falta la conservación y el borrado de correos, un procedimiento de supresión y la prueba de correo real en producción.

## Decisión
1. **Etapa 4a:** se abren solo el inicio, el curso y la ayuda, sin formularios. Siguen apagados la captación, R00, las novedades, la analítica y las descargas.
2. **Etapa 4b:** se abre la lista de espera, con la versión 2 del aviso de privacidad (correos, verificación, novedades, conservación y borrado) y un procedimiento para la supresión.
3. **Textos legales v1:** privacidad y términos para un sitio sin formularios. Se redactan como borrador en `docs/legal/` y pasan a `src/content/legal.ts` solo con la aprobación del propietario. Los puntos marcados **[REVISIÓN LEGAL]** se recomiendan a un abogado; decide el propietario.
4. **QA-11 y QA-15:** recomendación aceptada en el plan: para la 4a se acepta el riesgo por escrito (texto en `apertura-informativa.md` §4); las dos pruebas son requisito de la 4b.
5. **QA-07:** versión corta en staging con los dispositivos del propietario, porque staging tiene la misma release que se abre y el login de Access funciona en el celular.

## Alternativas descartadas
- **Abrir la lista de espera de entrada:** suma la parte legal más pesada y el código de conservación y borrado antes de mostrar nada.
- **Un único aviso de privacidad que ya describa la lista de espera:** describiría un tratamiento que todavía no existe.

## Consecuencias
- La A4 se pide por función: primero el sitio informativo y después la lista de espera.
- Pasar producción cerrada a la release candidata es un despliegue y necesita el OK del propietario.
- Hoy aprobar un texto legal y mostrar su enlace en el pie son dos cambios (`legal.ts` y `site-nav.ts`); se hacen juntos.

## Actualización 2026-12-17: v1 en el sitio
- **Datos del propietario:** Jonathan Lifschitz, Buenos Aires, con su correo personal como contacto público. Está en `src/content/contact.ts` y es el único correo real admitido por el escaneo de secretos. Jurisdicción: tribunales ordinarios de la Ciudad Autónoma de Buenos Aires.
- **Alcance del aviso:** cada versión del aviso de privacidad declara qué cubre (`covers`). La analítica en producción y el enlace de privacidad de los formularios exigen un aviso que los cubra. Antes bastaba con *cualquier* aviso aprobado, y la v1, que dice «sin analítica», habría abierto ese candado.
- **Pie:** los enlaces de Privacidad y Términos se prenden solos con su texto aprobado. Ya no son dos cambios separados.
- **Pendiente para la 4b:** que `CAPTURE_ENABLED` en producción también exija un aviso que cubra la captación, como ya pasa con la analítica.

## Actualización 2026-12-17: A4 y apertura
- El propietario delegó las decisiones de la A4 («hacelo y subí todo y hacé todo»). Se abrió con la indexación prendida y el `robots.txt` gestionado de Cloudflare prendido.
- QA-07 no se ejecutó: el propietario autorizó abrir sin revisar. Queda como riesgo aceptado para la 4a y como requisito de la 4b.
- La app de Access de producción se borró y su configuración quedó guardada. El vigía suma un chequeo de punta a punta del sitio público.
