import React, { Fragment, ReactNode } from 'react';
import styles from './news.module.scss';

const LINK = /\[([^\]]+)\]\(([^)\s]+)\)/g;

export const newsText = (source: string): ReactNode => {
    if (!source.includes('[')) return source;

    const parts: ReactNode[] = [];
    let last = 0;
    let found: RegExpExecArray | null;

    LINK.lastIndex = 0;

    while ((found = LINK.exec(source)) !== null) {
        if (found.index > last) parts.push(source.slice(last, found.index));

        parts.push(
            <a className={styles.link} href={found[2]} key={found.index}>
                {found[1]}
            </a>
        );

        last = found.index + found[0].length;
    }

    if (last < source.length) parts.push(source.slice(last));

    return parts.map((part, index) => <Fragment key={index}>{part}</Fragment>);
};
