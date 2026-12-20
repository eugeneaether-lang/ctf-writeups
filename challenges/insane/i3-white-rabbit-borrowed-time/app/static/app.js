/* ХРОНОТОПЪ — console wiring: WebSocket state stream + REST controls. */
import "./scene.js?v=5";
(function () {
  "use strict";
  var $ = function (id) { return document.getElementById(id); };
  var ticket = null;           // service ticket, loaded from the diagnostic export
  var lastStatus = "idle";
  var SID = null;              // explicit session token (no cookies); threaded on every call
  var connected = false, lastRound = null, lastState = null, winFlag = "", wonRound = null;
  var socket, returnFocus;
  var diagRerun = false;
  var pending = new Set();
  var actionIds = ["btn-start", "btn-restart", "btn-seek", "btn-pause", "btn-resume", "btn-edit", "btn-enqueue"];
  function qs() { return SID ? ("?s=" + encodeURIComponent(SID)) : ""; }

  function feedback(id, text, kind) {
    var node = $(id);
    node.textContent = text;
    node.className = "feedback" + (kind ? " feedback--" + kind : "");
    node.hidden = !text;
  }

  function updateControls() {
    var resetting = pending.has("btn-start") || pending.has("btn-restart");
    actionIds.forEach(function (id) {
      $(id).disabled = !connected || resetting || pending.has(id) || (id === "btn-enqueue" && !ticket);
    });
    // REST bootstrap is sufficient for server controls. WebSocket is only the
    // state stream and may still be connecting (especially on slow TLS links).
    $("in-wiggle").disabled = !SID || resetting;
  }

  function setPending(button, busy) {
    if (!button) return;
    if (busy) { pending.add(button.id); button.setAttribute("aria-busy", "true"); }
    else { pending.delete(button.id); button.removeAttribute("aria-busy"); }
    button.disabled = busy;
    updateControls();
  }

  function connection(status) {
    connected = status === "online";
    var node = $("m-connection");
    node.className = "connection connection--" + status;
    node.textContent = connected ? "на связи" : status === "pending" ? "соединеніе…" : "нѣтъ связи";
    $("connection-note").hidden = connected;
    $("connection-note").textContent = status === "pending" ? "Соединяемся со стендомъ…"
      : "Связь со стендомъ потеряна. Команды недоступны; переподключаемся автоматически.";
    updateControls();
  }

  var attemptLines = null;
  function archiveAttempt() {
    if (!attemptLines || !attemptLines.length) return;
    $("previous-lines").textContent = attemptLines.join("\n");
    $("previous-run").hidden = false;
    attemptLines = null;
  }

  function log(kind, msg) {
    var stream = $("log");
    var follow = stream.scrollHeight - stream.clientHeight - stream.scrollTop < 8;
    var line = document.createElement("div");
    line.className = "l-line";
    var now = new Date(), time = document.createElement("time"), message = document.createElement("span");
    time.className = "l-t"; time.dateTime = now.toISOString();
    time.textContent = now.toLocaleTimeString("ru-RU", { hour12: false });
    message.className = "l-" + kind; message.textContent = msg;
    if (attemptLines) {
      attemptLines.push(time.textContent + "  " + msg);
      if (attemptLines.length > 80) attemptLines.shift();
    }
    line.append(time, " ", message); stream.append(line);
    while (stream.childElementCount > 80) stream.firstElementChild.remove();
    if (follow) stream.scrollTop = stream.scrollHeight;
  }

  async function request(url, options) {
    var controller = new AbortController();
    var timeout = setTimeout(function () { controller.abort(); }, 8000);
    try {
      var response = await fetch(url, Object.assign({}, options, { signal: controller.signal }));
      var result = await response.json();
      if (!response.ok || result.type === "rejected") {
        throw new Error(result.reason || "HTTP " + response.status);
      }
      return result;
    } finally { clearTimeout(timeout); }
  }

  async function post(url, body, button, feedbackId) {
    setPending(button, true);
    if (feedbackId) feedback(feedbackId, "Отправляемъ команду…");
    try {
      return await request(url + qs(), {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body || {}),
      });
    } catch (e) {
      var text = e.name === "AbortError" || e instanceof TypeError
        ? "Стендъ не отвѣтилъ. Провѣрьте соединеніе и повторите команду."
        : "Команда отклонена: " + e.message + ". Провѣрьте параметры и діагностику.";
      log("rej", short(url) + ": " + text);
      if (feedbackId) feedback(feedbackId, text, "error");
      return null;
    } finally { setPending(button, false); }
  }
  function short(u) { return u.replace("/api/", ""); }

  function fmtTimer(ms) {
    if (ms === null || ms === undefined) return "не начата";
    var s = Math.ceil(ms / 1000);
    return s + " с";
  }

  function setStatus(cls, text) {
    var p = $("m-status");
    p.className = "pill pill--" + cls;
    p.textContent = text;
    lastStatus = cls;
  }

  function resetRoundUI() {
    $("in-pid").value = ""; ticket = null; winFlag = ""; wonRound = null;
    $("in-wiggle").value = "0"; $("r-wiggle").textContent = "0";
    $("win-flag").textContent = "";
    $("btn-copy").textContent = "Скопировать флагъ";
    $("restart-confirm").hidden = true;
    document.querySelectorAll(".feedback").forEach(function (node) {
      if (node.id !== "connection-note") { node.hidden = true; node.textContent = ""; }
    });
    document.querySelectorAll("[aria-invalid]").forEach(function (node) { node.removeAttribute("aria-invalid"); });
  }

  function renderState(s) {
    var roundChanged = lastRound !== null && lastRound !== s.round;
    if (roundChanged) resetRoundUI();
    lastRound = s.round; lastState = s;
    $("m-device").textContent = s.deviceId || "—";
    $("m-round").textContent = s.round;
    var timer = $("m-timer");
    timer.textContent = s.won ? "завершена" : fmtTimer(s.attemptRemainingMs);
    timer.className = s.won ? "t-win" : s.attemptRemainingMs === null ? "t-idle"
      : (s.attemptRemainingMs < 15000 ? "t-low" : "t-run");
    $("r-tick").textContent = (s.clockTick != null ? s.clockTick.toFixed(2) : "—");
    $("h-earL").textContent = (s.earLeft != null ? s.earLeft.toFixed(1) : "0.0");
    $("h-earR").textContent = (s.earRight != null ? s.earRight.toFixed(1) : "0.0");
    $("h-tick").textContent = (s.clockTick != null ? s.clockTick.toFixed(2) : "—");
    $("h-run").textContent = s.clockRunning ? "ходъ" : "стопъ";
    $("r-job").textContent = s.jobStatus || "—";

    if (s.won) { if (lastStatus !== "win") setStatus("win", "флагъ выданъ"); }
    else if (s.attemptActive) setStatus("run", "попытка идётъ");
    else if (lastStatus !== "fail") setStatus("idle", "ожиданіе");

    $("btn-start").textContent = s.attemptActive && !s.won ? "Перезапустить попытку"
      : s.won || lastStatus === "fail" ? "Завести часы · новая попытка" : "Завести часы · начать попытку";
    $("btn-result").hidden = !s.won || !winFlag;
    if (!s.won) closeWin(false);
    updateControls();

    if (window.WRScene) window.WRScene.update(s);
    if (roundChanged && connected) loadDiagnostics();
  }

  function showWin(flag) {
    winFlag = flag;
    $("win-flag").textContent = flag;
    $("btn-result").hidden = false;
    setStatus("win", "флагъ выданъ");
    if (window.WRScene) window.WRScene.win();
    if (wonRound !== lastRound) {
      wonRound = lastRound;
      openWin();
      log("win", "Побѣда: зафиксированъ разворотъ 180° — флагъ выданъ въ эту сессію");
    }
  }

  function openWin() {
    returnFocus = document.activeElement;
    $("win-card").hidden = false;
    $("scene").inert = true;
    document.querySelector(".scene-tools").inert = true;
    $("btn-copy").focus();
  }

  function closeWin(restoreFocus) {
    var wasOpen = !$("win-card").hidden;
    $("win-card").hidden = true;
    $("scene").inert = false;
    document.querySelector(".scene-tools").inert = false;
    if (restoreFocus && wasOpen) {
      var target = returnFocus && returnFocus.isConnected && !returnFocus.disabled ? returnFocus : $("btn-result");
      target.focus();
    }
  }

  function connect() {
    var proto = location.protocol === "https:" ? "wss" : "ws";
    var ws = new WebSocket(proto + "://" + location.host + "/ws" + qs());
    socket = ws;
    ws.onopen = function () { connection("online"); log("info", "каналъ состоянія открытъ"); };
    ws.onclose = function () {
      if (socket !== ws) return;
      connection("offline");
      log("info", "каналъ закрытъ — переподключеніе…");
      setTimeout(function () { if (SID) connect(); else bootstrap(); }, 1200);
    };
    ws.onmessage = function (ev) {
      var m;
      try { m = JSON.parse(ev.data); } catch (e) { return; }
      if (m.type === "state") renderState(m);
      else if (m.type === "win") showWin(m.flag);
      else if (m.type === "rejected") {
        log("rej", m.reason);
        if (m.reason === "no_session") SID = null;
      }
      else if (m.type === "attempt" && m.status === "expired") {
        setStatus("fail", "попытка истекла");
        feedback("feedback-attempt", "Время попытки истекло. Начните новую попытку.", "error");
        log("rej", "Время истекло, задачи сняты.");
        archiveAttempt();
      }
    };
  }

  async function loadDiagnostics() {
    if (pending.has("btn-diag")) { diagRerun = true; return; }
    var requestedRound = lastRound;
    setPending($("btn-diag"), true);
    $("diag-body").setAttribute("aria-busy", "true");
    feedback("feedback-diag", "Обновляемъ діагностику…");
    try {
      var d = await request("/api/diagnostics" + qs());
      if (requestedRound !== lastRound || d.round_id !== lastRound) { diagRerun = true; return; }
      ticket = d.service_ticket;
      if (!$("in-pid").value) $("in-pid").value = d.safe_program ? d.safe_program.program_id : "";
      renderDiagnostics(d);
      feedback("feedback-diag", "");
    } catch (e) {
      feedback("feedback-diag", "Не удалось обновить діагностику. Нажмите «Обновить», чтобы повторить.", "error");
      if (!ticket) $("diag-body").textContent = "Діагностика пока не загружена.";
    } finally {
      $("diag-body").setAttribute("aria-busy", "false");
      setPending($("btn-diag"), false);
      if (diagRerun) { diagRerun = false; loadDiagnostics(); }
    }
  }

  function escapeHTML(value) {
    return String(value).replace(/[&<>"']/g, function (character) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[character];
    });
  }

  function row(k, v) {
    return '<div><span class="dg-k">' + escapeHTML(k) + '</span> <span class="dg-v">' +
      escapeHTML(v) + '</span></div>';
  }

  function renderDiagnostics(d) {
    var t = d.service_ticket || {};
    var sp = d.safe_program || {};
    var html = "";
    html += '<div class="dg-card"><div class="dg-h">стендъ</div>' +
      row("device_id", d.device_id) + row("round_id", d.round_id) + "</div>";

    html += '<div class="dg-card"><div class="dg-h">часы</div>' +
      row("live_scheduler.clock_ref", d.clocks.live_scheduler.clock_ref) +
      row("rehearsal.clock_ref", d.clocks.rehearsal.clock_ref) +
      "</div>";

    html += '<div class="dg-card"><div class="dg-h">сервисный тикетъ</div>' +
      row("program_id", t.program_id) + row("program_hash", (t.program_hash || "").slice(0, 24) + "…") +
      row("not_before_tick", t.not_before_tick) + row("expires_tick", t.expires_tick) +
      row("signature", (t.signature || "").slice(0, 24) + "…") + "</div>";

    html += '<div class="dg-card"><div class="dg-h">безопасная программа</div>' +
      row("program_id", sp.program_id) + row("current_revision", sp.current_revision) +
      row("movements", JSON.stringify(sp.movements)) + "</div>";

    html += '<div class="dg-card"><div class="dg-h">журналъ обслуживанія</div>';
    (d.maintenance_log || []).forEach(function (j) {
      html += row("job_id", j.job_id) + row("checked_revision", j.checked_revision) +
        row("executed_revision", j.executed_revision);
      if (j.note) html += '<div class="dg-k">— ' + escapeHTML(j.note) + "</div>";
    });
    html += "</div>";

    if (d.current_job) {
      var cj = d.current_job;
      html += '<div class="dg-card"><div class="dg-h">текущая задача</div>' +
        row("job_id", cj.job_id) + row("accepted_tick", cj.accepted_tick) +
        row("launch_tick", cj.launch_tick) + row("checked_revision", cj.checked_revision) +
        row("executed_revision", cj.executed_revision == null ? "—" : cj.executed_revision) +
        row("status", cj.status) + "</div>";
    }
    if ((d.jobs || []).length) {
      html += '<div class="dg-card"><div class="dg-h">исполненныя задачи</div>';
      d.jobs.forEach(function (j) {
        html += row(j.job_id, "chk " + j.checked_revision + " → exec " + j.executed_revision +
          " @" + j.launch_tick);
      });
      html += "</div>";
    }
    $("diag-body").innerHTML = html;
  }

  function success(id, text) {
    feedback(id, text, "success");
    log("ok", text);
  }

  async function startAttempt(button) {
    var j = await post("/api/attempt/start", {}, button, "feedback-attempt");
    if (!j) return;
    resetRoundUI();
    renderState(j);
    $("restart-confirm").hidden = true;
    archiveAttempt();
    attemptLines = [];
    success("feedback-attempt", "Часы заведены — попытка на 90 с.");
    loadDiagnostics();
  }

  function updateChips() {
    document.querySelectorAll("[data-angle]").forEach(function (button) {
      button.setAttribute("aria-pressed", String(Number(button.dataset.angle) === Number($("in-angle").value) && $("in-angle").value !== ""));
    });
  }

  function wire() {
    connection("pending");
    new ResizeObserver(function (entries) {
      document.documentElement.style.setProperty("--topbar-height", entries[0].target.getBoundingClientRect().height + "px");
    }).observe(document.querySelector(".topbar"));
    $("btn-start").onclick = function () {
      if (lastState && lastState.attemptActive && !lastState.won) {
        $("restart-confirm").hidden = false;
        $("btn-cancel-restart").focus();
      } else startAttempt(this);
    };
    $("btn-restart").onclick = function () { startAttempt(this); };
    $("btn-cancel-restart").onclick = function () {
      $("restart-confirm").hidden = true;
      $("btn-start").focus();
    };
    $("seek-form").onsubmit = async function (event) {
      event.preventDefault();
      if (!connected || pending.has("btn-seek")) return;
      var tick = parseFloat($("in-seek").value);
      var j = await post("/api/rehearse/seek", { tick: tick }, $("btn-seek"), "feedback-clock");
      if (j && j.clockTick != null) success("feedback-clock", "Перемотка на тактъ " + j.clockTick.toFixed(2) + ".");
    };
    $("btn-pause").onclick = async function () {
      var j = await post("/api/rehearse/pause", {}, this, "feedback-clock");
      if (j) success("feedback-clock", "Часы на паузѣ. Секундная стрѣлка замерла.");
    };
    $("btn-resume").onclick = async function () {
      var j = await post("/api/rehearse/resume", {}, this, "feedback-clock");
      if (j) success("feedback-clock", "Ходъ часовъ возобновлёнъ.");
    };
    $("program-form").onsubmit = async function (event) {
      event.preventDefault();
      if (!connected || pending.has("btn-edit")) return;
      var pid = $("in-pid").value.trim();
      if (!pid) {
        $("in-pid").setAttribute("aria-invalid", "true");
        feedback("feedback-program", "Укажите program_id изъ діагностики.", "error");
        $("in-pid").focus(); return;
      }
      var ang = parseFloat($("in-angle").value);
      var j = await post("/api/program/edit", { program_id: pid, movements: [{ part: "ears", angle: ang }] }, $("btn-edit"), "feedback-program");
      if (j && j.revision_id) {
        success("feedback-program", "Новая редакція #" + j.revision_id + " (уши " + ang + "°).");
        loadDiagnostics();
      }
    };
    document.querySelectorAll(".chip").forEach(function (c) {
      c.onclick = function () {
        $("in-angle").value = c.getAttribute("data-angle");
        $("in-angle").removeAttribute("aria-invalid");
        updateChips();
      };
    });
    ["in-seek", "in-angle", "in-pid"].forEach(function (id) {
      var input = $(id), output = id === "in-seek" ? "feedback-clock" : "feedback-program";
      input.addEventListener("invalid", function () {
        input.setAttribute("aria-invalid", "true");
        feedback(output, id === "in-pid" ? "Укажите program_id изъ діагностики."
          : id === "in-seek" ? "Укажите тактъ отъ 0 до 240." : "Укажите уголъ отъ −360° до 360°.", "error");
      });
      input.addEventListener("input", function () {
        input.removeAttribute("aria-invalid");
        feedback(output, "");
        if (id === "in-angle") updateChips();
      });
    });
    $("btn-enqueue").onclick = async function () {
      if (!ticket) { feedback("feedback-queue", "Тикетъ не загруженъ — обновите діагностику.", "error"); return; }
      var pid = $("in-pid").value.trim();
      var j = await post("/api/queue/enqueue", { ticket: ticket, program_id: pid }, this, "feedback-queue");
      if (j && j.job_id) {
        success("feedback-queue", "Въ очереди " + j.job_id + ": chk rev " + j.checked_revision + ", запускъ на тактѣ " + j.launch_tick + ".");
        loadDiagnostics();
      }
    };
    $("btn-diag").onclick = function () { if (SID) loadDiagnostics(); else bootstrap(); };
    document.querySelectorAll("[data-view]").forEach(function (button) {
      button.onclick = function () { window.WRScene.setView(button.dataset.view); };
    });
    document.querySelectorAll("[data-orbit],[data-zoom]").forEach(function (button) {
      button.onclick = function () { window.WRScene.adjustView(Number(button.dataset.orbit || 0), Number(button.dataset.zoom || 1)); };
    });
    window.addEventListener("wr:view-change", function (event) {
      document.querySelectorAll("[data-view]").forEach(function (button) {
        button.setAttribute("aria-pressed", String(button.dataset.view === event.detail));
      });
    });
    $("btn-inspect").onclick = function () { closeWin(true); };
    $("btn-result").onclick = openWin;
    document.addEventListener("keydown", function (event) {
      if (event.key === "Escape" && !$("win-card").hidden) { closeWin(true); event.preventDefault(); }
    });

    var wig = $("in-wiggle");
    var wtimer = null;
    wig.oninput = function () {
      $("r-wiggle").textContent = wig.value;
      if (wtimer) clearTimeout(wtimer);
      wtimer = setTimeout(async function () {
        var j = await post("/api/live/wiggle", { angle: parseFloat(wig.value) }, null, "feedback-wiggle");
        if (j) feedback("feedback-wiggle", "");
      }, 90);
    };
    $("btn-copy").onclick = async function () {
      var button = this;
      setPending(button, true);
      try {
        if (!navigator.clipboard) throw new Error("Clipboard unavailable");
        await navigator.clipboard.writeText(winFlag);
        button.textContent = "Флагъ скопированъ";
        feedback("feedback-copy", "Флагъ въ буферѣ обмѣна.", "success");
      } catch (error) {
        var range = document.createRange(); range.selectNodeContents($("win-flag"));
        var selection = window.getSelection(); selection.removeAllRanges(); selection.addRange(range);
        button.textContent = "Повторить копированіе";
        feedback("feedback-copy", "Буферъ обмѣна недоступенъ. Флагъ выделенъ — скопируйте его черезъ Ctrl+C или ⌘C.", "error");
      } finally { setPending(button, false); }
    };
  }

  async function bootstrap() {
    if (pending.has("bootstrap")) return;
    pending.add("bootstrap");
    connection("pending");
    try {
      var s = await request("/api/state");
      if (!s.session) throw new Error("Session missing");
      SID = s.session;
      renderState(s);
      loadDiagnostics();
      connect();
    } catch (e) {
      connection("offline");
      feedback("feedback-diag", "Не удалось связаться со стендомъ. Можно повторить кнопкой «Обновить».", "error");
      $("diag-body").textContent = "Ожиданіе соединенія со стендомъ.";
      $("diag-body").setAttribute("aria-busy", "false");
      setTimeout(function () { if (!SID) bootstrap(); }, 1200);
    } finally { pending.delete("bootstrap"); }
  }

  window.addEventListener("DOMContentLoaded", function () {
    if (window.WRScene) window.WRScene.mount($("scene"));
    wire();
    bootstrap();
  });
})();
