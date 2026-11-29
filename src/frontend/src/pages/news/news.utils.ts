export interface NewsSection {
    title?: string;
    text?: string;
    notes: string[];
}

export interface NewsItem {
    id: number;
    date: string | null;
    title: string;
    lead?: string;
    sections: NewsSection[];
}

const LOCALE: Record<string, string> = {
    ru: 'ru-RU',
    uk: 'uk-UA',
    en: 'en-US',
    cs: 'cs-CZ',
};

export const newsDate = (date: string | null, language: string): string => {
    if (!date) return '';

    const locale = LOCALE[language.split('-')[0]] || LOCALE.en;

    return new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'long', year: 'numeric' })
        .formatToParts(new Date(`${date}T00:00:00`))
        .filter(part => ['day', 'month', 'year'].includes(part.type))
        .map(part => part.value)
        .join(' ');
};
