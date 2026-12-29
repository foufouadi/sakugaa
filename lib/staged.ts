/** Faux tag de l'adresse : ne montrer que les plans qui ont au moins trois étapes. */
export const STAGED = 'all_stages';
export const isStagedSearch = (tags: string[]) => tags.includes(STAGED);
/** Tous, les mieux notés d'abord. */
export const ALL_STAGED = `/animations?search=${STAGED}&sort=top`;
