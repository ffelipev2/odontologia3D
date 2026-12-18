# Visor Anatómico 3D · Odontología

Visor educativo con siete modelos: Mandíbula y dentición en 3D, fractura mandibular con osteosíntesis, fractura mandibular conminuta bilateral por proyectil balístico, implante dental en corte, tercer molar inferior con inclusión horizontal, molar en corte longitudinal y diente. Three.js, los cargadores y los modelos necesarios se sirven desde el mismo sitio. El visor requiere un navegador moderno compatible con WebGL y mapas de importación.

## Ejecutar localmente

Desde la carpeta del proyecto, inicia un servidor HTTP y abre el visor en `http://127.0.0.1:8000/`.

```powershell
py -m http.server 8000 --bind 127.0.0.1
```

El sitio se puede publicar en un alojamiento estático. El servidor debe ofrecer los archivos JavaScript y los modelos de `modelos/`. Las rutas relativas también funcionan cuando el sitio se publica dentro de una subcarpeta.

## Usar el visor

- Arrastra con un dedo o con el botón izquierdo para rotar. Pellizca o usa la rueda para hacer zoom. Para desplazar, arrastra con dos dedos o con el botón derecho.
- Con el visor enfocado, usa las flechas para rotar, los signos `+` y `−` para acercar o alejar y **Inicio** para volver al encuadre. También están disponibles los botones de zoom y **Recentrar vista**.
- En teléfonos, usa **Cambiar modelo** e **Información** en la barra inferior. Los controles de cámara quedan en el lateral derecho y la guía de ejes gira con la vista. Puedes cerrar el panel desde su botón, tocando fuera o con **Escape**.
- Si falla una carga, el visor conserva el último modelo visible y ofrece **Reintentar**. Puedes elegir otro modelo durante una descarga.
- Al volver a un modelo en la misma pestaña se recuperan la orientación, el zoom y la posición de la vista. **Recentrar vista** devuelve la cámara al encuadre inicial.
- En **Mandíbula y dentición en 3D**, **Fractura mandibular con osteosíntesis**, **Fractura mandibular conminuta bilateral por proyectil balístico**, **Implante dental en corte**, **Tercer molar inferior con inclusión horizontal** y **Molar en corte longitudinal**, selecciona un marcador turquesa para leer su ficha. **Anotaciones** muestra u oculta los puntos. Los marcadores desaparecen si la geometría los tapa al girar la vista.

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

Cada modelo de `js/data/models.json` define su ruta, descripción y transformaciones. El visor abre la primera entrada visible de `models`. El menú se agrupa y ordena mediante el arreglo `categories` del mismo JSON. Usa `"hidden": true` para retirar una entrada del menú. El encuadre automático usa las dimensiones del modelo y la dirección de cámara configurada. Agrega `"framing": "manual"` junto a `camera` y `target` para conservar un encuadre calibrado. El visor admite GLB/glTF, OBJ con MTL opcional y STL.

Para crear una anotación, entra en el modo de calibración, activa **Editar puntos** y toca o haz clic en una estructura de la superficie. **Copiar JSON del punto** devuelve `position` en coordenadas locales de la raíz del modelo. Añade ese campo a una entrada con `id` único, `title` y `description` en el arreglo `annotations` del modelo.

## Modelos y dependencias

