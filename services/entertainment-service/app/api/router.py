from fastapi import APIRouter

from app.api.v1 import dice, horoscope, tarot

router = APIRouter(prefix="/api")

router.include_router(tarot.router)
router.include_router(horoscope.router)
router.include_router(dice.router)
