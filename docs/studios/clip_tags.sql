-- Studios des 300 anime qui ont le plus de clips. À lancer seulement après relecture de a-relire.md.
-- 704 lignes, 82 studios. Studio Ghibli n'y est pas, il est déjà fait.
-- Une ligne vaut pour tous les clips de l'anime (« dororo ») ou d'une saison (« shingeki_no_kyojin season:2 »).
-- Relancer le fichier n'ajoute rien en double. Une étiquette déjà acceptée ou refusée dans /admin n'est pas changée.
-- Pour tout annuler : DELETE FROM clip_tags WHERE kind = 'studio' AND status = 'accepted' AND decided_at = 1798655302;

-- Sunrise
INSERT INTO clip_tags (clip, tag, kind, status, user_id, series, title, image, created_at, decided_at)
SELECT v.column1, 'sunrise', 'studio', 'accepted', NULL, v.column2, v.column3, v.column4, 1798655302, 1798655302 FROM (VALUES
    (287633, 'battle_spirits_shounen_gekiha_dan', 'Battle Spirits Shounen Gekiha Dan', '/api/frame/22eee52c4ff1eafb1dbfdc33be77e181.mp4'),
    (43445, 'battle_spirits_shounen_toppa_bashin', 'Battle Spirits Shounen Toppa Bashin', '/api/frame/4f491d25a35be5b98674e6926ff28bf2.mp4'),
    (128235, 'battle_spirits_sword_eyes', 'Battle Spirits Sword Eyes', '/api/frame/9e2d03ab3de09e2ddc96c95a99f5f5ab.mp4'),
    (20268, 'brave_command_dagwon', 'Brave Command Dagwon', '/api/frame/a5e6f600980ef36fa427d8b724531a08.mp4'),
    (207664, 'brave_exkaiser', 'Brave Exkaiser', '/api/frame/0d763e68964430d6f35e675ad3558ee3.mp4'),
    (285804, 'brave_police_j-decker', 'Brave Police J-Decker', '/api/frame/a2ed1513969ce1518a49462bbc4e15ba.mp4'),
    (71015, 'city_hunter', 'City Hunter', '/api/frame/55ea5c04bf46c33ceefce30bb93a6194.mp4'),
    (180935, 'city_hunter_2', 'City Hunter 2', '/api/frame/c380f06e0b42a6a4b4c2539d3f174227.mp4'),
    (180904, 'city_hunter_3', 'City Hunter 3', '/api/frame/cbee344e8733a99f45cc5f5827693ef9.mp4'),
    (273807, 'city_hunter:_ai_to_shukumei_no_magnum', 'City Hunter: Ai To Shukumei No Magnum', '/api/frame/712dfb03c728a0067fead25c5bd5641f.mp4'),
    (295723, 'city_hunter:_shinjuku_private_eyes', 'City Hunter: Shinjuku Private Eyes', '/api/frame/7e265a59eb1e6bf63a7fd042e5fe4bc6.mp4'),
    (238272, 'code_geass', 'Code Geass', '/api/frame/4870ad05b29f8afa907db35d1ac722f8.mp4'),
    (185862, 'cowboy_bebop', 'Cowboy Bebop', '/api/frame/c8b02074078cf701826c1fd5091df197.mp4'),
    (232676, 'dirty_pair', 'Dirty Pair', '/api/frame/9d1fdc72b6bca3ea9646123f7fea0047.mp4'),
    (256962, 'future_gpx_cyber_formula', 'Future Gpx Cyber Formula', '/api/frame/9827db5e7ec3e764d9a89cffc45ed783.mp4'),
    (269526, 'future_gpx_cyber_formula_double_one', 'Future Gpx Cyber Formula Double One', '/api/frame/3554da4516427af994c59019863d522e.mp4'),
    (36501, 'future_gpx_cyber_formula_saga', 'Future Gpx Cyber Formula Saga', '/api/frame/d22345f7fa0287401f0c28b95b9de934.mp4'),
    (135405, 'future_gpx_cyber_formula_sin', 'Future Gpx Cyber Formula Sin', '/api/frame/243c308aa536d06972fccaf64a36ae96.mp4'),
    (134679, 'future_gpx_cyber_formula_zero', 'Future Gpx Cyber Formula Zero', '/api/frame/314294b786c02158adccb513b7bc8914.mp4'),
    (244015, 'genjitsu_no_yohane:_sunshine_in_the_mirror', 'Genjitsu No Yohane: Sunshine In The Mirror', '/api/frame/a8dca6f8a51d8eb5ba2ac33bb3a3e7f1.mp4'),
    (249106, 'gintama_(2006)', 'Gintama (2006)', '/api/frame/9d8ed25bb6ec35a63fb8f6443c104c69.mp4'),
    (187327, 'gintama_kanketsu_hen:_yorozuya_yo_eien_nare', 'Gintama Kanketsu Hen: Yorozuya Yo Eien Nare', '/api/frame/d4b6c5d20bcb71fb6f82d700efc05ee2.mp4'),
    (184041, 'gintama_movie_1:_shinyaku_benizakura-hen', 'Gintama Movie 1: Shinyaku Benizakura-Hen', '/api/frame/3f0b849c58f0656b3166796f92c1d8da.mp4'),
    (185017, 'gintama''', 'Gintama''', '/api/frame/cb88afdbd087eb8980b83a040373a7b2.mp4'),
    (186984, 'gintama'':_enchousen', 'Gintama'': Enchousen', '/api/frame/3c35d020ade7e8eec6a8431dc86b28e4.mp4'),
    (261567, 'gundam_build_divers', 'Gundam Build Divers', '/api/frame/87c0e23f65d0c38e40eea95762326df5.mp4'),
    (7482, 'gundam_build_fighters_series', 'Gundam Build Fighters Series', '/api/frame/3d06df95762731703c5e6bf98b763ca9.webm'),
    (215856, 'gundam_g_no_reconguista', 'Gundam G No Reconguista', '/api/frame/7b8de48779fa1a15b85a13a229b994da.mp4'),
    (190948, 'inuyasha', 'Inuyasha', '/api/frame/773ef6ae2ee515085772803ca96474f6.mp4'),
    (220096, 'keroro_gunsou', 'Keroro Gunsou', '/api/frame/fc64a70ccd0c22616a36a2555678b66a.mp4'),
    (318337, 'keroro_gunsou_movie_2:_shinkai_no_princess_de_arimasu', 'Keroro Movie 2: Shinkai No Princess De Arimasu', '/api/frame/1c84ba75170447cf326e658997819243.mp4'),
    (318792, 'keroro_gunsou_movie_3:_tenkuu_daikessen_de_arimasu!', 'Keroro Movie 3: Tenkuu Daikessen De Arimasu!', '/api/frame/6d245e8df56e41b3815d5350f55e40ed.mp4'),
    (319082, 'keroro_gunsou_movie_4:_gekishin_dragon_warriors_de_arimasu!', 'Keroro Movie 4: Gekishin Dragon Warriors De Arimasu!', '/api/frame/c37085871eef3bd604a82c6f3ed441e6.mp4'),
    (310996, 'keroro_gunsou_movie_5:_tanjou!_kyuukyoku_keroro_kiseki_no_jikuu-jima_de_arimasu!!', 'Keroro Movie 5: Tanjou! Kyuukyoku Keroro Kiseki No Jikuu-Jima De Arimasu!!', '/api/frame/b2824d275bf4a277351ba4e9bc39e34f.mp4'),
    (144665, 'lord_of_lords_ryu_knight', 'Lord Of Lords Ryu Knight', '/api/frame/94b013b4155ec8f1c569db979ed5ddfb.mp4'),
    (236473, 'love_live!', 'Love Live!', '/api/frame/22d4c3aa4ae8a0e9b492b95573dde618.mp4'),
    (244595, 'love_live!_movie', 'Love Live! Movie', '/api/frame/295e95a1f138d8b4349ee0eb8e50c3fd.mp4'),
    (184913, 'love_live!_nijigasaki_high_school_idol_club', 'Love Live! Nijigasaki', '/api/frame/a02984cefcda68b6e53a1e055323ee54.mp4'),
    (167962, 'love_live!_season_2', 'Love Live! Season 2', '/api/frame/3980ed9b05878fce934393c991c01585.mp4'),
    (124736, 'love_live!_sunshine!!', 'Love Live! Sunshine!!', '/api/frame/827981e743e605e6628d28677a956f52.mp4'),
    (253250, 'love_live!_sunshine!!_2nd_season', 'Love Live! Sunshine!! 2nd Season', '/api/frame/e1bac9bfe5878fab7c2ad799c062211d.mp4'),
    (125124, 'love_live!_sunshine!!_over_the_rainbow', 'Love Live! Sunshine!! Over The Rainbow', '/api/frame/a8f6f96350b3968fe959a82cbff3a342.mp4'),
    (166390, 'love_live!_superstar!!', 'Love Live! Superstar!!', '/api/frame/4307c0dd97df58404f8ad2b280fc625d.mp4'),
    (222588, 'mai_hime', 'Mai Hime', '/api/frame/2d0711f96f3d04bfd569630482f7a3f0.mp4'),
    (250052, 'mai_otome', 'Mai Otome', '/api/frame/56f0c092e90146779b7209fde6c1b4ff.mp4'),
    (7953, 'mobile_police_patlabor_on_television', 'Patlabor On Television', '/api/frame/ee53614ddc1f711d09abacaf4d6a891c.mp4'),
    (217308, 'mobile_police_patlabor_the_new_files', 'Patlabor The New Files', '/api/frame/21b5577f28c578950bcd420cca5b645f.mp4'),
    (43596, 'mobile_suit_gundam', 'Mobile Suit Gundam', '/api/frame/dd41096e52268d7b52f6b909ceb38f07.mp4'),
    (267518, 'mobile_suit_gundam_00', 'Gundam 00', '/api/frame/f8c27232f642be771581d669e9037abe.mp4'),
    (268077, 'mobile_suit_gundam_age', 'Gundam Age', '/api/frame/ab16237c463547d4f4303e94cba1c7ce.mp4'),
    (158611, 'mobile_suit_gundam_hathaway_series', 'Gundam Hathaway Series', '/api/frame/cce792fa86c26d9ce0de01f5837cb59c.mp4'),
    (153139, 'mobile_suit_gundam_seed', 'Gundam Seed', '/api/frame/6d7c37f86fca1f87b67849707d12c561.mp4'),
    (40596, 'mobile_suit_gundam_seed_destiny', 'Gundam Seed Destiny', '/api/frame/68436095bcfe4df3694498159bb68b27.mp4'),
    (251153, 'mobile_suit_gundam_unicorn', 'Gundam Unicorn', '/api/frame/837fbdf14a95770ca9678332647f7526.mp4'),
    (270392, 'mobile_suit_gundam:_iron-blooded_orphans', 'Gundam: Iron-Blooded Orphans', '/api/frame/6a38ae932f8ea90a1907520c50985ae6.mp4'),
    (214177, 'mobile_suit_gundam:_the_witch_from_mercury', 'Gundam: The Witch From Mercury', '/api/frame/56faa0160f7d4a54dd5a04932685aec7.mp4'),
    (319347, 'mobile_suit_victory_gundam', 'Mobile Suit Victory Gundam', '/api/frame/4cc6b58d0e472882f82e919a18f62929.mp4'),
    (118274, 'mobile_suit_zeta_gundam', 'Mobile Suit Zeta Gundam', '/api/frame/0c84df5e35cdee33a57709d754a23de4.mp4'),
    (66111, 'ougon_yuusha_goldran', 'Ougon Yuusha Goldran', '/api/frame/68023b2710012408829ed538d08c7f17.mp4'),
    (110878, 'overman_king_gainer', 'Overman King Gainer', '/api/frame/f3477feeaf2f72d8efd7e140f3317b68.mp4'),
    (279376, 'saikyou_ginga_ultimate_zero_battle_spirits', 'Saikyou Ginga Ultimate Zero Battle Spirits', '/api/frame/8b0515653c47ee4eb57016c4d90462ea.mp4'),
    (303783, 'scryed', 'Scryed', '/api/frame/da31190a306136cba0a6d5345a78e0ea.mp4'),
    (175505, 'tales_of_the_abyss', 'Tales Of The Abyss', '/api/frame/5e6c24bf84c3977f225fedc2d5eae094.mp4'),
    (252297, 'the_brave_express_might_gaine', 'The Brave Express Might Gaine', '/api/frame/0773aa9f0a737db46ecf2b0af1747db0.mp4'),
    (62858, 'the_brave_fighter_of_legend_da-garn', 'The Brave Fighter Of Legend Da-Garn', '/api/frame/7cb5b2f0b9e0a17d06ee92160104bb8c.mp4'),
    (8671, 'the_brave_fighter_of_sun_fighbird', 'The Brave Fighter Of Sun Fighbird', '/api/frame/33c662c6e6794fa410237da35b5a709d.webm'),
    (19776, 'the_king_of_braves_gaogaigar', 'The King Of Braves Gaogaigar', '/api/frame/822472b0d8e193d4273c87040c7e33b6.mp4'),
    (190842, 'the_vision_of_escaflowne', 'The Vision Of Escaflowne', '/api/frame/39a48878660da043b29c69c92dd793ac.mp4'),
    (315000, 'turn_a_gundam', 'Turn A Gundam', '/api/frame/800983eaac6a5d9f614ccaa7d4b8a921.mp4')
) AS v WHERE NOT EXISTS (SELECT 1 FROM clip_tags c WHERE c.kind = 'studio' AND c.status = 'accepted' AND c.tag = 'sunrise' AND c.series = v.column2)
ON CONFLICT (clip, tag) DO UPDATE SET kind = 'studio', status = 'accepted', series = excluded.series, decided_at = excluded.decided_at WHERE clip_tags.status = 'waiting';

-- Toei Animation
INSERT INTO clip_tags (clip, tag, kind, status, user_id, series, title, image, created_at, decided_at)
SELECT v.column1, 'toei_animation', 'studio', 'accepted', NULL, v.column2, v.column3, v.column4, 1798655302, 1798655302 FROM (VALUES
    (76243, 'bishoujo_senshi_sailor_moon', 'Sailor Moon', '/api/frame/fdbbdd5433e8a6c53dfb8195c309ab5d.mp4'),
    (241211, 'cutey_honey', 'Cutey Honey', '/api/frame/4bfe1d2444db57bf6ff2a8a6fd1896cb.mp4'),
    (221405, 'cutey_honey_flash', 'Cutey Honey Flash', '/api/frame/12f32951678efded7c39c370e0d0859a.mp4'),
    (270884, 'cyborg_009_(1968)', 'Cyborg 009 (1968)', '/api/frame/6da42fc3923816af537769d9926a1ebe.mp4'),
    (18050, 'devilman_(1972)', 'Devilman (1972)', '/api/frame/6372edf09881bd7a7e925cdd06061075.mp4'),
    (272215, 'digimon_adventure', 'Digimon Adventure', '/api/frame/20c0bf35943af6382e61fe398a9c3677.mp4'),
    (209454, 'digimon_adventure_(2020)', 'Digimon Adventure (2020)', '/api/frame/e70d211935f55c13f3d5277e050ac291.mp4'),
    (30998, 'digimon_adventure_tri.', 'Digimon Adventure Tri.', '/api/frame/d94bf4eeecd8db1c9494a3e28219e886.mp4'),
    (292693, 'digimon_beatbreak', 'Digimon Beatbreak', '/api/frame/1c2c0da1a495780fcd7850dc5140f31f.mp4'),
    (223121, 'digimon_ghost_game', 'Digimon Ghost Game', '/api/frame/b6395fe5cb21897f704ea4487e330251.mp4'),
    (114364, 'digimon_tamers', 'Digimon Tamers', '/api/frame/e3a76277e1ff5aea82b787165dfa1c65.mp4'),
    (35658, 'digimon_universe:_appli_monsters', 'Digimon Universe: Appli Monsters', '/api/frame/6d6a0c4b569054e0744d9a561ea8f007.mp4'),
    (323866, 'digimon_xros_wars', 'Digimon Xros Wars', '/api/frame/a044fc3861536cf6b3b23d8ba1840b3e.mp4'),
    (31295, 'dragon_ball', 'Dragon Ball', '/api/frame/6341a7724790262177bccc59426588cd.mp4'),
    (275566, 'dragon_ball_daima', 'Dragon Ball Daima', '/api/frame/9dc4e5a3bf0f992c4f56722a67310c6b.mp4'),
    (81434, 'dragon_ball_gt', 'Dragon Ball Gt', '/api/frame/9201b603a7621936bb3987849cfd2d29.mp4'),
    (289251, 'dragon_ball_super_series', 'Dragon Ball Super Series', '/api/frame/8327efec3ef597a03dcebc3ea5133277.mp4'),
    (103813, 'dragon_ball_z', 'Dragon Ball Z', '/api/frame/477d7daa689ff25423d9d9d4dda78327.mp4'),
    (153871, 'dragon_quest:dai_no_daibouken', 'Dragon Quest: Dai', '/api/frame/ee4a83e60a7205ac22ae5cd588b8660f.mp4'),
    (246268, 'galaxy_express_999_(1979)', 'Galaxy Express 999 (1979)', '/api/frame/2fa7c89901caa5fb33e843431420f4de.mp4'),
    (24549, 'galaxy_express_999_eternal_fantasy', 'Galaxy Express 999 Eternal Fantasy', '/api/frame/55124608e67f05a3b47c9f51ffd68ae9.mp4'),
    (255097, 'gegege_no_kitaro', 'Gegege No Kitaro', '/api/frame/4f4ab35d932fca8afffe5cda409c6449.mp4'),
    (154052, 'getter_robo', 'Getter Robo', '/api/frame/ee2f3009a22775742f437f985b1d7a07.mp4'),
    (229428, 'getter_robo_g', 'Getter Robo G', '/api/frame/6df76ef28fc468e5e1fe287a89f18bb3.mp4'),
    (162731, 'getter_robo_go', 'Getter Robo Go', '/api/frame/8efa716279f205711b9faf26ac1237b4.mp4'),
    (157556, 'great_mazinger', 'Great Mazinger', '/api/frame/0fb9f7e47223678819e13638ab0d5322.mp4'),
    (239302, 'kyousougiga', 'Kyousougiga', '/api/frame/477ebafcbb3cef3f0a0d923455308821.mp4'),
    (151371, 'majo_minarai_o_sagashite', 'Majo Minarai O Sagashite', '/api/frame/9a82df6aa3055ec8b88133d76ca65e04.mp4'),
    (151910, 'mazinger_z', 'Mazinger Z', '/api/frame/c1694ae4af19a59c0f36fab4c43baf1a.mp4'),
    (126815, 'motto!_ojamajo_doremi', 'Motto! Ojamajo Doremi', '/api/frame/4c0233ad9a7722335fe649bbd1b2ffcb.mp4'),
    (8080, 'new_cutey_honey', 'New Cutey Honey', '/api/frame/9ec47d681a898fbc30668b9469aa2aec.mp4'),
    (235671, 'ojamajo_doremi', 'Ojamajo Doremi', '/api/frame/cead8fe1bf27d9b0ea48892a9e2b0ccf.mp4'),
    (252709, 'ojamajo_doremi_1620', 'Ojamajo Doremi 1620', '/api/frame/9d6058010e752b14c481f09d6b30687a.mp4'),
    (216507, 'ojamajo_doremi_dokkaan!', 'Ojamajo Doremi Dokkaan!', '/api/frame/15cf69bed077b4d6a075afb1e3d73221.mp4'),
    (114441, 'ojamajo_doremi_naisho', 'Ojamajo Doremi Naisho', '/api/frame/81609c3bdc1f089f9f76d900ac4b72d8.mp4'),
    (273137, 'ojamajo_doremi_sharp', 'Ojamajo Doremi Sharp', '/api/frame/a44dec1079fbfcfd4eefce4412e8dc56.mp4'),
    (217484, 'one_piece season:1', 'One Piece Season 1', '/api/frame/08c15ccfb45da4643beb326e964bb2cc.mp4'),
    (265409, 'one_piece_3d2y', 'One Piece 3d2y', '/api/frame/8d145187d565a2bac53aca4b9bae5d7b.mp4'),
    (208980, 'one_piece_film_red', 'One Piece Film Red', '/api/frame/1ca23a2f3add1deee4bdfe8d196552f6.mp4'),
    (300167, 'one_piece_film:_gold', 'One Piece Film: Gold', '/api/frame/5d4bd3b73a7167378c1bd5005b71377f.mp4'),
    (21394, 'one_piece_film:_strong_world', 'One Piece Film: Strong World', '/api/frame/e99b4114d5724cf217c0e71f36532f27.mp4'),
    (271811, 'one_piece_film:_z', 'One Piece Film: Z', '/api/frame/54e368db1c9093e617194b55fe2a13e6.mp4'),
    (180818, 'one_piece:_baron_omatsuri_and_the_secret_island', 'One Piece: Baron Omatsuri And The Secret Island', '/api/frame/cfdd6fb894ddaf935ae1798e0fede0fa.mp4'),
    (218433, 'one_piece:_clockwork_island_adventure', 'One Piece: Clockwork Island Adventure', '/api/frame/207b9818426b5309e434f268acb831da.mp4'),
    (75596, 'one_piece:_dead_end_adventure', 'One Piece: Dead End Adventure', '/api/frame/40ac35dca034385aa0d34fc6de2cffee.mp4'),
    (302080, 'one_piece:_episode_of_chopper_+_fuyu_ni_saku_kiseki_no_sakura', 'One Piece: Episode Of Chopper + Fuyu Ni Saku Kiseki No Sakura', '/api/frame/187e35ffc29c9dd9605e36164289d2d7.mp4'),
    (38057, 'one_piece:_episode_of_east_blue', 'One Piece: Episode Of East Blue', '/api/frame/fad6ac01d4bd1cfd861ec2bb1b241d52.mp4'),
    (310527, 'one_piece:_stampede', 'One Piece: Stampede', '/api/frame/6241fcab5e155683a07108247ca2d05a.mp4'),
    (222371, 'precure', 'Precure', '/api/frame/8e58a667fce0639158eaf27f46e4ad52.mp4'),
    (11849, 'saint_seiya_(1986)', 'Saint Seiya (1986)', '/api/frame/6eb1f269cd7a32799c1010ae54fff4ff.webm'),
    (50036, 'saint_seiya_hades_sanctuary_chapter', 'Saint Seiya Hades Sanctuary Chapter', '/api/frame/5eed5e53b55e42897657c093fca694de.mp4'),
    (204548, 'saint_seiya_omega', 'Saint Seiya Omega', '/api/frame/fce73a1ac90ba3aa30b7679574625847.mp4'),
    (259288, 'sayonara_galaxy_express_999', 'Sayonara Galaxy Express 999', '/api/frame/3db8b58d645d523551c6d36777e0b7c7.mp4'),
    (294213, 'super_dragon_ball_heroes', 'Super Dragon Ball Heroes', '/api/frame/e7f2483ee29e080ea4796c2a041321a3.mp4'),
    (263414, 'tiger_mask', 'Tiger Mask', '/api/frame/d0f176e0a95f4ea8037ca623ac39c43d.mp4'),
    (35711, 'tiger_mask_w', 'Tiger Mask W', '/api/frame/478159d726e792f5bbc57bc3027eba65.mp4'),
    (117677, 'world_trigger', 'World Trigger', '/api/frame/942a8d1f719196e598a2360409a31bc0.mp4'),
    (203483, 'world_trigger_second_season', 'World Trigger Second Season', '/api/frame/db9473ac2b5b365f8e870a75d50e1a79.mp4'),
    (302863, 'world_trigger_third_season', 'World Trigger Third Season', '/api/frame/7f44be243dbb490e808ea8bb04f05ffe.mp4')
) AS v WHERE NOT EXISTS (SELECT 1 FROM clip_tags c WHERE c.kind = 'studio' AND c.status = 'accepted' AND c.tag = 'toei_animation' AND c.series = v.column2)
ON CONFLICT (clip, tag) DO UPDATE SET kind = 'studio', status = 'accepted', series = excluded.series, decided_at = excluded.decided_at WHERE clip_tags.status = 'waiting';

