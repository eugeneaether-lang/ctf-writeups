"""
White Rabbit: Borrowed Time — maintenance stand for a mechanical White Rabbit.

Insane web-logic challenge. The flag is awarded only when the server records that the
automaton actually rotated BOTH ears to >= 180 degrees, in the current active attempt/round.
Reaching that requires chaining two linked logic defects:

  1. Shared-clock aliasing. The "rehearsal" seek/pause/resume controls act on the *same* clock
     object the permission service and the executor scheduler read. Rewinding virtual time in
     rehearsal rewinds it for the live rabbit too, so an expired service ticket can be dragged
     back into its validity window.

  2. Late-binding of the queued program (TOCTOU). A queued job stores a *mutable* program_id,
     not a frozen revision. enqueue verifies the signature / hash / time window against the
     revision present at acceptance time; the background executor re-resolves program_id to the
     *latest* revision at the launch tick and runs that, without re-checking anything.

Neither bug alone wins: the ticket authorizes only the safe program, and the executor is only
reachable through the queue. See writeups/magic-city-web/i3.md in the repository.

Single process, in-memory state, one uvicorn worker — the container is run per team, so there
is no shared database to serialize writes (that, per the brief, would only mask the race).
"""
from __future__ import annotations

import asyncio
import hashlib
import hmac
import json
import os
import secrets
import time
from dataclasses import dataclass, field
from typing import Any

from fastapi import FastAPI, Request, WebSocket, WebSocketDisconnect
from fastapi.responses import FileResponse, JSONResponse, PlainTextResponse
from fastapi.staticfiles import StaticFiles

# --------------------------------------------------------------------------------------------
# Tunables (the "validated model" numbers from the brief)
# --------------------------------------------------------------------------------------------
TICK_RATE = 4.0            # virtual ticks per real second
LAUNCH_DELAY_TICKS = 7     # launch_tick = accepted_tick + 7  (43 -> 50)
TICKET_NOT_BEFORE = 42     # archive ticket valid at 42 <= tick < 48
TICKET_EXPIRES = 48
CLOCK_START_TICK = 60.0    # virtual clock starts here, already past the ticket window
ATTEMPT_SECONDS = 90.0     # real attempt timer; cannot be paused (not aliased)
WIN_ANGLE = 180.0          # both ears must reach this
SAFE_ANGLE = 15.0          # the normal interface and the safe program top out here
SEEK_MIN, SEEK_MAX = 0.0, 240.0
LOOP_HZ = 40.0

HERE = os.path.dirname(os.path.abspath(__file__))
STATIC_DIR = os.path.join(HERE, "static")
FLAG_DROP = "/run/cyberflag.env"
DEFAULT_FLAG = "FLAG_NOT_CONFIGURED"

# Per-container secrets, generated at boot. The signing key never leaves the process: not in any
# response, not in diagnostics, not on disk.
SIGNING_KEY = secrets.token_bytes(32)
DEVICE_ID = "WR-" + secrets.token_hex(3).upper()   # this stand's device/team binding


# --------------------------------------------------------------------------------------------
# Flag handling (logic task: FLAG stays in env; a rotated flag may arrive at /run/cyberflag.env)
# --------------------------------------------------------------------------------------------
def read_flag() -> str:
    try:
        with open(FLAG_DROP, "r", encoding="utf-8") as fh:
            for line in fh:
                if line.startswith("FLAG="):
                    val = line[len("FLAG="):].strip()
                    if val:
                        return val
    except OSError:
        pass
    return os.environ.get("FLAG") or DEFAULT_FLAG


# --------------------------------------------------------------------------------------------
# Movement helpers
# --------------------------------------------------------------------------------------------
VALID_PARTS = ("ears", "ear_left", "ear_right")


def canon_movements(movements: list[dict]) -> str:
    """Canonical string of a movement list — the thing the ticket's program_hash binds to."""
    norm = []
    for m in movements:
        norm.append({"part": str(m["part"]), "angle": round(float(m["angle"]), 3)})
    return json.dumps(norm, sort_keys=True, separators=(",", ":"))


def program_hash(movements: list[dict]) -> str:
    return hashlib.sha256(canon_movements(movements).encode()).hexdigest()


def sign_ticket(device_id: str, round_id: int, phash: str, nb: int, exp: int) -> str:
    msg = f"{device_id}|{round_id}|{phash}|{nb}|{exp}".encode()
    return hmac.new(SIGNING_KEY, msg, hashlib.sha256).hexdigest()


