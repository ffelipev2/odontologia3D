import { Quaternion, Vector3 } from 'three';

export function orientationGuide(canvas) {
    const context = canvas.getContext('2d');
    if (!context) return () => {};
    const inverseCamera = new Quaternion();
    const axes = [
        { name: 'X', color: '#df8a82', world: new Vector3(1, 0, 0) },
        { name: 'Y', color: '#9bc393', world: new Vector3(0, 1, 0) },
        { name: 'Z', color: '#8eafdf', world: new Vector3(0, 0, 1) }
    ].map(axis => ({ ...axis, view: new Vector3() }));
    const origin = 38;
    const length = 21;
    context.scale(canvas.width / 76, canvas.height / 76);
    context.lineCap = 'round';
    context.lineJoin = 'round';
    context.lineWidth = 1.65;
    context.font = '600 11px system-ui, sans-serif';
    context.textAlign = 'center';
    context.textBaseline = 'middle';

    return camera => {
        inverseCamera.copy(camera.quaternion).invert();
        axes.forEach(axis => axis.view.copy(axis.world).applyQuaternion(inverseCamera));
        axes.sort((first, second) => first.view.z - second.view.z);
        context.clearRect(0, 0, 76, 76);

        for (const { view, color, name } of axes) {
            const endX = origin + view.x * length;
            const endY = origin - view.y * length;
            context.strokeStyle = color;
            context.fillStyle = color;
            context.beginPath();
            context.moveTo(origin, origin);
            context.lineTo(endX, endY);
            context.stroke();
            context.beginPath();
            context.arc(endX, endY, 2, 0, Math.PI * 2);
            context.fill();

            const angle = Math.atan2(-view.y, view.x);
            context.fillStyle = '#e7ecf5';
            context.fillText(name, endX + Math.cos(angle) * 8, endY + Math.sin(angle) * 8);
        }
    };
}
