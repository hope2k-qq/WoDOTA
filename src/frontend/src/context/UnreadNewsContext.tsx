import React, { createContext, useState, useContext, ReactNode, useEffect, useCallback } from 'react';
import Cookies from 'js-cookie';
import { useUser } from "./UserContext";

const FRESH_DAYS = 3;

interface LatestNews {
    id: number;
    date: string | null;
}

interface UnreadNewsContextType {
    hasUnreadNews: boolean;
    markNewsAsRead: () => void;
}

const UnreadNewsContext = createContext<UnreadNewsContextType | undefined>(undefined);

const isFresh = (date: string | null): boolean => {
    if (!date) return false;

    const published = new Date(`${date}T00:00:00`).getTime();
    if (Number.isNaN(published)) return false;

    return Date.now() - published <= FRESH_DAYS * 24 * 60 * 60 * 1000;
};

const readIds = (): number[] => {
    const stored = Cookies.get('readNews');
    if (!stored) return [];

    try {
        const parsed = JSON.parse(stored);
        return Array.isArray(parsed) ? parsed : [];
    } catch {
        return [];
    }
};

export const UnreadNewsProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
    const [latest, setLatest] = useState<LatestNews | null>(null);
    const [hasUnreadNews, setHasUnreadNews] = useState<boolean>(false);
    const API_URL = process.env.REACT_APP_API_URL;
    const { user, loading } = useUser();

    useEffect(() => {
        const loadNewsData = async () => {
            try {
                const res = await fetch(`${API_URL}/news/en`);
                const data = await res.json();

                const fetched = Array.isArray(data) ? data : data.news || [];
                if (!fetched.length) return;

                const newest: LatestNews = fetched.reduce(
                    (best: LatestNews, item: LatestNews) => (item.id > best.id ? item : best),
                    fetched[0],
                );
                setLatest({ id: newest.id, date: newest.date ?? null });

                let read = readIds();

                if (user) {
                    const serverRes = await fetch(`${API_URL}/account/news/read`, { credentials: 'include' });
                    const serverData = await serverRes.json();
                    const serverRead: number[] = serverData.readNews || [];

                    read = Array.from(new Set([...read, ...serverRead]));
                    Cookies.set('readNews', JSON.stringify(read));
                }

                setHasUnreadNews(isFresh(newest.date ?? null) && !read.includes(newest.id));
            } catch (err) {
                console.error("Ошибка загрузки новостей:", err);
            }
        };

        if (!loading) {
            loadNewsData();
        }
    }, [API_URL, loading, user]);

    const markNewsAsRead = useCallback(async () => {
        setHasUnreadNews(false);

        if (!latest) return;

        const read = readIds();
        if (read.includes(latest.id)) return;

        const updated = [...read, latest.id];
        Cookies.set('readNews', JSON.stringify(updated));

        if (user) {
            try {
                await fetch(`${API_URL}/account/settings`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    credentials: 'include',
                    body: JSON.stringify({ readNews: updated }),
                });
            } catch (error) {
                console.error('Ошибка при сохранении прочитанных новостей:', error);
            }
        }
    }, [API_URL, latest, user]);

    return (
        <UnreadNewsContext.Provider value={{ hasUnreadNews, markNewsAsRead }}>
            {children}
        </UnreadNewsContext.Provider>
    );
};

export const useUnreadNews = (): UnreadNewsContextType => {
    const context = useContext(UnreadNewsContext);
    if (!context) {
        throw new Error('useUnreadNews must be used within a UnreadNewsProvider');
    }
    return context;
};
