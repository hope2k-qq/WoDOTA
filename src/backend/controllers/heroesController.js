const fs = require('fs');
require('dotenv').config();
const path = require('path');
const textService = require('../services/textService');
const talentsService = require('../services/talentsService');
const abilitiesService = require('../services/abilitiesServise');
const abilitiesDataService = require('../services/abilitiesDataServise');
const talentAffects = require('../assets/talent_affects.json');

const ABILITY_DAMAGE_LABEL = {
    ru: 'УРОН:',
    uk: 'ШКОДА:',
    en: 'DAMAGE:',
    cs: 'POŠKOZENÍ:',
};

const dropLeadingMinus = (parts) => {
    const numbers = parts.map(part => Number(String(part).replace('%', '')));

    if (numbers.some(num => !Number.isFinite(num) || num > 0)) {
        return parts;
    }

    return parts.map(part => String(part).replace('-', ''));
};
const CHARGE_LOCALE = { ru: 'dota_russian', uk: 'dota_ukrainian', en: 'dota_english', cs: 'dota_czech' };
const chargeLabelsCache = {};

const chargeLabels = (lang) => {
    const file = CHARGE_LOCALE[lang] || CHARGE_LOCALE.en;
    if (chargeLabelsCache[file]) return chargeLabelsCache[file];

    let parts = [];
    try {
        const source = fs.readFileSync(path.join(__dirname, '../assets', `${file}.txt`), 'utf8');
        const found = source.match(/"DOTA_AbilityTooltip_AbilityCharges"\s+"([^"]*)"/);
        if (found) {
            parts = found[1]
                .split('<br>')
                .map(piece => piece.replace(/\{s:[^}]*\}/g, '').trim());
        }
    } catch (error) {
        console.warn(`[heroes] не прочитать ${file}.txt для подписей зарядов`);
    }

    chargeLabelsCache[file] = { max: parts[0] || null, restore: parts[1] || null };
    return chargeLabelsCache[file];
};

const levelList = (raw) => {
    const parts = String(raw ?? '').split(/[\s/]+/).filter(Boolean);
    if (!parts.length) return null;

    const unique = Array.from(new Set(parts));
    return (unique.length === 1 ? unique : parts).join(' / ');
};

const addCharges = (result, abilityData, formattedDetails, lang) => {
    const field = (key) => formattedDetails?.[key] ?? abilityData?.[key];

    const charges = levelList(field('abilitycharges'));
    if (!charges || Number(charges.split(' / ')[0]) <= 0) return;

    const labels = chargeLabels(lang);
    if (!labels.max) return;

    result.descriptions.abilitycharges = labels.max;
    result.values.abilitycharges = charges;

    const restore = levelList(field('abilitychargerestoretime'));
    if (restore && Number(restore.split(' / ')[0]) > 0 && labels.restore) {
        result.descriptions.abilitychargerestoretime = labels.restore;
        result.values.abilitychargerestoretime = restore;
    }
};

const replacements_heroes_affects = require('../config/replacements_heroes');

const affectsForHero = (heroName) => {
    const original = Object.keys(replacements_heroes_affects)
        .find(key => replacements_heroes_affects[key] === heroName) || heroName;

    const byAbility = talentAffects.heroes?.[original];
    if (!byAbility) return null;
    if (original === heroName) return byAbility;

    const renamed = {};
    Object.entries(byAbility).forEach(([ability, params]) => {
        const key = ability.startsWith(`${original}_`)
            ? `${heroName}_${ability.slice(original.length + 1)}`
            : ability;

        renamed[key] = params;
    });

    return renamed;
};
const getAllHeroesService = require('../services/getAllHeroesService');
const { getHeroAttributes } = require('../services/attributesService');
const heroDescriptionService = require('../services/heroDescriptionService');
const heroesAbilitiesGenerator = require('../services/heroesAbilitiesGenerator');
const patchesService = require('../services/patchesService');