-- A-1 Pictures
INSERT INTO clip_tags (clip, tag, kind, status, user_id, series, title, image, created_at, decided_at)
SELECT v.column1, 'a-1_pictures', 'studio', 'accepted', NULL, v.column2, v.column3, v.column4, 1798655302, 1798655302 FROM (VALUES
    (168424, 'ao_no_exorcist', 'Ao No Exorcist', '/api/frame/8456bbacd83238ee14b1d2d0bbbea087.mp4'),
    (179074, 'ao_no_exorcist_the_movie', 'Ao No Exorcist The Movie', '/api/frame/55821d46989055246623b8c4f72d295b.mp4'),
    (175306, 'ao_no_exorcist:_kyoto_fujouou-hen', 'Ao No Exorcist: Kyoto Fujouou-Hen', '/api/frame/f3608d5bb7229ccabcfd3f4234a2fec4.mp4'),
    (317363, 'eromanga_sensei', 'Eromanga Sensei', '/api/frame/7a0f88d3096a2f461a7fe90cc632e205.mp4'),
    (153034, 'fairy_tail_the_movie_houou_no_miko', 'Fairy Tail The Movie Houou No Miko', '/api/frame/96cd6be4d34f63ec9a1ccd4bc1ba6aff.mp4'),
    (220609, 'fairy_tail:_dragon_cry', 'Fairy Tail: Dragon Cry', '/api/frame/226c765c5d2e12fcad062d39808a891b.mp4'),
    (190092, 'fate/apocrypha', 'Fate/Apocrypha', '/api/frame/55ec156f48c2a63ba314230ba50c8a3e.mp4'),
    (299554, 'fate/strange_fake', 'Fate/Strange Fake', '/api/frame/5c40b84ba498dff4aca1b6d443dd4797.mp4'),
    (237104, 'kaguya-sama:_love_is_war', 'Kaguya-Sama: Love Is War', '/api/frame/99291581605ff54025b58ebdd76c9913.mp4'),
    (224284, 'kaguya-sama:_love_is_war_-_the_first_kiss_that_never_ends', 'Kaguya-sama - The First Kiss That Never Ends', '/api/frame/b56b0940587739f1dd67d7ff5a2da8be.mp4'),
    (120672, 'kaguya-sama:_love_is_war_season_2', 'Kaguya-sama Season 2', '/api/frame/54da931be2a564f30f6eb12924ee18b7.mp4'),
    (202664, 'kaguya-sama:_love_is_war_season_3', 'Kaguya-sama Season 3', '/api/frame/1f532f4bdbd08199fc94aea96f169a69.mp4'),
    (212875, 'magi_kingdom_of_magic', 'Magi Kingdom Of Magic', '/api/frame/4ab66d6e97f100b1ac2bb428143829d6.mp4'),
    (316932, 'magi_the_labyrinth_of_magic', 'Magi The Labyrinth Of Magic', '/api/frame/533e3b4694e0e5c33d8b451f7bbf94fb.mp4'),
    (177880, 'mahou_shoujo_lyrical_nanoha_vivid', 'Nanoha Vivid', '/api/frame/d6ee032ab5534a1ead7fca1877606588.mp4'),
    (200161, 'nanatsu_no_taizai', 'Nanatsu No Taizai', '/api/frame/169d4fce9f688adfa8671df62b574c98.mp4'),
    (222713, 'nanatsu_no_taizai_movie:_tenkuu_no_torawarebito', 'Nanatsu No Taizai Movie: Tenkuu No Torawarebito', '/api/frame/49e4ec45c3687ce07112e453f4d6dccd.mp4'),
    (201668, 'nanatsu_no_taizai_seisen_no_shirushi', 'Nanatsu No Taizai Seisen No Shirushi', '/api/frame/564298756ca39233963a460457ceadbc.mp4'),
    (200177, 'nanatsu_no_taizai:_imashime_no_fukkatsu', 'Nanatsu No Taizai: Imashime No Fukkatsu', '/api/frame/777deb6d8247aa65dc91f44d2ab490ae.mp4'),
    (86363, 'occultic;nine', 'Occultic;nine', '/api/frame/6a510dba0c5a97045cc945c109736de1.mp4'),
    (248851, 'persona_3_the_movie:_#2_midsummer_knight''s_dream', 'Persona 3 The Movie: #2 Midsummer Knight''s Dream', '/api/frame/fdb27686fee0304def9513f29a572ebd.mp4'),
    (249351, 'persona_3_the_movie:_#3_falling_down', 'Persona 3 The Movie: #3 Falling Down', '/api/frame/45c2e780a5e9d809569a9276f5ad5cd0.mp4'),
    (112942, 'persona_3_the_movie:_#4_winter_of_rebirth', 'Persona 3 The Movie: #4 Winter Of Rebirth', '/api/frame/5291fec04fabb01b716686177f886c0e.mp4'),
    (247698, 'persona_4:_the_golden_animation', 'Persona 4: The Golden Animation', '/api/frame/faf635809f6728e7750d8a9192331c49.mp4'),
    (208879, 'shigatsu_wa_kimi_no_uso', 'Shigatsu Wa Kimi No Uso', '/api/frame/08da02722552ba25062f06752a6fa0c0.mp4'),
    (253350, 'solo_leveling', 'Solo Leveling', '/api/frame/0e31816ba71f3ef829e25ed56d6555cf.mp4'),
    (196088, 'sword_art_online', 'Sword Art Online', '/api/frame/c2cb30ab30f4363235a6144af07f4a15.mp4'),
    (135847, 'sword_art_online_alicization_series', 'Sword Art Online Alicization Series', '/api/frame/11ed375d6b7f2a7fb37e231029efda87.mp4'),
    (301029, 'sword_art_online_alternative:_gun_gale_online_ii', 'SAO: Gun Gale Online II', '/api/frame/4dcf9413c257b0809e9a4197f2ef6ecc.mp4'),
    (157431, 'sword_art_online_ii', 'Sword Art Online II', '/api/frame/5d29ce706271a317759b5ae25be42d94.mp4'),
    (198536, 'sword_art_online:_ordinal_scale', 'Sword Art Online: Ordinal Scale', '/api/frame/8b98fc2b14f0abe99b2ef7fbdde44e90.mp4'),
    (196908, 'sword_art_online:_progressive', 'Sword Art Online: Progressive', '/api/frame/75911da78ab42de9c7b7127d530a5cdd.mp4'),
    (204318, 'tetsuwan_birdy_decode', 'Tetsuwan Birdy Decode', '/api/frame/f612618788bcdb2b53492d375c0498c8.mp4'),
    (203173, 'tetsuwan_birdy_decode_2', 'Tetsuwan Birdy Decode 2', '/api/frame/1eb582fac49948e5da73635c7b6cdcb5.mp4'),
    (204324, 'tetsuwan_birdy_decode:_the_cipher', 'Tetsuwan Birdy Decode: The Cipher', '/api/frame/f4a303422a9ddb2aee3227de4fc96537.mp4'),
    (219741, 'the_idolmaster', 'The Idolmaster', '/api/frame/109c0ec044e528182793efbea39ce41c.mp4'),
    (219044, 'the_idolmaster_cinderella_girls', 'Cinderella Girls', '/api/frame/ffaad3569cceedaf649c18c70d1e6b87.mp4'),
    (218112, 'the_idolmaster_kagayaki_no_mukougawa_e!', 'The Idolmaster Kagayaki No Mukougawa E!', '/api/frame/0ae99f8f6f9276e372a6d87ae1a08630.mp4'),
    (218806, 'the_idolmaster_shiny_festa', 'The Idolmaster Shiny Festa', '/api/frame/b4f6b3fba599a570cdfce4b0d37fed4b.mp4'),
    (42944, 'the_idolmaster_sidem', 'The Idolmaster Sidem', '/api/frame/6ede781c955db3b0c9aee9314a1f834b.mp4'),
    (239390, 'working!!', 'Working!!', '/api/frame/545d4311d1543e4212de0c8a9413312d.mp4'),
    (239894, 'working!!!', 'Working!!!', '/api/frame/d3d9ef6470a8b1ea6a78b3ebfdca2192.mp4'),
    (239886, 'working''!!', 'Working''!!', '/api/frame/319aaa772a29c93c8ad042f762109306.mp4')
) AS v WHERE NOT EXISTS (SELECT 1 FROM clip_tags c WHERE c.kind = 'studio' AND c.status = 'accepted' AND c.tag = 'a-1_pictures' AND c.series = v.column2)
ON CONFLICT (clip, tag) DO UPDATE SET kind = 'studio', status = 'accepted', series = excluded.series, decided_at = excluded.decided_at WHERE clip_tags.status = 'waiting';

-- Production I.G
INSERT INTO clip_tags (clip, tag, kind, status, user_id, series, title, image, created_at, decided_at)
SELECT v.column1, 'production_i.g', 'studio', 'accepted', NULL, v.column2, v.column3, v.column4, 1798655302, 1798655302 FROM (VALUES
    (245662, 'a_letter_to_momo', 'A Letter To Momo', '/api/frame/32d0473d41a29ed4a67b013819d451f1.mp4'),
    (201686, 'blood-c', 'Blood-C', '/api/frame/941f10f83a9611cefab271ad0805b43d.mp4'),
    (226190, 'blood-c_the_last_dark', 'Blood-C The Last Dark', '/api/frame/f5fb5996bbb18821dc31a93194628843.mp4'),
    (195620, 'blood:_the_last_vampire', 'Blood: The Last Vampire', '/api/frame/7d5a9c7ab1e599a451f1e2c9acce89d4.mp4'),
    (72616, 'blood+', 'Blood+', '/api/frame/2d8d41d387fc41f1b8c7a17d0df631fd.mp4'),
    (175071, 'fate/grand_order_camelot_paladin_agateram', 'FGO Camelot Paladin Agateram', '/api/frame/119f9bbfb6e10f7f16b4195fcf9a7002.mp4'),
    (228299, 'ghost_in_the_shell', 'Ghost In The Shell', '/api/frame/695a9c0c423dedac658fcc6a91b366ac.mp4'),
    (106492, 'ghost_in_the_shell_innocence', 'Ghost In The Shell Innocence', '/api/frame/90492f42b1e86d30dd426289a109412b.mp4'),
    (139198, 'ghost_in_the_shell_solid_state_society', 'Ghost In The Shell Solid State Society', '/api/frame/e21ac2c04f821dcc02b9f83ab439b066.mp4'),
    (289218, 'ghost_in_the_shell_stand_alone_complex', 'Ghost in the Shell SAC', '/api/frame/46536b0d47b54157b2a855993569fd28.mp4'),
    (297737, 'ghost_in_the_shell_stand_alone_complex_2nd_gig', 'Ghost in the Shell SAC 2nd Gig', '/api/frame/a8aec2427583e291f1bcdf97c12498dc.mp4'),
    (112009, 'ghost_in_the_shell_the_new_movie', 'Ghost In The Shell The New Movie', '/api/frame/c7205fbdfb6f1d13690f65a762c3878b.mp4'),
    (187205, 'haikyuu!!', 'Haikyuu!!', '/api/frame/f802f5e0ed06c1eae4d6803f5cb0e7a7.mp4'),
    (283859, 'haikyuu!!_season_2', 'Haikyuu!! Season 2', '/api/frame/ed4ac1ae200164712eab14b2c5d28821.mp4'),
    (87250, 'haikyuu!!_season_3', 'Haikyuu!! Season 3', '/api/frame/e630a016c9c25f938e5e55aa1567659c.mp4'),
    (116084, 'haikyuu!!_season_4', 'Haikyuu!! Season 4', '/api/frame/d2727390574d254ff818baefe68683fa.mp4'),
    (268896, 'haikyuu!!:_gomi_suteba_no_kessen', 'Haikyuu!!: Gomi Suteba No Kessen', '/api/frame/d5caf626c45ab307ac213f002d656740.mp4'),
    (201388, 'je_t''aime', 'Je T''aime', '/api/frame/c44339c2b2801c372d135910715084c6.mp4'),
    (257646, 'kaiju_no._8', 'Kaiju No. 8', '/api/frame/20c521a4a98346f9b4ddd81ee23e7f17.mp4'),
    (169217, 'kuroko_no_basket', 'Kuroko No Basket', '/api/frame/ebf697b141f59f7e9c6a2893b1ffc38c.mp4'),
    (196845, 'kuroko_no_basket:_last_game', 'Kuroko No Basket: Last Game', '/api/frame/7adfaf26fa0719c8baa298736654eefc.mp4'),
    (162829, 'kuroko_no_basket:_second_season', 'Kuroko No Basket: Second Season', '/api/frame/e2d2d9f248fb1f8bd25d74888720999a.mp4'),
    (71578, 'kuroko_no_basket:_third_season', 'Kuroko No Basket: Third Season', '/api/frame/b16e3c3625a004cc41bd1c6e380dea4c.mp4'),
    (164681, 'mobile_police_patlabor_2_the_movie', 'Patlabor 2 The Movie', '/api/frame/99c75472329d24e590ea5b8bd5b99983.mp4'),
    (245187, 'one_piece_defeat_him_the_pirate_ganzack', 'One Piece Defeat Him The Pirate Ganzack', '/api/frame/f17b8fe1aff449cd78f8eba50c30f7cc.mp4'),
    (226077, 'psycho_pass', 'Psycho Pass', '/api/frame/1f183096e142fb2888e5d74bc5ff0e2d.mp4'),
    (198338, 'psycho_pass_(movie)', 'Psycho Pass (Movie)', '/api/frame/55cc87a52b729309b2763055d2b36067.mp4'),
    (199000, 'psycho_pass_3', 'Psycho Pass 3', '/api/frame/27ed781e8a9e2c4284f989fa268d0a37.mp4'),
    (243141, 'psycho_pass_providence', 'Psycho Pass Providence', '/api/frame/f99dff8e9679389469761e44fccbfac2.mp4'),
    (87574, 'psycho_pass_sinners_of_the_system', 'Psycho Pass Sinners Of The System', '/api/frame/abc12e1192f236e2677a5577846cf0d1.mp4'),
    (134096, 'sakura_taisen_movie', 'Sakura Taisen Movie', '/api/frame/9feb5d5f845f6eba9f522a9af38691bc.mp4'),
    (198620, 'sengoku_basara', 'Sengoku Basara', '/api/frame/3ff8291de2ab59561a5d2a51ddfd0554.mp4'),
    (203659, 'sengoku_basara_the_last_party', 'Sengoku Basara The Last Party', '/api/frame/621f28c5946182606a41eff7599879ca.mp4'),
    (197277, 'shingeki!_kyojin_chuugakkou', 'Shingeki! Kyojin Chuugakkou', '/api/frame/2f3fd8e343650392aa6c03e62c760c4a.mp4'),
    (220518, 'tales_of_vesperia_the_first_strike', 'Tales Of Vesperia The First Strike', '/api/frame/8239c3304340e5b25de1b2c82f650919.mp4'),
    (243859, 'tengoku_daimakyou', 'Tengoku Daimakyou', '/api/frame/618a787d5504b75541e2728e426549a4.mp4'),
    (165739, 'the_ninth_jedi_series', 'The Ninth Jedi Series', '/api/frame/8003c745d77cf7ea4b48b459a99e468c.mp4'),
    (160815, 'wasurenagumo', 'Wasurenagumo', '/api/frame/15bfa23ba65b8094212d4dccfab8ed7e.mp4'),
    (245307, 'welcome_to_the_ballroom', 'Welcome To The Ballroom', '/api/frame/5cccc348a3baf5f679a351d5073f6a66.mp4')
) AS v WHERE NOT EXISTS (SELECT 1 FROM clip_tags c WHERE c.kind = 'studio' AND c.status = 'accepted' AND c.tag = 'production_i.g' AND c.series = v.column2)
ON CONFLICT (clip, tag) DO UPDATE SET kind = 'studio', status = 'accepted', series = excluded.series, decided_at = excluded.decided_at WHERE clip_tags.status = 'waiting';

-- Kyoto Animation
INSERT INTO clip_tags (clip, tag, kind, status, user_id, series, title, image, created_at, decided_at)
SELECT v.column1, 'kyoto_animation', 'studio', 'accepted', NULL, v.column2, v.column3, v.column4, 1798655302, 1798655302 FROM (VALUES
    (286890, 'city_the_animation', 'City The Animation', '/api/frame/f83bde5e7f561a5d5b59774e475ca264.mp4'),
    (224004, 'clannad', 'Clannad', '/api/frame/2353e0a455c4dbe34f6a45f7c03abf56.mp4'),
    (224214, 'clannad_after_story', 'Clannad After Story', '/api/frame/a9ab00d42dbc033445d65d592f0fb6ce.mp4'),
    (298462, 'eiga_kobayashi-san_chi_no_maid_dragon:_samishigariya_no_ryuu', 'Dragon Maid Movie: Samishigariya No Ryuu', '/api/frame/0652b53c5e69caffd9334b59899f04b5.mp4'),
    (121019, 'free!', 'Free!', '/api/frame/028e7042c59b84931b9a3c140d06a265.mp4'),
    (252214, 'free!_dive_to_the_future', 'Free! Dive To The Future', '/api/frame/ae3094b155002dff5969912c7fcd775f.mp4'),
    (252191, 'free!_eternal_summer', 'Free! Eternal Summer', '/api/frame/821a8794b4e188eeb76eccbcdfedcf8d.mp4'),
    (197414, 'free!_the_final_stroke_part_1', 'Free! The Final Stroke Part 1', '/api/frame/6e60dbee0e9d9ce3f9f4f336515a4337.mp4'),
    (225657, 'free!_the_final_stroke_part_2', 'Free! The Final Stroke Part 2', '/api/frame/2fff6296434f72a0eaa4468b407a2179.mp4'),
    (235792, 'full_metal_panic_fumoffu', 'Full Metal Panic Fumoffu', '/api/frame/28f6866cbd44da8866e754fd1bd26fa9.mp4'),
    (235973, 'full_metal_panic_the_second_raid', 'Full Metal Panic The Second Raid', '/api/frame/5ccb693b649f09102c76822d5458ce8b.mp4'),
    (252108, 'hibike!_euphonium', 'Hibike! Euphonium', '/api/frame/853b52e8788bbeeee3401d14031f2838.mp4'),
    (251945, 'hibike!_euphonium_2', 'Hibike! Euphonium 2', '/api/frame/a9b9e08d265cd53dc4b1d8ddc13dd312.mp4'),
    (259302, 'hibike!_euphonium_3', 'Hibike! Euphonium 3', '/api/frame/5ff51f464c773bbcb1ccd9581a1f9dd8.mp4'),
    (233690, 'hibike!_euphonium_ensemble_contest', 'Hibike! Euphonium Ensemble Contest', '/api/frame/a17fdaf07442b24ffed3c4a8a9e08001.mp4'),
    (315114, 'hibike!_euphonium_the_final_movie_part_1', 'Hibike! Euphonium The Final Movie Part 1', '/api/frame/b40bb74d8da43496125243b96f9e7906.mp4'),
    (252534, 'hibike!_euphonium:_chikai_no_finale', 'Hibike! Euphonium: Chikai No Finale', '/api/frame/1ebaaea7e2bb8cce3300ba60fcc2fd2a.mp4'),
    (313026, 'high_speed!', 'High Speed!', '/api/frame/b96b2377b8dbef8d57d1b6206ecd862b.mp4'),
    (251955, 'k-on!', 'K-On!', '/api/frame/42cc7ef07f9c6c93aae773818f0cb707.mp4'),
    (305539, 'k-on!_the_movie', 'K-On! The Movie', '/api/frame/d515a79596de11d1eeb940190a6bec16.mp4'),
    (15043, 'k-on!!', 'K-On!!', '/api/frame/d8baf66ea550c6c1da30d1ba20af7563.webm'),
    (234320, 'kobayashi-san_chi_no_maid_dragon', 'Dragon Maid', '/api/frame/65a241d94f3e138bbec756dc8fc30264.mp4'),
    (174479, 'kobayashi-san_chi_no_maid_dragon_s', 'Dragon Maid S', '/api/frame/295998d1d54d5839e4450c5da4ea42e0.mp4'),
    (206223, 'kyoukai_no_kanata', 'Kyoukai No Kanata', '/api/frame/e7ad667426926ed5e75ddda4ec46048c.mp4'),
    (64617, 'liz_and_the_blue_bird', 'Liz And The Blue Bird', '/api/frame/84cbdd2d9b22d1be59a0170f056a3b14.mp4'),
    (40586, 'nichijou', 'Nichijou', '/api/frame/568e5e4bf7a42bafa10ccc8133b0ffd4.mp4'),
    (76144, 'tsurune', 'Tsurune', '/api/frame/2dc694bac53ec8aacceb28bd2e4b5290.mp4'),
    (214792, 'tsurune:_tsunagari_no_issha', 'Tsurune: Tsunagari No Issha', '/api/frame/e6c962abd7f0b6ba1553afe80fca22b1.mp4'),
    (190099, 'violet_evergarden', 'Violet Evergarden', '/api/frame/f2e3fdf4454f3e9c666e8715f819a812.mp4'),
    (115056, 'violet_evergarden_gaiden:_eternity_and_the_auto_memory_doll', 'Violet Evergarden Gaiden: Eternity And The Auto Memory Doll', '/api/frame/5a5d0c9c676caefbbf169a1aafe8faab.mp4'),
    (168143, 'violet_evergarden_the_movie', 'Violet Evergarden The Movie', '/api/frame/dff7d97deb17fac60d8499f91f235c4e.mp4')
) AS v WHERE NOT EXISTS (SELECT 1 FROM clip_tags c WHERE c.kind = 'studio' AND c.status = 'accepted' AND c.tag = 'kyoto_animation' AND c.series = v.column2)
ON CONFLICT (clip, tag) DO UPDATE SET kind = 'studio', status = 'accepted', series = excluded.series, decided_at = excluded.decided_at WHERE clip_tags.status = 'waiting';

