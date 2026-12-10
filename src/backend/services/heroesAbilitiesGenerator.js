const fs = require('fs');
const path = require('path');

const replacements_heroes = require('../config/replacements_heroes');
const talentsService = require('./talentsService');

const ASSETS = path.join(__dirname, '../assets');

const FORCED_ABILITIES = new Set([
    'lone_druid_spirit_bear_custom',
    'monkey_king_mischief_custom',
    'phantom_assassin_blur_custom',
    'disruptor_electromagnetic_repulsion_custom',
    'invoker_invoke_custom',
    'lich_death_charge_custom',
    'roshan_strength_of_the_immortal_custom',
    'marci_special_delivery_custom',
    'kez_switch_weapons_custom',
]);

const collectTalentGrants = () => {
    const source = readAsset('talent_grants.json');
    if (!source) return new Map();

    return new Map(
        Object.entries(JSON.parse(source).heroes || {})
            .map(([hero, abilities]) => [hero, Object.entries(abilities)])
    );
};

const collectTextGrants = () => {
    const text = readAsset('addon_english.txt') || '';
    const names = new Map();
    const valve = new Map();
    const grants = new Map();
    const collect = (source, target) => {
        for (const m of source.matchAll(/"DOTA_Tooltip_ability_([a-z0-9_]+)"\s+"([^"]+)"/g)) {
            const name = m[2].trim().toLowerCase();
            if (!name || name.endsWith(':') || name.length > 40) continue;
            if (/^(woda_neutral_|item_)/.test(m[1])) continue;
            if (!target.has(name)) target.set(name, []);
            if (!target.get(name).includes(m[1])) target.get(name).push(m[1]);
        }
    };
    collect(text, names);
    collect(readAsset('abilities_english.txt') || '', valve);
    for (const m of text.matchAll(/"modifier_([a-z_]+?)_(\d+)_0"\s+"([^"]*)"/g)) {
        for (const found of m[3].matchAll(/New (?:Active |Passive )?Ability:\s*(?:<[^>]+>\s*)*([^<.]+)/gi)) {
            const title = found[1].trim().toLowerCase();
            const ids = [...(names.get(title) || []), `${m[1]}_${title.replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '')}`, ...(valve.get(title) || [])];
            if (!grants.has(m[1])) grants.set(m[1], []);
            grants.get(m[1]).push({ talent: Number(m[2]), ids });
        }
    }
    return grants;
};

const readAsset = (name) => {
    const filePath = path.join(ASSETS, name);
    return fs.existsSync(filePath) ? fs.readFileSync(filePath, 'utf-8') : null;
};

const extractBlock = (text, name) => {
    if (!text) return null;

    const token = `"${name}"`;
    let from = 0;

    for (;;) {
        const start = text.indexOf(token, from);
        if (start < 0) return null;

        let cursor = start + token.length;
        while (cursor < text.length && text[cursor].trim() === '') cursor += 1;

        if (text[cursor] === '{') {
            let depth = 0;

            for (let i = cursor; i < text.length; i += 1) {
                if (text[i] === '{') depth += 1;
                else if (text[i] === '}') {
                    depth -= 1;
                    if (depth === 0) return text.slice(cursor, i);
                }
            }

            return null;
        }

        from = start + token.length;
    }
};

const readField = (block, field) => {
    if (!block) return null;
    const match = block.match(new RegExp(`"${field}"\\s+"([^"]*)"`, 'i'));
    return match ? match[1] : null;
};

const buildTalentOrder = (heroName) => {
    const place = new Map();
    const tree = talentsService.loadHeroTalentByName(heroName);

    if (tree) {
        for (const [branch, rows] of Object.entries(tree)) {
            for (const [row, items] of Object.entries(rows)) {
                for (const item of items || []) {
                    if (item && item.id) place.set(item.id, { branch: Number(branch), row: Number(row) });
                }
            }
        }
    }

    return place;
};

const sortTalentAbilities = (talentAbilities, place, internalName, replaced, ultimate) => {
    const weigh = (name, icon) => {
        const num = icon ? icon.split('/')[1] : null;
        const pos = place.get(`modifier_${internalName}_${num}`);

        return {
            ultimate: ultimate && replaced.get(name) === ultimate ? 1 : 0,
            branch: pos ? pos.branch : 99,
            row: pos ? pos.row : 99,
        };
    };

    return Object.fromEntries(
        Object.entries(talentAbilities).sort((a, b) => {
            const x = weigh(a[0], a[1]);
            const y = weigh(b[0], b[1]);
            return x.branch - y.branch || x.ultimate - y.ultimate || x.row - y.row;
        })
    );
};

