import React, {useEffect, useMemo, useRef, useState} from 'react';
import styles from "./abilities_section.module.scss";
import {formatAbilityDescription} from '../../../../utils/formatAbilityDescription';
import {AbilitiesSectionProps} from '../../../../types/heroes';
import {useTranslation} from "react-i18next";
import {useAltKey} from "../../../../hooks/useAltKey";
import {useIsTouch} from "../../../../hooks/useIsTouch";
import {useInView} from "../../../../hooks/useInView";
import {getImageUrl} from "../../../../utils/r2Storage";
import { ReactComponent as TalentsIcon } from "../../../../assets/icons/TalentsIcon.svg";

const DAMAGE_MODIFIER = /reduc|amplif|_amp(?![a-z])|absorb|incoming|outgoing/;


const AbilitiesSection: React.FC<AbilitiesSectionProps> = ({
                                                               heroName,
                                                               heroAbilities,
                                                               heroInnate,
                                                               heroTalentAbilities,
                                                               talentAffects
                                                           }) => {
    const {t} = useTranslation();
    const [selectedAbility, setSelectedAbility] = useState<string | null>(null);
    const [videoError, setVideoError] = useState(false);
    const [imgSrc, setImgSrc] = useState("");
    const altKeyHeld = useAltKey();
    const isTouch = useIsTouch();
    const [tapOpened, setTapOpened] = useState(false);
    const altPressed = altKeyHeld || tapOpened;
    const videoWrapperRef = useRef<HTMLDivElement>(null);
    const videoInView = useInView(videoWrapperRef);

    const combinedAbilities = useMemo(() => {
        const result: any[] = [];

        if (heroInnate) {
            const innateKey = Object.keys(heroInnate)[0];

            if (innateKey) {
                result.push({
                    key: `innate_${innateKey}`,
                    originalKey: innateKey,
                    ...heroInnate[innateKey],
                    isInnate: true
                });
            }
        }

        if (heroAbilities) {
            Object.entries(heroAbilities).forEach(([key, value]) => {
                result.push({
                    key,
                    originalKey: key,
                    ...value,
                    isInnate: false
                });
            });
        }

        Object.entries(heroTalentAbilities ?? {}).forEach(([key, value]) => {
            result.push({
                key,
                originalKey: key,
                ...(value as object),
                isInnate: false,
                isTalent: true
            });
        });

        return result;
    }, [heroInnate, heroAbilities, heroTalentAbilities]);


    // Анимация fade
    // useEffect(() => {
    //     if (selectedAbility) {
    //
    //         setIsFading(true);
    //
    //         const timeout = setTimeout(() => {
    //             setIsFading(false);
    //         }, 400);
    //
    //         return () => clearTimeout(timeout);
    //     }
    // }, [selectedAbility]);

    useEffect(() => {
        setVideoError(false);
        setTapOpened(false);
    }, [selectedAbility]);

    useEffect(() => {
        if (!combinedAbilities.length) return;

        setSelectedAbility(prev =>
            prev && combinedAbilities.some(a => a.key === prev)
                ? prev
                : combinedAbilities[0].key
        );
    }, [combinedAbilities]);

    const parseAbilityDescription = (description: string = "") => {
        const text = description.replace('\\n', '');

        const fontTag = /<font\s+color=\\?"(#[0-9a-fA-F]{3,8})\\?"\s*>([\s\S]*?)<\/font>/gi;
        const colored: React.ReactNode[] = [];
        let cursor = 0;
        let match: RegExpExecArray | null;

        while ((match = fontTag.exec(text)) !== null) {
            if (match.index > cursor) colored.push(text.slice(cursor, match.index));
            colored.push(
                <span key={colored.length} style={{ color: match[1] }}>{match[2]}</span>
            );
            cursor = match.index + match[0].length;
        }

        if (cursor > 0) {
            if (cursor < text.length) colored.push(text.slice(cursor));
            return colored;
        }

        return text
            .replace(/<[^>]*>/g, '')
            .split(/(\{"text":.*?\})/g)
            .map((part, index) => {
                try {
                    const parsed = JSON.parse(part);

                    if (parsed.text && parsed.color) {
                        return (
                            <span
                                key={index}
                                style={{color: parsed.color}}
                            >
                                {parsed.text}
                            </span>
                        );
                    }
                } catch (e) {
                    return part;
                }

                return part;
            });
    };

    const getAbilityIcon = (key: string, ability: any) => {
        if (ability?.isInnate) {
            return getImageUrl("abilities/innate_icon.png");
        }

        if (ability?.isTalent && ability?.talentIcon) {
            return getImageUrl(`images/heroes/talents/${ability.talentIcon}.webp`);
        }

        return getImageUrl(`abilities/${key}.webp`);
    };

    const selected = useMemo(() => {
        return combinedAbilities.find(a => a.key === selectedAbility) || null;
    }, [combinedAbilities, selectedAbility]);

    const isSet = (value?: string | null) => Boolean(value) && value !== "0";

    const isUnusedStat = (key: string) => {
        const parts = String(selected?.valuesInfo?.values?.[key] ?? "")
            .split(/[\s/]+/)
            .filter(Boolean);

        if (!parts.length) return false;
        if (!parts.every(part => Number(part.replace(",", ".")) === 0)) return false;

        const levelUp = selected?.valuesInfo?.values?.[`${key}_hero_levelup`];
        return !levelUp || Number(levelUp) === 0;
    };

    const allStatKeys = Object.keys(selected?.valuesInfo?.descriptions ?? {});
    const usedStatKeys = allStatKeys.filter(key => !isUnusedStat(key));

    const statKeys = usedStatKeys.length > 0 ? usedStatKeys : allStatKeys;

    const hasStats = statKeys.length > 0;

    const pick = (raw: unknown, map: Record<string, string>) => {
        const tokens = String(raw ?? "").split("|").map(token => token.trim());
        const hit = Object.keys(map).find(token => tokens.includes(token));
        return hit ? map[hit] : null;
    };

    const behavior = pick(selected?.values?.abilitybehavior, {
        dota_ability_behavior_unit_target: "b_unit_target",
        dota_ability_behavior_point: "b_point",
        dota_ability_behavior_channelled: "b_channelled",
        dota_ability_behavior_toggle: "b_toggle",
        dota_ability_behavior_aura: "b_aura",
        dota_ability_behavior_no_target: "b_no_target",
        dota_ability_behavior_passive: "b_passive",
    });

    const dispellable = pick(selected?.values?.spelldispellabletype, {
        spell_dispellable_yes_strong: "d_yes_strong",
        spell_dispellable_yes: "d_yes",
        spell_dispellable_no: "d_no",
    });

    const damageType = pick(selected?.values?.abilityunitdamagetype, {
        damage_type_magical: "dmg_magical",
        damage_type_physical: "dmg_physical",
        damage_type_pure: "dmg_pure",
    });

    const breakableRaw = selected?.values?.isbreakable;
    const breakable =
        breakableRaw === undefined || breakableRaw === null
            ? null
            : String(breakableRaw) === "0" ? "br_no" : "br_yes";

    const spellImmunity = pick(selected?.values?.spellimmunitytype, {
        spell_immunity_allies_yes_enemies_no: "i_allies_only",
        spell_immunity_enemies_yes: "i_yes",
        spell_immunity_allies_yes: "i_yes",
        spell_immunity_enemies_no: "i_no",
        spell_immunity_allies_no: "i_no",
    });

    const targetTeam = pick(selected?.values?.abilityunittargetteam, {
        dota_unit_target_team_enemy: "enemy",
        dota_unit_target_team_friendly: "friendly",
        dota_unit_target_team_both: "both",
    });

    const targetTypes = new Set(
        String(selected?.values?.abilityunittargettype ?? "").split("|").map(token => token.trim())
    );
    const isTarget = (name: string) => targetTypes.has(`dota_unit_target_${name}`);

    const affectsKey = (() => {
        if (isTarget("tree") && isTarget("basic")) return "a_trees_enemy_units";
        if (isTarget("tree") && !isTarget("hero") && !isTarget("basic")) return "a_trees";
        if (targetTeam === "both") return isTarget("hero") || isTarget("basic") ? "a_units" : null;

        const side = targetTeam === "enemy" ? "enemy" : targetTeam === "friendly" ? "allied" : null;
        if (!side) return null;

        if (isTarget("building")) {
            return isTarget("hero") && !isTarget("basic")
                ? `a_${side}_hero_buildings`
                : `a_${side}_units_buildings`;
        }
        if (isTarget("all")) return side === "enemy" ? "a_enemy" : "a_allies";
        if (isTarget("basic")) return `a_${side}_units`;
        if (isTarget("hero")) return `a_${side}_hero`;
        if (isTarget("creep")) return `a_${side}_creeps`;
        return null;
    })();

    const affects = affectsKey ? t(`ability_meta.${affectsKey}`) : null;

    const damageTone = damageType ? damageType.replace("dmg_", "") : null;

    type MetaRow = { label: string; value: string; tone?: string };

    const metaLeft = [
        behavior && { label: "behavior", value: t(`ability_meta.${behavior}`) },
        affects && { label: "affects", value: affects },
        damageType && {
            label: "damage_type",
            value: t(`ability_meta.${damageType}`),
            tone: damageTone ?? undefined,
        },
    ].filter(Boolean) as MetaRow[];

    const metaRight = [
        spellImmunity && {
            label: "spell_immunity",
            value: t(`ability_meta.${spellImmunity}`),
            tone: spellImmunity === "i_yes" ? "positive" : undefined,
        },
        dispellable && {
            label: "dispellable",
            value: t(`ability_meta.${dispellable}`),
            tone: dispellable === "d_no" || dispellable === "d_yes_strong" ? "negative" : undefined,
        },
        breakable && { label: "breakable", value: t(`ability_meta.${breakable}`) },
    ].filter(Boolean) as MetaRow[];

    const hasMeta = metaLeft.length > 0 || metaRight.length > 0;
    const hasFields =
        isSet(selected?.values?.abilitycooldown) ||
        isSet(selected?.values?.abilitychargerestoretime) ||
        isSet(selected?.values?.abilitymanacost) ||
        isSet(selected?.values?.abilitycastrange);
    const abilityValues = Object.fromEntries(
        Object.entries(selected?.values || {}).map(([key, value]) => [
            key,
            typeof value === 'object' && value !== null ? JSON.stringify(value) : String(value),
        ])
    );

    const notes = Object.keys(selected ?? {})
        .filter(key => /^note\d+$/.test(key))
        .sort((a, b) => Number(a.slice(4)) - Number(b.slice(4)))
        .map(key => (selected as Record<string, unknown>)[key])
        .filter(note => typeof note === 'string' && note.trim()) as string[];

    const hasNotes = notes.length > 0;

    const hasLevelup = Object.keys(selected?.valuesInfo?.values ?? {}).some(key =>
        key.endsWith('_hero_levelup')
    );
    const hasAltContent = hasNotes || hasLevelup;
    const hasLore = Boolean(selected?.lore);
    const hasAbilityDetails = hasMeta || hasStats || hasFields || hasLore || hasNotes;

    useEffect(() => {
        if (!selected?.originalKey) return;

        const primarySrc = getAbilityIcon(selected.originalKey, selected);

        const fallbackSrc = getImageUrl("abilities/innate_icon.png");

        const img = new Image();

        img.onload = () => {
            setImgSrc(primarySrc);
        };

        img.onerror = () => {
            setImgSrc(fallbackSrc);
        };

        img.src = primarySrc;
    }, [selected]);


    const renderAbilities2 = () => {

        if (
            !combinedAbilities ||
            Object.keys(combinedAbilities).length === 0
        ) {
            return <div></div>;
        }

        return (

            <div>

                <div className={styles.render_talents_title}>
                    {t('abilities')}
                </div>

                <div className={styles.render2Container}>

                    <div className={styles.render2AbilityWrapper}>
                        <div className={styles.render2VideoWrapper} ref={videoWrapperRef}>


                            {selected && videoInView && (
                                <>
                                    {!videoError && !selected?.isTalent ? (
                                        <video
                                            className={styles.render2videoElement}
                                            src={getImageUrl(`abilities_preview/video/${heroName}/${selected?.originalKey}.webm`)}
                                            autoPlay
                                            loop
                                            muted
                                            playsInline
                                            poster={getImageUrl(`abilities_preview/images/${heroName}/${selected.originalKey}.webp`)}
                                            onError={(e) => {
                                                e.currentTarget.poster = "/noFound.png";
                                            }}
                                        />
                                    ) : (
                                        <img
                                            className={styles.render2videoElement}
                                            src="/noFound.png"
                                            alt="not found"
                                            loading="lazy"
                                        />
                                    )}
                                </>
                            )}
                        </div>


                        <div className={styles.render2AbilitiesList}>
                            {combinedAbilities.length > 0 &&
                                combinedAbilities.map((ability) => {
                                    const isSelected = selectedAbility === ability.key;

                                    return (
                                        <div
                                            key={ability.key}
                                            className={`${styles.render2ImageWrapper} ${
                                                ability.isInnate ? '' : styles.render2ImageWrapperAbilities
                                            }`}
                                        >
                                            <img
                                                src={getAbilityIcon(ability.key, ability)}
                                                loading="lazy"
                                                alt={ability?.name || "ability"}
                                                className={`${styles.render2ImageSmall} ${
                                                    !isSelected ? styles.grayscale : ''
                                                }`}
                                                onClick={() => setSelectedAbility(ability.key)}
                                            />
                                            {ability.isTalent && (
                                                <TalentsIcon
                                                    className={`${styles.render2TalentBadge} ${
                                                        !isSelected ? styles.render2TalentBadgeDim : ''
                                                    }`}
                                                />
                                            )}
                                        </div>
                                    );
                                })}
                        </div>

                    </div>

                    <div className={styles.render2AbilityInfo}>

                        {selected && (
                            <div>
                                <div className={styles.render2AbilityInfoContainer}>

                                    <img
                                        src={imgSrc}
                                        loading="lazy"
                                        alt={selected?.name || "ability"}
                                        className={selected?.isInnate ? '' : styles.render2ImageWrapperAbilities}
                                    />
                                    <div>

                                        <div className={styles.render2AbilityName}>
                                            {selected.name || "Unknown Ability"}
                                        </div>
                                        {selected?.isInnate &&
                                            <div className={styles.render2AbilityInnate}>
                                                {t("innate_ability")}
                                            </div>
                                        }
                                        <div
                                            className={styles.render2AbilityDescription}
                                            dangerouslySetInnerHTML={{
                                                __html: formatAbilityDescription(
                                                    selected?.description || "",
                                                    Object.fromEntries(
                                                        Object.entries(
                                                            selected?.values || {}
                                                        ).map(([key, value]) => [

                                                            key,

                                                            typeof value === "object" &&
                                                            value !== null
                                                                ? JSON.stringify(value)
                                                                : String(value)

                                                        ])
                                                    )
                                                )
                                            }}
                                        />

                                    </div>

                                </div>

                                {hasAbilityDetails && (
                                <div className={styles.render2AbilityValuesContainer}>

                                    {hasMeta && (
                                        <div className={styles.render2AbilityMeta}>
                                            {[metaLeft, metaRight].filter(column => column.length).map((column, index) => (
                                                <div key={index} className={styles.render2AbilityMetaColumn}>
                                                    {column.map(row => (
                                                        <div key={row.label} className={styles.render2AbilityMetaItem}>
                                                            <span className={styles.abilityDescription}>
                                                                {t(`ability_meta.${row.label}`)}:
                                                            </span>
                                                            <span
                                                                className={`${styles.abilityValue} ${row.tone ? styles[`damage_${row.tone}`] : ''}`}
                                                            >
                                                                {row.value}
                                                            </span>
                                                        </div>
                                                    ))}
                                                </div>
                                            ))}
                                        </div>
                                    )}

                                    {hasNotes && altPressed && (
                                        <div className={styles.render2AbilityNotes}>
                                            {notes.map((note, index) => (
                                                <div
                                                    key={index}
                                                    dangerouslySetInnerHTML={{
                                                        __html: formatAbilityDescription(note, abilityValues),
                                                    }}
                                                />
                                            ))}
                                        </div>
                                    )}

                                    <div className={styles.render2AbilityValues}>

                                        {statKeys.map((key) => (

                                                <div
                                                    key={key}
                                                    className={styles.abilityValueItem}
                                                >

                                                        <span className={styles.abilityDescription}>
    {(() => {
        const desc =
            selected?.valuesInfo?.descriptions?.[key] || "";

        return parseAbilityDescription(
            desc.startsWith("%") ? desc.slice(1).trim() : desc
        );
    })()}
</span>

                                                    <span className={styles.abilityValue}>
{(() => {
    const baseValue = selected?.valuesInfo?.values?.[key];
    const levelUpKey = `${key}_hero_levelup`;
    const intervalKey = `${key}_levelup_interval`;

    const levelUpValue = selected?.valuesInfo?.values?.[levelUpKey];
    const interval = selected?.valuesInfo?.values?.[intervalKey];
    const intervalNum = Number(interval);
    const shouldNotSum = intervalNum > 1;

    const desc =
        selected?.valuesInfo?.descriptions?.[key] || "";

    const isPercent = desc.startsWith("%");

    const splitLevels = (v: unknown) =>
        String(v ?? "").split(/[\s/]+/).filter(Boolean);

    const format = (v: string | number | undefined | null) => {
        if (v === undefined || v === null) return v;

        const parts = splitLevels(v);
        if (!parts.length) return v;

        const formatted = parts.map(part => {
            const num = Number(part.replace(",", "."));
            if (isNaN(num)) return null;

            const rounded = Math.round(num * 100) / 100;
            const final = Number.isInteger(rounded) ? Math.trunc(rounded) : rounded;

            return `${final}${isPercent ? "%" : ""}`;
        });

        if (formatted.some(part => part === null)) return v;

        const unique = Array.from(new Set(formatted));
        return (unique.length === 1 ? unique : formatted).join(" / ");
    };

    const markedType = selected?.values?.[`${key}_damage_type`];
    const markedTone = markedType
        ? String(markedType).replace("damage_type_", "").replace("magical", "magical")
        : null;
    const keyTone = /damage/.test(key) && !DAMAGE_MODIFIER.test(key) ? damageTone : null;
    const valueTone = markedTone ?? keyTone;
    const tone = valueTone ? styles[`damage_${valueTone}`] : null;

    const talentMark = talentAffects?.[selected?.originalKey]?.[key]?.length ? (
        <button
            type="button"
            className={styles.paramTalentMark}
            title={t('show_talent')}
            onClick={() => window.dispatchEvent(
                new CustomEvent('wodota:spotlight-talent', {
                    detail: { talents: talentAffects[selected.originalKey][key] },
                })
            )}
        >
            <TalentsIcon />
        </button>
    ) : null;

    const paint = (value: unknown, tail: React.ReactNode = null) => {
        const parts = String(value ?? "").split(" / ");
        const last = parts.length - 1;

        return parts.map((part, index) => {
            const number = tone ? <span className={tone}>{part}</span> : part;

            return (
                <React.Fragment key={index}>
                    {index > 0 ? " / " : null}
                    {index === last
                        ? <span className={styles.valueTail}>{number}{tail}</span>
                        : number}
                </React.Fragment>
            );
        });
    };

    const sumWithLevelup = (base: unknown, bonus: unknown) => {
        const add = Number(bonus);
        const parts = splitLevels(base);
        if (isNaN(add) || !parts.length) return base;

        const summed = parts.map(part => {
            const num = Number(part.replace(",", "."));
            return isNaN(num) ? null : num + add;
        });

        return summed.some(part => part === null) ? base : summed.join(" / ");
    };

    const levelText =
        intervalNum > 1
            ? `${t("every_levels1")} ${intervalNum}${t("every_levels2")}`
            : t("per_level");


    const finalValue =
        shouldNotSum
            ? baseValue
            : sumWithLevelup(baseValue, levelUpValue);

    if (levelUpValue && baseValue !== undefined) {
        const levelupTail = (
            <>
                <span className={styles.heroLevelup}>
                    {altPressed ? (
                        <span className={styles.heroLevelupTextAlt}>
                            {" "}(
                            {Number(baseValue) === 0
                                ? `${format(levelUpValue)} ${levelText})`
                                : `${format(baseValue)} ${
                                    Number(levelUpValue) < 0 ? "-" : "+"
                                } ${format(Math.abs(Number(levelUpValue)))} ${levelText})`
                            }
                        </span>
                    ) : (
                        <img
                            src={getImageUrl("abilities/innate_icon_small.png")}
                            alt="level up"
                            className={styles.levelupIcon}
                        />
                    )}
                </span>
                {talentMark}
            </>
        );

        return paint(format(finalValue), levelupTail);
    }

    return paint(format(baseValue), talentMark);
})()}
</span>

                                                </div>
                                            ))}

                                    </div>

                                    {hasFields && (
                                    <div className={styles.render2AbilityFields}>

                                        {(() => {
                                            const own = selected?.values?.abilitycooldown;
                                            const cooldown = own && own !== "0"
                                                ? own
                                                : selected?.values?.abilitychargerestoretime;
                                            return cooldown && cooldown !== "0";
                                        })() && (() => {

                                                const cooldown = selected?.values?.abilitycooldown && selected?.values?.abilitycooldown !== "0"
                                                    ? selected?.values?.abilitycooldown
                                                    : selected?.values?.abilitychargerestoretime;
                                                const levelup = Number(
                                                    selected?.values?.abilitycooldown_hero_levelup || 0
                                                );

                                                const formatCooldown = (value: string | number) => {
                                                    if (typeof value === "string") {
                                                        return value
                                                            .split(" ")
                                                            .map(v => Number(v) + levelup)
                                                            .join(" / ");
                                                    }

                                                    return Number(value) + levelup;
                                                };

                                                return (
                                                    <div className={styles.render2FieldItem}>
                                                        <img
                                                            src={"/cooldown.png"}
                                                            alt={"cooldown"}
                                                            loading="lazy"
                                                        />

                                                        {formatCooldown(cooldown)}
                                                    </div>
                                                );
                                            })()}

                                        {selected?.values?.abilitymanacost &&
                                            selected?.values?.abilitymanacost !== "0" && (

                                                <div className={styles.render2FieldItem}>

                                                    <div className={styles.mana_icon}></div>

                                                    {typeof selected
                                                        ?.values
                                                        ?.abilitymanacost === 'string'

                                                        ? selected
                                                            .values
                                                            .abilitymanacost
                                                            .split(' ')
                                                            .join(' / ')

                                                        : selected
                                                            ?.values
                                                            ?.abilitymanacost
                                                    }

                                                </div>
                                            )}

                                        {selected?.values?.abilitycastrange &&
                                            selected?.values?.abilitycastrange !== "0" && (

                                                <div className={styles.render2FieldItem}>

                                                    <img
                                                        src={"/castrange.png"}
                                                        alt={"castrange"}
                                                        loading="lazy"
                                                    />

                                                    {typeof selected
                                                        ?.values
                                                        ?.abilitycastrange === 'string'

                                                        ? selected
                                                            .values
                                                            .abilitycastrange
                                                            .split(' ')
                                                            .join(' / ')

                                                        : selected
                                                            ?.values
                                                            ?.abilitycastrange
                                                    }

                                                </div>
                                            )}

                                    </div>
                                    )}

                                    {selected?.lore && (

                                        <div className={styles.lore_container}>
                                            <div>
                                                {selected?.lore}
                                            </div>
                                        </div>

                                    )}

                                    {hasAltContent && (isTouch || !altPressed) && (
                                        <div
                                            className={isTouch
                                                ? `${styles.render2AbilityAltHint} ${styles.render2AbilityAltHintTap}`
                                                : styles.render2AbilityAltHint}
                                            role={isTouch ? 'button' : undefined}
                                            tabIndex={isTouch ? 0 : undefined}
                                            onClick={isTouch ? () => setTapOpened(open => !open) : undefined}
                                        >
                                            <span>{isTouch && tapOpened ? t('close') : t('ability_more')}</span>
                                            <span className={styles.render2AltKey}>
                                                {isTouch ? 'TAP' : 'ALT'}
                                            </span>
                                        </div>
                                    )}

                                </div>
                                )}

                            </div>
                        )}

                    </div>

                </div>

            </div>
        );
    };

    return renderAbilities2();
};

export default AbilitiesSection;