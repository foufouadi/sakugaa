import type { ReactNode } from "react";
import { ArrowUpRight } from "lucide-react";

export interface LinkRow { label: string; detail: string; href: string; icon?: ReactNode }

/** Liens vers d'autres sites, un par ligne : son nom, puis où il mène. */
export const LinkRows = ({ rows }: { rows: LinkRow[] }) => (
    <ul className="border-t border-border">
        {rows.map(({ label, detail, href, icon }) => (
            <li key={href} className="border-b border-border">
                <a href={href} target="_blank" rel="noopener noreferrer" className="group flex min-h-14 items-center gap-3 py-2">
                    {icon}
                    <span className="font-semibold">{label}</span>
                    <span className="ml-auto text-right text-sm text-muted-foreground transition-colors group-hover:text-foreground">{detail}</span>
                    <ArrowUpRight size={18} aria-hidden="true" className="shrink-0 text-muted-foreground transition group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-foreground motion-reduce:transform-none" />
                </a>
            </li>
        ))}
    </ul>
);
