const fs = require('fs');
const path = require('path');

const { reversedHeroes } = require('../config/replacements_heroes2');

let damageTypeOverrides = { heroes: {} };
try {
    damageTypeOverrides = require('../assets/ability_damage_types.json');
} catch (error) {
    console.warn('[abilitiesData] нет ability_damage_types.json — тип урона берётся из KV');
}

const abilitiesDataService = {
    getAbilityDetails: (abilityName, heroName) => {
        const heroKey = reversedHeroes[heroName] ?? heroName;
        let updatedAbilityName = abilityName.replace(
            new RegExp("^" + heroName),
            heroKey
        );
        let originalHeroName = reversedHeroes[heroName] ?? heroName;
        
        const primaryFilePath = path.resolve(__dirname, '../assets/npc_abilities_custom.txt');
        const secondaryFilePath = path.resolve(__dirname, `../assets/npc_dota_hero_${originalHeroName}.txt`);

        let abilityDetails = findAbilityDetails(primaryFilePath, abilityName);
        if (!abilityDetails) {
            abilityDetails = findAbilityDetails(primaryFilePath, updatedAbilityName);
        }

        if (!abilityDetails) {
            abilityDetails = findAbilityDetails(secondaryFilePath, updatedAbilityName);
        }

        if (!abilityDetails) {
            abilityDetails = findAbilityDetails(secondaryFilePath, abilityName);
        }

        if (!abilityDetails) {
            return null;
        }

        const realType = (damageTypeOverrides.heroes?.[originalHeroName] || {})[abilityName]
            ?? (damageTypeOverrides.heroes?.[originalHeroName] || {})[updatedAbilityName];

        if (realType) {
            abilityDetails.abilityunitdamagetype = realType.toLowerCase();
        }

        return abilityDetails;
    },
};

const findAbilityDetails = (filePath, abilityName) => {
    try {
        const fileContent = fs.readFileSync(filePath, 'utf-8');
        // const abilityRegex = new RegExp(`"${abilityName}(_custom)?"\\s*{[^}]*?"AbilityValues"\\s*{`, 'gs');
        
        // let match = fileContent.match(abilityRegex);
        let abilityValuesBlock = null;

        const baseRegex = new RegExp(
            `"${abilityName}"\\s*{[^}]*?"AbilityValues"\\s*{`,
            's'
        );

        const customRegex = new RegExp(
            `"${abilityName}_custom"\\s*{[^}]*?"AbilityValues"\\s*{`,
            's'
        );

        let match = fileContent.match(baseRegex);
        let isCustom = false;

        if (!match) {
            match = fileContent.match(customRegex);
            isCustom = true;
        }

        if (match) {
            const startIndex = fileContent.indexOf(match[0]) + match[0].length - 1;
            abilityValuesBlock = extractNestedBlock(fileContent, startIndex);
        } else {
            const fallbackRegex = new RegExp(`"${abilityName}(_custom)?"\\s*{`, 'gs');
            match = fileContent.match(fallbackRegex);

            if (!match) {
                return null;
            }
        }
        
        const extraFields = extractExtraFields(fileContent, abilityName);
        
        const abilityData = abilityValuesBlock ? parseBlock(abilityValuesBlock) : {};

        return { ...abilityData, ...extraFields };
    } catch (err) {
        console.error(`Error reading file ${filePath}:`, err);
        return null;
    }
};


// Extract extra fields for a specific ability
const extractExtraFields = (fileContent, abilityName) => {
    const extraFields = {};

    // Список разрешённых полей в нижнем регистре
    const allowedFields = [
        "abilitycooldown",
        "abilitycharges",
        "abilitychargerestoretime",
        "abilitycastrange",
        "abilitymanacost",
        "abilitydamage",
        "abilitychanneltime",
        "abilityduration",
        "abilitybehavior",
        "abilityunittargetteam",
        "abilityunittargettype",
        "abilityunitdamagetype",
        "spelldispellabletype",
        "spellimmunitytype",
        "isbreakable",
    ];
    
    // Регулярка для поиска блока способности
    const headerRegex = new RegExp(`"${abilityName}(_custom)?"\\s*{`, 's');
    const abilityBlockMatch = fileContent.match(headerRegex);


    if (!abilityBlockMatch) {
        console.error(`Блок для способности "${abilityName}" не найден.`);
        return extraFields; // Если блок не найден, возвращаем пустой объект
    }

    // Извлекаем весь блок способности
    const braceIndex =
        fileContent.indexOf(abilityBlockMatch[0]) + abilityBlockMatch[0].length - 1;
    const abilityBlock = extractNestedBlock(fileContent, braceIndex);

    if (!abilityBlock) {
        return extraFields;
    }

    // Регулярка для извлечения любых пар "ключ - значение"
    const fieldRegex = /"([^"]+)"\s+"([^"]+)"/g;
    let match;

    while ((match = fieldRegex.exec(abilityBlock)) !== null) {
        const field = match[1].trim().toLowerCase();
        const value = match[2].trim().toLowerCase();

        // Добавляем только разрешённые поля
        if (allowedFields.includes(field) && !(field in extraFields)) {
            extraFields[field] = value; // Можно: `value.toLowerCase()` для lowercase значений
        }
    }

    return extraFields;
};





const extractNestedBlock = (text, startIndex) => {
    let openBraces = 0;
    let inQuotes = false;
    let escapeNext = false;
    let blockStart = startIndex;
    let blockContent = '';

    for (let i = blockStart; i < text.length; i++) {
        const char = text[i];

        if (char === '\\' && !escapeNext) {
            escapeNext = true;
            continue;
        }

        if (char === '"' && !escapeNext) {
            inQuotes = !inQuotes;
        }
        escapeNext = false;

        if (!inQuotes) {
            if (char === '{') {
                openBraces++;
            } else if (char === '}') {
                openBraces--;
                if (openBraces === 0) {
                    return blockContent.trim();
                }
            }
        }

        if (openBraces > 0) {
            blockContent += char;
        }
    }
    return null;
};
const parseBlock = (block) => {
    const result = {};
    const regex = /"([^"]+)"\s*({[^}]*}|".*?")/gs;

    for (const match of block.matchAll(regex)) {
        const key = match[1].toLowerCase();
        const valueBlock = match[2].trim();

        if (valueBlock.startsWith('{')) {
            result[key] = parseBlock(valueBlock.slice(1, -1));
        } else {
            result[key] = valueBlock.replace(/^"|"$/g, '');
        }
    }

    return result;
};

module.exports = abilitiesDataService;