exports.getHeroes = (req, res) => {
    try {
        const heroesData = getAllHeroesService.getHeroesData();
        if (!heroesData || heroesData.length === 0) {
            return res.status(500).json({ error: 'Heroes data not available' });
        }
        
        const attributesFilePath = path.join(__dirname, '..', 'data', 'heroesAttributes.json');
        const rawAttributesData = fs.readFileSync(attributesFilePath, 'utf-8');
        const attributesData = JSON.parse(rawAttributesData);
        
        const attributesMap = attributesData.reduce((acc, { name, primary_attr, custom_hero }) => {
            acc[name] = {
                primary_attr: primary_attr || 'unknown',
                custom_hero: custom_hero || false
            };
            return acc;
        }, {});
        
        const heroesWithAttributes = heroesData.map(hero => ({
            name: hero,
            primary_attr: attributesMap[hero]?.primary_attr || 'unknown',
            custom_hero: attributesMap[hero]?.custom_hero || false
        }));
        
        heroesWithAttributes.sort((a, b) => a.name.localeCompare(b.name));

        res.json(heroesWithAttributes);
    } catch (error) {
        console.error('Error loading heroes data:', error);
        res.status(500).json({ error: 'Failed to load heroes data' });
    }
};


exports.getHeroAttribute = (req, res) => {
    const { name } = req.params;

    try {
        const attributesFilePath = path.join(__dirname, '..', 'data', 'heroesAttributes.json');
        const rawAttributesData = fs.readFileSync(attributesFilePath, 'utf-8');
        const attributesData = JSON.parse(rawAttributesData);
        
        const heroAttributes = attributesData.find(hero => hero.name === name);

        if (!heroAttributes) {
            return res.status(404).json({ error: `Hero with name ${name} not found` });
        }
        
        res.json({ primary_attr: heroAttributes.primary_attr });
    } catch (error) {
        console.error('Error loading hero attribute:', error);
        res.status(500).json({ error: 'Failed to load hero attribute' });
    }
};

