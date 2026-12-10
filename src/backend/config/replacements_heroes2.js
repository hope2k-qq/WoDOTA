const replacements_heroes = {
    'arc_warden': 'roshan',
    'chen': 'creep',
    'meepo': 'aghanim',
    'skeleton_king': 'wraith_king',
    'nevermore': 'shadow_fiend',
    'necrolyte': 'necrophos',
    'furion': 'nature\'s_prophet',
    'vengefulspirit': 'vengeful_spirit',
    'antimage': 'anti-mage',
    'zuus': 'zeus',
    'doom_bringer': 'doom',
    'windrunner': 'windranger',
    'wisp': 'io',
    'life_stealer': 'lifestealer',
};

const reversedHeroes = Object.fromEntries(
    Object.entries(replacements_heroes).map(([k, v]) => [v, k])
);

const replacements_bosses = {
    'boss_nyx': 'nyx_assassin',
    'boss_skywrath': 'skywrath_mage',
    'boss_treant': 'treant_protector',
    'boss_cosmic_roshan': 'roshan',
    'boss_cm_wolf': 'crystal_maiden',
};

const boss_name_units = {
    'boss_keeper_boss': 'boss_1_pve',
    'boss_sand_king': 'boss_2_pve',
    'boss_tiny_boss': 'boss_3_pve',
    'boss_ursa': 'boss_4_pve',
    'boss_morphling_boss': 'boss_5_pve',
    'boss_medusa': 'boss_6_pve',
    'boss_phoenix_boss': 'boss_7_pve',
    'boss_frog_boss': 'boss_8_pve',
    'boss_shadow_fiend': 'boss_9_pve',
};

module.exports = {
    replacementsHeroes: replacements_heroes,
    replacementsBosses: replacements_bosses,
    bossNameUnits: boss_name_units,
    reversedHeroes
};
