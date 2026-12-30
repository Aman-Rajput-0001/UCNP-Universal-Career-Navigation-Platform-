"""Local desktop launcher. Keep this terminal open while using the app."""
import os
import re
import json
import shutil
import socket
import subprocess
import sys
import time
from pathlib import Path
from urllib.request import urlopen
from dotenv import dotenv_values

ROOT = Path(__file__).resolve().parent
URL = "http://127.0.0.1:5173"


def ready():
    try:
        with urlopen(URL + "/api/health", timeout=2) as r:
            data = json.load(r)
            return data.get("service") == "UCNP" and data.get("storage") == "Google Sheets"
    except (OSError, ValueError):
        return False


def main():
    config = dotenv_values(ROOT / "backend/.env")
    sheet = config.get("GOOGLE_SHEET_ID", "")
    if not re.fullmatch(r"[\w-]+", sheet) or not config.get("UCNP_DATA_KEY"):
        sys.exit("Private Sheet settings missing. Restore backend/.env from your secure backup.")
    chrome = shutil.which("chrome.exe")
    for loc in ("ProgramFiles", "ProgramFiles(x86)", "LOCALAPPDATA"):
        path = Path(os.environ.get(loc, "")) / "Google/Chrome/Application/chrome.exe"
        if path.is_file():
            chrome = str(path)
            break
    if not chrome:
        sys.exit("Google Chrome was not found.")
    child = None
    if not ready():
        with socket.socket() as sock:
            if sock.connect_ex(("127.0.0.1",5173)) == 0:
                sys.exit("Port 5173 is occupied. Close the older server and try again.")
        print("Connecting UCNP to the private Google Sheet...")
        env = os.environ.copy()
        env.pop("UCNP_PREVIEW",None)
        env.update({k:v for k,v in config.items() if v is not None})
        child = subprocess.Popen([sys.executable, "-m", "uvicorn", "backend.app.main:app",
                                  "--host", "127.0.0.1", "--port", "5173", "--no-access-log"],
                                 cwd=ROOT, env=env)
        for _ in range(70):
            if child.poll() is not None:
                sys.exit("UCNP startup failed. Check network, credentials and Google Sheets access.")
            if ready():
                break
            time.sleep(.6)
        else:
            child.terminate()
            sys.exit("UCNP could not start in time.")
    print("Ready at", URL)
    subprocess.Popen([chrome, "--new-window", URL, "https://docs.google.com/spreadsheets/d/"+sheet+"/edit"])
    if child:
        print("Keep this window open. Press Ctrl+C to stop UCNP.")
        try:
            sys.exit(child.wait())
        except KeyboardInterrupt:
            if child.poll() is None:
                child.terminate()


if __name__ == "__main__":
    main()
