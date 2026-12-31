/** Des dessins qui ont gardé le montage de l'animation : leurs changements de plan tombent aux mêmes moments. */
import { describe, it } from 'node:test';
import type { Film } from '../../lib/exact-poses';
import { drawingIn, followEdit, followFound, sameEdit } from '../../lib/same-edit';
import { same } from './tools';

const film = (count: number): Film => ({ images: Array.from({ length: count }, () => ({ data: new Uint8Array(0), width: 0, height: 0 })), starts: Array.from({ length: count + 1 }, (_, at) => at * 1001 / 24000) });
const cuts = [0, 40, 95, 130, 188, 251, 290, 361, 420, 498];
/** Les dessins commencent une image plus tôt. */
const films = { a: film(600), b: film(580), cuts, drawnCuts: cuts.map(cut => Math.max(0, cut - 1)) };
const straight = films.a.images.map((_, image) => (image > 0 && image <= 580 ? image - 1 : -1));

describe('Montage commun', () => {
    it('se reconnaît aux changements de plan, et se découpe en plans', () => {
        const edit = sameEdit(films)!;
        same([drawingIn(edit, films, 200), edit.shots.length, edit.shots[1], edit.shots.at(-1)], [199, 10, [40, 94], [498, 580]]);
    });
    it('ne se devine pas avec trop peu de plans, ou des plans sans rapport', () => {
        same(sameEdit({ ...films, cuts: cuts.slice(0, 4), drawnCuts: films.drawnCuts.slice(0, 4) }), null);
        same(sameEdit({ ...films, drawnCuts: [0, 21, 77, 142, 160, 233, 301, 340, 455, 540] }), null);
    });
    it('remet un plan perdu et bouche un trou, sans toucher à un plan qui a son propre rythme', () => {
        const found = straight.map((drawing, image) => (image >= 130 && image < 188 ? 5 : image >= 200 && image < 210 ? -1 : image >= 300 && image < 340 ? drawing + 7 : drawing));
        const now = followFound(films, found);
        same([now[150], now[205], now[320]], [149, 204, 326]);
    });
    it('ne s\'impose pas quand la recherche a trouvé tout autre chose', () => {
        const found = straight.map(() => 300);
        same(followFound(films, found), found);
    });
    it('laisse les plans déjà corrigés, et redresse les autres quand il est confirmé', () => {
        const found = straight.map((drawing, image) => (image >= 300 && image < 340 ? drawing + 7 : drawing));
        const edit = sameEdit(films)!;
        same([followEdit(edit, films, found, () => false, true)[320], followEdit(edit, films, found, () => true, true)[320]], [319, 326]);
    });
});