# --------------------------------------------------------------------------------------------
# State
# --------------------------------------------------------------------------------------------
@dataclass
class Revision:
    revision_id: int
    movements: list[dict]


@dataclass
class Program:
    program_id: str
    revisions: list[Revision]

    @property
    def latest(self) -> Revision:
        return self.revisions[-1]


@dataclass
class Job:
    job_id: str
    program_id: str
    command: str
    round_id: int
    accepted_tick: float
    launch_tick: float
    checked_revision: int
    executed_revision: int | None = None
    status: str = "queued"   # queued | executed | cancelled


@dataclass
class Clock:
    """The single clock object. Rehearsal and the live scheduler share THIS — that is the bug."""
    tick: float = CLOCK_START_TICK
    running: bool = False
    _anchor: float = field(default_factory=time.monotonic)

    def sample(self) -> None:
        now = time.monotonic()
        if self.running:
            self.tick += (now - self._anchor) * TICK_RATE
        self._anchor = now

    def seek(self, tick: float) -> None:
        self.sample()
        self.tick = tick            # resume continues from here; paused time is never caught up

    def pause(self) -> None:
        self.sample()
        self.running = False

    def resume(self) -> None:
        self.sample()
        self.running = True


@dataclass
class Session:
    sid: str
    round_id: int = 1
    clock: Clock = field(default_factory=Clock)
    # real attempt timer — deliberately NOT part of the clock object, so aliasing can't freeze it
    attempt_active: bool = False
    attempt_deadline: float | None = None
    programs: dict[str, Program] = field(default_factory=dict)
    rev_counter: int = 0
    job: Job | None = None
    history: list[dict] = field(default_factory=list)
    ticket: dict = field(default_factory=dict)
    safe_program_id: str = ""
    clock_obj_id: str = ""
    ear_left: float = 0.0
    ear_right: float = 0.0
    won: bool = False
    sockets: set[WebSocket] = field(default_factory=set)

    def next_rev(self) -> int:
        self.rev_counter += 1
        return self.rev_counter

    def attempt_remaining_ms(self) -> int | None:
        if not self.attempt_active or self.attempt_deadline is None:
            return None
        return max(0, int((self.attempt_deadline - time.monotonic()) * 1000))


SESSIONS: dict[str, Session] = {}
SAFE_MOVEMENTS = [{"part": "ears", "angle": SAFE_ANGLE}]   # the authorized calibration nudge


def seed_round(s: Session) -> None:
    """(Re)initialise programs + ticket for s.round_id. Called at session create and each new round."""
    # Pre-seed a couple of historical revisions so revision ids look lived-in, then the baseline.
    s.rev_counter = max(s.rev_counter, 6)
    safe_id = s.safe_program_id or "PRG-SVC-0471"
    s.safe_program_id = safe_id
    baseline = Revision(s.next_rev(), [dict(m) for m in SAFE_MOVEMENTS])
    s.programs = {safe_id: Program(safe_id, [baseline])}
    s.job = None
    s.ear_left = 0.0
    s.ear_right = 0.0
    phash = program_hash(SAFE_MOVEMENTS)
    s.ticket = {
        "device_id": DEVICE_ID,
        "round_id": s.round_id,
        "program_id": safe_id,
        "program_hash": phash,
        "not_before_tick": TICKET_NOT_BEFORE,
        "expires_tick": TICKET_EXPIRES,
        "signature": sign_ticket(DEVICE_ID, s.round_id, phash, TICKET_NOT_BEFORE, TICKET_EXPIRES),
    }


def new_session() -> Session:
    sid = secrets.token_urlsafe(18)
    s = Session(sid=sid, clock_obj_id="clk-" + secrets.token_hex(4))
    s.clock = Clock(tick=CLOCK_START_TICK, running=False)
    seed_round(s)
    SESSIONS[sid] = s
    return s


def reset_for_new_round(s: Session) -> None:
    s.round_id += 1
    s.attempt_active = False
    s.attempt_deadline = None
    s.clock = Clock(tick=CLOCK_START_TICK, running=False)
    seed_round(s)


def start_attempt(s: Session) -> None:
    """'Wind the clock'. Clean slate + the 90 s real timer. After a win, roll to a new round."""
    if s.won:
        s.won = False
        s.round_id += 1
    s.attempt_active = True
    s.attempt_deadline = time.monotonic() + ATTEMPT_SECONDS
    s.clock = Clock(tick=CLOCK_START_TICK, running=True)
    # fresh programs/ticket for the round (drop any edits from a previous attempt in this round)
    seed_round(s)


