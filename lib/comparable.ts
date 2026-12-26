/** Faux tag de l'adresse : ne montrer que les clips qu'on peut comparer à leurs dessins. */
export const COMPARABLE = 'with_drawings';

export const isComparableSearch = (tags: string[]) => tags.includes(COMPARABLE);

/** Ajouté à la recherche, sans paraître dans l'adresse : les plus récents d'abord au lieu des mieux notés. */
export const NEWEST = 'sort:new';
