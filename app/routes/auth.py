from typing import List

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy.orm import Session

from ..database import get_db
from ..models.users import User
from ..schemas.auth import UserCreate, UserCreateByAdmin, UserResponse, PasswordChange, Token
from ..auth.jwt import hash_password, verify_password, create_access_token, get_current_user, require_admin
from ..middlewares.rate_limit import login_rate_limit

router = APIRouter(prefix='/auth', tags=['Auth'])


@router.get('/setup-status')
def setup_status(db: Session = Depends(get_db)):
    """Lets the login page show "create the first admin" only when no user exists yet."""
    return {'needs_setup': db.query(User).count() == 0}


@router.post('/register', status_code=status.HTTP_201_CREATED)
def register(data: UserCreate, db: Session = Depends(get_db)):
    """Creates the very first admin. Once any user exists this is closed."""
    if db.query(User).count() > 0:
        raise HTTPException(status_code=403, detail='Setup is already done. Ask an admin to create your account.')
    db.add(User(username=data.username, password=hash_password(data.password), is_admin=True))
    db.commit()
    return {'message': 'Admin created'}


@router.post('/login', response_model=Token, dependencies=[Depends(login_rate_limit)])
def login(form: OAuth2PasswordRequestForm = Depends(), db: Session = Depends(get_db)):
    user = db.query(User).filter(User.username == form.username).first()
    if not user or not verify_password(form.password, user.password):
        raise HTTPException(status_code=401, detail='Incorrect username or password')
    return Token(access_token=create_access_token(user.username))


@router.get('/me', response_model=UserResponse)
def me(user: User = Depends(get_current_user)):
    return user


@router.post('/change-password')
def change_password(data: PasswordChange, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if not verify_password(data.old_password, user.password):
        raise HTTPException(status_code=400, detail='Your current password is not correct')
    user.password = hash_password(data.new_password)
    db.commit()
    return {'message': 'Password changed'}


# ---------- user management (admins only) ----------

@router.get('/users', response_model=List[UserResponse], dependencies=[Depends(require_admin)])
def list_users(db: Session = Depends(get_db)):
    return db.query(User).order_by(User.username).all()


@router.post('/users', response_model=UserResponse, status_code=status.HTTP_201_CREATED,
             dependencies=[Depends(require_admin)])
def create_user(data: UserCreateByAdmin, db: Session = Depends(get_db)):
    if db.query(User).filter(User.username == data.username).first():
        raise HTTPException(status_code=400, detail='Username already exists')
    user = User(username=data.username, password=hash_password(data.password), is_admin=data.is_admin)
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


@router.delete('/users/{user_id}', status_code=status.HTTP_204_NO_CONTENT)
def delete_user(user_id: int, admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail='User not found')
    if user.id == admin.id:
        raise HTTPException(status_code=400, detail='You cannot delete your own account')
    db.delete(user)
    db.commit()