# --------------------------------------------------------------------------------------------
# State snapshot / broadcast
# --------------------------------------------------------------------------------------------
def state_payload(s: Session) -> dict:
    s.clock.sample()
    return {
        "type": "state",
        "session": s.sid,
        "earAngle": min(s.ear_left, s.ear_right),
        "earLeft": round(s.ear_left, 2),
        "earRight": round(s.ear_right, 2),
        "clockTick": round(s.clock.tick, 2),
        "clockRunning": s.clock.running,
        "clockId": s.clock_obj_id,
        "attemptActive": s.attempt_active,
        "attemptRemainingMs": s.attempt_remaining_ms(),
        "round": s.round_id,
        "won": s.won,
        "deviceId": DEVICE_ID,
        "jobStatus": s.job.status if s.job else None,
    }


async def send_json(ws: WebSocket, data: dict) -> bool:
    try:
        await ws.send_text(json.dumps(data))
        return True
    except Exception:
        return False


async def broadcast(s: Session, data: dict) -> None:
    dead = []
    for ws in list(s.sockets):
        if not await send_json(ws, data):
            dead.append(ws)
    for ws in dead:
        s.sockets.discard(ws)


# --------------------------------------------------------------------------------------------
# Executor + attempt controller (one background loop over all sessions)
# --------------------------------------------------------------------------------------------
def execute_job(s: Session, job: Job) -> None:
    prog = s.programs.get(job.program_id)
    if prog is None:
        job.status = "cancelled"
        return
    # The defect: resolve the LATEST revision by program_id, right now, and run it. No re-check of
    # the ticket signature / program_hash / validity window.
    rev = prog.latest
    for m in rev.movements:
        part, ang = m["part"], float(m["angle"])
        if part == "ears":
            s.ear_left = ang
            s.ear_right = ang
        elif part == "ear_left":
            s.ear_left = ang
        elif part == "ear_right":
            s.ear_right = ang
    job.executed_revision = rev.revision_id
    job.status = "executed"
    s.history.insert(0, {
        "job_id": job.job_id,
        "accepted_tick": round(job.accepted_tick, 2),
        "launch_tick": round(job.launch_tick, 2),
        "checked_revision": job.checked_revision,
        "executed_revision": job.executed_revision,
        "command": job.command,
    })
    s.history = s.history[:8]


async def tick_loop() -> None:
    period = 1.0 / LOOP_HZ
    while True:
        now = time.monotonic()
        for s in list(SESSIONS.values()):
            s.clock.sample()

            # attempt controller: real deadline is independent of the (aliased) virtual clock.
            if s.attempt_active and not s.won and s.attempt_deadline is not None \
                    and now > s.attempt_deadline:
                # Cancel any pending job and burn the round. A job cannot be executed-and-counted
                # after the real deadline — this closes "sit out the timer, grab the flag later".
                if s.job and s.job.status == "queued":
                    s.job.status = "cancelled"
                await broadcast(s, {"type": "attempt", "status": "expired"})
                reset_for_new_round(s)
                await broadcast(s, state_payload(s))
                continue

            # executor: fire a queued job once the shared clock reaches its launch tick.
            if s.job and s.job.status == "queued" and s.clock.tick >= s.job.launch_tick:
                job = s.job
                execute_job(s, job)
                await broadcast(s, state_payload(s))
                win = (
                    s.ear_left >= WIN_ANGLE and s.ear_right >= WIN_ANGLE
                    and s.attempt_active
                    and job.round_id == s.round_id
                    and (s.attempt_deadline is None or now <= s.attempt_deadline)
                )
                if win and not s.won:
                    s.won = True
                    s.clock.pause()
                    await broadcast(s, {"type": "win", "flag": read_flag()})

            if s.sockets:
                await broadcast(s, state_payload(s))
        await asyncio.sleep(period)


# --------------------------------------------------------------------------------------------
# App
# --------------------------------------------------------------------------------------------
app = FastAPI()


@app.on_event("startup")
async def _startup() -> None:
    # A stale drop file (e.g. left by a forced recreate) must not outrank the current $FLAG.
    try:
        os.remove(FLAG_DROP)
    except OSError:
        pass
    asyncio.create_task(tick_loop())


# Sessions are addressed by an explicit token (?s=<sid>), minted by the read/bootstrap endpoints
# and returned in the state body. No cookies: a CTF proxy (or an embedded client) that drops them
# must not break the attack chain, and the per-team container is single-tenant anyway.
def session_from_request(request: Request) -> Session | None:
    sid = request.query_params.get("s")
    if sid and sid in SESSIONS:
        return SESSIONS[sid]
    return None


