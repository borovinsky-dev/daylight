from fastapi import APIRouter

from app.api.v1 import habits, internal

router = APIRouter()

router.include_router(habits.router)
router.include_router(internal.router)