-- J.C.Staff
INSERT INTO clip_tags (clip, tag, kind, status, user_id, series, title, image, created_at, decided_at)
SELECT v.column1, 'j.c.staff', 'studio', 'accepted', NULL, v.column2, v.column3, v.column4, 1798655302, 1798655302 FROM (VALUES
    (140298, 'danmachi_gaiden:_sword_oratoria', 'Danmachi Gaiden: Sword Oratoria', '/api/frame/d64e31e53ec111340d4bf0ef182a97b4.mp4'),
    (303819, 'duel_masters_lost_series', 'Duel Masters Lost Series', '/api/frame/10b9e55ef319d387d2f105dd8edf0467.mp4'),
    (195236, 'dungeon_ni_deai_o_motomeru_no_wa_machigatte_iru_darouka', 'DanMachi', '/api/frame/fc5b0b64a7003b06f10bcd64ad6c0e90.mp4'),
    (162876, 'dungeon_ni_deai_o_motomeru_no_wa_machigatte_iru_darouka_ii', 'DanMachi II', '/api/frame/f4523f73cc2fc17cf9715ba71793aa57.mp4'),
    (161647, 'dungeon_ni_deai_o_motomeru_no_wa_machigatte_iru_darouka_iii', 'DanMachi III', '/api/frame/04cdd037361071a18c6bc09ab02aafd0.mp4'),
    (199441, 'dungeon_ni_deai_o_motomeru_no_wa_machigatte_iru_darouka_iv', 'DanMachi IV', '/api/frame/b12c4bc440cd4bb91c545ba375707cf7.mp4'),
    (267017, 'dungeon_ni_deai_o_motomeru_no_wa_machigatte_iru_darouka_v', 'DanMachi V', '/api/frame/49e3535f8902714f3b35bc8f84cb4941.mp4'),
    (262973, 'fairy_tail:_100_years_quest', 'Fairy Tail: 100 Years Quest', '/api/frame/4cb483f309f07c744c06e6cc34448d21.mp4'),
    (192746, 'kono_subarashii_sekai_ni_shukufuku_wo!_movie', 'KonoSuba Movie', '/api/frame/4dca9c08c3fd5d331859c4bea32c799a.mp4'),
    (307184, 'mobile_police_patlabor_ezy', 'Patlabor Ezy', '/api/frame/bef1f4c4a15f3b36919deedd93f72839.mp4'),
    (109100, 'one-punch_man_2', 'One-Punch Man 2', '/api/frame/f53d73d82912c76421dc1d1bf8b949ad.mp4'),
    (296848, 'one-punch_man_3', 'One-Punch Man 3', '/api/frame/22c50e416f6fc0636bcff6966bb5ed65.mp4'),
    (214482, 'read_or_die_the_tv', 'Read Or Die The Tv', '/api/frame/0f379ac38e9fd0f66045119e775b7ec9.mp4'),
    (202179, 'shakugan_no_shana', 'Shakugan No Shana', '/api/frame/8e32c793f678afe94180a36bbed4f50b.mp4'),
    (248107, 'shakugan_no_shana_ii', 'Shakugan No Shana II', '/api/frame/4a1623f553d575c09090449d1b37501e.mp4'),
    (202180, 'shakugan_no_shana_iii', 'Shakugan No Shana III', '/api/frame/fb4aa79cf4d99e33a79099780001dd30.mp4'),
    (35072, 'slayers_evolution-r', 'Slayers Evolution-R', '/api/frame/8a6397c5a5571a7b6ce2c35261a600e1.mp4'),
    (309055, 'slayers_excellent', 'Slayers Excellent', '/api/frame/af073fa00ce6271549dd5aaa93ee7e30.mp4'),
    (295727, 'slayers_gorgeous', 'Slayers Gorgeous', '/api/frame/b0c5bdde64473caf874c7ba9b7b41983.mp4'),
    (151227, 'slayers_great', 'Slayers Great', '/api/frame/115a75dae2ccc1b3b916f709aefc15f0.mp4'),
    (127906, 'slayers_perfect', 'Slayers Perfect', '/api/frame/ba869c2e00aa19872df0e3f9976f8dbe.mp4'),
    (128919, 'slayers_return', 'Slayers Return', '/api/frame/c58b69690de02047b3ed0eb2851fe25c.mp4'),
    (138889, 'slayers_revolution', 'Slayers Revolution', '/api/frame/0a1af61158a90300ad9eb6a849b4ab2d.mp4'),
    (137915, 'slayers_special', 'Slayers Special', '/api/frame/a004cfb17ef54114c34de70dc8afeda9.mp4'),
    (322367, 'to_aru_anbu_no_item', 'To Aru Anbu No Item', '/api/frame/e3e227b4bc9f59db79a121a34d40217d.mp4'),
    (217007, 'to_aru_kagaku_no_railgun_series', 'To Aru Kagaku No Railgun Series', '/api/frame/17088fb10ac29260e60ffdbc6e3dc570.mp4'),
    (86008, 'to_aru_majutsu_no_index_series', 'To Aru Majutsu No Index Series', '/api/frame/dc79c3a3c52076a899eaae3f3c4e0e57.mp4'),
    (14464, 'toradora', 'Toradora', '/api/frame/7e597688c36598c684e8a53de9f3581f.mp4')
) AS v WHERE NOT EXISTS (SELECT 1 FROM clip_tags c WHERE c.kind = 'studio' AND c.status = 'accepted' AND c.tag = 'j.c.staff' AND c.series = v.column2)
ON CONFLICT (clip, tag) DO UPDATE SET kind = 'studio', status = 'accepted', series = excluded.series, decided_at = excluded.decided_at WHERE clip_tags.status = 'waiting';

-- Bones
INSERT INTO clip_tags (clip, tag, kind, status, user_id, series, title, image, created_at, decided_at)
SELECT v.column1, 'bones', 'studio', 'accepted', NULL, v.column2, v.column3, v.column4, 1798655302, 1798655302 FROM (VALUES
    (171616, 'bungou_stray_dogs', 'Bungou Stray Dogs', '/api/frame/30e0acbcaa67cdf64d2425c210a84297.mp4'),
    (232394, 'captain_earth', 'Captain Earth', '/api/frame/9ba281348d77aa086678cf1359fda069.mp4'),
    (213601, 'concrete_revolutio_choujin_gensou', 'Concrete Revolutio', '/api/frame/637ecc2ed90053102d8d0129158dc01d.mp4'),
    (217610, 'eureka_seven_-_hi-evolution', 'Eureka Seven - Hi-Evolution', '/api/frame/0bbf8409cd2a4695f1b96d6b7348005b.mp4'),
    (236778, 'eureka_seven_(2005)', 'Eureka Seven (2005)', '/api/frame/64e406116ea014d596d536f4e8811684.mp4'),
    (250125, 'eureka_seven_ao', 'Eureka Seven Ao', '/api/frame/38d10d47a410395205069f1c070a5a37.mp4'),
    (203287, 'fullmetal_alchemist', 'Fullmetal Alchemist', '/api/frame/e6e2f20bf2dad57448f4f13d8c67a71d.mp4'),
    (295424, 'gachiakuta', 'Gachiakuta', '/api/frame/bfb6052dce49519f8b4d4ac74b76f601.mp4'),
    (266848, 'heroman', 'Heroman', '/api/frame/9dca40a9a8e87763601229091c1ddd0f.mp4'),
    (165486, 'kekkai_sensen', 'Kekkai Sensen', '/api/frame/eacf693ddb0c5cc3a8bbbef108f2f1b1.mp4'),
    (205406, 'kekkai_sensen_&_beyond', 'Kekkai Sensen & Beyond', '/api/frame/0e91c0b62a6eb035c6c716ee6b65bd9a.mp4'),
    (309107, 'marriagetoxin', 'Marriagetoxin', '/api/frame/dbd0780e39c910a207683c34baa9f0e8.mp4'),
    (281209, 'my_hero_academia', 'My Hero Academia', '/api/frame/e82353d35c2366854a527c51d1b48728.mp4'),
    (302394, 'my_hero_academia:_vigilantes', 'My Hero Academia: Vigilantes', '/api/frame/ce8a5a03b7945feb7fbba39b445d75c0.mp4'),
    (229975, 'mօb_psycho_100_iii', 'Mօb Psycho 100 III', '/api/frame/2b953cb61e487c8c0084a7de2c5e1818.mp4'),
    (272649, 'robert_psychosis_onehundred_s1', 'Robert Psychosis Onehundred S1', '/api/frame/19931c9bdad17c891ce3e20187cdd0d2.mp4'),
    (272921, 'robert_psychosis_onehundred_s2', 'Robert Psychosis Onehundred S2', '/api/frame/d0ee773a7c33f88a6cce6c04ef281575.mp4'),
    (150800, 'soul_eater', 'Soul Eater', '/api/frame/c14a06efe9860a4c0b33fef914835f1a.mp4'),
    (199030, 'soul_eater_not', 'Soul Eater Not', '/api/frame/7784db172ead97188ef07655f0de0e2d.mp4'),
    (227508, 'space_dandy', 'Space Dandy', '/api/frame/882743296478185c6d50d56fe29bbc71.mp4'),
    (250758, 'star_driver', 'Star Driver', '/api/frame/bfc24dfd5ba457138c0bd7581da92d1e.mp4'),
    (24634, 'sword_of_the_stranger', 'Sword Of The Stranger', '/api/frame/94ed6c9a8541991f0a011566a7ced8ba.mp4'),
    (261514, 'time_patrol_bon', 'Time Patrol Bon', '/api/frame/c3b675599c2ea4152ddb8f869e96dcdb.mp4'),
    (217803, 'xam''d_lost_memories', 'Xam''d Lost Memories', '/api/frame/a915d94ee7ba1cf02c663afee5c95ede.mp4'),
    (303932, 'yomi_no_tsugai', 'Yomi No Tsugai', '/api/frame/189f0efddeb5672fb01d63c66cf88396.mp4')
) AS v WHERE NOT EXISTS (SELECT 1 FROM clip_tags c WHERE c.kind = 'studio' AND c.status = 'accepted' AND c.tag = 'bones' AND c.series = v.column2)
ON CONFLICT (clip, tag) DO UPDATE SET kind = 'studio', status = 'accepted', series = excluded.series, decided_at = excluded.decided_at WHERE clip_tags.status = 'waiting';

-- OLM
INSERT INTO clip_tags (clip, tag, kind, status, user_id, series, title, image, created_at, decided_at)
SELECT v.column1, 'olm', 'studio', 'accepted', NULL, v.column2, v.column3, v.column4, 1798655302, 1798655302 FROM (VALUES
    (278039, 'beyblade_burst', 'Beyblade Burst', '/api/frame/9450ae4cc8fd2e62fe5d9005db2c0f2c.mp4'),
    (277212, 'beyblade_x', 'Beyblade X', '/api/frame/29cc19cf9c8b505cdbe9cf1224c61c69.mp4'),
    (145059, 'cardfight!!_vanguard_gaiden:_if', 'Vanguard Gaiden: If', '/api/frame/f01391967e3b703b7ceaf743f198915b.mp4'),
    (116206, 'cardfight!!_vanguard:_shinemon-hen', 'Vanguard: Shinemon-Hen', '/api/frame/6121b93bcaae0e997aeef347b64ddaae.mp4'),
    (123577, 'inazuma_eleven', 'Inazuma Eleven', '/api/frame/9f8ff6b6e64a925da1d3bb2cce5ff6ca.mp4'),
    (292421, 'inazuma_eleven_ares_no_tenbin', 'Inazuma Eleven Ares No Tenbin', '/api/frame/c41ac0093632416428329aa7b5f3ee0b.mp4'),
    (155023, 'inazuma_eleven_go', 'Inazuma Eleven Go', '/api/frame/90cf459ffe03546bd504db36d8d3eb46.mp4'),
    (124674, 'inazuma_eleven_go_chrono_stone', 'Inazuma Eleven Go Chrono Stone', '/api/frame/007d0124aecd3fc86eed1bbd37771d4a.mp4'),
    (292334, 'inazuma_eleven_go_vs_danball_senki_w_the_movie', 'Inazuma Eleven Go Vs Danball Senki W The Movie', '/api/frame/19b07af6bcea89d59028ba8bc859cfae.mp4'),
    (292422, 'inazuma_eleven_orion_no_koukuin', 'Inazuma Eleven Orion No Koukuin', '/api/frame/12f28988083554af5aa13b972e107227.mp4'),
    (105191, 'pokemon_(1997)', 'Pokemon (1997)', '/api/frame/3f7fa5f0fe9b157d6f480f7a45278827.mp4'),
    (209981, 'pokemon_(2019)', 'Pokemon (2019)', '/api/frame/b2c1ccc9895500a982370e8d7df24bdf.mp4'),
    (243758, 'pokemon_(2023)', 'Pokemon (2023)', '/api/frame/aeb3ae2dd6f086cb257b6cba8587f6e0.mp4'),
    (233069, 'pokemon_advanced_generation', 'Pokemon Advanced Generation', '/api/frame/f39b974e88968f14632f06e3a9fd3f48.mp4'),
    (168760, 'pokemon_evolutions', 'Pokemon Evolutions', '/api/frame/4ce50bb3f57bd34dba8dca75c124618f.mp4'),
    (266931, 'pokemon_sun_&_moon', 'Pokemon Sun & Moon', '/api/frame/8e29643a0b12107110725429c1704cc0.mp4'),
    (179755, 'pokemon_xy', 'Pokemon Xy', '/api/frame/78143820ea6fcbdd9eeee0e6110e3cf1.mp4'),
    (190598, 'pokemon:_best_wishes!', 'Pokemon: Best Wishes!', '/api/frame/b31bd78a57af055b9f9c856c5b3ae9f4.mp4'),
    (10609, 'pokemon:_diamond_&_pearl', 'Pokemon: Diamond & Pearl', '/api/frame/c310b778ed4cd4b27b9900e1f532616b.mp4'),
    (190640, 'utawarerumono', 'Utawarerumono', '/api/frame/dda2e1bfa4e28319f1ed62bf0bedbfef.mp4'),
    (280532, 'youkai_watch', 'Youkai Watch', '/api/frame/9806f48ec744880e149e3f3fdc926051.mp4'),
    (239455, 'youkai_watch_movie_2:_enma_daioh_to_itsutsu_no_monogatari_da_nyan', 'Youkai Watch Movie 2: Enma Daioh To Itsutsu No Monogatari Da Nyan', '/api/frame/a95146cd2b921f788028997481fa767a.mp4'),
    (282350, 'youkai_watch_movie_3:_soratobu_kujira_to_double_sekai_no_daibouken_da_nyan!', 'Youkai Watch Movie 3: Soratobu Kujira To Double Sekai No Daibouken Da Nyan!', '/api/frame/93223a3f62df3f3b33249dd24ebc37da.mp4'),
    (53605, 'youkai_watch:_shadow_side', 'Youkai Watch: Shadow Side', '/api/frame/980a40786e981c053ed8733b99855e71.mp4')
) AS v WHERE NOT EXISTS (SELECT 1 FROM clip_tags c WHERE c.kind = 'studio' AND c.status = 'accepted' AND c.tag = 'olm' AND c.series = v.column2)
ON CONFLICT (clip, tag) DO UPDATE SET kind = 'studio', status = 'accepted', series = excluded.series, decided_at = excluded.decided_at WHERE clip_tags.status = 'waiting';

-- Madhouse
INSERT INTO clip_tags (clip, tag, kind, status, user_id, series, title, image, created_at, decided_at)
SELECT v.column1, 'madhouse', 'studio', 'accepted', NULL, v.column2, v.column3, v.column4, 1798655302, 1798655302 FROM (VALUES
    (64587, 'bakuten_shoot_beyblade', 'Bakuten Shoot Beyblade', '/api/frame/ebd5fc944d8a9a25ad3d7263b029aeb0.mp4'),
    (112321, 'card_captor_sakura', 'Card Captor Sakura', '/api/frame/f4d45c7e95182cd247fc5bef76804d69.mp4'),
    (158129, 'card_captor_sakura_movie_1', 'Card Captor Sakura Movie 1', '/api/frame/87a235609893eedda37d59c76242623d.mp4'),
    (158245, 'card_captor_sakura_movie_2', 'Card Captor Sakura Movie 2', '/api/frame/cd41b898c302d85538e32e6489a9a2a4.mp4'),
    (50531, 'card_captor_sakura:_clear_card', 'Card Captor Sakura: Clear Card', '/api/frame/632e32c759957e8ee65422121394f7b8.mp4'),
    (113454, 'death_billiards', 'Death Billiards', '/api/frame/0e823333e21147262d99345fd942293d.mp4'),
    (110526, 'dennou_coil', 'Dennou Coil', '/api/frame/32e5c514e1b919b5bc4295840313226c.mp4'),
    (154961, 'devil_may_cry', 'Devil May Cry', '/api/frame/e9a10e47241b9bc087eb5c1e7afe2c46.mp4'),
    (134931, 'hajime_no_ippo', 'Hajime No Ippo', '/api/frame/18e877285fb200b4267b39ce89148c87.mp4'),
    (254417, 'kaiba', 'Kaiba', '/api/frame/095a5b87cc31144d8c6e4c3fa9c1036c.mp4'),
    (240563, 'mahouka_koukou_no_rettousei', 'Mahouka', '/api/frame/e1b532c33631011aac27491a787333a6.mp4'),
    (152980, 'one-punch_man', 'One-Punch Man', '/api/frame/36d5033c5e469696091f9baea0d52ae7.mp4'),
    (222081, 'redline', 'Redline', '/api/frame/181efb55f5baed744dee7d3920f1fe93.mp4'),
    (160013, 'sonny_boy', 'Sonny Boy', '/api/frame/368a18244b168dd64085fb3c340a24c2.mp4'),
    (250896, 'sousou_no_frieren', 'Sousou No Frieren', '/api/frame/68f2a292b0ebb04475f27f789c231893.mp4'),
    (301777, 'sousou_no_frieren_season_2', 'Sousou No Frieren Season 2', '/api/frame/ffdfc45bfe4c66d01c5acc1c66de91fe.mp4'),
    (87822, 'tetsuwan_birdy', 'Tetsuwan Birdy', '/api/frame/38ef491b0f33fd905e910d8159c3707e.mp4'),
    (212662, 'urusei_yatsura_6_itsudatte_my_darling', 'Urusei Yatsura 6 Itsudatte My Darling', '/api/frame/ef94b511ee1dcb9f735cbf43481691ea.mp4'),
    (266057, 'wxiii_mobile_police_patlabor_3_the_movie', 'Wxiii Mobile Police Patlabor 3 The Movie', '/api/frame/e914887421ad12a0f57df28a3c60330a.mp4')
) AS v WHERE NOT EXISTS (SELECT 1 FROM clip_tags c WHERE c.kind = 'studio' AND c.status = 'accepted' AND c.tag = 'madhouse' AND c.series = v.column2)
ON CONFLICT (clip, tag) DO UPDATE SET kind = 'studio', status = 'accepted', series = excluded.series, decided_at = excluded.decided_at WHERE clip_tags.status = 'waiting';

-- Shaft
INSERT INTO clip_tags (clip, tag, kind, status, user_id, series, title, image, created_at, decided_at)
SELECT v.column1, 'shaft', 'studio', 'accepted', NULL, v.column2, v.column3, v.column4, 1798655302, 1798655302 FROM (VALUES
    (236691, 'bakemonogatari', 'Bakemonogatari', '/api/frame/c22508a0e0e4b813826db9783b741f92.mp4'),
    (198592, 'fate/extra_last_encore', 'Fate/Extra Last Encore', '/api/frame/f727a4c06e590ff6971cf4a8b0725f34.mp4'),
    (179836, 'kizumonogatari', 'Kizumonogatari', '/api/frame/6d3f7418fd841bb0f3d0d574b2b01c89.mp4'),
    (131642, 'magia_record:_mahou_shoujo_madoka_magica_gaiden', 'Magia Record', '/api/frame/8094d0f383171be6e192d62e3a1e4e4c.mp4'),
    (195813, 'magia_record:_mahou_shoujo_madoka_magica_gaiden_final_season', 'Magia Record Final Season', '/api/frame/a24ea322a30819be89f5b8cea42f0092.mp4'),
    (172203, 'magia_record:_mahou_shoujo_madoka_magica_gaiden_second_season', 'Magia Record Second Season', '/api/frame/fca9379f197e2a6be3f4f0ca45f08616.mp4'),
    (234749, 'mahou_shoujo_madoka_magica', 'Madoka Magica', '/api/frame/8952d4b4500b754bea6e2086ca3cdbef.mp4'),
    (23446, 'mahou_shoujo_madoka_magica_beginnings', 'Madoka Magica Beginnings', '/api/frame/5bc2845e0a42058ff41825673dbfbe46.mp4'),
    (86172, 'mahou_shoujo_madoka_magica_rebellion', 'Madoka Magica Rebellion', '/api/frame/1a6fca4528dc148e7288b329b6b3353f.mp4'),
    (260321, 'monogatari_off_&_monster_season', 'Monogatari Off & Monster Season', '/api/frame/c657bbfe8b85aff0414d4a439e553e98.mp4'),
    (85883, 'monogatari_second_season', 'Monogatari Second Season', '/api/frame/3ea8e36c1b7b6523da5fd2490d066fe8.mp4'),
    (171940, 'negima!?', 'Negima!?', '/api/frame/abec2a9253a2dd5ab85e4e05f5536156.mp4'),
    (179495, 'negima!?_spring_special?', 'Negima!? Spring Special?', '/api/frame/8973c98f9d9d193a5d41be2d88f7e5c9.mp4'),
    (110595, 'nekomonogatari_black', 'Nekomonogatari Black', '/api/frame/af8e26103c252781f0573ea4cb148485.mp4'),
    (256568, 'nisemonogatari', 'Nisemonogatari', '/api/frame/ddb745999c7dd83326e4031a00ea5301.mp4'),
    (132742, 'owarimonogatari', 'Owarimonogatari', '/api/frame/bc9c813da98b3cbb06afc0b68e29b037.mp4'),
    (250037, 'tsukimonogatari', 'Tsukimonogatari', '/api/frame/1e88279041453268cfaefb3968c6da64.mp4')
) AS v WHERE NOT EXISTS (SELECT 1 FROM clip_tags c WHERE c.kind = 'studio' AND c.status = 'accepted' AND c.tag = 'shaft' AND c.series = v.column2)
ON CONFLICT (clip, tag) DO UPDATE SET kind = 'studio', status = 'accepted', series = excluded.series, decided_at = excluded.decided_at WHERE clip_tags.status = 'waiting';

