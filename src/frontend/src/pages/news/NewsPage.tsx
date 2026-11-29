import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useUnreadNews } from '../../context/UnreadNewsContext';
import { NewsItem, newsDate } from './news.utils';
import { newsText } from './NewsText';
import styles from './news.module.scss';

const API_URL = process.env.REACT_APP_API_URL;

export const NewsPage: React.FC = () => {
    const { t, i18n } = useTranslation();
    const { markNewsAsRead } = useUnreadNews();

    const [news, setNews] = useState<NewsItem[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        fetch(`${API_URL}/news/${i18n.language}`)
            .then(res => res.json())
            .then(data => {
                const fetched: NewsItem[] = Array.isArray(data) ? data : data.news || [];
                setNews(fetched);
            })
            .catch(err => setError(err.message))
            .finally(() => setLoading(false));
    }, [i18n.language]);

    useEffect(() => {
        markNewsAsRead();
    }, [markNewsAsRead]);

    if (loading) return <p></p>;
    if (error) return <p>{error}</p>;

    return (
        <div className={styles.page}>
            <h1 className={styles.page_title}>{t('news')}</h1>

            <div className={styles.feed}>
                {[...news].reverse().map(item => (
                    <article className={styles.entry} key={item.id}>
                        <div className={styles.date}>{newsDate(item.date, i18n.language)}</div>

                        <h2 className={styles.entry_title}>{item.title}</h2>

                        {item.lead && <p className={styles.lead}>{newsText(item.lead)}</p>}

                        {item.sections.map((section, index) => (
                            <div className={styles.section} key={index}>
                                {section.title && (
                                    <div className={styles.heading}>{section.title}</div>
                                )}

                                {section.text && (
                                    <p className={styles.intro}>{newsText(section.text)}</p>
                                )}

                                <ul className={styles.list}>
                                    {section.notes.map((note, noteIndex) => (
                                        <li key={noteIndex}>{newsText(note)}</li>
                                    ))}
                                </ul>
                            </div>
                        ))}
                    </article>
                ))}
            </div>
        </div>
    );
};
