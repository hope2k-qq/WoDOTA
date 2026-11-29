import { useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import type { HeroPatchEntry, PatchTalentEntry } from '../../types/patchlog';
import { copy } from '../../pages/patches/patches.constants';
import { getLang, noteText, patchImageUrl } from '../../pages/patches/patches.utils';
import { Notes } from '../../pages/patches/components/notes/Notes';
import { AbilityList } from '../../pages/patches/components/abilityList/AbilityList';
import { CategoryTitle } from '../../pages/patches/components/categoryTitle/CategoryTitle';
import { TalentPreview } from '../talentPreview/TalentPreview';
import styles from './hero_changes_modal.module.scss';

type Branch = { key: 'strength' | 'agility' | 'intelligence'; label: string };

type HeroChangesModalProps = {
    heroName: string;
    patches: HeroPatchEntry[] | null;
    loading: boolean;
    error: boolean;
    onClose: () => void;
};

const LOCALE: Record<string, string> = {
    ru: 'ru-RU',
    uk: 'uk-UA',
    en: 'en-US',
    cs: 'cs-CZ',
};

const patchDate = (timestamp: number, lang: string): string => {
    if (!timestamp) return '';
    return new Intl.DateTimeFormat(LOCALE[lang] || 'en-US', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
    })
        .formatToParts(new Date(timestamp * 1000))
        .filter((part) => ['day', 'month', 'year'].includes(part.type))
        .map((part) => part.value)
        .join(' ')
        .toUpperCase();
};

const withNotes = (entries: PatchTalentEntry[]) =>
    entries.filter((entry) => (entry.talent_notes || []).some((note) => noteText(note.note)));

const PatchTalents = ({
    entry,
    branches,
    heroName,
}: {
    entry: HeroPatchEntry;
    branches: Branch[];
    heroName: string;
}) => (
    <>
        {branches
            .map((branch) => ({ branch, cards: withNotes(entry.talents?.[branch.key] || []) }))
            .filter(({ cards }) => cards.length > 0)
            .map(({ branch, cards }) => (
                <div className={styles.branch} key={branch.key}>
                    <div className={styles.branch_heading}>
                        <CategoryTitle text={branch.label} icon={branch.key} />
                    </div>
                    {cards.map((card) => (
                        <div className={styles.talent_row} key={card.talent_id}>
                            {card.image && (
                                <TalentPreview
                                    className={card.talent_text
                                        ? `${styles.talent_preview} ${styles.talent_preview_hint}`
                                        : styles.talent_preview}
                                    vertical="up"
                                    autoFlip
                                    text={card.talent_text ? noteText(card.talent_text) : ''}
                                >
                                    <img
                                        className={styles.talent_icon}
                                        src={patchImageUrl(card.image, entry.version)}
                                        alt={heroName}
                                        loading="lazy"
                                    />
                                </TalentPreview>
                            )}
                            <div className={styles.talent_body}>
                                {card.title && (
                                    <div className={styles.talent_title}>{noteText(card.title)}</div>
                                )}
                                <Notes notes={card.talent_notes} />
                            </div>
                        </div>
                    ))}
                </div>
            ))}
    </>
);

export const HeroChangesModal = ({
    heroName,
    patches,
    loading,
    error,
    onClose,
}: HeroChangesModalProps) => {
    const { t, i18n } = useTranslation();
    const lang = getLang(i18n.language || 'ru');
    const labels = copy[lang];

    const branches: Branch[] = useMemo(
        () => [
            { key: 'strength', label: labels.str },
            { key: 'agility', label: labels.agi },
            { key: 'intelligence', label: labels.int },
        ],
        [labels]
    );

    useEffect(() => {
        const onKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') onClose();
        };

        const previousOverflow = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        document.addEventListener('keydown', onKeyDown);

        return () => {
            document.body.style.overflow = previousOverflow;
            document.removeEventListener('keydown', onKeyDown);
        };
    }, [onClose]);

    const title = heroName.replace(/_/g, ' ').toUpperCase();
    const isEmpty = !loading && !error && (!patches || patches.length === 0);

    return createPortal(
        <div className={styles.overlay} onMouseDown={onClose} role="presentation">
            <div
                className={styles.window}
                onMouseDown={(event) => event.stopPropagation()}
                role="dialog"
                aria-modal="true"
                aria-label={`${title} — ${t('hero_changes')}`}
            >
                <button
                    className={styles.close}
                    type="button"
                    onClick={onClose}
                    aria-label={t('close')}
                >
                    <svg viewBox="0 0 14 14" fill="none" aria-hidden="true">
                        <path
                            d="M2.5 2.5 11.5 11.5M11.5 2.5 2.5 11.5"
                            stroke="currentColor"
                            strokeWidth="1.7"
                            strokeLinecap="round"
                        />
                    </svg>
                </button>

                <div className={styles.header}>
                    <div className={styles.eyebrow}>{title}</div>
                    <div className={styles.heading}>{t('hero_changes')}</div>
                </div>

                <div className={styles.body}>
                    {loading && <div className={styles.status} />}
                    {!loading && error && <div className={styles.status}>{labels.empty}</div>}
                    {isEmpty && <div className={styles.status}>{labels.empty}</div>}

                    {!loading && !error && (patches || []).map((entry) => (
                        <div className={styles.patch_row} key={entry.version}>
                            <div className={styles.patch_meta}>
                                <div className={styles.patch_version}>{entry.patch_number}</div>
                                <div className={styles.patch_date}>
                                    {patchDate(entry.patch_timestamp, lang)}
                                </div>
                            </div>

                            <div className={styles.patch_body}>
                                {entry.hero_notes.length > 0 && (
                                    <div className={styles.base_notes}>
                                        <Notes notes={entry.hero_notes} />
                                    </div>
                                )}

                                {entry.abilities.length > 0 && (
                                    <AbilityList abilities={entry.abilities} version={entry.version} />
                                )}

                                <PatchTalents entry={entry} branches={branches} heroName={heroName} />
                            </div>
                        </div>
                    ))}
                </div>
            </div>
        </div>,
        document.body
    );
};