-- TMS Entertainment
INSERT INTO clip_tags (clip, tag, kind, status, user_id, series, title, image, created_at, decided_at)
SELECT v.column1, 'tms_entertainment', 'studio', 'accepted', NULL, v.column2, v.column3, v.column4, 1798655302, 1798655302 FROM (VALUES
    (143033, 'ace_wo_nerae!_(1979)', 'Ace Wo Nerae! (1979)', '/api/frame/2f4b8ea3207d5a0b7b68cc1df2cbccac.mp4'),
    (150767, 'ace_wo_nerae!_2', 'Ace Wo Nerae! 2', '/api/frame/8ce711eaff3c08755d4d4abf84f0ae2c.mp4'),
    (159126, 'ace_wo_nerae!_final_stage', 'Ace Wo Nerae! Final Stage', '/api/frame/2e595c9e62beb939a36d81ac01ab5192.mp4'),
    (291237, 'akira', 'Akira', '/api/frame/e0e1f6bb12e16643b592daba4854a8dc.mp4'),
    (282951, 'anpanman', 'Anpanman', '/api/frame/62666600f461fa3f4a4efe3d3ec8d4cb.mp4'),
    (322229, 'ashita_no_joe_2', 'Ashita No Joe 2', '/api/frame/33d110d92ce5ac9db917c3811e048c16.mp4'),
    (316304, 'detective_conan', 'Detective Conan', '/api/frame/02b73b68d9fabc9389cbf9a2d89edea4.mp4'),
    (243702, 'lupin_iii_part_i', 'Lupin III Part I', '/api/frame/f96c368d5c2bd801237fddafe12ba14d.mp4'),
    (47382, 'lupin_iii_part_ii', 'Lupin III Part II', '/api/frame/ad526653438bb2636cde7e97d94b0128.mp4'),
    (171809, 'lupin_iii_part_iii', 'Lupin III Part III', '/api/frame/69ac7a6c1b35704450f175f6e24c17f2.mp4'),
    (125516, 'lupin_iii_walther_p-38', 'Lupin III Walther P-38', '/api/frame/c5f581bd4e425af57116d436027f28ba.mp4'),
    (259383, 'lupin_iii:_the_castle_of_cagliostro', 'Lupin III: The Castle Of Cagliostro', '/api/frame/ccd22e8daa963a64d06f797b927bd189.mp4'),
    (227336, 'magic_knight_rayearth_(1994)', 'Magic Knight Rayearth (1994)', '/api/frame/ff9956bd53fd71a4361b0c950f9717b9.mp4'),
    (312046, 'mankatsu', 'Mankatsu', '/api/frame/d030e2c31ee54c3fa5d60f121789c6d5.mp4'),
    (73405, 'rayearth_(ova)', 'Rayearth (Ova)', '/api/frame/cb9fa6e434f24e86fdf568e0e2e7615f.mp4'),
    (284465, 'saint_seiya_the_lost_canvas', 'Saint Seiya The Lost Canvas', '/api/frame/d62ebd7d14bd96e032a756215fe36098.mp4'),
    (188604, 'sonic_x', 'Sonic X', '/api/frame/8e86df5d1153c484781d45d78247b09f.mp4')
) AS v WHERE NOT EXISTS (SELECT 1 FROM clip_tags c WHERE c.kind = 'studio' AND c.status = 'accepted' AND c.tag = 'tms_entertainment' AND c.series = v.column2)
ON CONFLICT (clip, tag) DO UPDATE SET kind = 'studio', status = 'accepted', series = excluded.series, decided_at = excluded.decided_at WHERE clip_tags.status = 'waiting';

-- MAPPA
INSERT INTO clip_tags (clip, tag, kind, status, user_id, series, title, image, created_at, decided_at)
SELECT v.column1, 'mappa', 'studio', 'accepted', NULL, v.column2, v.column3, v.column4, 1798655302, 1798655302 FROM (VALUES
    (254467, 'boukyaku_battery', 'Boukyaku Battery', '/api/frame/c916a7b02f72026531012edf2b8bdac4.mp4'),
    (246819, 'bucchigiri?!', 'Bucchigiri?!', '/api/frame/f59d031500e168a050c652b1c0861221.mp4'),
    (217103, 'chainsaw_man', 'Chainsaw Man', '/api/frame/52c54c30fa55aa432861082683a63715.mp4'),
    (316592, 'chainsaw_man_reze-hen', 'Chainsaw Man Reze-Hen', '/api/frame/7339c658e6c40bf6cb6bef8b09db981b.mp4'),
    (109755, 'garo_-_vanishing_line', 'Garo - Vanishing Line', '/api/frame/abda668c4f705d3c45261f8028787eef.mp4'),
    (82682, 'garo_hono_no_kokuin', 'Garo Hono No Kokuin', '/api/frame/788b69140ae8bfa5ebfb6d33fa692b0b.mp4'),
    (247163, 'jigokuraku', 'Jigokuraku', '/api/frame/c0aa0a94bf40cf423728f4009c337c75.mp4'),
    (146024, 'jujutsu_kaisen', 'Jujutsu Kaisen', '/api/frame/aca2bc973b8dee387c43dcec9829848e.mp4'),
    (204770, 'jujutsu_kaisen_0', 'Jujutsu Kaisen 0', '/api/frame/763fe5cbad1ba94d1ab5ede19cca65a8.mp4'),
    (252457, 'jujutsu_kaisen_season_2', 'Jujutsu Kaisen Season 2', '/api/frame/12d655926dc87a75dea9136e03458006.mp4'),
    (298617, 'jujutsu_kaisen_season_3', 'Jujutsu Kaisen Season 3', '/api/frame/2c2def61f6c7c816731aeace3a4cb742.mp4'),
    (283721, 'lazarus', 'Lazarus', '/api/frame/adfaf0739669c92d2ac366924e9375ee.mp4'),
    (318719, 'ranma_1/2_(2024)', 'Ranma 1/2 (2024)', '/api/frame/2e7bfd338d5778144eb8545e09e3b8a8.mp4'),
    (222847, 'shingeki_no_bahamut', 'Shingeki No Bahamut', '/api/frame/2c1b73522b770fd88964957641830f4f.mp4'),
    (202128, 'shingeki_no_kyojin_the_final_season', 'Shingeki no Kyojin Final Season', '/api/frame/93274d9926b3d4929249039ddbc312bc.mp4')
) AS v WHERE NOT EXISTS (SELECT 1 FROM clip_tags c WHERE c.kind = 'studio' AND c.status = 'accepted' AND c.tag = 'mappa' AND c.series = v.column2)
ON CONFLICT (clip, tag) DO UPDATE SET kind = 'studio', status = 'accepted', series = excluded.series, decided_at = excluded.decided_at WHERE clip_tags.status = 'waiting';

-- Seven Arcs
INSERT INTO clip_tags (clip, tag, kind, status, user_id, series, title, image, created_at, decided_at)
SELECT v.column1, 'seven_arcs', 'studio', 'accepted', NULL, v.column2, v.column3, v.column4, 1798655302, 1798655302 FROM (VALUES
    (253869, 'asura_cryin''', 'Asura Cryin''', '/api/frame/cabf8a27f290c5c39ba1ead7b4012d67.mp4'),
    (250398, 'dog_days', 'Dog Days', '/api/frame/b167a2664001eb6a22db9c198ceee84c.mp4'),
    (319697, 'inukami!', 'Inukami!', '/api/frame/9f16e010d90f87172e82d5ee809992cc.mp4'),
    (192153, 'mahou_shoujo_lyrical_nanoha__the_movie_1st', 'Nanoha The Movie 1st', '/api/frame/0d7215f793090be2e11b8fe7dfa02c9c.mp4'),
    (111291, 'mahou_shoujo_lyrical_nanoha_(2004)', 'Nanoha (2004)', '/api/frame/ecc14a525065480fdf2336c0132c2fa0.mp4'),
    (291963, 'mahou_shoujo_lyrical_nanoha_a''s', 'Nanoha A''s', '/api/frame/2821aff81564b6d88d28c530ab02a3c6.mp4'),
    (306345, 'mahou_shoujo_lyrical_nanoha_a''s_the_movie_2nd', 'Nanoha A''s The Movie 2nd', '/api/frame/87f0a0919c49b9b6bdfc3f28e8698fad.mp4'),
    (178041, 'mahou_shoujo_lyrical_nanoha_detonation', 'Nanoha Detonation', '/api/frame/45a6cc3b55b8d0fe48edc268d5160049.mp4'),
    (310396, 'mahou_shoujo_lyrical_nanoha_exceeds:_gun_blaze_vengeance', 'Nanoha Exceeds: Gun Blaze Vengeance', '/api/frame/bd79fc9f012de65219b77c352068aea7.mp4'),
    (178039, 'mahou_shoujo_lyrical_nanoha_reflection', 'Nanoha Reflection', '/api/frame/b5d9f48d55d35c70431037f052eaf434.mp4'),
    (208587, 'mahou_shoujo_lyrical_nanoha_strikers', 'Nanoha Strikers', '/api/frame/940770d2eb3c50d6a0eb4002dd99cbc0.mp4'),
    (208778, 'sekirei', 'Sekirei', '/api/frame/322a30a587f8d2076d6613992c8c8a84.mp4'),
    (185184, 'sekirei_pure_engagement', 'Sekirei Pure Engagement', '/api/frame/67610f7a6bb3c887bbc72068e70c8ef0.mp4'),
    (69287, 'triangle_heart_~sweet_songs_forever~', 'Triangle Heart ~sweet Songs Forever~', '/api/frame/ebb99a5dcce22b7cd9456a111b64e336.mp4'),
    (178030, 'vivid_strike!', 'Vivid Strike!', '/api/frame/0bc9e82798eb177546285a1eab6a66d5.mp4')
) AS v WHERE NOT EXISTS (SELECT 1 FROM clip_tags c WHERE c.kind = 'studio' AND c.status = 'accepted' AND c.tag = 'seven_arcs' AND c.series = v.column2)
ON CONFLICT (clip, tag) DO UPDATE SET kind = 'studio', status = 'accepted', series = excluded.series, decided_at = excluded.decided_at WHERE clip_tags.status = 'waiting';

-- Studio Deen
INSERT INTO clip_tags (clip, tag, kind, status, user_id, series, title, image, created_at, decided_at)
SELECT v.column1, 'studio_deen', 'studio', 'accepted', NULL, v.column2, v.column3, v.column4, 1798655302, 1798655302 FROM (VALUES
    (157100, 'kono_subarashii_sekai_ni_shukufuku_wo!', 'KonoSuba', '/api/frame/eec05d1efecff314c91ca31e4426b71d.mp4'),
    (206540, 'kono_subarashii_sekai_ni_shukufuku_wo!_2', 'KonoSuba 2', '/api/frame/20d0f05f86f7ba21b54aa7c581264b95.mp4'),
    (123788, 'mobile_police_patlabor:_early_days', 'Patlabor: Early Days', '/api/frame/30b1698bb5e491fc6092a7afbf95c94a.mp4'),
    (28801, 'ongaku_shoujo', 'Ongaku Shoujo', '/api/frame/73068e5d17f6294266786b06f159bea0.mp4'),
    (268190, 'ranma_1/2_(1989)', 'Ranma 1/2 (1989)', '/api/frame/d4b97677f682020cee68f2841b83215c.mp4'),
    (268437, 'ranma_1/2_nettohen', 'Ranma 1/2 Nettohen', '/api/frame/9547ab4c2c2d4e3afafcc19f5d4a9acd.mp4'),
    (293261, 'ranma_1/2_nihao_my_concubine', 'Ranma 1/2 Nihao My Concubine', '/api/frame/58d05427bc4a5c991052afaedfbe7bfd.mp4'),
    (229041, 'ranma_1/2_ova', 'Ranma 1/2 Ova', '/api/frame/d7cf2a948b740656a65c005ca74a126e.mp4'),
    (139975, 'ranma_½_chuugoku_nekonron_daikessen!_okite_yaburi_no_gekitou_hen!!', 'Ranma ½ Chuugoku Nekonron Daikessen! Okite Yaburi No Gekitou Hen!!', '/api/frame/f2e976c021586cde4f1879a819b6dcc4.mp4'),
    (211910, 'read_or_die_ova', 'Read Or Die Ova', '/api/frame/d1b3ed235299f68a0112d4eebe69417b.mp4'),
    (216774, 'rurouni_kenshin:_seisou-hen', 'Rurouni Kenshin: Seisou-Hen', '/api/frame/1454209436c42394fc57680e57c15bba.mp4'),
    (269471, 'rurouni_kenshin:_shin_kyoto-hen', 'Rurouni Kenshin: Shin Kyoto-Hen', '/api/frame/96e5d6e2943a1b6005dd696b176048c1.mp4'),
    (192168, 'rurouni_kenshin:_tsuioku-hen', 'Rurouni Kenshin: Tsuioku-Hen', '/api/frame/c133cae9959b25a6782f08fde9e4df83.mp4'),
    (129273, 'urusei_yatsura_3:_remember_my_love', 'Urusei Yatsura 3: Remember My Love', '/api/frame/1ffb41d3040a39faf1ca5e1bff2b6357.mp4'),
    (132717, 'urusei_yatsura_4_lum_forever', 'Urusei Yatsura 4 Lum Forever', '/api/frame/ce51247562959b0c2c807557723257b0.mp4')
) AS v WHERE NOT EXISTS (SELECT 1 FROM clip_tags c WHERE c.kind = 'studio' AND c.status = 'accepted' AND c.tag = 'studio_deen' AND c.series = v.column2)
ON CONFLICT (clip, tag) DO UPDATE SET kind = 'studio', status = 'accepted', series = excluded.series, decided_at = excluded.decided_at WHERE clip_tags.status = 'waiting';

-- Studio Pierrot
INSERT INTO clip_tags (clip, tag, kind, status, user_id, series, title, image, created_at, decided_at)
SELECT v.column1, 'studio_pierrot', 'studio', 'accepted', NULL, v.column2, v.column3, v.column4, 1798655302, 1798655302 FROM (VALUES
    (137055, 'black_clover', 'Black Clover', '/api/frame/9956182c3738518ca198149b4a71e4db.mp4'),
    (191822, 'bleach', 'Bleach', '/api/frame/d4e5dd2a3ab2351799191b2a582a23b4.mp4'),
    (210347, 'bleach:_thousand_year_blood_war_arc', 'Bleach TYBW', '/api/frame/30e3ba679585eeb2bf1883582675bcf4.mp4'),
    (106678, 'naruto', 'Naruto', '/api/frame/1045ede41235f790735a08dbfd7a57cf.mp4'),
    (266357, 'ninku', 'Ninku', '/api/frame/f0b5c7cb0e3f08e271dcebfbcd4c58e5.mp4'),
    (254004, 'pazudora', 'Pazudora', '/api/frame/1a4dfd71d70d6f0142413a03e3062c01.mp4'),
    (166866, 'puzzle_&_dragons_cross', 'Puzzle & Dragons Cross', '/api/frame/5a96a395398e556d8420c5fcfe7e249f.mp4'),
    (253825, 'sonic_the_hedgehog_ova', 'Sonic The Hedgehog Ova', '/api/frame/e0e2aaf8f3efdb8543c81c887322bd0d.mp4'),
    (249471, 'tokyo_ghoul', 'Tokyo Ghoul', '/api/frame/53ccd3c1ea31946a8b1717c7b0a3af63.mp4'),
    (315542, 'tokyo_ghoul_√a', 'Tokyo Ghoul √a', '/api/frame/4960f2ef38bf77451edd81e29f8d6712.mp4'),
    (315558, 'tokyo_ghoul_pinto', 'Tokyo Ghoul Pinto', '/api/frame/f4bae93f00ed838fd4a9fb828c7f5caf.mp4'),
    (127171, 'urusei_yatsura_2:_beautiful_dreamer', 'Urusei Yatsura 2: Beautiful Dreamer', '/api/frame/4774c273df2f4629f92ef41d092e6bfc.mp4'),
    (124129, 'urusei_yatsura:_only_you', 'Urusei Yatsura: Only You', '/api/frame/0f0428da17bf97e273d3fe8db7d814c0.mp4'),
    (263261, 'yu_yu_hakusho', 'Yu Yu Hakusho', '/api/frame/a0ac41a399dd1424d1cd1be939c91581.mp4'),
    (265457, 'yu_yu_hakusho_the_movie_poltergeist_report', 'Yu Yu Hakusho The Movie Poltergeist Report', '/api/frame/0282695f9da1682512f37d2e8b56bfd0.mp4')
) AS v WHERE NOT EXISTS (SELECT 1 FROM clip_tags c WHERE c.kind = 'studio' AND c.status = 'accepted' AND c.tag = 'studio_pierrot' AND c.series = v.column2)
ON CONFLICT (clip, tag) DO UPDATE SET kind = 'studio', status = 'accepted', series = excluded.series, decided_at = excluded.decided_at WHERE clip_tags.status = 'waiting';

-- ufotable
INSERT INTO clip_tags (clip, tag, kind, status, user_id, series, title, image, created_at, decided_at)
SELECT v.column1, 'ufotable', 'studio', 'accepted', NULL, v.column2, v.column3, v.column4, 1798655302, 1798655302 FROM (VALUES
    (51608, 'emiya-san_chi_no_kyou_no_gohan', 'Emiya-San Chi No Kyou No Gohan', '/api/frame/48102755f4d7915314c7bf1f7ac0b7a8.mp4'),
    (248298, 'fate/stay_night_unlimited_blade_works_(2014)', 'Fate: Unlimited Blade Works (2014)', '/api/frame/5b8318e1cfbcfcf6a4bbbd31a6dbc5af.mp4'),
    (85470, 'fate/stay_night:_heaven''s_feel', 'Fate: Heaven''s Feel', '/api/frame/25f6c131a96aa0ca456832e4bf411830.mp4'),
    (166614, 'fate/zero', 'Fate/Zero', '/api/frame/65f2a0fbf3bede5658f3e25f27d99138.mp4'),
    (221000, 'kara_no_kyoukai', 'Kara No Kyoukai', '/api/frame/d73d1a0fa61696c0cf6cdaecca7f21ba.mp4'),
    (117031, 'kimetsu_no_yaiba', 'Kimetsu No Yaiba', '/api/frame/9d8498e8cf3092c9a6650acb0472e52b.mp4'),
    (257983, 'kimetsu_no_yaiba_hashira_geiko-hen', 'Kimetsu no Yaiba: Hashira Training', '/api/frame/bb3f08509af53208ac9685ec8a6c4e63.mp4'),
    (227487, 'kimetsu_no_yaiba_katanakaji_no_sato-hen', 'Kimetsu no Yaiba: Swordsmith Village', '/api/frame/09e2c6d5d664b386c605fc755fe0e4aa.mp4'),
    (157527, 'kimetsu_no_yaiba_mugen_train', 'Kimetsu No Yaiba Mugen Train', '/api/frame/e6489143d16475d290087cc2ed874e74.mp4'),
    (168397, 'kimetsu_no_yaiba_mugen_train_(tv)', 'Kimetsu No Yaiba Mugen Train (Tv)', '/api/frame/7f7e605d7ba912182eb18bc78b8a9813.mp4'),
    (311859, 'kimetsu_no_yaiba_mugenjou-hen_movie_1:_akaza_sairai', 'Kimetsu no Yaiba: Infinity Castle', '/api/frame/bd2601f3eb3343f99be59cb8e95a63db.mp4'),
    (199401, 'kimetsu_no_yaiba_yuukaku-hen', 'Kimetsu No Yaiba Yuukaku-Hen', '/api/frame/3d5d26d95dbb848e8439034c8d10a612.mp4'),
    (207836, 'tales_of_symphonia_the_animation', 'Tales Of Symphonia The Animation', '/api/frame/6b3794565462ad920d9e23c30ac73dab.mp4'),
    (29006, 'tales_of_zestiria_the_x', 'Tales Of Zestiria The X', '/api/frame/43e0a4b06ab36c0233ba5801a1e5f09f.mp4')
) AS v WHERE NOT EXISTS (SELECT 1 FROM clip_tags c WHERE c.kind = 'studio' AND c.status = 'accepted' AND c.tag = 'ufotable' AND c.series = v.column2)
ON CONFLICT (clip, tag) DO UPDATE SET kind = 'studio', status = 'accepted', series = excluded.series, decided_at = excluded.decided_at WHERE clip_tags.status = 'waiting';

-- Bandai Namco Pictures
INSERT INTO clip_tags (clip, tag, kind, status, user_id, series, title, image, created_at, decided_at)
SELECT v.column1, 'bandai_namco_pictures', 'studio', 'accepted', NULL, v.column2, v.column3, v.column4, 1798655302, 1798655302 FROM (VALUES
    (296214, '3-nen_z-gumi_ginpachi-sensei', '3-Nen Z-Gumi Ginpachi-Sensei', '/api/frame/ccb76797cd570552f88d74e3280a4480.mp4'),
    (53451, 'aikatsu_friends!', 'Aikatsu Friends!', '/api/frame/103e12a479ce0a02c55a4166ed0946c3.mp4'),
    (146304, 'aikatsu_on_parade!', 'Aikatsu On Parade!', '/api/frame/1ee31ecb7afb56cadf15a78896b25a78.mp4'),
    (29724, 'aikatsu_stars!', 'Aikatsu Stars!', '/api/frame/f932fb2ff137cb1e5be8650837f09eac.mp4'),
    (318398, 'battle_spirits_[re]:_zekkai_no_kuu', 'Battle Spirits [re]: Zekkai No Kuu', '/api/frame/d661bb59494d7aee8f474c29a64e9543.mp4'),
    (128229, 'battle_spirits_double_drive', 'Battle Spirits Double Drive', '/api/frame/0285cf8e39dfeb786475044534278d4e.mp4'),
    (314651, 'gintama_movie:_yoshiwara_in_flames', 'Gintama Movie: Yoshiwara In Flames', '/api/frame/17897b841586aeb96d164e05a4023996.mp4'),
    (235036, 'gintama:_the_final', 'Gintama: The Final', '/api/frame/aa72ea38d084b31ab4e1d7bec38b508b.mp4'),
    (188178, 'gintama.', 'Gintama.', '/api/frame/cf9c6077a6d404a9f7f8bdef23e38433.mp4'),
    (188595, 'gintama.:_porori-hen', 'Gintama.: Porori-Hen', '/api/frame/ddf1555be0ca275998fc18205a74d626.mp4'),
    (189502, 'gintama.:_shirogane_no_tamashii-hen', 'Gintama.: Shirogane No Tamashii-Hen', '/api/frame/2f2ae1e2d5d48f63102e018bd9387868.mp4'),
    (187706, 'gintama°', 'Gintama°', '/api/frame/1c365178d3f97c6691c886766eb0891a.mp4')
) AS v WHERE NOT EXISTS (SELECT 1 FROM clip_tags c WHERE c.kind = 'studio' AND c.status = 'accepted' AND c.tag = 'bandai_namco_pictures' AND c.series = v.column2)
ON CONFLICT (clip, tag) DO UPDATE SET kind = 'studio', status = 'accepted', series = excluded.series, decided_at = excluded.decided_at WHERE clip_tags.status = 'waiting';

-- David Production
INSERT INTO clip_tags (clip, tag, kind, status, user_id, series, title, image, created_at, decided_at)
SELECT v.column1, 'david_production', 'studio', 'accepted', NULL, v.column2, v.column3, v.column4, 1798655302, 1798655302 FROM (VALUES
    (302459, 'fire_force', 'Fire Force', '/api/frame/4f4f158308c6c59784e11484276ccb7b.mp4'),
    (128088, 'fire_force_season_2', 'Fire Force Season 2', '/api/frame/9244529efa6927b1981b065b48f776ac.mp4'),
    (279302, 'fire_force_season_3', 'Fire Force Season 3', '/api/frame/d23b361827a64be74509e96d57be507a.mp4'),
    (194066, 'jojo''s_bizarre_adventure_(2012)', 'JoJo (2012)', '/api/frame/4b0439555bf64f1eb52f299b14b3aecb.mp4'),
    (30014, 'jojo''s_bizarre_adventure:_diamond_is_unbreakable', 'JoJo: Diamond Is Unbreakable', '/api/frame/e4889be2ee2eca8d4939d54dc7e9e335.mp4'),
    (71531, 'jojo''s_bizarre_adventure:_stardust_crusaders', 'JoJo: Stardust Crusaders', '/api/frame/56258accf337cea023a08527917d8f98.mp4'),
    (302227, 'jojo''s_bizarre_adventure:_steel_ball_run', 'JoJo: Steel Ball Run', '/api/frame/038a4e269aaa0ac8271ab9b3e401380d.mp4'),
    (281037, 'jojo''s_bizarre_adventure:_stone_ocean', 'JoJo: Stone Ocean', '/api/frame/dfabbe30a53a098561428a40f41cee9e.mp4'),
    (204109, 'jojo''s_bizarre_adventure:_vento_aureo', 'JoJo: Vento Aureo', '/api/frame/910a8e36e1fe7dc60a36abd00821c4dc.mp4'),
    (116492, 'thus_spoke_kishibe_rohan', 'Thus Spoke Kishibe Rohan', '/api/frame/44f325c0a54150dc140ca8290ecd5701.mp4'),
    (238925, 'undead_unluck', 'Undead Unluck', '/api/frame/90fece42767b294b34a513c88749be00.mp4'),
    (207689, 'urusei_yatsura_2022', 'Urusei Yatsura 2022', '/api/frame/f97f8f8e5728c73e7053302e1ce04ff3.mp4')
) AS v WHERE NOT EXISTS (SELECT 1 FROM clip_tags c WHERE c.kind = 'studio' AND c.status = 'accepted' AND c.tag = 'david_production' AND c.series = v.column2)
ON CONFLICT (clip, tag) DO UPDATE SET kind = 'studio', status = 'accepted', series = excluded.series, decided_at = excluded.decided_at WHERE clip_tags.status = 'waiting';

