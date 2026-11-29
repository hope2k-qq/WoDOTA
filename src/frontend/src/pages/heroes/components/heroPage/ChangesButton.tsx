import {useTranslation} from "react-i18next";
import styles from "./changes_button.module.scss";

export const ChangesButton: React.FC<{ onClick?: () => void }> = ({onClick}) => {
    const {t} = useTranslation();

    return (
        <button type="button" className={styles.changes_button} onClick={onClick}>
            <span>{t('hero_changes')}</span>
            <svg className={styles.icon} viewBox="0 0 14 14" fill="none" aria-hidden="true">
                <path
                    d="M3.2 10.8 10.8 3.2M10.8 3.2H4.9M10.8 3.2v5.9"
                    stroke="currentColor"
                    strokeWidth="1.7"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                />
            </svg>
        </button>
    );
};
