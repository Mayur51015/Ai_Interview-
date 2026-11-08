import asyncio
import logging
from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .config import settings
from .api.skill_routes import router as internal_router
from .services.skill_normalizer import skill_normalizer
from .services.semantic_matcher import semantic_matcher

logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(message)s")
logger = logging.getLogger("mavi-ml-service")


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Startup: preload taxonomy and warm up semantic matcher in background thread
    logger.info(f"Starting {settings.SERVICE_NAME} v{settings.SERVICE_VERSION}")
    logger.info(f"Loaded {len(skill_normalizer.list_all_skills())} skills in taxonomy.")
    # Non-blocking warm-up in worker thread
    asyncio.create_task(asyncio.to_thread(semantic_matcher._load_model))
    yield
    logger.info(f"Shutting down {settings.SERVICE_NAME}")


app = FastAPI(
    title="MaVi AI Skill Intelligence & Gap Detection Engine",
    description=(
        "Microservice providing intelligent multi-source skill extraction, "
        "evidence-calibrated competency analysis, role gap detection, and personalized recommendations."
    ),
    version=settings.SERVICE_VERSION,
    lifespan=lifespan,
)

# CORS middleware for local development
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Register routes under /internal/v1
app.include_router(internal_router, prefix="/internal/v1")


@app.get("/")
def root():
    return {
        "service": settings.SERVICE_NAME,
        "version": settings.SERVICE_VERSION,
        "docs": "/docs",
        "health": "/internal/v1/health",
    }


if __name__ == "__main__":
    import uvicorn
    uvicorn.run("app.main:app", host=settings.HOST, port=settings.PORT, reload=True)
