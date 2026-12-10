"""Готовит ассеты нового патча за один запуск.

Тянет из VPK только нужные файлы, раскладывает их плоско в assets/ и сразу
собирает talent_grants.json — связь «талант → выданная им способность».

    python scripts/pull_patch.py                 # кастомка + файлы Valve
    python scripts/pull_patch.py --skip-dota     # только кастомка
    python scripts/pull_patch.py --patch 2.02    # ещё и в assets/patches/2.02/source/

Каталоги в списках путей (heroes/, talents/) берутся целиком, поэтому новые
герои и новые таланты подхватываются сами — править скрипт не нужно.
"""

from __future__ import annotations

import argparse
import json
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

ASSETS = Path(__file__).resolve().parents[1] / "assets"

for _stream in (sys.stdout, sys.stderr):
    if hasattr(_stream, "reconfigure"):
        _stream.reconfigure(encoding="utf-8", errors="replace")

VIEWER = Path(r"C:\hope2k\Source2Viewer\Source2Viewer-CLI.exe")
CUSTOM_VPK = Path(
    r"C:\Program Files (x86)\Steam\steamapps\workshop\content\570\2880603428\2880603428.vpk"
)
DOTA_VPK = Path(
    r"C:\Program Files (x86)\Steam\steamapps\common\dota 2 beta\game\dota\pak01_dir.vpk"
)

TALENTS_DIR = "scripts/vscripts/modifiers/talents"
HEROES_DIR = "scripts/vscripts/heroes"

CUSTOM_PATHS = [
    "scripts/npc/activelist.txt",
    "scripts/npc/npc_abilities_custom.txt",
    "scripts/npc/npc_heroes_custom.txt",
    "scripts/npc/npc_items_custom.txt",
    "scripts/npc/npc_neutral_items_custom.txt",
    "scripts/npc/npc_units_custom.txt",
    "scripts/shops.txt",
    "resource/addon_english.txt",
    "resource/addon_russian.txt",
    "resource/addon_ukrainian.txt",
    "scripts/vscripts/configs/talents_list.lua",
    "scripts/vscripts/libs/talents.lua",
    "scripts/vscripts/libs/hero_select.lua",
    "panorama/layout/custom_game/shop/shop_items_information.vjs_c",
    TALENTS_DIR + "/",
    HEROES_DIR + "/",
]

DOTA_PATHS = [
    "scripts/npc/heroes/",
    "scripts/npc/items.txt",
    "resource/localization/abilities_english.txt",
    "resource/localization/abilities_russian.txt",
    "resource/localization/abilities_ukrainian.txt",
    "resource/localization/dota_czech.txt",
    "resource/localization/dota_english.txt",
    "resource/localization/dota_russian.txt",
    "resource/localization/dota_ukrainian.txt",
]

HEX_WRAP = re.compile(r"normalDecrypt\(\s*\[\[([\s\S]*?)\]\]")


def unwrap(source):
    found = HEX_WRAP.search(source)
    if not found:
        return source
    return bytes.fromhex(re.sub(r"\s", "", found.group(1))).decode("utf-8", "replace")


BLOCK_COMMENT = re.compile(r"--\[(=*)\[[\s\S]*?\]\1\]")


def strip_comments(source):
    """Убирает комментарии, сохраняя разбивку на строки и отступы."""
    source = BLOCK_COMMENT.sub(lambda m: "\n" * m.group(0).count("\n"), source)
    cleaned = []

    for line in source.split("\n"):
        kept, quote, i = [], None, 0

        while i < len(line):
            char = line[i]

            if quote:
                if char == "\\":
                    kept.append(line[i:i + 2])
                    i += 2
                    continue
                if char == quote:
                    quote = None
            elif char in "\"'":
                quote = char
            elif char == "-" and line[i + 1:i + 2] == "-":
                break

            kept.append(char)
            i += 1

        cleaned.append("".join(kept).rstrip())

    return "\n".join(cleaned)


GRANT_FUNCTIONS = {"OnCreated", "OnRefresh"}

