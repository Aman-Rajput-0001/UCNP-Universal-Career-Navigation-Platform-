from datetime import datetime,timezone
from app.database import lock
from app.schemas.progress import RoadmapProgressResponse


class ProgressService:
    @staticmethod
    def get_progress(roadmap_id,db):
        saved=db.get('Progress',roadmap_id)
        return RoadmapProgressResponse(**saved) if saved else None

    @staticmethod
    def update_progress(payload,db):
        with lock:
            previous=db.get('Progress',payload.roadmap_id) or {}
            states=previous.get('step_statuses',{})
            if payload.all_step_ids:
                states={key:states.get(key,'not_started') for key in payload.all_step_ids}
            states[payload.step_id]=payload.status.value
            statuses=list(states.values())
            complete=statuses.count('completed')
            result=RoadmapProgressResponse(
                roadmap_id=payload.roadmap_id,career_name=payload.career_name or '',
                total_steps=len(states),completed_steps_count=complete,
                in_progress_steps_count=statuses.count('in_progress'),
                not_started_steps_count=statuses.count('not_started'),
                progress_percentage=round(complete*100/len(states),1),
                step_statuses=states,updated_at=datetime.now(timezone.utc))
            db.put('Progress',payload.roadmap_id,result.model_dump(mode='json'))
            return result


progress_service=ProgressService()
