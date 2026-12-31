/** Passer d'un clip à l'autre depuis une liste, et retrouver ceux qu'on a regardés. */
import { describe, it } from 'node:test';
import { findSpot, parseLists, withList, type ClipList } from '../../lib/clip-list';
import { MAX_WATCHED, withWatched } from '../../lib/watched';
import type { ClipCardData } from '../../app/type/sakugabooru';
import { same } from './tools';

const list = (ids: number[], more?: string): ClipList => ({ clips: ids.map(id => ({ id, label: `Clip ${id}` })), ...(more && { more }) });
const around = (lists: ClipList[], id: number) => {
    const spot = findSpot(lists, id);
    return spot && [spot.previous?.id, spot.at + 1, spot.count, spot.next?.id ?? spot.more];
};

describe('Clip suivant', () => {
    it('suit l\'ordre de la liste, puis mène à la page suivante', () => {
        const lists = [list([10, 20, 30], '/animations?page=2')];
        same([10, 20, 30, 40].map(id => around(lists, id)), [[undefined, 1, 3, 20], [10, 2, 3, 30], [20, 3, 3, '/animations?page=2'], null]);
        same(around([list([10, 20])], 20), [10, 2, 2, undefined], 'la fin de la liste');
        same(around([list([10])], 10), null, 'un clip seul n\'a pas de boutons');
    });
    it('retrouve la première liste après un détour par les suggestions d\'un clip', () => {
        const lists = withList(withList([], list([1, 2, 3])), list([7, 8]));
        same([around(lists, 8), around(lists, 2)], [[7, 2, 2, undefined], [1, 2, 3, 3]]);
        same(withList(lists, list([1, 2, 3])).length, 2, 'la même liste n\'est gardée qu\'une fois');
        same(Array.from({ length: 20 }, (_, i) => list([i, i + 100])).reduce<ClipList[]>(withList, []).length, 6);
    });
    it('un enregistrement abîmé ne casse pas la page', () => {
        same([null, '', '{', '{}', '[null]', '[{"clips":[null]}]', '[{"clips":3}]'].map(parseLists), Array(7).fill([]));
    });
});

describe('Clips regardés', () => {
    it('le dernier passe en tête, sans doublon ni liste sans fin', () => {
        const clip = (id: number) => ({ id }) as ClipCardData;
        same(withWatched([clip(1), clip(2), clip(3)], clip(3)).map(({ id }) => id), [3, 1, 2]);
        same(Array.from({ length: 300 }, (_, id) => clip(id)).reduce<ClipCardData[]>(withWatched, []).length, MAX_WATCHED);
    });
});