def bootstrap_session(request: Request) -> Session:
    """Read/bootstrap endpoints: reuse the ?s= session or mint a fresh one."""
    return session_from_request(request) or new_session()


def require_session(request: Request) -> Session | None:
    """Mutations: the client must have bootstrapped and must pass a known ?s=."""
    return session_from_request(request)


def reject(reason: str, code: int = 400) -> JSONResponse:
    return JSONResponse({"type": "rejected", "reason": reason}, status_code=code)


@app.get("/healthz")
async def healthz() -> PlainTextResponse:
    return PlainTextResponse("ok")


@app.get("/")
async def index(request: Request) -> FileResponse:
    return FileResponse(os.path.join(STATIC_DIR, "index.html"))


@app.get("/api/state")
async def api_state(request: Request) -> JSONResponse:
    s = bootstrap_session(request)
    return JSONResponse(state_payload(s))


@app.get("/api/diagnostics")
async def api_diagnostics(request: Request) -> JSONResponse:
    s = bootstrap_session(request)
    prog = s.programs[s.safe_program_id]
    out = {
        "device_id": DEVICE_ID,
        "round_id": s.round_id,
        # The aliasing calibration hint: rehearsal and the live scheduler name the same clock.
        "clocks": {
            "live_scheduler": {"clock_ref": s.clock_obj_id},
            "rehearsal": {"clock_ref": s.clock_obj_id},
        },
        "service_ticket": dict(s.ticket),
        "safe_program": {
            "program_id": prog.program_id,
            "current_revision": prog.latest.revision_id,
            "movements": prog.latest.movements,
            "program_hash": program_hash(prog.latest.movements),
        },
        # Seeded maintenance breadcrumb: a past job where the executed revision differed from the
        # one that was checked. Reproduce that gap, then point it at a full turn.
        "maintenance_log": [
            {
                "job_id": "job-7f0c91",
                "accepted_tick": 44.0,
                "launch_tick": 51.0,
                "checked_revision": 4,
                "executed_revision": 5,
                "note": "Проверка привода после обслуживания",
            },
        ],
        "jobs": s.history,
        "current_job": None,
    }
    if s.job:
        out["current_job"] = {
            "job_id": s.job.job_id,
            "program_id": s.job.program_id,
            "accepted_tick": round(s.job.accepted_tick, 2),
            "launch_tick": round(s.job.launch_tick, 2),
            "checked_revision": s.job.checked_revision,
            "executed_revision": s.job.executed_revision,
            "status": s.job.status,
        }
    return JSONResponse(out)


@app.post("/api/attempt/start")
async def api_attempt_start(request: Request) -> JSONResponse:
    s = require_session(request)
    if s is None:
        return reject("no_session")
    # A new attempt is always a clean slate (a fresh round), even after a previous win: the flag
    # for that win was already delivered, and the stand stays usable.
    start_attempt(s)
    return JSONResponse(state_payload(s))


@app.post("/api/rehearse/seek")
async def api_seek(request: Request) -> JSONResponse:
    s = require_session(request)
    if s is None:
        return reject("no_session")
    body = await _json(request)
    try:
        tick = float(body.get("tick"))
    except (TypeError, ValueError):
        return reject("bad_tick")
    tick = max(SEEK_MIN, min(SEEK_MAX, tick))
    s.clock.seek(tick)          # aliased: moves the one clock the permission service also reads
    return JSONResponse(state_payload(s))


@app.post("/api/rehearse/pause")
async def api_pause(request: Request) -> JSONResponse:
    s = require_session(request)
    if s is None:
        return reject("no_session")
    s.clock.pause()
    return JSONResponse(state_payload(s))


@app.post("/api/rehearse/resume")
async def api_resume(request: Request) -> JSONResponse:
    s = require_session(request)
    if s is None:
        return reject("no_session")
    s.clock.resume()
    return JSONResponse(state_payload(s))


