"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { useShownVersion } from "@/lib/shown-version";
import { track } from "@/lib/track";
import { createPortal } from "react-dom";
import { Clock, Download, X } from "lucide-react";

const emptySubscribe = () => () => {};

const STORAGE_KEY = "sakugaa-dl-log";
/** Même limite que le serveur (DOWNLOAD_LIMIT dans wrangler.jsonc). */
const LIMIT_PER_MIN = 10;
/** Une minute, et une seconde de marge pour le trajet jusqu'au serveur. */
const WINDOW_MS = 61_000;
const STREAM_THRESHOLD_BYTES = 40 * 1024 * 1024;

interface DownloadButtonProps {
    fileUrl: string;
    clipId: number;
    fileSize: number;
    ext: string;
}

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

function recordDownload() {
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify([...recentDownloads(), Date.now()]));
    } catch { /* stockage refusé : le serveur, lui, compte toujours */ }
}

/** Secondes avant de pouvoir recommencer : le temps que le plus ancien ait une minute. */
function secondsToWait(): number {
    const oldest = recentDownloads().at(-LIMIT_PER_MIN);
    return oldest === undefined ? 0 : Math.ceil((oldest + WINDOW_MS - Date.now()) / 1000);
}

function saveAs(href: string, name: string) {
    const anchor = document.createElement("a");
    anchor.href = href;
    anchor.download = name;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
}

export function DownloadButton(props: DownloadButtonProps) {
    /** Étape à l'écran, quand ce n'est pas le clip de la page. */
    const step = useShownVersion();
    const { fileUrl, clipId, fileSize, ext } = step ? { ...step, clipId: step.id } : props;
    const isClient = useSyncExternalStore(emptySubscribe, () => true, () => false);
    const [downloading, setDownloading] = useState(false);
    const [cooldown, setCooldown] = useState(0);
    /** Attente entière, pour la barre qui se vide. */
    const [total, setTotal] = useState(0);
    const [dismissed, setDismissed] = useState(false);
    const [errorMsg, setErrorMsg] = useState<string | null>(null);

    useEffect(() => {
        if (cooldown <= 0) return;
        const interval = setInterval(() => {
            setCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
        }, 1000);
        return () => clearInterval(interval);
    }, [cooldown]);

    const pause = (seconds: number) => {
        setDismissed(false);
        setErrorMsg(null);
        setCooldown(seconds);
        setTotal(seconds);
    };

    const handleDownload = async () => {
        if (downloading) return;
        const name = `sakuga-${clipId}.${ext.toLowerCase()}`;
        // Clip d'un visiteur : le fichier est déjà sur le site, rien à compter.
        if (fileUrl.startsWith('/')) {
            track('download');
            return saveAs(fileUrl, name);
        }
        if (cooldown > 0) {
            setDismissed(false);
            return;
        }

        setErrorMsg(null);
        const wait = secondsToWait();
        if (wait > 0) return pause(wait);

        track('download');
        const href = `/api/download?${new URLSearchParams({ url: fileUrl, id: String(clipId) })}`;

        if (fileSize > STREAM_THRESHOLD_BYTES) {
            recordDownload();
            saveAs(href, name);
            return;
        }

        setDownloading(true);
        try {
            const res = await fetch(href);
            if (res.status === 429) return pause(Number(res.headers.get("Retry-After")) || 60);
            if (!res.ok) throw new Error(String(res.status));

            recordDownload();
            const objectUrl = URL.createObjectURL(await res.blob());
            saveAs(objectUrl, name);
            setTimeout(() => URL.revokeObjectURL(objectUrl), 10_000);
        } catch {
            setDismissed(false);
            setErrorMsg("Download temporarily unavailable. Please try again shortly.");
        } finally {
            setDownloading(false);
        }
    };

    const showPopup = (cooldown > 0 && !dismissed) || errorMsg !== null;

    return (
        <>
            <button
                type="button"
                onClick={handleDownload}
                disabled={downloading}
                className="group btn-smooth flex items-center gap-2 px-5 py-2.5 rounded-full text-sm font-medium border border-border bg-surface-muted text-foreground hover:border-white/35 hover:bg-white/[0.06] disabled:opacity-60"
            >
                {downloading ? (
                    <span className="w-[18px] h-[18px] border-2 border-current/40 border-t-current rounded-full animate-spin" aria-hidden="true" />
                ) : (
                    <Download size={18} className="transition-transform duration-200 group-hover:translate-y-0.5" aria-hidden="true" />
                )}
                {/* Dans un span : un texte nu à côté de l'icône qui change fait planter la page quand le navigateur la traduit. */}
                <span>{downloading ? "Downloading…" : step ? `Download ${step.stage === '3D' ? '3D' : (step.stage ?? 'finished shot').toLowerCase()}` : "Download"}</span>
            </button>

            {isClient && showPopup && createPortal(
                <div
                    role="status"
                    aria-live="polite"
                    className="rise fixed bottom-6 right-6 z-50 w-[calc(100vw-2rem)] max-w-sm overflow-hidden rounded-2xl border border-border bg-card shadow-2xl"
                >
                    <div className="flex items-start gap-3 p-4">
                        <div className="w-9 h-9 rounded-full bg-surface-muted text-foreground flex items-center justify-center shrink-0">
                            <Clock className="w-4 h-4" aria-hidden="true" />
                        </div>
                        <div className="min-w-0 flex-1">
                            <p className="text-sm font-bold text-foreground">
                                {cooldown > 0 ? "Too many downloads" : "Download failed"}
                            </p>
                            <p className="text-sm text-muted-foreground mt-0.5 leading-relaxed">
                                {cooldown > 0 ? (
                                    // Lu une fois à voix haute, et non à chaque seconde.
                                    <>Too many downloads per minute. Please wait <span className="sr-only">{total} seconds</span><span aria-hidden="true">{cooldown}s</span>.</>
                                ) : errorMsg}
                            </p>
                        </div>
                        <button
                            type="button"
                            onClick={() => {
                                setDismissed(true);
                                setErrorMsg(null);
                            }}
                            aria-label="Close notification"
                            className="p-1 text-muted-foreground hover:text-foreground transition-colors shrink-0"
                        >
                            <X className="w-4 h-4" aria-hidden="true" />
                        </button>
                    </div>
                    {cooldown > 0 && (
                        <div className="h-1 w-full bg-surface-muted">
                            <div
                                className="h-full bg-white/50 transition-[width] duration-1000 ease-linear"
                                style={{ width: `${(cooldown / total) * 100}%` }}
                            />
                        </div>
                    )}
                </div>,
                document.body
            )}
        </>
    );
}
