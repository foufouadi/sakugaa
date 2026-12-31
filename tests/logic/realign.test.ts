/** Ce qui se passe autour d'une image montrée par un visiteur. */
import { describe, it } from 'node:test';
import { framingOf, type Scene } from '../../lib/part-search';
import { carryOn } from '../../lib/realign';
import { panelFramings } from '../../lib/framing';
import type { Film } from '../../lib/exact-poses';
import { same } from './tools';

const film = (count: number): Film => ({ images: Array.from({ length: count }, () => ({ data: new Uint8Array(0), width: 0, height: 0 })), starts: Array.from({ length: count + 1 }, (_, at) => at / 24) });
/** L'animation change de plan à 10 et à 30 ; les dessins à 15. */
const scene = { a: film(40), b: film(30), cuts: [0, 10, 30], drawnCuts: [0, 15] };
const empty = () => Array.from({ length: 40 }, () => -1);
const never = () => false;

describe('Corriger soi-même : la suite d\'un choix', () => {
    it('continue des deux côtés, sans sortir du plan ni de la scène dessinée', () => {
        const now = empty();
        now[12] = 4;
        same(carryOn(scene, now, { image: 12, drawing: 4 }, [{ image: 12, drawing: 4 }], never), [10, 22]);
        same([now[9], now[10], now[13], now[22], now[23]], [-1, 2, 5, 14, -1]);
    });
    it('ne remplit pas une image dite sans dessin, ni ce qui la suit', () => {
        const now = empty();
        now[12] = 4;
        carryOn(scene, now, { image: 12, drawing: 4 }, [{ image: 12, drawing: 4 }], image => image === 18);
        same([now[17], now[18], now[19]], [9, -1, -1]);
    });
    it('remplace des dessins qui repartent en arrière', () => {
        const now = empty();
        now[12] = 6;
        for (let image = 16; image < 20; image++) now[image] = image - 15;
        carryOn(scene, now, { image: 12, drawing: 6 }, [{ image: 12, drawing: 6 }], never);
        same(now.slice(12, 21), [6, 7, 8, 9, 10, 11, 12, 13, 14]);
    });
    it('des dessins à leur propre rythme ne sont pas prolongés au hasard', () => {
        const now = empty();
        [now[12], now[24]] = [2, 7];
        carryOn(scene, now, { image: 24, drawing: 7 }, [{ image: 12, drawing: 2 }, { image: 24, drawing: 7 }], never);
        same([now[11], now[18]! >= 4 && now[18]! <= 5, now[25]], [-1, true, -1]);
    });
});

describe('Corriger soi-même : une feuille en plusieurs cases', () => {
    const [sheet, ratio] = [16 / 9, 2.35];
    /** Une seule case ressemble à l'animation, à « gain » fois la feuille entière. */
    const found = async (gain: number) => {
        const image = { data: new Uint8Array(192 * 108), width: 192, height: 108 };
        const own = { a: { images: [image], starts: [0, 1 / 24] }, b: { images: [image], starts: [0, 1 / 24] }, run: {
            frame: async ({ likely }: { likely: { zoom: number; kind: string }[] }) => ({ likely: likely.map((_, at) => (at === likely.length - 1 ? gain : 1)), exact: { framing: { kind: 'crop', zoom: 1, dx: 0, dy: 0 }, value: 1 } }),
        } } as unknown as Scene;
        return framingOf(own, [0, 0], [{ image: 0, drawing: 0 }]);
    };
    it('lit la case qui ressemble nettement mieux, et seulement elle', async () => {
        same(await found(1.3), panelFramings(sheet, 192 / 108).at(-1));
        same((await found(1.05)).zoom, 1);
    });
    it('les quatre coins sont essayés', () => {
        const spots = panelFramings(sheet, ratio).map(({ dx, dy }) => `${Math.sign(dx)} ${Math.sign(dy)}`);
        for (const corner of ['-1 -1', '-1 1', '1 -1', '1 1']) same(spots.includes(corner), true, corner);
    });
});
