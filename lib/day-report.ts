/** Une journée de l'onglet « Jours » de /admin, et ce qui l'explique. */
export interface Day {
    /** Minuit à Paris, en secondes. */
    since: number;
    /** Journée en cours. */
    partial: boolean;
    visits: number;
    hooked: number;
    left: number;
    downloads: number;
    compares: number;
    favorites: number;
    searches: number;
    /** Visites passées par une recherche sans résultat. */
    empty: number;
    accounts: number;
    /** Images fabriquées (journée en temps universel), si connu. */
    frames: number | null;
    /** Part des requêtes faites par des robots annoncés, de 0 à 1. */
    robots: number | null;
    errors: number;
    /** Heures des mises en ligne, en ISO. */
    deploys: string[];
    places: { place: string; views: number }[];
}

/** Sous ce nombre de visites, une proportion ne veut rien dire. */
const ENOUGH = 100;
const fmt = new Intl.NumberFormat('fr-FR');
const time = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', hour: '2-digit', minute: '2-digit' });
const percent = (part: number) => `${Math.round(part * 100)} %`;

/** Ce qui explique la journée, d'après ce que le site a noté. « previous » : la veille, si elle est connue. */
export function reasons(day: Day, previous: Day | undefined, frameLimit: number): string[] {
    const found: string[] = [];
    if (day.partial) found.push('Journée en cours : les chiffres montent encore.');
    if (day.deploys.length) found.push(`Mise en ligne à ${day.deploys.map(at => time.format(new Date(at)).replace(':', ' h ')).join(', ')}.`);
    // Une journée en cours ne se compare pas à une journée entière.
    if (previous && !day.partial && previous.visits >= ENOUGH) {
        const change = day.visits - previous.visits;
        if (Math.abs(change) >= previous.visits * 0.3) {
            const before = new Map(previous.places.map(row => [row.place, row.views]));
            const after = new Map(day.places.map(row => [row.place, row.views]));
            const moved = [...new Set([...before.keys(), ...after.keys()])]
                .map(place => ({ place, from: before.get(place) ?? 0, to: after.get(place) ?? 0 }))
                .sort((a, b) => (b.to - b.from) * Math.sign(change) - (a.to - a.from) * Math.sign(change))[0];
            const where = moved ? `, surtout sur « ${moved.place} » (${fmt.format(moved.from)} → ${fmt.format(moved.to)} pages vues)` : '';
            found.push(`Nettement ${change > 0 ? 'plus' : 'moins'} de visites que la veille${where}.`);
        }
    }
    if (day.visits >= ENOUGH && day.left / day.visits >= 0.6) found.push(`${percent(day.left / day.visits)} des visites s'arrêtent à une page en moins de 15 s : sans doute des robots cachés.`);
    if (day.robots !== null && day.robots >= 0.6) found.push(`Les robots annoncés font ${percent(day.robots)} des requêtes.`);
    if (day.frames !== null && day.frames >= frameLimit) found.push(`Plafond d'images atteint (${fmt.format(day.frames)} pour ${fmt.format(frameLimit)}) : ensuite, miniatures de Sakugabooru.`);
    if (day.visits >= ENOUGH && day.empty / day.visits >= 0.05) found.push(`${fmt.format(day.empty)} visites sont tombées sur une recherche sans résultat.`);
    if (day.errors) found.push(`${fmt.format(day.errors)} erreur${day.errors > 1 ? 's' : ''} du serveur chez les visiteurs.`);
    return found.length ? found : ['Rien de particulier.'];
}