-- Shin-Ei Animation
INSERT INTO clip_tags (clip, tag, kind, status, user_id, series, title, image, created_at, decided_at)
SELECT v.column1, 'shin-ei_animation', 'studio', 'accepted', NULL, v.column2, v.column3, v.column4, 1798655302, 1798655302 FROM (VALUES
    (180327, 'crayon_shin-chan_shrouded_in_mystery!_the_flowers_of_tenkazu_academy', 'Crayon Shin-Chan Shrouded In Mystery! The Flowers Of Tenkazu Academy', '/api/frame/39a6195147883a28beae481ab7ca4eb0.mp4'),
    (61530, 'crayon_shin-chan:_the_storm_called_the_jungle', 'Crayon Shin-Chan: The Storm Called The Jungle', '/api/frame/4cc37d1d7d9953c9917369fde4abe019.mp4'),
    (271268, 'crayon_shinchan_crash!_rakuga_kingdom_and_almost_four_heroes', 'Crayon Shinchan Crash! Rakuga Kingdom And Almost Four Heroes', '/api/frame/13702b3e16fd966ad57796c6047ed3c5.mp4'),
    (244965, 'crayon_shinchan_mononoke_ninja_chinpūden', 'Crayon Shinchan Mononoke Ninja Chinpūden', '/api/frame/ebd43e462bd4f07282ce4e4e035f5f77.mp4'),
    (277582, 'crayon_shinchan_our_dinosaur_diary', 'Crayon Shinchan Our Dinosaur Diary', '/api/frame/e46eff0766c67e8a3537450e7349107f.mp4'),
    (301968, 'crayon_shinchan_super_hot!_the_spicy_kasukabe_dancers', 'Crayon Shinchan Super Hot! The Spicy Kasukabe Dancers', '/api/frame/cc9e9eb9a886abf10cd95315c9bed6dd.mp4'),
    (185298, 'crayon_shinchan:_action_kamen_vs_leotard_devil', 'Crayon Shinchan: Action Kamen Vs Leotard Devil', '/api/frame/087b8e05782fd6f4f209ceedaebd09fd.mp4'),
    (7858, 'crayon_shinchan:_arashi_wo_yobu_eikou_no_yakiniku_road', 'Crayon Shinchan: Arashi Wo Yobu Eikou No Yakiniku Road', '/api/frame/5b373ae8946eb338b19d62bcdc1aaf35.mp4'),
    (26166, 'crayon_shinchan:_the_adult_empire_strikes_back', 'Crayon Shinchan: The Adult Empire Strikes Back', '/api/frame/ff6434797fba2913ff7229512ab55f0b.mp4'),
    (185515, 'crayon_shinchan:_the_secret_treasure_of_buri_buri_kingdom', 'Crayon Shinchan: The Secret Treasure Of Buri Buri Kingdom', '/api/frame/9be554a05af1414557939c646e4d5faf.mp4'),
    (186461, 'crayon_shinchan:_unkokusai''s_ambition', 'Crayon Shinchan: Unkokusai''s Ambition', '/api/frame/d6b5919e3507580ea22b36797fb6e87f.mp4'),
    (308556, 'doraemon', 'Doraemon', '/api/frame/ee7c9f32168419f0fb0cd3228e232b10.mp4')
) AS v WHERE NOT EXISTS (SELECT 1 FROM clip_tags c WHERE c.kind = 'studio' AND c.status = 'accepted' AND c.tag = 'shin-ei_animation' AND c.series = v.column2)
ON CONFLICT (clip, tag) DO UPDATE SET kind = 'studio', status = 'accepted', series = excluded.series, decided_at = excluded.decided_at WHERE clip_tags.status = 'waiting';

-- Nippon Animation
INSERT INTO clip_tags (clip, tag, kind, status, user_id, series, title, image, created_at, decided_at)
SELECT v.column1, 'nippon_animation', 'studio', 'accepted', NULL, v.column2, v.column3, v.column4, 1798655302, 1798655302 FROM (VALUES
    (202188, 'anne_of_green_gables', 'Anne Of Green Gables', '/api/frame/d2000f7f54182f867545ddfac74033e2.mp4'),
    (14977, 'araiguma_rascal', 'Araiguma Rascal', '/api/frame/7490e29ec3232a9602818bb885d4d63f.mp4'),
    (138947, 'flanders_no_inu', 'Flanders No Inu', '/api/frame/15c9061e1007aec9ae3830a12d5a6d8b.mp4'),
    (118014, 'haha_wo_tazunete_sanzenri', 'Haha Wo Tazunete Sanzenri', '/api/frame/d824645255c062ce593285235bdecc06.mp4'),
    (151927, 'hunter_x_hunter_1999 season:1', 'Hunter X Hunter 1999 Season 1', '/api/frame/58e94a43fdf654d90a1fedaaf00dace0.mp4'),
    (194276, 'hunter_x_hunter_greed_island', 'Hunter X Hunter Greed Island', '/api/frame/c079d2a7f5be60f009039e2687df4cfa.mp4'),
    (206899, 'konnichiwa_anne:_before_green_gables', 'Konnichiwa Anne: Before Green Gables', '/api/frame/c9ab62a36bf267da6d2bc5ad948a5fa3.mp4'),
    (266222, 'mirai_shounen_conan', 'Mirai Shounen Conan', '/api/frame/3dd6076174493167740f7b116a1170c9.mp4'),
    (148488, 'perrine_monogatari', 'Perrine Monogatari', '/api/frame/24299aea0125e572b8cae616ee9998e0.mp4'),
    (126631, 'tom_sawyer_no_bouken', 'Tom Sawyer No Bouken', '/api/frame/97f2a376cebbd48997f4ac7b53399007.mp4')
) AS v WHERE NOT EXISTS (SELECT 1 FROM clip_tags c WHERE c.kind = 'studio' AND c.status = 'accepted' AND c.tag = 'nippon_animation' AND c.series = v.column2)
ON CONFLICT (clip, tag) DO UPDATE SET kind = 'studio', status = 'accepted', series = excluded.series, decided_at = excluded.decided_at WHERE clip_tags.status = 'waiting';

-- Wit Studio
INSERT INTO clip_tags (clip, tag, kind, status, user_id, series, title, image, created_at, decided_at)
SELECT v.column1, 'wit_studio', 'studio', 'accepted', NULL, v.column2, v.column3, v.column4, 1798655302, 1798655302 FROM (VALUES
    (279776, 'moonrise', 'Moonrise', '/api/frame/0ba10cb16951996d2476b667970b14dc.mp4'),
    (182379, 'ousama_ranking', 'Ousama Ranking', '/api/frame/2c6e00e8a530d709de922ddfc8f28a17.mp4'),
    (225551, 'ousama_ranking:_yuuki_no_takarabako', 'Ousama Ranking: Yuuki No Takarabako', '/api/frame/5afa11921e0b4a8061bfd2f3df01597c.mp4'),
    (280995, 'shin_samurai-den_yaiba', 'Shin Samurai-Den Yaiba', '/api/frame/8cf0173cf4f1e4bdd678a2044b43b930.mp4'),
    (162121, 'shingeki_no_kyojin season:1', 'Shingeki No Kyojin Season 1', '/api/frame/57fe5f8cbe531768e0cd6366def236d2.mp4'),
    (222405, 'shingeki_no_kyojin season:2', 'Shingeki No Kyojin Season 2', '/api/frame/b4c314b95a644aded9d50436e1f48389.mp4'),
    (198240, 'shingeki_no_kyojin season:3', 'Shingeki No Kyojin Season 3', '/api/frame/f6387e139717af0a8ee776b3c0c44d94.mp4'),
    (174518, 'shingeki_no_kyojin_(ova)', 'Shingeki No Kyojin (Ova)', '/api/frame/2fafdd1401ce986b3b322e835c1c8fe7.mp4'),
    (172532, 'shingeki_no_kyojin_no_regrets', 'Shingeki No Kyojin No Regrets', '/api/frame/b7f29fb4c37d6006739c4ad14a848c0a.mp4'),
    (261642, 'suicide_squad_isekai', 'Suicide Squad Isekai', '/api/frame/9c491b28f7bd92e32ebacaa565893cc8.mp4')
) AS v WHERE NOT EXISTS (SELECT 1 FROM clip_tags c WHERE c.kind = 'studio' AND c.status = 'accepted' AND c.tag = 'wit_studio' AND c.series = v.column2)
ON CONFLICT (clip, tag) DO UPDATE SET kind = 'studio', status = 'accepted', series = excluded.series, decided_at = excluded.decided_at WHERE clip_tags.status = 'waiting';

-- CloverWorks
INSERT INTO clip_tags (clip, tag, kind, status, user_id, series, title, image, created_at, decided_at)
SELECT v.column1, 'cloverworks', 'studio', 'accepted', NULL, v.column2, v.column3, v.column4, 1798655302, 1798655302 FROM (VALUES
    (180716, 'akebi-chan_no_sailor-fuku', 'Akebi-Chan No Sailor-Fuku', '/api/frame/8d0562fe27d0e115b91703da8712d0fc.mp4'),
    (209514, 'bocchi_the_rock!', 'Bocchi The Rock!', '/api/frame/63b2deb1313425ac21a1400b85782e27.mp4'),
    (202956, 'fate/grand_order:_zettai_majuu_sensen_babylonia', 'FGO: Zettai Majuu Sensen Babylonia', '/api/frame/b90acef6b574ded16a89fab7d20e0206.mp4'),
    (283193, 'kireigoto', 'Kireigoto', '/api/frame/c150bb53533c4cfe12e97a7eed15d20b.mp4'),
    (105173, 'persona_5:_the_animation', 'Persona 5: The Animation', '/api/frame/c841049386a85135794e2e69b8f01401.mp4'),
    (181485, 'sono_bisque_doll_wa_koi_wo_suru', 'Sono Bisque Doll Wa Koi Wo Suru', '/api/frame/8b6fbc86b42d53e55144b3b9c2505b8f.mp4'),
    (264582, 'the_elusive_samurai', 'The Elusive Samurai', '/api/frame/dba163eab23d407d2688819e73cbcf94.mp4'),
    (296381, 'wind_breaker', 'Wind Breaker', '/api/frame/feb182bb9bf7006500e2ec072b5e754b.mp4'),
    (143565, 'wonder_egg_priority', 'Wonder Egg Priority', '/api/frame/4ddf87e55bc4000169e8df4eaa2445e5.mp4')
) AS v WHERE NOT EXISTS (SELECT 1 FROM clip_tags c WHERE c.kind = 'studio' AND c.status = 'accepted' AND c.tag = 'cloverworks' AND c.series = v.column2)
ON CONFLICT (clip, tag) DO UPDATE SET kind = 'studio', status = 'accepted', series = excluded.series, decided_at = excluded.decided_at WHERE clip_tags.status = 'waiting';

-- Satelight
INSERT INTO clip_tags (clip, tag, kind, status, user_id, series, title, image, created_at, decided_at)
SELECT v.column1, 'satelight', 'studio', 'accepted', NULL, v.column2, v.column3, v.column4, 1798655302, 1798655302 FROM (VALUES
    (223333, 'macross_delta', 'Macross Delta', '/api/frame/c659a68fd020422af51063e09f5f8468.mp4'),
    (266408, 'macross_frontier', 'Macross Frontier', '/api/frame/012934f1be8a241d0db635fe8fd515ba.mp4'),
    (186078, 'macross_zero', 'Macross Zero', '/api/frame/5a0bdd053d3195a82cdf09a3904cfc37.mp4'),
    (113322, 'noein', 'Noein', '/api/frame/030b44ff241ea90e986a0e7d40c1dc3a.mp4'),
    (208927, 'senki_zesshou_symphogear_axz', 'Senki Zesshou Symphogear Axz', '/api/frame/c6577551973fbc70e7e65e2938ea3834.mp4'),
    (309050, 'senki_zesshou_symphogear_g', 'Senki Zesshou Symphogear G', '/api/frame/c2c01de31c8e966eec7e3f1b153c4918.mp4'),
    (201698, 'senki_zesshou_symphogear_gx', 'Senki Zesshou Symphogear Gx', '/api/frame/77c2f73ff3bbc7eb74c48d8f182797fd.mp4'),
    (103723, 'senki_zesshou_symphogear_xv', 'Senki Zesshou Symphogear Xv', '/api/frame/241787f2c5f924f118c18bf8a3d44cfc.mp4'),
    (251979, 'shugo_chara', 'Shugo Chara', '/api/frame/842b0e21d359a1c531c674324feabafa.mp4')
) AS v WHERE NOT EXISTS (SELECT 1 FROM clip_tags c WHERE c.kind = 'studio' AND c.status = 'accepted' AND c.tag = 'satelight' AND c.series = v.column2)
ON CONFLICT (clip, tag) DO UPDATE SET kind = 'studio', status = 'accepted', series = excluded.series, decided_at = excluded.decided_at WHERE clip_tags.status = 'waiting';

-- Studio Trigger
INSERT INTO clip_tags (clip, tag, kind, status, user_id, series, title, image, created_at, decided_at)
SELECT v.column1, 'studio_trigger', 'studio', 'accepted', NULL, v.column2, v.column3, v.column4, 1798655302, 1798655302 FROM (VALUES
    (239348, 'cyberpunk:_edgerunners', 'Cyberpunk: Edgerunners', '/api/frame/6f2322a018ccf6eb11fd5cb456738b21.mp4'),
    (319732, 'cyberpunk:_edgerunners_season_2', 'Cyberpunk: Edgerunners Season 2', '/api/frame/2728b126623f865acbe45028fba9011b.mp4'),
    (250061, 'dungeon_meshi', 'Dungeon Meshi', '/api/frame/6fec92b3bc0a651b2dd7ed06e3d74448.mp4'),
    (240504, 'gridman_universe', 'Gridman Universe', '/api/frame/6c79d566824943e8da3ea48555596662.mp4'),
    (138879, 'kill_la_kill', 'Kill La Kill', '/api/frame/a793c83d4a39d2e04ff52476ba824bb7.mp4'),
    (199489, 'little_witch_academia', 'Little Witch Academia', '/api/frame/34e0f5ac05a4faeb2a9bfc19c61c910a.mp4'),
    (289639, 'new_panty_and_stocking_with_garterbelt', 'New Panty & Stocking', '/api/frame/c9c11bf75a2661045bcd5e1f66b1a4fb.mp4'),
    (156625, 'ssss_dynazenon', 'Ssss Dynazenon', '/api/frame/913322408e0b8ea7c9b22f9e879c4815.mp4'),
    (229926, 'ssss_gridman', 'Ssss Gridman', '/api/frame/06a097add49c9134d92d231d5f5ab620.mp4')
) AS v WHERE NOT EXISTS (SELECT 1 FROM clip_tags c WHERE c.kind = 'studio' AND c.status = 'accepted' AND c.tag = 'studio_trigger' AND c.series = v.column2)
ON CONFLICT (clip, tag) DO UPDATE SET kind = 'studio', status = 'accepted', series = excluded.series, decided_at = excluded.decided_at WHERE clip_tags.status = 'waiting';

-- 8bit
INSERT INTO clip_tags (clip, tag, kind, status, user_id, series, title, image, created_at, decided_at)
SELECT v.column1, '8-bit', 'studio', 'accepted', NULL, v.column2, v.column3, v.column4, 1798655302, 1798655302 FROM (VALUES
    (253917, 'mahouka_koukou_no_rettousei_season_3', 'Mahouka Season 3', '/api/frame/898189208d00985bf16ddd132adf28e2.mp4'),
    (258911, 'mahouka_koukou_no_rettousei:_raihousha_hen', 'Mahouka: Raihousha Hen', '/api/frame/e29124fb67a18ca10af1f14747a0aa42.mp4'),
    (216356, 'tensei_shitara_slime_datta_ken', 'Tensura', '/api/frame/b4a04b94acd58d2f3014b3a9f3add4e8.mp4'),
    (48191, 'yama_no_susume', 'Yama No Susume', '/api/frame/4e27a723fce6daa87589932f9a5da97b.mp4'),
    (219676, 'yama_no_susume:_next_summit', 'Yama No Susume: Next Summit', '/api/frame/12933ddee51f6c9aa3293434df609d8e.mp4'),
    (42700, 'yama_no_susume:_omoide_present', 'Yama No Susume: Omoide Present', '/api/frame/d729c92a1d7e8a0d02f58a590cb31151.mp4'),
    (202989, 'yama_no_susume:_second_season', 'Yama No Susume: Second Season', '/api/frame/f482b7f3d07deec5c3a6edc4343727e0.mp4'),
    (205857, 'yama_no_susume:_third_season', 'Yama No Susume: Third Season', '/api/frame/3f51fa29735c5c6ec5c3091ead2699c6.mp4')
) AS v WHERE NOT EXISTS (SELECT 1 FROM clip_tags c WHERE c.kind = 'studio' AND c.status = 'accepted' AND c.tag = '8-bit' AND c.series = v.column2)
ON CONFLICT (clip, tag) DO UPDATE SET kind = 'studio', status = 'accepted', series = excluded.series, decided_at = excluded.decided_at WHERE clip_tags.status = 'waiting';

-- AIC
INSERT INTO clip_tags (clip, tag, kind, status, user_id, series, title, image, created_at, decided_at)
SELECT v.column1, 'aic', 'studio', 'accepted', NULL, v.column2, v.column3, v.column4, 1798655302, 1798655302 FROM (VALUES
    (140693, 'mahou_shoujo_pretty_sammy', 'Mahou Shoujo Pretty Sammy', '/api/frame/1a7b42f166882c072a4cf4c50bcca254.mp4'),
    (117070, 'mahou_shoujo_pretty_sammy_(tv)', 'Mahou Shoujo Pretty Sammy (Tv)', '/api/frame/5a6f9fd657fd9f064d359fd4719c4951.mp4'),
    (46006, 'sdf_macross_ii:_lovers_again', 'Sdf Macross II: Lovers Again', '/api/frame/1a153da74a82cf2a1c81607321c76b97.mp4'),
    (113655, 'tenchi_in_tokyo', 'Tenchi In Tokyo', '/api/frame/c7c2d9f11f900af08c651857c571603e.mp4'),
    (104142, 'tenchi_muyo_in_love', 'Tenchi Muyo In Love', '/api/frame/917aa56b4fcfcdaa003fcc21e8aee311.mp4'),
    (242546, 'tenchi_muyo_ryo_ohki', 'Tenchi Muyo Ryo Ohki', '/api/frame/62498178e8e429bd9b519dd33864ddbb.mp4'),
    (208056, 'tenchi_muyo_universe', 'Tenchi Muyo Universe', '/api/frame/7e8c1cdf9265d2b24dc6eabf81edfbac.mp4'),
    (152182, 'the_hakkenden', 'The Hakkenden', '/api/frame/1ee6512551e4dfedb40dd1eaf63de914.mp4')
) AS v WHERE NOT EXISTS (SELECT 1 FROM clip_tags c WHERE c.kind = 'studio' AND c.status = 'accepted' AND c.tag = 'aic' AND c.series = v.column2)
ON CONFLICT (clip, tag) DO UPDATE SET kind = 'studio', status = 'accepted', series = excluded.series, decided_at = excluded.decided_at WHERE clip_tags.status = 'waiting';

-- Studio Gallop
INSERT INTO clip_tags (clip, tag, kind, status, user_id, series, title, image, created_at, decided_at)
SELECT v.column1, 'studio_gallop', 'studio', 'accepted', NULL, v.column2, v.column3, v.column4, 1798655302, 1798655302 FROM (VALUES
    (33228, 'yu-gi-oh!_~chouyuugou!_toki_wo_koeta_kizuna~', 'Yu-Gi-Oh! ~chouyuugou! Toki Wo Koeta Kizuna~', '/api/frame/8045386688ada11556bb8e948d1fe143.mp4'),
    (181890, 'yu-gi-oh!_5d''s', 'Yu-Gi-Oh! 5d''s', '/api/frame/4fca3e4705eb83c98a0c0c0d3f07e6c9.mp4'),
    (34834, 'yu-gi-oh!_arc_v', 'Yu-Gi-Oh! Arc V', '/api/frame/07772232b8ffbd5b3c66c758fc022a24.mp4'),
    (144609, 'yu-gi-oh!_duel_monsters', 'Yu-Gi-Oh! Duel Monsters', '/api/frame/387a2aaefc48a410c95af2d7315c869c.mp4'),
    (185128, 'yu-gi-oh!_gx', 'Yu-Gi-Oh! Gx', '/api/frame/8d3d64d566871b63d7070b765d07acbf.mp4'),
    (119615, 'yu-gi-oh!_vrains', 'Yu-Gi-Oh! Vrains', '/api/frame/64392e0a6b317773927264879d7bbcd7.mp4'),
    (206671, 'yu-gi-oh!_zexal', 'Yu-Gi-Oh! Zexal', '/api/frame/e7eeb2ec5fd082ebaa48ed2f555fe9e3.mp4'),
    (189631, 'yu-gi-oh!_zexal_ii', 'Yu-Gi-Oh! Zexal II', '/api/frame/494ffe152e88895be591598139185a52.mp4')
) AS v WHERE NOT EXISTS (SELECT 1 FROM clip_tags c WHERE c.kind = 'studio' AND c.status = 'accepted' AND c.tag = 'studio_gallop' AND c.series = v.column2)
ON CONFLICT (clip, tag) DO UPDATE SET kind = 'studio', status = 'accepted', series = excluded.series, decided_at = excluded.decided_at WHERE clip_tags.status = 'waiting';

