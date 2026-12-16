export function disposeObject(object) {
    const geometries = new Set();
    const materials = new Set();
    const textures = new Set();
    object.traverse(node => {
        if (node.geometry) geometries.add(node.geometry);
        for (const material of [node.material].flat()) {
            if (material) materials.add(material);
        }
    });
    for (const material of materials) {
        for (const value of Object.values(material)) {
            if (value?.isTexture) textures.add(value);
        }
        material.dispose();
    }
    const bitmaps = new Set();
    for (const texture of textures) {
        if (typeof ImageBitmap !== 'undefined' && texture.image instanceof ImageBitmap) {
            bitmaps.add(texture.image);
        }
        texture.dispose();
    }
    for (const image of bitmaps) image.close();
    for (const geometry of geometries) geometry.dispose();
}
