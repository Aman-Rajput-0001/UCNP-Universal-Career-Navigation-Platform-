import uuid
from datetime import datetime
from typing import Dict, Optional
import logging
from app.database import Session
from app.schemas.interview import QuestionItem
from app.schemas.mock_interview import (
    MockInterviewStartRequest,
    MockInterviewSessionResponse,
    MockInterviewTurn,
    MockInterviewSubmitAnswerRequest,
    MockInterviewFinishRequest,
    FinalFeedbackResult,
)
from app.agents.mock_interview_agent import GeminiMockInterviewAIProvider, MockInterviewAIProviderInterface

logger = logging.getLogger("uvicorn.error")

class MockInterviewService:
    def __init__(self, ai_provider: Optional[MockInterviewAIProviderInterface] = None):
        self.ai_provider = ai_provider or GeminiMockInterviewAIProvider()

    async def start_session(
        self,
        request: MockInterviewStartRequest,
        db: Optional[Session] = None,
    ) -> MockInterviewSessionResponse:
        session_id = f"mock-{uuid.uuid4().hex[:12]}"
        career = request.target_career or "Software Engineer"

        # Generate questions
        questions = await self.ai_provider.generate_mock_questions(request)
        total_questions = len(questions)

        # Create turns
        turns = [
            MockInterviewTurn(
                turn_number=idx + 1,
                question_id=q.id,
                category=q.category,
                question=q.question,
                context_or_tip=q.context_or_tip,
                difficulty=q.difficulty,
            )
            for idx, q in enumerate(questions)
        ]

        questions_dict_list = [q.model_dump(mode='json') for q in questions]
        turns_dict_list = [t.model_dump(mode='json') for t in turns]

        # Save a private session
        session_data = {
            "session_id": session_id,
            "profile_id": request.profile_id,
            "career_name": career,
            "status": "in_progress",
            "current_question_index": 0,
            "total_questions": total_questions,
            "questions": questions_dict_list,
            "turns": turns_dict_list,
            "final_feedback": None,
            "created_at": datetime.utcnow().isoformat(),
            "updated_at": datetime.utcnow().isoformat(),
        }
        self._save_raw_session(session_id,session_data,db)

        first_question = questions[0] if questions else None

        return MockInterviewSessionResponse(
            session_id=session_id,
            career_name=career,
            status="in_progress",
            current_question_index=0,
            total_questions=total_questions,
            current_question=first_question,
            turns=turns,
            final_feedback=None,
        )

    async def submit_turn_answer(
        self,
        request: MockInterviewSubmitAnswerRequest,
        db: Optional[Session] = None,
    ) -> MockInterviewSessionResponse:
        session_id = request.session_id
        session_data = self._get_raw_session(session_id, db)
        if not session_data:
            raise ValueError(f"Session {session_id} not found")

        curr_idx = session_data["current_question_index"]
        questions = [QuestionItem(**q) for q in session_data["questions"]]
        turns = [MockInterviewTurn(**t) for t in session_data["turns"]]

        # Find current question
        current_q = None
        for q in questions:
            if q.id == request.question_id:
                current_q = q
                break
        if not current_q and curr_idx < len(questions):
            current_q = questions[curr_idx]

        if not current_q:
            raise ValueError("No matching question found for answer submission")

        # Evaluate the student answer
        eval_res = await self.ai_provider.evaluate_turn_answer(
            session_data["career_name"], current_q, request.student_answer
        )

        # Update the corresponding turn
        for t in turns:
            if t.question_id == current_q.id:
                t.student_answer = request.student_answer
                t.evaluation = eval_res
                break

        # Advance index if within range
        next_idx = curr_idx + 1
        session_data["current_question_index"] = next_idx
        session_data["turns"] = [t.model_dump(mode='json') for t in turns]
        session_data["updated_at"] = datetime.utcnow().isoformat()

        # Update DB and memory
        self._save_raw_session(session_id, session_data, db)

        next_q = questions[next_idx] if next_idx < len(questions) else None

        return MockInterviewSessionResponse(
            session_id=session_id,
            career_name=session_data["career_name"],
            status=session_data["status"],
            current_question_index=next_idx,
            total_questions=session_data["total_questions"],
            current_question=next_q,
            turns=turns,
            final_feedback=FinalFeedbackResult(**session_data["final_feedback"])
            if session_data.get("final_feedback")
            else None,
        )

    async def finish_session(
        self,
        request: MockInterviewFinishRequest,
        db: Optional[Session] = None,
    ) -> MockInterviewSessionResponse:
        session_id = request.session_id
        session_data = self._get_raw_session(session_id, db)
        if not session_data:
            raise ValueError(f"Session {session_id} not found")

        turns = [MockInterviewTurn(**t) for t in session_data["turns"]]
        career = session_data["career_name"]

        # Synthesize final feedback
        final_feedback = await self.ai_provider.synthesize_final_feedback(career, turns)

        session_data["status"] = "completed"
        session_data["final_feedback"] = final_feedback.model_dump(mode='json')
        session_data["updated_at"] = datetime.utcnow().isoformat()

        self._save_raw_session(session_id, session_data, db)

        return MockInterviewSessionResponse(
            session_id=session_id,
            career_name=career,
            status="completed",
            current_question_index=session_data["current_question_index"],
            total_questions=session_data["total_questions"],
            current_question=None,
            turns=turns,
            final_feedback=final_feedback,
        )

    async def get_session(
        self,
        session_id: str,
        db: Optional[Session] = None,
    ) -> Optional[MockInterviewSessionResponse]:
        session_data = self._get_raw_session(session_id, db)
        if not session_data:
            return None

        curr_idx = session_data["current_question_index"]
        questions = [QuestionItem(**q) for q in session_data.get("questions", [])]
        turns = [MockInterviewTurn(**t) for t in session_data.get("turns", [])]
        current_q = questions[curr_idx] if curr_idx < len(questions) else None

        final_fb = (
            FinalFeedbackResult(**session_data["final_feedback"])
            if session_data.get("final_feedback")
            else None
        )

        return MockInterviewSessionResponse(
            session_id=session_id,
            career_name=session_data["career_name"],
            status=session_data["status"],
            current_question_index=curr_idx,
            total_questions=session_data["total_questions"],
            current_question=current_q,
            turns=turns,
            final_feedback=final_fb,
        )

    def _get_raw_session(self,session_id,db):
        return db.get('Interview',session_id)

    def _save_raw_session(self,session_id,data,db):
        db.put('Interview',session_id,data)
