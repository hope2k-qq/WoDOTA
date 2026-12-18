const fs = require('fs');
const path = require('path');
const { parseKV } = require('./kvParser');

const LANGS = ['ru', 'en', 'uk'];
const LOCALE_FILES = {
    ru: ['addon_russian.txt', 'abilities_russian.txt'],
    en: ['addon_english.txt', 'abilities_english.txt'],
    uk: ['addon_ukrainian.txt', 'abilities_ukrainian.txt'],
};
const DAMAGE_LABEL = { ru: 'УРОН:', en: 'DAMAGE:', uk: 'ШКОДА:' };
const KV_FIELDS = [
    'abilitycooldown', 'abilitycharges', 'abilitychargerestoretime', 'abilitycastrange',
    'abilitymanacost', 'abilitydamage', 'abilitychanneltime', 'abilityduration',
    'abilitybehavior', 'abilityunittargetteam', 'abilityunittargettype', 'abilityunitdamagetype',
    'spelldispellabletype', 'spellimmunitytype', 'isbreakable',
];

function decodeText(buf) {
    if (buf.length >= 2 && buf[0] === 0xff && buf[1] === 0xfe) return buf.toString('utf16le', 2);
    if (buf.length >= 2 && buf[0] === 0xfe && buf[1] === 0xff) return Buffer.from(buf.subarray(2)).swap16().toString('utf16le');
    return buf.toString('utf-8');
}

const NEWLINE_MARK = '\uE000';

function readKV(dir, file, keepNewlines = false) {
    const full = path.join(dir, file);
    if (!fs.existsSync(full)) return {};
    try {
        let text = decodeText(fs.readFileSync(full));
        if (keepNewlines) text = text.replace(/\\n/g, NEWLINE_MARK);
        return parseKV(text);
    } catch (err) {
        console.warn(`[abilityCards] не удалось разобрать ${file}: ${err.message}`);
        return {};
    }
}

const mergeBlocks = (value) => {
    if (!Array.isArray(value)) return value;
    const blocks = value.filter((v) => v && typeof v === 'object' && !Array.isArray(v));
    if (!blocks.length) return value[value.length - 1];
    return blocks.reduce((acc, kv) => ({
        ...acc,
        ...kv,
        ...((acc.AbilityValues || kv.AbilityValues) && {
            AbilityValues: { ...(acc.AbilityValues || {}), ...(kv.AbilityValues || {}) },
        }),
    }), {});
};

function readRawAbilities(dir) {
    const out = {};
    const take = (section) => {
        for (const [id, kv] of Object.entries(section || {})) {
            const block = mergeBlocks(kv);
            if (id === 'Version' || !block || typeof block !== 'object' || id in out) continue;
            out[id] = block;
        }
    };
    take(readKV(dir, 'npc_abilities_custom.txt').DOTAAbilities);
    let heroFiles = [];
    try {
        heroFiles = fs.readdirSync(dir).filter((name) => /^npc_dota_hero_.+\.txt$/.test(name));
    } catch {
        heroFiles = [];
    }
    for (const file of heroFiles) {
        const parsed = readKV(dir, file);
        take(parsed.DOTAAbilities);
        for (const hero of Object.values(parsed.DOTAHeroes || {})) {
            const defs = mergeBlocks(hero) && mergeBlocks(hero).AbilityDefinitions;
            if (defs && typeof defs === 'object') take(defs);
        }
    }
    return out;
}

function readTokens(dir) {
    const tokens = {};
    for (const lang of LANGS) {
        const index = {};
        for (const file of LOCALE_FILES[lang]) {
            const parsed = readKV(dir, file, true);
            const section = (parsed.lang && parsed.lang.Tokens) || parsed.Tokens || {};
            for (const [key, value] of Object.entries(section)) {
                const k = key.toLowerCase();
                const raw = Array.isArray(value) ? value[value.length - 1] : value;
                if (typeof raw !== 'string') continue;
                const text = raw.split(NEWLINE_MARK).join('\n').trim();
                if (!(k in index) && text) index[k] = text;
            }
        }
        tokens[lang] = index;
    }
    return tokens;
}

function readDamageOverrides(dir) {
    const full = path.join(dir, 'ability_damage_types.json');
    if (!fs.existsSync(full)) return {};
    try {
        const flat = {};
        for (const abilities of Object.values(JSON.parse(fs.readFileSync(full, 'utf8')).heroes || {})) {
            for (const [id, type] of Object.entries(abilities || {})) flat[id] = String(type).toLowerCase();
        }
        return flat;
    } catch {
        return {};
    }
}

const numText = (part) => {
    const num = parseFloat(part);
    if (Number.isNaN(num)) return part;
    return Number.isInteger(num) ? num.toFixed(0) : String(num);
};
const cleanPlus = (v) => String(v).replace(/^\+/, '');
const levels = (raw) => String(raw ?? '').trim().split(/\s+/).filter(Boolean);
const uniqueLevels = (raw) => [...new Set(levels(raw).map(numText))].join(' ');

