# Visor Anatómico 3D · Odontología

Visor educativo con doce modelos visibles de anatomía craneofacial y dental, traumatología maxilofacial e implantología. Three.js, los cargadores y los modelos necesarios se sirven desde el mismo sitio. El visor requiere un navegador moderno compatible con WebGL y mapas de importación.

## Ejecutar localmente

Desde la carpeta del proyecto, inicia un servidor HTTP y abre el visor en `http://127.0.0.1:8000/`.

```powershell
py -m http.server 8000 --bind 127.0.0.1
```

El sitio se puede publicar en un alojamiento estático. El servidor debe ofrecer los archivos JavaScript y los modelos de `modelos/`. Las rutas relativas también funcionan cuando el sitio se publica dentro de una subcarpeta.

El HTML inicial incluye las fichas que se muestran cuando WebGL o JavaScript no están disponibles. Al añadir o actualizar un modelo, guarda una captura real en `img/previews/<id>.jpg` y ejecuta `node scripts/render-static-catalog.mjs` para actualizar las fichas en `index.html`. Para comprobar que el HTML coincide con el catálogo, usa el mismo comando con `--check`.

## Usar el visor

- Arrastra con un dedo o con el botón izquierdo para rotar. Pellizca o usa la rueda para hacer zoom. Para desplazar, arrastra con dos dedos o con el botón derecho.
- Con el visor enfocado, usa las flechas para rotar, los signos `+` y `−` para acercar o alejar y **Inicio** para volver al encuadre. También están disponibles los botones de zoom y **Recentrar vista**.
- En teléfonos, usa **Cambiar modelo** e **Información** en la barra inferior. Los controles de cámara quedan en el lateral derecho y la guía de ejes gira con la vista. Puedes cerrar el panel desde su botón, tocando fuera o con **Escape**.
- Si falla una carga con un modelo ya visible, el visor conserva ese modelo y ofrece **Reintentar**. Si falla la carga inicial, se muestran las fichas estáticas. Puedes elegir otro modelo durante una descarga.
- Al volver a un modelo en la misma pestaña se recuperan la orientación, el zoom y la posición de la vista. **Recentrar vista** devuelve la cámara al encuadre inicial.
- En **Herramientas**, la sección **Anotaciones** permite mostrar u ocultar los puntos y elegir una estructura desde el selector. También puedes tocar un marcador turquesa para leer su ficha. Los marcadores desaparecen si la geometría los tapa al girar la vista.
- En escritorio, las herramientas se agrupan en una tarjeta con **Visualización del modelo** y **Anotaciones anatómicas**. En celular, **Herramientas** aparece debajo de la vista 3D y se puede plegar. En pantallas de poca altura comienza plegado. Los botones dorados indican las opciones de visualización activadas.
- Todos los modelos usan los mismos puntos turquesa (#65D8D0), anclados a la superficie y sin líneas guía. Su tamaño visual aumenta de forma gradual con el ancho de pantalla, de 8 a 14 px; el área para tocarlos mide 44 px en escritorio y 48 px en celular o con puntero táctil. Cuando las áreas se superponen, se elige el punto visible más cercano al toque.
- Un único punto seleccionado aparece en ámbar (#FFB020), con un diámetro 50 % mayor, contorno oscuro y halo semitransparente. El cambio dura 180 ms, sin pulsaciones continuas; se aplica inmediatamente al reducir movimiento. La selección se sincroniza con el menú y la ficha, y se restaura al cerrar la anotación o vaciar el selector. Los estilos compartidos de `.annotation-marker` se aplican también a los modelos nuevos.
- En pantallas menores de 768 px, la anotación seleccionada aparece en una tarjeta debajo del visor. La altura del canvas se mantiene al cambiar o cerrar la anotación; puedes desplazar manualmente el contenido para consultar la ficha y las herramientas. En escritorio se conserva la ficha sobre el visor.
- En **Pérdida ósea craneofacial por proyectil balístico**, la cámara se orienta hacia el punto seleccionado. **Recentrar vista** recupera el encuadre general. La publicación de referencia está en **Información**.

## Carga y cambio de modelos

Durante la descarga y preparación se conserva el modelo visible bajo una capa oscura con un único spinner dorado. El porcentaje se calcula con los bytes recibidos cuando la respuesta permite conocer su tamaño; se omite durante el procesamiento y cuando no hay una longitud utilizable. El menú permanece disponible, mientras se suspenden los hotspots y los controles del modelo.

El reemplazo se confirma después de preparar materiales, texturas y la detección de superficie, y de realizar el primer render del candidato. La capa desaparece en 200 ms; se respeta la preferencia de reducir movimiento. El título, la selección y la ficha se actualizan junto con el modelo. Ante un fallo se conserva la vista anterior y se ofrece **Reintentar**; también se puede elegir otro modelo. Si falla la primera carga, el reintento permanece disponible en el visor.

`js/core/model-requests.js` cancela las descargas anteriores y descarta resultados tardíos, incluidos los de un procesamiento que ya no se pueda abortar. `js/core/download.js` mide el progreso de descarga sin simular el del procesamiento. Las pruebas de concurrencia, cancelación, errores y progreso se ejecutan junto con las del catálogo y los recursos:

```powershell
node --test tests/*.test.mjs
```

## Categorías del catálogo

`js/data/models.json` centraliza tanto `models` (archivos y configuraciones 3D) como `categories` (agrupación y orden del menú). Cada categoría tiene `id`, `name` y un arreglo `models` con los identificadores de sus modelos:

```json
{ "id": "anatomia-dental", "name": "Anatomía dental", "models": ["molar-longitudinal-section", "tooth"] }
```

Para incorporar un modelo, añadir su configuración a `models` y su identificador a la categoría correspondiente. Para incorporar una categoría, añadir otra entrada a `categories`. El HTML del menú no requiere cambios. Las categorías vacías y los modelos ocultos no se muestran; se rechazan referencias inexistentes, repetidas o modelos visibles sin categoría.

Las secciones se expanden de forma independiente. La categoría del modelo activo permanece abierta, y la selección se actualiza al completar la carga. Las otras secciones conservan su apertura hasta que el usuario las cambie. Los botones exponen su expansión, selección y región asociada para tecnologías de asistencia; el contenido contraído queda fuera de la navegación por teclado. El panel conserva el desplazamiento vertical y el cajón móvil existentes, y las transiciones respetan la preferencia de reducir movimiento.

`js/core/catalog.js` valida la agrupación y construye el menú. Las categorías del menú son independientes del campo `category` de cada modelo, que conserva la descripción temática mostrada en el visor y su panel de información.

Pruebas del catálogo, sin dependencias adicionales: `node --test tests/catalog.test.mjs tests/ballistic-model.test.mjs`.

## Calibración

Abre `index-test.html` o agrega `?calibracion=1` a la página principal. Activa **Ver coordenadas** en el catálogo y abre **Ajustar posición y giro** para usar los botones en pantalla. Con el visor enfocado también puedes usar **W/A/S/D/R/F** para mover el modelo y **Q/E** para girarlo. **Restaurar posición y giro** recupera los valores del catálogo. **Copiar JSON** incluye la posición, rotación, escala, cámara y objetivo.

Cada modelo de `js/data/models.json` define su ruta, descripción y transformaciones. El menú se agrupa y ordena mediante el arreglo `categories` del mismo JSON. El visor abre el primer modelo visible del menú. Usa `"hidden": true` para retirar una entrada del menú. El encuadre automático usa las dimensiones del modelo y la dirección de cámara configurada. Agrega `"framing": "manual"` junto a `camera` y `target` para conservar un encuadre calibrado. El visor admite GLB/glTF, OBJ con MTL opcional y STL.

Para crear una anotación, entra en el modo de calibración, activa **Editar puntos** y toca o haz clic en una estructura de la superficie. **Copiar JSON del punto** devuelve `position` en coordenadas locales de la raíz del modelo. Añade ese campo a una entrada con `id` único, `title` y `description` en el arreglo `annotations` del modelo. Usa `alternatePosition` para registrar un segundo punto sobre la misma estructura que se pueda mostrar cuando el principal quede oculto.

## Reducir el peso de otros modelos GLB

El procedimiento utilizado combina simplificación de la malla, reducción de texturas, cuantización y compresión Meshopt. Un archivo ya comprimido con Meshopt puede seguir siendo pesado si conserva millones de triángulos o texturas grandes. La complejidad visual por sí sola no determina el tamaño: también influyen el número de vértices, las costuras UV, la precisión de los atributos y los mapas de textura.

### Herramientas y preparación

Se utilizó Node.js con `meshoptimizer@0.20.0` para la geometría y Python con Pillow para las imágenes. El visor ya incluye un decodificador compatible en `vendor/three/addons/libs/meshopt_decoder.module.js`; no hay que instalar herramientas de optimización en el sitio publicado.

Para preparar una carpeta de trabajo independiente del visor:

```powershell
mkdir work/optimizar-modelo
cd work/optimizar-modelo
npm install --ignore-scripts --save-exact meshoptimizer@0.20.0
py -m pip install Pillow
```

Conservar siempre el GLB fuente y generar otro archivo, por ejemplo `modelo-web.glb`. Trabajar desde la fuente evita acumular pérdidas por simplificaciones o recodificaciones sucesivas. Registrar el peso, hash SHA-256, triángulos, vértices, dimensiones de las texturas y transformaciones iniciales. Guardar también una captura del modelo en el visor para comparar el resultado con el mismo encuadre y luz.

### 1. Inspeccionar y decodificar

Leer el JSON y el bloque binario del GLB. Si un `bufferView` usa `EXT_meshopt_compression`, decodificarlo antes de simplificar; no interpretar los bytes comprimidos como posiciones o índices. Identificar qué parte del peso corresponde a la geometría y cuál a las imágenes integradas.

En el caso de la mandíbula lisa había una malla con una primitiva, índices `Uint32` y atributos `Float32` de posición, normal y UV. Para otros archivos, adaptar el procesamiento a todas sus mallas, primitivas, materiales, tipos de accessor y posibles atributos adicionales. Un modelo con animación, skinning o morph targets necesita conservar también esos datos; el fragmento siguiente solo muestra el caso estático utilizado aquí.

### 2. Simplificar conservando los bordes

Se partió de un objetivo de unos **400.000 triángulos**, comparable al de otros modelos del catálogo. Es una referencia inicial: aumentar el presupuesto si desaparecen detalles pequeños, cambian los contornos o se deterioran los cortes y las zonas de fractura.

Fragmento central, después de extraer y decodificar los arrays del GLB:

```js
import { MeshoptSimplifier, MeshoptEncoder } from 'meshoptimizer';

await Promise.all([MeshoptSimplifier.ready, MeshoptEncoder.ready]);

// indices: Uint32Array; positions: Float32Array con XYZ consecutivos.
const [webIndices, relativeError] = MeshoptSimplifier.simplify(
    indices,
    positions,
    3,                 // Componentes por posición.
    400_000 * 3,       // El objetivo se expresa en índices, no en triángulos.
    0.001,             // Límite de error geométrico relativo estimado: 0,1 %.
    ['LockBorder']     // Bloquear los bordes abiertos de la malla.
);

const [remap, vertexCount] = MeshoptEncoder.reorderMesh(webIndices, true, true);
```

El algoritmo puede terminar con una cantidad distinta del objetivo para respetar el límite de error y los bordes. `relativeError` es una estimación del simplificador respecto de la extensión del modelo, no una medida clínica ni una garantía de equivalencia visual de las texturas.

`reorderMesh` modifica los índices y devuelve el mapeo de vértices anteriores a nuevos. Aplicar **el mismo mapeo a todos los atributos**, descartando los vértices no utilizados: posiciones, normales, UV y cualquier atributo adicional. Reordenar solo las posiciones desalinearía las texturas o el sombreado. En esta mandíbula se conservaron las normales de la versión lisa en los vértices retenidos, sin recalcularlas.

### 3. Reducir las texturas

Las tres imágenes de 4096 × 4096 px se redujeron a **2048 × 2048 px**, con filtro Lanczos, JPEG de calidad **95**, `subsampling=0` y `optimize=True`. Se conservaron sus usos de color, normales y metalicidad/rugosidad, junto con las referencias de los materiales.

Ejemplo para una imagen ya extraída del GLB:

```python
from PIL import Image

with Image.open('textura-original.jpg') as image:
    image = image.resize((2048, 2048), Image.Resampling.LANCZOS)
    image.save('textura-web.jpg', quality=95, subsampling=0, optimize=True)
```

Ese tamaño cuadrado corresponde a las imágenes de este modelo. En otros modelos, mantener la proporción y limitar el lado mayor; no ampliar texturas que ya sean pequeñas. JPEG no conserva transparencia: mantener un formato con canal alfa cuando el material lo necesite. En mapas de normales y otros mapas de datos, conservar la convención y el tratamiento de color que espera el material y revisar el resultado ampliado. Si se pierde detalle visible, conservar mayor resolución o usar compresión sin pérdida para ese mapa.

### 4. Cuantizar y comprimir la geometría

Después de simplificar y reordenar, se redujo la precisión con `MeshoptEncoder.encodeFilterExp`, en modo `SharedComponent`, antes de comprimir los buffers:

| Atributo | Precisión del filtro exponencial |
| --- | --- |
| Posiciones (`POSITION`) | 18 bits |
| Normales (`NORMAL`) | 14 bits |
| Coordenadas UV (`TEXCOORD_0`) | 16 bits |

Los accessors siguen exponiendo valores `Float32`; estos parámetros controlan la precisión del filtro, no cambian su `componentType`. Comprimir con `encodeGltfBuffer`: modo `ATTRIBUTES` y filtro declarado `EXPONENTIAL` para esos atributos, y modo `TRIANGLES` sin filtro para los índices. El GLB declara `EXT_meshopt_compression`, que el cargador actual ya decodifica.

Al reconstruir el archivo hay que actualizar los recuentos de accessors, los mínimos y máximos de posición a partir de los valores finales decodificados, los tamaños y offsets de los buffers y la alineación a cuatro bytes. Conservar las relaciones entre materiales, texturas y mallas, así como las transformaciones de los nodos. Decodificar el resultado con el mismo decodificador del visor para comprobar que se puede leer correctamente.

Meshopt comprime los datos finales; la simplificación, el cambio de resolución y la cuantización son pasos **con pérdida controlada**. No describir el proceso completo como «sin pérdida».

### 5. Verificar calidad y recuperar los hotspots

Comparar fuente y versión web con la misma cámara, escala, iluminación y nivel de zoom. Revisar contornos, dientes, cortes, fragmentos pequeños, texturas y suavizado desde varias orientaciones. Probar también en una pantalla móvil. Si hay diferencias que perjudican el uso educativo, aumentar el presupuesto de triángulos, la precisión o la resolución del mapa afectado y volver a generar desde la fuente.

Después de cambiar la superficie, los hotspots antiguos pueden quedar dentro del hueso y desaparecer por la detección de oclusión. Abrir `?calibracion=1`, activar **Editar puntos** y seleccionar cada estructura sobre el GLB final. Copiar sus coordenadas locales al arreglo `annotations` del modelo en `js/data/models.json`, conservando sus identificadores, títulos y descripciones cuando sigan siendo adecuados. Comprobar cada ficha, la separación de los puntos y su oclusión al girar y acercar.

Publicar el recurso con un nombre nuevo, actualizar únicamente su `path` en el catálogo y recargar el visor evitando la caché anterior. No aplicar las coordenadas ni las configuraciones de otra mandíbula al modelo nuevo.

### Resultado de referencia

| Medida | Mandíbula lisa de entrada | Versión web |
| --- | --- | --- |
| Tamaño | 39.219.356 bytes (39,22 MB) | 6.144.840 bytes (6,14 MB) |
| Triángulos | 1.997.642 | 399.990 |
| Vértices | 1.124.077 | 290.676 |
| Tres texturas integradas | 4096 × 4096 px | 2048 × 2048 px |

La reducción fue del **84,33 %**. El error relativo estimado de simplificación fue `0.000149504` (aproximadamente **0,015 %**), inferior al límite solicitado de `0.001`. El error máximo adicional por cuantización de posiciones fue `0.0000038147` en unidades locales. Estos resultados corresponden a esta entrada y no garantizan el mismo peso o calidad en otros modelos.

[El informe de optimización](docs/ballistic-optimization.json) registra parámetros, errores, tamaños y hashes. Las [pruebas del modelo](tests/ballistic-model.test.mjs) comprueban la integridad del GLB, sus buffers decodificados, el presupuesto de tamaño y la distancia de los cinco anclajes a la superficie. Para otros modelos, adaptar las comprobaciones a su recurso y configuración; estas pruebas específicas no los validan automáticamente.

```powershell
node --test tests/catalog.test.mjs tests/ballistic-model.test.mjs
```


## Modelos y dependencias

La revisión de carga comprimió los datos de nueve modelos. Conserva las posiciones, normales, coordenadas UV, triángulos y materiales que usaba el visor. Las texturas de los GLB se mantienen byte por byte y los hotspots conservan sus coordenadas. El visor carga el diente en GLB y el STL original sigue disponible en el repositorio.

Los archivos se agrupan según su categoría del catálogo. Los nombres `caso-01` a `caso-06` siguen el orden en **Traumatología maxilofacial**. La numeración de cada publicación se conserva en su ficha.

El **caso 05** reúne las etapas **Preoperatorio** y **Postoperatorio** en una sola entrada del catálogo. Cada etapa tiene su propio ID, GLB, descripción y puntos anatómicos. El campo `caseId` agrupa las etapas de una categoría y vincula su referencia compartida en `cases`. Al alternar entre etapas, el visor conserva la orientación y el zoom relativo.

- `modelos/anatomia-craneofacial/mandibula-y-denticion.glb` aparece como **Mandíbula y dentición en 3D** y es el modelo inicial del visor. Ocupa 3,67 MB e incluye 398.836 triángulos comprimidos con Meshopt. Los mapas de color, normales y metalicidad/rugosidad van integrados en el GLB a 2048 px.
- **Fractura mandibular con osteosíntesis** está oculto temporalmente con `"hidden": true` en su entrada del catálogo. Cambia la propiedad a `false` para mostrarlo de nuevo en **Traumatología maxilofacial**. El GLB en `modelos/reservados/fractura-mandibular-con-osteosintesis.glb` conserva la línea de fractura, la placa, cuatro tornillos y las texturas integradas. La entrada conserva la descripción y los cinco puntos calibrados. [Miniatura del modelo](img/fractura-mandibular-osteosintesis.jpg).
- `modelos/traumatologia-maxilofacial/caso-01-fractura-mandibular-conminuta-bilateral-balistica.glb` es la versión web de la mandíbula lisa reemplazada por el autor. Pesa 6.144.840 bytes frente a los 39.219.356 bytes de esa entrada (84,33 % menos). Usa Meshopt, 399.990 triángulos frente a 1.997.642, y tres texturas JPEG de 2048 px (calidad 95). La simplificación mantiene bloqueados los bordes y registra un error relativo estimado de 0,0001495 (0,015 % de la extensión del modelo); además cuantiza posiciones, normales y UV. Esta es una optimización con pérdida controlada, no una copia geométrica idéntica. Se conservan los materiales, el suavizado y las transformaciones de la versión lisa. Los cinco hotspots se recalibraron sobre su superficie y se comprobaron al rotar y acercar, en escritorio y móvil. Los hashes, tamaños y errores están en `docs/ballistic-optimization.json`; la versión anterior permanece en el historial Git. La derecha anatómica corresponde a la izquierda de la pantalla en la vista frontal. **Información** incluye la referencia de Palmeira et al. (2025). La licencia CC BY 4.0 corresponde exclusivamente a la publicación.
- `modelos/implantologia-y-cirugia/tercer-molar-inferior-inclusion-horizontal.glb` pesa 9,31 MB, contiene 399.432 triángulos comprimidos con Meshopt y lleva integradas las texturas de color, normales y metalicidad/rugosidad a 2048 px. El visor abre el corte lateral y muestra ocho anotaciones calibradas para esta versión. El ZIP de la versión inicial, `20261218025104_fa6f9397.zip`, se conserva en Descargas.
- `modelos/traumatologia-maxilofacial/caso-02-fractura-panfacial-balistica.glb` es la versión web de `20261219121206_9bf7b737.glb`. La simplificación con bordes protegidos y la compresión Meshopt redujeron el peso de 66,21 MB a 9,76 MB y dejaron 633.718 triángulos. Las tres texturas JPEG originales de 4096 px se conservaron byte por byte. Abre desde una vista oblicua izquierda e incluye seis anotaciones calibradas. La ficha registra la procedencia sintética y la referencia de Singerman et al. (2025). [Publicación original](https://doi.org/10.3390/cmtr18010018).
- `modelos/traumatologia-maxilofacial/caso-03-perdida-osea-craneofacial-balistica.glb` es el archivo activo de 9,96 MB y 904.998 triángulos. Sus seis anotaciones están ancladas a la superficie. La ficha identifica el carácter educativo del modelo y enlaza el caso 1, figura 1 de Mayo et al. (2022). [Publicación original](https://pmc.ncbi.nlm.nih.gov/articles/PMC9207074/).
- `modelos/traumatologia-maxilofacial/caso-04-fractura-orbitocigomatica-frontotemporal-balistica.glb` pesa 13,80 MB. Se obtuvo de `20261219133107_b3761019.glb` con bordes protegidos, compresión Meshopt y las tres texturas originales de 4096 px. Abre desde una vista oblicua derecha y cuenta con cinco puntos que orientan la cámara al seleccionarlos. [Miniatura](img/fractura-orbitocigomatica-frontotemporal-balistica.jpg) · [Caso 4, figura 10 en la publicación original](https://pmc.ncbi.nlm.nih.gov/articles/PMC7303870/).
- `modelos/anatomia-dental/molar-corte-longitudinal.glb` se generó desde `20261218031934_182829ea.zip`. Pesa 5,63 MB y contiene 397.112 triángulos comprimidos con Meshopt. Lleva texturas integradas de hasta 1536 px y abre con el corte orientado hacia la cámara. Incluye ocho anotaciones sobre el esmalte, la dentina, la cámara pulpar, el conducto radicular, la corona, la raíz, la furcación y el ápice. Sus coordenadas locales se obtuvieron seleccionando la superficie del modelo mediante el editor de puntos.
- `modelos/implantologia-y-cirugia/implante-dental-en-corte.glb` se generó desde `20261218095932_cdeaeac0.zip`. Pesa 9,17 MB y contiene 398.238 triángulos comprimidos con Meshopt y texturas integradas de hasta 1536 px. La vista inicial muestra el implante y los dientes vecinos en corte frontal.
- `vendor/three/` contiene Three.js r160 y los módulos que usa el visor. La licencia incluida acompaña a la dependencia.
- `vendor/three-mesh-bvh/` contiene three-mesh-bvh 0.7.8 y su licencia MIT. Acelera la detección de oclusión y la selección de puntos sobre la superficie.
- `js/core/` separa la carga de modelos, la liberación de recursos y la interacción de la interfaz.

Referencias para las anotaciones del implante y del hueso. [FDA](https://www.fda.gov/medical-devices/dental-devices/dental-implants-what-you-should-know) · [OpenStax](https://openstax.org/books/anatomy-and-physiology-2e/pages/6-3-bone-structure).

Referencias para las anotaciones de la mandíbula. [OpenStax](https://openstax.org/books/anatomy-and-physiology/pages/7-2-the-skull) · [StatPearls](https://www.ncbi.nlm.nih.gov/books/NBK532292/).


## Caso 06 · Fractura condilar mandibular izquierda por arma blanca

El caso incorpora `Fractura-condilar-izquierda.glb` sin modificar sus bytes ni geometría: 48.719.168 bytes, 2.029.465 triángulos de hueso y 172 del fragmento metálico. Las mallas independientes se llaman `Hueso` y `Fragmento`. Se conserva el material marfil mate del hueso; los dientes pertenecen a esa misma malla y material, por lo que no se clasifican ni recolorean sus coronas. El acero utiliza gris satinado adaptado a la iluminación del visor, sin cambiar su geometría.

**Transparencia ósea**, exclusiva de este caso, alterna entre 100 % y 20 % en 420 ms. El metal permanece opaco. Se conserva `depthTest`, se desactiva la escritura de profundidad del hueso translúcido y se dibuja una única superficie exterior para reducir las capas de transparencia. Con la preferencia de reducir movimiento, el cambio es inmediato. Al cambiar de modelo se cancela la transición y se recupera la opacidad inicial.

Los siete puntos se tomaron mediante raycasting sobre este GLB: +X corresponde a la izquierda del paciente, +Z a anterior y +Y a superior. El selector **Explorar puntos del caso** permite acceder también a los puntos ocultos. **Fragmento metálico retenido** y **Fosa infratemporal** activan la transparencia y una vista oblicua de la región. Los cinco puntos externos recuperan el hueso opaco y una vista lateral izquierda. Los marcadores demasiado próximos se ocultan de forma selectiva; todos siguen disponibles en el selector. La fosa se ancla sobre su límite óseo y la ATM sobre la región ósea articular, sin añadir tejidos blandos.

**Información** incluye la historia clínica, la referencia de Fonseca et al. (2018), el DOI, el artículo completo y la figura de referencia. CC BY-NC 3.0 se atribuye únicamente a la publicación. Las cuatro etapas del caso 06 anterior están en [respaldos/caso-06-reconstruccion-mandibular](respaldos/caso-06-reconstruccion-mandibular/README.md), fuera del catálogo y de las descargas del visor.

El [informe de integridad](docs/condylar-model.json) registra el hash del GLB y los respaldos. `node --test tests/*.test.mjs` comprueba, entre otros casos, los anclajes sobre ambas superficies, la transición reversible, la opacidad del acero, la restauración al cambiar de modelo y el modo de movimiento reducido. Las comprobaciones visuales y sus límites están en [docs/condylar-verification.md](docs/condylar-verification.md).


<!-- Trigger GitHub Pages deployment -->
