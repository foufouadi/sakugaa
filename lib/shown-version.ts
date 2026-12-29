"use client";

import { useSyncExternalStore } from "react";
import type { ClipVersion } from "@/app/type/sakugabooru";

/** Étape regardée à la place du clip de la page : le bouton Download, plus bas, donne alors ce fichier-là. */
let shown: ClipVersion | null = null;
const listeners = new Set<() => void>();

export const setShownVersion = (version: ClipVersion | null) => {
    if (version === shown) return;
    shown = version;
    for (const listener of listeners) listener();
};

const subscribe = (listener: () => void) => {
    listeners.add(listener);
    return () => { listeners.delete(listener); };
};
export const useShownVersion = () => useSyncExternalStore(subscribe, () => shown, () => null);
