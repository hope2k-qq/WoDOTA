import type { PatchRune } from '../../../../types/patchlog';
import { noteText, patchImageUrl } from '../../patches.utils';
import { Notes } from '../notes/Notes';
import { CategoryTitle } from '../categoryTitle/CategoryTitle';
import styles from '../items/items.module.scss';

type RuneListProps = { title?: string; list: PatchRune[]; version?: string };

export const RuneList = ({ title, list, version }: RuneListProps) => (
    <div className={styles.item_card}>
        {title && (
            <div className={styles.section_title}>
                <CategoryTitle text={title} />
            </div>
        )}
        {list.map((rune, i) => {
            const notes = (rune.rune_notes || []).map((n) => n.note).filter(Boolean);
            if (!notes.length) return null;
            const divider = i !== 0;
            return (
                <div
                    className={divider ? styles.item_container : `${styles.item_container} ${styles.item_container_first}`}
                    key={rune.rune_id}
                >
                    {divider && <div className={styles.line}></div>}
                    <div className={styles.item}>
                        <img
                            className={`${styles.item_image} ${styles.item_image_square}`}
                            src={patchImageUrl(rune.image, version)}
                            alt={rune.rune_id}
                            loading="lazy"
                        />
                        <div className={styles.item_title}>
                            <div className={styles.item_name}>
                                {(rune.name ? noteText(rune.name) : '') || rune.rune_id}
                            </div>
                        </div>
                    </div>
                    <Notes notes={notes} />
                </div>
            );
        })}
    </div>
);
