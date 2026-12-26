"""Live smoke test: login + book creation through the Vite dev proxy."""
import json
import urllib.request

BASE = "http://127.0.0.1:5173/api"


def post(path: str, payload: dict, token: str | None = None) -> dict:
    req = urllib.request.Request(
        f"{BASE}{path}",
        data=json.dumps(payload).encode(),
        headers={"content-type": "application/json"},
    )
    if token:
        req.add_header("authorization", f"Bearer {token}")
    with urllib.request.urlopen(req, timeout=10) as res:
        return json.load(res)


health = json.load(urllib.request.urlopen(f"{BASE}/health", timeout=10))
print("health:", health)

login = post("/auth/login", {"login": "root", "password": "pw-pw-pw-pw"})
token = login["token"]
print("token length:", len(token))

book = post("/books", {"title": "Smoke book"}, token)
print("book:", book["book"]["title"])
