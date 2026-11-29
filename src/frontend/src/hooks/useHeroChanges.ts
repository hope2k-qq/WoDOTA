import { useEffect, useState } from "react";
import axios from "axios";
import { CACHE_VERSION } from "../constants/api";
import { HeroPatchEntry } from "../types/patchlog";

const API_URL = process.env.REACT_APP_API_URL;

const cache = new Map<string, HeroPatchEntry[]>();

export type HeroChangesState = {
    patches: HeroPatchEntry[] | null;
    loading: boolean;
    error: boolean;
};

const idle: HeroChangesState = { patches: null, loading: false, error: false };

export function useHeroChanges(
    name?: string | null,
    lang?: string | null,
    enabled = true
): HeroChangesState {
    const key = name && lang ? `${lang}/${name}` : null;

    const [state, setState] = useState<HeroChangesState>(() => {
        const cached = key ? cache.get(key) : undefined;
        return cached ? { patches: cached, loading: false, error: false } : idle;
    });

    useEffect(() => {
        if (!enabled || !key) return;

        const cached = cache.get(key);
        if (cached) {
            setState({ patches: cached, loading: false, error: false });
            return;
        }

        let cancelled = false;
        setState({ patches: null, loading: true, error: false });

        axios
            .get<{ patches?: HeroPatchEntry[] }>(
                `${API_URL}/hero-changes/${lang}/${name}?v=${CACHE_VERSION}`
            )
            .then((response) => {
                if (cancelled) return;
                const patches = response.data?.patches ?? [];
                cache.set(key, patches);
                setState({ patches, loading: false, error: false });
            })
            .catch(() => {
                if (cancelled) return;
                setState({ patches: null, loading: false, error: true });
            });

        return () => {
            cancelled = true;
        };
    }, [key, name, lang, enabled]);

    return state;
}
