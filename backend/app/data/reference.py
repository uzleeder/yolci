"""Places of Uzbekistan: main cities and every district (app/data/administrative.py)."""

from app.data.administrative import administrative_locations
from app.domain.models import Location

TZ = "Asia/Tashkent"

_CITIES: tuple[Location, ...] = (
    Location(
        "tashkent",
        "Tashkent",
        "UZ",
        "Tashkent City",
        TZ,
        41.2995,
        69.2401,
        ("Toshkent", "Ташкент", "Tashkent City", "Toshkent shahri"),
    ),
    Location(
        "samarkand", "Samarkand", "UZ", "Samarkand Region", TZ, 39.6542, 66.9597, ("Samarqand", "Самарканд")
    ),
    Location("bukhara", "Bukhara", "UZ", "Bukhara Region", TZ, 39.7681, 64.4556, ("Buxoro", "Бухара")),
    Location("khiva", "Khiva", "UZ", "Khorezm Region", TZ, 41.3783, 60.3639, ("Xiva", "Хива")),
    Location("urgench", "Urgench", "UZ", "Khorezm Region", TZ, 41.5500, 60.6333, ("Urganch", "Ургенч")),
    Location("nukus", "Nukus", "UZ", "Republic of Karakalpakstan", TZ, 42.4531, 59.6103, ("Nukus", "Нукус")),
    Location("navoi", "Navoi", "UZ", "Navoiy Region", TZ, 40.0844, 65.3792, ("Navoiy", "Навои")),
    Location("karshi", "Karshi", "UZ", "Kashkadarya Region", TZ, 38.8606, 65.7891, ("Qarshi", "Карши")),
    Location(
        "termez",
        "Termiz shahri",
        "UZ",
        "Surxondaryo viloyati",
        TZ,
        37.2242,
        67.2783,
        ("Termiz", "Termez", "Термез", "Termiz shahri"),
    ),
    Location("jizzakh", "Jizzakh", "UZ", "Jizzakh Region", TZ, 40.1158, 67.8422, ("Jizzax", "Джизак")),
    Location("andijan", "Andijan", "UZ", "Andijan Region", TZ, 40.7821, 72.3442, ("Andijon", "Андижан")),
    Location("namangan", "Namangan", "UZ", "Namangan Region", TZ, 40.9983, 71.6726, ("Namangan", "Наманган")),
    Location(
        "fergana", "Fergana", "UZ", "Fergana Region", TZ, 40.3842, 71.7843, ("Farg'ona", "Fargona", "Фергана")
    ),
    Location("kokand", "Kokand", "UZ", "Fergana Region", TZ, 40.5286, 70.9425, ("Qo'qon", "Qoqon", "Коканд")),
)

LOCATIONS = _CITIES + administrative_locations(_CITIES, TZ)
