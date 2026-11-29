import {useParams} from 'react-router-dom';
import styles from './hero_page.module.scss';
import { HeroScenePage } from './components/heroScenePage/HeroScenePage';
import AbilitiesSection from './AbilitiesSection';
import Abilities from './Abilities';
import RenderTalents from './RenderTalents';
import React, {useEffect, useState} from 'react';
import {HeroCharacteristics} from "./HeroCharacteristics";
//import {HeroDifferences} from "./HeroDifferences";
import {AbilityData, HeroInformation} from "../../../../types/heroes";
import {useTranslation} from "react-i18next";
import {useMyData} from "../../../../context/HeroesDataContext";
import {useHeroData} from "../../../../hooks/useHeroData";
import {useLang} from "../../../../hooks/useLang";
import {HeroSwitcher} from "./HeroSwitcher";
import {ChangesButton} from "./ChangesButton";
import {HeroChangesModal} from "../../../../widgets/heroChanges/HeroChangesModal";
import {useHeroChanges} from "../../../../hooks/useHeroChanges";
import {NotFoundPage} from "../../../notFound/NotFoundPage";

type AttributeType = 'int' | 'str' | 'agi' | 'uni';

interface AttributeData {
    text: string;
    image: string;
}

interface Hero {
    name: string;
    primary_attr: string;
    custom_hero: boolean;
}

const HeroPage: React.FC = () => {
    const { t } = useTranslation();
    const { name } = useParams<{ name: string }>();
    const [heroInformation, setHeroInformation] = useState<HeroInformation | null>(null);
    const [attribute, setAttribute] = useState<AttributeType | null>(null);
    const [heroAbilities, setHeroAbilities] = useState<{
        [key: string]: AbilityData;
    } | null>(null);
    const [heroInnate, setHeroInnate] = useState<{
        [key: string]: AbilityData;
    } | null>(null);
    const [heroTalentAbilities, setHeroTalentAbilities] = useState<{
        [key: string]: AbilityData;
    } | null>(null);
    const { heroesAttributes } = useMyData();
    const lang = useLang();
    const { heroData, loading: heroDataLoading, notFound: heroDataNotFound } = useHeroData(name, lang);
    const [isChangesOpen, setIsChangesOpen] = useState(false);
    const [changesRequested, setChangesRequested] = useState(false);
    const heroChanges = useHeroChanges(name, lang, changesRequested);

    const hero = React.useMemo(() => {
        if (!heroesAttributes || !name) return null;
        return heroesAttributes.find((h: Hero) => h.name === name) || null;
    }, [heroesAttributes, name]);

    const isDataLoading = heroDataLoading;

    const isHeroLoading =
        isDataLoading ||
        !heroInformation ||
        !heroAbilities ||
        !heroInnate;

    const isNotFound =
        !isDataLoading &&
        !!name &&
        (heroDataNotFound || (Array.isArray(heroesAttributes) && hero === null));
    useEffect(() => {
        if (name) {
            const formattedName = name
                .split("_")
                .map(part =>
                    part
                        .split("-")
                        .map(word => word.charAt(0).toUpperCase() + word.slice(1))
                        .join("-")
                )
                .join(" ");

            document.title = `WoDOTA (World of Dota) – ${formattedName}`;
        }
    }, [name]);

    useEffect(() => {
        if (!name) return;

        if (!heroesAttributes) {
            return;
        }

        const hero = heroesAttributes.find(
            (h: Hero) => h.name === name
        );

        if (hero) {
            setAttribute(hero.primary_attr as AttributeType);
        } else {
        }

    }, [heroesAttributes, name]);


    useEffect(() => {
        if (!heroData) {
            setHeroInformation(null);
            setHeroAbilities(null);
            setHeroInnate(null);
            setHeroTalentAbilities(null);
            return;
        }

        setHeroInformation(heroData);
        setHeroAbilities(heroData.abilities);
        setHeroInnate(heroData.innate);
        setHeroTalentAbilities(heroData.talent_abilities ?? null);
    }, [heroData]);






    const attributeData: Record<AttributeType, AttributeData> = {
        'int': {
            text: t('intelligence').toUpperCase(),
            image: '/int.png'
        },
        'str': {
            text: t('strength').toUpperCase(),
            image: '/str.png'
        },
        'agi': {
            text: t('agility').toUpperCase(),
            image: '/agi.png'
        },
        'uni': {
            text: t('universal').toUpperCase(),
            image: '/uni.png'
        }
    };


    if (isDataLoading) {
        return <div className={styles.loadingScreen} />;
    }

    if (isNotFound) {
        return <NotFoundPage />;
    }

    if (isHeroLoading) {
        return <div className={styles.loadingScreen} />;
    }

    const renderAttribute = (attribute: AttributeType) => {
        const attributeInfo = attributeData[attribute];
        return (
            <div className={styles.block_name}>
                <img src={attributeInfo.image} alt={attributeInfo.text}/>
                <div className={`${styles.text_name_hero} ${styles[`text_name_hero_${attribute}`]}`}>
                    {attributeInfo.text}
                </div>
            </div>
        );
    };
    return (
        <div className={styles.div} key={name}>
            <div className={styles.heroSceneContainer}>
                <HeroSwitcher heroName={name}/>
                <HeroScenePage heroName={name!}/>
                <div className={styles.overlayBlock}>
                    {attribute && renderAttribute(attribute)}
                    <div className={styles.overlayText}>
                        {name ? name.replace(/_/g, ' ').toUpperCase() : 'SLARK'}
                    </div>
                    {heroInformation?.description && (
                        <div className={styles.heroDescription}>{heroInformation.description}</div>
                    )}
                    <Abilities heroName={name!} heroAbilities={heroAbilities} heroInnate={heroInnate}/>
                    <div className={styles.characteristics_column}>
                        <HeroCharacteristics
                            heroName={name!}
                            characteristics={heroInformation?.characteristics}
                        />
                        <ChangesButton onClick={() => { setChangesRequested(true); setIsChangesOpen(true); }}/>
                    </div>
                </div>
                {/*<HeroDifferences/>*/}
            </div>
            <div className={styles.render_talents_container}>
                <RenderTalents
                    hero_name={name!}
                    talents_information={heroInformation?.talents_information || {}}
                    talents_description={heroInformation?.talents_description || {}}
                />
            </div>
            <div className={styles.abilitiesSectionContainer}>
                <AbilitiesSection
                    heroName={name!}
                    heroAbilities={heroAbilities}
                    heroInnate={heroInnate}
                    heroTalentAbilities={heroTalentAbilities}
                    talentAffects={heroInformation?.talent_affects ?? null}
                />
            </div>
            {isChangesOpen && (
                <HeroChangesModal
                    heroName={name!}
                    patches={heroChanges.patches}
                    loading={heroChanges.loading}
                    error={heroChanges.error}
                    onClose={() => setIsChangesOpen(false)}
                />
            )}
        </div>
    );
};

export default HeroPage;