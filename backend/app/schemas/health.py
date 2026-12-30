from typing import Optional
from pydantic import BaseModel


class HealthResponse(BaseModel):
    storage: str
    ai: str
    status: str
    service: str
    database: Optional[str] = None