FUNCTION = re.compile(r"function\s+[A-Za-z0-9_]+\s*[:.]\s*([A-Za-z0-9_]+)\s*\(")
SELF_CALL = re.compile(r'self\s*[:.]\s*([A-Za-z0-9_]+)\s*\(')
NAMED = re.compile(r'([A-Za-z0-9_]+)\s*=\s*[^\n]*?FindAbilityByName\(\s*"([^"]+)"\s*\)')
ADD_ABILITY = re.compile(r'AddAbility\(\s*"([^"]+)"\s*\)')
SWAP = re.compile(r':Swap\(\s*(?:"([^"]+)"|[A-Za-z0-9_]+)\s*,\s*"([^"]+)"\s*\)')
SWAP_NATIVE = re.compile(
    r'SwapAbilities\(\s*(?:"([^"]+)"|[A-Za-z0-9_]+)\s*,\s*"([^"]+)"\s*,\s*(\w+)\s*,\s*(\w+)\s*\)'
)
UNHIDE = re.compile(r"([A-Za-z0-9_]+)\s*:\s*SetHidden\(\s*false\s*\)")
UNHIDE_INLINE = re.compile(
    r'FindAbilityByName\(\s*"([^"]+)"\s*\)\s*:\s*SetHidden\(\s*false\s*\)'
)
TALENT_NUMBER = re.compile(r"_(\d+)\.lua$")


def extract(vpk, paths, out, viewer):
    """Достаёт из VPK только перечисленные пути."""
    if not vpk.exists():
        raise SystemExit("Не найден VPK: " + str(vpk))

    command = [
        str(viewer),
        "-i", str(vpk),
        "-o", str(out),
        "-f", ",".join(paths),
        "-d",
        "--threads", "8",
    ]
    out.mkdir(parents=True, exist_ok=True)
    done = subprocess.run(command, capture_output=True, text=True, cwd=str(out))

    if done.returncode != 0:
        sys.stderr.write(done.stdout + done.stderr)
        raise SystemExit("Распаковка не удалась: " + vpk.name)


def flatten(source, targets):
    """Раскладывает добытое плоско: ассеты лежат одной кучей, без подкаталогов."""
    copied = 0

    for file in sorted(source.rglob("*")):
        if not file.is_file():
            continue
        posix = file.as_posix()
        if TALENTS_DIR + "/" in posix or HEROES_DIR + "/" in posix:
            continue

        for target in targets:
            target.mkdir(parents=True, exist_ok=True)
            shutil.copy2(file, target / file.name)

        copied += 1

    return copied


def method_bodies(source):
    """Тела всех методов файла, по именам."""
    marks = list(FUNCTION.finditer(source))
    bodies = {}

    for i, mark in enumerate(marks):
        end = marks[i + 1].start() if i + 1 < len(marks) else len(source)
        bodies[mark.group(1)] = source[mark.start():end]

    return bodies


def granting_body(source):
    """Функции таланта, что выполняются при его выдаче, вместе с их помощниками."""
    bodies = method_bodies(source)
    queue = [name for name in GRANT_FUNCTIONS if name in bodies]
    seen = set()
    parts = []

    while queue:
        name = queue.pop(0)
        if name in seen:
            continue

        seen.add(name)
        parts.append(bodies[name])

        for call in SELF_CALL.finditer(bodies[name]):
            if call.group(1) in bodies and call.group(1) not in seen:
                queue.append(call.group(1))

    return "\n".join(parts)


def grants_of(source):
    """Что талант выдаёт: добавляет способность, подменяет ею слот или снимает скрытость."""
    body = granting_body(source)
    named = {m.group(1): m.group(2) for m in NAMED.finditer(body)}
    found = []

    def add(ability, replaces):
        if ability:
            found.append((ability, replaces or None))

    for m in ADD_ABILITY.finditer(body):
        add(m.group(1), None)

    for m in SWAP.finditer(body):
        add(m.group(2), m.group(1))

    for m in SWAP_NATIVE.finditer(body):
        if m.group(4) == "true":
            add(m.group(2), m.group(1))
        if m.group(3) == "true":
            add(m.group(1), m.group(2))

    for m in UNHIDE.finditer(body):
        add(named.get(m.group(1)), None)

    for m in UNHIDE_INLINE.finditer(body):
        add(m.group(1), None)

    return found


FUNCTION_HEAD = re.compile(r"^function\s+[\w:.]+\s*\(", re.M)
VALUE_OF_KEY = re.compile(
    r'(?:local\s+)?(?:self\.)?([A-Za-z_]\w*)\s*=\s*[^\n]*?GetSpecialValueFor\(\s*"([^"]+)"'
)
TALENT_CHECK = re.compile(r'HasModifier\(\s*"modifier_[a-z_-]+_(\d+)"\s*\)')


