/** La recherche : ce que des visiteurs ont tapé, ou ouvert depuis un lien, sans rien trouver. */
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { betterSearch, buildIndex, nearNames, understand } from '../../lib/tag-index';
import { ANIMATORS, MOVES } from '../../lib/native-names';
import { same } from './tools';

const read = (name: string) => JSON.parse(readFileSync(`public/${name}.json`, 'utf8'));
const index = buildIndex({ ...read('search-index'), names: read('anime-names'), parts: read('anime-parts'), characters: read('characters') });
const tagsOf = (text: string) => understand(index, text).tags.join(' ');

describe('Recherche', () => {
    it('un personnage mène à son anime, même écrit comme en français', () => {
        for (const name of ['levi', 'Livai', 'Livaï', 'rivaille']) same(tagsOf(name), 'shingeki_no_kyojin_series', name);
        same(['floki', 'shoya', 'skypie', 'vergil'].map(tagsOf), ['vinland_saga_series', 'koe_no_katachi', 'one_piece', 'devil_may_cry_series']);
    });
    it('un titre anglais mène à son anime', () => {
        same(['Kamisama Kiss', 'diamond no ace', 'teasing master takagi-san', 'you and i are polar opposites'].map(tagsOf), ['kamisama_hajimemashita', 'ace_of_diamond', 'karakai_jouzu_no_takagi-san_series', 'seihantai_na_kimi_to_boku']);
    });
    it('les boutons de la page Clips se cherchent aussi en toutes lettres', () => {
        same(['with drawings', 'Compare with drawings', 'naruto with drawings', 'all stages'].map(tagsOf), ['with_drawings', 'with_drawings', 'naruto with_drawings', 'all_stages']);
        same(['with drawings', 'with_drawings', 'livai', 'zzzz'].map(query => betterSearch(index, query)?.tags.join(' ') ?? null), ['with_drawings', null, 'shingeki_no_kyojin_series', null]);
    });
    it('les noms japonais et chinois mènent à une étiquette qui existe', () => {
        const wrong = Object.entries({ ...ANIMATORS, ...MOVES }).filter(([text, tag]) => tagsOf(text) !== tag).map(([text, tag]) => `${text} → ${tagsOf(text) || 'rien'}, attendu ${tag}`);
        same(wrong, []);
        same(tagsOf('進撃の巨人 戦闘'), 'shingeki_no_kyojin_series fighting');
    });
    it('un mot inconnu propose les noms qui le contiennent, une fois par série', () => {
        same(nearNames(index, 'sword').slice(0, 2), ['sword_art_online_series', 'sword_of_the_stranger']);
        same(['zzzz', '-sword', 'sword fire', 'a', 'movie'].map(query => nearNames(index, query)), [[], [], [], [], []]);
    });
});
