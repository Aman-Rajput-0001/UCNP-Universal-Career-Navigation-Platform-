import os
from fastapi import APIRouter
from app.database import preview

router=APIRouter()


@router.get('/health')
def health():
    return dict(service='UCNP',status='ok',storage='Temporary memory' if preview else 'Google Sheets',
                ai='Gemini configured' if os.getenv('GEMINI_API_KEY') else 'Local guidance')
