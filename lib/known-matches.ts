import type { Piece } from '@/lib/pieces';

/**
 * Calages déjà calculés avec la comparaison du site, et gardés ici : les deux vidéos se lancent
 * tout de suite, sans les télécharger en entier. Clé : fichiers Sakugabooru des deux vidéos.
 */
const KNOWN: Record<string, Piece[]> = {
    // Chainsaw Man Shikaku-hen, 308743 et 313812 (accueil).
    '2ec70cc6dd531a73126b65038ddd19e7 b95f266b0d1f863e43f967653b51ff0c': [
        { from: 2.75275, to: 7.340666, offset: -2.752771 },
    ],
};

const fileOf = (src: string) => src.match(/\/([a-f0-9]{32})\./)?.[1] ?? '';

export const knownPieces = (srcA: string, srcB: string): Piece[] | null => KNOWN[`${fileOf(srcA)} ${fileOf(srcB)}`] ?? null;
