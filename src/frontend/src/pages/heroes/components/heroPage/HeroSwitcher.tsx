import React, { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import styles from './hero_switcher.module.scss';
import { useMyData } from '../../../../context/HeroesDataContext';
import { useLang } from '../../../../hooks/useLang';
import { ATTRIBUTE_ORDER } from '../../heroes.constants';

interface Hero {
    name: string;
    primary_attr: string;
}

interface HeroSwitcherProps {
    heroName?: string;
}

export const HeroSwitcher: React.FC<HeroSwitcherProps> = ({ heroName }) => {
    const { t } = useTranslation();
    const navigate = useNavigate();
    const lang = useLang();
    const { heroesAttributes } = useMyData();

    const names = useMemo(() => {
        if (!Array.isArray(heroesAttributes)) return [];

        const rank = (attr: string) => {
            const index = ATTRIBUTE_ORDER.indexOf(attr);
            return index === -1 ? ATTRIBUTE_ORDER.length : index;
        };

        return [...heroesAttributes]
            .sort((a: Hero, b: Hero) => {
                const byAttribute = rank(a.primary_attr) - rank(b.primary_attr);
                return byAttribute !== 0 ? byAttribute : a.name.localeCompare(b.name);
            })
            .map((hero: Hero) => hero.name);
    }, [heroesAttributes]);

    const index = heroName ? names.indexOf(heroName) : -1;

    const goTo = (offset: number) => {
        if (index === -1 || names.length === 0) return;
        const next = names[(index + offset + names.length) % names.length];
        navigate(`/${lang}/hero/${next}`);
    };

    if (names.length === 0) return null;

    return (
        <div className={styles.switcher}>
            <button
                type="button"
                className={styles.arrow}
                aria-label={t('previous_hero')}
                onClick={() => goTo(-1)}
            >
                <svg viewBox="0 0 24 24" width="28" height="28" aria-hidden="true">
                    <path d="M15.5 5 8.5 12l7 7Z" fill="currentColor" />
                </svg>
            </button>

            <button
                type="button"
                className={styles.grid}
                aria-label={t('all_heroes')}
                onClick={() => navigate(`/${lang}/heroes`)}
            >
                <svg viewBox="0 0 24 24" width="44" height="44" aria-hidden="true">
                    <rect x="0" y="4.25" width="7" height="7" fill="currentColor" />
                    <rect x="8.5" y="4.25" width="7" height="7" fill="currentColor" />
                    <rect x="17" y="4.25" width="7" height="7" fill="currentColor" />
                    <rect x="0" y="12.75" width="7" height="7" fill="currentColor" />
                    <rect x="8.5" y="12.75" width="7" height="7" fill="currentColor" />
                    <rect x="17" y="12.75" width="7" height="7" fill="currentColor" />
                </svg>
            </button>

            <button
                type="button"
                className={styles.arrow}
                aria-label={t('next_hero')}
                onClick={() => goTo(1)}
            >
                <svg viewBox="0 0 24 24" width="28" height="28" aria-hidden="true">
                    <path d="M8.5 5 15.5 12 8.5 19Z" fill="currentColor" />
                </svg>
            </button>
        </div>
    );
};