def talent_check(hero):
    """Талант героя зовут modifier_<герой>_<номер>. Без привязки к имени под
    проверку попадает, например, modifier_dragon_knight_elder_dragon_form_custom_2
    — это уровень формы дракона, а не второй талант."""
    return re.compile(r'HasModifier\(\s*"modifier_%s_(\d+)"\s*\)' % re.escape(hero))
SELF_MUTATION = re.compile(r"^\s*(?:self\.)?([A-Za-z_]\w*)\s*=\s*(?:self\.)?\1\s*[-+*/]", re.M)
FIELD_MUTATION = re.compile(r"^\s*([A-Za-z_]\w*\.[A-Za-z_]\w*)\s*=\s*\1\s*[-+*/]", re.M)
TABLE_LITERAL = re.compile(r"([A-Za-z_]\w*)\s*=\s*\{(.*?)\}", re.S)
TABLE_FIELD = re.compile(r"\b([A-Za-z_]\w*)\s*=\s*([A-Za-z_]\w*)\s*(?:,|$)", re.M)
GSV_CALL = re.compile(r'([\w.:()\[\]]*)\s*:\s*GetSpecialValueFor\(\s*"([^"]+)"')
OWN_RECEIVER = re.compile(r"(?:^|[^\w.])(?:self|self:GetAbility\(\)|self\.[A-Za-z_]\w*|ability)\Z")
CONDITION = re.compile(r"\b(?:if|elseif|while)\b")
DAMAGE_FIELD = re.compile(r"(?:local\s+)?(?:self\.)?([A-Za-z_]\w*)\s*=\s*[^\n]*?GetAbilityDamage\(")
ONE_LINE_IF = re.compile(r'\bthen\b.*\bend\b')
ANY_ASSIGN = re.compile(r"^\s*(?:local\s+)?(?:self\.)?([A-Za-z_]\w*)\s*=", re.M)
WORD = "[A-Za-z_]\\w*"


def own_call(receiver):
    """Вызов GetSpecialValueFor у своей способности, а не у соседней."""
    return bool(OWN_RECEIVER.search(re.sub(r"\s+", "", receiver)))


def keys_read(text):
    """Ключи, прочитанные прямо здесь у своей же способности."""
    return {m.group(2) for m in GSV_CALL.finditer(text) if own_call(m.group(1))}


def key_map(text):
    """Какой переменной какой ключ присвоили.

    `self.damage = self.damage / GetSpecialValueFor("stun_duration")` сюда не
    идёт: там ключ — делитель, а не имя самой переменной.
    """
    found = {}

    for m in VALUE_OF_KEY.finditer(text):
        variable = m.group(1)
        piece = m.group(0)

        call = GSV_CALL.search(piece)
        if not call or not own_call(call.group(1)):
            continue

        tail = piece[m.end(1) - m.start(0):]
        if re.match(r"\s*=\s*(?:self\.)?%s\b" % re.escape(variable), tail):
            continue

        found[variable] = m.group(2)

    return found


def key_events(text):
    events = []

    for m in VALUE_OF_KEY.finditer(text):
        call = GSV_CALL.search(m.group(0))
        if not call:
            continue

        variable = m.group(1)
        tail = m.group(0)[m.end(1) - m.start(0):]
        if re.match(r"\s*=\s*(?:self\.)?%s\b" % re.escape(variable), tail):
            continue

        key = m.group(2) if own_call(call.group(1)) else None
        events.append((m.start(), variable, key))

    return events


def table_keys(text, known):
    found = {}

    for m in TABLE_LITERAL.finditer(text):
        holder = m.group(1)
        for field in TABLE_FIELD.finditer(m.group(2)):
            source = field.group(2)
            if source in known:
                found["%s.%s" % (holder, field.group(1))] = known[source]

    return found


SCALE_ASSIGN = re.compile(r"^[ \t]*(?:self\.)?([A-Za-z_]\w*)[ \t]*=[ \t]*(?:self\.)?\1\b[^\n]*", re.M)


def later_scaling(body, position, variables):
    """Талант правит переменную, взятую у соседней способности, а ниже её
    домножают на свой параметр: `damage = damage / 100 * GetSpecialValueFor(
    "damage_missile")`. Тогда талант меняет именно этот свой параметр."""
    if not variables:
        return set()

    found = set()

    for m in SCALE_ASSIGN.finditer(body):
        if m.start() < position or m.group(1) not in variables:
            continue
        found |= keys_read(m.group(0))

    return found


