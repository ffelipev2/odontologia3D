export async function download(url, signal, onProgress, fetcher = fetch) {
    const response = await fetcher(url, { signal });
    if (!response.ok) throw new Error(`HTTP ${response.status}: ${url.pathname}`);
    const total = Number(response.headers.get('Content-Length'));
    const encoding = response.headers.get('Content-Encoding');
    // Fetch exposes decoded bytes; a compressed Content-Length cannot measure them.
    const measurable = total > 0 && (!encoding || encoding === 'identity');
    if (!response.body || !measurable) return response.arrayBuffer();

    const reader = response.body.getReader();
    const chunks = [];
    let received = 0;
    let lastProgress = -1;
    try {
        while (true) {
            signal.throwIfAborted();
            const { done, value } = await reader.read();
            if (done) break;
            chunks.push(value);
            received += value.byteLength;
            const percent = Math.min(100, Math.floor(received / total * 100));
            if (percent !== lastProgress) onProgress(percent);
            lastProgress = percent;
        }
    } finally {
        reader.releaseLock();
    }
    signal.throwIfAborted();
    const buffer = new Uint8Array(received);
    let offset = 0;
    for (const chunk of chunks) {
        buffer.set(chunk, offset);
        offset += chunk.byteLength;
    }
    return buffer.buffer;
}
