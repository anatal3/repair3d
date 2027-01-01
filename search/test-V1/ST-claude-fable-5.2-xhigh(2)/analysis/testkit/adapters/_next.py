"""Start a Next.js production server of a PostgreSQL-backed implementation inside the namespace."""
import os, subprocess, sys
from _http import spawn
def start_next(impl, db, port, work, kit):
    relay = subprocess.Popen([sys.executable, os.path.join(kit, "pgrelay.py"), "netns"])
    env = {"DATABASE_URL": f"postgresql://postgres:postgres@127.0.0.1:5432/{db}", "NEXT_TELEMETRY_DISABLED": "1", "NODE_ENV": "production", "PORT": str(port)}
    p = spawn(["npx", "next", "start", "-p", str(port)], impl, env, os.path.join(work, "next.log"), port=port, timeout=150)
    return p, relay
