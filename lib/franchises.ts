/**
 * Franchises confiées à un seul studio, et ce que d'autres ont fait dedans : « gundam » est de Sunrise, sauf « gundam_build_metaverse ».
 * Un clip qui porte une de ces exceptions ne reçoit jamais le studio de la franchise. Dans le doute (jeu, clip musical, publicité), c'est une exception.
 */
export const EXCEPT: Readonly<Record<string, readonly string[]>> = {
    'gundam': [
        'gundam_build_metaverse', 'gundam_build_divers_re:rise', 'gundam_build_divers_battlogue', 'gundam_build_divers_battlelogue', 'gundam_breaker', 'gundam_breaker_battlogue', 'kidou_senshi_gundam_gquuuuuux',
        'mobile_suit_gundam_(game)', 'mobile_suit_gundam_age_(game)', 'mobile_suit_gundam:senki', 'mobile_suit_gundam:_perfect_one_year_war_(ps1)', 'mobile_suit_gundam:_char\'s_counterattack_(ps1)', 'mobile_suit_gundam_u.c._engage',
        'mobile_suit_gundam_battlefield_record_avant-title', 'mobile_suit_gundam_battlefield_record_u.c._0081', 'mobile_suit_gundam_battle_operation_code_fairy', 'sd_gundam_g_generation_eternal', 'sd_gundam_world_heroes',
        'mobile_suit_gundam:_iron-blooded_orphans_urdr_hunt', 'mobile_suit_gundam:_iron-blooded_orphans_urdr_hunt:_chiisana_chousensha_no_kiseki', 'mobile_suit_gundam:_iron-blooded_orphans_wedge_of_interposition',
        'gundam_perfect_mission', 'gundam_hikaru_inochi_chronicle', 'gundam_x_young_jump_40th_anniversary', 'fate/grand_order_x_gundam', 'a_boy_with_gundam', 'all_that_gundam', 'animator_expo',
    ],
    'pokemon': [
        'poketoon', 'pokemon:_twilight_wings', 'pokemon:_hisuian_snow', 'pokemon:_paldean_winds', 'pokemon_generations', 'pokemon:_the_origin', 'arceus:_the_one_called_a_god', 'kameil_and_the_continuation_of_summer', 'evergreen',
        '1996_(mv)', 'crossroad_(mv)', 'lucky_(pokemon_mv)', 'glorious_day_(mv)', 'juvenile_(mv)', 'celestial_(mv)', 'piplup_step_(mv)', 'gotcha!', 'eve_music_videos', 'sing!_dance!_chiltaris!', 'pokédance', 'mattete_ne!_koikingu', 'pokeminutes',
        'pokemon_channel_(video_game)', 'pokemon_sleep', 'pokemon_tcg', 'pokemon_masters', 'pokemon_bdsp', 'pokemon_oras', 'pokemon_black_and_white_2', 'pokemon_world_championships_2023', 'pokemon_video_encyclopedia', 'pokemon_ecology_diary',
        'pokemon_mystery_dungeon:_explorers_of_sky-beyond_time_and_darkness', 'pokemon_mystery_dungeon:_explorers_of_time_and_darkness', 'pokemon_mystery_dungeon:_team_go-getters_out_of_the_gate!', 'pokemon_mystery_dungeon:_gates_to_infinity',
    ],
    'yu-gi-oh!': [
        'yu-gi-oh!_(1998)', 'yu-gi-oh!_the_movie_(1998)', 'yu-gi-oh!_sevens', 'yu-gi-oh!_go_rush!!', 'yu-gi-oh!_card_game_the_chronicles', 'yu-gi-oh!_master_duel', 'yu-gi-oh!_ocg_duel_monsters_tactical-try_deck_cm',
        'kazuki_takahashi_original_artwork_exhibition:_yu-gi-oh!_art_works_pv',
    ],
    'gintama': [
        'gintama°', 'gintama°:_aizome_kaori-hen', 'gintama°:_umai-mono_wa_atomawashi_ni_suru_to_yokodorisareru_kara_yappari_saki_ni_kue', 'gintama.', 'gintama.:_porori-hen', 'gintama.:_shirogane_no_tamashii-hen',
        'gintama.:_shirogane_no_tamashii-hen_-_kouhan-sen', 'gintama:_the_final', 'gintama_movie:_yoshiwara_in_flames', 'gintama:_monster_strike-hen', '3-nen_z-gumi_ginpachi-sensei',
    ],
    'ranma_1/2': ['ranma_1/2_(2024)', 'inuyasha', 'urusei_yatsura_series'],
    'mahou_shoujo_lyrical_nanoha': ['mahou_shoujo_lyrical_nanoha_vivid', 'magia_record:_mahou_shoujo_madoka_magica_gaiden_(video_game)'],
    'crayon_shinchan': ['super_shiro'],
    'hunter_x_hunter': ['hunter_x_hunter_pilot'],
    'magic_knight_rayearth': ['magic_knight_rayearth_(2026)'],
    'digimon_adventure_02': ['digimon_adventure_02:_the_beginning'],
};

/** Ce clip vient-il d'une partie de la franchise faite ailleurs ? */
export const isException = (anime: string, tags: ReadonlySet<string>): boolean => Object.hasOwn(EXCEPT, anime) && EXCEPT[anime]!.some(tag => tags.has(tag));
