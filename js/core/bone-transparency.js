// Only a model explicitly naming both independent meshes can enable this control.
export function setupBoneTransparency({ button, requestRender, reducedMotion,
    configuration = model => model?.boneTransparency, preserveMaterials = false, onToggle }) {
    let root;
    let bones = [];
    let fragment;
    let enabled = false;
    let transition;
    let suspended = false;
    let transparentOpacity = 0.2;

    function apply(opacity) {
        const translucent = opacity < 1;
        for (const { mesh, material, original, sourceMaterial } of bones) {
            if (preserveMaterials) {
                mesh.material = translucent ? material : sourceMaterial;
                if (!translucent) {
                    mesh.renderOrder = original.renderOrder;
                    continue;
                }
            }
            material.opacity = opacity;
            if (material.transparent !== translucent) {
                material.transparent = translucent;
                material.needsUpdate = true;
            }
            material.depthWrite = translucent ? false : original.depthWrite;
            material.depthTest = true;
            // Draw one exterior shell; double-sided blending obscures the retained fragment.
            material.side = translucent ? 0 : original.side;
            mesh.renderOrder = translucent ? 1 : original.renderOrder;
        }
        if (root) root.userData.boneOpacity = opacity;
    }

    function setEnabled(value) {
        if (!bones.length) return;
        enabled = Boolean(value);
        root.userData.boneTransparency = enabled;
        button.setAttribute('aria-pressed', String(enabled));
        const to = enabled ? transparentOpacity : 1;
        transition = { from: bones[0].material.opacity, to, started: performance.now() };
        if (reducedMotion.matches) {
            apply(to);
            transition = null;
        }
        requestRender();
    }

    function restore() {
        transition = null;
        for (const { mesh, material, original, sourceMaterial } of bones) {
            if (preserveMaterials) {
                mesh.material = sourceMaterial;
                mesh.renderOrder = original.renderOrder;
                material.dispose();
                continue;
            }
            Object.assign(material, {
                opacity: original.opacity, transparent: original.transparent,
                depthWrite: original.depthWrite, depthTest: original.depthTest, side: original.side
            });
            material.needsUpdate = true;
            mesh.renderOrder = original.renderOrder;
        }
        if (fragment) {
            fragment.mesh.renderOrder = fragment.renderOrder;
            fragment.mesh.material.color.copy(fragment.color);
            fragment.mesh.material.metalness = fragment.metalness;
            fragment.mesh.material.roughness = fragment.roughness;
        }
        if (root) {
            delete root.userData.boneTransparency;
            delete root.userData.boneOpacity;
        }
        bones = [];
        fragment = null;
        enabled = false;
        button.setAttribute('aria-pressed', 'false');
    }

    button.addEventListener('click', () => {
        if (!bones.length) return;
        setEnabled(!enabled);
        onToggle?.(enabled);
    });
    return {
        setModel(object, model) {
            restore();
            const names = configuration(model);
            root = names ? object : null;
            if (names && root) {
                const bone = root.getObjectByName(names.bone);
                const metal = root.getObjectByName(names.fragment);
                if (!bone?.isMesh || !metal?.isMesh || bone === metal ||
                    Array.isArray(bone.material) || Array.isArray(metal.material) ||
                    bone.material === metal.material) {
                    throw new Error('No se identificaron las mallas independientes de hueso y fragmento.');
                }
                const sourceMaterial = bone.material;
                const material = preserveMaterials ? sourceMaterial.clone() : sourceMaterial;
                transparentOpacity = names.opacity ?? 0.2;
                bones = [{ mesh: bone, material, sourceMaterial, original: {
                    opacity: material.opacity, transparent: material.transparent,
                    depthWrite: material.depthWrite, depthTest: material.depthTest,
                    side: material.side, renderOrder: bone.renderOrder
                } }];
                if (!preserveMaterials) {
                    fragment = { mesh: metal, renderOrder: metal.renderOrder,
                        color: metal.material.color.clone(), metalness: metal.material.metalness,
                        roughness: metal.material.roughness };
                    // Satin steel needs some diffuse response in the viewer's environment-free lighting.
                    metal.material.color.setRGB(0.38, 0.40, 0.42);
                    metal.material.metalness = 0.5;
                    metal.material.roughness = 0.46;
                    metal.renderOrder = 0;
                }
                root.userData.boneTransparency = false;
                apply(1);
            }
            button.hidden = !bones.length;
            button.disabled = suspended;
        },
        suspend(value) {
            suspended = value;
            button.disabled = value;
        },
        setEnabled,
        update(time) {
            if (!transition) return;
            const t = Math.max(0, Math.min(1, (time - transition.started) / 420));
            const eased = t * t * (3 - 2 * t);
            apply(transition.from + (transition.to - transition.from) * eased);
            if (t === 1) transition = null;
            else requestRender();
        }
    };
}