exports.getHeroData = (req, res) => {
    try {
        const heroName = decodeURIComponent(req.params.id);
        const lang = req.query.lang || req.params.lang || 'ru';
        const abilityNames = abilitiesService.getHeroAbilities()[heroName];
        const heroTalentsInformation = talentsService.loadHeroTalentByName(heroName);
        const heroAttributes = getHeroAttributes(heroName);
        

        if (!abilityNames) {
            return res.status(404).json({ error: `Abilities for hero ${heroName} not found` });
        }
        
        const heroData = textService.getHeroData(heroName, abilityNames);
        
        const heroTalentsDescription = heroData.heroTalentsData;
        const heroAbilitiesData = heroData.abilitiesData; 
        const abilitiesWithDetails = {};
        abilityNames.forEach(ability => {
            const abilityPrefix = `DOTA_Tooltip_ability_${ability}`;
            const abilityKeys = Object.keys(heroAbilitiesData).filter(key => key.startsWith(abilityPrefix));

            if (abilityKeys.length > 0) {
                abilitiesWithDetails[ability] = {};

                abilityKeys.forEach(key => {
                    let fieldName = key.replace(`${abilityPrefix}`, '').toLowerCase();
                    if (fieldName === '_custom' || fieldName === '') {
                        abilitiesWithDetails[ability]['name'] = heroAbilitiesData[key];
                    } else if (fieldName.startsWith('_custom_')) {
                        const cleanedFieldName = fieldName.replace('_custom_', '');
                        abilitiesWithDetails[ability][cleanedFieldName] = heroAbilitiesData[key];
                    } else if (fieldName.startsWith('_')) {
                        const cleanedFieldName = fieldName.replace('_', '');
                        abilitiesWithDetails[ability][cleanedFieldName] = heroAbilitiesData[key];
                    } else {
                        abilitiesWithDetails[ability][fieldName] = heroAbilitiesData[key];
                    }
                });

                const abilityDetails = abilitiesDataService.getAbilityDetails(ability);

                function formatValues(obj) {
                    const formattedObj = {};
                    for (const key in obj) {
                        if (Object.hasOwnProperty.call(obj, key)) {
                            let value = obj[key];

                            if (typeof value === "object" && value !== null && "value" in value) {
                                if (value.damagetypetooltip) {
                                    formattedObj[`${key}_damage_type`] = String(value.damagetypetooltip).toLowerCase();
                                }
                                value = value.value;
                            }

                            if (typeof value === "string") {
                                let formattedValue = value
                                    .split(" ")
                                    .map(part => {
                                        let num = parseFloat(part);
                                        if (!isNaN(num)) {
                                            return Number.isInteger(num) ? num.toFixed(0) : num.toString();
                                        }
                                        return part;
                                    });
                                
                                formattedValue = [...new Set(formattedValue)].join(" ");

                                formattedObj[key] = formattedValue;
                            } else {
                                formattedObj[key] = value;
                            }
                        }
                    }
                    return formattedObj;
                }

                function formatNumbersInObject(obj) {
                    const formattedObj = {};
                    for (const key in obj) {
                        if (Object.hasOwnProperty.call(obj, key)) {
                            let value = obj[key];

                            if (typeof value === "object" && value !== null && "value" in value) {
                                value = value.value;
                            }

                            if (typeof value === "string") {
                                let formattedValue = value
                                    .split(" ")
                                    .map(part => {
                                        const num = parseFloat(part);
                                        return !isNaN(num) && Number.isInteger(num) ? num.toFixed(0) : part;
                                    })
                                    .join(" ");
                                formattedObj[key] = formattedValue;
                            } else {
                                formattedObj[key] = value;
                            }
                        }
                    }
                    return formattedObj;
                }

                const formattedAbilityDetails = formatNumbersInObject(abilityDetails);

                function mergeValues(abilityData, formattedDetails) {
                    const result = { descriptions: {}, values: {} };

                    const ownDamage = String(abilityData.abilitydamage ?? '')
                        .split(/[\s/]+/)
                        .filter(Boolean);

                    if (ownDamage.some(part => Number(part) > 0)) {
                        result.descriptions.abilitydamage =
                            ABILITY_DAMAGE_LABEL[lang] || ABILITY_DAMAGE_LABEL.en;
                        result.values.abilitydamage = ownDamage.join(' / ');
                    }

                    addCharges(result, abilityData, formattedDetails, lang);

                    Object.entries(formattedDetails).forEach(([key, value]) => {
                        let normalValue = abilityData[key];
                        if (!normalValue && key.endsWith("width")) {
                            const lengthKey = key.replace("width", "length");
                            normalValue = abilityData[lengthKey];
                        }

                        if (typeof normalValue !== "string") {
                            normalValue = "";
                        }

                        if (!normalValue || normalValue === "0" || normalValue === "0%") {
                            return;
                        }

                        let prefix = "";
                        if (normalValue.startsWith("%")) {
                            prefix = "%";
                            normalValue = normalValue.slice(1).trim();
                        }

                        const valueArray = value.toString().split(" ").map(num => `${num.trim()}${prefix}`);
                        const uniqueValues = Array.from(new Set(valueArray)).filter(val => val !== "0" && val !== "0%" && val);

                        if (uniqueValues.length > 0) {
                            result.descriptions[key] = normalValue;
                            result.values[key] = dropLeadingMinus(uniqueValues).join(" / ");
                        }
                    });

                    return result;
                }
                
                abilitiesWithDetails[ability].values = formatValues(abilityDetails) || {};
                abilitiesWithDetails[ability].valuesInfo = mergeValues(abilitiesWithDetails[ability], formattedAbilityDetails);
            }
        });
        if (!heroTalentsInformation && Object.keys(abilitiesWithDetails).length === 0) {
            return res.status(404).json({ error: `Hero ${heroName} not found or has no data` });
        }
        
        res.json({
            talents_information: heroTalentsInformation || null,
            talents_description: heroTalentsDescription || null,
            abilities: abilitiesWithDetails,
            talent_affects: affectsForHero(heroName),
            characteristics: heroAttributes || null,
            description: heroDescriptionService.getHeroDescription(heroName, lang),
        });
    } catch (error) {
        console.error('Error loading hero data:', error);
        res.status(500).json({ error: 'Failed to load hero data' });
    }
};

