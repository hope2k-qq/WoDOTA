import React, { createContext, useContext, useState, useEffect } from 'react';

interface SteamUser {
    steamId: string;
    name: string;
    avatar: string;
    settings?: {
        showNumbers?: boolean;
        showText?: boolean;
        maxTalents?: number;
    };
}

interface UserContextType {
    user: SteamUser | null;
    setUser: React.Dispatch<React.SetStateAction<SteamUser | null>>;
    loading: boolean;
    showNumbers: boolean;
    showText: boolean;
    maxTalents: number;
    setShowNumbers: React.Dispatch<React.SetStateAction<boolean>>;
    setShowText: React.Dispatch<React.SetStateAction<boolean>>;
    setMaxTalents: React.Dispatch<React.SetStateAction<number>>;
}

export const MIN_MAX_TALENTS = 40;
export const MAX_MAX_TALENTS = 60;
export const DEFAULT_MAX_TALENTS = MIN_MAX_TALENTS;

export const clampMaxTalents = (value: number) =>
    Math.min(MAX_MAX_TALENTS, Math.max(MIN_MAX_TALENTS, Math.round(value)));

const UserContext = createContext<UserContextType | undefined>(undefined);

export const UserProvider: React.FC<React.PropsWithChildren<{}>> = ({ children }) => {
    const [user, setUser] = useState<SteamUser | null>(null);
    const [loading, setLoading] = useState(true);
    const [showNumbers, setShowNumbers] = useState(true);
    const [showText, setShowText] = useState(true);
    const [maxTalents, setMaxTalents] = useState(DEFAULT_MAX_TALENTS);
    const API_URL = process.env.REACT_APP_API_URL;

    useEffect(() => {
        fetch(`${API_URL}/account`, {
            credentials: 'include',
        })
            .then(res => (res.ok ? res.json() : Promise.reject()))
            .then((data: SteamUser) => {
                setUser(data);

                if (data.settings) {
                    if (typeof data.settings.showNumbers === 'boolean') {
                        setShowNumbers(data.settings.showNumbers);
                    }
                    if (typeof data.settings.showText === 'boolean') {
                        setShowText(data.settings.showText);
                    }
                    if (typeof data.settings.maxTalents === 'number') {
                        setMaxTalents(clampMaxTalents(data.settings.maxTalents));
                    }
                }
            })
            .catch(() => {
                setUser(null);
                setShowNumbers(true);
                setShowText(true);
                setMaxTalents(DEFAULT_MAX_TALENTS);
            })
            .finally(() => setLoading(false));
    }, [API_URL]);

    return (
        <UserContext.Provider value={{ user, setUser, loading, showNumbers, showText, maxTalents, setShowNumbers, setShowText, setMaxTalents }}>
            {children}
        </UserContext.Provider>
    );
};

export const useUser = () => {
    const context = useContext(UserContext);
    if (!context) throw new Error('useUser must be used within UserProvider');
    return context;
};
