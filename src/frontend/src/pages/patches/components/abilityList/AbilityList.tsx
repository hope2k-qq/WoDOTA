import type { PatchAbility } from '../../../../types/patchlog';
import { noteText, patchImageUrl } from '../../patches.utils';
import { Notes } from '../notes/Notes';
import { ReactComponent as TalentsIcon } from '../../../../assets/icons/TalentsIcon.svg';
import { TalentPreview } from '../../../../widgets/talentPreview/TalentPreview';
import { AbilityCardPreview } from '../../../../widgets/abilityCard/AbilityCardPreview';
import { useAbilityCard } from '../../abilityCardsContext';
import styles from './ability_list.module.scss';

const innate_icon = 'https://cdn.wodota.net/abilities/innate_icon.png';

const WithAbilityCard = ({ ability, src, children }: { ability: PatchAbility; src: string; children: JSX.Element }) => {
    const card = useAbilityCard(ability.ability_id);
    if (!card) return children;
    const title = noteText(ability.name) || card.name;
    return (
        <AbilityCardPreview ability={{ ...card, name: title, isInnate: !!ability.innate }} iconSrc={src}>
            {children}
        </AbilityCardPreview>
    );
};

const AbilityIcon = ({ src, innate, talent }: { src: string; innate?: boolean; talent?: boolean }) => {
    if (!innate && !talent) {
        return <img className={styles.ability_icon} src={src} alt="" loading="lazy" />;
    }
    return (
        <div className={styles.ability_icon_wrap}>
            <img className={styles.ability_icon} src={src} alt="" loading="lazy" />
            {innate && (
                <span className={styles.innate_badge}>
                    <img className={styles.innate_badge_img} src={innate_icon} alt="" loading="lazy" />
                </span>
            )}
            {talent && <TalentsIcon className={styles.talent_badge} />}
        </div>
    );
};

export const AbilityList = ({
    abilities,
    version,
}: {
    abilities: PatchAbility[];
    version?: string;
}) => (
    <>
        {abilities.map((ab) => {
            const items = ab.ability_notes.map((n) => noteText(n.note)).filter(Boolean);
            const talentText = ab.talent_source ? noteText(ab.talent_source.text) : '';
            const src = patchImageUrl(ab.image, version);
            const icon = (
                <WithAbilityCard ability={ab} src={src}>
                    <AbilityIcon src={src} innate={ab.innate && ab.image !== 'abilities/innate_icon.png'}
                        talent={ab.from_talent}
                    />
                </WithAbilityCard>
            );
            const descriptions = ab.description
                ? (Array.isArray(ab.description) ? ab.description : [ab.description])
                : [];
            if (!items.length && !descriptions.length) return null;
            return (
                <div className={styles.ability} key={ab.ability_id}>
                    <div className={styles.ability_head}>
                        {talentText ? (
                            <TalentPreview
                                className={`${styles.talent_preview} ${styles.talent_preview_hint}`}
                                vertical="up"
                                autoFlip
                                text={talentText}
                            >
                                {icon}
                            </TalentPreview>
                        ) : icon}
                        <div>
                            <div className={styles.ability_name}>
                                {noteText(ab.name)}
                            </div>
                            <Notes notes={ab.ability_notes} />
                            {descriptions.length > 0 && (
                                <div className={items.length ? styles.ability_desc : undefined}>
                                    <Notes notes={descriptions} />
                                </div>
                            )}
                        </div>
                    </div>

                </div>
            );
        })}
    </>
);
