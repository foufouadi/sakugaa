/** Faux tag de l'adresse : ne montrer que les plans qui ont au moins trois étapes. */
export const STAGED = 'all_stages';
export const isStagedSearch = (tags: string[]) => tags.includes(STAGED);
/** Le plan montré en grand sur l'accueil. */
export const FEATURED = '267051';
/** Tous, les mieux notés d'abord. */
export const ALL_STAGED = `/animations?search=${STAGED}&sort=top`;