-- Tatsunoko Production
INSERT INTO clip_tags (clip, tag, kind, status, user_id, series, title, image, created_at, decided_at)
SELECT v.column1, 'tatsunoko_production', 'studio', 'accepted', NULL, v.column2, v.column3, v.column4, 1798655302, 1798655302 FROM (VALUES
    (156664, 'gatchaman', 'Gatchaman', '/api/frame/64e1309d8537bd1dcbf24bdcf70eace2.mp4'),
    (225412, 'gatchaman_crowds', 'Gatchaman Crowds', '/api/frame/438ab00e06edb42bd21344e8f9404afe.mp4'),
    (264268, 'gatchaman_crowds_insight', 'Gatchaman Crowds Insight', '/api/frame/5b49da2cde955be21baab4747dd83201.mp4'),
    (150310, 'kagaku_ninjatai_gatchaman', 'Kagaku Ninjatai Gatchaman', '/api/frame/bd60c286590f01f07b82afce35ffe1ec.mp4'),
    (281281, 'ping_pong', 'Ping Pong', '/api/frame/3f0c7ea737a9cc9a90422c6d912ac269.mp4'),
    (87546, 'psycho_pass_2', 'Psycho Pass 2', '/api/frame/a5863d47bc43104e1762f360bf7a935b.mp4'),
    (167006, 'yozakura_quartet_hana_no_uta', 'Yozakura Quartet Hana No Uta', '/api/frame/6f861ac225de80cd41b8acf2ceaa9d60.mp4'),
    (167109, 'yozakura_quartet_tsuki_ni_naku', 'Yozakura Quartet Tsuki Ni Naku', '/api/frame/4e74319be746d5cb87328f9eba858e76.mp4')
) AS v WHERE NOT EXISTS (SELECT 1 FROM clip_tags c WHERE c.kind = 'studio' AND c.status = 'accepted' AND c.tag = 'tatsunoko_production' AND c.series = v.column2)
ON CONFLICT (clip, tag) DO UPDATE SET kind = 'studio', status = 'accepted', series = excluded.series, decided_at = excluded.decided_at WHERE clip_tags.status = 'waiting';

-- Ashi Productions
INSERT INTO clip_tags (clip, tag, kind, status, user_id, series, title, image, created_at, decided_at)
SELECT v.column1, 'ashi_productions', 'studio', 'accepted', NULL, v.column2, v.column3, v.column4, 1798655302, 1798655302 FROM (VALUES
    (314873, 'cutey_honey_universe', 'Cutey Honey Universe', '/api/frame/1c84fa9683f6aabea701bb4732bf9d21.mp4'),
    (28258, 'machine_robo:_revenge_of_cronos', 'Machine Robo: Revenge Of Cronos', '/api/frame/6fc731328d20c55d80b63d344062d639.mp4'),
    (108103, 'macross_dynamite_7', 'Macross Dynamite 7', '/api/frame/898c5c23b755f97bcd1b197347f01206.mp4'),
    (226042, 'ng_knight_ramune_&_40', 'Ng Knight Ramune & 40', '/api/frame/0575f6192c55929939fda6535aad932f.mp4'),
    (218428, 'rockman_hoshi_ni_negai_o', 'Rockman Hoshi Ni Negai O', '/api/frame/b34add871f5afeaf2bd5ae9cf49f0bd9.mp4'),
    (227084, 'vs_knight_ramune_&_40_fire', 'Vs Knight Ramune & 40 Fire', '/api/frame/00b4c0862f7b208e6ea74cce6bebdddf.mp4'),
    (192632, 'vs_knight_ramune_&_40_fresh', 'Vs Knight Ramune & 40 Fresh', '/api/frame/07a00969615086907b87d651e414daed.mp4')
) AS v WHERE NOT EXISTS (SELECT 1 FROM clip_tags c WHERE c.kind = 'studio' AND c.status = 'accepted' AND c.tag = 'ashi_productions' AND c.series = v.column2)
ON CONFLICT (clip, tag) DO UPDATE SET kind = 'studio', status = 'accepted', series = excluded.series, decided_at = excluded.decided_at WHERE clip_tags.status = 'waiting';

-- Kinema Citrus
INSERT INTO clip_tags (clip, tag, kind, status, user_id, series, title, image, created_at, decided_at)
SELECT v.column1, 'kinema_citrus', 'studio', 'accepted', NULL, v.column2, v.column3, v.column4, 1798655302, 1798655302 FROM (VALUES
    (257996, 'made_in_abyss', 'Made In Abyss', '/api/frame/6aa46ad6bc6bf45ed5ad5b18c4377448.mp4'),
    (133090, 'made_in_abyss:_fukaki_tamashii_no_reimei', 'Made In Abyss: Fukaki Tamashii No Reimei', '/api/frame/9985f9c228d00a36d805ad49b11f4f33.mp4'),
    (213967, 'made_in_abyss:_retsujitsu_no_ougonkyo', 'Made In Abyss: Retsujitsu No Ougonkyo', '/api/frame/5a275c79c003355d8dd03172236aa311.mp4'),
    (310122, 'sayonara_lara', 'Sayonara Lara', '/api/frame/51926996e89d23b717dfa284bc2e1481.mp4'),
    (214047, 'tate_no_yuusha_no_nariagari', 'Shield Hero', '/api/frame/1fe65feee034903b40322f052078cdf0.mp4'),
    (270146, 'tate_no_yuusha_no_nariagari_season_3', 'Shield Hero Season 3', '/api/frame/54a7abff93d2567eefe26441b1d39347.mp4'),
    (288601, 'tate_no_yuusha_no_nariagari_season_4', 'Shield Hero Season 4', '/api/frame/04ebe5d675eca4195482147ea5872d86.mp4')
) AS v WHERE NOT EXISTS (SELECT 1 FROM clip_tags c WHERE c.kind = 'studio' AND c.status = 'accepted' AND c.tag = 'kinema_citrus' AND c.series = v.column2)
ON CONFLICT (clip, tag) DO UPDATE SET kind = 'studio', status = 'accepted', series = excluded.series, decided_at = excluded.decided_at WHERE clip_tags.status = 'waiting';

-- White Fox
INSERT INTO clip_tags (clip, tag, kind, status, user_id, series, title, image, created_at, decided_at)
SELECT v.column1, 'white_fox', 'studio', 'accepted', NULL, v.column2, v.column3, v.column4, 1798655302, 1798655302 FROM (VALUES
    (253205, 're:_zero_kara_hajimeru_isekai_seikatsu', 'Re:Zero', '/api/frame/0f7a16c6329896a2fe578419369eea0a.mp4'),
    (135937, 're:_zero_kara_hajimeru_isekai_seikatsu_season_2', 'Re:Zero Season 2', '/api/frame/2ec6550e50e7413682b128f9387ced53.mp4'),
    (286238, 're:_zero_kara_hajimeru_isekai_seikatsu_season_3', 'Re:Zero Season 3', '/api/frame/bc05ff324a588c64e01bcc428eacff27.mp4'),
    (323695, 're:_zero_kara_hajimeru_isekai_seikatsu_season_4', 'Re:Zero Season 4', '/api/frame/32c01d5945a0a8b08466a0d3f43a243c.mp4'),
    (247066, 'sengoku_youko', 'Sengoku Youko', '/api/frame/79948228b0755661e6e1cda44249878b.mp4'),
    (224922, 'utawarerumono_itsuwari_no_kamen', 'Utawarerumono Itsuwari No Kamen', '/api/frame/8264bb94458b4cbc96840e56bb5f648b.mp4'),
    (203715, 'utawarerumono:_futari_no_hakuoro', 'Utawarerumono: Futari No Hakuoro', '/api/frame/4a8e09eecae81ade663e3826525d5bc0.mp4')
) AS v WHERE NOT EXISTS (SELECT 1 FROM clip_tags c WHERE c.kind = 'studio' AND c.status = 'accepted' AND c.tag = 'white_fox' AND c.series = v.column2)
ON CONFLICT (clip, tag) DO UPDATE SET kind = 'studio', status = 'accepted', series = excluded.series, decided_at = excluded.decided_at WHERE clip_tags.status = 'waiting';

-- Actas
INSERT INTO clip_tags (clip, tag, kind, status, user_id, series, title, image, created_at, decided_at)
SELECT v.column1, 'actas', 'studio', 'accepted', NULL, v.column2, v.column3, v.column4, 1798655302, 1798655302 FROM (VALUES
    (228239, 'girls_und_panzer', 'Girls Und Panzer', '/api/frame/50710b84f799f89f6012dc8c68a2e875.mp4'),
    (231454, 'girls_und_panzer_das_finale', 'Girls Und Panzer Das Finale', '/api/frame/ca3d1748c40917bf58e4e22ecc240cdb.mp4'),
    (231315, 'girls_und_panzer_der_film', 'Girls Und Panzer Der Film', '/api/frame/f7bc15118fb385515f3f3c124ff03c2a.mp4'),
    (222510, 'mazinkaiser_skl', 'Mazinkaiser Skl', '/api/frame/98badd8d1d9c617a363aa00c5052c663.mp4'),
    (44974, 'tales_of_phantasia:_the_animation', 'Tales Of Phantasia: The Animation', '/api/frame/28b44506b312d998a5135b17b8214b1b.mp4'),
    (67732, 'transformers:_armada', 'Transformers: Armada', '/api/frame/4b832f499b8d54fe3e45798a82b180df.mp4')
) AS v WHERE NOT EXISTS (SELECT 1 FROM clip_tags c WHERE c.kind = 'studio' AND c.status = 'accepted' AND c.tag = 'actas' AND c.series = v.column2)
ON CONFLICT (clip, tag) DO UPDATE SET kind = 'studio', status = 'accepted', series = excluded.series, decided_at = excluded.decided_at WHERE clip_tags.status = 'waiting';

-- CygamesPictures
INSERT INTO clip_tags (clip, tag, kind, status, user_id, series, title, image, created_at, decided_at)
SELECT v.column1, 'cygamespictures', 'studio', 'accepted', NULL, v.column2, v.column3, v.column4, 1798655302, 1798655302 FROM (VALUES
    (184090, 'princess_connect_re:dive_tv', 'Princess Connect Tv', '/api/frame/3126a13191666dc4d5d7e157b3c9beb2.mp4'),
    (249445, 'the_idolmaster_cinderella_girls_u149', 'Cinderella Girls U149', '/api/frame/9b27f1fdb4576a7ee63a1e90577f892e.mp4'),
    (309478, 'the_world_is_dancing', 'The World Is Dancing', '/api/frame/f8eae650292157208c6099d3db56ed3b.mp4'),
    (282671, 'uma_musume_cinderella_gray', 'Uma Musume Cinderella Gray', '/api/frame/1ffc8d39d5ad96cf3ee7e6bb2711dc34.mp4'),
    (277393, 'uma_musume_pretty_derby_beginning_of_a_new_era', 'Uma Musume Beginning Of A New Era', '/api/frame/acbe534798efd42babbaa54d7ba1436d.mp4'),
    (274707, 'uma_musume_pretty_derby_road_to_the_top', 'Uma Musume Road To The Top', '/api/frame/78450c6cbb36f64c8effdec873a43484.mp4')
) AS v WHERE NOT EXISTS (SELECT 1 FROM clip_tags c WHERE c.kind = 'studio' AND c.status = 'accepted' AND c.tag = 'cygamespictures' AND c.series = v.column2)
ON CONFLICT (clip, tag) DO UPDATE SET kind = 'studio', status = 'accepted', series = excluded.series, decided_at = excluded.decided_at WHERE clip_tags.status = 'waiting';

-- Science SARU
INSERT INTO clip_tags (clip, tag, kind, status, user_id, series, title, image, created_at, decided_at)
SELECT v.column1, 'science_saru', 'studio', 'accepted', NULL, v.column2, v.column3, v.column4, 1798655302, 1798655302 FROM (VALUES
    (267051, 'dandadan', 'Dandadan', '/api/frame/a5ddf46227251e8f960ca7e0a16013c8.mp4'),
    (119116, 'devilman_crybaby', 'Devilman Crybaby', '/api/frame/913be8c5be649b861ccad7d25685a044.mp4'),
    (265712, 'eizouken_ni_wa_te_wo_dasu_na!', 'Eizouken Ni Wa Te Wo Dasu Na!', '/api/frame/b0f6933d919ea72217359e6f280fee91.mp4'),
    (242529, 'scott_pilgrim_takes_off', 'Scott Pilgrim Takes Off', '/api/frame/c904610be918ee6e0e164d25f4cbf55f.mp4'),
    (104600, 'super_shiro', 'Super Shiro', '/api/frame/ffeb56d4cb60c2a5a3a3ba2bb5e36f1d.mp4'),
    (311237, 'the_ghost_in_the_shell', 'The Ghost In The Shell', '/api/frame/377ba93ba2d9aec3890e4a21d33ebd2b.mp4')
) AS v WHERE NOT EXISTS (SELECT 1 FROM clip_tags c WHERE c.kind = 'studio' AND c.status = 'accepted' AND c.tag = 'science_saru' AND c.series = v.column2)
ON CONFLICT (clip, tag) DO UPDATE SET kind = 'studio', status = 'accepted', series = excluded.series, decided_at = excluded.decided_at WHERE clip_tags.status = 'waiting';

-- Xebec
INSERT INTO clip_tags (clip, tag, kind, status, user_id, series, title, image, created_at, decided_at)
SELECT v.column1, 'xebec', 'studio', 'accepted', NULL, v.column2, v.column3, v.column4, 1798655302, 1798655302 FROM (VALUES
    (236245, 'full_metal_panic_invisible_victory', 'Full Metal Panic Invisible Victory', '/api/frame/74bad78a9e6a39401df2d27f09d3b1c6.mp4'),
    (56170, 'rockman_exe', 'Rockman Exe', '/api/frame/2be325523538193de15f054eb7f8d5cd.mp4'),
    (174829, 'ryuusei_no_rockman', 'Ryuusei No Rockman', '/api/frame/db8e193228b7d4ebf4c827cf26e84a29.mp4'),
    (175477, 'tales_of_eternia', 'Tales Of Eternia', '/api/frame/dbda63fb2991acfef372feaedab81612.mp4'),
    (276595, 'uchuu_senkan_yamato_2199:_hoshi-meguru_hakobune', 'Uchuu Senkan Yamato 2199: Hoshi-Meguru Hakobune', '/api/frame/a0a8a53ce35afbee149042226ed3bb90.mp4'),
    (254738, 'uchuu_senkan_yamato_2202', 'Uchuu Senkan Yamato 2202', '/api/frame/7503000b77477428fa25bfed49c5fbff.mp4')
) AS v WHERE NOT EXISTS (SELECT 1 FROM clip_tags c WHERE c.kind = 'studio' AND c.status = 'accepted' AND c.tag = 'xebec' AND c.series = v.column2)
ON CONFLICT (clip, tag) DO UPDATE SET kind = 'studio', status = 'accepted', series = excluded.series, decided_at = excluded.decided_at WHERE clip_tags.status = 'waiting';

-- Gainax
INSERT INTO clip_tags (clip, tag, kind, status, user_id, series, title, image, created_at, decided_at)
SELECT v.column1, 'gainax', 'studio', 'accepted', NULL, v.column2, v.column3, v.column4, 1798655302, 1798655302 FROM (VALUES
    (197461, 'panty_and_stocking_with_garterbelt', 'Panty & Stocking', '/api/frame/7e75c15bc3ea05ec042d7f4de7fb0b88.mp4'),
    (224903, 'tengen_toppa_gurren_lagann', 'Tengen Toppa Gurren Lagann', '/api/frame/5acb487f583b5637e81efe915c8ad2b2.mp4'),
    (191124, 'tengen_toppa_gurren_lagann:_gurren-hen', 'Tengen Toppa Gurren Lagann: Gurren-Hen', '/api/frame/e8dae6ba4926fd6fc1e90e54f4ef9c1f.mp4'),
    (202875, 'tengen_toppa_gurren_lagann:_lagann-hen', 'Tengen Toppa Gurren Lagann: Lagann-Hen', '/api/frame/0e15fd87dff087fc6cd4c3f677ee13ab.mp4'),
    (224510, 'top_wo_nerae_2!_diebuster', 'Top Wo Nerae 2! Diebuster', '/api/frame/662b84768a69055802f37aced08e7743.mp4')
) AS v WHERE NOT EXISTS (SELECT 1 FROM clip_tags c WHERE c.kind = 'studio' AND c.status = 'accepted' AND c.tag = 'gainax' AND c.series = v.column2)
ON CONFLICT (clip, tag) DO UPDATE SET kind = 'studio', status = 'accepted', series = excluded.series, decided_at = excluded.decided_at WHERE clip_tags.status = 'waiting';

-- Sharefun Studio
INSERT INTO clip_tags (clip, tag, kind, status, user_id, series, title, image, created_at, decided_at)
SELECT v.column1, 'sharefun_studio', 'studio', 'accepted', NULL, v.column2, v.column3, v.column4, 1798655302, 1798655302 FROM (VALUES
    (112173, 'scissor_seven', 'Scissor Seven', '/api/frame/e20cb9ffd568e97f312917e99c43b2f5.mp4'),
    (122439, 'scissor_seven_s2', 'Scissor Seven S2', '/api/frame/702b6b3026c1e9e4ebbb0e62f5f564ff.mp4'),
    (143669, 'scissor_seven_s3', 'Scissor Seven S3', '/api/frame/578e07b8475373732bb7f785da442a9c.mp4'),
    (237915, 'scissor_seven_s4', 'Scissor Seven S4', '/api/frame/39a5639bfc646cfd5285a3a43ba931c5.mp4'),
    (304698, 'scissor_seven_s5', 'Scissor Seven S5', '/api/frame/4f3c1a848f2d84cb333bf333b71040dd.mp4')
) AS v WHERE NOT EXISTS (SELECT 1 FROM clip_tags c WHERE c.kind = 'studio' AND c.status = 'accepted' AND c.tag = 'sharefun_studio' AND c.series = v.column2)
ON CONFLICT (clip, tag) DO UPDATE SET kind = 'studio', status = 'accepted', series = excluded.series, decided_at = excluded.decided_at WHERE clip_tags.status = 'waiting';

-- Studio Bind
INSERT INTO clip_tags (clip, tag, kind, status, user_id, series, title, image, created_at, decided_at)
SELECT v.column1, 'studio_bind', 'studio', 'accepted', NULL, v.column2, v.column3, v.column4, 1798655302, 1798655302 FROM (VALUES
    (245093, 'mushoku_tensei_ii:_isekai_ittara_honki_dasu', 'Mushoku Tensei II', '/api/frame/3dba6510c832b294d56cc40bf86c7eb2.mp4'),
    (309738, 'mushoku_tensei_iii:_isekai_ittara_honki_dasu', 'Mushoku Tensei III', '/api/frame/4fcea49d78c9cc7f6d972950844661c8.mp4'),
    (166488, 'mushoku_tensei:_isekai_ittara_honki_dasu', 'Mushoku Tensei', '/api/frame/2fbd55c68deca05c9aeca7b73d6949ef.mp4'),
    (214930, 'oniichan_wa_oshimai!', 'Oniichan Wa Oshimai!', '/api/frame/6faa27fd2652f07e284ce1b5f06970a4.mp4'),
    (290581, 'ruri_no_houseki', 'Ruri No Houseki', '/api/frame/7186a7a45793760d1699ffb5793d1363.mp4')
) AS v WHERE NOT EXISTS (SELECT 1 FROM clip_tags c WHERE c.kind = 'studio' AND c.status = 'accepted' AND c.tag = 'studio_bind' AND c.series = v.column2)
ON CONFLICT (clip, tag) DO UPDATE SET kind = 'studio', status = 'accepted', series = excluded.series, decided_at = excluded.decided_at WHERE clip_tags.status = 'waiting';

-- Studio KAI
INSERT INTO clip_tags (clip, tag, kind, status, user_id, series, title, image, created_at, decided_at)
SELECT v.column1, 'studio_kai', 'studio', 'accepted', NULL, v.column2, v.column3, v.column4, 1798655302, 1798655302 FROM (VALUES
    (202808, 'fuuto_pi', 'Fuuto Pi', '/api/frame/d25da38000a7112dfb30ba8519439170.mp4'),
    (163971, 'uma_musume_pretty_derby_season_2', 'Uma Musume Season 2', '/api/frame/7de042ee6e40258117b458b10f183d3e.mp4'),
    (255935, 'uma_musume_pretty_derby_season_3', 'Uma Musume Season 3', '/api/frame/29a7a787b8ee9d985115b6dacb3952d2.mp4'),
    (298356, 'yuusha_kei_ni_shosu:_choubatsu_yuusha_9004-tai_keimu_kiroku', 'Sentenced to Be a Hero', '/api/frame/6ca1a4d6533a66dc196fe3782c2c0d8c.mp4')
) AS v WHERE NOT EXISTS (SELECT 1 FROM clip_tags c WHERE c.kind = 'studio' AND c.status = 'accepted' AND c.tag = 'studio_kai' AND c.series = v.column2)
ON CONFLICT (clip, tag) DO UPDATE SET kind = 'studio', status = 'accepted', series = excluded.series, decided_at = excluded.decided_at WHERE clip_tags.status = 'waiting';

-- Studio Khara
INSERT INTO clip_tags (clip, tag, kind, status, user_id, series, title, image, created_at, decided_at)
SELECT v.column1, 'studio_khara', 'studio', 'accepted', NULL, v.column2, v.column3, v.column4, 1798655302, 1798655302 FROM (VALUES
    (239241, 'evangelion_1.0:_you_are_(not)_alone', 'Evangelion 1.0: You Are (Not) Alone', '/api/frame/acc2c91ad38f2a33aed796cdb4d76c70.mp4'),
    (122237, 'evangelion_2.0:_you_can_(not)_advance', 'Evangelion 2.0: You Can (Not) Advance', '/api/frame/da617e9661d9e2b73fb7cf2907ab5acf.mp4'),
    (217040, 'evangelion_3.0:_you_can_(not)_redo', 'Evangelion 3.0: You Can (Not) Redo', '/api/frame/7268b2af1b111aba9c5c4a819330e1ba.mp4'),
    (162070, 'evangelion_3.0+1.01:_thrice_upon_a_time', 'Evangelion 3.0+1.01: Thrice Upon A Time', '/api/frame/7531ab52343f073f2f75d7b15253db7d.mp4')
) AS v WHERE NOT EXISTS (SELECT 1 FROM clip_tags c WHERE c.kind = 'studio' AND c.status = 'accepted' AND c.tag = 'studio_khara' AND c.series = v.column2)
ON CONFLICT (clip, tag) DO UPDATE SET kind = 'studio', status = 'accepted', series = excluded.series, decided_at = excluded.decided_at WHERE clip_tags.status = 'waiting';

-- E&G Films
INSERT INTO clip_tags (clip, tag, kind, status, user_id, series, title, image, created_at, decided_at)
SELECT v.column1, 'e&g_films', 'studio', 'accepted', NULL, v.column2, v.column3, v.column4, 1798655302, 1798655302 FROM (VALUES
    (133382, 'slayers', 'Slayers', '/api/frame/c9e1f205aef2caa45182761a1a0a47c1.mp4'),
    (297128, 'slayers_next', 'Slayers Next', '/api/frame/783699bb2c9594e78dcb233b0e4d0a0a.mp4'),
    (136338, 'slayers_try', 'Slayers Try', '/api/frame/0815ac7bac92026311b4d20cdb62c79b.mp4')
) AS v WHERE NOT EXISTS (SELECT 1 FROM clip_tags c WHERE c.kind = 'studio' AND c.status = 'accepted' AND c.tag = 'e&g_films' AND c.series = v.column2)
ON CONFLICT (clip, tag) DO UPDATE SET kind = 'studio', status = 'accepted', series = excluded.series, decided_at = excluded.decided_at WHERE clip_tags.status = 'waiting';