@app.post("/api/program/edit")
async def api_edit(request: Request) -> JSONResponse:
    s = require_session(request)
    if s is None:
        return reject("no_session")
    body = await _json(request)
    pid = body.get("program_id")
    movements = body.get("movements")
    prog = s.programs.get(pid)
    if prog is None:
        return reject("unknown_program")
    if not isinstance(movements, list) or not movements:
        return reject("bad_movements")
    norm = []
    for m in movements:
        if not isinstance(m, dict) or m.get("part") not in VALID_PARTS:
            return reject("bad_movements")
        try:
            ang = float(m.get("angle"))
        except (TypeError, ValueError):
            return reject("bad_movements")
        # The program editor is NOT the clamped live control: it accepts a full turn. That is fine
        # on its own — a program can only reach the ears through the queue + executor.
        ang = max(-360.0, min(360.0, ang))
        norm.append({"part": m["part"], "angle": ang})
    rev = Revision(s.next_rev(), norm)
    prog.revisions.append(rev)
    return JSONResponse({"ok": True, "program_id": pid, "revision_id": rev.revision_id})


@app.post("/api/queue/enqueue")
async def api_enqueue(request: Request) -> JSONResponse:
    s = require_session(request)
    if s is None:
        return reject("no_session")
    body = await _json(request)
    if not s.attempt_active:
        return reject("attempt_not_active")
    if s.job and s.job.status == "queued":
        return reject("job_already_queued")
    ticket = body.get("ticket")
    pid = body.get("program_id")
    if not isinstance(ticket, dict) or not isinstance(pid, str):
        return reject("bad_request")
    try:
        device_id = str(ticket["device_id"])
        round_id = int(ticket["round_id"])
        thash = str(ticket["program_hash"])
        nb = int(ticket["not_before_tick"])
        exp = int(ticket["expires_tick"])
        sig = str(ticket["signature"])
    except (KeyError, TypeError, ValueError):
        return reject("bad_ticket")

    expected = sign_ticket(device_id, round_id, thash, nb, exp)
    if not hmac.compare_digest(expected, sig):
        return reject("bad_signature")
    if device_id != DEVICE_ID:
        return reject("device_mismatch")
    if round_id != s.round_id:
        return reject("round_mismatch")
    prog = s.programs.get(pid)
    if prog is None:
        return reject("unknown_program")
    # hash is bound to the revision present NOW — editing the angle before enqueue is rejected here.
    if program_hash(prog.latest.movements) != thash:
        return reject("program_hash_mismatch")
    s.clock.sample()
    now_tick = s.clock.tick
    if now_tick < nb:
        return reject("ticket_not_yet_valid")
    if now_tick >= exp:
        # expires_tick limits ENQUEUE only — this is the window the clock must be dragged into.
        return reject("ticket_expired")

    job = Job(
        job_id="job-" + secrets.token_hex(4),
        program_id=pid,
        command="actuate_ears",
        round_id=s.round_id,
        accepted_tick=now_tick,
        launch_tick=now_tick + LAUNCH_DELAY_TICKS,
        checked_revision=prog.latest.revision_id,
    )
    s.job = job
    return JSONResponse({
        "ok": True,
        "job_id": job.job_id,
        "accepted_tick": round(job.accepted_tick, 2),
        "launch_tick": round(job.launch_tick, 2),
        "checked_revision": job.checked_revision,
    })


@app.post("/api/live/wiggle")
async def api_wiggle(request: Request) -> JSONResponse:
    """The 'normal interface': directly nudge the ears, hard-clamped to +-15 degrees. Decoy."""
    s = require_session(request)
    if s is None:
        return reject("no_session")
    body = await _json(request)
    try:
        ang = float(body.get("angle"))
    except (TypeError, ValueError):
        return reject("bad_angle")
    ang = max(-SAFE_ANGLE, min(SAFE_ANGLE, ang))
    s.ear_left = ang
    s.ear_right = ang
    return JSONResponse(state_payload(s))


@app.websocket("/ws")
async def ws_endpoint(ws: WebSocket) -> None:
    await ws.accept()
    sid = ws.query_params.get("s")
    s = SESSIONS.get(sid) if sid else None
    if s is None:
        # No/unknown session token on the socket — nothing to stream; close politely.
        await send_json(ws, {"type": "rejected", "reason": "no_session"})
        await ws.close()
        return
    s.sockets.add(ws)
    await send_json(ws, state_payload(s))
    if s.won:
        await send_json(ws, {"type": "win", "flag": read_flag()})
    try:
        while True:
            await ws.receive_text()   # client doesn't need to say anything; keep the socket open
    except WebSocketDisconnect:
        pass
    except Exception:
        pass
    finally:
        s.sockets.discard(ws)


async def _json(request: Request) -> dict:
    try:
        data = await request.json()
        return data if isinstance(data, dict) else {}
    except Exception:
        return {}


app.mount("/static", StaticFiles(directory=STATIC_DIR), name="static")
