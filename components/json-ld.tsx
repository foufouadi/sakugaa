/** Données lues par Google. « < » est écrit autrement : un titre ne peut pas refermer la balise. */
export const JsonLd = ({ data }: { data: object }) => (
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify({ '@context': 'https://schema.org', ...data }).replace(/</g, '\\u003c') }} />
);

/** Où la page est rangée (Anime › Dragon Ball Z) : Google peut le montrer à la place de son adresse. */
export const Trail = ({ steps }: { steps: [name: string, path?: string][] }) => (
    <JsonLd
        data={{
            '@type': 'BreadcrumbList',
            itemListElement: steps.map(([name, path], index) => ({ '@type': 'ListItem', position: index + 1, name, ...(path && { item: `https://sakugaa.com${path}` }) })),
        }}
    />
);
