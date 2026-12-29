function glbByteLength(header) {
    const view = new DataView(header.buffer);
    if (view.getUint32(0, true) !== 0x46546c67 || view.getUint32(4, true) !== 2) return 0;
    const length = view.getUint32(8, true);
    return length >= 20 && length % 4 === 0 ? length : 0;
}

export async function download(url, signal, onProgress, fetcher = fetch) {
    const response = await fetcher(url, { signal });
    if (!response.ok) throw new Error(`HTTP ${response.status}: ${url.pathname}`);
    const contentLength = Number(response.headers.get('Content-Length'));
    const encoding = response.headers.get('Content-Encoding')?.toLowerCase();
    const identity = !encoding || encoding === 'identity';
    let total = identity && Number.isSafeInteger(contentLength) && contentLength > 0 ? contentLength : 0;
    // Fetch exposes decoded bytes. The GLB header declares their total even with HTTP compression.
    let header = !total && url.pathname.toLowerCase().endsWith('.glb') ? new Uint8Array(12) : null;
    if (!response.body || (!total && !header)) return response.arrayBuffer();

    const reader = response.body.getReader();
    const chunks = [];
    let received = 0;
    let lastProgress = -1;
    try {
        while (true) {
            signal.throwIfAborted();
            const { done, value } = await reader.read();
            if (done) break;
            signal.throwIfAborted();
            chunks.push(value);
            if (header) header.set(value.subarray(0, header.length - received), received);
            received += value.byteLength;
            if (header && received >= header.length) {
                total = glbByteLength(header);
                header = null;
            }
            if (!total) continue;
            if (received > total) {
                total = 0;
                if (lastProgress >= 0) onProgress(null);
            } else if (received < total) {
                const percent = Math.floor(received / total * 100);
                if (percent !== lastProgress) onProgress(percent);
                lastProgress = percent;
            }
        }
    } finally {
        reader.releaseLock();
    }
    signal.throwIfAborted();
    if (total && received === total) onProgress(100);
    else if (total && lastProgress >= 0) onProgress(null);
    const buffer = new Uint8Array(received);
    let offset = 0;
    for (const chunk of chunks) {
        buffer.set(chunk, offset);
        offset += chunk.byteLength;
    }
    return buffer.buffer;
}
