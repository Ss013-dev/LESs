# LESs

Tutor personal para aprender temas a fondo. Enseña con retos prácticos, te hace pensar antes de explicar y no da un concepto por aprendido hasta que lo explicas, lo aplicas, lo conectas con otra idea y lo recuerdas con el tiempo.

Corre en Cloudflare (Workers, D1 y Workers AI) dentro del plan gratuito.

## Cómo enseña

1. **Mapa del tema.** Al crear un tema, la IA arma un mapa de 8 a 12 conceptos en orden, con una introducción corta.
2. **Diagnóstico.** Unas preguntas prácticas marcan lo que ya sabes, para no repetir lo básico.
3. **Sesión por concepto**, en cinco etapas:
   - **Reto:** una situación práctica. Tú piensas primero cómo funciona y a qué se parece.
   - **Ejercicio:** después de una explicación corta, lo aplicas (pseudocódigo, un caso, una predicción).
   - **Explícalo:** lo cuentas con tus palabras. El tutor te señala los huecos.
   - **Cruce:** lo conectas con otra idea que ya conoces.
   - **Cierre:** tres ideas clave y una pregunta para la próxima vez.

Un concepto queda **dominado** cuando cumple los cuatro criterios: explicarlo, aplicarlo, conectarlo y pasar dos repasos. Los repasos llegan en la fase 2.

## Uso diario

Abre la dirección de tu Worker (aparece al publicar, termina en `.workers.dev`) y entra con tu contraseña.

Arriba a la derecha ves cuántas neuronas de IA llevas hoy. El cupo gratuito es de 10.000 al día y se reinicia a medianoche UTC. En las pruebas, crear un tema gastó unas 150, el diagnóstico unas 100 y una sesión completa de un concepto unas 450.

## Comandos

Se ejecutan en una terminal dentro de esta carpeta.

| Comando | Para qué sirve |
|---|---|
| `npm install` | Instala las herramientas (solo la primera vez en un computador nuevo). |
| `npm run password` | Cambia la contraseña de la app publicada. Mínimo 12 caracteres. |
| `npm run deploy` | Publica los cambios en Cloudflare. |
| `npm run db:remote` | Aplica cambios de la base de datos en Cloudflare (cuando haya archivos nuevos en `migrations/`). |
| `npm run dev` | Prueba la app en tu computador en `http://localhost:8787`. Necesita un archivo `.dev.vars` (copia `.dev.vars.example`). |
| `npm run db:local` | Prepara la base de datos local para `npm run dev`. |
| `npm test` | Corre las pruebas automáticas. |

## Estructura

| Archivo | Qué contiene |
|---|---|
| `src/prompts.ts` | El método: tu perfil de aprendizaje y las instrucciones del tutor en cada etapa. Es el archivo para ajustar el tono o el ciclo. |
| `src/tutor.ts` | Las sesiones y el paso de una etapa a otra. |
| `src/topics.ts` | Temas, mapa y diagnóstico. |
| `src/ai.ts` | Llamadas al modelo de IA y registro del cupo usado. |
| `src/auth.ts` | Contraseña, cookie de sesión y freno a intentos repetidos. |
| `public/` | La página web. |
| `migrations/` | Estructura de la base de datos. |

El modelo se configura en `wrangler.jsonc` (`MODEL`). Hoy es `@cf/openai/gpt-oss-120b`.

## Prototipo de la nueva experiencia

En `/prototipo/` hay una lección interactiva escrita a mano (embeddings), con diagnóstico rápido y camino de lecciones. Sirve para validar el estilo antes de rehacer la app. El contenido está en `public/prototipo/contenido.js` y cada paso tiene un tipo (`predict`, `choice`, `plane`, `sliders`, `analogy`, `order`, `fill`, `write`, `connect`, `info`). La idea es que la IA genere lecciones con esa misma forma.

## Fases

- [x] Fase 0: proyecto, base de datos y acceso con contraseña.
- [x] Fase 1: tutor con mapa, diagnóstico y ciclo completo por concepto.
- [ ] Fase 2: repasos espaciados (FSRS).
- [ ] Fase 3: mapa visual de dominio y cruces entre temas.
- [ ] Fase 4: aprender desde tu propio material (texto, enlaces, PDF).
- [ ] Fase 5: app instalable en el celular y modo manos libres por voz.