- `modelos/web/mandibula-1.glb` y `modelos/web/mandibula-2.glb` se conservan como entradas ocultas del catálogo. Los OBJ originales siguen en sus respectivas carpetas.
- `modelos/web/mandibula-3.glb` aparece como **Mandíbula y dentición en 3D** y es el modelo inicial del visor. Ocupa 3,55 MB e incluye 398.836 triángulos comprimidos con Meshopt. Los mapas de color, normales y metalicidad/rugosidad van integrados en el GLB a 2048 px.
- `modelos/web/fractura-mandibular-osteosintesis.glb` aparece como **Fractura mandibular con osteosíntesis**, justo después de la primera mandíbula. El archivo GLB proporcionado (15.362.228 bytes) conserva sus geometrías, materiales y texturas integradas. Incluye una mandíbula, la línea de fractura, una placa y cuatro tornillos. El visor calcula el encuadre automáticamente desde una vista oblicua. Incluye exclusivamente cinco hotspots: Trazo de fractura, Placa de osteosíntesis, Tornillos de fijación (un único punto colectivo), Cuerpo mandibular y Rama mandibular. El trazo se señala por debajo de la placa y los tornillos se identifican sobre la cabeza del tornillo de un extremo. Es una representación educativa simplificada, no una planificación quirúrgica. Las coordenadas locales se seleccionaron sobre la superficie del GLB con el editor de puntos del visor.
- `modelos/web/fractura-mandibular-conminuta-bilateral-balistica-meshopt.glb` corresponde al archivo `20261219022821_e03f7eac.glb` proporcionado. Se incorpora a Traumatología maxilofacial, después de la fractura con osteosíntesis. La versión web usa Meshopt sin pérdida: 32.289.196 bytes frente a los 65.768.920 bytes del original (50,91 % menos). Conserva los 1.997.642 triángulos, las posiciones, normales, coordenadas UV y las tres texturas JPEG originales de 4096 px. La optimización reordena los datos y comprime los buffers sin cuantizar ni simplificar la geometría. La equivalencia de todos los atributos y de los triángulos orientados se verificó con el decodificador que ya utiliza el visor. El GLB de entrada se conserva en Descargas. Los hashes y métricas están en `docs/ballistic-optimization.json`. La vista frontal elevada permite reconocer ambos lados y la rama derecha afectada. Los cinco hotspots se calibraron seleccionando superficies visibles con el editor de puntos; la derecha anatómica corresponde a la izquierda de la pantalla en esa vista frontal. Es un modelo sintético generado mediante IA, inspirado en Palmeira et al. (2025), con procedencia y referencia específicas en el panel de información. No es una reconstrucción directa de la TC del paciente y requiere validación anatómica especializada. La licencia CC BY 4.0 de la publicación no se asigna al GLB.
- `modelos/web/tercer-molar-inferior-horizontal.glb` pesa 11,19 MB, contiene 399.432 triángulos comprimidos con Meshopt y lleva integradas las texturas de color, normales y metalicidad/rugosidad a 2048 px. El visor abre el corte lateral y muestra ocho anotaciones calibradas para esta versión. El ZIP de la versión inicial, `20261218025104_fa6f9397.zip`, se conserva en Descargas.
- `modelos/web/molar-corte-longitudinal.glb` se generó desde `20261218031934_182829ea.zip`. Pesa 4,12 MB y contiene 397.112 triángulos comprimidos con Meshopt. Lleva texturas integradas de hasta 1536 px y abre con el corte orientado hacia la cámara. Incluye ocho anotaciones sobre el esmalte, la dentina, la cámara pulpar, el conducto radicular, la corona, la raíz, la furcación y el ápice. Sus coordenadas locales se obtuvieron seleccionando la superficie del modelo mediante el editor de puntos.
- `modelos/web/implante-dental-corte.glb` se generó desde `20261218095932_cdeaeac0.zip`. Pesa 5,36 MB y contiene 398.238 triángulos comprimidos con Meshopt y texturas integradas de hasta 1536 px. La vista inicial muestra el implante y los dientes vecinos en corte frontal.
- `vendor/three/` contiene Three.js r160 y los módulos que usa el visor. La licencia incluida acompaña a la dependencia.
- `vendor/three-mesh-bvh/` contiene three-mesh-bvh 0.7.8 y su licencia MIT. Acelera la detección de oclusión y la selección de puntos sobre la superficie.
- `js/core/` separa la carga de modelos, la liberación de recursos y la interacción de la interfaz.

Referencias para las anotaciones del implante y del hueso. [FDA](https://www.fda.gov/medical-devices/dental-devices/dental-implants-what-you-should-know) · [OpenStax](https://openstax.org/books/anatomy-and-physiology-2e/pages/6-3-bone-structure).

Referencias para las anotaciones de la mandíbula. [OpenStax](https://openstax.org/books/anatomy-and-physiology/pages/7-2-the-skull) · [StatPearls](https://www.ncbi.nlm.nih.gov/books/NBK532292/).
