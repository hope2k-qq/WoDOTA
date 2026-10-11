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

module.exports = {
    replacementsHeroes: replacements_heroes,
    replacementsBosses: replacements_bosses,
    reversedHeroes
};
