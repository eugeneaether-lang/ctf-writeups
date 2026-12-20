# White Rabbit: Borrowed Time — intended solution

**Class:** business-logic / insecure design (TOCTOU + shared-state aliasing). **Tier:** insane.

The goal is a server-recorded event: the mechanical rabbit **actually actuates both ears to
≥ 180°** during the current, still-live attempt. The flag is then streamed over the WebSocket to
that one session. Everything the client draws is cosmetic — `earAngle` is overwritten from the
authoritative server state every frame, so DevTools tampering is a dead end.

Reaching the win requires chaining **two** linked defects. Neither alone is enough.

## The two bugs

### Bug A — shared-clock aliasing (the heavy half)
There are two independent times:

| Time | Drives | Player control |
|---|---|---|
| **Real attempt timer** (`attemptRemainingMs`) | the 90 s deadline | none — cannot pause or extend |
| **Virtual rabbit clock** (`clockTick`) | the pocket-watch second hand, ticket-validity checks, and the executor's launch schedule | `rehearse/seek`, `rehearse/pause`, `rehearse/resume` |

The "rehearsal" controls and the live scheduler/permission service point at the **same clock
object**. Seeking or pausing virtual time in rehearsal moves it for the permission check and the
executor too. The tell is behavioural: pause rehearsal → the live rabbit's second hand freezes.
The diagnostic export confirms it — `live_scheduler.clock_ref == rehearsal.clock_ref`.

### Bug B — late binding of the queued program (the "aha" half)
A queued job stores a **mutable `program_id`**, not a frozen revision. `enqueue` verifies the
ticket signature, the program hash and the time window against the revision present *at acceptance*
and records that `checked_revision` for diagnostics only. At the launch tick the background
executor **re-resolves `program_id` to the latest revision** and runs that — no re-check of
signature, hash or validity. So editing the program after it is queued changes what actually runs.
The breadcrumb for this is the seeded maintenance log: `checked_revision 4 → executed_revision 5`.

## Reconnaissance
- `GET /api/diagnostics` hands you the signed service ticket
  (`device_id`, `round_id`, `program_hash`, `not_before_tick=42`, `expires_tick=48`, `signature`),
  the **safe program** id + its movements (ears → 15°), the shared `clock_ref`, and the
  maintenance breadcrumb.
- The virtual clock starts at **tick 60** — already past the ticket window `[42, 48)`, so a naive
  `enqueue` is rejected with `ticket_expired`.
- The signing key never appears (not in responses, static assets or diagnostics), so the ticket
  cannot be forged — it must be *re-validated*, by moving time, not reissued.

## Intended path
1. **Start the attempt** (`POST /api/attempt/start`): the 90 s real timer begins; the virtual
   clock runs from tick 60.
2. **Drag time into the window and freeze it** (Bug A):
   `POST /api/rehearse/seek {"tick": 45}` then `POST /api/rehearse/pause`. The clock (shared) now
   reads 45 ∈ `[42, 48)` and holds there; the second hand stops.
3. **Enqueue the safe program** `POST /api/queue/enqueue {ticket, program_id}`. Signature ✓,
   `program_hash` of the current revision ✓, window `42 ≤ 45 < 48` ✓. The job is scheduled for
   `launch_tick = 45 + 7 = 52` (> `expires_tick`, by design — expiry limits enqueue, not
   execution).
4. **Swap the program** (Bug B): `POST /api/program/edit {program_id, movements:[{part:"ears",
   angle:180}]}`. A new revision is created; the job still references the same `program_id`.
5. **Resume** `POST /api/rehearse/resume`. The clock crawls 45 → 52 (≈1.75 s at 4 ticks/s). At the
   launch tick the executor loads the **latest** revision (the 180° turn) and actuates it.
6. The server sees both ears ≥ 180° in the active round → records the win → sends
   `{"type":"win","flag":"DataCity{…}"}` on this session's WebSocket. The watch opens; the flag is
   shown with a copy button.

`solution/solve.py` performs exactly this (stdlib only): `python3 solve.py http://HOST:PORT`.

### Pause vs. pauseless
The canonical route pauses at step 2 so the edit in step 4 commits *before* the clock reaches the
launch tick — fully deterministic. A pauseless variant (seek into the window, enqueue, edit, then
seek straight to the launch tick) also works but is a genuine `edit`-vs-`execute` race: the new
revision must commit before the executor reads "latest". Both use both bugs; the solver takes the
deterministic pause route.

## Why this is the only way (shortcuts closed)
- **Client tampering / DevTools:** ear state is server-authoritative and re-streamed every frame;
  the win is fixed server-side on the executed movement, never on `earAngle`. No `win` message is
  emitted without the executor recording ≥180°.
- **`live/wiggle` (the normal control):** hard-clamped to ±15° server-side; it can never reach 180
  and never runs the win check.
- **Edit the angle *before* enqueue:** `enqueue` hashes the current revision and compares to the
  ticket's `program_hash` → `program_hash_mismatch`.
- **Forge / swap a program with a 180° hash:** the HMAC signing key never leaves the process, and
  the ticket binds `program_hash`; a 180° program has a different hash → rejected. No collision
  shortcut.
- **Reuse another team's / a previous round's ticket:** the ticket binds `device_id` and
  `round_id`; mismatches are rejected (`device_mismatch` / `round_mismatch`). A new round issues a
  fresh ticket and invalidates the old one.
- **Ticketless enqueue / direct executor poke / direct angle set:** there is no such endpoint. The
  executor is reachable only through the queue, and `enqueue` strictly requires a valid ticket in
  the window.
- **Enqueue once, sit out the real deadline, collect the win outside the attempt:** the attempt
  controller cancels pending jobs and burns the round at the real deadline, and the win check only
  counts an execution in the current **active** round. The real timer is *not* part of the aliased
  clock, so it cannot be frozen. (`expires_tick` ⊥ attempt lifetime, checked independently.)
- **Execute without the swap:** runs the safe 15° program — no win.

## Flag handling / isolation
Logic task, no RCE: `FLAG` stays in the environment and is read (`/run/cyberflag.env` → `$FLAG`)
**only at the instant a win is recorded**, then sent to the winning session alone — never in any
REST body, static asset, diagnostic field, or `state` frame. Per-team instancing keeps one team
from lighting the flag for others; state is per session and resets each round.

## One-line patch
Store the **frozen `revision_id`** of the checked program in the job and have the executor run
exactly that, instead of re-resolving the mutable `program_id`. That kills Bug B and the whole
chain. (Bug A is additionally closed by giving rehearsal its own clock object.)
