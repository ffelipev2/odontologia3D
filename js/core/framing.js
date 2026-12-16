import { Box3, Matrix4, Vector3 } from 'three';

export function cameraBounds(object, center, direction, up) {
    const inverseView = new Matrix4().lookAt(direction, new Vector3(), up).transpose();
    inverseView.setPosition(center.clone().applyMatrix4(inverseView).negate());
    const transform = new Matrix4();
    const point = new Vector3();
    const bounds = new Box3();

    object.traverse(node => {
        const positions = node.geometry?.getAttribute('position');
        if (!positions) return;
        transform.multiplyMatrices(inverseView, node.matrixWorld);
        for (let index = 0; index < positions.count; index++) {
            bounds.expandByPoint(point.fromBufferAttribute(positions, index).applyMatrix4(transform));
        }
    });
    return bounds;
}

export function fitDistance(bounds, verticalFov, aspect) {
    const vertical = Math.tan(verticalFov / 2);
    const horizontal = vertical * aspect;
    const horizontalSpan = Math.max(Math.abs(bounds.min.x), Math.abs(bounds.max.x));
    const verticalSpan = Math.max(Math.abs(bounds.min.y), Math.abs(bounds.max.y));
    const fill = 0.87;
    return Math.max(0.001, bounds.max.z + Math.max(horizontalSpan / horizontal, verticalSpan / vertical) / fill);
}
