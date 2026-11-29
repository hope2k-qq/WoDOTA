export const formatAbilityDescription = (
    description: string | undefined,
    abilityValues: Record<string, string>
): string => {
    const safeDescription = description ?? "";

    let formattedDescription = safeDescription.replace(/%%/g, '%');

    formattedDescription = formattedDescription.replace(/\n\n/g, '<br /><br />');
    formattedDescription = formattedDescription.replace(/\n/g, '<br />');

    formattedDescription = formattedDescription.replace(/([+-])?%([a-zA-Z0-9_]+)%%?/g, (match, sign, placeholder) => {
        const key = placeholder.toLowerCase();
        const value = abilityValues[key];

        if (value !== undefined) {
            const isPercent = match.endsWith('%%');
            const displayValue = String(value)
                .trim()
                .split(/\s+/)
                .map(part => {
                    const signed = sign && !/^[+-]/.test(part) ? `${sign}${part}` : part;
                    return isPercent ? `${signed}%` : signed;
                })
                .join(' / ');
            return `<span class="ability_value">${displayValue}</span>`;
        }

        return match;
    });

    formattedDescription = formattedDescription.replace(/(\b\d{1,3})(?: (\d{1,3})){2,3}\b/g, (match) => {
        return match.split(' ').join(' / ');
    });

    formattedDescription = formattedDescription.replace(/{"text": "(.*?)", "color": "(.*?)"}/g, (match, text, color) => {
        return `<span style="color: ${color}; font-weight: bold;">${text}</span>`;
    });


    formattedDescription = formattedDescription.replace(/\\n\\n/g, '<br/><br/>');
    formattedDescription = formattedDescription.replace(/\\n/g, '<br/>');

    return formattedDescription;
};