const buildHeroesAbilities = () => {
    const activeList = readAsset('activelist.txt');
    const heroesFile = readAsset('npc_heroes_custom.txt');
    const abilitiesFile = readAsset('npc_abilities_custom.txt');

    if (!activeList || !heroesFile || !abilitiesFile) {
        throw new Error('Не найдены ассеты: activelist.txt, npc_heroes_custom.txt или npc_abilities_custom.txt');
    }

    const talentGrants = collectTalentGrants();
    const textGrants = collectTextGrants();

    const heroes = {};
    const warnings = [];
    const activeRegex = /"(npc_dota_hero_[a-z0-9_]+)"\s+"1"/g;
    let match;

    while ((match = activeRegex.exec(activeList)) !== null) {
        const internalName = match[1].replace('npc_dota_hero_', '');
        const heroName = replacements_heroes[internalName] || internalName;

        const heroBlock = extractBlock(heroesFile, match[1]);
        if (!heroBlock) {
            warnings.push(`${heroName}: нет блока в npc_heroes_custom.txt`);
            continue;
        }

        const heroOwnFile = readAsset(`npc_dota_hero_${internalName}.txt`);
        const sources = [abilitiesFile, heroOwnFile];

        const findAbility = (name) => {
            for (const source of sources) {
                for (const variant of [name, `${name}_custom`]) {
                    const block = extractBlock(source, variant);
                    if (block) return block;
                }
            }
            return null;
        };

        const normalize = (name) =>
            name.replace(/_custom$/, '').replace(new RegExp(`^${internalName}_`), `${heroName}_`);

        const slots = [];
        const slotRegex = /"Ability(\d+)"\s+"([^"]*)"/g;
        let slotMatch;

        while ((slotMatch = slotRegex.exec(heroBlock)) !== null) {
            slots.push({ index: Number(slotMatch[1]), name: slotMatch[2].trim() });
        }

        slots.sort((a, b) => a.index - b.index);

        const abilities = {};
        const talentAbilities = {};
        const withoutBehavior = [];
        let innate = null;
        let order = 0;

        for (const slot of slots) {
            const plain = slot.name.replace(/_custom$/, '');
            if (!slot.name || slot.name === 'generic_hidden' || /_empty\d*$/.test(plain)) continue;

            const block = findAbility(slot.name);
            const behavior = readField(block, 'AbilityBehavior');
            const innateFlag = readField(block, 'Innate');
            const isInnate = Boolean(innateFlag) && innateFlag !== '0';

            if (isInnate) {
                innate = normalize(slot.name);

                if (!FORCED_ABILITIES.has(slot.name)) continue;
            }

            if (block && !behavior) withoutBehavior.push(slot.name);

            const visible = behavior && !behavior.includes('DOTA_ABILITY_BEHAVIOR_HIDDEN');

            if (visible || FORCED_ABILITIES.has(slot.name)) {
                order += 1;
                abilities[`ability${order}`] = normalize(slot.name);
                continue;
            }

        }

        if (!innate && withoutBehavior.length === 1) {
            innate = normalize(withoutBehavior[0]);
        }

        const replaced = new Map();

        for (const [ability, grant] of talentGrants.get(internalName) || []) {
            if (ability === 'generic_hidden') continue;
            const name = normalize(ability);
            if (Object.values(abilities).includes(name)) continue;
            if (name === innate) continue;

            talentAbilities[name] = `${heroName}/${grant.talent}`;
            if (grant.replaces) replaced.set(name, normalize(grant.replaces));
        }

        for (const { talent, ids } of textGrants.get(internalName) || []) {
            const known = ids.filter((id) => !id.endsWith('_custom') || !ids.includes(id.replace(/_custom$/, '')));
            const own = known.filter((id) => id.startsWith(`${internalName}_`));
            const inMod = (candidate) => extractBlock(abilitiesFile, candidate) || extractBlock(abilitiesFile, `${candidate}_custom`);
            const id = [...own, ...known].find(inMod);
            if (!id) continue;
            const name = normalize(id);
            if (Object.values(abilities).includes(name) || name === innate || talentAbilities[name]) continue;
            talentAbilities[name] = `${heroName}/${talent}`;
        }

        if (!innate) warnings.push(`${heroName}: врождённая способность не найдена`);

        const ultimate = Object.values(abilities).slice(-1)[0] || null;

        heroes[heroName] = {
            innate,
            abilities,
            talentAbilities: sortTalentAbilities(
                talentAbilities,
                buildTalentOrder(heroName),
                internalName,
                replaced,
                ultimate
            ),
        };
    }

    return { heroes, warnings };
};

const applyOverrides = (heroes, warnings) => {
    const overridesPath = path.join(__dirname, '../data/heroesAbilities_overrides.json');
    if (!fs.existsSync(overridesPath)) return;

    let overrides;
    try {
        overrides = JSON.parse(fs.readFileSync(overridesPath, 'utf-8')).heroes || {};
    } catch (error) {
        warnings.push(`heroesAbilities_overrides.json не разобран: ${error.message}`);
        return;
    }

    for (const [heroName, override] of Object.entries(overrides)) {
        if (!heroes[heroName]) {
            warnings.push(`поправка для "${heroName}": такого героя нет в activelist`);
            continue;
        }

        if (Array.isArray(override.abilities)) {
            heroes[heroName].abilities = Object.fromEntries(
                override.abilities.map((name, index) => [`ability${index + 1}`, name])
            );
        }

        if (override.talentAbilities && typeof override.talentAbilities === 'object') {
            heroes[heroName].talentAbilities = override.talentAbilities;
        }

        if (override.innate !== undefined) {
            heroes[heroName].innate = override.innate;
        }
    }

    for (let i = warnings.length - 1; i >= 0; i -= 1) {
        const hero = warnings[i].split(':')[0];
        if (heroes[hero] && heroes[hero].innate) warnings.splice(i, 1);
    }
};

const writeHeroesAbilities = () => {
    const { heroes, warnings } = buildHeroesAbilities();
    applyOverrides(heroes, warnings);
    const target = path.join(__dirname, '../data/heroesAbilities.json');

    fs.writeFileSync(target, JSON.stringify({ heroes }, null, 4), 'utf-8');

    return {
        heroes: Object.keys(heroes).length,
        abilities: Object.values(heroes).reduce((sum, h) => sum + Object.keys(h.abilities).length, 0),
        innates: Object.values(heroes).filter(h => h.innate).length,
        talentAbilities: Object.values(heroes).reduce((sum, h) => sum + Object.keys(h.talentAbilities || {}).length, 0),
        talentAbilitiesWithoutIcon: Object.values(heroes).reduce(
            (sum, h) => sum + Object.values(h.talentAbilities || {}).filter(n => n === null).length, 0),
        warnings,
    };
};

module.exports = { buildHeroesAbilities, writeHeroesAbilities };