-- M.S.C
INSERT INTO clip_tags (clip, tag, kind, status, user_id, series, title, image, created_at, decided_at)
SELECT v.column1, 'm.s.c', 'studio', 'accepted', NULL, v.column2, v.column3, v.column4, 1798655302, 1798655302 FROM (VALUES
    (161686, 'prince_of_tennis_another_story', 'Prince Of Tennis Another Story', '/api/frame/c51dab4f4a10f49f8e35f65005bbc8c9.mp4'),
    (158543, 'prince_of_tennis_zenkoku_taikai-hen', 'Prince Of Tennis Zenkoku Taikai-Hen', '/api/frame/541928e296ae27508d10ba6d730674ae.mp4'),
    (155064, 'prince_of_tennis_zenkoku_taikai-hen_semifinal', 'Prince Of Tennis Zenkoku Taikai-Hen Semifinal', '/api/frame/4a6cebb54a7189076241363f10101002.mp4')
) AS v WHERE NOT EXISTS (SELECT 1 FROM clip_tags c WHERE c.kind = 'studio' AND c.status = 'accepted' AND c.tag = 'm.s.c' AND c.series = v.column2)
ON CONFLICT (clip, tag) DO UPDATE SET kind = 'studio', status = 'accepted', series = excluded.series, decided_at = excluded.decided_at WHERE clip_tags.status = 'waiting';

-- P.A. Works
INSERT INTO clip_tags (clip, tag, kind, status, user_id, series, title, image, created_at, decided_at)
SELECT v.column1, 'p.a._works', 'studio', 'accepted', NULL, v.column2, v.column3, v.column4, 1798655302, 1798655302 FROM (VALUES
    (179269, 'bannou_yasai_ninninman', 'Bannou Yasai Ninninman', '/api/frame/1fa67be4d696f70da492567632677e2b.mp4'),
    (320429, 'maquia_-_when_the_promised_flower_blooms', 'Maquia', '/api/frame/a90bcfedc4b31987b0323b6cbc7e7eb7.mp4'),
    (21537, 'uma_musume_pretty_derby', 'Uma Musume Pretty Derby', '/api/frame/15423e238671708e6f4aac280b43444b.mp4')
) AS v WHERE NOT EXISTS (SELECT 1 FROM clip_tags c WHERE c.kind = 'studio' AND c.status = 'accepted' AND c.tag = 'p.a._works' AND c.series = v.column2)
ON CONFLICT (clip, tag) DO UPDATE SET kind = 'studio', status = 'accepted', series = excluded.series, decided_at = excluded.decided_at WHERE clip_tags.status = 'waiting';

-- Radix
INSERT INTO clip_tags (clip, tag, kind, status, user_id, series, title, image, created_at, decided_at)
SELECT v.column1, 'radix', 'studio', 'accepted', NULL, v.column2, v.column3, v.column4, 1798655302, 1798655302 FROM (VALUES
    (174731, 'sakura_taisen_monogatari:_mysterious_paris', 'Sakura Taisen Monogatari: Mysterious Paris', '/api/frame/83b154812cb3496a8f1049239c8b0eea.mp4'),
    (122616, 'sakura_taisen:_gouka_kenran', 'Sakura Taisen: Gouka Kenran', '/api/frame/ad393cbaeaf1baa5e5cf96d4e0ef42eb.mp4'),
    (123989, 'sakura_taisen:_ouka_kenran', 'Sakura Taisen: Ouka Kenran', '/api/frame/847ef694150c894a1d19ff98593cf230.mp4')
) AS v WHERE NOT EXISTS (SELECT 1 FROM clip_tags c WHERE c.kind = 'studio' AND c.status = 'accepted' AND c.tag = 'radix' AND c.series = v.column2)
ON CONFLICT (clip, tag) DO UPDATE SET kind = 'studio', status = 'accepted', series = excluded.series, decided_at = excluded.decided_at WHERE clip_tags.status = 'waiting';

-- Telecom Animation Film
INSERT INTO clip_tags (clip, tag, kind, status, user_id, series, title, image, created_at, decided_at)
SELECT v.column1, 'telecom_animation_film', 'studio', 'accepted', NULL, v.column2, v.column3, v.column4, 1798655302, 1798655302 FROM (VALUES
    (179138, 'buta', 'Buta', '/api/frame/8c077dcb5f5394e0066ea97ea9c050d4.mp4'),
    (236493, 'lupin_the_iiird_(movie_series)', 'Lupin The Iiird (Movie Series)', '/api/frame/d56079e426bda63f8feac3901f2bfff8.mp4'),
    (132760, 'sengoku_basara_judge_end', 'Sengoku Basara Judge End', '/api/frame/7d604f574b932809d579981366f9cbb1.mp4')
) AS v WHERE NOT EXISTS (SELECT 1 FROM clip_tags c WHERE c.kind = 'studio' AND c.status = 'accepted' AND c.tag = 'telecom_animation_film' AND c.series = v.column2)
ON CONFLICT (clip, tag) DO UPDATE SET kind = 'studio', status = 'accepted', series = excluded.series, decided_at = excluded.decided_at WHERE clip_tags.status = 'waiting';

-- Yumeta Company
INSERT INTO clip_tags (clip, tag, kind, status, user_id, series, title, image, created_at, decided_at)
SELECT v.column1, 'yumeta_company', 'studio', 'accepted', NULL, v.column2, v.column3, v.column4, 1798655302, 1798655302 FROM (VALUES
    (258529, 'digimon_adventure_02:_the_beginning', 'Digimon Adventure 02: The Beginning', '/api/frame/60abdac055c9a94351111945fbdf1a5f.mp4'),
    (131147, 'digimon_adventure_last_evolution_kizuna', 'Digimon Adventure Last Evolution Kizuna', '/api/frame/e5c1a9fcc0d18ec54bd14ab9199c25ad.mp4'),
    (293937, 'monster_strike_deadverse_reloaded', 'Monster Strike Deadverse Reloaded', '/api/frame/62061d93c7ae8b13773f0adb376eec27.mp4')
) AS v WHERE NOT EXISTS (SELECT 1 FROM clip_tags c WHERE c.kind = 'studio' AND c.status = 'accepted' AND c.tag = 'yumeta_company' AND c.series = v.column2)
ON CONFLICT (clip, tag) DO UPDATE SET kind = 'studio', status = 'accepted', series = excluded.series, decided_at = excluded.decided_at WHERE clip_tags.status = 'waiting';

-- APPP
INSERT INTO clip_tags (clip, tag, kind, status, user_id, series, title, image, created_at, decided_at)
SELECT v.column1, 'appp', 'studio', 'accepted', NULL, v.column2, v.column3, v.column4, 1798655302, 1798655302 FROM (VALUES
    (114108, 'jojo''s_bizarre_adventure', 'Jojo''s Bizarre Adventure', '/api/frame/558887b8ceebb109270ba3a73606a745.mp4'),
    (187470, 'street_fighter_alpha:_generations', 'Street Fighter Alpha: Generations', '/api/frame/e2d4b370bdc8930967d81ebd4e3f20fc.mp4')
) AS v WHERE NOT EXISTS (SELECT 1 FROM clip_tags c WHERE c.kind = 'studio' AND c.status = 'accepted' AND c.tag = 'appp' AND c.series = v.column2)
ON CONFLICT (clip, tag) DO UPDATE SET kind = 'studio', status = 'accepted', series = excluded.series, decided_at = excluded.decided_at WHERE clip_tags.status = 'waiting';

-- Big Firebird Cultural Media
INSERT INTO clip_tags (clip, tag, kind, status, user_id, series, title, image, created_at, decided_at)
SELECT v.column1, 'big_firebird_cultural_media', 'studio', 'accepted', NULL, v.column2, v.column3, v.column4, 1798655302, 1798655302 FROM (VALUES
    (252545, 'da_wang_rao_ming_season_2', 'Da Wang Rao Ming Season 2', '/api/frame/0ca1b99e3fd50ce05b51ab56003698e4.mp4'),
    (319330, 'da_wang_rao_ming_season_3', 'Da Wang Rao Ming Season 3', '/api/frame/72b6a668f4182b4bfc80c39b662d754b.mp4')
) AS v WHERE NOT EXISTS (SELECT 1 FROM clip_tags c WHERE c.kind = 'studio' AND c.status = 'accepted' AND c.tag = 'big_firebird_cultural_media' AND c.series = v.column2)
ON CONFLICT (clip, tag) DO UPDATE SET kind = 'studio', status = 'accepted', series = excluded.series, decided_at = excluded.decided_at WHERE clip_tags.status = 'waiting';

-- Brain's Base
INSERT INTO clip_tags (clip, tag, kind, status, user_id, series, title, image, created_at, decided_at)
SELECT v.column1, 'brains_base', 'studio', 'accepted', NULL, v.column2, v.column3, v.column4, 1798655302, 1798655302 FROM (VALUES
    (297187, 'mazinkaiser', 'Mazinkaiser', '/api/frame/897be762e21d1f8ad2a2f1b9ac1d0cb6.mp4'),
    (168219, 'new_getter_robo', 'New Getter Robo', '/api/frame/b720cce101a93ca085beaacb236730d4.mp4')
) AS v WHERE NOT EXISTS (SELECT 1 FROM clip_tags c WHERE c.kind = 'studio' AND c.status = 'accepted' AND c.tag = 'brains_base' AND c.series = v.column2)
ON CONFLICT (clip, tag) DO UPDATE SET kind = 'studio', status = 'accepted', series = excluded.series, decided_at = excluded.decided_at WHERE clip_tags.status = 'waiting';

-- Doga Kobo
INSERT INTO clip_tags (clip, tag, kind, status, user_id, series, title, image, created_at, decided_at)
SELECT v.column1, 'doga_kobo', 'studio', 'accepted', NULL, v.column2, v.column3, v.column4, 1798655302, 1798655302 FROM (VALUES
    (121765, 'new_game', 'New Game', '/api/frame/2e515a51bc2cd76577375e72616f6327.mp4'),
    (225451, 'oshi_no_ko', 'Oshi No Ko', '/api/frame/92095c2adc9cdb09bbfc21fd25b19ee1.mp4')
) AS v WHERE NOT EXISTS (SELECT 1 FROM clip_tags c WHERE c.kind = 'studio' AND c.status = 'accepted' AND c.tag = 'doga_kobo' AND c.series = v.column2)
ON CONFLICT (clip, tag) DO UPDATE SET kind = 'studio', status = 'accepted', series = excluded.series, decided_at = excluded.decided_at WHERE clip_tags.status = 'waiting';

-- Drive
INSERT INTO clip_tags (clip, tag, kind, status, user_id, series, title, image, created_at, decided_at)
SELECT v.column1, 'drive', 'studio', 'accepted', NULL, v.column2, v.column3, v.column4, 1798655302, 1798655302 FROM (VALUES
    (305008, 'kono_subarashii_sekai_ni_bakuen_wo!', 'KonoSuba: Megumin', '/api/frame/e8c56f5ab09d30c07c489dc89a15a21d.mp4'),
    (256632, 'kono_subarashii_sekai_ni_shukufuku_wo!_3', 'KonoSuba 3', '/api/frame/9da697ac3b8abcb76ead8c2143bc2ae9.mp4')
) AS v WHERE NOT EXISTS (SELECT 1 FROM clip_tags c WHERE c.kind = 'studio' AND c.status = 'accepted' AND c.tag = 'drive' AND c.series = v.column2)
ON CONFLICT (clip, tag) DO UPDATE SET kind = 'studio', status = 'accepted', series = excluded.series, decided_at = excluded.decided_at WHERE clip_tags.status = 'waiting';

-- Group TAC
INSERT INTO clip_tags (clip, tag, kind, status, user_id, series, title, image, created_at, decided_at)
SELECT v.column1, 'group_tac', 'studio', 'accepted', NULL, v.column2, v.column3, v.column4, 1798655302, 1798655302 FROM (VALUES
    (247614, 'street_fighter_ii_the_motion_picture', 'Street Fighter II The Motion Picture', '/api/frame/0af0bc336571f015e1e6d2702b47b0c2.mp4'),
    (280704, 'street_fighter_ii_v', 'Street Fighter II V', '/api/frame/ac27b7d6004c3d37deb577655cbd3dbc.mp4')
) AS v WHERE NOT EXISTS (SELECT 1 FROM clip_tags c WHERE c.kind = 'studio' AND c.status = 'accepted' AND c.tag = 'group_tac' AND c.series = v.column2)
ON CONFLICT (clip, tag) DO UPDATE SET kind = 'studio', status = 'accepted', series = excluded.series, decided_at = excluded.decided_at WHERE clip_tags.status = 'waiting';

-- Silver Link
INSERT INTO clip_tags (clip, tag, kind, status, user_id, series, title, image, created_at, decided_at)
SELECT v.column1, 'silver_link', 'studio', 'accepted', NULL, v.column2, v.column3, v.column4, 1798655302, 1798655302 FROM (VALUES
    (250571, 'fate/kaleid_liner_prisma☆illya', 'Prisma Illya', '/api/frame/f0381cd8f977db01f1222ce299aab16b.mp4'),
    (280180, 'princession_orchestra', 'Princession Orchestra', '/api/frame/32ad3f071c4b31f43f9660f97289a5b6.mp4')
) AS v WHERE NOT EXISTS (SELECT 1 FROM clip_tags c WHERE c.kind = 'studio' AND c.status = 'accepted' AND c.tag = 'silver_link' AND c.series = v.column2)
ON CONFLICT (clip, tag) DO UPDATE SET kind = 'studio', status = 'accepted', series = excluded.series, decided_at = excluded.decided_at WHERE clip_tags.status = 'waiting';

-- Soigné
INSERT INTO clip_tags (clip, tag, kind, status, user_id, series, title, image, created_at, decided_at)
SELECT v.column1, 'soigne', 'studio', 'accepted', NULL, v.column2, v.column3, v.column4, 1798655302, 1798655302 FROM (VALUES
    (308085, 'kamiina_botan_yoeru_sugata_wa_yuri_no_hana', 'Kamiina Botan', '/api/frame/05579281295b2a99a54488cc6390ba2f.mp4'),
    (309574, 'mono', 'Mono', '/api/frame/57aba00255f01f086bfa99b43522c411.mp4')
) AS v WHERE NOT EXISTS (SELECT 1 FROM clip_tags c WHERE c.kind = 'studio' AND c.status = 'accepted' AND c.tag = 'soigne' AND c.series = v.column2)
ON CONFLICT (clip, tag) DO UPDATE SET kind = 'studio', status = 'accepted', series = excluded.series, decided_at = excluded.decided_at WHERE clip_tags.status = 'waiting';

-- Studio 3Hz
INSERT INTO clip_tags (clip, tag, kind, status, user_id, series, title, image, created_at, decided_at)
SELECT v.column1, 'studio_3hz', 'studio', 'accepted', NULL, v.column2, v.column3, v.column4, 1798655302, 1798655302 FROM (VALUES
    (202238, 'flip_flappers', 'Flip Flappers', '/api/frame/354999a3755e524dc79d29f8472c8a39.mp4'),
    (271113, 'sword_art_online_alternative:_gun_gale_online', 'SAO: Gun Gale Online', '/api/frame/d46975298966fb61b2ad2dc8204cb689.mp4')
) AS v WHERE NOT EXISTS (SELECT 1 FROM clip_tags c WHERE c.kind = 'studio' AND c.status = 'accepted' AND c.tag = 'studio_3hz' AND c.series = v.column2)
ON CONFLICT (clip, tag) DO UPDATE SET kind = 'studio', status = 'accepted', series = excluded.series, decided_at = excluded.decided_at WHERE clip_tags.status = 'waiting';

-- SynergySP
INSERT INTO clip_tags (clip, tag, kind, status, user_id, series, title, image, created_at, decided_at)
SELECT v.column1, 'synergysp', 'studio', 'accepted', NULL, v.column2, v.column3, v.column4, 1798655302, 1798655302 FROM (VALUES
    (277511, 'metal_fight_beyblade_4d', 'Metal Fight Beyblade 4d', '/api/frame/8174344ebd6f8fb85631edb805b4056b.mp4'),
    (278927, 'metal_fight_beyblade_zero_g', 'Metal Fight Beyblade Zero G', '/api/frame/7595e68a2bfcf02ae011a2c36b93e492.mp4')
) AS v WHERE NOT EXISTS (SELECT 1 FROM clip_tags c WHERE c.kind = 'studio' AND c.status = 'accepted' AND c.tag = 'synergysp' AND c.series = v.column2)
ON CONFLICT (clip, tag) DO UPDATE SET kind = 'studio', status = 'accepted', series = excluded.series, decided_at = excluded.decided_at WHERE clip_tags.status = 'waiting';

-- Zexcs
INSERT INTO clip_tags (clip, tag, kind, status, user_id, series, title, image, created_at, decided_at)
SELECT v.column1, 'zexcs', 'studio', 'accepted', NULL, v.column2, v.column3, v.column4, 1798655302, 1798655302 FROM (VALUES
    (129225, 'shadowverse', 'Shadowverse', '/api/frame/e331a24ef7363ffd4bfa1c9b07340956.mp4'),
    (193885, 'shadowverse_flame', 'Shadowverse Flame', '/api/frame/955d87b0ea1cfc3afd405be83e01deac.mp4')
) AS v WHERE NOT EXISTS (SELECT 1 FROM clip_tags c WHERE c.kind = 'studio' AND c.status = 'accepted' AND c.tag = 'zexcs' AND c.series = v.column2)
ON CONFLICT (clip, tag) DO UPDATE SET kind = 'studio', status = 'accepted', series = excluded.series, decided_at = excluded.decided_at WHERE clip_tags.status = 'waiting';

-- Zuiyo Eizo
INSERT INTO clip_tags (clip, tag, kind, status, user_id, series, title, image, created_at, decided_at)
SELECT v.column1, 'zuiyo_eizo', 'studio', 'accepted', NULL, v.column2, v.column3, v.column4, 1798655302, 1798655302 FROM (VALUES
    (14966, 'heidi_girl_of_the_alps', 'Heidi Girl Of The Alps', '/api/frame/0708f032661446c3aa95e4f0f9118133.mp4'),
    (157080, 'yama_nezumi_rocky_chuck', 'Yama Nezumi Rocky Chuck', '/api/frame/3b72d46498cb35fcdfb72f6721bf5d7c.mp4')
) AS v WHERE NOT EXISTS (SELECT 1 FROM clip_tags c WHERE c.kind = 'studio' AND c.status = 'accepted' AND c.tag = 'zuiyo_eizo' AND c.series = v.column2)
ON CONFLICT (clip, tag) DO UPDATE SET kind = 'studio', status = 'accepted', series = excluded.series, decided_at = excluded.decided_at WHERE clip_tags.status = 'waiting';

-- AIC A.S.T.A.
INSERT INTO clip_tags (clip, tag, kind, status, user_id, series, title, image, created_at, decided_at)
SELECT v.column1, 'aic_asta', 'studio', 'accepted', NULL, v.column2, v.column3, v.column4, 1798655302, 1798655302 FROM (VALUES
    (246567, 'persona_4:_the_animation', 'Persona 4: The Animation', '/api/frame/f499b247283605a3369bad7ef9b20219.mp4')
) AS v WHERE NOT EXISTS (SELECT 1 FROM clip_tags c WHERE c.kind = 'studio' AND c.status = 'accepted' AND c.tag = 'aic_asta' AND c.series = v.column2)
ON CONFLICT (clip, tag) DO UPDATE SET kind = 'studio', status = 'accepted', series = excluded.series, decided_at = excluded.decided_at WHERE clip_tags.status = 'waiting';

-- Bee Train
INSERT INTO clip_tags (clip, tag, kind, status, user_id, series, title, image, created_at, decided_at)
SELECT v.column1, 'bee_train', 'studio', 'accepted', NULL, v.column2, v.column3, v.column4, 1798655302, 1798655302 FROM (VALUES
    (304949, 'medarot', 'Medarot', '/api/frame/ee0fe191f16d73ad6e7da13349f89fc2.mp4')
) AS v WHERE NOT EXISTS (SELECT 1 FROM clip_tags c WHERE c.kind = 'studio' AND c.status = 'accepted' AND c.tag = 'bee_train' AND c.series = v.column2)
ON CONFLICT (clip, tag) DO UPDATE SET kind = 'studio', status = 'accepted', series = excluded.series, decided_at = excluded.decided_at WHERE clip_tags.status = 'waiting';

-- Bibury Animation Studios
INSERT INTO clip_tags (clip, tag, kind, status, user_id, series, title, image, created_at, decided_at)
SELECT v.column1, 'bibury_animation_studios', 'studio', 'accepted', NULL, v.column2, v.column3, v.column4, 1798655302, 1798655302 FROM (VALUES
    (256196, 'azur_lane_(tv)', 'Azur Lane (Tv)', '/api/frame/a16c8d0c4c71614d4a8371a56238a116.mp4')
) AS v WHERE NOT EXISTS (SELECT 1 FROM clip_tags c WHERE c.kind = 'studio' AND c.status = 'accepted' AND c.tag = 'bibury_animation_studios' AND c.series = v.column2)
ON CONFLICT (clip, tag) DO UPDATE SET kind = 'studio', status = 'accepted', series = excluded.series, decided_at = excluded.decided_at WHERE clip_tags.status = 'waiting';

-- Bug Films
INSERT INTO clip_tags (clip, tag, kind, status, user_id, series, title, image, created_at, decided_at)
SELECT v.column1, 'bug_films', 'studio', 'accepted', NULL, v.column2, v.column3, v.column4, 1798655302, 1798655302 FROM (VALUES
    (303587, 'tongari_boushi_no_atelier', 'Tongari Boushi No Atelier', '/api/frame/a2e2204f6a202e88b952f36f5bd1b2fe.mp4')
) AS v WHERE NOT EXISTS (SELECT 1 FROM clip_tags c WHERE c.kind = 'studio' AND c.status = 'accepted' AND c.tag = 'bug_films' AND c.series = v.column2)
ON CONFLICT (clip, tag) DO UPDATE SET kind = 'studio', status = 'accepted', series = excluded.series, decided_at = excluded.decided_at WHERE clip_tags.status = 'waiting';

-- C2C
INSERT INTO clip_tags (clip, tag, kind, status, user_id, series, title, image, created_at, decided_at)
SELECT v.column1, 'c2c', 'studio', 'accepted', NULL, v.column2, v.column3, v.column4, 1798655302, 1798655302 FROM (VALUES
    (249077, 'shangri-la_frontier', 'Shangri-La Frontier', '/api/frame/fa08fe40a9db73620965083dae09d880.mp4')
) AS v WHERE NOT EXISTS (SELECT 1 FROM clip_tags c WHERE c.kind = 'studio' AND c.status = 'accepted' AND c.tag = 'c2c' AND c.series = v.column2)
ON CONFLICT (clip, tag) DO UPDATE SET kind = 'studio', status = 'accepted', series = excluded.series, decided_at = excluded.decided_at WHERE clip_tags.status = 'waiting';

-- Connect
INSERT INTO clip_tags (clip, tag, kind, status, user_id, series, title, image, created_at, decided_at)
SELECT v.column1, 'connect', 'studio', 'accepted', NULL, v.column2, v.column3, v.column4, 1798655302, 1798655302 FROM (VALUES
    (303145, 'mahouka_koukou_no_yuutousei', 'Mahouka Koukou No Yuutousei', '/api/frame/9e5691f75f4e2cca15e1de1ed7d73047.mp4')
) AS v WHERE NOT EXISTS (SELECT 1 FROM clip_tags c WHERE c.kind = 'studio' AND c.status = 'accepted' AND c.tag = 'connect' AND c.series = v.column2)
ON CONFLICT (clip, tag) DO UPDATE SET kind = 'studio', status = 'accepted', series = excluded.series, decided_at = excluded.decided_at WHERE clip_tags.status = 'waiting';

