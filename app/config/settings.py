import os
from dotenv import load_dotenv

load_dotenv()

BASE_DIR = os.path.dirname(os.path.dirname(__file__))
STATIC_DIR = os.path.join(BASE_DIR, 'static')

SITE_URL = os.getenv('SITE_URL', 'http://127.0.0.1:8000').rstrip('/')

# Account that donors transfer to (shown on the Give page). Change these in .env, not in code.
BANK_NAME = os.getenv('BANK_NAME', 'Access Bank')
BANK_ACCOUNT_NUMBER = os.getenv('BANK_ACCOUNT_NUMBER', '0021722684')
BANK_ACCOUNT_NAME = os.getenv('BANK_ACCOUNT_NAME', 'International Center of Evangelism')
