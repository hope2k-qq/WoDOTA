import { useEffect, useState } from "react";

const QUERY = "(hover: none) and (pointer: coarse), (max-width: 900px)";

export function useIsTouch(): boolean {
    const [isTouch, setIsTouch] = useState(
        () => typeof window !== "undefined" && window.matchMedia(QUERY).matches
    );

    useEffect(() => {
        const media = window.matchMedia(QUERY);
        const update = () => setIsTouch(media.matches);

        update();
        media.addEventListener("change", update);

        return () => media.removeEventListener("change", update);
    }, []);

    return isTouch;
}
