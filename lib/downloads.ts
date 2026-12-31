"use client";

const STORAGE_KEY = "sakugaa-dl-log";
/** Même limite que le serveur (DOWNLOAD_LIMIT dans wrangler.jsonc). */
const LIMIT_PER_MIN = 10;
/** Une minute, et une seconde de marge pour le trajet jusqu'au serveur. */
const WINDOW_MS = 61_000;

/** Heures des téléchargements de la dernière minute, tous onglets confondus. */
function recentDownloads(): number[] {
    try {
        const saved: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]');
        const now = Date.now();
        return Array.isArray(saved) ? saved.filter((at): at is number => typeof at === 'number' && at <= now && now - at < WINDOW_MS) : [];
    } catch {
        return [];
    }
}

export function recordDownload() {
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify([...recentDownloads(), Date.now()]));
    } catch { /* stockage refusé : le serveur, lui, compte toujours */ }
}

/** Secondes avant de pouvoir recommencer : le temps que le plus ancien ait une minute. */
export function secondsToWait(): number {
    const oldest = recentDownloads().at(-LIMIT_PER_MIN);
    return oldest === undefined ? 0 : Math.ceil((oldest + WINDOW_MS - Date.now()) / 1000);
}

export const downloadHref = (fileUrl: string, clipId: number) => `/api/download?${new URLSearchParams({ url: fileUrl, id: String(clipId) })}`;

export function saveAs(href: string, name: string) {
    const anchor = document.createElement("a");
    anchor.href = href;
    anchor.download = name;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
}

/** Enregistre un fichier fabriqué dans la page. */
export function saveBlob(blob: Blob, name: string) {
    const url = URL.createObjectURL(blob);
    saveAs(url, name);
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
