"""T-AI in Yölçi: a rule-based trip assistant (no external AI service).

It reads a request such as "Sariosiyodan Toshkentga ertaga 2 kishi", "из Термеза в Ташкент завтра"
or "from Denov to Samarkand on 20.12, 3 people" and turns it into a taxi search the app runs. It
also answers "what is there to see in Samarkand?" from the regional guide. It never says that a
taxi is available: only the search shows what drivers have actually published.
"""

from __future__ import annotations

import re
from dataclasses import dataclass, field
from datetime import date, timedelta
from functools import cache

from app.api.explore_routes import guide, regions, translated
from app.core.errors import ValidationFailed
from app.domain.models import Location
from app.taxi.geography import PLACES, check_route
from app.text.uz import APOSTROPHES, from_new_uz_letters, uz_out

_APOS = re.compile(f"[{re.escape(APOSTROPHES)}]")
_CYRILLIC = re.compile(r"[а-яё]")
_UZ_CYRILLIC = re.compile(r"[ўқғҳ]")
_UZ_MARKERS = re.compile(
    r"\b(?:\w+(?:dan|ga|gacha|qa|ka)|kishi|odam|yolovchi|ertaga|bugun|indinga|qayer\w*|kor\w*|nima|bor|tumani?)\b"
)


def fold(text: str) -> str:
    """Lower-case, 2027 letters read as today's, apostrophes dropped: 'Oʻzbekiston' -> 'ozbekiston'."""
    t = from_new_uz_letters(text).lower().replace("ё", "е")
    return re.sub(r"\s+", " ", _APOS.sub("", t)).strip()


_SUFFIXES = (" tumani", " shahri", " district", " city", " region", " viloyati")


@cache
def _place_index() -> list[tuple[str, str]]:
    """(folded name, place id), longest first. Cities win over districts with the same name."""
    names: dict[str, str] = {}
    ordered = sorted(PLACES.values(), key=lambda p: p.id.startswith("district-"))
    for p in ordered:
        for n in (p.name, *p.aliases):
            key = fold(n)
            for suffix in _SUFFIXES:
                if key.endswith(suffix):
                    key = key[: -len(suffix)]
            if len(key) >= 4:
                names.setdefault(key, p.id)
    return sorted(names.items(), key=lambda kv: -len(kv[0]))


def _guide_region_of(loc: Location) -> str | None:
    region = fold(loc.region)
    for r in regions():
        if region in {fold(n) for n in r["names"].values()} or region == fold(r["id"]):
            return r["id"]
    # English region names in the city list ("Samarkand Region", "Tashkent City").
    for r in regions():
        if fold(r["names"]["en"]) == region:
            return r["id"]
    return None


@cache
def _region_index() -> list[tuple[str, str]]:
    names: dict[str, str] = {}
    for r in regions():
        for n in (*r["names"].values(), r["id"]):
            key = fold(n)
            for suffix in _SUFFIXES:
                if key.endswith(suffix):
                    key = key[: -len(suffix)]
            if len(key) >= 4:
                names.setdefault(key, r["id"])
    return sorted(names.items(), key=lambda kv: -len(kv[0]))


_FROM_BEFORE = re.compile(r"(?:\bfrom|\bиз|\bот|\bс)\s*$")
_TO_BEFORE = re.compile(r"(?:\bto|\bв|\bво|\bдо|\bна)\s*$")
_UZ_FROM = ("dan", "tan")
_UZ_TO = ("gacha", "ga", "ka", "qa")


@dataclass
class _Hit:
    place_id: str
    start: int
    role: str | None  # "from" | "to" | None


def _places_in(text: str) -> list[_Hit]:
    hits: list[_Hit] = []
    taken: list[tuple[int, int]] = []
    for key, pid in _place_index():
        for mt in re.finditer(rf"(?<![\w]){re.escape(key)}(\w{{0,6}})", text):
            a, b = mt.span()
            if any(a < y and x < b for x, y in taken):
                continue
            suffix = mt.group(1)
            before = text[max(0, a - 6) : a]
            role = None
            if suffix.endswith(_UZ_FROM) or _FROM_BEFORE.search(before):
                role = "from"
            elif suffix.endswith(_UZ_TO) or _TO_BEFORE.search(before):
                role = "to"
            hits.append(_Hit(pid, a, role))
            taken.append((a, b))
    return sorted(hits, key=lambda h: h.start)


_NUMBER_WORDS = {
    "bir": 1, "ikki": 2, "uch": 3, "tort": 4, "besh": 5,
    "one": 1, "two": 2, "three": 3, "four": 4, "five": 5,
    "один": 1, "одна": 1, "два": 2, "двое": 2, "две": 2, "три": 3, "трое": 3, "четыре": 4, "четверо": 4,
}
_SEATS = re.compile(
    r"\b(\d|" + "|".join(_NUMBER_WORDS) + r")\s*(?:ta\s*)?"
    r"(?:kishi|odam|yolovchi|joy|people|persons?|passengers?|seats?|человека?|чел|мест[ао]?|пассажир\w*)"
)
_DATE = re.compile(r"\b(\d{1,2})[./](\d{1,2})(?:[./](\d{2,4}))?\b")


