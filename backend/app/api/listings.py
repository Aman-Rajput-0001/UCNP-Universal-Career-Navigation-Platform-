"""Public roles posted on employer-managed Greenhouse boards in India."""
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
import re
import time
from threading import Lock
from urllib.parse import urlparse
import requests
from fastapi import APIRouter, HTTPException

router = APIRouter()
_lock = Lock()
_cache = None
_expires = 0.0
boards = {"rubrik":"Rubrik", "twilio":"Twilio", "groww":"Groww", "stripe":"Stripe", "databricks":"Databricks", "mongodb":"MongoDB"}
india = re.compile(r"\b(india|bangalore|bengaluru|hyderabad|gurugram|gurgaon|chennai|mumbai|noida|pune|delhi|kolkata|ahmedabad|kochi|jaipur|chandigarh)\b", re.I)


def read_board(board):
    try:
        response = requests.get(f"https://boards-api.greenhouse.io/v1/boards/{board}/jobs", timeout=(5, 15))
        response.raise_for_status()
        result = []
        for post in response.json()["jobs"]:
            location = post["location"]["name"]
            if not india.search(location):
                continue
            url = urlparse(post["absolute_url"])
            if url.scheme != "https" or not url.hostname:
                continue
            title = post["title"]
            tags = re.findall(r"\b(?:design|engineering|sales|product|software|data|finance|support|marketing|security|operations|analytics|internship|research|platform|manager|developer|cloud|frontend|backend|AI|ML)\b", title, re.I)
            result.append(dict(title=title, company_name=boards[board], location=location,
                               url=url.geturl(), tags=list(dict.fromkeys(tag.title() for tag in tags)),
                               remote=bool(re.search(r"\bremote\b",location,re.I)), job_types=[],
                               created_at=int(datetime.fromisoformat(post["updated_at"]).timestamp())))
        return result
    except (requests.RequestException,ValueError,TypeError,KeyError):
        return []


@router.get("/listings")
def listings():
    global _cache, _expires
    with _lock:
        if _cache and time.monotonic() < _expires:
            return _cache
        with ThreadPoolExecutor(max_workers=4) as pool:
            jobs = {j["url"]:j for batch in pool.map(read_board, boards) for j in batch}
        if not jobs:
            if _cache:
                return {**_cache, "stale":True}
            raise HTTPException(503,"Indian job boards are temporarily unavailable.")
        _cache = dict(jobs=sorted(jobs.values(),key=lambda j:j["created_at"],reverse=True),
                      fetched=datetime.now(timezone.utc).isoformat(),stale=False)
        _expires = time.monotonic()+900
        return _cache