exports.getAllHeroesData = (req, res, lang) => {
    try {
        const allHeroNames = getAllHeroesService.getHeroesData();
        const allHeroesData = {};

        allHeroNames.forEach(heroName => {
            const heroAbilities = abilitiesService.getHeroAbilities()[heroName];

            const innateAbility = heroAbilities.innate ? [heroAbilities.innate] : [];
            const abilityNames = heroAbilities.abilities || [];
            if (!abilityNames) {
                return;
            }

            const talentIcons = heroAbilities.talentAbilities || {};
            const talentAbilityNames = Object.keys(talentIcons);
            const heroTalentsInformation = talentsService.loadHeroTalentByName(heroName);
            const heroAttributes = getHeroAttributes(heroName);

            const heroData = textService.getHeroData(
                heroName,
                {
                    abilities: [...abilityNames, ...talentAbilityNames],
                    innate: innateAbility
                },
                lang
            );
            
            const heroTalentsDescription = heroData.heroTalentsData;
            const heroAbilitiesData = heroData.abilities;
            const heroInnateAbilityData = heroData.innate;
            const innateWithDetails = buildAbilitiesWithDetails(
                innateAbility,
                heroInnateAbilityData,
                abilitiesDataService
            );

            const abilitiesWithDetails = buildAbilitiesWithDetails(
                abilityNames,
                heroAbilitiesData,
                abilitiesDataService
            );
            
            function cleanPlus(value) {
                if (typeof value === "string") {
                    return value.replace(/^\+/, "");
                }

                if (typeof value === "object" && value !== null) {
                    const result = {};
                    for (const k in value) {
                        result[k] = cleanPlus(value[k]);
                    }
                    return result;
                }

                return value;
            }
            
            // function formatValues(obj) {
            //     const formattedObj = {};
            //      if(heroName === "kunkka"){
            //          console.log(obj)
            //      }
            //
            //     for (const key in obj) {
            //         if (Object.hasOwnProperty.call(obj, key)) {
            //             let value = obj[key];
            //
            //             if (typeof value === "object" && value !== null) {
            //                 if ("value" in value) {
            //                     value = value.value;
            //                 }
            //             }
            //
            //             if (typeof value === "string") {
            //                 let formattedValue = value
            //                     .split(" ")
            //                     .map(part => {
            //                         let num = parseFloat(part);
            //
            //                         if (!isNaN(num)) {
            //                             return Number.isInteger(num)
            //                                 ? num.toFixed(0)
            //                                 : num.toString();
            //                         }
            //
            //                         return part;
            //                     });
            //
            //                 formattedValue = [...new Set(formattedValue)].join(" ");
            //                 formattedObj[key] = cleanPlus(formattedValue);
            //
            //             } else {
            //                 formattedObj[key] = cleanPlus(value);
            //             }
            //         }
            //     }
            //
            //     return formattedObj;
            // }
            function formatValues(obj) {
                const formattedObj = {};
                for (const key in obj) {
                    if (Object.hasOwnProperty.call(obj, key)) {

                        let value = obj[key];

                        // обработка объектов
                        if (typeof value === "object" && value !== null) {
                            if (value.damagetypetooltip) {
                                formattedObj[`${key}_damage_type`] = String(value.damagetypetooltip).toLowerCase();
                            }

                            // value
                            let baseValue = value.value;
                            
                            if ("hero_levelup" in value) {
                                formattedObj[`${key}_hero_levelup`] = cleanPlus(
                                    value.hero_levelup
                                );
                            }

                            if ("levelup_interval" in value) {
                                formattedObj[`${key}_levelup_interval`] = cleanPlus(
                                    value.levelup_interval
                                );
                            }

                            value = baseValue;
                        }

                        // массив
                        if (Array.isArray(value)) {
                            formattedObj[key] = cleanPlus(
                                [...new Set(
                                    value.map(v => {
                                        const num = parseFloat(v);

                                        if (!isNaN(num)) {
                                            return Number.isInteger(num)
                                                ? num.toFixed(0)
                                                : num.toString();
                                        }

                                        return v;
                                    })
                                )].join(" ")
                            );

                            continue;
                        }

                        // строка
                        if (typeof value === "string") {

                            let formattedValue = value
                                .split(" ")
                                .map(part => {

                                    let num = parseFloat(part);

                                    if (!isNaN(num)) {
                                        return Number.isInteger(num)
                                            ? num.toFixed(0)
                                            : num.toString();
                                    }

                                    return part;
                                });

                            formattedValue = [...new Set(formattedValue)].join(" ");

                            formattedObj[key] = cleanPlus(formattedValue);

                        } else {

                            formattedObj[key] = cleanPlus(value);
                        }
                    }
                }

                return formattedObj;
            }

            function formatNumbersInObject(obj) {
                const formattedObj = {};

                for (const key in obj) {
                    if (Object.hasOwnProperty.call(obj, key)) {
                        let value = obj[key];

                        if (typeof value === "object" && value !== null) {
                            if ("hero_levelup" in value) {
                                formattedObj[`${key}_hero_levelup`] =
                                    String(value.hero_levelup);
                            }

                            if ("levelup_interval" in value) {
                                formattedObj[`${key}_levelup_interval`] = cleanPlus(
                                    value.levelup_interval
                                );
                            }
                            
                            if ("value" in value) {
                                value = value.value;
                            }
                        }

                        if (typeof value === "string") {
                            let formattedValue = value
                                .split(" ")
                                .map(part => {
                                    const num = parseFloat(part);

                                    return !isNaN(num) && Number.isInteger(num)
                                        ? num.toFixed(0)
                                        : part;
                                })
                                .join(" ");

                            formattedObj[key] = cleanPlus(formattedValue);

                        } else {
                            formattedObj[key] = cleanPlus(value);
                        }
                    }
                }
                return formattedObj;
            }

            function mergeValues(abilityData, formattedDetails) {
                const result = {
                    descriptions: {},
                    values: {}
                };

                const ownDamage = String(abilityData.abilitydamage ?? '')
                    .split(/[\s/]+/)
                    .filter(Boolean);

                if (ownDamage.some(part => Number(part) > 0)) {
                    result.descriptions.abilitydamage =
                        ABILITY_DAMAGE_LABEL[lang] || ABILITY_DAMAGE_LABEL.en;
                    result.values.abilitydamage = ownDamage.join(' / ');
                }

                addCharges(result, abilityData, formattedDetails, lang);

                Object.entries(formattedDetails).forEach(([key, value]) => {
                    if (key.endsWith("_hero_levelup")) {
                        return;
                    }
                    if (key.endsWith("_levelup_interval")) {
                        return;
                    }

                    let normalValue = abilityData[key];

                    if (!normalValue && key.endsWith("width")) {
                        const lengthKey = key.replace("width", "length");
                        normalValue = abilityData[lengthKey];
                    }

                    if (typeof normalValue !== "string") {
                        normalValue = "";
                    }

                    if (!normalValue || normalValue === "0" || normalValue === "0%") {
                        return;
                    }
                    
                    let rawValue = value;
                    
                    let extracted = [];

                    if (typeof rawValue === "object" && rawValue !== null) {
                        if (Array.isArray(rawValue)) {
                            extracted = rawValue.map(item => item?.value ?? "0");
                            rawValue.forEach(item => {
                                if (item?.hero_levelup !== undefined) {
                                    result.values[key + "_hero_levelup"] = item.hero_levelup;
                                }

                                if (item?.levelup_interval !== undefined) {
                                    result.values[`${key}_levelup_interval`] = item.levelup_interval;
                                }
                            });

                        } else {
                            extracted = [rawValue?.value ?? "0"];
                            if (rawValue?.hero_levelup !== undefined) {
                                result.values[key + "_hero_levelup"] = rawValue.hero_levelup;
                            }

                            if (rawValue?.levelup_interval !== undefined) {
                                result.values[`${key}_levelup_interval`] = rawValue.levelup_interval;
                            }
                        }
                    } else {
                        extracted = [rawValue ?? "0"];
                    }
                    
                    
                    const uniqueValues = Array.from(new Set(extracted))
                        .filter(val =>  val !== "0%" && val);
                    
                    if (uniqueValues.length > 0) {
                        result.descriptions[key] = normalValue;

                        result.values[key] = dropLeadingMinus(uniqueValues[0].split(" "))
                            .join(" / ");
                    }

                    const heroLevelupKey = `${key}_hero_levelup`;
                    const intervalKey = `${key}_levelup_interval`;

                    if (
                        formattedDetails[heroLevelupKey] &&
                        !result.values.hasOwnProperty(heroLevelupKey)
                    ) {
                        result.values[heroLevelupKey] =
                            String(formattedDetails[heroLevelupKey]).replace(/^\+/, "");
                    }

                    if (
                        formattedDetails[intervalKey] &&
                        !result.values.hasOwnProperty(intervalKey)
                    ) {
                        result.values[intervalKey] =
                            String(formattedDetails[intervalKey]).replace(/^\+/, "");
                    }
                });
                return result;
            }

            function buildAbilitiesWithDetails(
                abilitiesList = [],
                heroAbilitiesData,
                abilitiesDataService
            ) {
                const result = {};

                abilitiesList.forEach(ability => {

                    const abilityPrefix = `dota_tooltip_ability_${ability}`;

                    const abilityKeys = Object.keys(heroAbilitiesData)
                        .filter(key => key.startsWith(abilityPrefix));

                    if (abilityKeys.length === 0) {
                        return;
                    }

                    result[ability] = {};
                    abilityKeys.forEach(key => {

                        let fieldName = key
                            .replace(abilityPrefix, "")
                            .toLowerCase();

                        if (fieldName === "_custom" || fieldName === "") {

                            result[ability]["name"] = heroAbilitiesData[key];

                        } else if (fieldName.startsWith("_custom_")) {

                            const cleanedFieldName = fieldName.replace("_custom_", "");

                            result[ability][cleanedFieldName] = heroAbilitiesData[key];

                        } else if (fieldName.startsWith("_")) {

                            const cleanedFieldName = fieldName.replace("_", "");

                            result[ability][cleanedFieldName] = heroAbilitiesData[key];

                        } else {

                            result[ability][fieldName] = heroAbilitiesData[key];
                        }
                    });
                    
                    const abilityDetails =
                        abilitiesDataService.getAbilityDetails(ability, heroName);
                    
                    const formattedAbilityDetails =
                        formatNumbersInObject(abilityDetails);

                    result[ability].values =
                        formatValues(abilityDetails) || {};

                    result[ability].valuesInfo =
                        mergeValues(
                            result[ability],
                            formattedAbilityDetails
                        );
                });
                
                return result;
            }
            if (!heroTalentsInformation && Object.keys(abilitiesWithDetails).length === 0 && Object.keys(innateWithDetails).length === 0) {
                return;
            }
            
            const talentAbilitiesWithDetails = buildAbilitiesWithDetails(
                talentAbilityNames,
                heroAbilitiesData,
                abilitiesDataService
            );

            Object.entries(talentAbilitiesWithDetails).forEach(([name, ability]) => {
                ability.talentIcon = talentIcons[name] ?? null;
            });

            allHeroesData[heroName] = {
                talents_information: heroTalentsInformation || null,
                talents_description: heroTalentsDescription || null,
                innate: innateWithDetails,
                abilities: abilitiesWithDetails,
                talent_abilities: talentAbilitiesWithDetails,
                talent_affects: affectsForHero(heroName),
                characteristics: heroAttributes || null,
                description: heroDescriptionService.getHeroDescription(heroName, lang)
            };
        });

        const filePath = path.join(__dirname, `heroesData_${lang}.json`);
        fs.writeFileSync(filePath, JSON.stringify(allHeroesData, null, 2), 'utf8');

        const heroesDir = path.join(__dirname, '../data/heroes', lang);
        fs.mkdirSync(heroesDir, { recursive: true });

        Object.entries(allHeroesData).forEach(([heroName, heroData]) => {
            fs.writeFileSync(
                path.join(heroesDir, `${heroName}.json`),
                JSON.stringify(heroData, null, 2),
                'utf8'
            );
        });

        const changesDir = path.join(heroesDir, 'changes');
        fs.mkdirSync(changesDir, { recursive: true });

        const heroChanges = patchesService.collectHeroChanges(lang);
        Object.keys(allHeroesData).forEach((heroName) => {
            fs.writeFileSync(
                path.join(changesDir, `${heroName}.json`),
                JSON.stringify({ hero: heroName, patches: heroChanges[heroName] || [] }, null, 2),
                'utf8'
            );
        });

        res.json(allHeroesData);
    } catch (error) {
        console.error('Error loading all heroes data:', error);
        res.status(500).json({ error: 'Failed to load all heroes data' });
    }
};


