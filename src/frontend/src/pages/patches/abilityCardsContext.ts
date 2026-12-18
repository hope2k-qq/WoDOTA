import { createContext, useContext } from 'react';
import type { PatchAbilityCards } from '../../types/patchlog';

export const AbilityCardsContext = createContext<PatchAbilityCards>({});

export const useAbilityCard = (abilityId?: string | null) => {
    const cards = useContext(AbilityCardsContext);
    return abilityId ? cards[abilityId] ?? null : null;
};
