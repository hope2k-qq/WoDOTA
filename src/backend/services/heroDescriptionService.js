const fs = require('fs');
const path = require('path');

const replacements_heroes = require('../config/replacements_heroes');

const langMap = {
    ru: 'russian',
    en: 'english',
    cs: 'czech',
    uk: 'ukrainian',
};

const cache = {};
const warned = {};

function toInternalName(heroName) {
    for (const [internal, site] of Object.entries(replacements_heroes)) {
        if (site === heroName) {
            return internal;
        }
    }
    return heroName;
}

function loadDescriptions(langCode) {
    const langFull = langMap[langCode] || 'english';

    if (cache[langFull]) {
        return cache[langFull];
    }

    const filePath = path.join(__dirname, '../assets', `dota_${langFull}.txt`);

    if (!fs.existsSync(filePath)) {
        if (!warned[langFull]) {
            warned[langFull] = true;
            console.warn(`[hero-description] dota_${langFull}.txt not found in assets, heroes will have no short description`);
        }
        cache[langFull] = {};
        return cache[langFull];
    }

    const fileContent = fs.readFileSync(filePath, 'utf-8').replace(/^﻿/, '');
    const descriptions = {};
    const pattern = /"npc_dota_hero_([A-Za-z0-9_]+)_npedesc1"\s+"((?:[^"\\]|\\.)*)"/g;

    let match;
    while ((match = pattern.exec(fileContent)) !== null) {
        descriptions[match[1]] = match[2]
            .replace(/\n/g, ' ')
            .replace(/\\"/g, '"')
            .replace(/<[^>]+>/g, '')
            .replace(/\s+/g, ' ')
            .trim();
    }

    cache[langFull] = descriptions;
    return descriptions;
}

exports.getHeroDescription = (heroName, langCode) => {
    const descriptions = loadDescriptions(langCode);
    return descriptions[toInternalName(heroName)] || null;
};
