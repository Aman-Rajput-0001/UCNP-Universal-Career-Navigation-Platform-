"""One private, dedicated Google Sheet. Rows are keyed by account and record.
Each worker serializes its own updates. Row values are read fresh on every lookup.
"""
import re
import os
import json
import time
import hashlib
import threading
from types import SimpleNamespace
from pathlib import Path
from functools import lru_cache
from urllib.parse import quote
from cryptography.fernet import Fernet, InvalidToken
from dotenv import load_dotenv
from fastapi import HTTPException, Request
from google.oauth2.service_account import Credentials
from google.auth.transport.requests import AuthorizedSession

ROOT = Path(__file__).resolve().parents[1]
load_dotenv(ROOT/'.env')
load_dotenv(ROOT.parent/'.env')
lock = threading.RLock()
cloud = os.getenv("VERCEL") == "1"
preview = not cloud and os.getenv('UCNP_PREVIEW') == '1'
memory = {}
sessions = {}
COOKIE = "ucnp_session"


@lru_cache
def connection():
    scopes=['https://www.googleapis.com/auth/spreadsheets']
    if cloud:
        credentials = Credentials.from_service_account_info(
            json.loads(os.environ['UCNP_SHEETS_JSON']), scopes=scopes)
    else:
        credentials = Credentials.from_service_account_file(
            str(ROOT/os.environ['GOOGLE_APPLICATION_CREDENTIALS']), scopes=scopes)
    return AuthorizedSession(credentials), Fernet(os.environ['UCNP_DATA_KEY'].encode())


def call(method, area, **kwargs):
    http, _ = connection()
    path = quote("'UCNP'!"+area,safe='')
    url = 'https://sheets.googleapis.com/v4/spreadsheets/'+os.environ['GOOGLE_SHEET_ID']+'/values/'+path
    for delay in (0, 2, 5, 10):
        if delay:
            time.sleep(delay)
        res = http.request(method,url,timeout=18,**kwargs)
        if res.status_code != 429:
            break
    if res.status_code == 429:
        raise HTTPException(429,'Google Sheets is busy. Retry in a minute.')
    res.raise_for_status()
    return res.json()


# Only cache the positions of rows. Never cache a session or decrypted data.
positions = {}


def record(category, owner, name, value=None, create=False):
    key = hashlib.sha256(json.dumps([category,owner,name]).encode()).hexdigest()
    with lock:
        if preview:
            if create and key in memory:
                raise HTTPException(409,'Email already registered.')
            if value is not None:
                memory[key]=json.dumps(value,default=str)
            return json.loads(memory[key]) if key in memory else None
        try:
            _, cipher = connection()
            idx = positions.get(key) if value is None else None
            if not idx:
                keys = call('GET','A:A').get('values',[])
                positions.clear()
                for i, row in enumerate(keys,1):
                    if row:
                        positions.setdefault(row[0],i)
                idx=positions.get(key)
            if idx and create:
                raise HTTPException(409,'Email already registered.')
            if value is None:
                if not idx:
                    return None
                rows=call('GET',f'A{idx}:Z{idx}').get('values',[])
                if not rows or rows[0][0]!=key:
                    positions.pop(key,None)
                    return record(category,owner,name)
                row=rows[0]
                obj=json.loads(cipher.decrypt(''.join(row[3:]).encode()))
                if obj['key']!=key:
                    raise ValueError('Wrong record')
                return obj['value']
            blob=cipher.encrypt(json.dumps(dict(key=key,value=value),default=str).encode()).decode()
            parts=[blob[i:i+40000] for i in range(0,len(blob),40000)]
            if len(parts)>23:
                raise HTTPException(413,'Workflow too large. Remove unused nodes before saving.')
            values=[key,category,time.strftime('%Y-%m-%d %H:%M:%S UTC',time.gmtime()),*parts]
            body={'values':[values+['']*(26-len(values))]}
            if idx:
                call('PUT',f'A{idx}:Z{idx}',params={'valueInputOption':'RAW'},json=body)
            else:
                http,_=connection()
                url='https://sheets.googleapis.com/v4/spreadsheets/'+os.environ['GOOGLE_SHEET_ID']+'/values/UCNP!A:Z:append'
                r=http.post(url,json=body,params={'valueInputOption':'RAW','insertDataOption':'INSERT_ROWS'},timeout=18)
                r.raise_for_status()
                area=r.json()['updates']['updatedRange']
                match=re.search(r'!A([0-9]+)',area)
                if match:
                    positions[key]=int(match.group(1))
            return value
        except HTTPException:
            raise
        except Exception as exc:
            raise HTTPException(503,'Private Google Sheet unavailable. Please retry.') from exc


class Session:
    def __init__(self, owner):
        self.owner=owner

    def get(self, category, name):
        return record(category,self.owner,name)

    def put(self,category,name,value):
        return record(category,self.owner,name,value)

    def profile(self,profile_id):
        item=self.get('Profile',profile_id)
        return SimpleNamespace(**item) if item else None


def session_key(request):
    return hashlib.sha256(request.cookies.get(COOKIE,'').encode()).hexdigest()


def cloud_session(request, revoke=False):
    token=request.cookies.get(COOKIE,'')
    if not token or len(token)>1024:
        return None
    try:
        payload=json.loads(connection()[1].decrypt(token.encode(),ttl=43200))
    except (InvalidToken,ValueError):
        return None
    if payload.get('type')!='ucnp-session':
        return None
    key=session_key(request)
    user=record('Session',payload['id'],key)
    if user and revoke:
        record('Session',payload['id'],key,{'until':0})
    return user


def get_db(request:Request):
    key=session_key(request)
    user=cloud_session(request) if cloud else sessions.get(key)
    if not user or user['until']<=time.time():
        sessions.pop(key,None)
        raise HTTPException(401,'Sign in to continue.')
    account=request.headers.get('x-ucnp-account')
    if account and account != user['id']:
        raise HTTPException(401,'Your signed-in account changed. Please reload.')
    request.state.user=user
    return Session(user['id'])

