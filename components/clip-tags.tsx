import Link from "next/link";
import type { ClipDetail } from "@/app/type/sakugabooru";
import type { AddedRow } from "@/lib/clip-tags";
import { animeHref, artistHref, studioHref } from "@/lib/featured-artists";

type Tags = ClipDetail['tags'];

/** Tags sans intérêt pour le visiteur : « animé » vaut pour tout le site. */
const HIDDEN = new Set(['artist_unknown', 'animated']);

function groups(tags: Tags, added: readonly AddedRow[]): [label: string, tags: Tags][] {
    const visible = tags.filter(tag => !HIDDEN.has(tag.name));
    const known = new Set(tags.map(tag => tag.name));
    const own = (wanted: (kind: AddedRow['kind']) => boolean): Tags => added.filter(({ tag, kind }) => !known.has(tag) && wanted(kind)).map(({ tag }) => ({ name: tag, type: 'general' }));
    const ofType = (type: string) => visible.filter(tag => tag.type === type);
    return [
        ['Anime', ofType('copyright')],
        ['Animator', [...ofType('artist'), ...own(kind => kind === 'animator')]],
        ['Studio', own(kind => kind === 'studio')],
        ['Characters', own(kind => kind === 'character')],
        ['Tags', [...visible.filter(tag => tag.type !== 'copyright' && tag.type !== 'artist'), ...own(kind => kind !== 'character' && kind !== 'animator' && kind !== 'studio')]],
    ];
}

/** « added » : étiquettes des visiteurs, que Sakugabooru ne connaît pas. */
export function ClipTags({ tags, added }: { tags: Tags; added: readonly AddedRow[] }) {
    return (
        <dl className="space-y-5 sm:space-y-4">
            {groups(tags, added).filter(([, list]) => list.length > 0).map(([label, list]) => (
                <div key={label} className="sm:flex gap-4">
                    <dt className="w-20 shrink-0 mb-2 sm:mb-0 sm:pt-1.5 text-sm text-muted-foreground">{label}</dt>
                    <dd className="flex flex-wrap gap-2">
                        {list.map(({ name, type }) => (
                            <Link
                                key={name}
                                href={type === 'copyright' ? animeHref(name) : type === 'artist' ? artistHref(name) : label === 'Studio' ? studioHref(name) : `/animations?${new URLSearchParams({ search: name })}`}
                                prefetch={false}
                                className="btn-smooth px-3.5 py-1.5 border border-border rounded-full bg-card text-sm font-medium text-foreground hover:border-white/35"
                            >
                                {name.replace(/_/g, ' ')}
                            </Link>
                        ))}
                    </dd>
                </div>
            ))}
        </dl>
    );
}
