/** Quel dessin va avec quelle image : la règle qui conduit les deux vidéos. */
import { describe, it } from 'node:test';
import { applyFixes, commonRange, hasExtra, joinPieces, paceTo, placeAnywhere, placeFor, replacePart, type Piece } from '../../lib/pieces';
import { drawingStage, groupSteps, stepsOf } from '../../lib/stage';
import type { ClipVersion } from '../../app/type/sakugabooru';
import { same } from './tools';

const round = (value: number) => Math.round(value * 1000) / 1000;

describe('Comparateur : quel dessin pour quelle image', () => {
    // Un plan, un passage sans dessin, puis un autre plan plus loin dans les dessins.
    const pieces: Piece[] = [{ from: 1, to: 3, offset: 0.5 }, { from: 5, to: 8, offset: -1 }];
    it('dans un plan, le décalage de ce plan', () => {
        same(round(placeFor(pieces, 2).time), 2.5);
        same(round(placeFor(pieces, 6).time), 5);
        same(placeFor(pieces, 2).held, false);
    });
    it('sans dessin, le dernier reste affiché et attend le plan suivant', () => {
        const place = placeFor(pieces, 4);
        same([place.held, place.rate, place.gap], [true, 0, 2]);
        same(place.time < 3.5 && place.time > 3.45, true, 'dernière image du plan, pas celle d\'après');
        same(hasExtra(pieces), true);
    });
    it('un dessin peut durer plus longtemps que son image', () => {
        same(round(placeFor([{ from: 0, to: 4, offset: 1, rate: 0.5 }], 2).time), 2);
    });
    it('jamais au-delà d\'une image parasite', () => {
        same(placeFor([{ from: 0, to: 4, offset: 0, latest: 3 }], 3.9).time, 3);
        same(placeFor([{ from: 0, to: 4, offset: 0, earliest: 0.5 }], 0).time, 0.5);
    });
    it('le début et la fin communs', () => {
        same(commonRange([{ from: 0, to: 100, offset: -2 }], 10, 5), { from: 2, to: 7 });
        same(placeAnywhere([{ from: 2, to: 100, offset: -2 }], 9, 5).held, true, 'après le dernier dessin');
        same(placeAnywhere([{ from: 2, to: 100, offset: -2 }], 1, 5).held, true, 'avant le premier');
    });
    it('deux morceaux d\'un même calage n\'en font qu\'un', () => {
        same(joinPieces([{ from: 0, to: 2, offset: 0 }, { from: 2.1, to: 4, offset: 0.001 }]).length, 1);
        same(joinPieces([{ from: 0, to: 2, offset: 0 }, { from: 3, to: 4, offset: 2 }]).length, 2);
    });
    it('en lecture, la deuxième vidéo rattrape son retard et ralentit si elle est en avance', () => {
        const one: Piece[] = [{ from: 0, to: 100, offset: 0 }];
        same(paceTo(one, 5, 5, 1), 1, 'à l\'heure');
        same(paceTo(one, 5, 4.98, 1) > 1, true, 'en retard');
        same(paceTo(one, 5, 5.02, 1) < 1, true, 'en avance');
        same(paceTo(one, 5, 5, 0.5), 0.5, 'au ralenti');
    });
    it('une image corrigée montre le dessin choisi, un autre plan ne bouge pas', () => {
        const fixed = applyFixes(pieces, [{ time: 2, other: 2.25 }])!;
        same(round(placeFor(fixed, 2).time), 2.25);
        same(round(placeFor(fixed, 6).time), 5);
    });
    it('un passage remplacé ne change rien autour', () => {
        const next = replacePart([{ from: 0, to: 10, offset: 0 }], { from: 4, to: 6 }, [{ from: 4, to: 6, offset: 3 }]);
        same([3, 5, 7].map(time => round(placeFor(next, time).time)), [3, 8, 7]);
    });
});

describe('Étapes d\'un plan', () => {
    it('le nom de chaque dessin', () => {
        same(drawingStage(['genga', 'production_materials', 'layout']), 'Key animation');
        same(drawingStage(['shiage', 'production_materials']), 'Color');
        same(drawingStage(['shiage', 'douga']), 'In-betweens');
        same(drawingStage(['effects', 'fighting']), null);
    });
    it('un fichier à deux étiquettes prend l\'étape que les autres n\'ont pas', () => {
        const steps = stepsOf([{ id: 1, tags: ['layout', 'genga'] }, { id: 2, tags: ['genga'] }]);
        same([steps.get(1), steps.get(2)], ['layout', 'key']);
    });
    it('dans l\'ordre du travail, et seulement à partir de trois', () => {
        const file = (id: number, step: string) => ({ id, step }) as unknown as ClipVersion;
        same(groupSteps([file(1, 'finished'), file(2, 'key'), file(3, 'storyboard')]).map(({ step }) => step), ['storyboard', 'key', 'finished']);
        same(groupSteps([file(1, 'finished'), file(2, 'key')]), []);
    });
});