def borrowed_at(events, position):
    """Переменные, которые к этому месту успели перезаписать значением чужой
    способности: гадать по их имени про наши ключи уже нельзя."""
    taken = set()

    for start, variable, key in events:
        if start >= position:
            break
        if key is None:
            taken.add(variable)
        else:
            taken.discard(variable)

    return taken


def keys_at(keys, events, position):
    if not events:
        return keys

    current = dict(keys)

    for start, variable, key in events:
        if start >= position:
            break
        if key is None:
            current.pop(variable, None)
        else:
            current[variable] = key

    return current


ABILITY_BLOCK = re.compile(r'^(?:\t| {4})"([a-z0-9_]+)"\s*$\r?\n[ \t]{1,4}\{', re.M)
KV_KEY = re.compile(r'^\s*"([a-z0-9_]+)"\s*(?:"[^"]*")?\s*$', re.M)


def ability_value_keys(assets):
    """Ключи из AbilityValues: часть из них только для показа (суффикс
    _tooltip) и в Lua не встречается, но талант их всё равно меняет."""
    source = assets / "npc_abilities_custom.txt"
    if not source.exists():
        return {}

    text = source.read_text(encoding="utf-8", errors="replace")
    blocks = list(ABILITY_BLOCK.finditer(text))
    keys = {}

    for i, start in enumerate(blocks):
        end = blocks[i + 1].start() if i + 1 < len(blocks) else len(text)
        block = text[start.end():end]

        values = block.find('"AbilityValues"')
        if values == -1:
            continue

        name = start.group(1)
        if name.endswith("_custom"):
            name = name[:-len("_custom")]

        keys[name] = {m.group(1) for m in KV_KEY.finditer(block[values:])}

    return keys


FIELD_KEY = re.compile(r'^\s*"([A-Za-z0-9_]+)"\s*"[^"]*"\s*$', re.M)


def ability_field_keys(assets):
    """Верхние поля блока способности: AbilityCooldown, AbilityDuration и прочие."""
    source = assets / "npc_abilities_custom.txt"
    if not source.exists():
        return {}

    text = source.read_text(encoding="utf-8", errors="replace")
    blocks = list(ABILITY_BLOCK.finditer(text))
    fields = {}

    for i, start in enumerate(blocks):
        end = blocks[i + 1].start() if i + 1 < len(blocks) else len(text)
        block = text[start.end():end]
        values = block.find('"AbilityValues"')
        if values != -1:
            block = block[:values]

        name = start.group(1)
        if name.endswith("_custom"):
            name = name[:-len("_custom")]

        fields[name] = {m.group(1).lower() for m in FIELD_KEY.finditer(block)}

    return fields


def keys_named_like(variable, ability_keys):
    """`self.hits` и ключ `healing_ward_hits_to_kill_tooltip` — одно и то же.
    Берём совпадение, только если оно единственное: иначе гадание."""
    if len(variable) < 4:
        return set()

    pattern = re.compile(r"(?:^|_)%s(?:_|$)" % re.escape(variable))
    matched = {key for key in ability_keys if pattern.search(key)}

    return matched if len(matched) == 1 else set()


ALIAS_ASSIGN = re.compile(r"^\s*(?:local\s+)?(?:[\w.]+\.)?([A-Za-z_]\w*)\s*=\s*([^\n]+)$", re.M)
BASE_TERM = re.compile(r"^\s*([A-Za-z_][\w.]*)\s*(?:$|[+\-]|or\b)")


def alias_keys(text, known):
    """Переменная наследует ключ того, из чего её посчитали.

    `local damage = data.base_damage + data.base_damage * data.mult * data.jump`
    — дальше талант правит именно `damage`, а ключ лежит на основе.
    """
    found = {}

    for m in ALIAS_ASSIGN.finditer(text):
        name, expression = m.group(1), m.group(2)
        if name in known or "GetSpecialValueFor" in expression:
            continue

        base = BASE_TERM.match(expression)
        if not base:
            continue

        source = base.group(1).split(".")[-1]
        if source != name and source in known:
            found[name] = known[source]

    return found


def lua_functions(source):
    marks = [m.start() for m in FUNCTION_HEAD.finditer(source)]

    for i, start in enumerate(marks):
        end = marks[i + 1] if i + 1 < len(marks) else len(source)
        yield source[start:end]


