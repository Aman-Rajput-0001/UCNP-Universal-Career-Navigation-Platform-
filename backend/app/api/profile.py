from fastapi import APIRouter, Depends, HTTPException, status
from app.database import Session
from app.database import get_db
from app.schemas.profile import StudentProfileCreate, StudentProfileResponse
from app.services.profile_service import save_student_profile, get_student_profile_by_id

router = APIRouter()


@router.post(
    "/profile",
    response_model=StudentProfileResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Create or update student profile in Google Sheets",
)
async def create_profile(
    profile_data: StudentProfileCreate,
    db: Session = Depends(get_db),
) -> StudentProfileResponse:
    try:
        return save_student_profile(db, profile_data)
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to persist student profile: {str(e)}",
        )


@router.get(
    "/profile/{profile_id}",
    response_model=StudentProfileResponse,
    summary="Get student profile by ID from Google Sheets",
)
async def get_profile(
    profile_id: str,
    db: Session = Depends(get_db),
) -> StudentProfileResponse:
    try:
        profile = get_student_profile_by_id(db, profile_id)
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Database error retrieving profile: {str(e)}",
        )
    if not profile:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Student profile with id '{profile_id}' not found",
        )
    return profile
