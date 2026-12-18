import React, {useEffect, useMemo, useRef, useState} from 'react';
import styles from "./abilities_section.module.scss";
import {AbilitiesSectionProps} from '../../../../types/heroes';
import {useTranslation} from "react-i18next";
import {useInView} from "../../../../hooks/useInView";
import {getImageUrl} from "../../../../utils/r2Storage";
import { ReactComponent as TalentsIcon } from "../../../../assets/icons/TalentsIcon.svg";
import {AbilityCard} from "../../../../widgets/abilityCard/AbilityCard";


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
    }, [selectedAbility]);

    useEffect(() => {
        if (!combinedAbilities.length) return;

        setSelectedAbility(prev =>
            prev && combinedAbilities.some(a => a.key === prev)
                ? prev
                : combinedAbilities[0].key
        );
    }, [combinedAbilities]);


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
                            <AbilityCard
                                ability={selected}
                                iconSrc={getAbilityIcon(selected.originalKey, selected)}
                                talentAffects={talentAffects}
                            />
                        )}

                    </div>

                </div>

            </div>
        );
    };

    return renderAbilities2();
};

export default AbilitiesSection;