_COLLECTIVE = re.compile(r"\b(двое|трое|четверо)\b")  # Russian "the two/three/four of us"


def _seats(text: str) -> int:
    m = _SEATS.search(text) or _COLLECTIVE.search(text)
    if not m:
        return 1
    raw = m.group(1)
    n = int(raw) if raw.isdigit() else _NUMBER_WORDS[raw]
    return max(1, min(n, 8))


def _date(text: str, today: date) -> date:
    if re.search(r"indinga|ertadan keyin|day after tomorrow|послезавтра", text):
        return today + timedelta(days=2)
    if re.search(r"ertaga|tomorrow|завтра", text):
        return today + timedelta(days=1)
    m = _DATE.search(text)
    if m:
        day, month = int(m.group(1)), int(m.group(2))
        year = int(m.group(3)) if m.group(3) else today.year
        if year < 100:
            year += 2000
        try:
            d = date(year, month, day)
        except ValueError:
            return today
        if d < today and not m.group(3):
            try:
                d = date(year + 1, month, day)
            except ValueError:
                return today
        return d
    return today


def detect_language(text: str, ui_language: str) -> str:
    if _CYRILLIC.search(text):
        return "uz" if _UZ_CYRILLIC.search(text) else "ru"
    if _UZ_MARKERS.search(text):
        return "uz"
    return ui_language if ui_language in ("uz", "en") else "en"


_SIGHTS = re.compile(
    r"kor\w*|joy\w*|diqqat|sayohat|tarix|nima bor|see|visit|sight|places|attraction|what to do|"
    r"посмотреть|посетить|достопримечат|места|что есть"
)

_MONTHS = {
    "uz": ["yanvar", "fevral", "mart", "aprel", "may", "iyun", "iyul", "avgust", "sentabr", "oktabr", "noyabr", "dekabr"],
    "ru": ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"],
    "en": ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"],
}

_TEXT = {
    "ask_route": {
        "uz": "Qayerdan qayerga borasiz? Masalan: «Sariosiyodan Toshkentga ertaga 2 kishi».",
        "ru": "Откуда и куда едете? Например: «Из Сариасии в Ташкент завтра, 2 человека».",
        "en": "Where from and where to? For example: “From Sariosiyo to Tashkent tomorrow, 2 people”.",
    },
    "same": {
        "uz": "Joʻnash va borish joyi bir xil. Boshqa manzilni yozing.",
        "ru": "Откуда и куда — одно и то же место. Напишите другой пункт назначения.",
        "en": "The start and the destination are the same place. Name another destination.",
    },
    "search": {
        "uz": "{o} → {d}, {day}, {n} yoʻlovchi. Haydovchilar eʼlon qilgan safarlarni koʻrish uchun «Taksi qidirish»ni bosing.",
        "ru": "{o} → {d}, {day}, пассажиров: {n}. Нажмите «Искать такси», чтобы увидеть поездки, опубликованные водителями.",
        "en": "{o} → {d}, {day}, {n} passenger(s). Tap “Search taxis” to see the journeys drivers have published.",
    },
    "assumed_origin": {
        "uz": "Joʻnash joyi aytilmadi, {o} deb oldim.",
        "ru": "Место отправления не указано, взял {o}.",
        "en": "No starting point given, so I used {o}.",
    },
    "sights": {
        "uz": "{r}: qoʻllanmadagi joylar.",
        "ru": "{r}: места из путеводителя (на английском).",
        "en": "{r}: places from the guide.",
    },
    "too_far": {
        "uz": "Bu sana juda uzoq: safarlar {n} kun oldindan eʼlon qilinadi.",
        "ru": "Слишком далёкая дата: поездки публикуются не более чем за {n} дней.",
        "en": "That date is too far ahead: journeys are published at most {n} days in advance.",
    },
    # Why a route is refused. check_route raises these in English for the API; here they are said
    # in the language the question was asked in, because T-AI is answering a person, not a client.
    "outside_both": {
        "uz": "Hozircha sinov faqat Surxondaryo ichidagi safarlarni qamraydi: har ikki joy ham shu viloyatda boʻlishi kerak.",
        "ru": "Пока пилот охватывает только поездки внутри Сурхандарьи: оба пункта должны быть в этой области.",
        "en": "The pilot covers only journeys inside Surxondaryo: both places have to be in the region.",
    },
    "outside_one": {
        "uz": "Hozircha sinov safari Surxondaryodan boshlanishi yoki shu yerda tugashi kerak.",
        "ru": "Пока поездка должна начинаться или заканчиваться в Сурхандарье.",
        "en": "For now a journey has to start or end in Surxondaryo.",
    },
}

