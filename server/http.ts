export function json(data: unknown, status = 200, cookies: string[] = []): Response {
    const headers = new Headers({ 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
    for (const cookie of cookies) headers.append('Set-Cookie', cookie);
    return new Response(JSON.stringify(data), { status, headers });
}
export const fail = (status: number, error: string) => json({ error }, status);

/** Corps de la demande, ou null s'il est trop gros. La lecture s'arrête dès la limite : un Worker n'a que 128 Mo de mémoire. */
export async function readText(request: Request, maxBytes: number): Promise<string | null> {
    if (Number(request.headers.get('content-length')) > maxBytes) return null;
    if (!request.body) return '';
    const reader = request.body.getReader();
    const decoder = new TextDecoder();
    let size = 0;
    let text = '';
    while (true) {
        const { done, value } = await reader.read();
        if (done) return text + decoder.decode();
        size += value.byteLength;
        if (size > maxBytes) {
            await reader.cancel().catch(() => {});
            return null;
        }
        text += decoder.decode(value, { stream: true });
    }
}

/** Corps JSON, ou null s'il est trop gros ou illisible. */
export async function readJson(request: Request, maxBytes: number): Promise<Record<string, unknown> | null> {
    if (!request.headers.get('content-type')?.startsWith('application/json')) return null;
    try {
        const body: unknown = JSON.parse(await readText(request, maxBytes) ?? '');
        return typeof body === 'object' && body !== null && !Array.isArray(body) ? body as Record<string, unknown> : null;
    } catch {
        return null;
    }
}