def talent_branches(body, check=TALENT_CHECK):
    """Куски `if ... HasModifier("modifier_<герой>_<N>") ... end` вместе с номером таланта."""
    lines = body.split("\n")

    for i, line in enumerate(lines):
        found = check.search(line)
        if not found:
            continue

        if ONE_LINE_IF.search(line):
            yield int(found.group(1)), line
            continue

        if not CONDITION.search(line[:found.start()]):
            yield int(found.group(1)), line
            continue

        indent = len(line) - len(line.lstrip())
        chunk = [line]

        for following in lines[i + 1:]:
            chunk.append(following)
            if following.strip() == "end" and (len(following) - len(following.lstrip())) <= indent:
                break

        yield int(found.group(1)), "\n".join(chunk)


def expand_glued(keys, known):
    """`GetSpecialValueFor("multicast_"..times.."_times")` даёт обрывок
    `multicast_`. Разворачиваем его во все ключи способности с таким началом."""
    if not known:
        return keys

    result = set()

    for key in keys:
        if key in known or not key.endswith("_"):
            result.add(key)
            continue

        parts = {name for name in known if name.startswith(key)}
        result |= parts or {key}

    return result


def borrowed_reads(chunk, hero, talent):
    """`stack_max = GetSpecialValueFor("stack_limit") + modifier_bristleback_11`
    внутри ветки восьмого таланта: параметр читают ради чужой прибавки, сам
    восьмой его не трогает. Такое чтение не засчитываем."""
    mark = re.compile(r"modifier_%s_(\d+)" % re.escape(hero))
    mine, lent = set(), set()

    for line in chunk.split("\n"):
        keys = keys_read(line)
        if not keys:
            continue
        others = {n for n in mark.findall(line) if n != str(talent)}
        if others:
            lent |= keys
        else:
            mine |= keys

    return lent - mine


def bonus_targets(body, chunk, keys_by_variable):
    """Талант часто пишет прибавку в отдельную переменную, а складывают её с
    параметром уже после блока: `bonus_max = ...` внутри if, ниже
    `math.min(..., self.max_damage + bonus_max)`. Ищем такие пары."""
    bonuses = {
        m.group(1)
        for m in ANY_ASSIGN.finditer(chunk)
        if m.group(1) not in keys_by_variable
    }
    if not bonuses:
        return set()

    outside = body.replace(chunk, "")
    found = set()

    for bonus in bonuses:
        for variable, key in keys_by_variable.items():
            near = re.compile(
                r"(?:self\.)?\b%s\b\s*[-+]\s*(?:self\.)?\b%s\b"
                r"|(?:self\.)?\b%s\b\s*[-+]\s*(?:self\.)?\b%s\b"
                % (re.escape(variable), re.escape(bonus), re.escape(bonus), re.escape(variable))
            )
            if near.search(outside):
                found.add(key)

    return found


LOOP_BOUND = re.compile(r"\bfor\s+\w+\s*=\s*[^,\n]+,\s*(?:self\.)?([A-Za-z_]\w*)")


def loop_counts(chunk, keys_by_variable):
    """Параметр, задающий число повторов внутри ветки таланта."""
    return {
        keys_by_variable[m.group(1)]
        for m in LOOP_BOUND.finditer(chunk)
        if m.group(1) in keys_by_variable
    }


TALENT_FIELD = re.compile(r'\.modifier_([a-z_]+?)_(\d+)_([A-Za-z0-9_]+)\s*=')

STANDARD_FIELDS = {
    "cooldown": "abilitycooldown",
    "cd": "abilitycooldown",
    "manacost": "abilitymanacost",
    "mana": "abilitymanacost",
    "castrange": "abilitycastrange",
    "range": "abilitycastrange",
    "cast_range": "abilitycastrange",
    "duration": "abilityduration",
    "damage": "abilitydamage",
    "dmg": "abilitydamage",
    "channel": "abilitychanneltime",
    "channel_time": "abilitychanneltime",
}

SURE_FIELDS = {"abilitycooldown", "abilitymanacost", "abilitycastrange"}


def declared_links(source, hero, known, fields):
    """Связи, объявленные самой способностью: <способность>.modifier_<герой>_<номер>_<ключ>."""
    links = []

    for mark in TALENT_FIELD.finditer(source):
        if mark.group(1) != hero:
            continue

        talent = int(mark.group(2))
        suffix = mark.group(3)

        if suffix in known:
            links.append((talent, suffix))
            continue

        near = keys_named_like(suffix, tuple(known))
        if len(near) == 1:
            links.append((talent, next(iter(near))))
            continue

        tail = [key for key in known if key.endswith("_" + suffix)]
        if len(tail) == 1:
            links.append((talent, tail[0]))
            continue

        standard = STANDARD_FIELDS.get(suffix)
        if standard and (standard in SURE_FIELDS or standard in fields):
            links.append((talent, standard))

    return links


