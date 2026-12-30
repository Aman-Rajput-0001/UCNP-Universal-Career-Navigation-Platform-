import json
import hashlib
import hmac
import secrets
import re
import time
from uuid import uuid4
from fastapi import APIRouter,Depends,HTTPException,Request,Response
from pydantic import BaseModel,Field
from app.database import get_db,record,Session,COOKIE,sessions,session_key,lock,cloud,connection,cloud_session

router=APIRouter()
attempts={}


class Credentials(BaseModel):
    email:str=Field(min_length=5,max_length=254)
    password:str=Field(min_length=12,max_length=128)
    name:str=Field(default='',max_length=80)


def derive(password,salt):
    return hashlib.scrypt(password.encode(),salt=bytes.fromhex(salt),n=2**17,r=8,p=1,maxmem=256*1024*1024).hex()


def check(request, data):
    email=data.email.strip().lower()
    if not re.fullmatch(r'[^@\s]+@[^@\s]+\.[^@\s]+',email):
        raise HTTPException(422,'Enter a valid email address.')
    with lock:
        now=time.time()
        for key in (request.client.host,email):
            attempts[key]=[t for t in attempts.get(key,[]) if now-t<300]
            if len(attempts[key]) >= (35 if key==request.client.host else 8):
                raise HTTPException(429,'Try again in five minutes.')
            attempts[key].append(now)
    return email


def start(request,response,user):
    now=time.time()
    token=secrets.token_urlsafe(32)
    public={k:user[k] for k in ['name','email','id']}
    if cloud:
        payload=json.dumps(dict(type='ucnp-session',id=user['id'],nonce=token))
        token=connection()[1].encrypt(payload.encode()).decode()
        record('Session',user['id'],hashlib.sha256(token.encode()).hexdigest(),{**public,'until':now+43200})
    else:
        with lock:
            for key in list(sessions):
                if sessions[key]['until']<=now:
                    sessions.pop(key,None)
            sessions.pop(session_key(request),None)
            sessions[hashlib.sha256(token.encode()).hexdigest()]={**public,'until':now+43200}
    response.set_cookie(COOKIE,token,httponly=True,samesite='strict',secure=cloud or request.url.scheme=='https',max_age=43200)
    return public


@router.post('/auth/signup',status_code=201)
def signup(data:Credentials, request:Request,response:Response):
    email=check(request,data)
    if not data.name.strip() or not data.password.strip():
        raise HTTPException(422,'Enter a name and password.')
    salt=secrets.token_hex(16)
    user=dict(id=str(uuid4()),email=email,name=data.name.strip(),salt=salt,passwordHash=derive(data.password,salt))
    record('Account','users',email,user,create=True)
    return start(request,response,user)


@router.post('/auth/login')
def login(data:Credentials,request:Request,response:Response):
    email=check(request,data)
    user=record('Account','users',email)
    digest=derive(data.password,user['salt'] if user else secrets.token_hex(16))
    if not user or not hmac.compare_digest(digest,user['passwordHash']):
        raise HTTPException(401,'Incorrect email or password.')
    return start(request,response,user)


@router.post('/auth/logout')
def logout(request:Request,response:Response):
    if cloud:
        cloud_session(request,revoke=True)
    else:
        sessions.pop(session_key(request),None)
    response.delete_cookie(COOKIE)
    return {'ok':True}


@router.get('/auth/me')
def me(request:Request,db:Session=Depends(get_db)):
    return {k:request.state.user[k] for k in ['name','email','id']}


@router.get('/workflow')
def load(db:Session=Depends(get_db)):
    return db.get('Workflow','current')


@router.put('/workflow')
def save(payload:dict,db:Session=Depends(get_db)):
    if not all(isinstance(payload.get(k),list) for k in ('nodes','edges')):
        raise HTTPException(422,'Invalid workflow.')
    db.put('Workflow','current',payload)
    return {'ok':True}