exports.getAllHeroesDataJson = (req, res, lang) => {
    const jsonData = JSON.parse(fs.readFileSync(path.join(__dirname, `heroesData_${lang}.json`), 'utf8'));
    res.json(jsonData);
};

const HERO_DATA_LANGS = ['ru', 'uk', 'en', 'cs'];
const HERO_NAME_PATTERN = /^[a-z0-9_'-]+$/;

exports.getHeroDataByLang = (req, res) => {
    const { lang, name } = req.params;

    if (!HERO_DATA_LANGS.includes(lang) || !HERO_NAME_PATTERN.test(name)) {
        return res.status(400).json({ error: 'Invalid language or hero name' });
    }

    sendHeroFile(res, path.join(__dirname, '../data/heroes', lang, `${name}.json`));
};

exports.getHeroChangesByLang = (req, res) => {
    const { lang, name } = req.params;

    if (!HERO_DATA_LANGS.includes(lang) || !HERO_NAME_PATTERN.test(name)) {
        return res.status(400).json({ error: 'Invalid language or hero name' });
    }

    sendHeroFile(res, path.join(__dirname, '../data/heroes', lang, 'changes', `${name}.json`));
};

const sendHeroFile = (res, filePath) => {
    res.sendFile(filePath, {
        headers: {
            'Content-Type': 'application/json; charset=utf-8',
            'Cache-Control': 'public, max-age=31536000, immutable'
        }
    }, (error) => {
        if (error && !res.headersSent) {
            res.status(404).json({ error: 'Hero data not found' });
        }
    });
};

// exports.getAllHeroesDataJson = (req, res) => {
//     const filePath = path.join(__dirname, 'heroesData.json');
//
//     fs.readFile(filePath, 'utf8', (err, data) => {
//         if (err) {
//             return res.status(500).json({ error: 'Ошибка при чтении файла' });
//         }
//
//         try {
//             const jsonData = JSON.parse(data);
//             res.json(jsonData);
//         } catch (parseError) {
//             res.status(500).json({ error: 'Ошибка парсинга JSON' });
//         }
//     });
// };

const { v4: uuidv4 } = require('uuid');

const base62 = require('base62');


exports.createHeroBuild = async (req, res) => {
    const { heroName, currentTalentLevels, upgradeOrder, buildName, buildDescription } = req.body;

    if (!heroName || !currentTalentLevels || !upgradeOrder || !buildName) {
        return res.status(400).json({ error: 'Missing required fields' });
    }

    const uuid = uuidv4();
    
    let shortId = uuid.replace(/-/g, '').slice(0, 10);
    
    shortId = shortId.replace(/\d/g, '');
    
    while (shortId.length < 10) {
        const randomChar = Math.random() < 0.5
            ? String.fromCharCode(97 + Math.floor(Math.random() * 26)) 
            : String.fromCharCode(65 + Math.floor(Math.random() * 26));

        shortId += randomChar;
    }

    const buildsCollection = req.app.locals.db;
    
    const existingBuild = await buildsCollection.findOne({ id: shortId });

    if (existingBuild) {
        shortId = uuidv4().replace(/-/g, '').slice(0, 10).replace(/\d/g, '');
        while (shortId.length < 10) {
            const randomChar = Math.random() < 0.5
                ? String.fromCharCode(97 + Math.floor(Math.random() * 26))
                : String.fromCharCode(65 + Math.floor(Math.random() * 26));

            shortId += randomChar;
        }
    }
    
    const buildData = {
        id: shortId,
        heroName,
        currentTalentLevels,
        upgradeOrder,
        buildName: buildName,
        buildDescription: buildDescription || '',
        createdAt: new Date(),
    };
    const domen = process.env.DOMEN;
    
    buildsCollection.insertOne(buildData)
        .then(result => {
            res.json({ link: `${domen}/hero-build/${shortId}` });
        })
        .catch(error => {
            console.error("Error inserting build:", error);
            res.status(500).json({ error: 'Failed to save build' });
        });
};





exports.getHeroBuild = (req, res) => {
    const { id } = req.params; 
    const buildsCollection = req.app.locals.db; 
    
    buildsCollection.findOne({ id: id })
        .then(build => {
            if (!build) {
                return res.status(404).json({ error: 'Build not found' });
            }
            res.json(build);
        })
        .catch(error => {
            console.error("Error fetching build:", error);
            res.status(500).json({ error: 'Failed to fetch build' });
        });
};

exports.generateHeroesAbilities = (req, res) => {
    try {
        const result = heroesAbilitiesGenerator.writeHeroesAbilities();

        res.json({
            ok: true,
            heroes: result.heroes,
            abilities: result.abilities,
            innates: result.innates,
            warnings: result.warnings,
        });
    } catch (error) {
        console.error('Error generating heroes abilities:', error);
        res.status(500).json({ error: 'Failed to generate heroes abilities' });
    }
};