TALENT_VALUE = re.compile(r'\.modifier_([a-z_]+?)_(\d+)_[A-Za-z0-9_]+')
SPECIAL_VALUE = re.compile(r'GetSpecialValueFor\(\s*"([a-z0-9_]+)"')


def statements(source):
    """Строки, склеенные по незакрытым скобкам: одно выражение целиком."""
    parts = []
    buffer = ""
    depth = 0

    for line in source.split("\n"):
        buffer = (buffer + " " + line).strip() if buffer else line.strip()
        depth += line.count("(") - line.count(")")
        if depth <= 0:
            parts.append(buffer)
            buffer = ""
            depth = 0

    if buffer:
        parts.append(buffer)

    return parts


def getter_links(source, hero):
    """Талант отдаётся геттером, а тот складывается с параметром в одном выражении."""
    getters = {}

    for name, body in method_bodies(source).items():
        if "return" not in body:
            continue

        numbers = {int(m.group(2)) for m in TALENT_VALUE.finditer(body) if m.group(1) == hero}
        if numbers:
            getters[name] = numbers

    links = []

    for part in statements(source):
        keys = SPECIAL_VALUE.findall(part)
        if not keys:
            continue

        numbers = set()
        for name, found in getters.items():
            if re.search(r"[:.]\s*%s\s*\(" % re.escape(name), part):
                numbers |= found

        numbers |= {int(m.group(2)) for m in TALENT_VALUE.finditer(part) if m.group(1) == hero}

        for key in keys:
            for talent in numbers:
                links.append((talent, key))

    return links


COOLDOWN_CALL = re.compile(
    r'(?:StartCooldown|EndCooldown|GetCooldownTimeRemaining|SetCooldown|GetCooldown)\s*\('
)


def cooldown_links(source, hero):
    """Значение таланта стоит прямо в выражении, что меняет перезарядку."""
    links = []

    for part in statements(source):
        if not COOLDOWN_CALL.search(part):
            continue

        for mark in TALENT_VALUE.finditer(part):
            if mark.group(1) == hero:
                links.append((int(mark.group(2)), "abilitycooldown"))

    return links


