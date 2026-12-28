"use client";

import { useRef, useState, type InputHTMLAttributes, type KeyboardEvent } from "react";
import { SuggestionList } from "@/components/tag-search";
import { capitals } from "@/lib/pretty-tag";
import { loadTagIndex, suggest, type Suggestion, type TagKind } from "@/lib/tag-index";

interface SuggestInputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'> {
    id: string;
    kind: TagKind;
    /** Plusieurs noms, séparés par des virgules. */
    several?: boolean;
}

/** Champ libre qui propose les noms que le site connaît : le clip mène alors à la page de l'anime ou de l'animateur. */
export function SuggestInput({ id, kind, several = false, ...input }: SuggestInputProps) {
    const [value, setValue] = useState('');
    const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
    const [selected, setSelected] = useState(-1);
    const latest = useRef('');
    /** Là où commence le nom qu'on est en train d'écrire. */
    const start = (text: string) => (several ? text.lastIndexOf(',') + 1 : 0);

    const change = async (next: string) => {
        setValue(next);
        setSelected(-1);
        latest.current = next;
        const index = await loadTagIndex(next);
        if (latest.current === next) setSuggestions(suggest(index, next.slice(start(next)), (_, of) => of === kind, 6));
    };
    const close = () => {
        latest.current = '';
        setSuggestions([]);
        setSelected(-1);
    };
    const pick = (tag: string) => {
        const before = value.slice(0, start(value));
        setValue(`${before}${before && ' '}${capitals(tag)}`);
        close();
    };
    const onKeyDown = (event: KeyboardEvent) => {
        const choice = suggestions[selected];
        if (event.key === 'Escape') close();
        else if (event.key === 'Enter' && choice) {
            event.preventDefault();
            pick(choice.name);
        } else if (suggestions.length && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
            event.preventDefault();
            const step = event.key === 'ArrowDown' ? 1 : -1;
            setSelected((selected + step + suggestions.length) % suggestions.length);
        }
    };

    return (
        <span className="relative block">
            <input
                {...input}
                id={id}
                type="text"
                role="combobox"
                aria-expanded={suggestions.length > 0}
                aria-controls={`${id}-list`}
                aria-activedescendant={selected >= 0 ? `${id}-list-${selected}` : undefined}
                aria-autocomplete="list"
                autoComplete="off"
                spellCheck={false}
                value={value}
                onChange={event => void change(event.target.value)}
                onKeyDown={onKeyDown}
                onFocus={() => void loadTagIndex()}
                onBlur={close}
            />
            {suggestions.length > 0 && <SuggestionList id={`${id}-list`} suggestions={suggestions} selected={selected} onPick={pick} />}
        </span>
    );
}
