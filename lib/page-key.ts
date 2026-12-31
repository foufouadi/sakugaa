/** Une touche seule, tapée pour la page : pas en écrivant, ni devant une fenêtre comme la comparaison. */
export function pageKey(event: KeyboardEvent): string | null {
    if (event.ctrlKey || event.metaKey || event.altKey || event.repeat) return null;
    const target = event.target;
    if (target instanceof Element && target.matches('input:not([type=range]), textarea, select, [contenteditable]')) return null;
    return document.querySelector('dialog[open]') ? null : event.key.toLowerCase();
}