def collect_affects(heroes_root, assets, output):
    """Собирает связь «талант → параметр способности, который он меняет»."""
    heroes = {}
    value_keys = ability_value_keys(assets)
    field_keys = ability_field_keys(assets)

    for folder in sorted(p for p in heroes_root.iterdir() if p.is_dir()):
        name = folder.name
        if not name.startswith("npc_dota_hero_"):
            continue

        hero = name[len("npc_dota_hero_"):]
        if hero.endswith("_custom"):
            hero = hero[:-len("_custom")]

        check = talent_check(hero)

        for file in sorted(folder.glob("*.lua")):
            ability = file.stem
            if ability.endswith("_custom"):
                ability = ability[:-len("_custom")]

            source = strip_comments(unwrap(file.read_text(encoding="utf-8", errors="replace")))
            shared_keys = key_map(source)
            shared_keys.update({m.group(1): "abilitydamage" for m in DAMAGE_FIELD.finditer(source)})

            for talent, key in declared_links(source, hero, value_keys.get(ability, ()), field_keys.get(ability, ())):
                talents = heroes.setdefault(hero, {}).setdefault(ability, {}).setdefault(key, [])
                if talent not in talents:
                    talents.append(talent)

            for talent, key in getter_links(source, hero):
                if key not in value_keys.get(ability, ()):
                    continue

                talents = heroes.setdefault(hero, {}).setdefault(ability, {}).setdefault(key, [])
                if talent not in talents:
                    talents.append(talent)

            for talent, key in cooldown_links(source, hero):
                talents = heroes.setdefault(hero, {}).setdefault(ability, {}).setdefault(key, [])
                if talent not in talents:
                    talents.append(talent)

            for body in lua_functions(source):
                keys_by_variable = dict(shared_keys)
                keys_by_variable.update(key_map(body))
                keys_by_variable.update({m.group(1): "abilitydamage" for m in DAMAGE_FIELD.finditer(body)})
                keys_by_variable.update(alias_keys(body, keys_by_variable))
                events = key_events(body)

                base_keys = dict(keys_by_variable)
                fields = table_keys(body, keys_by_variable)
                branches = list(talent_branches(body, check))
                found = []

                for talent, chunk in branches:
                    at = body.find(chunk)
                    keys_by_variable = keys_at(base_keys, events, at)
                    borrowed = borrowed_at(events, at)
                    own = chunk
                    for other, inner in branches:
                        if other != talent and len(inner) < len(own) and inner in own:
                            own = own.replace(inner, "")

                    strong = {
                        keys_by_variable[m.group(1)]
                        for m in SELF_MUTATION.finditer(own)
                        if m.group(1) in keys_by_variable
                    }
                    strong |= {
                        fields[m.group(1)]
                        for m in FIELD_MUTATION.finditer(own)
                        if m.group(1) in fields
                    }
                    strong |= bonus_targets(body, chunk, keys_by_variable)
                    only_read = keys_read(own) - strong - borrowed_reads(own, hero, talent)
                    touched = strong | only_read

                    if not touched:
                        for m in SELF_MUTATION.finditer(own):
                            if m.group(1) in borrowed:
                                continue
                            touched |= keys_named_like(m.group(1), value_keys.get(ability, ()))

                    if not touched:
                        moved = {m.group(1) for m in SELF_MUTATION.finditer(own)} & borrowed
                        touched = later_scaling(body, at, moved)

                    if not touched:
                        touched = loop_counts(own, keys_by_variable)

                    known = value_keys.get(ability, ())
                    touched = expand_glued(touched, known)
                    only_read = expand_glued(only_read, known)
                    twins = set()
                    for key in touched:
                        twins.add(key + "_tooltip")
                        if key.endswith("_custom"):
                            twins.add(key[:-len("_custom")] + "_tooltip")
                    touched |= {key for key in twins if key in known}

                    only_read &= touched
                    found.append((talent, chunk, touched, only_read))

                for talent, chunk, touched, only_read in found:
                    for other, inner, inner_touched, _ in found:
                        if other == talent or len(inner) >= len(chunk) or inner not in chunk:
                            continue
                        touched -= only_read & inner_touched

                    for key in touched:
                        talents = heroes.setdefault(hero, {}).setdefault(ability, {}).setdefault(key, [])
                        if talent not in talents:
                            talents.append(talent)

    for abilities in heroes.values():
        for keys in abilities.values():
            for talents in keys.values():
                talents.sort()

    output.write_text(
        json.dumps({"heroes": heroes}, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )

    links = sum(len(t) for a in heroes.values() for k in a.values() for t in k.values())
    return len(heroes), links


DAMAGE_TYPE_SET = re.compile(r"damage_type\s*=\s*(DAMAGE_TYPE_\w+)")
LUA_ALIAS = re.compile(r"^\s*([A-Za-z_]\w*)\s*=\s*([A-Za-z_]\w*)\s*$", re.M)


def collect_damage_types(heroes_root, grants_file, output):
    """Настоящий тип урона у способностей, которые выдаёт талант.

    Талант может и выдать способность, и сменить ей тип урона. В KV у такой
    копии остаётся тип базовой (DAMAGE_TYPE_MAGICAL у Shard Blast), хотя взять
    её без таланта нельзя — правду знает только Lua.
    """
    grants = json.loads(grants_file.read_text(encoding="utf-8"))["heroes"]
    heroes = {}

    for folder in sorted(p for p in heroes_root.iterdir() if p.is_dir()):
        name = folder.name
        if not name.startswith("npc_dota_hero_"):
            continue

        hero = name[len("npc_dota_hero_"):]
        if hero.endswith("_custom"):
            hero = hero[:-len("_custom")]

        granted = grants.get(hero) or {}
        if not granted:
            continue

        check = talent_check(hero)

        for file in sorted(folder.glob("*.lua")):
            source = strip_comments(unwrap(file.read_text(encoding="utf-8", errors="replace")))

            names = {file.stem}
            names |= {m.group(1) for m in LUA_ALIAS.finditer(source) if m.group(2) == file.stem}

            for body in lua_functions(source):
                for talent, chunk in talent_branches(body, check):
                    kinds = {m.group(1) for m in DAMAGE_TYPE_SET.finditer(chunk)}
                    if len(kinds) != 1:
                        continue

                    kind = next(iter(kinds))

                    for ability, info in granted.items():
                        if info.get("talent") == talent and ability in names:
                            heroes.setdefault(hero, {})[ability] = kind

    output.write_text(
        json.dumps({"heroes": heroes}, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )

    return len(heroes), sum(len(a) for a in heroes.values())


def collect_grants(talents, output):
    """Собирает связь «талант → способность» из скриптов талантов."""
    heroes = {}

    for folder in sorted(p for p in talents.iterdir() if p.is_dir()):
        if not folder.name.startswith("npc_dota_hero_"):
            continue

        hero = folder.name[len("npc_dota_hero_"):]

        for file in sorted(folder.glob("*.lua")):
            number = TALENT_NUMBER.search(file.name)
            if not number:
                continue

            source = unwrap(file.read_text(encoding="utf-8", errors="replace"))

            for ability, replaces in grants_of(source):
                abilities = heroes.setdefault(hero, {})
                if ability in abilities:
                    continue

                abilities[ability] = {"talent": int(number.group(1)), "replaces": replaces}

    output.write_text(
        json.dumps({"heroes": heroes}, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )

    return len(heroes), sum(len(a) for a in heroes.values())


def main():
    parser = argparse.ArgumentParser(
        description="Выгрузка ассетов патча и сборка talent_grants.json"
    )
    parser.add_argument("--custom-vpk", type=Path, default=CUSTOM_VPK, help="VPK кастомки")
    parser.add_argument("--dota-vpk", type=Path, default=DOTA_VPK, help="VPK Доты")
    parser.add_argument("--viewer", type=Path, default=VIEWER, help="Source2Viewer-CLI.exe")
    parser.add_argument("--assets", type=Path, default=ASSETS, help="куда класть ассеты")
    parser.add_argument("--patch", help="версия: продублировать в assets/patches/<версия>/source/")
    parser.add_argument("--skip-dota", action="store_true", help="не трогать файлы Valve")
    parser.add_argument("--keep", action="store_true", help="оставить распакованное для проверки")
    parser.add_argument("--only-grants", action="store_true",
                        help="собрать только talent_grants.json, ассеты не трогать")
    args = parser.parse_args()

    if not args.viewer.exists():
        raise SystemExit("Не найден Source2Viewer: " + str(args.viewer))

    targets = [args.assets]
    if args.patch:
        targets.append(args.assets / "patches" / args.patch / "source")

    workdir = Path(tempfile.mkdtemp(prefix="wodota_patch_"))

    try:
        custom = workdir / "custom"
        paths = [TALENTS_DIR + "/", HEROES_DIR + "/"] if args.only_grants else CUSTOM_PATHS
        extract(args.custom_vpk, paths, custom, args.viewer)

        if not args.only_grants:
            print("Кастомка: {} файлов".format(flatten(custom, targets)))

            if not args.skip_dota:
                dota = workdir / "dota"
                extract(args.dota_vpk, DOTA_PATHS, dota, args.viewer)
                print("Valve: {} файлов".format(flatten(dota, targets)))

        talents = custom / TALENTS_DIR
        if not talents.is_dir():
            raise SystemExit("Не найдены скрипты талантов: " + str(talents))

        grants = args.assets / "talent_grants.json"
        heroes, abilities = collect_grants(talents, grants)
        print("Таланты: {} героев, {} способностей -> {}".format(heroes, abilities, grants.name))

        heroes_root = custom / HEROES_DIR
        if not heroes_root.is_dir():
            raise SystemExit("Не найдены скрипты героев: " + str(heroes_root))

        affects = args.assets / "talent_affects.json"
        touched, links = collect_affects(heroes_root, args.assets, affects)
        print("Усиления: {} героев, {} связей -> {}".format(touched, links, affects.name))

        damage_types = args.assets / "ability_damage_types.json"
        fixed, kinds = collect_damage_types(heroes_root, grants, damage_types)
        print("Тип урона: {} героев, {} способностей -> {}".format(fixed, kinds, damage_types.name))

        if args.patch and not args.only_grants:
            shutil.copy2(grants, targets[1] / grants.name)
            shutil.copy2(affects, targets[1] / affects.name)
            shutil.copy2(damage_types, targets[1] / damage_types.name)
    finally:
        if args.keep:
            print("Распакованное осталось в " + str(workdir))
        else:
            shutil.rmtree(workdir, ignore_errors=True)

    print("")
    print("Сложено в " + str(args.assets))
    print("Дальше: роут /heroesAbilities/generate пересоберёт heroesAbilities.json")


if __name__ == "__main__":
    main()
