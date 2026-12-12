# ICE Website & Management System

Website, online giving and management system for the International Center of Evangelism (Jos).
FastAPI + SQLAlchemy (SQLite or MySQL) with a plain HTML/CSS/JS front end.

## Pages
- `/site/`   public website: Home, About, Ministries, Events (with registration), Gallery, Give, Contact
- `/admin/`  staff portal: Dashboard, Online Gifts, Donations, Donors, Members, Staff, Events, Registrations, Gallery, Messages, Reports and Backup, Users
- `/docs`    API documentation

## Run
```bash
python3 -m venv env && source env/bin/activate
pip install -r requirements.txt
cp .env.example .env      # then edit it (SECRET_KEY is required)
uvicorn app.main:app --reload
```
Tables are created on startup, and columns added to a model later are added automatically.
First admin: open `/admin/`; the page offers to create the first account (works once).

## Online giving (bank transfer)
1. Visitor fills the Give form and gets the account details plus a reference.
2. Visitor transfers, optionally uploads a receipt photo, and taps "I have sent the money" (gift is `submitted`).
3. A staff member checks the bank, opens Admin > Online Gifts and presses Confirm. Only then is a Donor and a Donation recorded.
Set `BANK_NAME`, `BANK_ACCOUNT_NUMBER`, `BANK_ACCOUNT_NAME` in `.env`. Receipt and media uploads need the Cloudinary keys.

## Before going live
- Strong `SECRET_KEY`, HTTPS, `.env` out of git, a hosted database (Render's disk is wiped on deploy).
- Start uvicorn with `--proxy-headers` behind a proxy so rate limiting sees real visitor addresses.
- Download a backup from Admin > Reports regularly.
