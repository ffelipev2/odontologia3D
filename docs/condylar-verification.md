# Verificación del caso 06

Revisión local del 30 de diciembre de 2026. Los cambios no se publicaron.

## Integridad y materiales

- GLB fuente y copia del visor idénticos: SHA-256 `2f28c3b4ab5c4482f923094bb0f9c0a4598dbe978e1f046bf595315f7693c323`.
- Dos objetos independientes inspeccionados: `Hueso` (1.014.758 vértices, 2.029.465 triángulos) y `Fragmento` (348 vértices, 172 triángulos). No hay imágenes, UV ni materiales separados para las coronas dentarias.
- Se conserva el marfil cálido y la rugosidad original del hueso. Los surcos y los dientes pertenecen a la geometría original, que permanece intacta. Se ajusta únicamente la respuesta del acero a la iluminación del visor.
- Las cuatro etapas antiguas se recuperaron del historial Git y se guardaron en `respaldos/caso-06-reconstruccion-mandibular/`. Los hashes de las copias están en `condylar-model.json`; no hay referencias a ellas en el catálogo.
- La comparación de datos con el estado anterior confirma que los doce modelos anteriores, sus anotaciones y la referencia compartida del caso 05 permanecen iguales.

## Puntos y cámara

Anclajes obtenidos mediante raycasting sobre el GLB original, inspeccionado en vista lateral y oblicua. +X corresponde a la izquierda anatómica del paciente; +Z, a anterior; +Y, a superior. La prueba de distancia a los triángulos confirma que todos los anclajes, incluido el alternativo del metal, quedan a menos de 0,000001 unidades locales de su malla.

| Punto | Estado al seleccionarlo | Revisión individual en escritorio y 390 × 844 |
| --- | --- | --- |
| 01 · Fractura de la cabeza condilar izquierda | Hueso opaco, lateral izquierda | Ficha y marcador visibles |
| 02 · Cóndilo mandibular izquierdo | Hueso opaco, lateral izquierda | Ficha y marcador visibles |
| 03 · Fragmento metálico retenido | Hueso al 20 %, oblicua hacia el metal | Ficha, marcador y metal visibles |
| 04 · Arco cigomático izquierdo | Hueso opaco, lateral izquierda | Ficha y marcador visibles |
| 05 · Escotadura mandibular izquierda | Hueso opaco, lateral izquierda | Ficha y marcador visibles |
| 06 · Fosa infratemporal | Hueso al 20 %, oblicua hacia la región | Ficha y marcador visibles |
| 07 · Articulación temporomandibular izquierda | Hueso opaco, lateral izquierda | Ficha y marcador visibles |

La fosa se ancla en su límite óseo y la ATM en la región ósea articular. No se añadieron estructuras ausentes. El selector permite acceder a todos los puntos aunque estén ocultos por la anatomía o por la separación visual de marcadores próximos.

## Interfaz y transparencia

- Comprobación en navegador con WebGL: escritorio 1280 × 720, móvil 390 × 844, ancho mínimo revisado 320 × 740 y horizontal 844 × 390. Los tamaños exactos de los tres últimos se comprobaron dentro de un marco de pruebas local.
- Sin desbordamiento horizontal; fichas dentro del visor. La ficha horizontal se coloca separada de los controles.
- Transición de opacidad de 420 ms. El acero sigue opaco, con prueba y escritura de profundidad activas; el hueso translúcido conserva la prueba de profundidad, deja de escribirla y usa una superficie exterior. Se revisaron vistas laterales y oblicuas.
- Al elegir una estructura externa se recupera la opacidad. Al cambiar a otro caso desaparecen el botón de transparencia y el selector. Al regresar al caso 06 el botón empieza desactivado y el hueso opaco.
- Se conserva el indicador de descarga y preparación. Se actualizaron las versiones de caché del catálogo, los módulos modificados y los estilos. El nuevo recurso tiene ruta propia.
- Ficha clínica, referencia visual a la figura 1, DOI, texto completo y licencia comprobados en el panel móvil. La licencia corresponde únicamente a la publicación.
- Miniatura tomada de un render real del GLB; catálogo estático regenerado y comprobado con `node scripts/render-static-catalog.mjs --check`.

## Comprobaciones automatizadas

`node --test tests/*.test.mjs`: 28 pruebas aprobadas. Incluyen integridad del recurso, anclajes en superficie, respaldos, exclusividad del control, transición gradual reversible, cambio de modelo durante la transición, estado del acero, movimiento reducido y las pruebas existentes del catálogo y de carga. `git diff --check` no muestra errores de formato.

## Límites

Los dientes comparten malla y material con el hueso; se conserva su acabado original. El GLB mantiene sus 48,7 MB y aproximadamente 2,03 millones de triángulos, por lo que su descarga y preparación pueden ser más lentas en equipos de pocos recursos. La revisión móvil se realizó en ventanas de navegador, sin medir rendimiento en teléfonos físicos.

![Fragmento metálico visible con transparencia ósea](capturas/caso-06-transparencia-movil.jpg)