-- E&H Production
INSERT INTO clip_tags (clip, tag, kind, status, user_id, series, title, image, created_at, decided_at)
SELECT v.column1, 'e&h_production', 'studio', 'accepted', NULL, v.column2, v.column3, v.column4, 1798655302, 1798655302 FROM (VALUES
    (319135, 'magic_knight_rayearth_(2026)', 'Magic Knight Rayearth (2026)', '/api/frame/f9255b14e35050706cf0ad635afc58a9.mp4')
) AS v WHERE NOT EXISTS (SELECT 1 FROM clip_tags c WHERE c.kind = 'studio' AND c.status = 'accepted' AND c.tag = 'e&h_production' AND c.series = v.column2)
ON CONFLICT (clip, tag) DO UPDATE SET kind = 'studio', status = 'accepted', series = excluded.series, decided_at = excluded.decided_at WHERE clip_tags.status = 'waiting';

-- Enishiya
INSERT INTO clip_tags (clip, tag, kind, status, user_id, series, title, image, created_at, decided_at)
SELECT v.column1, 'enishiya', 'studio', 'accepted', NULL, v.column2, v.column3, v.column4, 1798655302, 1798655302 FROM (VALUES
    (287780, 'takopii_no_genzai', 'Takopii No Genzai', '/api/frame/7002fdab055ff219be1a3258c291dacd.mp4')
) AS v WHERE NOT EXISTS (SELECT 1 FROM clip_tags c WHERE c.kind = 'studio' AND c.status = 'accepted' AND c.tag = 'enishiya' AND c.series = v.column2)
ON CONFLICT (clip, tag) DO UPDATE SET kind = 'studio', status = 'accepted', series = excluded.series, decided_at = excluded.decided_at WHERE clip_tags.status = 'waiting';

-- Gonzo
INSERT INTO clip_tags (clip, tag, kind, status, user_id, series, title, image, created_at, decided_at)
SELECT v.column1, 'gonzo', 'studio', 'accepted', NULL, v.column2, v.column3, v.column4, 1798655302, 1798655302 FROM (VALUES
    (235799, 'full_metal_panic_(2002)', 'Full Metal Panic (2002)', '/api/frame/ff64019fcc6e00dcc7cbc83173221fe3.mp4')
) AS v WHERE NOT EXISTS (SELECT 1 FROM clip_tags c WHERE c.kind = 'studio' AND c.status = 'accepted' AND c.tag = 'gonzo' AND c.series = v.column2)
ON CONFLICT (clip, tag) DO UPDATE SET kind = 'studio', status = 'accepted', series = excluded.series, decided_at = excluded.decided_at WHERE clip_tags.status = 'waiting';

-- Hal Film Maker
INSERT INTO clip_tags (clip, tag, kind, status, user_id, series, title, image, created_at, decided_at)
SELECT v.column1, 'hal_film_maker', 'studio', 'accepted', NULL, v.column2, v.column3, v.column4, 1798655302, 1798655302 FROM (VALUES
    (206767, 'saber_marionette_j_to_x', 'Saber Marionette J To X', '/api/frame/4948a812cdf5f5ada9d23a163e426914.mp4')
) AS v WHERE NOT EXISTS (SELECT 1 FROM clip_tags c WHERE c.kind = 'studio' AND c.status = 'accepted' AND c.tag = 'hal_film_maker' AND c.series = v.column2)
ON CONFLICT (clip, tag) DO UPDATE SET kind = 'studio', status = 'accepted', series = excluded.series, decided_at = excluded.decided_at WHERE clip_tags.status = 'waiting';

-- HMCH
INSERT INTO clip_tags (clip, tag, kind, status, user_id, series, title, image, created_at, decided_at)
SELECT v.column1, 'hmch', 'studio', 'accepted', NULL, v.column2, v.column3, v.column4, 1798655302, 1798655302 FROM (VALUES
    (289059, 'the_legend_of_hei', 'The Legend Of Hei', '/api/frame/d6fc13840978bc322b947abf465d8050.mp4')
) AS v WHERE NOT EXISTS (SELECT 1 FROM clip_tags c WHERE c.kind = 'studio' AND c.status = 'accepted' AND c.tag = 'hmch' AND c.series = v.column2)
ON CONFLICT (clip, tag) DO UPDATE SET kind = 'studio', status = 'accepted', series = excluded.series, decided_at = excluded.decided_at WHERE clip_tags.status = 'waiting';

-- Kaname Production
INSERT INTO clip_tags (clip, tag, kind, status, user_id, series, title, image, created_at, decided_at)
SELECT v.column1, 'kaname_production', 'studio', 'accepted', NULL, v.column2, v.column3, v.column4, 1798655302, 1798655302 FROM (VALUES
    (273426, 'plawres_sanshiro', 'Plawres Sanshiro', '/api/frame/505e01499ecf3e74649f5d1b24ba74e1.mp4')
) AS v WHERE NOT EXISTS (SELECT 1 FROM clip_tags c WHERE c.kind = 'studio' AND c.status = 'accepted' AND c.tag = 'kaname_production' AND c.series = v.column2)
ON CONFLICT (clip, tag) DO UPDATE SET kind = 'studio', status = 'accepted', series = excluded.series, decided_at = excluded.decided_at WHERE clip_tags.status = 'waiting';

-- Lay-duce
INSERT INTO clip_tags (clip, tag, kind, status, user_id, series, title, image, created_at, decided_at)
SELECT v.column1, 'lay-duce', 'studio', 'accepted', NULL, v.column2, v.column3, v.column4, 1798655302, 1798655302 FROM (VALUES
    (248129, 'magi_sinbad_no_bouken', 'Magi Sinbad No Bouken', '/api/frame/e765a43f0d07640d68d39fa8e41460d2.mp4')
) AS v WHERE NOT EXISTS (SELECT 1 FROM clip_tags c WHERE c.kind = 'studio' AND c.status = 'accepted' AND c.tag = 'lay-duce' AND c.series = v.column2)
ON CONFLICT (clip, tag) DO UPDATE SET kind = 'studio', status = 'accepted', series = excluded.series, decided_at = excluded.decided_at WHERE clip_tags.status = 'waiting';

-- LIDENFILMS
INSERT INTO clip_tags (clip, tag, kind, status, user_id, series, title, image, created_at, decided_at)
SELECT v.column1, 'lidenfilms', 'studio', 'accepted', NULL, v.column2, v.column3, v.column4, 1798655302, 1798655302 FROM (VALUES
    (234947, 'rurouni_kenshin_2023', 'Rurouni Kenshin 2023', '/api/frame/98267e96eccd8ef84d3875a0532eca77.mp4')
) AS v WHERE NOT EXISTS (SELECT 1 FROM clip_tags c WHERE c.kind = 'studio' AND c.status = 'accepted' AND c.tag = 'lidenfilms' AND c.series = v.column2)
ON CONFLICT (clip, tag) DO UPDATE SET kind = 'studio', status = 'accepted', series = excluded.series, decided_at = excluded.decided_at WHERE clip_tags.status = 'waiting';

-- Mushi Production
INSERT INTO clip_tags (clip, tag, kind, status, user_id, series, title, image, created_at, decided_at)
SELECT v.column1, 'mushi_production', 'studio', 'accepted', NULL, v.column2, v.column3, v.column4, 1798655302, 1798655302 FROM (VALUES
    (150524, 'ashita_no_joe', 'Ashita No Joe', '/api/frame/e34eb73624b93692bb3245387ac00ac6.mp4')
) AS v WHERE NOT EXISTS (SELECT 1 FROM clip_tags c WHERE c.kind = 'studio' AND c.status = 'accepted' AND c.tag = 'mushi_production' AND c.series = v.column2)
ON CONFLICT (clip, tag) DO UPDATE SET kind = 'studio', status = 'accepted', series = excluded.series, decided_at = excluded.decided_at WHERE clip_tags.status = 'waiting';

-- Passione
INSERT INTO clip_tags (clip, tag, kind, status, user_id, series, title, image, created_at, decided_at)
SELECT v.column1, 'passione', 'studio', 'accepted', NULL, v.column2, v.column3, v.column4, 1798655302, 1798655302 FROM (VALUES
    (260583, 'seitokai_ni_mo_ana_wa_aru!', 'Seitokai Ni Mo Ana Wa Aru!', '/api/frame/3d3c2193d5505cef0951b0e559cc6818.mp4')
) AS v WHERE NOT EXISTS (SELECT 1 FROM clip_tags c WHERE c.kind = 'studio' AND c.status = 'accepted' AND c.tag = 'passione' AND c.series = v.column2)
ON CONFLICT (clip, tag) DO UPDATE SET kind = 'studio', status = 'accepted', series = excluded.series, decided_at = excluded.decided_at WHERE clip_tags.status = 'waiting';

-- Pine Jam
INSERT INTO clip_tags (clip, tag, kind, status, user_id, series, title, image, created_at, decided_at)
SELECT v.column1, 'pine_jam', 'studio', 'accepted', NULL, v.column2, v.column3, v.column4, 1798655302, 1798655302 FROM (VALUES
    (208764, 'do_it_yourself', 'Do It Yourself', '/api/frame/3bb62160b47bbed3bca0af5d2989a811.mp4')
) AS v WHERE NOT EXISTS (SELECT 1 FROM clip_tags c WHERE c.kind = 'studio' AND c.status = 'accepted' AND c.tag = 'pine_jam' AND c.series = v.column2)
ON CONFLICT (clip, tag) DO UPDATE SET kind = 'studio', status = 'accepted', series = excluded.series, decided_at = excluded.decided_at WHERE clip_tags.status = 'waiting';

-- Studio Colorido
INSERT INTO clip_tags (clip, tag, kind, status, user_id, series, title, image, created_at, decided_at)
SELECT v.column1, 'studio_colorido', 'studio', 'accepted', NULL, v.column2, v.column3, v.column4, 1798655302, 1798655302 FROM (VALUES
    (217828, 'pokemon:_twilight_wings', 'Pokemon: Twilight Wings', '/api/frame/ed382f832821198bd45b6cfca2188b78.mp4')
) AS v WHERE NOT EXISTS (SELECT 1 FROM clip_tags c WHERE c.kind = 'studio' AND c.status = 'accepted' AND c.tag = 'studio_colorido' AND c.series = v.column2)
ON CONFLICT (clip, tag) DO UPDATE SET kind = 'studio', status = 'accepted', series = excluded.series, decided_at = excluded.decided_at WHERE clip_tags.status = 'waiting';

-- Studio Junio
INSERT INTO clip_tags (clip, tag, kind, status, user_id, series, title, image, created_at, decided_at)
SELECT v.column1, 'studio_junio', 'studio', 'accepted', NULL, v.column2, v.column3, v.column4, 1798655302, 1798655302 FROM (VALUES
    (258722, 'saber_marionette_j', 'Saber Marionette J', '/api/frame/e2de8f425104fa80293a54884b9adea3.mp4')
) AS v WHERE NOT EXISTS (SELECT 1 FROM clip_tags c WHERE c.kind = 'studio' AND c.status = 'accepted' AND c.tag = 'studio_junio' AND c.series = v.column2)
ON CONFLICT (clip, tag) DO UPDATE SET kind = 'studio', status = 'accepted', series = excluded.series, decided_at = excluded.decided_at WHERE clip_tags.status = 'waiting';

-- Studio Mir
INSERT INTO clip_tags (clip, tag, kind, status, user_id, series, title, image, created_at, decided_at)
SELECT v.column1, 'studio_mir', 'studio', 'accepted', NULL, v.column2, v.column3, v.column4, 1798655302, 1798655302 FROM (VALUES
    (279233, 'devil_may_cry_2025', 'Devil May Cry 2025', '/api/frame/80b1343207236fcd23fea6504687fea2.mp4')
) AS v WHERE NOT EXISTS (SELECT 1 FROM clip_tags c WHERE c.kind = 'studio' AND c.status = 'accepted' AND c.tag = 'studio_mir' AND c.series = v.column2)
ON CONFLICT (clip, tag) DO UPDATE SET kind = 'studio', status = 'accepted', series = excluded.series, decided_at = excluded.decided_at WHERE clip_tags.status = 'waiting';

-- Sunrise Beyond
INSERT INTO clip_tags (clip, tag, kind, status, user_id, series, title, image, created_at, decided_at)
SELECT v.column1, 'sunrise_beyond', 'studio', 'accepted', NULL, v.column2, v.column3, v.column4, 1798655302, 1798655302 FROM (VALUES
    (262580, 'gundam_build_divers_re:rise', 'Gundam Build Divers Re:rise', '/api/frame/d24cdef36180a9202a508c8cf89efcc4.mp4')
) AS v WHERE NOT EXISTS (SELECT 1 FROM clip_tags c WHERE c.kind = 'studio' AND c.status = 'accepted' AND c.tag = 'sunrise_beyond' AND c.series = v.column2)
ON CONFLICT (clip, tag) DO UPDATE SET kind = 'studio', status = 'accepted', series = excluded.series, decided_at = excluded.decided_at WHERE clip_tags.status = 'waiting';

-- Tezuka Productions
INSERT INTO clip_tags (clip, tag, kind, status, user_id, series, title, image, created_at, decided_at)
SELECT v.column1, 'tezuka_productions', 'studio', 'accepted', NULL, v.column2, v.column3, v.column4, 1798655302, 1798655302 FROM (VALUES
    (192179, 'tetsuwan_atom_(2003)', 'Tetsuwan Atom (2003)', '/api/frame/334fac81aa7c4050d2b52c74d4694d8d.mp4')
) AS v WHERE NOT EXISTS (SELECT 1 FROM clip_tags c WHERE c.kind = 'studio' AND c.status = 'accepted' AND c.tag = 'tezuka_productions' AND c.series = v.column2)
ON CONFLICT (clip, tag) DO UPDATE SET kind = 'studio', status = 'accepted', series = excluded.series, decided_at = excluded.decided_at WHERE clip_tags.status = 'waiting';

-- Triangle Staff
INSERT INTO clip_tags (clip, tag, kind, status, user_id, series, title, image, created_at, decided_at)
SELECT v.column1, 'triangle_staff', 'studio', 'accepted', NULL, v.column2, v.column3, v.column4, 1798655302, 1798655302 FROM (VALUES
    (236957, 'macross_plus', 'Macross Plus', '/api/frame/0f1bd5a8b826997ff444ede88c532e27.mp4')
) AS v WHERE NOT EXISTS (SELECT 1 FROM clip_tags c WHERE c.kind = 'studio' AND c.status = 'accepted' AND c.tag = 'triangle_staff' AND c.series = v.column2)
ON CONFLICT (clip, tag) DO UPDATE SET kind = 'studio', status = 'accepted', series = excluded.series, decided_at = excluded.decided_at WHERE clip_tags.status = 'waiting';

-- Vistec Entertainment
INSERT INTO clip_tags (clip, tag, kind, status, user_id, series, title, image, created_at, decided_at)
SELECT v.column1, 'vistec_entertainment', 'studio', 'accepted', NULL, v.column2, v.column3, v.column4, 1798655302, 1798655302 FROM (VALUES
    (197632, 'cyborg_009_(2001)', 'Cyborg 009 (2001)', '/api/frame/a8dc7933c41eb1513c560fab070c1ef8.mp4')
) AS v WHERE NOT EXISTS (SELECT 1 FROM clip_tags c WHERE c.kind = 'studio' AND c.status = 'accepted' AND c.tag = 'vistec_entertainment' AND c.series = v.column2)
ON CONFLICT (clip, tag) DO UPDATE SET kind = 'studio', status = 'accepted', series = excluded.series, decided_at = excluded.decided_at WHERE clip_tags.status = 'waiting';

-- Franchises entières. Les séries faites par d'autres studios sont écartées par lib/franchises.ts.
INSERT INTO clip_tags (clip, tag, kind, status, user_id, series, title, image, created_at, decided_at)
SELECT v.column1, 'sunrise', 'studio', 'accepted', NULL, v.column2, v.column3, v.column4, 1798655302, 1798655302 FROM (VALUES
    (103108, 'gundam', 'Gundam', '/api/frame/8a268adcdbbc5e8472cd3bad81994113.mp4'),
    (183115, 'gintama', 'Gintama', '/api/frame/842e78ca750e34eccbf2ca70861cc3fa.mp4')
) AS v WHERE NOT EXISTS (SELECT 1 FROM clip_tags c WHERE c.kind = 'studio' AND c.status = 'accepted' AND c.tag = 'sunrise' AND c.series = v.column2)
ON CONFLICT (clip, tag) DO UPDATE SET kind = 'studio', status = 'accepted', series = excluded.series, decided_at = excluded.decided_at WHERE clip_tags.status = 'waiting';
INSERT INTO clip_tags (clip, tag, kind, status, user_id, series, title, image, created_at, decided_at)
SELECT v.column1, 'olm', 'studio', 'accepted', NULL, v.column2, v.column3, v.column4, 1798655302, 1798655302 FROM (VALUES
    (219589, 'pokemon', 'Pokemon', '/api/frame/b413d5965530dcb33304e9ac3efb05f2.mp4')
) AS v WHERE NOT EXISTS (SELECT 1 FROM clip_tags c WHERE c.kind = 'studio' AND c.status = 'accepted' AND c.tag = 'olm' AND c.series = v.column2)
ON CONFLICT (clip, tag) DO UPDATE SET kind = 'studio', status = 'accepted', series = excluded.series, decided_at = excluded.decided_at WHERE clip_tags.status = 'waiting';
INSERT INTO clip_tags (clip, tag, kind, status, user_id, series, title, image, created_at, decided_at)
SELECT v.column1, 'studio_gallop', 'studio', 'accepted', NULL, v.column2, v.column3, v.column4, 1798655302, 1798655302 FROM (VALUES
    (31332, 'yu-gi-oh!', 'Yu-Gi-Oh!', '/api/frame/7be8a999865dd0335066a0773c38687e.mp4')
) AS v WHERE NOT EXISTS (SELECT 1 FROM clip_tags c WHERE c.kind = 'studio' AND c.status = 'accepted' AND c.tag = 'studio_gallop' AND c.series = v.column2)
ON CONFLICT (clip, tag) DO UPDATE SET kind = 'studio', status = 'accepted', series = excluded.series, decided_at = excluded.decided_at WHERE clip_tags.status = 'waiting';
INSERT INTO clip_tags (clip, tag, kind, status, user_id, series, title, image, created_at, decided_at)
SELECT v.column1, 'studio_deen', 'studio', 'accepted', NULL, v.column2, v.column3, v.column4, 1798655302, 1798655302 FROM (VALUES
    (185519, 'ranma_1/2', 'Ranma 1/2', '/api/frame/cb3a97f82f41dd8a8a9e394615ae0437.mp4')
) AS v WHERE NOT EXISTS (SELECT 1 FROM clip_tags c WHERE c.kind = 'studio' AND c.status = 'accepted' AND c.tag = 'studio_deen' AND c.series = v.column2)
ON CONFLICT (clip, tag) DO UPDATE SET kind = 'studio', status = 'accepted', series = excluded.series, decided_at = excluded.decided_at WHERE clip_tags.status = 'waiting';
INSERT INTO clip_tags (clip, tag, kind, status, user_id, series, title, image, created_at, decided_at)
SELECT v.column1, 'seven_arcs', 'studio', 'accepted', NULL, v.column2, v.column3, v.column4, 1798655302, 1798655302 FROM (VALUES
    (132228, 'mahou_shoujo_lyrical_nanoha', 'Mahou Shoujo Lyrical Nanoha', '/api/frame/c7fbf28be15375e6bb8a7ac26d80ee0a.mp4')
) AS v WHERE NOT EXISTS (SELECT 1 FROM clip_tags c WHERE c.kind = 'studio' AND c.status = 'accepted' AND c.tag = 'seven_arcs' AND c.series = v.column2)
ON CONFLICT (clip, tag) DO UPDATE SET kind = 'studio', status = 'accepted', series = excluded.series, decided_at = excluded.decided_at WHERE clip_tags.status = 'waiting';
INSERT INTO clip_tags (clip, tag, kind, status, user_id, series, title, image, created_at, decided_at)
SELECT v.column1, 'shin-ei_animation', 'studio', 'accepted', NULL, v.column2, v.column3, v.column4, 1798655302, 1798655302 FROM (VALUES
    (12642, 'crayon_shinchan', 'Crayon Shinchan', '/api/frame/1d7ba6c1850104c5c474a35f9d1bb257.mp4')
) AS v WHERE NOT EXISTS (SELECT 1 FROM clip_tags c WHERE c.kind = 'studio' AND c.status = 'accepted' AND c.tag = 'shin-ei_animation' AND c.series = v.column2)
ON CONFLICT (clip, tag) DO UPDATE SET kind = 'studio', status = 'accepted', series = excluded.series, decided_at = excluded.decided_at WHERE clip_tags.status = 'waiting';
INSERT INTO clip_tags (clip, tag, kind, status, user_id, series, title, image, created_at, decided_at)
SELECT v.column1, 'nippon_animation', 'studio', 'accepted', NULL, v.column2, v.column3, v.column4, 1798655302, 1798655302 FROM (VALUES
    (221677, 'hunter_x_hunter', 'Hunter X Hunter', '/api/frame/199e99a0929e51b2b0de6d2622be73de.mp4')
) AS v WHERE NOT EXISTS (SELECT 1 FROM clip_tags c WHERE c.kind = 'studio' AND c.status = 'accepted' AND c.tag = 'nippon_animation' AND c.series = v.column2)
ON CONFLICT (clip, tag) DO UPDATE SET kind = 'studio', status = 'accepted', series = excluded.series, decided_at = excluded.decided_at WHERE clip_tags.status = 'waiting';
INSERT INTO clip_tags (clip, tag, kind, status, user_id, series, title, image, created_at, decided_at)
SELECT v.column1, 'tms_entertainment', 'studio', 'accepted', NULL, v.column2, v.column3, v.column4, 1798655302, 1798655302 FROM (VALUES
    (227095, 'magic_knight_rayearth', 'Magic Knight Rayearth', '/api/frame/03cbaf9c0425325909ee66b04c6546bf.mp4')
) AS v WHERE NOT EXISTS (SELECT 1 FROM clip_tags c WHERE c.kind = 'studio' AND c.status = 'accepted' AND c.tag = 'tms_entertainment' AND c.series = v.column2)
ON CONFLICT (clip, tag) DO UPDATE SET kind = 'studio', status = 'accepted', series = excluded.series, decided_at = excluded.decided_at WHERE clip_tags.status = 'waiting';
INSERT INTO clip_tags (clip, tag, kind, status, user_id, series, title, image, created_at, decided_at)
SELECT v.column1, 'toei_animation', 'studio', 'accepted', NULL, v.column2, v.column3, v.column4, 1798655302, 1798655302 FROM (VALUES
    (112965, 'digimon_adventure_02', 'Digimon Adventure 02', '/api/frame/2b68f28ce81e99a5879204b7fe1cd514.mp4')
) AS v WHERE NOT EXISTS (SELECT 1 FROM clip_tags c WHERE c.kind = 'studio' AND c.status = 'accepted' AND c.tag = 'toei_animation' AND c.series = v.column2)
ON CONFLICT (clip, tag) DO UPDATE SET kind = 'studio', status = 'accepted', series = excluded.series, decided_at = excluded.decided_at WHERE clip_tags.status = 'waiting';
