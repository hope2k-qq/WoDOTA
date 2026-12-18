import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { AbilityCard } from './AbilityCard';
import styles from './ability_card_preview.module.scss';

const GAP = 10;
const EDGE = 12;
const NO_HOVER = '(hover: none)';

const useNoHover = () => {
    const [noHover, setNoHover] = useState(() => typeof window !== 'undefined' && window.matchMedia(NO_HOVER).matches);
    useEffect(() => {
        const media = window.matchMedia(NO_HOVER);
        const update = () => setNoHover(media.matches);
        update();
        media.addEventListener('change', update);
        return () => media.removeEventListener('change', update);
    }, []);
    return noHover;
};

interface AbilityCardPreviewProps {
    ability: any;
    iconSrc: string;
    children: ReactNode;
}

export const AbilityCardPreview = ({ ability, iconSrc, children }: AbilityCardPreviewProps) => {
    const isTouch = useNoHover();
    const anchorRef = useRef<HTMLSpanElement>(null);
    const cardRef = useRef<HTMLDivElement>(null);
    const [open, setOpen] = useState(false);
    const [place, setPlace] = useState<CSSProperties | null>(null);

    const measure = useCallback(() => {
        const anchor = anchorRef.current;
        const card = cardRef.current;
        if (!anchor || !card) return;
        const a = anchor.getBoundingClientRect();
        const width = card.offsetWidth;
        const height = card.scrollHeight;
        const vw = window.innerWidth;
        const vh = window.innerHeight;
        const spaceUp = a.top - GAP - EDGE;
        const spaceDown = vh - EDGE - (a.bottom + GAP);
        const left = Math.min(Math.max(EDGE, a.left), Math.max(EDGE, vw - EDGE - width));

        if (height <= spaceUp) return setPlace({ bottom: vh - (a.top - GAP), left });
        if (height <= spaceDown) return setPlace({ top: a.bottom + GAP, left });

        const fit = (avail: number): CSSProperties => {
            if (height <= avail) return {};
            if (isTouch) return { maxHeight: Math.max(0, avail) };
            return { transform: `scale(${avail / height})`, transformOrigin: 'top left' };
        };
        const scaleOf = (avail: number) => (isTouch || height <= avail ? 1 : avail / height);

        const fullHeight = vh - 2 * EDGE;
        const sideScale = scaleOf(fullHeight);
        const w = width * sideScale;
        const h = Math.min(height, fullHeight);
        const sideLeft = a.right + GAP + w <= vw - EDGE ? a.right + GAP
            : a.left - GAP - w >= EDGE ? a.left - GAP - w
            : null;
        if (sideLeft !== null) {
            const top = Math.min(Math.max(EDGE, a.top + a.height / 2 - h / 2), vh - EDGE - h);
            return setPlace({ top, left: sideLeft, ...fit(fullHeight) });
        }

        const up = spaceUp >= spaceDown;
        const avail = Math.max(0, up ? spaceUp : spaceDown);
        const pos: CSSProperties = up ? { bottom: vh - (a.top - GAP), left } : { top: a.bottom + GAP, left };
        const style = fit(avail);
        if (style.transform) style.transformOrigin = up ? 'bottom left' : 'top left';
        setPlace({ ...pos, ...style });
    }, [isTouch]);

    useLayoutEffect(() => {
        if (open) measure();
        else setPlace(null);
    }, [open, measure]);

    useEffect(() => {
        if (!open) return;
        const close = (event: Event) => {
            if (event.type === 'scroll' && cardRef.current?.contains(event.target as Node)) return;
            setOpen(false);
        };
        const outside = (event: Event) => {
            const target = event.target as Node;
            if (!anchorRef.current?.contains(target) && !cardRef.current?.contains(target)) setOpen(false);
        };
        window.addEventListener('scroll', close, true);
        window.addEventListener('resize', close);
        document.addEventListener('pointerdown', outside);
        return () => {
            window.removeEventListener('scroll', close, true);
            window.removeEventListener('resize', close);
            document.removeEventListener('pointerdown', outside);
        };
    }, [open]);

    useEffect(() => {
        const content = cardRef.current?.firstElementChild;
        if (!open || !content || typeof ResizeObserver === 'undefined') return;
        const observer = new ResizeObserver(() => measure());
        observer.observe(content);
        return () => observer.disconnect();
    }, [open, measure]);

    return (
        <span
            ref={anchorRef}
            className={styles.anchor}
            onMouseEnter={isTouch ? undefined : () => setOpen(true)}
            onMouseLeave={isTouch ? undefined : () => setOpen(false)}
            onClick={isTouch ? () => setOpen((v) => !v) : undefined}
        >
            {children}
            {open && createPortal(
                <div
                    ref={cardRef}
                    className={`${styles.card} ${isTouch ? styles.card_touch : ''}`}
                    style={place ?? { top: 0, left: 0, visibility: 'hidden' }}
                    role="tooltip"
                    onClick={(event) => event.stopPropagation()}
                >
                    <AbilityCard ability={ability} iconSrc={iconSrc} variant="tooltip" />
                </div>,
                document.body
            )}
        </span>
    );
};

export default AbilityCardPreview;