function cardValues(kv, damageOverride) {
    const values = {};
    for (const [key, raw] of Object.entries(kv)) {
        const field = key.toLowerCase();
        if (KV_FIELDS.includes(field) && typeof raw === 'string' && !(field in values)) {
            values[field] = raw.trim().toLowerCase();
        }
    }
    if (damageOverride) values.abilityunitdamagetype = damageOverride;
    for (const [key, raw] of Object.entries(kv.AbilityValues || {})) {
        const name = key.toLowerCase();
        let base = raw;
        if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
            if (raw.DamageTypeTooltip) values[`${name}_damage_type`] = String(raw.DamageTypeTooltip).toLowerCase();
            if ('hero_levelup' in raw) values[`${name}_hero_levelup`] = cleanPlus(raw.hero_levelup);
            if ('levelup_interval' in raw) values[`${name}_levelup_interval`] = cleanPlus(raw.levelup_interval);
            base = raw.value;
        }
        if (typeof base === 'string') values[name] = cleanPlus(uniqueLevels(base));
    }
    for (const field of KV_FIELDS) {
        const ref = /^%([a-z0-9_]+)$/.exec(values[field] || '');
        if (!ref) continue;
        if (values[ref[1]] !== undefined) values[field] = values[ref[1]];
        else delete values[field];
    }
    return values;
}

function buildAbilityCard(id, kv, tokens, damageOverride) {
    const canonical = String(id).replace(/_custom$/, '');
    const keys = (suffix) => [`dota_tooltip_ability_${id}${suffix}`, `dota_tooltip_ability_${canonical}${suffix}`]
        .map((k) => k.toLowerCase());
    const text = (suffix) => {
        const out = {};
        for (const lang of LANGS) {
            const hit = keys(suffix).map((k) => tokens[lang][k]).find(Boolean);
            if (hit) out[lang] = hit;
        }
        if (!Object.keys(out).length) return null;
        const any = out.en || out.ru || out.uk;
        return { ru: out.ru || any, en: out.en || any, uk: out.uk || out.en || any };
    };

    const name = text('');
    if (!name) return null;
    const card = { name };
    const description = text('_description');
    if (description) card.description = description;
    const lore = text('_lore');
    if (lore) card.lore = lore;
    for (let n = 0; n < 10; n += 1) {
        const note = text(`_note${n}`);
        if (note) card[`note${n}`] = note;
    }

    const values = cardValues(kv, damageOverride);
    const info = { descriptions: {}, values: {} };
    const ownDamage = levels(values.abilitydamage);
    if (ownDamage.some((part) => Number(part) > 0)) {
        info.descriptions.abilitydamage = { ...DAMAGE_LABEL };
        info.values.abilitydamage = ownDamage.join(' / ');
    }
    for (const key of Object.keys(kv.AbilityValues || {})) {
        const field = key.toLowerCase();
        let label = text(`_${key}`) || text(`_${field}`);
        const value = values[field];
        if (!label || label.en.includes('$') || value === undefined || value === '') continue;
        if (levels(value).every((part) => part === '0' || part === '0%')) continue;
        if (/(^|_)pct(_|$)/.test(field) && !label.en.startsWith('%')) {
            label = Object.fromEntries(Object.entries(label).map(([lang, l]) => [lang, `%${l}`]));
        }
        info.descriptions[field] = label;
        info.values[field] = levels(value).join(' / ');
        for (const extra of [`${field}_hero_levelup`, `${field}_levelup_interval`]) {
            if (values[extra] !== undefined) info.values[extra] = values[extra];
        }
    }
    card.values = values;
    card.valuesInfo = info;
    return card;
}

function patchAbilityIds(data) {
    const ids = new Set();
    for (const group of ['heroes', 'neutral_creeps', 'bosses']) {
        for (const entity of data[group] || []) {
            for (const ability of entity.abilities || []) {
                if (ability && ability.ability_id) ids.add(ability.ability_id);
            }
        }
    }
    return ids;
}

function buildAbilityCards(data, dir) {
    const ids = patchAbilityIds(data);
    if (!ids.size || !dir || !fs.existsSync(dir)) return {};
    const abilities = readRawAbilities(dir);
    const tokens = readTokens(dir);
    const damage = readDamageOverrides(dir);
    const cards = {};
    for (const id of ids) {
        const canonical = String(id).replace(/_custom$/, '');
        const kv = abilities[id] || abilities[`${canonical}_custom`] || abilities[canonical];
        if (!kv) continue;
        const card = buildAbilityCard(id, kv, tokens, damage[id] || damage[canonical]);
        if (card) cards[id] = card;
    }
    return cards;
}

module.exports = { buildAbilityCards };
