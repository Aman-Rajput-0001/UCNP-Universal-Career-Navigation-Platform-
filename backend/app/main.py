import os
import sys
from pathlib import Path
from contextlib import asynccontextmanager
import logging

# Ensure backend directory is in python path for local, container, or serverless deployment
current_dir = Path(__file__).resolve().parent
backend_dir = current_dir.parent
for p in [str(backend_dir), str(current_dir)]:
    if p not in sys.path:
        sys.path.insert(0, p)

from fastapi import FastAPI, Depends, Request
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from fastapi.middleware.cors import CORSMiddleware
from app.database import get_db,preview,call,cloud

from app.api.account import router as account_router
from app.api.listings import router as listings_router
from app.api.health import router as health_router
from app.api.profile import router as profile_router
from app.api.career import router as career_router
from app.api.roadmap import router as roadmap_router
from app.api.recommendation import router as recommendation_router
from app.api.pathway import router as pathway_router
from app.api.progress import router as progress_router
from app.api.assist import router as assist_router
from app.api.interview import router as interview_router
from app.api.mock_interview import router as mock_interview_router
from app.api.market_trends import router as market_trends_router
@asynccontextmanager
async def lifespan(app: FastAPI):
    if not preview and not cloud:
        call('GET','A1:C1')
    yield


app = FastAPI(
    title="Career Navigator API",
    version="0.1.0",
    description="Backend service for AI Career Navigation Platform",
    lifespan=lifespan,
)

# Enable CORS with configurable origins via environment variable
allowed_origins_env = os.getenv("ALLOWED_ORIGINS", "").strip()
if allowed_origins_env:
    origins = [origin.strip() for origin in allowed_origins_env.split(",") if origin.strip()]
else:
    origins = [
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:3000",
        "http://127.0.0.1:3000",
    ]

app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,

    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["Content-Type","X-UCNP","X-UCNP-Account"],
)



@app.middleware('http')
async def protect(request:Request,call_next):
    if request.method in ('POST','PUT','DELETE','PATCH') and request.headers.get('x-ucnp')!='1':
        return JSONResponse({'detail':'UCNP client required.'},403)
    response=await call_next(request)
    if request.url.path.startswith('/api/'):
        response.headers['Cache-Control']='no-store'
    response.headers['X-Content-Type-Options']='nosniff'
    response.headers['X-Frame-Options']='DENY'
    return response


app.include_router(account_router,prefix='/api')
# Include API routers
app.include_router(listings_router, dependencies=[Depends(get_db)], prefix="/api", tags=["jobs"])
app.include_router(health_router, prefix="/api", tags=["health"])
app.include_router(profile_router, dependencies=[Depends(get_db)], prefix="/api", tags=["profile"])
app.include_router(career_router, dependencies=[Depends(get_db)], prefix="/api", tags=["career"])
app.include_router(roadmap_router, dependencies=[Depends(get_db)], prefix="/api", tags=["roadmap"])
app.include_router(recommendation_router, dependencies=[Depends(get_db)], prefix="/api", tags=["recommendation"])
app.include_router(pathway_router, dependencies=[Depends(get_db)], prefix="/api", tags=["pathway"])
app.include_router(progress_router, dependencies=[Depends(get_db)], prefix="/api", tags=["progress"])
app.include_router(assist_router, dependencies=[Depends(get_db)], prefix="/api", tags=["assist"])
app.include_router(interview_router, dependencies=[Depends(get_db)], prefix="/api", tags=["interview"])
app.include_router(mock_interview_router, dependencies=[Depends(get_db)], prefix="/api", tags=["mock-interview"])
app.include_router(market_trends_router, dependencies=[Depends(get_db)], prefix="/api", tags=["market-trends"])


dist=backend_dir.parent/'dist'
if dist.is_dir():
    app.mount('/',StaticFiles(directory=dist,html=True),name='website')