# Two sets, because an example that the rule refuses is worse than no example: it teaches the
# shape of a question and then rejects the answer. While the pilot runs inside Surxondaryo, every
# route offered here is inside it. The sights question stands in both sets -- the guide covers the
# whole country whatever the taxi rule is.
_EXAMPLES_HOME = {
    "uz": ["Sariosiyodan Termizga ertaga 2 kishi", "Denovdan Sariosiyoga bugun", "Surxondaryoda nima koʻrish mumkin?"],
    "ru": ["Из Сариасии в Термез завтра, 2 человека", "Из Денау в Сариасию сегодня", "Что посмотреть в Сурхандарье?"],
    "en": ["From Sariosiyo to Termez tomorrow, 2 people", "Denov to Sariosiyo today", "What to see in Surxondaryo?"],
}
_EXAMPLES_OPEN = {
    "uz": ["Sariosiyodan Toshkentga ertaga 2 kishi", "Termizdan Sariosiyoga bugun", "Samarqandda nima koʻrish mumkin?"],
    "ru": ["Из Сариасии в Ташкент завтра, 2 человека", "Из Термеза в Сариасию сегодня", "Что посмотреть в Самарканде?"],
    "en": ["From Sariosiyo to Tashkent tomorrow, 2 people", "Termez to Sariosiyo today", "What to see in Samarkand?"],
}


@dataclass
class Reply:
    language: str
    answer: str
    search: dict | None = None
    places: list[dict] = field(default_factory=list)
    region_id: str | None = None  # the guide region the places come from (the app opens Explore)
    quick_replies: list[dict] = field(default_factory=list)


def _say(key: str, lang: str, **kw: object) -> str:
    text = _TEXT[key][lang].format(**kw)
    return uz_out(text) if lang == "uz" else text


def _day(d: date, today: date, lang: str) -> str:
    if d == today:
        return {"uz": "bugun", "ru": "сегодня", "en": "today"}[lang]
    if d == today + timedelta(days=1):
        return {"uz": "ertaga", "ru": "завтра", "en": "tomorrow"}[lang]
    month = _MONTHS[lang][d.month - 1]
    return f"{month} {d.day}" if lang == "en" else f"{d.day} {month}"


def _examples(lang: str, home_only: bool) -> list[dict]:
    table = _EXAMPLES_HOME if home_only else _EXAMPLES_OPEN
    return [{"label": e if lang != "uz" else uz_out(e), "text": e} for e in table[lang]]


def answer(
    text: str,
    ui_language: str,
    *,
    today: date,
    home_regions: list[str],
    home_routes_only: bool = False,
    default_origin_id: str | None,
    max_days_ahead: int,
) -> Reply:
    raw = text.strip()
    t = fold(raw)
    lang = detect_language(t, ui_language)

    hits = _places_in(t)
    if _SIGHTS.search(t) and len(hits) <= 1:
        region_id = _guide_region_of(PLACES[hits[0].place_id]) if hits else None
        if region_id is None:
            for key, rid in _region_index():
                if re.search(rf"(?<![\w]){re.escape(key)}", t):
                    region_id = rid
                    break
        if region_id and region_id in guide():
            g = guide()[region_id]
            region_name = next(r["names"].get(lang, r["names"]["en"]) for r in regions() if r["id"] == region_id)
            places = []
            for p in g["places"][:6]:
                tr = translated(region_id, p["slug"], lang) or {}
                places.append({"name": tr.get("name") or p["name"], "area": tr.get("location") or p.get("location")})
            return Reply(
                lang,
                _say("sights", lang, r=region_name),
                places=places,
                region_id=region_id,
            )

    origin = next((h for h in hits if h.role == "from"), None)
    destination = next((h for h in hits if h.role == "to"), None)
    rest = [h for h in hits if h is not origin and h is not destination]
    if origin is None and destination is None and len(rest) >= 2:
        origin, destination = rest[0], rest[1]
    elif destination is None and rest:
        destination = rest[0]
    elif origin is None and destination is not None and rest:
        origin = rest[0]

    if destination is None:
        return Reply(lang, _say("ask_route", lang), quick_replies=_examples(lang, home_routes_only))

    notes = []
    origin_id = origin.place_id if origin else default_origin_id
    if origin_id is None:
        return Reply(lang, _say("ask_route", lang), quick_replies=_examples(lang, home_routes_only))
    if origin is None:
        notes.append(_say("assumed_origin", lang, o=PLACES[origin_id].name))
    if origin_id == destination.place_id:
        return Reply(lang, _say("same", lang), quick_replies=_examples(lang, home_routes_only))
    try:
        o, d = check_route(origin_id, destination.place_id, home_regions, home_routes_only)
    except ValidationFailed:
        return Reply(
            lang,
            _say("outside_both" if home_routes_only else "outside_one", lang),
            quick_replies=_examples(lang, home_routes_only),
        )

    day = _date(t, today)
    if day > today + timedelta(days=max_days_ahead):
        return Reply(lang, _say("too_far", lang, n=max_days_ahead))
    seats = _seats(t)
    text_out = " ".join([*notes, _say("search", lang, o=o.name, d=d.name, day=_day(day, today, lang), n=seats)])
    return Reply(
        lang,
        text_out,
        search={
            "origin_id": o.id,
            "origin_name": o.name,
            "destination_id": d.id,
            "destination_name": d.name,
            "date": day.isoformat(),
            "seats": seats,
        },
    )
