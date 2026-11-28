const THEME_KEY = "spirit-theme";

function currentTheme() {
  return document.documentElement.dataset.theme === "light" ? "light" : "dark";
}

function paintThemeButtons() {
  const light = currentTheme() === "light";
  const label = I18N.t(light ? "themeToDark" : "themeToLight");
  document.querySelectorAll("[data-theme-toggle]").forEach((btn) => {
    btn.setAttribute("aria-pressed", light ? "true" : "false");
    btn.setAttribute("aria-label", label);
    btn.setAttribute("data-tip", label);
  });
}

function applyTheme(theme) {
  const next = theme === "light" ? "light" : "dark";
  document.documentElement.dataset.theme = next;
  try { localStorage.setItem(THEME_KEY, next); } catch {}
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute("content", next === "light" ? "#f3efe6" : "#10161c");
  paintThemeButtons();
}

document.querySelectorAll("[data-theme-toggle]").forEach((btn) => {
  btn.addEventListener("click", () => {
    applyTheme(currentTheme() === "light" ? "dark" : "light");
  });
});
applyTheme(currentTheme());

const CHOICES = ["yes", "maybe", "no", "unknown"];
const POLL_PROXY_CHOICES = ["yes", "maybe", "no", "unknown", "notExpected"];
const CHOIR_VOICES = ["Sopran", "Alt", "Tenor/Bass"];
const PLANNER_CATEGORIES = ["concert", "rehearsal", "meeting", "event", "choir-weekend", "concert-tour"];

const loginView = document.getElementById("login-view");
const pwView = document.getElementById("pw-view");
const appView = document.getElementById("app-view");
const loginForm = document.getElementById("login-form");
const loginError = document.getElementById("login-error");
const datesEl = document.getElementById("dates");
const emptyEl = document.getElementById("empty");

let me = null;
let dates = [];
let showPastDates = false;
let ranking = { year: 0, leaders: [] };
let proposals = [];
let directory = [];
let locations = [];
let birthdays = [];
let archiveItems = [];
let archiveAutoOn = false;
let archiveAutoFile = null;
let archiveAutoKind = "";
let archiveDropbox = [];
let importSelected = new Set();
let importQueueBusy = false;
let importLocal = {};
let importAttachID = "";
let commentDateId = "";
let plannerPollRows = [{ startsAt: "", endsAt: "", autoEnd: "" }, { startsAt: "", endsAt: "", autoEnd: "" }];
let plannerAutoEnd = "";
let titlesDateId = "";
let galleryDateId = "";
let galleryItems = [];
let hubAlbums = [];
let hubAlbumId = "";
let hubAlbumItems = [];
let hubMonths = [];
let hubMonth = null;
const HUB_SHARE_MAX = 64;
const hubPicks = new Map();
let promoDateId = "";
let promoItems = [];
let promoNote = "";
let chatRoom = "";
let chatPeer = null;
let dmIgnoreClose = false;
let chatMessages = [];
let chatUnread = {};
let leadChats = [];
let savedChat = null;
let focusedDateId = "";
let dateFlip = null;
let mixer = { channels: [], people: [] };
let memberWS = null;
let liveStream = null;
let pubStream = null;
let pubSource = "";
let pubFileURL = "";
let pubPeers = {};
let subPeer = null;

const CHAT_ROOMS = ["choir", "band", "orchestra"];
const LIVE_ROOM = "live";
const CHAT_API = "/api/chats";
const VOICE_MAX_MS = 120000;
const CHAT_EMOJIS = ["👍", "❤️", "😂", "😮", "😢", "🎉"];
const COMPOSE_EMOJIS = [
  "😀", "😂", "😊", "😍", "🥰", "😘", "😎", "🤩", "🥳", "😇",
  "😉", "😜", "🤔", "🙄", "😴", "😭", "😤", "😮", "😱", "🥺",
  "👍", "👎", "👏", "🙌", "🙏", "💪", "✌️", "👋", "❤️", "🔥",
  "⭐", "✨", "🎉", "💯", "👀", "✅", "🎵", "🎶", "🎤", "🎸",
  "🎹", "🥁",
];
const MEMBER_COLORS = ["#e28b98", "#f0a35e", "#8cb4ff", "#e38cff", "#7fd99a", "#f07178", "#ffd166", "#d4b07a"];

async function api(path, opts = {}) {
  const res = await fetch(path, {
    credentials: "same-origin",
    headers: { "Content-Type": "application/json", ...(opts.headers || {}) },
    ...opts,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(I18N.error(data.error || res.statusText));
  return data;
}

function showError(el, msg) {
  el.hidden = !msg;
  el.textContent = msg || "";
}

function bringList(bring) {
  const items = [];
  if (bring?.mic) items.push(I18N.gear("mic"));
  if (bring?.cable) items.push(I18N.gear("cable"));
  if (bring?.stand) items.push(I18N.gear("stand"));
  if (bring?.dress) items.push(I18N.dress(bring.dress));
  return items;
}

function renderBring(bring) {
  const items = bringList(bring);
  if (!items.length) return "";
  return `<p class="bring">${escapeHtml(I18N.t("bringPrefix"))}: ${items.map((item) => `<span class="chip">${escapeHtml(item)}</span>`).join("")}</p>`;
}

function formatWhen(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  return d.toLocaleString(I18N.locale(), { weekday: "short", day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

function sameCalendarDay(a, b) {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

function formatDay(d) {
  return d.toLocaleDateString(I18N.locale(), { weekday: "short", day: "numeric", month: "short", year: "numeric" });
}

function formatClock(d) {
  const m = d.getMinutes();
  return m ? `${d.getHours()}:${String(m).padStart(2, "0")}` : String(d.getHours());
}

function formatStartEnd(startIso, endIso) {
  if (!startIso) return "";
  const start = new Date(startIso);
  if (!endIso) return formatWhen(startIso);
  const end = new Date(endIso);
  if (sameCalendarDay(start, end)) {
    return `${formatDay(start)}, ${formatClock(start)}–${formatClock(end)}${I18N.t("clockSuffix")}`;
  }
  return `${formatWhen(startIso)} – ${formatWhen(endIso)}`;
}

function formatRange(date) {
  let s = formatStartEnd(date.startsAt, date.endsAt);
  if (date.location) s += " · " + date.location;
  return s;
}

function formatOptionRange(opt) {
  return formatStartEnd(opt.startsAt, opt.endsAt);
}

function pollOpen(date) {
  return !!(date.pollOpen && date.options?.length >= 2);
}

function voteLabel(choice) {
  return I18N.vote(choice || "unknown");
}

function voteTip(choice) {
  if (choice === "yes") return I18N.t("voteTipYes");
  if (choice === "maybe") return I18N.t("voteTipMaybe");
  if (choice === "no") return I18N.t("voteTipNo");
  if (choice === "notExpected") return I18N.t("voteTipNotExpected");
  return I18N.t("voteTipUnknown");
}

function voteMark(choice) {
  if (choice === "yes") return `<span class="vote-mark yes" aria-hidden="true"></span>`;
  if (choice === "maybe") return `<span class="vote-mark maybe" aria-hidden="true"></span>`;
  if (choice === "no") return `<span class="vote-mark no" aria-hidden="true"></span>`;
  if (choice === "notExpected") return `<span class="vote-mark notExpected" aria-hidden="true"></span>`;
  return `<span class="vote-mark unknown" aria-hidden="true"></span>`;
}

function voteChoiceHTML(choice) {
  return `${escapeHtml(voteLabel(choice))}${voteMark(choice)}`;
}

function voteBadgeHTML(choice, proxy) {
  const tip = proxy ? ` title="${escapeHtml(I18N.t("proxyVote"))}"` : "";
  return `<span class="badge ${choice}${proxy ? " proxy" : ""}"${tip}>${voteChoiceHTML(choice)}</span>`;
}

function notExpectedNote(choice) {
  if (choice !== "notExpected") return "";
  const tip = escapeHtml(I18N.t("notExpectedHint"));
  return `<span class="badge notExpected not-expected-note" title="${tip}">${voteChoiceHTML("notExpected")}</span>`;
}

function dateShowsNotExpected(date) {
  if (date?.myChoice === "notExpected") return true;
  return (date?.options || []).some((o) => o.myChoice === "notExpected");
}

function voteOnClass(current, choice, proxy) {
  if (current !== choice) return "";
  return proxy ? " on proxy" : " on";
}

function canSetVoteFor(date) {
  return isPlanner() && dateIsMine(date) && dateAllowsVote(date);
}

function renderVoteButtons(date, entry, optionId) {
  const opt = optionId ? ` data-option="${optionId}"` : "";
  const user = entry?.userId ? ` data-user="${entry.userId}"` : "";
  const current = entry ? (entry.choice || "unknown") : date.myChoice;
  const proxy = !!(entry ? entry.proxy : date.myProxy);
  const locked = !dateAllowsVote(date);
  const iconOnly = !!entry;
  const list = iconOnly ? POLL_PROXY_CHOICES : CHOICES;
  return list.map((c) => {
    const tip = escapeHtml(iconOnly ? voteTip(c) : voteLabel(c));
    return `
    <button type="button" data-id="${date.id}" data-choice="${c}"${user}${opt} class="${c}${voteOnClass(current, c, proxy)}" ${locked ? "disabled" : ""} data-tip="${tip}" title="${tip}" aria-label="${tip}">${iconOnly ? voteMark(c) : voteChoiceHTML(c)}</button>`;
  }).join("");
}

function renderVoteCell(date, entry, optionId) {
  const changed = firstVoteChanged(entry)
    ? ` <span class="changed">${I18N.t("firstVote")} ${voteChoiceHTML(entry.initialChoice)}</span>`
    : "";
  if (!canSetVoteFor(date)) {
    return `${voteBadgeHTML(entry.choice, entry.proxy)}${changed}`;
  }
  if (optionId ? !pollOpen(date) : pollOpen(date)) {
    return `${voteBadgeHTML(entry.choice, entry.proxy)}${changed}`;
  }
  return `<div class="vote-row vote-row-proxy">${renderVoteButtons(date, entry, optionId)}</div>${changed}`;
}

function firstVoteChanged(entry) {
  return entry.initialChoice && entry.initialChoice !== entry.choice;
}

const rosterOpen = new Set();
let datesCollapsed = true;

function renderVoteTable(date, tableHTML) {
  if (!tableHTML) return "";
  const open = rosterOpen.has(date.id) ? " open" : "";
  return `<details class="fold fold-roster"${open} data-roster="${date.id}">
    <summary class="fold-head"><span class="brand">${escapeHtml(I18N.t("votes"))}</span></summary>
    <div class="fold-body">${tableHTML}</div>
  </details>`;
}

function foldPanel(el) {
  return el.querySelector(":scope > .fold-body, :scope > .date-body");
}

function afterFold(el, panel, fn) {
  el._foldGen = (el._foldGen || 0) + 1;
  const gen = el._foldGen;
  const done = (e) => {
    if (e && e.propertyName && e.propertyName !== "height") return;
    panel.removeEventListener("transitionend", done);
    if (el._foldGen === gen) fn();
  };
  panel.addEventListener("transitionend", done);
  window.setTimeout(() => done({ propertyName: "height" }), 420);
}

function openFold(el, panel) {
  el.classList.add("is-folding");
  panel.style.overflow = "hidden";
  panel.style.height = "0px";
  el.open = true;
  const end = panel.scrollHeight;
  void panel.offsetHeight;
  panel.style.height = `${end}px`;
  afterFold(el, panel, () => {
    panel.style.height = "";
    panel.style.overflow = "";
    el.classList.remove("is-folding");
  });
}

function closeFold(el, panel) {
  el.classList.add("is-folding");
  panel.style.overflow = "hidden";
  panel.style.height = `${panel.scrollHeight}px`;
  void panel.offsetHeight;
  panel.style.height = "0px";
  afterFold(el, panel, () => {
    el.open = false;
    panel.style.height = "";
    panel.style.overflow = "";
    el.classList.remove("is-folding");
  });
}

function toggleFold(el) {
  const panel = foldPanel(el);
  if (!panel) {
    el.open = !el.open;
    return;
  }
  if (el.open) closeFold(el, panel);
  else openFold(el, panel);
}

function bindFoldMotion(el) {
  if (!el || el.dataset.foldMotion === "1") return;
  const summary = el.querySelector(":scope > summary");
  if (!summary || !foldPanel(el)) return;
  el.dataset.foldMotion = "1";
  summary.addEventListener("click", (e) => {
    if (e.target.closest("button, a, .date-summary-actions")) return;
    if (prefersLessMotion() || el.classList.contains("is-folding")) return;
    e.preventDefault();
    toggleFold(el);
  });
}

function bindHomeFolds() {
  document.querySelectorAll("#tab-home > details.fold").forEach(bindFoldMotion);
}

function bindRosterFolds() {
  datesEl?.querySelectorAll("details[data-roster]").forEach((el) => {
    bindFoldMotion(el);
    el.addEventListener("toggle", () => {
      if (el.open) rosterOpen.add(el.dataset.roster);
      else rosterOpen.delete(el.dataset.roster);
    });
  });
}

function bindDateFolds() {
  datesEl?.querySelectorAll("details[data-date-fold]").forEach((el) => {
    bindFoldMotion(el);
    el.addEventListener("toggle", () => {
      datesCollapsed = !el.open;
    });
    el.querySelector(".date-summary-actions")?.addEventListener("click", (e) => {
      e.preventDefault();
    });
  });
}

function renderRoster(date) {
  const rows = date.roster.map((entry) => {
    return `<tr>
      <td>${escapeHtml(entry.nickname)}</td>
      <td>${escapeHtml(I18N.role(entry.role))}</td>
      <td>${escapeHtml(I18N.subrole(entry.subrole))}</td>
      <td>${renderVoteCell(date, entry)}</td>
    </tr>`;
  }).join("");
  return renderVoteTable(date, `<table class="roster">
    <thead><tr><th>${I18N.t("name")}</th><th>${I18N.t("role")}</th><th>${I18N.t("subrole")}</th><th>${I18N.t("vote")}</th></tr></thead>
    <tbody>${rows || `<tr><td colspan="4" class="muted">${I18N.t("noPeopleRoles")}</td></tr>`}</tbody>
  </table>`);
}

function choirVoiceYes(date) {
  const counts = Object.fromEntries(CHOIR_VOICES.map((v) => [v, 0]));
  const present = (e) => e.role === "choir" && e.choice === "yes" && !e.attendance && counts[e.subrole] !== undefined;
  if (pollOpen(date) && (date.options || []).length) {
    for (const voice of CHOIR_VOICES) {
      counts[voice] = Math.max(0, ...(date.options || []).map((o) =>
        (o.roster || []).filter((e) => e.role === "choir" && e.subrole === voice && e.choice === "yes" && !e.attendance).length));
    }
    return counts;
  }
  for (const e of date.roster || []) {
    if (present(e)) counts[e.subrole]++;
  }
  return counts;
}

const MOOD_SCALE = [
  { emoji: "😄", key: "moodGreat" },
  { emoji: "🙂", key: "moodOk" },
  { emoji: "😟", key: "moodWorry" },
  { emoji: "😰", key: "moodLow" },
];

function participationMood(date) {
  if (!(date.roles || []).includes("choir")) return null;
  const counts = choirVoiceYes(date);
  const min = Math.min(...CHOIR_VOICES.map((v) => counts[v]));
  if (min < 2) return MOOD_SCALE[3];
  if (min === 2) return MOOD_SCALE[2];
  if (min === 3) return MOOD_SCALE[1];
  return MOOD_SCALE[0];
}

function moodHTML(date, extraClass = "") {
  const mood = participationMood(date);
  if (!mood) return "";
  const counts = choirVoiceYes(date);
  const detail = CHOIR_VOICES.map((v) => `${I18N.subrole(v)} ${counts[v]}`).join(" · ");
  return `<span class="mood ${extraClass}" title="${escapeHtml(detail)}" aria-label="${escapeHtml(I18N.t(mood.key))}">${mood.emoji}</span>`;
}

function voicePieHTML(date) {
  if (!(date.roles || []).includes("choir") || typeof VoicePie === "undefined") return "";
  const labels = Object.fromEntries(CHOIR_VOICES.map((v) => [v, I18N.subrole(v)]));
  return VoicePie.html(choirVoiceYes(date), labels);
}

function voiceSliceClass(subrole) {
  const slug = typeof VoicePie !== "undefined" ? VoicePie.SLUGS?.[subrole] : "";
  return slug ? ` voice-slice-${slug}` : "";
}

function renderCounts(date) {
  if (!date.subroleCounts?.length) return "";
  return `<div class="counts">${voicePieHTML(date)}${date.subroleCounts.map((c) => `
    <div class="count${voiceSliceClass(c.subrole)}">
      <strong>${escapeHtml(I18N.role(c.role))} · ${escapeHtml(I18N.subrole(c.subrole))}</strong>
      <span>${I18N.t("yes")} ${c.yes} · ${I18N.t("maybe")} ${c.maybe} · ${I18N.t("no")} ${c.no} · ${I18N.t("unknown")} ${c.unknown}</span>
    </div>`).join("")}</div>`;
}

function renderPoll(date) {
  const locked = !dateAllowsVote(date) || !date.pollOpen;
  const options = date.options || [];
  const blocks = options.map((o) => {
    const mine = o.myInitial && o.myInitial !== o.myChoice
      ? `<p class="changed">${I18N.t("yourFirstVote")}: ${voteChoiceHTML(o.myInitial)}</p>`
      : "";
    const buttons = canVote() && dateAllowsVote(date) ? CHOICES.map((c) => `
      <button type="button" data-id="${date.id}" data-option="${o.id}" data-choice="${c}" class="${c}${voteOnClass(o.myChoice, c, o.myProxy)}" ${locked ? "disabled" : ""}>${voteChoiceHTML(c)}</button>
    `).join("") : "";
    const note = canVote() && dateAllowsVote(date) ? notExpectedNote(o.myChoice) : "";
    const freeze = dateIsMine(date) && date.pollOpen && dateAllowsVote(date)
      ? `<button type="button" class="btn" data-planner-freeze="${date.id}" data-option="${o.id}">${I18N.t("freezePoll")}</button>`
      : "";
    return `<div class="poll-option ${o.frozen ? "frozen" : ""}">
      <p class="when">${escapeHtml(formatOptionRange(o))}${o.frozen ? ` · ${I18N.t("chosenTime")}` : ""}</p>
      ${buttons || note ? `<div class="vote-row">${buttons}${note}</div>` : ""}
      ${freeze}
      ${canVote() ? mine : ""}
      <p class="muted">${I18N.t("yes")} ${o.yes} · ${I18N.t("maybe")} ${o.maybe} · ${I18N.t("no")} ${o.no} · ${I18N.t("unknown")} ${o.unknown}</p>
    </div>`;
  }).join("");
  const hint = dateIsMine(date) && date.pollOpen
    ? `<p class="muted planner-actions-hint">${I18N.t("freezeHint")}</p>`
    : "";
  return `<div class="vote-block">
    <p class="vote-block-label">${I18N.t("yourVote")}</p>
    ${blocks}
    ${hint}
  </div>`;
}

function renderPollTable(date) {
  const options = date.options || [];
  const people = date.roster || [];
  const head = `<tr><th>${I18N.t("name")}</th>${options.map((o) => `<th>${escapeHtml(formatOptionRange(o))}</th>`).join("")}</tr>`;
  const body = people.map((p) => {
    const cells = options.map((o) => {
      const entry = (o.roster || []).find((e) => e.userId === p.userId) || { userId: p.userId, choice: "unknown" };
      return `<td>${renderVoteCell(date, entry, o.id)}</td>`;
    }).join("");
    return `<tr><td>${escapeHtml(p.nickname)}</td>${cells}</tr>`;
  }).join("");
  return renderVoteTable(date, `<table class="roster poll-table">
    <thead>${head}</thead>
    <tbody>${body || `<tr><td colspan="${options.length + 1}" class="muted">${I18N.t("noPeopleRoles")}</td></tr>`}</tbody>
  </table>`);
}

function dateFeeCents(d) {
  return Math.max(0, Number(d?.feeCents || 0));
}

function dateShowsFee(d) {
  if (dateFeeCents(d) <= 0) return false;
  return me?.role === "band" || me?.role === "orchestra" || me?.role === "chorleiter";
}

function formatFee(cents) {
  const c = dateFeeCents({ feeCents: cents });
  return new Intl.NumberFormat(I18N.locale(), {
    style: "currency",
    currency: "EUR",
    minimumFractionDigits: c % 100 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(c / 100);
}

function feeHTML(d, extraClass = "") {
  if (!dateShowsFee(d)) return "";
  return `<span class="date-fee${extraClass ? ` ${extraClass}` : ""}" title="${escapeHtml(I18N.t("dateFee"))}"><span class="date-fee-icon" aria-hidden="true"></span>${escapeHtml(formatFee(dateFeeCents(d)))}</span>`;
}

function renderDate(date) {
  const booking = isLocationOwner();
  const isPoll = !booking && (date.options || []).length >= 2;
  const buttons = canVote() && dateAllowsVote(date) ? renderVoteButtons(date) : "";
  const mine = canVote() && dateAllowsVote(date) && date.myInitial && date.myInitial !== date.myChoice
    ? `<p class="changed">${I18N.t("yourFirstVote")}: ${voteChoiceHTML(date.myInitial)}</p>`
    : "";
  const ownNote = booking ? "" : canVote() ? notExpectedNote(date.myChoice) : "";
  const notes = date.notes ? `<p class="notes">${escapeHtml(date.notes)}</p>` : "";
  const when = !booking && pollOpen(date)
    ? I18N.t("severalTimes") + (date.location ? " · " + date.location : "")
    : formatRange(date);
  const extraBadge = pollOpen(date)
    ? `<span class="badge voting">${I18N.t("poll")}</span>`
    : date.frozenOptionId ? `<span class="badge accepted">${I18N.t("chosenTime")}</span>` : "";
  const venueBadge = date.venue?.id
    ? `<span class="badge ${date.venue.booking || "unknown"}">${escapeHtml(I18N.t("locationBooking"))}: ${voteChoiceHTML(date.venue.booking)}</span>`
    : "";
  const vote = (!booking && pollOpen(date)) || !(buttons || ownNote) ? "" : `<div class="vote-block">
      <p class="vote-block-label">${I18N.t(booking ? "locationBooking" : "yourVote")}</p>
      <p class="muted">${booking ? escapeHtml(I18N.t("locationBookingHint")) : ""}</p>
      <div class="vote-row">${buttons}${ownNote}</div>
      ${mine}
    </div>`;
  const table = booking ? "" : isPoll ? renderPollTable(date) : pollOpen(date) ? "" : renderRoster(date);
  const roles = (date.roles || []).map((r) => I18N.role(r)).join(" · ");
  const open = datesCollapsed ? "" : " open";
  return `<article class="card${needsVote(date) ? " needs-vote" : ""}${locationBookingPending(date) ? " booking-pending" : ""}">
    <details class="fold-date"${open} data-date-fold="${date.id}">
      <summary class="date-summary">
        <div class="date-summary-main">
          <h2 id="date-${date.id}">${escapeHtml(date.title)}</h2>
          <p class="when">${escapeHtml(when)}</p>
          <p class="card-meta">${escapeHtml(I18N.category(date.category))}</p>
          ${feeHTML(date)}
        </div>
        ${moodHTML(date, "date-summary-mood")}
        ${renderDateSummaryActions(date)}
      </summary>
      <div class="date-body">
        <div class="date-extras">
          ${renderPlannerTag(date)}
          ${roles ? `<p class="card-meta">${escapeHtml(roles)}</p>` : ""}
          ${renderBring(date.bring)}
          ${notes}
          <div class="badges">
            ${extraBadge}
            ${venueBadge}
            <span class="badge ${date.status}">${I18N.status(date.status)}</span>
          </div>
        </div>
        ${renderDateTools(date)}
        ${isPoll ? renderPoll(date) : vote}
        ${pollOpen(date) ? "" : renderCounts(date)}
        ${table}
      </div>
    </details>
  </article>`;
}

function dateToolCount(n) {
  return n ? `<span class="date-tool-count">${n}</span>` : "";
}

function dateToolBtn(attr, id, tip, iconClass, count) {
  const label = escapeHtml(tip);
  return `<button type="button" class="btn ghost header-tool date-tool" ${attr}="${id}" data-tip="${label}" aria-label="${label}">
    <span class="header-tool-icon ${iconClass}"></span>
    ${dateToolCount(count)}
  </button>`;
}

function dateMenuItem(attr, id, label, count, extraClass = "") {
  const extra = count ? ` (${count})` : "";
  const cls = extraClass ? ` ${extraClass}` : "";
  return `<button type="button" class="btn ghost${cls}" ${attr}="${id}" role="menuitem">${escapeHtml(label)}${extra}</button>`;
}

function dateMenuHTML(date) {
  const commentCount = (date.comments || []).length;
  const titleCount = (date.titles || []).length;
  const menuItems = [
    dateMenuItem("data-comments", date.id, I18N.t("comments"), commentCount),
    isLocationOwner() ? "" : dateMenuItem("data-titles", date.id, I18N.t("titles"), titleCount),
    !isLocationOwner() && date.chatOpen ? dateMenuItem("data-event-chat", date.id, I18N.t("eventChat")) : "",
    dateMenuItem("data-gallery", date.id, I18N.t("gallery"), date.galleryCount),
    dateMapQuery(date) ? dateMenuItem("data-map", date.id, I18N.t("directions")) : "",
    date.schedule ? dateMenuItem("data-schedule", date.id, I18N.t("schedule")) : "",
    dateShowsPromo(date) ? dateMenuItem("data-promo", date.id, I18N.t("promo"), date.promoCount) : "",
    canSendVoteReminder(date) ? dateMenuItem("data-remind", date.id, I18N.t("sendVoteReminder")) : "",
    plannerMenuItems(date),
  ].join("");
  const menuLabel = escapeHtml(I18N.t("menu"));
  return `<div class="date-menu">
    <button type="button" class="btn ghost header-tool date-menu-btn" data-date-menu aria-expanded="false" aria-label="${menuLabel}" data-tip="${menuLabel}">
      <span class="date-menu-dots" aria-hidden="true"></span>
    </button>
    <div class="avatar-menu date-menu-list" hidden role="menu">${menuItems}</div>
  </div>`;
}

function renderCompactVote(date) {
  if (!canVote() || !dateAllowsVote(date)) return "";
  const note = !isLocationOwner() && dateShowsNotExpected(date) ? notExpectedNote("notExpected") : "";
  if (pollOpen(date) && !isLocationOwner()) return note ? `<div class="vote-row vote-row-compact">${note}</div>` : "";
  const locked = !dateAllowsVote(date);
  const buttons = ["yes", "maybe", "no"].map((c) => `
    <button type="button" data-id="${date.id}" data-choice="${c}" class="${c}${voteOnClass(date.myChoice, c, date.myProxy)}" ${locked ? "disabled" : ""}>${voteChoiceHTML(c)}</button>
  `).join("");
  return `<div class="vote-row vote-row-compact">${buttons}${note}</div>`;
}

function dateToolIcons(date) {
  const commentCount = (date.comments || []).length;
  const titleCount = (date.titles || []).length;
  return [
    dateToolBtn("data-comments", date.id, I18N.t("comments"), "comments", commentCount),
    isLocationOwner() ? "" : dateToolBtn("data-titles", date.id, I18N.t("titles"), "notes", titleCount),
    dateToolBtn("data-gallery", date.id, I18N.t("gallery"), "gallery", date.galleryCount),
    dateMapQuery(date) ? dateToolBtn("data-map", date.id, I18N.t("directions"), "map") : "",
    date.schedule ? dateToolBtn("data-schedule", date.id, I18N.t("schedule"), "schedule") : "",
    canSendVoteReminder(date) ? dateToolBtn("data-remind", date.id, I18N.t("sendVoteReminder"), "mail") : "",
  ].join("");
}

function dateChatTool(date) {
  return !isLocationOwner() && date.chatOpen
    ? dateToolBtn("data-event-chat", date.id, I18N.t("eventChat"), "chat", 0)
    : "";
}

function renderDateSummaryActions(date) {
  return `<div class="date-summary-actions">
    <div class="date-summary-tools">
      <div class="card-tools-icons">${dateToolIcons(date)}</div>
      <div class="card-tools-end">
        ${dateChatTool(date)}
        ${dateMenuHTML(date)}
      </div>
    </div>
    ${renderCompactVote(date)}
  </div>`;
}

function plannerCanManage(date) {
  return isPlanner() && dateIsMine(date);
}

function plannerCanFinalize(date) {
  return plannerCanManage(date) && date.status === "voting" && !date.pollOpen;
}

function plannerToolBtn(attrs, tip, tone, iconClass) {
  const label = escapeHtml(tip);
  return `<button type="button" class="btn ghost header-tool date-tool planner-tool ${tone}" ${attrs} data-tip="${label}" aria-label="${label}">
    <span class="planner-act-icon ${iconClass}" aria-hidden="true"></span>
  </button>`;
}

function plannerIconGroup(date) {
  if (!plannerCanManage(date)) return "";
  const finalize = plannerCanFinalize(date)
    ? `${plannerToolBtn(`data-planner-status="accepted" data-id="${date.id}"`, I18N.t("accept"), "ok", "accept")}
       ${plannerToolBtn(`data-planner-status="cancelled" data-id="${date.id}"`, I18N.t("cancelDate"), "warn", "cancel")}`
    : "";
  return `<div class="card-tools-planner">
    ${finalize}
    ${plannerToolBtn(`data-planner-delete="${date.id}"`, I18N.t("delete"), "danger", "trash")}
  </div>`;
}

function plannerMenuItems(date) {
  if (!plannerCanManage(date)) return "";
  const finalize = plannerCanFinalize(date)
    ? `<button type="button" class="btn ghost date-menu-act ok" data-planner-status="accepted" data-id="${date.id}" role="menuitem">${I18N.t("accept")}</button>
       <button type="button" class="btn ghost date-menu-act warn" data-planner-status="cancelled" data-id="${date.id}" role="menuitem">${I18N.t("cancelDate")}</button>`
    : "";
  return `${finalize}
    <button type="button" class="btn ghost date-menu-act danger" data-planner-delete="${date.id}" role="menuitem">${I18N.t("delete")}</button>`;
}

function renderDateTools(date) {
  return `<div class="card-tools">
    <div class="card-tools-icons">${dateToolIcons(date)}</div>
    <div class="card-tools-end">
      ${plannerIconGroup(date)}
      ${dateChatTool(date)}
      ${dateMenuHTML(date)}
    </div>
  </div>`;
}

function dateShowsPromo(d) {
  return d?.category === "concert";
}

function escapeHtml(s) {
  return String(s ?? "").replace(/[&<>"']/g, (ch) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  }[ch]));
}

function pollChoiceAnswered(choice) {
  return choice === "yes" || choice === "maybe" || choice === "no" || choice === "notExpected";
}

function overviewPollVote(d) {
  const options = d.options || [];
  const expected = options.filter((o) => o.myChoice !== "notExpected");
  const voted = expected.filter((o) => o.myChoice === "yes" || o.myChoice === "maybe" || o.myChoice === "no").length;
  return `${voted}/${expected.length}`;
}

function dateMoment(value) {
  const t = new Date(value).getTime();
  return Number.isFinite(t) ? t : 0;
}

function dateIsCurrent(d) {
  if (!d || d.status === "cancelled") return false;
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  const floor = start.getTime();
  if (d.pollOpen && (d.options || []).length) {
    return d.options.some((o) => dateMoment(o.endsAt || o.startsAt) >= floor);
  }
  return dateMoment(d.endsAt || d.startsAt) >= floor;
}

function dateIsUpcoming(d) {
  return !!(d && d.status !== "cancelled" && dateIsCurrent(d));
}

function dateHasEnded(d) {
  if (!d) return true;
  const now = Date.now();
  if (d.pollOpen && (d.options || []).length) {
    return d.options.every((o) => o.endsAt && dateMoment(o.endsAt) < now);
  }
  return !!(d.endsAt && dateMoment(d.endsAt) < now);
}

function startOfLocalDay(ts) {
  const d = new Date(ts);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

function addLocalDays(dayTs, n) {
  const d = new Date(dayTs);
  d.setDate(d.getDate() + n);
  return d.getTime();
}

function dateAnchorDay(d) {
  if (d.pollOpen && (d.options || []).length) {
    const ends = (d.options || []).map((o) => dateMoment(o.endsAt)).filter(Boolean);
    if (ends.length) return startOfLocalDay(Math.max(...ends));
  }
  if (d.endsAt) return startOfLocalDay(dateMoment(d.endsAt));
  return startOfLocalDay(dateMoment(d.startsAt));
}

function nextUpOngoing(d) {
  if (!d || dateHasEnded(d)) return false;
  const today = startOfLocalDay(Date.now());
  const startDay = startOfLocalDay(dateMoment(d.startsAt));
  if (startDay > today) return false;
  return dateIsCurrent(d) || startDay === today;
}

function visibleDates() {
  if (showPastDates) return dates || [];
  return (dates || []).filter(dateIsUpcoming);
}

function dateAllowsVote(d) {
  return !!(d && d.status !== "cancelled" && dateIsCurrent(d));
}

function userParticipates(d) {
  if (pollOpen(d)) {
    return (d.options || []).some((o) => o.myChoice === "yes" || o.myChoice === "maybe");
  }
  return d.myChoice === "yes" || d.myChoice === "maybe";
}

function hasAnswered(d) {
  if (isLocationOwner()) return pollChoiceAnswered(d.myChoice);
  if (pollOpen(d)) {
    const options = d.options || [];
    return options.length > 0 && options.every((o) => pollChoiceAnswered(o.myChoice));
  }
  return pollChoiceAnswered(d.myChoice);
}

function canVote() {
  return me?.role !== "ehemalige";
}

function isLocationOwner() {
  return me?.role === "location";
}

function isChoirDirector() {
  return me?.role === "chorleiter";
}

function canSendVoteReminder(date) {
  return isChoirDirector() && dateAllowsVote(date);
}

async function sendVoteReminder(id) {
  if (!id || !confirm(I18N.t("sendVoteReminderConfirm"))) return;
  const data = await api(`/api/dates/${encodeURIComponent(id)}/remind`, { method: "POST" });
  const sent = data.sent || 0;
  const failed = data.failed || 0;
  const msg = failed
    ? I18N.t("voteReminderPartial").replace("{n}", String(sent)).replace("{failed}", String(failed))
    : I18N.t("voteReminderSent").replace("{n}", String(sent));
  alert(msg);
}

function isLeadRoom(room) {
  return typeof room === "string" && room.startsWith("lead:");
}

function applyLeadChats(list) {
  leadChats = Array.isArray(list) ? list : [];
}

function leadChatLabel(c) {
  return c?.peer?.nickname || I18N.t("chatLeadFallback");
}

function primaryLeadChat() {
  if (!leadChats.length) return null;
  return leadChats.find((c) => unreadCount(c.room)) || leadChats[0];
}

function locationRequestDates() {
  return visibleDates().filter((d) => isLocationOwner() && !pollChoiceAnswered(d.myChoice));
}

function locationMyDates() {
  return visibleDates().filter((d) => !isLocationOwner() || pollChoiceAnswered(d.myChoice));
}

function locationBookingPending(d) {
  return !!(isLocationOwner() && dateIsCurrent(d) && d.status !== "cancelled" && !pollChoiceAnswered(d.myChoice));
}

function isPlanner() {
  return !!me?.planner;
}

function dateIsMine(date) {
  return !!(date?.mine || (me && date?.createdBy && date.createdBy === me.id));
}

function paintPlannerBar() {
  const bar = document.getElementById("planner-bar");
  if (bar) bar.hidden = !isPlanner() || isLocationOwner();
}

function renderPlannerTag(date) {
  const c = date?.creator;
  if (!c?.id) return "";
  return `<div class="planner-tag">
    ${Photo.html(c, "sm")}
    <span>
      <span class="planner-tag-label">${escapeHtml(I18N.t("planner"))}</span>
      <strong>${escapeHtml(c.nickname)}</strong>
    </span>
  </div>`;
}


function toISO(local) {
  if (!local) return "";
  return new Date(local).toISOString();
}

function plannerStartLocal() {
  return When.readPair(document.getElementById("planner-start-date"), document.getElementById("planner-start-time"));
}

function plannerEndLocal() {
  const endDate = document.getElementById("planner-end-date");
  const endTime = document.getElementById("planner-end-time");
  const date = endDate?.value || document.getElementById("planner-start-date")?.value || "";
  return When.joinWhen(date, endTime?.value);
}

function setPlannerWhen(startLocal, endLocal) {
  When.setPair(document.getElementById("planner-start-date"), document.getElementById("planner-start-time"), startLocal);
  When.setPair(document.getElementById("planner-end-date"), document.getElementById("planner-end-time"), endLocal);
}

function presetPlannerEnd() {
  const start = plannerStartLocal();
  if (!start) return;
  const current = plannerEndLocal();
  if (current && current !== plannerAutoEnd) return;
  const next = When.addHours(start, 3);
  if (!next) return;
  plannerAutoEnd = next;
  When.setPair(document.getElementById("planner-end-date"), document.getElementById("planner-end-time"), next);
}

function fillPlannerCategories() {
  const sel = document.getElementById("planner-category");
  if (!sel) return;
  const cur = sel.value || "event";
  sel.innerHTML = PLANNER_CATEGORIES.map((id) => `<option value="${id}">${escapeHtml(I18N.category(id))}</option>`).join("");
  sel.value = PLANNER_CATEGORIES.includes(cur) ? cur : "event";
}

function renderPlannerPollRows() {
  const box = document.getElementById("planner-poll-options");
  if (!box) return;
  box.innerHTML = plannerPollRows.map((row, i) => `
    <div class="planner-poll-row">
      <p class="label">${I18N.t("optionStart")}</p>
      ${When.rowHTML(row.startsAt, `data-planner-poll="${i}" data-field="start-date"`, `data-planner-poll="${i}" data-field="start-time" data-i18n-aria="whenTime" aria-label="${escapeHtml(I18N.t("whenTime"))}"`)}
      <p class="label">${I18N.t("optionEnd")}</p>
      ${When.rowHTML(row.endsAt, `data-planner-poll="${i}" data-field="end-date"`, `data-planner-poll="${i}" data-field="end-time" data-i18n-aria="whenTime" aria-label="${escapeHtml(I18N.t("whenTime"))}"`)}
      <button type="button" class="btn ghost" data-remove-planner-poll="${i}">${I18N.t("removePollOption")}</button>
    </div>`).join("");
  syncPlannerPollMode();
}

function syncPlannerPollMode() {
  const filled = [...document.querySelectorAll(".planner-poll-row")].filter((row) => (
    When.joinWhen(row.querySelector("[data-field=start-date]")?.value, row.querySelector("[data-field=start-time]")?.value)
  )).length;
  const pollMode = filled >= 2;
  const startWrap = document.getElementById("planner-start-wrap");
  const endWrap = document.getElementById("planner-end-wrap");
  const startDate = document.getElementById("planner-start-date");
  const startTime = document.getElementById("planner-start-time");
  if (startWrap) startWrap.hidden = pollMode;
  if (endWrap) endWrap.hidden = pollMode;
  if (startDate) startDate.required = !pollMode;
  if (startTime) startTime.required = !pollMode;
}

function readPlannerPollRows() {
  return [...document.querySelectorAll(".planner-poll-row")].map((row) => {
    const start = When.joinWhen(row.querySelector("[data-field=start-date]")?.value, row.querySelector("[data-field=start-time]")?.value);
    const endDate = row.querySelector("[data-field=end-date]")?.value || row.querySelector("[data-field=start-date]")?.value || "";
    const end = When.joinWhen(endDate, row.querySelector("[data-field=end-time]")?.value);
    return {
      startsAt: start ? toISO(start) : "",
      endsAt: end ? toISO(end) : "",
    };
  }).filter((r) => r.startsAt);
}

const NEEDED_ROLES = ["band", "orchestra"];
let plannerNeeded = { band: [], orchestra: [] };

function plannerPeopleForRole(role) {
  return (directory || [])
    .filter((u) => u.role === role)
    .slice()
    .sort((a, b) => String(a.nickname || "").localeCompare(String(b.nickname || ""), undefined, { sensitivity: "base" }));
}

function plannerRoleOn(role) {
  if (me?.role === "chorleiter") {
    return !!document.querySelector(`input[name=planner-role][value="${role}"]:checked`);
  }
  return me?.role === role;
}

function resetPlannerNeeded() {
  plannerNeeded = { band: [], orchestra: [] };
  for (const role of NEEDED_ROLES) {
    plannerNeeded[role] = plannerPeopleForRole(role).map((u) => u.id);
  }
}

function paintPlannerNeeded() {
  for (const role of NEEDED_ROLES) {
    const box = document.getElementById(`planner-needed-${role}`);
    if (!box) continue;
    const on = plannerRoleOn(role);
    box.hidden = !on;
    if (!on) {
      box.innerHTML = "";
      continue;
    }
    const selected = new Set(plannerNeeded[role] || []);
    const people = plannerPeopleForRole(role);
    const label = role === "band" ? I18N.t("neededBand") : I18N.t("neededOrchestra");
    box.innerHTML = `<p class="label">${escapeHtml(label)}</p><p class="muted">${escapeHtml(I18N.t("neededHint"))}</p><div class="planner-checks">${
      people.map((u) => `<label><input type="checkbox" data-planner-needed="${role}" value="${escapeHtml(u.id)}" ${selected.has(u.id) ? "checked" : ""} /> ${escapeHtml(u.nickname)}${u.subrole ? ` · ${escapeHtml(I18N.subrole(u.subrole))}` : ""}</label>`).join("")
    }</div>`;
  }
}

function syncPlannerNeededFromDom() {
  for (const role of NEEDED_ROLES) {
    const box = document.getElementById(`planner-needed-${role}`);
    if (!box || box.hidden) continue;
    plannerNeeded[role] = [...box.querySelectorAll("input[data-planner-needed]:checked")].map((el) => el.value);
  }
}

function readPlannerNeeded() {
  syncPlannerNeededFromDom();
  const roles = NEEDED_ROLES.filter((role) => plannerRoleOn(role));
  if (!roles.length) return null;
  return { roles, ids: roles.flatMap((role) => plannerNeeded[role] || []) };
}

function resetPlannerForm() {
  const title = document.getElementById("planner-title");
  if (!title) return;
  title.value = "";
  plannerAutoEnd = "";
  setPlannerWhen("", "");
  fillPlannerLocationSelect("");
  document.getElementById("planner-location").value = "";
  document.getElementById("planner-notes").value = "";
  document.getElementById("planner-bring-mic").checked = false;
  document.getElementById("planner-bring-cable").checked = false;
  document.getElementById("planner-bring-stand").checked = false;
  const none = document.querySelector("input[name=planner-dress][value='']");
  if (none) none.checked = true;
  document.querySelectorAll("input[name=planner-role]").forEach((el) => {
    el.checked = el.value === "choir";
  });
  document.getElementById("planner-roles-wrap").hidden = me?.role !== "chorleiter";
  resetPlannerNeeded();
  paintPlannerNeeded();
  plannerPollRows = [{ startsAt: "", endsAt: "", autoEnd: "" }, { startsAt: "", endsAt: "", autoEnd: "" }];
  fillPlannerCategories();
  renderPlannerPollRows();
  showError(document.getElementById("planner-error"), "");
}

async function openPlannerDialog() {
  try {
    await loadDirectory();
  } catch {
    directory = directory || [];
  }
  try {
    await loadLocations();
  } catch {
    locations = locations || [];
  }
  resetPlannerForm();
  document.getElementById("planner-dialog").showModal();
}

function fillPlannerLocationSelect(selected) {
  const sel = document.getElementById("planner-location-id");
  if (!sel) return;
  const cur = selected !== undefined ? selected : sel.value;
  sel.innerHTML = `<option value="">${escapeHtml(I18N.t("locationCustom"))}</option>` +
    (locations || []).map((loc) => `<option value="${escapeHtml(loc.id)}">${escapeHtml(loc.name)}${loc.address ? ` · ${escapeHtml(loc.address)}` : ""}</option>`).join("");
  sel.value = cur || "";
}

function applyPlannerLocation() {
  const id = document.getElementById("planner-location-id")?.value || "";
  const loc = (locations || []).find((l) => l.id === id);
  const input = document.getElementById("planner-location");
  if (!input || !loc) return;
  input.value = [loc.name, loc.address].filter(Boolean).join(", ");
}

async function loadLocations() {
  const data = await api("/api/locations");
  locations = data.locations || [];
}

function canUseChatRoom(room) {
  if (!me || isLocationOwner() || !CHAT_ROOMS.includes(room)) return false;
  if (me.role === "chorleiter") return true;
  if (me.role === "ehemalige") return room === "choir";
  return me.role === room;
}

function isDMRoom(room) {
  return typeof room === "string" && room.startsWith("dm:");
}

const DM_STORE_KEY = "spirit-dm";
const DM_STORE_MAX = 400;

function dmStoreKey() {
  return me?.id ? `${DM_STORE_KEY}:${me.id}` : "";
}

function loadDMStore() {
  const key = dmStoreKey();
  if (!key) return {};
  try {
    const data = JSON.parse(localStorage.getItem(key) || "{}");
    return data && typeof data === "object" && !Array.isArray(data) ? data : {};
  } catch {
    return {};
  }
}

function saveDMStore(data) {
  const key = dmStoreKey();
  if (!key) return;
  try {
    localStorage.setItem(key, JSON.stringify(data));
  } catch {}
}

function mergeDMMessages(...lists) {
  const byId = new Map();
  for (const list of lists) {
    for (const m of list || []) {
      if (!m?.id) continue;
      byId.set(m.id, { ...(byId.get(m.id) || {}), ...m });
    }
  }
  return [...byId.values()].sort((a, b) => {
    const ta = new Date(a.createdAt).getTime();
    const tb = new Date(b.createdAt).getTime();
    if (ta !== tb) return ta - tb;
    return String(a.id).localeCompare(String(b.id));
  }).slice(-DM_STORE_MAX);
}

function rememberedDM(room) {
  if (!isDMRoom(room)) return { messages: [], peer: null };
  const entry = loadDMStore()[room];
  return {
    messages: Array.isArray(entry?.messages) ? entry.messages : [],
    peer: entry?.peer && entry.peer.id ? entry.peer : null,
  };
}

function rememberDMMessages(room, messages, peer) {
  if (!isDMRoom(room) || !me) return;
  const store = loadDMStore();
  const prev = store[room] || {};
  const nextPeer = peer?.id
    ? { id: peer.id, nickname: peer.nickname || prev.peer?.nickname || "" }
    : (prev.peer || null);
  store[room] = { peer: nextPeer, messages: mergeDMMessages(prev.messages, messages) };
  saveDMStore(store);
}

function persistOpenDM() {
  if (!isDMRoom(chatRoom)) return;
  rememberDMMessages(chatRoom, chatMessages, chatPeer);
}

function dmPeerId(room) {
  if (!isDMRoom(room) || !me) return "";
  const rest = room.slice(3);
  const i = rest.indexOf(":");
  if (i < 1) return "";
  const a = rest.slice(0, i);
  const b = rest.slice(i + 1);
  if (me.id === a) return b;
  if (me.id === b) return a;
  return "";
}

function primaryChatRoom() {
  if (isLocationOwner()) return primaryLeadChat()?.room || "";
  return CHAT_ROOMS.find((room) => canUseChatRoom(room)) || "";
}

function needsVote(d) {
  return !!(canVote() && dateIsCurrent(d) && d.status !== "cancelled" && !hasAnswered(d));
}

function defaultFocusedDateId() {
  const shown = visibleDates();
  if (isLocationOwner()) {
    const pending = locationRequestDates()[0];
    if (pending) return pending.id;
  }
  const next = shown.find((d) => dateIsUpcoming(d));
  if (next) return next.id;
  return shown.length ? shown[0].id : "";
}

function focusedDateIndex() {
  const shown = visibleDates();
  const i = shown.findIndex((d) => d.id === focusedDateId);
  return i >= 0 ? i : 0;
}

function nextParticipatingDate() {
  const pool = (dates || [])
    .filter((d) => d && d.status === "accepted" && userParticipates(d))
    .slice()
    .sort((a, b) => dateMoment(a.startsAt) - dateMoment(b.startsAt));
  if (!pool.length) return null;
  const ongoing = pool.filter(nextUpOngoing);
  if (ongoing.length) return ongoing[0];
  const today = startOfLocalDay(Date.now());
  const done = pool.filter((d) => startOfLocalDay(dateMoment(d.startsAt)) <= today && !nextUpOngoing(d));
  if (!done.length) return pool.find((d) => startOfLocalDay(dateMoment(d.startsAt)) > today) || null;
  const last = done[done.length - 1];
  const followDay = addLocalDays(dateAnchorDay(last), 1);
  const successor = pool.find((d) => startOfLocalDay(dateMoment(d.startsAt)) === followDay);
  if (successor) return successor;
  if (today <= followDay) return last;
  return pool.find((d) => startOfLocalDay(dateMoment(d.startsAt)) > followDay) || null;
}

function mapsSearchURL(location) {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(String(location || "").trim())}`;
}

function dateMapQuery(date) {
  const text = String(date?.location || "").trim();
  if (text) return text;
  const venue = date?.venue;
  if (!venue) return "";
  return [venue.name, venue.address].filter(Boolean).join(", ");
}

function openDateMap(id) {
  const date = dates.find((d) => d.id === id);
  const query = dateMapQuery(date);
  if (!query) return;
  window.open(mapsSearchURL(query), "_blank", "noopener,noreferrer");
}

let showAllChannels = false;

function canAssignChannels() {
  return me?.role === "technician";
}

function canHaveChannel() {
  return ["choir", "chorleiter", "band", "orchestra", "ehemalige"].includes(me?.role);
}

function seesChannelFold() {
  return canAssignChannels() || canHaveChannel();
}

function channelShowAllToggle() {
  return `<label class="channel-show-all">
    <input type="checkbox" id="show-all-channels" ${showAllChannels ? "checked" : ""} />
    ${escapeHtml(I18N.t("showAllChannels"))}
  </label>`;
}

function collectOwnChannelDrafts(box) {
  const dirty = {};
  if (!box) return dirty;
  box.querySelectorAll("form[data-channel] input[name=comment].dirty").forEach((input) => {
    const n = Number(input.closest("form").dataset.channel);
    if (input.value !== savedChannelComment(n)) dirty[String(n)] = input.value;
  });
  return dirty;
}

function ownChannelForm(ch, dirty) {
  const draft = Object.hasOwn(dirty, String(ch.number));
  const value = draft ? dirty[String(ch.number)] : (ch.comment || "");
  return `
    <form class="my-channel" data-channel="${ch.number}">
      <strong>${I18N.t("channel")} ${ch.number}</strong>
      <label>
        <span class="visually-hidden">${I18N.t("channelComment")}</span>
        <input name="comment" maxlength="200" value="${escapeHtml(value)}" placeholder="${escapeHtml(I18N.t("channelComment"))}" class="${draft ? "dirty" : ""}" />
      </label>
      <button type="button" class="btn ghost v48-btn${ch.v48 ? " on" : ""}" data-channel-v48="${ch.number}" aria-pressed="${ch.v48 ? "true" : "false"}">${I18N.t("channel48v")}</button>
    </form>`;
}

function paintMyChannels() {
  const fold = document.getElementById("fold-channels");
  const box = document.getElementById("my-channels");
  if (box) box.classList.toggle("mixer-desk", canAssignChannels() || showAllChannels);
  if (canAssignChannels()) {
    paintMixerDesk();
    return;
  }
  const header = document.getElementById("who-channels");
  const mine = me?.channels || [];
  const dirty = collectOwnChannelDrafts(box);
  if (fold) fold.hidden = !seesChannelFold();
  if (showAllChannels) {
    paintAllChannelsDesk(dirty);
    return;
  }
  if (header) {
    header.hidden = mine.length === 0;
    header.textContent = mine.map((ch) => {
      const note = ch.comment ? ` · ${ch.comment}` : "";
      const v48 = ch.v48 ? ` · ${I18N.t("channel48v")}` : "";
      return `${I18N.t("channel")} ${ch.number}${note}${v48}`;
    }).join(" · ");
  }
  if (box) {
    box.innerHTML = channelShowAllToggle()
      + (mine.length ? mine.map((ch) => ownChannelForm(ch, dirty)).join("") : "")
      + `<p id="channel-error" class="error" hidden></p>`;
  }
}

function paintAllChannelsDesk(dirty) {
  const header = document.getElementById("who-channels");
  const box = document.getElementById("my-channels");
  const fold = document.getElementById("fold-channels");
  if (!box) return;
  const channels = mixer.channels || [];
  const assigned = channels.filter((ch) => ch.userId).length;
  const q = (document.getElementById("channel-all-search")?.value || "").trim().toLowerCase();
  if (header) {
    header.hidden = false;
    header.textContent = `${I18N.t("channels")} · ${assigned}/${channels.length || 96}`;
  }
  if (fold) fold.hidden = false;
  const mine = new Set((me?.channels || []).map((ch) => ch.number));
  const rows = channels.filter((ch) => {
    if (!q) return true;
    const hay = `${ch.number} ${ch.nickname || ""} ${ch.comment || ""} ${I18N.role(ch.role || "")}${ch.v48 ? " 48v" : ""}`.toLowerCase();
    return hay.includes(q);
  }).map((ch) => {
    const own = mine.has(ch.number) || (!!me?.id && ch.userId === me.id);
    const who = ch.nickname
      ? `${escapeHtml(ch.nickname)}${ch.role ? ` · ${escapeHtml(I18N.role(ch.role))}` : ""}`
      : `<span class="muted">${escapeHtml(I18N.t("channelNone"))}</span>`;
    if (own) {
      const draft = Object.hasOwn(dirty, String(ch.number));
      const value = draft ? dirty[String(ch.number)] : (ch.comment || "");
      return `<tr>
        <td>${ch.number}</td>
        <td>${who}</td>
        <td>
          <form class="channel-inline" data-channel="${ch.number}">
            <label>
              <span class="visually-hidden">${I18N.t("channelComment")}</span>
              <input name="comment" maxlength="200" value="${escapeHtml(value)}" placeholder="${escapeHtml(I18N.t("channelComment"))}" class="${draft ? "dirty" : ""}" />
            </label>
          </form>
        </td>
        <td><button type="button" class="btn ghost v48-btn${ch.v48 ? " on" : ""}" data-channel-v48="${ch.number}" aria-pressed="${ch.v48 ? "true" : "false"}">${I18N.t("channel48v")}</button></td>
      </tr>`;
    }
    return `<tr>
      <td>${ch.number}</td>
      <td>${who}</td>
      <td>${ch.comment ? escapeHtml(ch.comment) : "—"}</td>
      <td>${ch.v48 ? `<span class="v48-btn on">${escapeHtml(I18N.t("channel48v"))}</span>` : "—"}</td>
    </tr>`;
  }).join("");
  box.innerHTML = `
    ${channelShowAllToggle()}
    <label class="mixer-search-label" for="channel-all-search">${I18N.t("search")}</label>
    <input id="channel-all-search" type="search" autocomplete="off" value="${escapeHtml(q)}" />
    <div class="mixer-wrap">
      <table class="roster mixer-table">
        <thead><tr>
          <th>${I18N.t("channel")}</th>
          <th>${I18N.t("person")}</th>
          <th>${I18N.t("channelComment")}</th>
          <th>${I18N.t("channel48v")}</th>
        </tr></thead>
        <tbody>${rows || `<tr><td colspan="4" class="muted">${I18N.t("archivePickEmpty")}</td></tr>`}</tbody>
      </table>
    </div>
    <p id="channel-error" class="error" hidden></p>`;
}

function mixerPeople() {
  return mixer.people || [];
}

function savedMixerComment(n) {
  return (mixer.channels || []).find((ch) => ch.number === n)?.comment || "";
}

function paintMixerDesk() {
  const fold = document.getElementById("fold-channels");
  const header = document.getElementById("who-channels");
  const box = document.getElementById("my-channels");
  if (!box) return;
  const channels = mixer.channels || [];
  const assigned = channels.filter((ch) => ch.userId).length;
  const q = (document.getElementById("mixer-search")?.value || "").trim().toLowerCase();
  const dirty = {};
  box.querySelectorAll("[data-mixer-comment].dirty").forEach((input) => {
    const n = Number(input.dataset.mixerComment);
    if (input.value !== savedMixerComment(n)) dirty[String(n)] = input.value;
  });
  if (header) {
    header.hidden = false;
    header.textContent = `${I18N.t("channels")} · ${assigned}/${channels.length || 96}`;
  }
  const people = mixerPeople();
  const rows = channels.filter((ch) => {
    if (!q) return true;
    const hay = `${ch.number} ${ch.nickname || ""} ${ch.comment || ""} ${I18N.role(ch.role || "")}${ch.v48 ? " 48v" : ""}`.toLowerCase();
    return hay.includes(q);
  }).map((ch) => {
    const draft = Object.hasOwn(dirty, String(ch.number));
    const value = draft ? dirty[String(ch.number)] : (ch.comment || "");
    const opts = [`<option value="">${I18N.t("channelNone")}</option>`]
      .concat(people.map((u) => `<option value="${u.id}" ${u.id === ch.userId ? "selected" : ""}>${escapeHtml(u.nickname)} · ${escapeHtml(I18N.role(u.role))}</option>`))
      .join("");
    return `<tr>
      <td>${ch.number}</td>
      <td><select data-mixer-user="${ch.number}">${opts}</select></td>
      <td><input data-mixer-comment="${ch.number}" maxlength="200" value="${escapeHtml(value)}" placeholder="${escapeHtml(I18N.t("channelComment"))}" class="${draft ? "dirty" : ""}" /></td>
      <td><button type="button" class="btn ghost v48-btn${ch.v48 ? " on" : ""}" data-mixer-v48="${ch.number}" aria-pressed="${ch.v48 ? "true" : "false"}">${I18N.t("channel48v")}</button></td>
    </tr>`;
  }).join("");
  if (fold) fold.hidden = false;
  box.innerHTML = `
    <p class="muted mixer-lede">${I18N.t("channelsAssignHint")}</p>
    <label class="mixer-search-label" for="mixer-search">${I18N.t("search")}</label>
    <input id="mixer-search" type="search" autocomplete="off" value="${escapeHtml(q)}" />
    <div class="mixer-wrap">
      <table class="roster mixer-table">
        <thead><tr>
          <th>${I18N.t("channel")}</th>
          <th>${I18N.t("person")}</th>
          <th>${I18N.t("channelComment")}</th>
          <th>${I18N.t("channel48v")}</th>
        </tr></thead>
        <tbody>${rows || `<tr><td colspan="4" class="muted">${I18N.t("archivePickEmpty")}</td></tr>`}</tbody>
      </table>
    </div>
    <p id="channel-error" class="error" hidden></p>`;
}

async function loadMixer() {
  if (!seesChannelFold()) {
    mixer = { channels: [], people: [] };
    return;
  }
  try {
    const data = await api("/api/channels");
    mixer.channels = data.channels || [];
    mixer.people = data.people || [];
  } catch {
    mixer = { channels: [], people: [] };
  }
  paintMyChannels();
}

async function saveMixerChannel(number, v48) {
  const userEl = document.querySelector(`[data-mixer-user="${number}"]`);
  const commentEl = document.querySelector(`[data-mixer-comment="${number}"]`);
  const v48El = document.querySelector(`[data-mixer-v48="${number}"]`);
  if (!userEl || !commentEl) return;
  const nextV48 = typeof v48 === "boolean" ? v48 : v48El?.getAttribute("aria-pressed") === "true";
  showError(document.getElementById("channel-error"), "");
  const data = await api(`/api/channels/${number}`, {
    method: "PATCH",
    body: JSON.stringify({ userId: userEl.value, comment: commentEl.value, v48: !!nextV48 }),
  });
  const idx = (mixer.channels || []).findIndex((c) => c.number === number);
  if (idx >= 0) mixer.channels[idx] = data.channel;
  if (v48El) {
    v48El.classList.toggle("on", !!data.channel.v48);
    v48El.setAttribute("aria-pressed", data.channel.v48 ? "true" : "false");
  }
  commentEl.classList.remove("dirty");
  const header = document.getElementById("who-channels");
  if (header) {
    const assigned = (mixer.channels || []).filter((ch) => ch.userId).length;
    header.textContent = `${I18N.t("channels")} · ${assigned}/${(mixer.channels || []).length || 96}`;
  }
}

function jumpToDate(id) {
  if (!visibleDates().some((d) => d.id === id)) return;
  focusedDateId = id;
  render();
  const nav = document.getElementById("date-nav");
  const card = document.getElementById(`date-${id}`);
  const target = nav || card?.closest(".card") || datesEl;
  card?.closest(".card")?.classList.add("flash");
  target?.scrollIntoView({ behavior: "smooth", block: "start" });
  setTimeout(() => card?.closest(".card")?.classList.remove("flash"), 1600);
}

function prefersLessMotion() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function finishDateFlip() {
  if (!dateFlip) return;
  if (dateFlip.timer) window.clearTimeout(dateFlip.timer);
  dateFlip.outgoing?.remove();
  datesEl.classList.remove("is-flipping");
  datesEl.querySelector(".card.date-flip-in")?.classList.remove("date-flip-in", "from-left", "from-right");
  dateFlip = null;
}

function stepFocusedDate(delta) {
  const shown = visibleDates();
  if (!shown.length) return;
  if (!shown.some((d) => d.id === focusedDateId)) {
    focusedDateId = defaultFocusedDateId();
  }
  const next = focusedDateIndex() + delta;
  if (next < 0 || next >= shown.length) return;
  const top = window.scrollY;
  focusedDateId = shown[next].id;
  renderSpirit();
  renderNextUp();
  renderRequests();
  renderOverview();
  emptyEl.hidden = true;
  paintDateNav();
  if (dateFlip) finishDateFlip();
  const outgoing = datesEl.querySelector(".card");
  if (!outgoing || prefersLessMotion()) {
    renderDates();
    window.scrollTo(0, top);
    return;
  }
  const wrap = document.createElement("div");
  wrap.innerHTML = renderDate(shown[next]);
  const incoming = wrap.firstElementChild;
  if (!incoming) {
    renderDates();
    window.scrollTo(0, top);
    return;
  }
  incoming.classList.add("date-flip-in", delta > 0 ? "from-right" : "from-left");
  outgoing.classList.add("date-flip-out", delta > 0 ? "to-left" : "to-right");
  datesEl.classList.add("is-flipping");
  datesEl.appendChild(incoming);
  bindDateFolds();
  bindRosterFolds();
  const done = () => {
    if (dateFlip?.outgoing !== outgoing) return;
    finishDateFlip();
  };
  incoming.addEventListener("animationend", done, { once: true });
  dateFlip = { outgoing, timer: window.setTimeout(done, 520) };
  window.scrollTo(0, top);
}

function overviewRowHTML(d) {
  const when = pollOpen(d) ? `${formatWhen(d.startsAt)} · ${I18N.t("poll")}` : formatWhen(d.startsAt);
  const vote = !canVote()
    ? ""
    : !isLocationOwner() && pollOpen(d)
      ? `<span class="badge voting">${escapeHtml(overviewPollVote(d))}</span>`
      : `<span class="badge ${d.myChoice}">${voteChoiceHTML(d.myChoice)}</span>`;
  const pending = needsVote(d);
  const current = d.id === focusedDateId ? " current" : "";
  return `<button type="button" class="overview-item${pending ? " needs-vote" : ""}${locationBookingPending(d) ? " booking-pending" : ""}${current}" data-jump="${d.id}"${pending ? ` title="${escapeHtml(I18N.t(isLocationOwner() ? "locationBooking" : "voteNeeded"))}"` : ""}>
    <div>
      <strong>${escapeHtml(d.title)}</strong>
      ${renderPlannerTag(d)}
      <p>${escapeHtml(when)} · ${escapeHtml(I18N.category(d.category))}${d.location ? ` · ${escapeHtml(d.location)}` : ""}</p>
    </div>
    <div class="overview-item-meta">
      ${isLocationOwner() ? "" : moodHTML(d)}
      ${feeHTML(d, "date-fee-compact")}
      <span class="badge ${d.status}">${I18N.status(d.status)}</span>
      ${vote}
    </div>
  </button>`;
}

function paintLocationHome() {
  const owner = isLocationOwner();
  const requests = document.getElementById("fold-requests");
  if (requests) requests.hidden = !owner;
  const next = document.getElementById("fold-next");
  if (next && owner) next.hidden = true;
  const spirit = document.getElementById("fold-spirit");
  if (spirit && owner) spirit.hidden = true;
  const channels = document.getElementById("fold-channels");
  if (channels && owner) channels.hidden = true;
  document.querySelectorAll("#app-tabs [data-tab], #top-actions [data-tab]").forEach((btn) => {
    if (["archive", "gallery", "propose", "proposals"].includes(btn.dataset.tab)) {
      btn.hidden = owner;
    }
  });
  const chatTabs = document.getElementById("chat-tabs");
  if (chatTabs && owner && leadChats.length <= 1) chatTabs.hidden = true;
}

function renderRequests() {
  const fold = document.getElementById("fold-requests");
  const list = document.getElementById("request-list");
  const empty = document.getElementById("request-empty");
  if (!fold || !list || !empty) return;
  if (!isLocationOwner()) {
    fold.hidden = true;
    list.innerHTML = "";
    return;
  }
  fold.hidden = false;
  const rows = locationRequestDates();
  empty.hidden = rows.length > 0;
  list.hidden = rows.length === 0;
  list.innerHTML = rows.map(overviewRowHTML).join("");
}

function renderNextUp() {
  if (isLocationOwner()) {
    const fold = document.getElementById("fold-next");
    if (fold) fold.hidden = true;
    return;
  }
  const fold = document.getElementById("fold-next");
  const box = document.getElementById("next-up");
  const next = nextParticipatingDate();
  if (!next) {
    if (fold) fold.hidden = true;
    box.innerHTML = "";
    return;
  }
  const when = pollOpen(next)
    ? I18N.t("severalTimes") + (next.location ? " · " + next.location : "")
    : formatRange(next);
  if (fold) fold.hidden = false;
  box.innerHTML = `
    ${moodHTML(next)}
    <div class="next-up-row">
      <div>
        <strong>${escapeHtml(next.title)}</strong>
        ${renderPlannerTag(next)}
        <p class="when">${escapeHtml(when)}</p>
        <p class="muted">${escapeHtml(I18N.category(next.category))}</p>
      </div>
      <div class="next-up-actions">
        <button type="button" class="btn ghost" data-jump="${next.id}">${I18N.t("toDate")}</button>
        ${next.location ? `<a class="btn ghost" href="${mapsSearchURL(next.location)}" target="_blank" rel="noopener noreferrer">${I18N.t("directions")}</a>` : ""}
        <button type="button" class="btn ghost" data-comments="${next.id}">${I18N.t("comments")}</button>
        <button type="button" class="btn ghost" data-titles="${next.id}">${I18N.t("titles")}</button>
        <button type="button" class="btn ghost" data-event-chat="${next.id}">${I18N.t("chatBrand")}</button>
        <button type="button" class="btn ghost" data-gallery="${next.id}">${I18N.t("gallery")}${next.galleryCount ? ` (${next.galleryCount})` : ""}</button>
        ${dateShowsPromo(next) ? `<button type="button" class="btn ghost" data-promo="${next.id}">${I18N.t("promo")}${next.promoCount ? ` (${next.promoCount})` : ""}</button>` : ""}
      </div>
    </div>
    ${next.schedule ? `<div class="schedule-box">
      <p class="label">${I18N.t("schedule")}</p>
      <p class="schedule-text">${escapeHtml(next.schedule)}</p>
    </div>` : ""}`;
}

function renderOverview() {
  const list = document.getElementById("overview-list");
  const empty = document.getElementById("overview-empty");
  const rows = isLocationOwner() ? locationMyDates() : visibleDates();
  empty.hidden = rows.length > 0;
  empty.setAttribute("data-i18n", showPastDates ? "noDatesYet" : "noUpcoming");
  empty.textContent = I18N.t(showPastDates ? "noDatesYet" : "noUpcoming");
  list.hidden = rows.length === 0;
  list.innerHTML = rows.map(overviewRowHTML).join("");
}

function spiritLeaders(rank) {
  if (rank?.leaders?.length) return rank.leaders;
  return rank?.leader ? [rank.leader] : [];
}

function canSeeSpirit() {
  return me?.role === "choir" || me?.role === "chorleiter" || me?.role === "ehemalige";
}

function spiritPresencePct(yes, events) {
  if (typeof yes === "number" && events > 0) {
    return Math.round((yes / events) * 100);
  }
  return null;
}

function spiritMinePct(rank) {
  if (typeof rank?.myYes === "number") {
    return spiritPresencePct(rank.myYes, rank.events);
  }
  if (typeof rank?.participation === "number" && rank.events > 0) {
    return Math.round(rank.participation * 100);
  }
  return null;
}

function spiritStatHTML(pct, extraClass = "") {
  if (pct === null) return "";
  return `<div class="spirit-stat${extraClass ? ` ${extraClass}` : ""}">
        <span class="spirit-mine-label">${I18N.t("presence")}</span>
        <strong class="spirit-score">${pct}%</strong>
      </div>`;
}

function renderSpirit() {
  const fold = document.getElementById("fold-spirit");
  const box = document.getElementById("spirit");
  const leaders = spiritLeaders(ranking);
  if (!canSeeSpirit() || !leaders.length) {
    if (fold) fold.hidden = true;
    if (box) box.innerHTML = "";
    return;
  }
  const events = ranking.events || leaders[0].events || 0;
  const leaderPcts = leaders.map((leader) => spiritPresencePct(leader.yes, leader.events || events));
  const sharedPct = leaderPcts.length && leaderPcts.every((pct) => pct === leaderPcts[0]) ? leaderPcts[0] : null;
  const people = leaders.map((leader, i) => `
      <div class="spirit-person">
        <strong>${escapeHtml(leader.nickname)}</strong>
        <span>${escapeHtml(I18N.subrole(leader.subrole))}</span>
        ${sharedPct === null ? spiritStatHTML(leaderPcts[i]) : ""}
      </div>`).join("");
  if (fold) fold.hidden = false;
  box.innerHTML = `
    <div class="spirit-row">
      <div class="spirit-leader">
        ${people}
        ${spiritStatHTML(sharedPct, "spirit-lead-stat")}
      </div>
      <div class="spirit-mine">${spiritStatHTML(spiritMinePct(ranking))}</div>
    </div>`;
}

function paintDateNav() {
  const nav = document.getElementById("date-nav");
  const titleEl = document.getElementById("date-nav-title");
  const labelEl = document.getElementById("date-nav-label");
  const prev = document.getElementById("date-prev");
  const next = document.getElementById("date-next");
  const shown = visibleDates();
  if (!shown.length) {
    if (nav) nav.hidden = true;
    return;
  }
  const i = focusedDateIndex();
  const d = shown[i];
  if (nav) nav.hidden = false;
  if (titleEl) titleEl.textContent = d.title || "";
  if (labelEl) labelEl.textContent = `${i + 1} / ${shown.length}`;
  if (prev) prev.disabled = i <= 0;
  if (next) next.disabled = i >= shown.length - 1;
}

function renderDates() {
  finishDateFlip();
  const shown = visibleDates();
  if (!shown.length) {
    focusedDateId = "";
    datesEl.innerHTML = "";
    paintDateNav();
    return;
  }
  if (!shown.some((d) => d.id === focusedDateId)) {
    focusedDateId = defaultFocusedDateId();
  }
  datesEl.innerHTML = renderDate(shown[focusedDateIndex()]);
  bindDateFolds();
  bindRosterFolds();
  paintDateNav();
}

function render() {
  const shown = visibleDates();
  if (!shown.length) {
    focusedDateId = "";
  } else if (!shown.some((d) => d.id === focusedDateId)) {
    focusedDateId = defaultFocusedDateId();
  }
  paintLocationHome();
  renderSpirit();
  renderNextUp();
  renderRequests();
  renderOverview();
  renderDates();
  emptyEl.hidden = shown.length > 0;
  if (commentDateId && document.getElementById("comment-dialog").open) {
    fillCommentDialog(dates.find((d) => d.id === commentDateId));
  }
}

function fillCommentDialog(date) {
  const list = document.getElementById("comment-list");
  if (!date) {
    list.innerHTML = `<p class="muted">${I18N.t("dateNotFound")}</p>`;
    return;
  }
  document.getElementById("comment-title").textContent = date.title;
  const items = date.comments || [];
  list.innerHTML = items.length
    ? items.map((c) => `
      <article class="comment-card">
        <p class="meta">${escapeHtml(c.nickname)} · ${escapeHtml(formatWhen(c.createdAt))}</p>
        <p>${escapeHtml(c.text)}</p>
      </article>`).join("")
    : `<p class="muted">${I18N.t("noComments")}</p>`;
}

function archiveFileURL(id, file) {
  if (!file?.id) return "#";
  const q = new URLSearchParams();
  if (file.updatedAt) q.set("v", file.updatedAt);
  const qs = q.toString();
  return `/api/archive/${encodeURIComponent(id)}/files/${encodeURIComponent(file.id)}${qs ? `?${qs}` : ""}`;
}

function archiveRoleLabel(role) {
  const id = String(role || "").trim();
  if (!id) return "";
  if (["choir", "chorleiter", "band", "orchestra", "technician", "ehemalige"].includes(id)) return I18N.role(id);
  return id;
}

function archiveFileLabel(file, kindLabel) {
  const bits = [kindLabel];
  const role = archiveRoleLabel(file.role);
  if (role) bits.push(role);
  if (file.name) bits.push(file.name);
  return bits.join(" · ");
}

function archiveFileAttrs(id, file) {
  return `data-item="${escapeHtml(id)}" data-file="${escapeHtml(file.id)}" data-name="${escapeHtml(file.name || "")}" data-mime="${escapeHtml(file.mime || "")}"`;
}

function archiveCanOpenWith() {
  try {
    if (navigator.maxTouchPoints > 0) return true;
    return window.matchMedia("(pointer: coarse)").matches;
  } catch {
    return false;
  }
}

function canTrashArchive() {
  return !!me?.archiver;
}

function archiveFileToolsHTML(id, file) {
  const url = archiveFileURL(id, file);
  const attrs = archiveFileAttrs(id, file);
  const open = escapeHtml(I18N.t("fileOpen"));
  const openWith = escapeHtml(I18N.t("fileOpenWith"));
  const download = escapeHtml(I18N.t("fileDownload"));
  const share = archiveCanOpenWith()
    ? `<button type="button" class="btn ghost archive-file-tool archive-open-with-btn" data-archive-open-with ${attrs} aria-label="${openWith}" title="${openWith}"></button>`
    : "";
  const trash = canTrashArchive()
    ? `<button type="button" class="btn ghost danger" data-archive-trash-file ${attrs}>${escapeHtml(I18N.t("delete"))}</button>`
    : "";
  return `<div class="archive-file-tools">
    <a class="btn ghost archive-file-tool archive-open-btn" href="${url}" target="_blank" rel="noopener" aria-label="${open}" title="${open}"></a>
    ${share}
    <button type="button" class="btn ghost archive-file-tool archive-download-btn" data-archive-download ${attrs} aria-label="${download}" title="${download}"></button>
    ${trash}
  </div>`;
}

async function archiveBlobFile(btn) {
  const itemId = btn.dataset.item;
  const fileId = btn.dataset.file;
  const res = await fetch(`/api/archive/${encodeURIComponent(itemId)}/files/${encodeURIComponent(fileId)}`, { credentials: "same-origin" });
  if (!res.ok) throw new Error(I18N.t("galleryShareFail"));
  const blob = await res.blob();
  const type = btn.dataset.mime || blob.type || "application/octet-stream";
  return new File([blob], btn.dataset.name || "file", { type });
}

function archiveFileToolButton(e) {
  return e.target.closest("[data-archive-open-with], [data-archive-download]");
}

async function runArchiveFileTool(btn) {
  if (btn.disabled) return;
  btn.disabled = true;
  try {
    const file = await archiveBlobFile(btn);
    if (btn.hasAttribute("data-archive-open-with") && navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({ files: [file] });
      return;
    }
    downloadHubFile(file);
  } catch (err) {
    if (err && (err.name === "AbortError" || err.name === "NotAllowedError")) return;
    alert(err.message || I18N.t("galleryShareFail"));
  } finally {
    btn.disabled = false;
  }
}

function archiveKindAccept(kind) {
  if (kind === "audio" || kind === "tracks") return ".mp3,.m4a,.wav,.aac,.ogg,.flac,.aiff,.aif,.caf";
  if (kind === "lyrics") return "application/pdf,text/plain,image/*";
  if (kind === "midi") return ".mid,.midi,.kar,.xml,.musicxml,.mxl,audio/midi,application/xml,application/vnd.recordare.musicxml+xml,application/vnd.recordare.musicxml";
  return "application/pdf,image/*";
}

function openArchiveFilePicker(id, kind, accept, extra) {
  const old = document.getElementById(id);
  if (!old) return null;
  const input = old.cloneNode(false);
  input.removeAttribute("capture");
  input.multiple = false;
  input.accept = accept || "";
  input.value = "";
  input.dataset.kind = kind;
  Object.entries(extra || {}).forEach(([key, value]) => {
    if (value) input.dataset[key] = value;
    else delete input.dataset[key];
  });
  old.replaceWith(input);
  return input;
}

function archiveManageHTML(item) {
  const kinds = [
    { kind: "audio", label: I18N.t("archiveAudio") },
    { kind: "tracks", label: I18N.t("archiveTracks") },
    { kind: "lyrics", label: I18N.t("archiveLyrics") },
    { kind: "sheet", label: I18N.t("archiveSheet") },
    { kind: "midi", label: I18N.t("archiveMIDI") },
  ];
  const slots = kinds.map((slot) => `
    <section class="archive-kind">
      <p class="label">${escapeHtml(slot.label)}</p>
      <div class="archive-upload-row">
        <input data-archive-role="${slot.kind}" maxlength="40" placeholder="${escapeHtml(I18N.t("archiveRoleHint"))}" />
        <button type="button" class="btn ghost" data-archive-upload="${slot.kind}" data-accept="${archiveKindAccept(slot.kind)}">${I18N.t("archiveAddFile")}</button>
      </div>
    </section>`).join("");
  return `<div class="archive-manage" data-archive-id="${item.id}">
    <p class="muted">${I18N.t("archiveAttachHint")}</p>
    ${slots}
    <section class="archive-kind">
      <p class="label">${escapeHtml(I18N.t("archiveShareURL"))}</p>
      <div class="archive-upload-row">
        <input data-archive-link-name maxlength="120" placeholder="${escapeHtml(I18N.t("archiveURLName"))}" />
        <input data-archive-link-url maxlength="2000" placeholder="https://" />
        <button type="button" class="btn ghost" data-archive-add-link>${I18N.t("archiveAddURL")}</button>
      </div>
    </section>
  </div>`;
}

function titleMaterialHTML(item, back) {
  const files = item.files || [];
  const audios = files.filter((f) => f.kind === "audio");
  const tracks = files.filter((f) => f.kind === "tracks");
  const lyrics = files.filter((f) => f.kind === "lyrics");
  const sheets = files.filter((f) => f.kind === "sheet");
  const midis = files.filter((f) => f.kind === "midi");
  const links = files.filter((f) => f.kind === "link" && f.url);
  const preferred = sheets.filter((f) => f.role && f.role === me?.role);
  const rest = sheets.filter((f) => !preferred.includes(f));
  const backAttr = back === "archive" ? "data-archive-back" : "data-titles-back";
  const backLabel = back === "archive" ? I18N.t("backToArchive") : I18N.t("backToTitles");
  let html = `
    <button type="button" class="btn ghost" ${backAttr}>${backLabel}</button>`;
  if (back === "archive") {
    html += `
    <form class="info-form archive-edit" data-archive-edit="${escapeHtml(item.id)}">
      <label for="archive-edit-title">${escapeHtml(I18N.t("songName"))}</label>
      <input id="archive-edit-title" name="title" required maxlength="200" autocomplete="off" value="${escapeHtml(item.title)}" />
      <label for="archive-edit-composer">${escapeHtml(I18N.t("archiveComposerOpt"))}</label>
      <input id="archive-edit-composer" name="composer" maxlength="120" autocomplete="off" value="${escapeHtml(item.composer || "")}" />
      <p class="error" data-archive-edit-error hidden></p>
      <div class="archive-edit-actions">
        <button type="submit" class="btn">${escapeHtml(I18N.t("save"))}</button>
        ${canTrashArchive() ? `<button type="button" class="btn ghost danger" data-archive-trash="${item.id}">${escapeHtml(I18N.t("delete"))}</button>` : ""}
      </div>
    </form>`;
  } else {
    html += `
    <div>
      <strong>${escapeHtml(item.title)}</strong>
      ${item.composer ? `<p class="muted">${escapeHtml(item.composer)}</p>` : ""}
    </div>`;
  }
  audios.forEach((audio) => {
    html += `<div><p class="label">${escapeHtml(archiveFileLabel(audio, I18N.t("archiveAudio")))}</p><audio controls src="${archiveFileURL(item.id, audio)}"></audio>${archiveFileToolsHTML(item.id, audio)}</div>`;
  });
  tracks.forEach((track) => {
    html += `<div><p class="label">${escapeHtml(archiveFileLabel(track, I18N.t("archiveTracks")))}</p><audio controls src="${archiveFileURL(item.id, track)}"></audio>${archiveFileToolsHTML(item.id, track)}</div>`;
  });
  lyrics.forEach((f) => {
    html += filePreviewHTML(item.id, f, archiveFileLabel(f, I18N.t("archiveLyrics")));
  });
  [...preferred, ...rest].forEach((f) => {
    html += filePreviewHTML(item.id, f, archiveFileLabel(f, I18N.t("archiveSheet")));
  });
  midis.forEach((f) => {
    html += filePreviewHTML(item.id, f, archiveFileLabel(f, I18N.t("archiveMIDI")));
  });
  links.forEach((f) => {
    const label = f.name || I18N.t("archiveShareURL");
    html += `<div><p class="label">${escapeHtml(label)}</p><a class="btn ghost" href="${escapeHtml(f.url)}" target="_blank" rel="noopener">${escapeHtml(f.url)}</a>${canTrashArchive() && back === "archive" ? archiveFileToolsHTML(item.id, f) : ""}</div>`;
  });
  if (!audios.length && !tracks.length && !lyrics.length && !sheets.length && !midis.length && !links.length) {
    html += `<p class="muted">${I18N.t("archiveNoFile")}</p>`;
  }
  return html;
}

function filePreviewHTML(id, file, label) {
  const url = archiveFileURL(id, file);
  const mime = file.mime || "";
  let body = "";
  if (mime.startsWith("image/")) {
    body = `<img class="title-preview-img" src="${url}" alt="" />`;
  } else if (mime.startsWith("text/")) {
    body = `<pre class="title-preview-text" data-text-src="${url}"></pre>`;
  }
  // Do not iframe PDFs or other binaries: many browsers download them on load.
  return `<div>
    <p class="label">${escapeHtml(label)}</p>
    ${body}
    ${archiveFileToolsHTML(id, file)}
  </div>`;
}

function ohSchreckTip(item) {
  const names = (item?.ohSchreckBy || []).map((p) => p.nickname).filter(Boolean);
  if (!names.length) return I18N.t("ohSchreck");
  return `${I18N.t("ohSchreck")}: ${names.join(", ")}`;
}

const TITLE_SETS = ["set1", "set2", "encore"];

function titleSetOfItem(item) {
  const set = item?.set;
  if (set === "set2" || set === "encore") return set;
  return "set1";
}

function titleSetLabel(set) {
  if (set === "set2") return I18N.t("titleSet2");
  if (set === "encore") return I18N.t("titleSetEncore");
  return I18N.t("titleSet1");
}

function showTitlesList() {
  const date = dates.find((d) => d.id === titlesDateId);
  const list = document.getElementById("titles-list");
  const detail = document.getElementById("title-detail");
  const copyBtn = document.getElementById("titles-copy");
  detail.hidden = true;
  detail.innerHTML = "";
  list.hidden = false;
  const items = date?.titles || [];
  if (copyBtn) copyBtn.disabled = items.length === 0;
  if (!items.length) {
    list.innerHTML = `<p class="muted">${I18N.t("noTitles")}</p>`;
    return;
  }
  list.innerHTML = TITLE_SETS.map((set) => {
    const rows = items.filter((item) => titleSetOfItem(item) === set);
    if (!rows.length) return "";
    return `<section class="title-set">
      <h3 class="title-set-head">${escapeHtml(titleSetLabel(set))}</h3>
      ${rows.map((item, i) => {
        const soloists = (item.soloists || []).map((s) => s.nickname).filter(Boolean).join(", ");
        const on = !!item.myOhSchreck;
        const n = item.ohSchreck || 0;
        const tip = ohSchreckTip(item);
        return `
      <div class="title-item">
        <button type="button" class="title-item-open" data-title="${item.id}">
          <span class="title-num">${i + 1}</span>
          <div class="title-item-text">
            <strong>${escapeHtml(item.title)}</strong>
            ${item.composer ? `<p>${escapeHtml(item.composer)}</p>` : ""}
            ${soloists ? `<p class="title-soloists">${escapeHtml(I18N.t("soloists"))}: ${escapeHtml(soloists)}</p>` : ""}
          </div>
        </button>
        <button type="button" class="title-ohschreck${on ? " on" : ""}" data-ohschreck="${escapeHtml(item.id)}" data-tip="${escapeHtml(tip)}" title="${escapeHtml(tip)}" aria-pressed="${on}" aria-label="${escapeHtml(tip)}">
          <span aria-hidden="true">🚨</span> ${n}
        </button>
      </div>`;
      }).join("")}
    </section>`;
  }).join("");
}

function openTitles(id) {
  if (isLocationOwner()) return;
  const date = dates.find((d) => d.id === id);
  if (!date) return;
  titlesDateId = id;
  document.getElementById("titles-heading").textContent = date.title;
  showTitlesList();
  document.getElementById("titles-dialog").showModal();
}

async function openTitleDetail(itemId) {
  const list = document.getElementById("titles-list");
  const detail = document.getElementById("title-detail");
  try {
    const data = await api(`/api/archive/${encodeURIComponent(itemId)}`);
    list.hidden = true;
    detail.hidden = false;
    detail.innerHTML = titleMaterialHTML(data.item, "titles");
    for (const el of detail.querySelectorAll("[data-text-src]")) {
      try {
        const res = await fetch(el.dataset.textSrc, { credentials: "same-origin" });
        el.textContent = await res.text();
      } catch {
        el.textContent = "";
      }
    }
  } catch (err) {
    alert(err.message);
  }
}

function openSchedule(id) {
  const date = dates.find((d) => d.id === id);
  if (!date) return;
  document.getElementById("schedule-heading").textContent = date.title;
  const body = document.getElementById("schedule-body");
  body.innerHTML = date.schedule
    ? `<p class="schedule-text">${escapeHtml(date.schedule)}</p>`
    : `<p class="muted">${I18N.t("noSchedule")}</p>`;
  document.getElementById("schedule-dialog").showModal();
}

function openComments(id) {
  const date = dates.find((d) => d.id === id);
  if (!date) return;
  commentDateId = id;
  document.getElementById("comment-error").hidden = true;
  document.getElementById("comment-text").value = "";
  fillCommentDialog(date);
  document.getElementById("comment-dialog").showModal();
}

function galleryFileURL(dateId, item) {
  return `/api/dates/${encodeURIComponent(dateId)}/gallery/${encodeURIComponent(item.id)}`;
}

function renderGallery() {
  const list = document.getElementById("gallery-list");
  const date = dates.find((d) => d.id === galleryDateId);
  document.getElementById("gallery-heading").textContent = date?.title || I18N.t("event");
  if (!galleryItems.length) {
    list.innerHTML = `<p class="muted">${I18N.t("galleryEmpty")}</p>`;
    return;
  }
  list.innerHTML = galleryItems.map((item) => {
    const url = galleryFileURL(galleryDateId, item);
    const media = item.kind === "video"
      ? `<video class="gallery-media" controls preload="metadata" src="${url}"></video>`
      : `<img class="gallery-media" src="${url}" alt="" />`;
    return `<article class="gallery-card">
      ${media}
      <p class="meta">${escapeHtml(item.nickname || "")}${item.name ? ` · ${escapeHtml(item.name)}` : ""}</p>
    </article>`;
  }).join("");
}

async function openGallery(id) {
  const date = dates.find((d) => d.id === id);
  if (!date) return;
  galleryDateId = id;
  showError(document.getElementById("gallery-error"), "");
  try {
    const data = await api(`/api/dates/${encodeURIComponent(id)}/gallery`);
    galleryItems = data.gallery || [];
    renderGallery();
    const dialog = document.getElementById("gallery-dialog");
    if (!dialog.open) dialog.showModal();
    paintGallerySize();
  } catch (err) {
    alert(err.message);
  }
}

function hubAlbumTitle(album) {
  if (album.kind === "live") return I18N.t("galleryLive");
  if (album.kind === "general") return I18N.t("galleryGeneral");
  return album.title || I18N.t("event");
}

function hubItemURL(album, item) {
  if (album.kind === "date") {
    return `/api/dates/${encodeURIComponent(album.id)}/gallery/${encodeURIComponent(item.id)}`;
  }
  return `/api/galleries/${encodeURIComponent(album.id)}/files/${encodeURIComponent(item.id)}`;
}

function findHubAlbum(albumId) {
  return hubAlbums.find((album) => album.id === albumId) || null;
}

function findHubItem(albumId, itemId) {
  const album = findHubAlbum(albumId) || { id: albumId, kind: albumId === "live" || albumId === "general" ? albumId : "date" };
  const item = hubAlbumItems.find((it) => it.id === itemId)
    || (album.cover && album.cover.id === itemId ? album.cover : null)
    || (album.items || []).find((it) => it.id === itemId);
  if (!item) return null;
  return { album, item };
}

function galleryCountLabel(n) {
  if (!n) return I18N.t("galleryEmpty");
  if (n === 1) return I18N.t("galleryOneFile");
  return I18N.t("galleryManyFiles").replace("{n}", String(n));
}

function hubCoverMedia(album) {
  const cover = album.cover;
  if (!cover) {
    const emptyKey = album.kind === "live" ? "galleryLiveEmpty" : album.kind === "general" ? "galleryGeneralEmpty" : "galleryEmpty";
    return `<span class="hub-gallery-empty">${I18N.t(emptyKey)}</span>`;
  }
  if (cover.kind === "video") {
    return `<span class="hub-gallery-play" aria-hidden="true"></span><span class="visually-hidden">${I18N.t("galleryTakeVideo")}</span>`;
  }
  return `<img class="gallery-media" src="${hubItemURL(album, cover)}" alt="" />`;
}

function galleryMonthKey(year, month) {
  return `${year}-${String(month).padStart(2, "0")}`;
}

function galleryMonthLabel(year, month) {
  return new Date(year, month - 1, 1).toLocaleDateString(I18N.locale(), { month: "long", year: "numeric" });
}

function galleryMonthCode(year, month) {
  return `${String(month).padStart(2, "0")}/${year}`;
}

function hubOpenAlbum() {
  return findHubAlbum(hubAlbumId);
}

function hubUploadTarget(kind) {
  const album = hubOpenAlbum();
  if (album?.kind === "date") return { type: "date", id: album.id };
  if (kind === "upload") return { type: "album", id: "general" };
  return { type: "album", id: "live" };
}

function paintHubGalleryHead() {
  const title = document.getElementById("gallery-hub-title");
  const back = document.getElementById("hub-gallery-back");
  const hint = document.getElementById("hub-gallery-hint");
  const upload = document.getElementById("hub-gallery-upload");
  const album = hubOpenAlbum();
  if (title) {
    if (album && hubMonth) title.textContent = `${hubAlbumTitle(album)} · ${galleryMonthCode(hubMonth.year, hubMonth.month)}`;
    else if (album) title.textContent = hubAlbumTitle(album);
    else title.textContent = I18N.t("galleryHubTitle");
  }
  if (back) back.hidden = !hubAlbumId;
  if (hint) {
    hint.textContent = album?.kind === "date"
      ? I18N.t("galleryHubHintEvent").replace("{title}", hubAlbumTitle(album))
      : I18N.t("galleryHubHint");
  }
  if (upload) upload.accept = album?.kind === "date" ? "image/*,video/*" : "image/*";
  paintHubShare();
}

function hubPickKey(kind, id, extra) {
  return extra ? `${kind}:${id}:${extra}` : `${kind}:${id}`;
}

function hubPickEstimate() {
  let n = 0;
  for (const pick of hubPicks.values()) n += pick.count || 0;
  return n;
}

function hubCanShareFiles() {
  try {
    if (!navigator.share || !navigator.canShare) return false;
    return navigator.canShare({ files: [new File(["x"], "t.jpg", { type: "image/jpeg" })] });
  } catch {
    return false;
  }
}

function hubShareLabel() {
  return I18N.t(hubCanShareFiles() ? "galleryShare" : "galleryDownload");
}

function paintHubShare() {
  const btn = document.getElementById("hub-gallery-share");
  const meta = document.getElementById("hub-gallery-share-count");
  const n = hubPickEstimate();
  if (btn) {
    btn.disabled = n < 1 || n > HUB_SHARE_MAX;
    btn.textContent = hubShareLabel();
  }
  if (meta) {
    meta.hidden = n < 1;
    if (n > HUB_SHARE_MAX) meta.textContent = I18N.t("galleryShareMax").replace("{n}", String(n));
    else if (n === 1) meta.textContent = I18N.t("galleryShareOne");
    else if (n > 1) meta.textContent = I18N.t("galleryShareMany").replace("{n}", String(n));
    else meta.textContent = "";
  }
}

function hubPickBox(key, count) {
  if (!count) return "";
  return `<label class="hub-gallery-check">
    <input type="checkbox" data-hub-pick="${escapeHtml(key)}" ${hubPicks.has(key) ? "checked" : ""}>
    <span class="visually-hidden">${I18N.t("gallerySelect")}</span>
  </label>`;
}

function hubPickWrap(key, count, inner) {
  return `<div class="hub-gallery-pick">${hubPickBox(key, count)}${inner}</div>`;
}

function setHubPick(key, on, count, extra) {
  if (!on) hubPicks.delete(key);
  else if (count > 0) hubPicks.set(key, { key, count, ...extra });
  paintHubShare();
}

function clearHubPicks() {
  hubPicks.clear();
  paintHubShare();
}

function hubItemCard(album, item) {
  const url = hubItemURL(album, item);
  const media = item.kind === "video"
    ? `<span class="hub-gallery-play" aria-hidden="true"></span><span class="visually-hidden">${I18N.t("galleryTakeVideo")}</span>`
    : `<img class="gallery-media" src="${url}" alt="" />`;
  const key = hubPickKey("item", album.id, item.id);
  return hubPickWrap(key, 1, `<button type="button" class="hub-gallery-card${item.kind === "video" ? " video" : ""}" data-hub-album="${escapeHtml(album.id)}" data-hub-item="${escapeHtml(item.id)}">${media}</button>`);
}

function hubCoverCard(album, attrs, title, meta, pickKey, count) {
  return hubPickWrap(pickKey, count || 0, `<button type="button" class="hub-gallery-cover ${escapeHtml(album.kind || "")}" ${attrs}>
    <span class="hub-gallery-cover-frame${album.cover?.kind === "video" ? " video" : ""}">${hubCoverMedia(album)}</span>
    <span class="hub-gallery-cover-text">
      <strong>${escapeHtml(title)}</strong>
      <span class="meta">${escapeHtml(meta)}</span>
    </span>
  </button>`);
}

function renderGalleryHub() {
  const list = document.getElementById("hub-gallery-list");
  if (!list) return;
  paintHubGalleryHead();
  paintHubShare();
  const album = findHubAlbum(hubAlbumId) || { id: hubAlbumId, kind: hubAlbumId };
  if (hubAlbumId && hubMonth) {
    if (!hubAlbumItems.length) {
      list.innerHTML = `<p class="muted">${I18N.t("galleryMonthEmpty")}</p>`;
      return;
    }
    list.innerHTML = `<div class="hub-gallery-grid">${hubAlbumItems.map((item) => hubItemCard(album, item)).join("")}</div>`;
    return;
  }
  if (hubAlbumId && (album.kind === "live" || album.kind === "general")) {
    const emptyKey = album.kind === "live" ? "galleryLiveEmpty" : "galleryGeneralEmpty";
    if (!hubMonths.length) {
      list.innerHTML = `<p class="muted">${I18N.t(emptyKey)}</p>`;
      return;
    }
    list.innerHTML = `<div class="hub-gallery-covers">${hubMonths.map((folder) => {
      const card = { ...album, cover: folder.cover, count: folder.count };
      const meta = `${galleryMonthCode(folder.year, folder.month)} · ${galleryCountLabel(folder.count || 0)}`;
      return hubCoverCard(card, `data-hub-month="${galleryMonthKey(folder.year, folder.month)}"`, galleryMonthLabel(folder.year, folder.month), meta, hubPickKey("month", album.id, galleryMonthKey(folder.year, folder.month)), folder.count || 0);
    }).join("")}</div>`;
    return;
  }
  if (hubAlbumId) {
    if (!hubAlbumItems.length) {
      list.innerHTML = `<p class="muted">${I18N.t("galleryEmpty")}</p>`;
      return;
    }
    list.innerHTML = `<div class="hub-gallery-grid">${hubAlbumItems.map((item) => hubItemCard(album, item)).join("")}</div>`;
    return;
  }
  const eventAlbums = hubAlbums.filter((item) => item.kind === "date");
  list.innerHTML = `<div class="hub-gallery-covers">${hubAlbums.map((item) => {
    const when = item.startsAt ? formatWhen(item.startsAt) : "";
    const cat = item.category ? I18N.category(item.category) : "";
    const meta = [galleryCountLabel(item.count || 0), when, cat].filter(Boolean).join(" · ");
    return hubCoverCard(item, `data-hub-open="${escapeHtml(item.id)}"`, hubAlbumTitle(item), meta, hubPickKey("album", item.id), item.count || 0);
  }).join("")}</div>` + (eventAlbums.length ? "" : `<p class="muted">${I18N.t("galleryEventsEmpty")}</p>`);
}

async function loadHubMonths(album) {
  const data = await api(`/api/galleries/${encodeURIComponent(album.id)}`);
  return data.months || [];
}

async function loadHubAlbumItems(album, month) {
  if (album.kind === "date") {
    const data = await api(`/api/dates/${encodeURIComponent(album.id)}/gallery`);
    return data.gallery || [];
  }
  if (!month) return [];
  const data = await api(`/api/galleries/${encodeURIComponent(album.id)}?year=${encodeURIComponent(month.year)}&month=${encodeURIComponent(month.month)}`);
  return data.gallery || [];
}

function resetHubAlbum() {
  hubAlbumId = "";
  hubAlbumItems = [];
  hubMonths = [];
  hubMonth = null;
}

async function refreshOpenHubAlbum() {
  const album = findHubAlbum(hubAlbumId);
  if (!album) {
    resetHubAlbum();
    return;
  }
  if (album.kind === "live" || album.kind === "general") {
    hubMonths = await loadHubMonths(album);
    if (hubMonth) {
      const still = hubMonths.some((folder) => folder.year === hubMonth.year && folder.month === hubMonth.month);
      if (!still) {
        hubMonth = null;
        hubAlbumItems = [];
      } else {
        hubAlbumItems = await loadHubAlbumItems(album, hubMonth);
      }
    }
    return;
  }
  hubAlbumItems = await loadHubAlbumItems(album);
}

async function loadGalleryHub() {
  const data = await api("/api/galleries");
  hubAlbums = data.albums || [];
  if (hubAlbumId) await refreshOpenHubAlbum();
  renderGalleryHub();
}

async function openHubAlbum(albumId) {
  const album = findHubAlbum(albumId);
  if (!album) return;
  showError(document.getElementById("hub-gallery-error"), "");
  try {
    hubAlbumId = album.id;
    hubMonth = null;
    hubAlbumItems = [];
    hubMonths = [];
    if (album.kind === "live" || album.kind === "general") hubMonths = await loadHubMonths(album);
    else hubAlbumItems = await loadHubAlbumItems(album);
    renderGalleryHub();
  } catch (err) {
    resetHubAlbum();
    alert(err.message);
  }
}

async function openHubMonth(year, month) {
  const album = findHubAlbum(hubAlbumId);
  if (!album) return;
  showError(document.getElementById("hub-gallery-error"), "");
  try {
    hubMonth = { year, month };
    hubAlbumItems = await loadHubAlbumItems(album, hubMonth);
    renderGalleryHub();
  } catch (err) {
    hubMonth = null;
    hubAlbumItems = [];
    alert(err.message);
  }
}

function closeHubAlbum() {
  closeHubGalleryView();
  if (hubMonth) {
    hubMonth = null;
    hubAlbumItems = [];
    renderGalleryHub();
    return;
  }
  resetHubAlbum();
  renderGalleryHub();
}

function openHubGalleryItem(albumId, itemId) {
  const found = findHubItem(albumId, itemId);
  const dialog = document.getElementById("hub-gallery-view");
  const media = document.getElementById("hub-gallery-view-media");
  if (!found || !dialog || !media) return;
  const url = hubItemURL(found.album, found.item);
  document.getElementById("hub-gallery-view-album").textContent = hubAlbumTitle(found.album);
  document.getElementById("hub-gallery-view-name").textContent = found.item.name || (found.item.kind === "video" ? I18N.t("galleryTakeVideo") : I18N.t("galleryTakePhoto"));
  document.getElementById("hub-gallery-view-meta").textContent = found.item.nickname || "";
  media.innerHTML = found.item.kind === "video"
    ? `<video class="gallery-media" controls autoplay playsinline src="${url}"></video>`
    : `<img class="gallery-media" src="${url}" alt="" />`;
  if (!dialog.open) dialog.showModal();
}

function closeHubGalleryView() {
  const dialog = document.getElementById("hub-gallery-view");
  const media = document.getElementById("hub-gallery-view-media");
  if (media) media.innerHTML = "";
  if (dialog?.open) dialog.close();
}

function setHubGalleryBusy(on) {
  ["hub-gallery-photo-btn", "hub-gallery-video-btn", "hub-gallery-upload-btn", "hub-gallery-share"].forEach((id) => {
    const btn = document.getElementById(id);
    if (btn) btn.disabled = on || (id === "hub-gallery-share" && (hubPickEstimate() < 1 || hubPickEstimate() > HUB_SHARE_MAX));
  });
}

function setHubGalleryProgress(on, name, loaded, total) {
  const box = document.getElementById("hub-gallery-progress");
  const nameEl = document.getElementById("hub-gallery-progress-name");
  const pctEl = document.getElementById("hub-gallery-progress-pct");
  const bar = document.getElementById("hub-gallery-progress-bar");
  if (!box) return;
  box.hidden = !on;
  if (!on) {
    if (bar) bar.value = 0;
    if (nameEl) nameEl.textContent = "";
    if (pctEl) pctEl.textContent = "";
    return;
  }
  const pct = total > 0 ? Math.min(100, Math.round((loaded / total) * 100)) : 0;
  if (nameEl) nameEl.textContent = name || I18N.t("galleryUploading");
  if (pctEl) pctEl.textContent = `${pct}%`;
  if (bar) bar.value = pct;
}

async function uploadHubFiles(kind, files) {
  const errEl = document.getElementById("hub-gallery-error");
  showError(errEl, "");
  if (!files.length) return;
  const target = hubUploadTarget(kind);
  const url = target.type === "date"
    ? `/api/dates/${encodeURIComponent(target.id)}/gallery`
    : `/api/galleries/${encodeURIComponent(target.id)}`;
  setHubGalleryBusy(true);
  try {
    const errors = await uploadGalleryFiles(
      url,
      files,
      (name, loaded, total) => setHubGalleryProgress(true, name, loaded, total),
    );
    await loadGalleryHub();
    if (typeof loadDates === "function") await loadDates();
    if (target.type === "album" && !hubMonth && hubAlbumId === target.id) {
      const now = new Date();
      const folder = hubMonths.find((item) => item.year === now.getUTCFullYear() && item.month === now.getUTCMonth() + 1);
      if (folder) await openHubMonth(folder.year, folder.month);
    }
    if (errors.length) showError(errEl, errors.join("\n"));
  } catch (err) {
    showError(errEl, err.message);
  } finally {
    setHubGalleryProgress(false);
    setHubGalleryBusy(false);
  }
}

async function hubPickFiles() {
  const seen = new Map();
  for (const [key, pick] of hubPicks) {
    const parts = key.split(":");
    const kind = parts[0];
    if (kind === "item") {
      const found = pick.album && pick.item ? pick : findHubItem(parts[1], parts.slice(2).join(":"));
      if (found) seen.set(`${found.album.id}:${found.item.id}`, found);
      continue;
    }
    if (kind === "month") {
      const album = findHubAlbum(parts[1]);
      if (!album) continue;
      const [year, month] = String(parts[2] || "").split("-").map(Number);
      const items = await loadHubAlbumItems(album, { year, month });
      for (const item of items) seen.set(`${album.id}:${item.id}`, { album, item });
      continue;
    }
    if (kind === "album") {
      const album = findHubAlbum(parts[1]);
      if (!album) continue;
      if (album.kind === "date") {
        const items = await loadHubAlbumItems(album);
        for (const item of items) seen.set(`${album.id}:${item.id}`, { album, item });
        continue;
      }
      const months = await loadHubMonths(album);
      for (const folder of months) {
        const items = await loadHubAlbumItems(album, folder);
        for (const item of items) seen.set(`${album.id}:${item.id}`, { album, item });
      }
    }
  }
  return [...seen.values()];
}

function hubFileName(item) {
  const name = String(item.name || "").trim();
  if (name) return name;
  if (item.kind === "video") return "video.mp4";
  return "photo.jpg";
}

async function hubFileFromItem(album, item) {
  const res = await fetch(hubItemURL(album, item), { credentials: "same-origin" });
  if (!res.ok) throw new Error(I18N.t("errFile"));
  const blob = await res.blob();
  return new File([blob], hubFileName(item), { type: item.mime || blob.type || "application/octet-stream" });
}

function downloadHubFile(file) {
  const url = URL.createObjectURL(file);
  const a = document.createElement("a");
  a.href = url;
  a.download = file.name;
  a.rel = "noopener";
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

async function shareHubFiles(files) {
  if (navigator.canShare && navigator.canShare({ files })) {
    await navigator.share({ files });
    return;
  }
  if (navigator.share && files.length === 1 && files[0].type.startsWith("image/")) {
    await navigator.share({ files });
    return;
  }
  for (const file of files) downloadHubFile(file);
}

async function shareHubPicks() {
  const errEl = document.getElementById("hub-gallery-error");
  showError(errEl, "");
  const n = hubPickEstimate();
  if (n < 1 || n > HUB_SHARE_MAX) {
    showError(errEl, I18N.t("galleryShareMax").replace("{n}", String(n || 0)));
    return;
  }
  setHubGalleryBusy(true);
  try {
    const picked = await hubPickFiles();
    if (!picked.length || picked.length > HUB_SHARE_MAX) {
      showError(errEl, I18N.t("galleryShareMax").replace("{n}", String(picked.length)));
      return;
    }
    const files = [];
    for (let i = 0; i < picked.length; i++) {
      setHubGalleryProgress(true, picked[i].item.name || hubShareLabel(), i, picked.length);
      files.push(await hubFileFromItem(picked[i].album, picked[i].item));
    }
    setHubGalleryProgress(true, hubShareLabel(), picked.length, picked.length);
    await shareHubFiles(files);
  } catch (err) {
    if (err && (err.name === "AbortError" || err.name === "NotAllowedError")) return;
    showError(errEl, err.message || I18N.t("galleryShareFail"));
  } finally {
    setHubGalleryProgress(false);
    setHubGalleryBusy(false);
  }
}

const PROMO_SECTIONS = [
  { id: "ticket", title: "promoTickets", empty: "promoEmptyTickets" },
  { id: "flyer", title: "promoFlyer", empty: "promoEmptyFlyer" },
  { id: "poster", title: "promoPoster", empty: "promoEmptyPoster" },
];

function promoFileURL(dateId, item) {
  return `/api/dates/${encodeURIComponent(dateId)}/promo/${encodeURIComponent(item.id)}`;
}

function promoHref(dateId, item) {
  if (item.kind === "ticket") return item.url || "#";
  return promoFileURL(dateId, item);
}

function renderPromo() {
  const list = document.getElementById("promo-list");
  const date = dates.find((d) => d.id === promoDateId);
  document.getElementById("promo-heading").textContent = date?.title || I18N.t("event");
  if (!list) return;
  const note = promoNote
    ? `<section class="promo-section"><p class="promo-note">${escapeHtml(promoNote)}</p></section>`
    : "";
  list.innerHTML = note + PROMO_SECTIONS.map((section) => {
    const rows = promoItems.filter((item) => item.kind === section.id);
    const body = rows.length
      ? rows.map((item) => `<article class="promo-row">
          <a href="${escapeHtml(promoHref(promoDateId, item))}" target="_blank" rel="noopener noreferrer">${escapeHtml(item.name || I18N.t("promoOpen"))}</a>
        </article>`).join("")
      : `<p class="muted">${I18N.t(section.empty)}</p>`;
    return `<section class="promo-section">
      <h3>${I18N.t(section.title)}</h3>
      <div class="promo-items">${body}</div>
    </section>`;
  }).join("");
}

async function openPromo(id) {
  const date = dates.find((d) => d.id === id);
  if (!date || !dateShowsPromo(date)) return;
  promoDateId = id;
  showError(document.getElementById("promo-error"), "");
  try {
    const data = await api(`/api/dates/${encodeURIComponent(id)}/promo`);
    promoItems = data.promo || [];
    promoNote = data.note || "";
    renderPromo();
    const dialog = document.getElementById("promo-dialog");
    if (!dialog.open) dialog.showModal();
  } catch (err) {
    alert(err.message);
  }
}

let knownDateIds = null;
const NOTICES_KEY = "spirit-notices";

function noticesWanted() {
  return localStorage.getItem(NOTICES_KEY) !== "off";
}

function setNoticesWanted(on) {
  localStorage.setItem(NOTICES_KEY, on ? "on" : "off");
}

function paintNoticesButton() {
  const btn = document.getElementById("btn-header-notices");
  if (!btn) return;
  const on = noticesWanted();
  btn.classList.toggle("on", on);
  btn.classList.toggle("off", !on);
  btn.setAttribute("aria-pressed", on ? "true" : "false");
  const label = I18N.t(on ? "noticesOn" : "noticesOff");
  btn.setAttribute("aria-label", label);
  btn.setAttribute("data-tip", label);
}

async function enableDesktopNotices() {
  paintNoticesButton();
  if (!noticesWanted() || !("Notification" in window)) return;
  if (Notification.permission === "default") {
    await Notification.requestPermission().catch(() => "denied");
    paintNoticesButton();
  }
}

let noticeToastTimer = 0;
let noticeToastData = null;

function hideInAppNotice() {
  const box = document.getElementById("notice-toast");
  if (box) box.hidden = true;
  clearTimeout(noticeToastTimer);
}

function showInAppNotice(title, body, data) {
  const box = document.getElementById("notice-toast");
  if (!box) return;
  noticeToastData = data || {};
  document.getElementById("notice-toast-title").textContent = title;
  document.getElementById("notice-toast-body").textContent = body || "";
  box.hidden = false;
  clearTimeout(noticeToastTimer);
  noticeToastTimer = setTimeout(hideInAppNotice, 8000);
}

function swRegistration() {
  if (!("serviceWorker" in navigator)) return Promise.resolve(null);
  return Promise.race([
    navigator.serviceWorker.ready,
    new Promise((resolve) => setTimeout(() => resolve(null), 800)),
  ]).catch(() => null);
}

async function showDesktopNotice(title, body, data = {}) {
  if (!noticesWanted()) return;
  showInAppNotice(title, body, data);
  if (!("Notification" in window) || Notification.permission !== "granted") return;
  const opts = {
    body: body || "",
    icon: "/static/nsgc-symbol.png",
    tag: data.tag || "spirit",
    renotify: true,
    data,
  };
  try {
    const n = new Notification(title, opts);
    n.onclick = () => {
      window.focus();
      handleNotifyClick(data);
      n.close();
    };
    return;
  } catch {}
  try {
    const reg = await swRegistration();
    if (reg) await reg.showNotification(title, opts);
  } catch {}
}

function chatNoticeBody(m) {
  if (m.kind === "voice") return I18N.t("chatVoice");
  if (m.kind === "image" || m.kind === "video") return I18N.t("chatMedia");
  return String(m.text || "").trim() || I18N.t("chatBrand");
}

function notifyChatMessage(m) {
  if (!m?.room) return;
  if (isLocationOwner() && !isDMRoom(m.room) && !isLeadRoom(m.room)) return;
  if (me && !m.isAdmin && m.userId === me.id) return;
  const openHere = (paneVisible("chat-dialog") && chatRoom === m.room)
    || (document.getElementById("stream-dialog")?.open && m.room === LIVE_ROOM);
  if (openHere && document.visibilityState === "visible") return;
  const date = m.room.startsWith("event:")
    ? dates.find((d) => d.id === m.room.slice("event:".length))
    : null;
  const roomLabel = chatTitle(m.room, isDMRoom(m.room) ? (chatPeer?.nickname || I18N.t("chatPrivate")) : date?.title);
  const who = m.nickname || I18N.t("chatBrand");
  showDesktopNotice(`${who} · ${roomLabel}`, chatNoticeBody(m), {
    kind: "chat",
    room: m.room,
    peerId: isDMRoom(m.room) ? dmPeerId(m.room) : "",
    peerName: isDMRoom(m.room) ? (chatPeer?.nickname || "") : "",
    tag: `chat:${m.room}`,
  });
}

function notifyNewDate(d) {
  if (!dateIsCurrent(d)) return;
  showDesktopNotice(I18N.t("newDate"), [d.title, formatWhen(d.startsAt)].filter(Boolean).join(" · "), {
    kind: "date",
    dateId: d.id,
    tag: `date:${d.id}`,
  });
}

async function handleNotifyClick(data) {
  if (!me || me.mustChangePassword) return;
  try {
    if (data?.kind === "chat" && data.room) {
      if (data.room === LIVE_ROOM) {
        if (liveStream) await startWatch();
        return;
      }
      if (isDMRoom(data.room)) {
        const peer = data.peerId || dmPeerId(data.room);
        if (peer) await openPrivateChat(peer, data.peerName || "");
        return;
      }
      const title = data.room.startsWith("event:")
        ? dates.find((d) => d.id === data.room.slice("event:".length))?.title
        : "";
      await openChat(data.room, title);
      return;
    }
    if (data?.kind === "date" && data.dateId) jumpToDate(data.dateId);
    if (data?.kind === "stream") await startWatch();
  } catch (err) {
    alert(err.message);
  }
}

async function loadDates() {
  const data = await api("/api/dates");
  const next = data.dates || [];
  if (knownDateIds) {
    next.forEach((d) => {
      if (!knownDateIds.has(d.id)) notifyNewDate(d);
    });
  }
  knownDateIds = new Set(next.map((d) => d.id));
  dates = next;
  ranking = data.ranking || { year: 0, leaders: [] };
  applyUnread(data.unread);
  renderChatTabs();
  render();
  syncNewsTicker();
}

function showGate(which) {
  loginView.hidden = which !== "login";
  pwView.hidden = which !== "password";
  appView.hidden = which !== "app";
  if (which === "password") {
    const email = me?.email || document.getElementById("email").value || "";
    document.getElementById("pw-username").value = email;
  }
  if (which !== "app") showTab("home");
}

function rememberLogin(email, password) {
  email = String(email || "").trim();
  password = String(password || "");
  if (!email || !password) return;
  try {
    if (!window.PasswordCredential || !navigator.credentials?.store) return;
    navigator.credentials.store(new PasswordCredential({ id: email, password })).catch(() => {});
  } catch {}
}

let newsTickerRun = 0;
let newsTickerPause = false;
let newsTickerWait = 0;
let newsTickerOfficial = "";
let newsTickerRemindOnce = true;
let newsTickerSlot = 0;
let newsTickerSig = "";

function stopNewsTicker(bar) {
  newsTickerRun += 1;
  if (newsTickerWait) {
    clearTimeout(newsTickerWait);
    newsTickerWait = 0;
  }
  bar?.querySelector(".news-ticker-text")?.getAnimations().forEach((anim) => anim.cancel());
}

function hasAddressInfo(user) {
  return !!String(user?.address || "").trim();
}

function newsTickerReminders() {
  if (!newsTickerRemindOnce || !me || me.mustChangePassword) return [];
  const bits = [];
  if (!me.hasPhoto) bits.push(I18N.t("feedNeedPhoto"));
  if (!hasAddressInfo(me)) bits.push(I18N.t("feedNeedAddress"));
  return bits;
}

function pendingVoteDates() {
  if (!canVote() || !me || me.mustChangePassword) return [];
  return visibleDates().filter((d) => needsVote(d));
}

function newsTickerVoteReminder() {
  const pending = pendingVoteDates();
  if (!pending.length) return "";
  return I18N.t("feedNeedVote").replace("{titles}", pending.map((d) => d.title).filter(Boolean).join(", "));
}

function newsTickerStream() {
  const name = String(liveStream?.nickname || "").trim();
  if (!name) return "";
  return I18N.t("feedStreaming").replace("{name}", name);
}

function newsTickerMessages(official) {
  if (official !== undefined) newsTickerOfficial = String(official || "").trim();
  const live = newsTickerStream();
  if (live) return [live];
  const remind = newsTickerReminders();
  const vote = newsTickerVoteReminder();
  if (remind.length) return [[...remind, newsTickerOfficial].filter(Boolean).join("   ·   ")];
  return [newsTickerOfficial, vote].filter(Boolean);
}

function paintBirthdays(list) {
  if (list) birthdays = Array.isArray(list) ? list : [];
  const bar = document.getElementById("birthday-banner");
  const tags = document.getElementById("birthday-tags");
  if (!bar || !tags) return;
  if (!birthdays.length) {
    bar.hidden = true;
    tags.innerHTML = "";
    return;
  }
  bar.hidden = false;
  const names = birthdays.map((p) => p.nickname).filter(Boolean);
  bar.setAttribute("aria-label", `${I18N.t("birthdaySign")}: ${names.join(", ")}`);
  tags.innerHTML = birthdays.map((p) => `<span class="birthday-tag">${escapeHtml(p.nickname)}</span>`).join("");
}

function paintNewsTicker(text) {
  const bar = document.getElementById("news-ticker");
  if (!bar) return;
  const el = bar.querySelector(".news-ticker-text");
  if (!el) return;
  const remind = newsTickerStream() ? [] : newsTickerReminders();
  const msgs = newsTickerMessages(text);
  newsTickerSig = msgs.join("\0");
  stopNewsTicker(bar);
  const runId = newsTickerRun;
  if (!msgs.length) {
    el.textContent = "";
    bar.hidden = true;
    newsTickerSlot = 0;
    return;
  }
  if (newsTickerSlot >= msgs.length) newsTickerSlot = 0;
  el.textContent = msgs[newsTickerSlot];
  bar.hidden = false;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    if (remind.length) newsTickerRemindOnce = false;
    if (msgs.length > 1 || remind.length) {
      newsTickerWait = window.setTimeout(() => {
        if (remind.length) {
          newsTickerRemindOnce = false;
          newsTickerSlot = 0;
        } else {
          newsTickerSlot = (newsTickerSlot + 1) % msgs.length;
        }
        paintNewsTicker();
      }, 8000);
    }
    return;
  }

  const cycle = () => {
    if (runId !== newsTickerRun || bar.hidden) return;
    const from = bar.clientWidth;
    const to = -el.scrollWidth;
    const ms = Math.max(8000, ((from - to) / 80) * 1000);
    const anim = el.animate(
      [{ transform: `translateX(${from}px)` }, { transform: `translateX(${to}px)` }],
      { duration: ms, easing: "linear", fill: "forwards" },
    );
    if (newsTickerPause) anim.pause();
    anim.finished.then(() => {
      if (runId !== newsTickerRun) return;
      if (remind.length) {
        newsTickerRemindOnce = false;
        newsTickerSlot = 0;
        paintNewsTicker();
        return;
      }
      if (msgs.length > 1) {
        newsTickerSlot = (newsTickerSlot + 1) % msgs.length;
        newsTickerWait = window.setTimeout(() => paintNewsTicker(), 2000);
        return;
      }
      newsTickerWait = window.setTimeout(cycle, 2000);
    }).catch(() => {});
  };
  requestAnimationFrame(cycle);
}

function syncNewsTicker() {
  const next = newsTickerMessages().join("\0");
  if (next === newsTickerSig) return;
  paintNewsTicker();
}

(() => {
  const bar = document.getElementById("news-ticker");
  if (!bar) return;
  bar.addEventListener("mouseenter", () => {
    newsTickerPause = true;
    bar.querySelector(".news-ticker-text")?.getAnimations().forEach((anim) => anim.pause());
  });
  bar.addEventListener("mouseleave", () => {
    newsTickerPause = false;
    bar.querySelector(".news-ticker-text")?.getAnimations().forEach((anim) => anim.play());
  });
  window.addEventListener("resize", () => {
    if (bar.hidden) return;
    paintNewsTicker();
  });
})();

let onlinePeople = [];

function paintOnline(people) {
  if (Array.isArray(people)) onlinePeople = people;
  const chip = document.getElementById("online-chip");
  const label = document.getElementById("online-chip-label");
  const list = document.getElementById("online-chip-list");
  const btn = document.getElementById("online-chip-btn");
  if (!chip || !label || !list) return;
  const n = onlinePeople.length;
  label.textContent = `${n} ${I18N.t("online")}`;
  if (btn) btn.setAttribute("aria-label", label.textContent);
  list.replaceChildren(...onlinePeople.map((p) => {
    const li = document.createElement("li");
    const mine = !!(me && p.id === me.id);
    if (mine) {
      li.className = "me";
      li.textContent = p.nickname || p.id || "";
      return li;
    }
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "online-chip-person";
    btn.textContent = p.nickname || p.id || "";
    btn.dataset.user = p.id || "";
    btn.dataset.nickname = p.nickname || "";
    li.append(btn);
    return li;
  }));
  chip.hidden = false;
}

document.getElementById("online-chip-list")?.addEventListener("click", (e) => {
  const btn = e.target.closest(".online-chip-person");
  if (!btn?.dataset.user) return;
  openPrivateChat(btn.dataset.user, btn.dataset.nickname);
});

async function enterApp() {
  newsTickerRemindOnce = true;
  newsTickerSlot = 0;
  showGate("app");
  document.getElementById("who-name").textContent = me.nickname;
  document.getElementById("who-meta").textContent = `${I18N.role(me.role)} · ${I18N.subrole(me.subrole)} · ${me.email}`;
  Photo.paint(document.getElementById("who-photo"), me);
  paintInfoButton(document.getElementById("who-info"), me);
  paintMyChannels();
  renderChatTabs();
  paintStreamButtons();
  paintPlannerBar();
  api("/api/me").then((data) => {
    applyLeadChats(data.leadChats);
    paintHeaderChat();
    paintNewsTicker(data.newsTicker);
    paintBirthdays(data.birthdays);
  }).catch(() => {});
  showTab("home");
  await loadDates();
  await loadMixer().catch(() => {});
  connectWS();
  enableDesktopNotices();
}

let installPrompt = null;

function isStandaloneApp() {
  return window.matchMedia("(display-mode: standalone)").matches || window.navigator.standalone === true;
}

function paintInstallButtons() {
  document.querySelectorAll(".install-open").forEach((btn) => {
    btn.hidden = isStandaloneApp();
  });
}

function openInstallDialog() {
  const installed = document.getElementById("install-installed");
  const now = document.getElementById("install-now");
  installed.hidden = !isStandaloneApp();
  now.hidden = !installPrompt;
  if (appView && !appView.hidden) markTab("install");
  document.getElementById("install-dialog").showModal();
}

function registerInstall() {
  paintInstallButtons();
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {});
    navigator.serviceWorker.addEventListener("message", (e) => {
      if (e.data?.type !== "notify-click") return;
      handleNotifyClick(e.data);
    });
  }
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    installPrompt = e;
    paintInstallButtons();
  });
  window.addEventListener("appinstalled", () => {
    installPrompt = null;
    paintInstallButtons();
    document.getElementById("install-dialog").close();
  });
  document.querySelectorAll(".install-open").forEach((btn) => {
    if (btn.dataset.tab) return;
    btn.addEventListener("click", openInstallDialog);
  });
  document.getElementById("install-close").addEventListener("click", () => {
    document.getElementById("install-dialog").close();
  });
  document.getElementById("install-dialog").addEventListener("close", () => {
    if (appTab === "install") showTab("home");
  });
  document.getElementById("install-now").addEventListener("click", async () => {
    if (!installPrompt) return;
    installPrompt.prompt();
    const choice = await installPrompt.userChoice.catch(() => null);
    if (choice?.outcome === "accepted") installPrompt = null;
    paintInstallButtons();
    document.getElementById("install-dialog").close();
  });
}

async function boot() {
  registerInstall();
  try {
    const data = await api("/api/me");
    me = data.user;
    applyUnread(data.unread);
    applyLeadChats(data.leadChats);
    applyLiveStream(data.stream, false);
    paintNewsTicker(data.newsTicker);
    paintOnline(data.online);
    paintBirthdays(data.birthdays);
    archiveAutoOn = !!data.archiveAuto;
    paintArchiveAuto();
    if (me.mustChangePassword) {
      showGate("password");
      document.getElementById("pw-new").value = "";
      document.getElementById("pw-confirm").value = "";
      showError(document.getElementById("pw-error"), "");
      return;
    }
    await enterApp();
  } catch {
    me = null;
    showGate("login");
  }
}

document.getElementById("pw-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const errEl = document.getElementById("pw-error");
  showError(errEl, "");
  const next = document.getElementById("pw-new").value;
  const confirm = document.getElementById("pw-confirm").value;
  if (next !== confirm) {
    showError(errEl, I18N.t("errPasswordMismatch"));
    return;
  }
  try {
    const data = await api("/api/me/password", {
      method: "PATCH",
      body: JSON.stringify({ password: next }),
    });
    me = data.user;
    rememberLogin(me?.email || document.getElementById("pw-username").value, next);
    await enterApp();
  } catch (err) {
    showError(errEl, err.message);
  }
});

loginForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  showError(loginError, "");
  showError(document.getElementById("login-ok"), "");
  const email = document.getElementById("email").value;
  const password = document.getElementById("password").value;
  try {
    await api("/api/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    });
    rememberLogin(email, password);
    await boot();
  } catch (err) {
    showError(loginError, err.message);
  }
});

document.getElementById("btn-reset-password").addEventListener("click", async () => {
  const email = document.getElementById("email").value.trim();
  const errEl = document.getElementById("login-error");
  const okEl = document.getElementById("login-ok");
  showError(errEl, "");
  showError(okEl, "");
  if (!email) {
    showError(errEl, I18N.t("resetPasswordNeedEmail"));
    document.getElementById("email").focus();
    return;
  }
  if (!confirm(I18N.t("resetPasswordConfirm").replace("{email}", email))) return;
  try {
    await api("/api/password-reset", {
      method: "POST",
      body: JSON.stringify({ email }),
    });
    showError(okEl, I18N.t("resetPasswordSent"));
  } catch (err) {
    showError(errEl, err.message);
  }
});

async function signOut() {
  setMenuOpen(false);
  await api("/api/logout", { method: "POST" });
  me = null;
  knownDateIds = null;
  await boot();
}

document.getElementById("btn-logout").addEventListener("click", signOut);
document.getElementById("btn-logout-menu").addEventListener("click", signOut);

function closeDateMenus() {
  document.querySelectorAll(".date-menu-list").forEach((el) => {
    el.hidden = true;
  });
  document.querySelectorAll("[data-date-menu]").forEach((btn) => {
    btn.setAttribute("aria-expanded", "false");
  });
}

function setMenuOpen(open) {
  const nav = document.getElementById("top-actions");
  const btn = document.getElementById("btn-menu");
  if (open) {
    setAvatarMenuOpen(false);
    setStreamSourceOpen(false);
    closeDateMenus();
  }
  nav.classList.toggle("open", open);
  document.body.classList.toggle("menu-open", open);
  btn.setAttribute("aria-expanded", open ? "true" : "false");
  if ("inert" in nav) nav.inert = !open;
}

const TAB_PANES = {
  home: "tab-home",
  gallery: "gallery-hub",
  directory: "directory-dialog",
  archive: "archive-dialog",
  propose: "propose-dialog",
  proposals: "proposals-dialog",
  calendar: "calendar-dialog",
  chat: "chat-dialog",
};

let appTab = "home";

function paneVisible(id) {
  const el = document.getElementById(id);
  return !!(el && !el.hidden);
}

function markTab(tab) {
  appTab = tab;
  document.querySelectorAll("[data-tab]").forEach((btn) => {
    const on = btn.dataset.tab === tab;
    btn.classList.toggle("on", on);
    if (btn.closest("#app-tabs")) btn.setAttribute("aria-selected", on ? "true" : "false");
  });
}

function notifyDMClose(room) {
  if (!isDMRoom(room) || dmIgnoreClose) return;
  const peer = dmPeerId(room);
  if (!peer) return;
  api(`/api/dms/${encodeURIComponent(peer)}/close`, { method: "POST" }).catch(() => {});
}

function leaveChatPane() {
  setChatEmojiOpen(false);
  if (streamChatOpen()) {
    savedChat = null;
    return;
  }
  const closing = chatRoom;
  hangupCall(true);
  discardVoiceRecord();
  editingChatId = "";
  chatRoom = "";
  chatPeer = null;
  chatMessages = [];
  renderChatTabs();
  paintChatComposerMode();
  notifyDMClose(closing);
}

function leaveArchivePane() {
  const detail = document.getElementById("archive-detail");
  if (detail) detail.innerHTML = "";
}

function showTab(tab) {
  if (!TAB_PANES[tab]) tab = "home";
  if (appTab === "chat" && tab !== "chat") leaveChatPane();
  if (appTab === "archive" && tab !== "archive") leaveArchivePane();
  if (appTab === "gallery" && tab !== "gallery") {
    closeHubGalleryView();
    resetHubAlbum();
    clearHubPicks();
  }
  Object.entries(TAB_PANES).forEach(([name, id]) => {
    const el = document.getElementById(id);
    if (el) el.hidden = name !== tab;
  });
  markTab(tab);
  setMenuOpen(false);
  window.scrollTo(0, 0);
}

async function activateTab(tab) {
  try {
    if (tab === "home") {
      showTab("home");
      return;
    }
    if (tab === "chat") {
      if (isLocationOwner()) {
        const lead = leadChats.find((c) => c.room === chatRoom) || primaryLeadChat();
        if (lead) {
          await openChat(lead.room, lead.peer?.nickname);
          return;
        }
        showTab("home");
        return;
      }
      if (isDMRoom(chatRoom)) {
        showEphemeralChat(chatRoom, chatPeer, chatMessages);
        return;
      }
      const room = chatRoom && (chatRoom.startsWith("event:") || canUseChatRoom(chatRoom))
        ? chatRoom
        : primaryChatRoom();
      if (room) await openChat(room);
      else showTab("chat");
      return;
    }
    if (tab === "gallery" || tab === "archive" || tab === "propose" || tab === "proposals") {
      if (isLocationOwner()) {
        showTab("home");
        return;
      }
    }
    if (tab === "gallery") {
      showError(document.getElementById("hub-gallery-error"), "");
      await loadGalleryHub();
      showTab("gallery");
      return;
    }
    if (tab === "directory") {
      document.getElementById("directory-search").value = "";
      await loadDirectory();
      showTab("directory");
      document.getElementById("directory-search").focus();
      return;
    }
    if (tab === "archive") {
      document.getElementById("archive-search").value = "";
      await loadArchive();
      showArchiveList();
      showTab("archive");
      document.getElementById("archive-search").focus();
      return;
    }
    if (tab === "propose") {
      document.getElementById("propose-form").reset();
      showError(document.getElementById("propose-error"), "");
      showTab("propose");
      document.getElementById("propose-title").focus();
      return;
    }
    if (tab === "proposals") {
      await loadProposals();
      showTab("proposals");
      return;
    }
    if (tab === "calendar") {
      await openCalendar();
      return;
    }
    if (tab === "install") {
      openInstallDialog();
      return;
    }
    showTab("home");
  } catch (err) {
    alert(err.message);
  }
}

function setAvatarMenuOpen(open) {
  const menu = document.getElementById("avatar-menu");
  const btn = document.getElementById("who-photo");
  if (!menu || !btn) return;
  if (open) {
    setMenuOpen(false);
    setStreamSourceOpen(false);
    closeDateMenus();
  }
  menu.hidden = !open;
  btn.setAttribute("aria-expanded", open ? "true" : "false");
}

function setStreamSourceOpen(open) {
  const menu = document.getElementById("stream-source-menu");
  const btn = document.getElementById("btn-header-record");
  if (!menu || !btn) return;
  if (open) {
    setMenuOpen(false);
    setAvatarMenuOpen(false);
    closeDateMenus();
  }
  menu.hidden = !open;
  btn.setAttribute("aria-expanded", open ? "true" : "false");
}

document.getElementById("btn-menu").addEventListener("click", () => {
  setMenuOpen(!document.getElementById("top-actions").classList.contains("open"));
});
(() => {
  const nav = document.getElementById("top-actions");
  if (nav && "inert" in nav) nav.inert = true;
  bindHomeFolds();
})();
document.getElementById("menu-close").addEventListener("click", () => setMenuOpen(false));
document.getElementById("top-actions").addEventListener("click", (e) => {
  if (e.target.closest("button, a")) setMenuOpen(false);
});
document.getElementById("who-photo").addEventListener("click", (e) => {
  e.preventDefault();
  const menu = document.getElementById("avatar-menu");
  setAvatarMenuOpen(!!menu?.hidden);
});
document.getElementById("avatar-menu").addEventListener("click", (e) => {
  if (e.target.closest("button")) setAvatarMenuOpen(false);
});
document.getElementById("btn-header-notices").addEventListener("click", async () => {
  setNoticesWanted(!noticesWanted());
  if (noticesWanted()) {
    await enableDesktopNotices();
    if ("Notification" in window && Notification.permission === "denied") {
      alert(I18N.t("noticesDenied"));
    }
  } else {
    hideInAppNotice();
    paintNoticesButton();
  }
});
document.getElementById("notice-toast-open").addEventListener("click", () => {
  hideInAppNotice();
  handleNotifyClick(noticeToastData || {});
});
document.getElementById("notice-toast-close").addEventListener("click", hideInAppNotice);
document.getElementById("btn-header-record").addEventListener("click", () => {
  if (pubStream) {
    setStreamSourceOpen(false);
    stopPublish();
    return;
  }
  const menu = document.getElementById("stream-source-menu");
  setStreamSourceOpen(!!menu?.hidden);
});
document.getElementById("stream-source-menu").addEventListener("click", (e) => {
  const btn = e.target.closest("[data-stream-source]");
  if (!btn) return;
  setStreamSourceOpen(false);
  const source = btn.dataset.streamSource;
  if (source === "camera") startPublishCamera();
  else if (source === "display") startPublishDisplay();
  else if (source === "file") document.getElementById("stream-file").click();
});
document.getElementById("stream-file").addEventListener("change", async (e) => {
  const file = e.target.files?.[0];
  e.target.value = "";
  if (file) await startPublishFile(file);
});
document.getElementById("btn-header-play").addEventListener("click", () => {
  startWatch();
});
document.getElementById("stream-close").addEventListener("click", () => {
  closeStreamDialog();
});
document.getElementById("stream-chat-close").addEventListener("click", () => {
  setStreamChatVisible(false);
});
document.getElementById("stream-chat-show").addEventListener("click", () => {
  setStreamChatVisible(true);
});
document.getElementById("chat-close-bottom").addEventListener("click", () => {
  showTab("home");
});
document.getElementById("stream-dialog").addEventListener("close", () => {
  const video = document.getElementById("stream-video");
  if (!pubStream && video) video.srcObject = null;
  if (!pubStream) stopWatch(false);
  setStreamChatVisible(true);
  unloadLiveChat();
});
document.getElementById("app-tabs").addEventListener("click", (e) => {
  const btn = e.target.closest("[data-tab]");
  if (!btn) return;
  activateTab(btn.dataset.tab);
});
document.getElementById("top-actions").addEventListener("click", (e) => {
  const btn = e.target.closest("[data-tab]");
  if (!btn) return;
  activateTab(btn.dataset.tab);
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    setMenuOpen(false);
    setAvatarMenuOpen(false);
    setStreamSourceOpen(false);
    if (!document.querySelector("dialog[open]") && appTab !== "home") showTab("home");
    return;
  }
  if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
  if (e.altKey || e.metaKey || e.ctrlKey) return;
  if (document.querySelector("dialog[open]")) return;
  if (document.body.classList.contains("menu-open")) return;
  if (appTab !== "home") return;
  if (e.target?.closest("input, textarea, select, [contenteditable='true']")) return;
  e.preventDefault();
  stepFocusedDate(e.key === "ArrowRight" ? 1 : -1);
});
document.addEventListener("pointerdown", (e) => {
  if (document.body.classList.contains("menu-open") && !e.target.closest("#top-actions, #btn-menu")) {
    setMenuOpen(false);
  }
  if (!document.getElementById("avatar-menu")?.hidden && !e.target.closest(".face-cluster")) {
    setAvatarMenuOpen(false);
  }
  if (!document.getElementById("stream-source-menu")?.hidden && !e.target.closest("#stream-source")) {
    setStreamSourceOpen(false);
  }
  if (!e.target.closest(".date-menu")) closeDateMenus();
});

async function saveMyChannel(n, comment, v48) {
  const errEl = document.getElementById("channel-error");
  showError(errEl, "");
  const data = await api(`/api/me/channels/${n}`, {
    method: "PATCH",
    body: JSON.stringify({ comment, v48: !!v48 }),
  });
  me = data.user;
  paintMyChannels();
}

function savedChannelComment(n) {
  return (me?.channels || []).find((ch) => ch.number === n)?.comment || "";
}

function paintChannelDirty(input) {
  if (!input) return;
  const form = input.closest("form[data-channel]");
  if (!form) return;
  input.classList.toggle("dirty", input.value !== savedChannelComment(Number(form.dataset.channel)));
}

document.getElementById("my-channels").addEventListener("input", (e) => {
  if (e.target.id === "mixer-search") {
    paintMixerDesk();
    document.getElementById("mixer-search")?.focus();
    return;
  }
  if (e.target.id === "channel-all-search") {
    paintMyChannels();
    document.getElementById("channel-all-search")?.focus();
    return;
  }
  const input = e.target.closest("input[name=comment]");
  if (input) paintChannelDirty(input);
  const mixerComment = e.target.closest("[data-mixer-comment]");
  if (mixerComment) {
    mixerComment.classList.toggle("dirty", mixerComment.value !== savedMixerComment(Number(mixerComment.dataset.mixerComment)));
  }
});

document.getElementById("my-channels").addEventListener("change", async (e) => {
  if (e.target.id === "show-all-channels") {
    showAllChannels = e.target.checked;
    if (showAllChannels && !(mixer.channels || []).length) {
      await loadMixer();
      return;
    }
    paintMyChannels();
    return;
  }
  const userEl = e.target.closest("[data-mixer-user]");
  const commentEl = e.target.closest("[data-mixer-comment]");
  const n = Number(userEl?.dataset.mixerUser || commentEl?.dataset.mixerComment || 0);
  if (!n) return;
  try {
    await saveMixerChannel(n);
  } catch (err) {
    showError(document.getElementById("channel-error"), err.message);
  }
});

document.getElementById("my-channels").addEventListener("submit", async (e) => {
  const form = e.target.closest("form[data-channel]");
  if (!form) return;
  e.preventDefault();
  const n = Number(form.dataset.channel);
  const comment = form.querySelector("[name=comment]")?.value || "";
  const v48Btn = form.querySelector("[data-channel-v48]")
    || document.querySelector(`#my-channels [data-channel-v48="${n}"]`);
  const v48 = v48Btn?.getAttribute("aria-pressed") === "true";
  try {
    await saveMyChannel(n, comment, v48);
  } catch (err) {
    showError(document.getElementById("channel-error"), err.message);
  }
});

document.getElementById("my-channels").addEventListener("click", async (e) => {
  const mixerBtn = e.target.closest("[data-mixer-v48]");
  if (mixerBtn) {
    try {
      await saveMixerChannel(Number(mixerBtn.dataset.mixerV48), mixerBtn.getAttribute("aria-pressed") !== "true");
    } catch (err) {
      showError(document.getElementById("channel-error"), err.message);
    }
    return;
  }
  const btn = e.target.closest("[data-channel-v48]");
  if (!btn) return;
  const n = Number(btn.dataset.channelV48);
  const form = btn.closest("form[data-channel]")
    || document.querySelector(`#my-channels form[data-channel="${n}"]`);
  if (!n) return;
  const comment = form?.querySelector("[name=comment]")?.value ?? savedChannelComment(n);
  try {
    await saveMyChannel(n, comment, btn.getAttribute("aria-pressed") !== "true");
  } catch (err) {
    showError(document.getElementById("channel-error"), err.message);
  }
});

document.getElementById("show-past-dates")?.addEventListener("change", (e) => {
  showPastDates = !!e.target.checked;
  if (!showPastDates && focusedDateId && !visibleDates().some((d) => d.id === focusedDateId)) {
    focusedDateId = defaultFocusedDateId();
  }
  render();
});

document.getElementById("overview-list").addEventListener("click", (e) => {
  const row = e.target.closest("[data-jump]");
  if (!row) return;
  jumpToDate(row.dataset.jump);
});

document.getElementById("date-prev").addEventListener("click", () => stepFocusedDate(-1));
document.getElementById("date-next").addEventListener("click", () => stepFocusedDate(1));

document.getElementById("next-up").addEventListener("click", async (e) => {
  const jump = e.target.closest("[data-jump]");
  if (jump) {
    jumpToDate(jump.dataset.jump);
    return;
  }
  const commentsBtn = e.target.closest("[data-comments]");
  if (commentsBtn) {
    openComments(commentsBtn.dataset.comments);
    return;
  }
  const scheduleBtn = e.target.closest("[data-schedule]");
  if (scheduleBtn) {
    openSchedule(scheduleBtn.dataset.schedule);
    return;
  }
  const titlesBtn = e.target.closest("[data-titles]");
  if (titlesBtn) {
    openTitles(titlesBtn.dataset.titles);
    return;
  }
  const galleryBtn = e.target.closest("[data-gallery]");
  if (galleryBtn) {
    await openGallery(galleryBtn.dataset.gallery);
    return;
  }
  const mapBtn = e.target.closest("[data-map]");
  if (mapBtn) {
    openDateMap(mapBtn.dataset.map);
    return;
  }
  const promoBtn = e.target.closest("[data-promo]");
  if (promoBtn) {
    await openPromo(promoBtn.dataset.promo);
    return;
  }
  const remindBtn = e.target.closest("[data-remind]");
  if (remindBtn) {
    try {
      await sendVoteReminder(remindBtn.dataset.remind);
    } catch (err) {
      alert(err.message);
    }
    return;
  }
  const eventChat = e.target.closest("[data-event-chat]");
  if (!eventChat || isLocationOwner()) return;
  const date = dates.find((d) => d.id === eventChat.dataset.eventChat);
  if (!date) return;
  try {
    await openChat(`event:${date.id}`, date.title);
  } catch (err) {
    alert(err.message);
  }
});

datesEl.addEventListener("click", async (e) => {
  const menuBtn = e.target.closest("[data-date-menu]");
  if (menuBtn) {
    const wrap = menuBtn.closest(".date-menu");
    const menu = wrap?.querySelector(".date-menu-list");
    const willOpen = !!menu?.hidden;
    closeDateMenus();
    if (willOpen && menu) {
      menu.hidden = false;
      menuBtn.setAttribute("aria-expanded", "true");
    }
    return;
  }
  if (e.target.closest(".date-menu-list button")) closeDateMenus();
  const freezeBtn = e.target.closest("button[data-planner-freeze]");
  if (freezeBtn) {
    try {
      await api(`/api/dates/${freezeBtn.dataset.plannerFreeze}/freeze`, {
        method: "POST",
        body: JSON.stringify({ optionId: freezeBtn.dataset.option }),
      });
      await loadDates();
    } catch (err) {
      alert(err.message);
    }
    return;
  }
  const statusBtn = e.target.closest("button[data-planner-status]");
  if (statusBtn) {
    askDateAction({
      kind: statusBtn.dataset.plannerStatus,
      id: statusBtn.dataset.id,
    });
    return;
  }
  const deleteBtn = e.target.closest("button[data-planner-delete]");
  if (deleteBtn) {
    askDateAction({ kind: "delete", id: deleteBtn.dataset.plannerDelete });
    return;
  }
  const commentsBtn = e.target.closest("button[data-comments]");
  if (commentsBtn) {
    openComments(commentsBtn.dataset.comments);
    return;
  }
  const scheduleBtn = e.target.closest("button[data-schedule]");
  if (scheduleBtn) {
    openSchedule(scheduleBtn.dataset.schedule);
    return;
  }
  const titlesBtn = e.target.closest("button[data-titles]");
  if (titlesBtn) {
    openTitles(titlesBtn.dataset.titles);
    return;
  }
  const galleryBtn = e.target.closest("button[data-gallery]");
  if (galleryBtn) {
    await openGallery(galleryBtn.dataset.gallery);
    return;
  }
  const mapBtn = e.target.closest("button[data-map]");
  if (mapBtn) {
    openDateMap(mapBtn.dataset.map);
    return;
  }
  const promoBtn = e.target.closest("button[data-promo]");
  if (promoBtn) {
    await openPromo(promoBtn.dataset.promo);
    return;
  }
  const remindBtn = e.target.closest("button[data-remind]");
  if (remindBtn) {
    try {
      await sendVoteReminder(remindBtn.dataset.remind);
    } catch (err) {
      alert(err.message);
    }
    return;
  }
  const eventChat = e.target.closest("button[data-event-chat]");
  if (eventChat) {
    if (isLocationOwner()) return;
    const date = dates.find((d) => d.id === eventChat.dataset.eventChat);
    if (!date) return;
    try {
      await openChat(`event:${date.id}`, date.title);
    } catch (err) {
      alert(err.message);
    }
    return;
  }
  const btn = e.target.closest("button[data-choice]");
  if (!btn || btn.disabled) return;
  const voted = dates.find((d) => d.id === btn.dataset.id);
  if (!dateAllowsVote(voted)) return;
  const forOther = btn.dataset.user && btn.dataset.user !== me?.id;
  if (!canVote() && !forOther) return;
  if (forOther && !isPlanner()) return;
  try {
    const payload = { choice: btn.dataset.choice };
    if (btn.dataset.user) payload.userId = btn.dataset.user;
    if (btn.dataset.option) {
      payload.optionId = btn.dataset.option;
      await api(`/api/dates/${btn.dataset.id}/poll`, {
        method: "POST",
        body: JSON.stringify(payload),
      });
    } else {
      await api(`/api/dates/${btn.dataset.id}/vote`, {
        method: "POST",
        body: JSON.stringify(payload),
      });
    }
    await loadDates();
  } catch (err) {
    alert(err.message);
  }
});

document.getElementById("btn-new-date")?.addEventListener("click", () => {
  if (!isPlanner()) return;
  openPlannerDialog();
});

let pendingDateAction = null;

function askDateAction(action) {
  if (!action?.id || !action.kind) return;
  pendingDateAction = action;
  const brand = document.getElementById("date-confirm-brand");
  const title = document.getElementById("date-confirm-title");
  const lede = document.getElementById("date-confirm-lede");
  const ok = document.getElementById("date-confirm-ok");
  const dialog = document.getElementById("date-confirm-dialog");
  if (!dialog || !brand || !title || !lede || !ok) return;
  if (action.kind === "accepted") {
    brand.textContent = I18N.t("accept");
    title.textContent = I18N.t("confirmAcceptDate");
    ok.textContent = I18N.t("accept");
    ok.className = "btn confirm-accept";
  } else if (action.kind === "cancelled") {
    brand.textContent = I18N.t("cancelDate");
    title.textContent = I18N.t("confirmCancelDate");
    ok.textContent = I18N.t("cancelDate");
    ok.className = "btn confirm-cancel";
  } else {
    brand.textContent = I18N.t("delete");
    title.textContent = I18N.t("confirmDeleteDate");
    ok.textContent = I18N.t("delete");
    ok.className = "btn confirm-delete";
  }
  lede.textContent = I18N.t("confirmDateUndo");
  dialog.showModal();
}

async function confirmDateAction() {
  const action = pendingDateAction;
  pendingDateAction = null;
  document.getElementById("date-confirm-dialog")?.close();
  if (!action?.id) return;
  try {
    if (action.kind === "delete") {
      await api(`/api/dates/${action.id}`, { method: "DELETE" });
    } else {
      await api(`/api/dates/${action.id}/status`, {
        method: "POST",
        body: JSON.stringify({ status: action.kind }),
      });
    }
    await loadDates();
  } catch (err) {
    alert(err.message);
  }
}

document.getElementById("date-confirm-cancel")?.addEventListener("click", () => {
  pendingDateAction = null;
  document.getElementById("date-confirm-dialog")?.close();
});
document.getElementById("date-confirm-ok")?.addEventListener("click", () => {
  confirmDateAction();
});
document.getElementById("date-confirm-dialog")?.addEventListener("close", () => {
  pendingDateAction = null;
});

document.getElementById("planner-close")?.addEventListener("click", () => {
  document.getElementById("planner-dialog").close();
});

document.getElementById("planner-add-poll")?.addEventListener("click", () => {
  plannerPollRows.push({ startsAt: "", endsAt: "", autoEnd: "" });
  renderPlannerPollRows();
});

document.getElementById("planner-poll-options")?.addEventListener("click", (e) => {
  const btn = e.target.closest("[data-remove-planner-poll]");
  if (!btn) return;
  const i = Number(btn.dataset.removePlannerPoll);
  if (Number.isNaN(i)) return;
  plannerPollRows.splice(i, 1);
  if (plannerPollRows.length < 2) plannerPollRows.push({ startsAt: "", endsAt: "", autoEnd: "" });
  renderPlannerPollRows();
});

function syncPlannerPollRow(input) {
  const i = Number(input?.dataset.plannerPoll);
  const box = input?.closest(".planner-poll-row");
  const row = plannerPollRows[i];
  if (!row || !box) return;
  const start = When.joinWhen(box.querySelector("[data-field=start-date]")?.value, box.querySelector("[data-field=start-time]")?.value);
  const endDate = box.querySelector("[data-field=end-date]")?.value || box.querySelector("[data-field=start-date]")?.value || "";
  let end = When.joinWhen(endDate, box.querySelector("[data-field=end-time]")?.value);
  const startChanged = input.dataset.field === "start-date" || input.dataset.field === "start-time";
  if (start && startChanged && (!end || end === row.autoEnd)) {
    end = When.addHours(start, 3);
    row.autoEnd = end;
    When.setPair(box.querySelector("[data-field=end-date]"), box.querySelector("[data-field=end-time]"), end);
  }
  row.startsAt = start;
  row.endsAt = end;
  syncPlannerPollMode();
}

document.getElementById("planner-poll-options")?.addEventListener("input", (e) => {
  syncPlannerPollRow(e.target.closest("[data-planner-poll]"));
});
document.getElementById("planner-poll-options")?.addEventListener("change", (e) => {
  syncPlannerPollRow(e.target.closest("[data-planner-poll]"));
});

document.getElementById("planner-start-date")?.addEventListener("change", presetPlannerEnd);
document.getElementById("planner-start-time")?.addEventListener("change", presetPlannerEnd);
When.fillTimeSelect(document.getElementById("planner-start-time"), "");
When.fillTimeSelect(document.getElementById("planner-end-time"), "");

document.getElementById("planner-roles-wrap")?.addEventListener("change", (e) => {
  const input = e.target.closest("input[name=planner-role]");
  if (!input || !NEEDED_ROLES.includes(input.value)) {
    paintPlannerNeeded();
    return;
  }
  if (input.checked && !(plannerNeeded[input.value] || []).length) {
    plannerNeeded[input.value] = plannerPeopleForRole(input.value).map((u) => u.id);
  }
  paintPlannerNeeded();
});
document.getElementById("planner-form")?.addEventListener("change", (e) => {
  if (e.target.closest("[data-planner-needed]")) syncPlannerNeededFromDom();
});
document.getElementById("planner-location-id")?.addEventListener("change", applyPlannerLocation);

document.getElementById("planner-form")?.addEventListener("submit", async (e) => {
  e.preventDefault();
  const errEl = document.getElementById("planner-error");
  showError(errEl, "");
  const options = readPlannerPollRows();
  const roles = me?.role === "chorleiter"
    ? [...document.querySelectorAll("input[name=planner-role]:checked")].map((el) => el.value)
    : [];
  const body = {
    title: document.getElementById("planner-title").value,
    category: document.getElementById("planner-category").value,
    startsAt: options.length >= 2 ? "" : toISO(plannerStartLocal()),
    endsAt: options.length >= 2 ? "" : toISO(plannerEndLocal()),
    locationId: document.getElementById("planner-location-id")?.value || "",
    location: document.getElementById("planner-location").value,
    notes: document.getElementById("planner-notes").value,
    roles,
    needed: readPlannerNeeded(),
    bring: {
      mic: document.getElementById("planner-bring-mic").checked,
      cable: document.getElementById("planner-bring-cable").checked,
      stand: document.getElementById("planner-bring-stand").checked,
      dress: document.querySelector("input[name=planner-dress]:checked")?.value || "",
    },
    options,
  };
  try {
    const data = await api("/api/dates", { method: "POST", body: JSON.stringify(body) });
    document.getElementById("planner-dialog").close();
    if (data.date?.id) focusedDateId = data.date.id;
    await loadDates();
  } catch (err) {
    showError(errEl, err.message);
  }
});

document.getElementById("comment-close").addEventListener("click", () => {
  document.getElementById("comment-dialog").close();
  commentDateId = "";
});

document.getElementById("comment-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const errEl = document.getElementById("comment-error");
  showError(errEl, "");
  try {
    await api(`/api/dates/${commentDateId}/comments`, {
      method: "POST",
      body: JSON.stringify({ text: document.getElementById("comment-text").value }),
    });
    document.getElementById("comment-text").value = "";
    await loadDates();
  } catch (err) {
    showError(errEl, err.message);
  }
});

function paintGallerySize() {
  const dialog = document.getElementById("gallery-dialog");
  const shrink = document.getElementById("gallery-shrink");
  const expand = document.getElementById("gallery-expand");
  if (!dialog || !shrink || !expand) return;
  const full = dialog.classList.contains("full");
  shrink.disabled = !full;
  expand.disabled = full;
  shrink.setAttribute("aria-pressed", full ? "false" : "true");
  expand.setAttribute("aria-pressed", full ? "true" : "false");
}

function setGalleryFull(full) {
  const dialog = document.getElementById("gallery-dialog");
  dialog.classList.toggle("full", full);
  paintGallerySize();
}

document.getElementById("gallery-close").addEventListener("click", () => {
  document.getElementById("gallery-dialog").close();
});

document.getElementById("promo-close").addEventListener("click", () => {
  document.getElementById("promo-dialog").close();
});

document.getElementById("promo-dialog").addEventListener("close", () => {
  promoDateId = "";
  promoItems = [];
  promoNote = "";
  const list = document.getElementById("promo-list");
  if (list) list.innerHTML = "";
});

document.getElementById("gallery-shrink").addEventListener("click", () => setGalleryFull(false));
document.getElementById("gallery-expand").addEventListener("click", () => setGalleryFull(true));

document.getElementById("gallery-dialog").addEventListener("close", () => {
  galleryDateId = "";
  galleryItems = [];
  document.getElementById("gallery-dialog").classList.remove("full");
  document.getElementById("gallery-list").innerHTML = "";
  setGalleryProgress(false);
});

document.getElementById("gallery-add").addEventListener("click", () => {
  const input = document.getElementById("gallery-file");
  input.value = "";
  input.click();
});

const GALLERY_MAX_PHOTO = 8 * 1024 * 1024;
const GALLERY_MAX_VIDEO = 1024 * 1024 * 1024;
const GALLERY_PROGRESS_MIN = 1024 * 1024;

function isGalleryVideo(file) {
  return String(file.type || "").startsWith("video/") || /\.(mp4|m4v|webm|mov)$/i.test(file.name || "");
}

function galleryMaxFor(file) {
  return isGalleryVideo(file) ? GALLERY_MAX_VIDEO : GALLERY_MAX_PHOTO;
}

function setGalleryProgress(on, name, loaded, total) {
  const box = document.getElementById("gallery-progress");
  const nameEl = document.getElementById("gallery-progress-name");
  const pctEl = document.getElementById("gallery-progress-pct");
  const bar = document.getElementById("gallery-progress-bar");
  if (!box) return;
  box.hidden = !on;
  if (!on) {
    if (bar) bar.value = 0;
    if (nameEl) nameEl.textContent = "";
    if (pctEl) pctEl.textContent = "";
    return;
  }
  const pct = total > 0 ? Math.min(100, Math.round((loaded / total) * 100)) : 0;
  if (nameEl) nameEl.textContent = name || I18N.t("galleryUploading");
  if (pctEl) pctEl.textContent = `${pct}%`;
  if (bar) bar.value = pct;
}

function uploadGalleryFile(url, file, onProgress) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", url);
    xhr.withCredentials = true;
    xhr.upload.addEventListener("progress", (e) => {
      if (e.lengthComputable && onProgress) onProgress(e.loaded, e.total);
    });
    xhr.onload = () => {
      let data = {};
      try { data = JSON.parse(xhr.responseText || "{}"); } catch {}
      if (xhr.status >= 200 && xhr.status < 300) resolve(data);
      else reject(new Error(I18N.error(data.error || xhr.statusText || String(xhr.status))));
    };
    xhr.onerror = () => reject(new Error(I18N.t("errFile")));
    xhr.onabort = () => reject(new Error(I18N.t("errFile")));
    const fd = new FormData();
    fd.append("file", file);
    xhr.send(fd);
  });
}

async function uploadGalleryFiles(url, files, onProgress) {
  const errors = [];
  const showBar = files.some((f) => f.size >= GALLERY_PROGRESS_MIN || isGalleryVideo(f));
  let doneBytes = 0;
  const totalBytes = files.reduce((n, f) => n + (f.size || 0), 0);
  for (const file of files) {
    if (file.size > galleryMaxFor(file)) {
      errors.push(`${file.name}: ${I18N.t("errFileLarge")}`);
      doneBytes += file.size || 0;
      continue;
    }
    try {
      await uploadGalleryFile(url, file, (loaded) => {
        if (showBar && onProgress) onProgress(file.name, doneBytes + loaded, totalBytes);
      });
    } catch (err) {
      errors.push(`${file.name}: ${err.message}`);
    }
    doneBytes += file.size || 0;
    if (showBar && onProgress) onProgress(file.name, doneBytes, totalBytes);
  }
  return errors;
}

document.getElementById("gallery-file").addEventListener("change", async (e) => {
  const files = [...(e.target.files || [])];
  const errEl = document.getElementById("gallery-error");
  const addBtn = document.getElementById("gallery-add");
  showError(errEl, "");
  if (!files.length || !galleryDateId) return;
  addBtn.disabled = true;
  try {
    const errors = await uploadGalleryFiles(
      `/api/dates/${encodeURIComponent(galleryDateId)}/gallery`,
      files,
      (name, loaded, total) => setGalleryProgress(true, name, loaded, total),
    );
    await loadDates();
    await openGallery(galleryDateId);
    if (errors.length) showError(errEl, errors.join("\n"));
  } catch (err) {
    showError(errEl, err.message);
  } finally {
    setGalleryProgress(false);
    addBtn.disabled = false;
    e.target.value = "";
  }
});

document.getElementById("gallery-hub-close").addEventListener("click", () => {
  closeHubGalleryView();
  showTab("home");
});
document.getElementById("gallery-hub-close-bottom").addEventListener("click", () => {
  closeHubGalleryView();
  showTab("home");
});
document.getElementById("hub-gallery-photo-btn").addEventListener("click", () => {
  const input = document.getElementById("hub-gallery-photo");
  input.value = "";
  input.click();
});
document.getElementById("hub-gallery-video-btn").addEventListener("click", () => {
  const input = document.getElementById("hub-gallery-video");
  input.value = "";
  input.click();
});
document.getElementById("hub-gallery-upload-btn").addEventListener("click", () => {
  const input = document.getElementById("hub-gallery-upload");
  input.value = "";
  input.click();
});
document.getElementById("hub-gallery-photo").addEventListener("change", async (e) => {
  const files = [...(e.target.files || [])];
  e.target.value = "";
  await uploadHubFiles("photo", files);
});
document.getElementById("hub-gallery-video").addEventListener("change", async (e) => {
  const files = [...(e.target.files || [])];
  e.target.value = "";
  await uploadHubFiles("video", files);
});
document.getElementById("hub-gallery-upload").addEventListener("change", async (e) => {
  const files = [...(e.target.files || [])];
  e.target.value = "";
  const eventOpen = hubOpenAlbum()?.kind === "date";
  const accepted = eventOpen ? files : files.filter((file) => !isGalleryVideo(file));
  const skipped = files.length - accepted.length;
  await uploadHubFiles("upload", accepted);
  if (skipped) {
    showError(document.getElementById("hub-gallery-error"), I18N.t("errFileType"));
  }
});
document.getElementById("hub-gallery-back").addEventListener("click", () => {
  closeHubAlbum();
});
document.getElementById("hub-gallery-share").addEventListener("click", () => {
  shareHubPicks();
});
document.getElementById("hub-gallery-list").addEventListener("change", (e) => {
  const input = e.target.closest("[data-hub-pick]");
  if (!input) return;
  const key = input.dataset.hubPick;
  let n = 1;
  let extra = {};
  if (key.startsWith("album:")) n = findHubAlbum(key.slice("album:".length))?.count || 0;
  else if (key.startsWith("month:")) {
    const ym = key.split(":").slice(2).join(":");
    n = hubMonths.find((item) => galleryMonthKey(item.year, item.month) === ym)?.count || 0;
  } else if (key.startsWith("item:")) {
    const albumId = key.split(":")[1];
    const itemId = key.split(":").slice(2).join(":");
    extra = findHubItem(albumId, itemId) || {};
  }
  setHubPick(key, input.checked, n, extra);
});
document.getElementById("hub-gallery-list").addEventListener("click", (e) => {
  if (e.target.closest(".hub-gallery-check")) return;
  const itemBtn = e.target.closest("[data-hub-item]");
  if (itemBtn) {
    openHubGalleryItem(itemBtn.dataset.hubAlbum, itemBtn.dataset.hubItem);
    return;
  }
  const monthBtn = e.target.closest("[data-hub-month]");
  if (monthBtn) {
    const [year, month] = monthBtn.dataset.hubMonth.split("-").map(Number);
    if (year && month) openHubMonth(year, month);
    return;
  }
  const openBtn = e.target.closest("[data-hub-open]");
  if (openBtn) openHubAlbum(openBtn.dataset.hubOpen);
});
document.getElementById("hub-gallery-view-close").addEventListener("click", () => {
  closeHubGalleryView();
});
document.getElementById("hub-gallery-view").addEventListener("close", () => {
  const media = document.getElementById("hub-gallery-view-media");
  if (media) media.innerHTML = "";
});

function memberColor(id) {
  let h = 0;
  for (const ch of String(id || "")) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return MEMBER_COLORS[h % MEMBER_COLORS.length];
}

function chatDayKey(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
}

function formatChatDay(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const day = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const diff = Math.round((today - day) / 86400000);
  if (diff === 0) return I18N.t("chatToday");
  if (diff === 1) return I18N.t("chatYesterday");
  return d.toLocaleDateString(I18N.locale(), {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: now.getFullYear() === d.getFullYear() ? undefined : "numeric",
  });
}

function formatChatWhen(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleTimeString(I18N.locale(), { hour: "2-digit", minute: "2-digit" });
}

function applyUnread(map) {
  chatUnread = { ...(map || {}) };
}

function unreadCount(room) {
  return Number(chatUnread[room] || 0);
}

function chatBadge(n) {
  if (!n) return "";
  return `<span class="chat-unread">${n > 99 ? "99+" : n}</span>`;
}

function noteChatMessage(m) {
  if (!m?.room) return;
  if (isDMRoom(m.room)) {
    rememberDMMessages(m.room, [m], m.userId && m.userId !== me?.id ? { id: m.userId, nickname: m.nickname || "" } : null);
    notifyChatMessage(m);
    return;
  }
  if (CHAT_ROOMS.includes(m.room) || isLeadRoom(m.room)) {
    if (chatRoom === m.room) {
      chatUnread[m.room] = 0;
      api(`/api/chats/${encodeURIComponent(m.room)}/read`, { method: "POST" }).catch(() => {});
      renderChatTabs();
    } else if (!(me && !m.isAdmin && m.userId === me.id)) {
      chatUnread[m.room] = unreadCount(m.room) + 1;
      renderChatTabs();
    }
  }
  notifyChatMessage(m);
}

function renderChatTabs() {
  const box = document.getElementById("chat-tabs");
  box.querySelectorAll("[data-lead-chat]").forEach((el) => el.remove());
  let any = false;
  box.querySelectorAll("[data-chat]").forEach((btn) => {
    const show = !isLocationOwner() && canUseChatRoom(btn.dataset.chat);
    btn.hidden = !show;
    btn.classList.toggle("on", show && chatRoom === btn.dataset.chat);
    const n = show ? unreadCount(btn.dataset.chat) : 0;
    const label = I18N.t(`chat.${btn.dataset.chat}`);
    btn.innerHTML = `${escapeHtml(label)}${chatBadge(n)}`;
    btn.setAttribute("aria-label", n ? `${label}, ${n}` : label);
    if (show) any = true;
  });
  const leadTabs = isChoirDirector() || (isLocationOwner() && leadChats.length > 1);
  if (leadTabs) {
    leadChats.forEach((c) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "btn ghost chat-tab";
      btn.dataset.chat = c.room;
      btn.dataset.leadChat = "1";
      const n = unreadCount(c.room);
      const label = leadChatLabel(c);
      btn.innerHTML = `${escapeHtml(label)}${chatBadge(n)}`;
      btn.classList.toggle("on", chatRoom === c.room);
      btn.setAttribute("aria-label", n ? `${label}, ${n}` : label);
      box.append(btn);
      any = true;
    });
  }
  box.hidden = !any;
  paintMenuUnread();
  paintHeaderChat();
}

function chatUnreadTotal() {
  const rooms = CHAT_ROOMS.reduce((sum, room) => sum + (canUseChatRoom(room) ? unreadCount(room) : 0), 0);
  return rooms + leadChats.reduce((sum, c) => sum + unreadCount(c.room), 0);
}

function paintUnreadBadge(id, n) {
  const badge = document.getElementById(id);
  if (!badge) return;
  badge.hidden = n === 0;
  badge.textContent = n > 99 ? "99+" : String(n);
}

function paintMenuUnread() {
  paintUnreadBadge("menu-unread", chatUnreadTotal());
}

function paintHeaderChat() {
  const btn = document.getElementById("btn-header-chat");
  const lead = isLocationOwner() ? primaryLeadChat() : null;
  const room = lead?.room || primaryChatRoom();
  if (btn) btn.hidden = !room;
  const n = isLocationOwner()
    ? leadChats.reduce((sum, c) => sum + unreadCount(c.room), 0)
    : chatUnreadTotal();
  paintUnreadBadge("header-chat-unread", n);
  const label = lead
    ? I18N.t("chatLead").replace("{name}", leadChatLabel(lead))
    : room && CHAT_ROOMS.includes(room)
      ? I18N.t(`chat.${room}`)
      : I18N.t("chatBrand");
  if (btn) {
    btn.setAttribute("aria-label", n ? `${label}, ${n}` : label);
    btn.setAttribute("data-tip", label);
  }
}

function chatAuthorKey(m) {
  return m.isAdmin ? "admin" : m.userId;
}

function chatReactionsHTML(m) {
  if (isDMRoom(chatRoom) || isDMRoom(m?.room)) return "";
  const chips = (m.reactions || []).map((r) => `
    <button type="button" class="chat-react ${r.mine ? "on" : ""}" data-id="${m.id}" data-react="${r.emoji}">
      ${r.emoji}<span>${r.count}</span>
    </button>`).join("");
  const picks = CHAT_EMOJIS.map((emoji) => `
    <button type="button" data-id="${m.id}" data-react="${emoji}">${emoji}</button>`).join("");
  return `<div class="chat-reacts">
    ${chips}
    <button type="button" class="chat-react-add" data-pick="${m.id}" aria-label="${escapeHtml(I18N.t("chatReact"))}">+</button>
    <div class="chat-picker" hidden data-picker="${m.id}">${picks}</div>
  </div>`;
}

function formatVoiceDur(ms) {
  const sec = Math.max(0, Math.round((Number(ms) || 0) / 1000));
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`;
}

function chatVoiceURL(room, id) {
  return `${CHAT_API}/${encodeURIComponent(room)}/messages/${encodeURIComponent(id)}/voice`;
}

function chatMediaURL(room, id) {
  return `${CHAT_API}/${encodeURIComponent(room)}/messages/${encodeURIComponent(id)}/media`;
}

function chatMediaDelete(m) {
  if (!canDeleteChat(m)) return "";
  return `<button type="button" class="chat-voice-del" data-voice-delete="${m.id}" aria-label="${escapeHtml(I18N.t("chatMediaDelete"))}"></button>`;
}

function chatBodyHTML(m) {
  if (m.kind === "voice") {
    const src = chatVoiceURL(m.room || chatRoom, m.id);
    const text = m.text ? `<p class="chat-voice-text">${escapeHtml(m.text)}</p>` : "";
    const del = canDeleteChat(m)
      ? `<button type="button" class="chat-voice-del" data-voice-delete="${m.id}" aria-label="${escapeHtml(I18N.t("chatVoiceDelete"))}"></button>`
      : "";
    return `<div class="chat-voice">
      <button type="button" class="chat-voice-play" data-voice="${m.id}" aria-label="${escapeHtml(I18N.t("chatVoicePlay"))}"></button>
      <span class="chat-voice-track" aria-hidden="true"><i data-voice-bar="${m.id}"></i></span>
      <span class="chat-voice-dur" data-voice-dur="${m.id}">${formatVoiceDur(m.durationMs)}</span>
      ${del}
      <audio preload="none" src="${escapeHtml(src)}" data-voice-audio="${m.id}"></audio>
    </div>${text}`;
  }
  if (m.kind === "image" || m.kind === "video") {
    const src = chatMediaURL(m.room || chatRoom, m.id);
    const media = m.kind === "video"
      ? `<video controls playsinline preload="metadata" src="${escapeHtml(src)}"></video>`
      : `<a href="${escapeHtml(src)}" target="_blank" rel="noopener"><img src="${escapeHtml(src)}" alt="" /></a>`;
    return `<div class="chat-media">${media}${chatMediaDelete(m)}</div>`;
  }
  if (editingChatId === m.id) {
    return `<form class="chat-edit-form" data-chat-save="${m.id}">
      <textarea maxlength="2000" rows="2" required>${escapeHtml(m.text || "")}</textarea>
      <div class="chat-edit-btns">
        <button type="submit">${escapeHtml(I18N.t("save"))}</button>
        <button type="button" class="btn ghost" data-chat-edit-cancel>${escapeHtml(I18N.t("cancel"))}</button>
      </div>
    </form>`;
  }
  return `<p class="chat-text">${escapeHtml(m.text)}</p>`;
}

function isChatText(m) {
  return !m?.kind || m.kind === "text";
}

function canEditChat(m) {
  return !!(canDeleteChat(m) && isChatText(m));
}

function chatActionsHTML(m) {
  if (editingChatId === m.id) return "";
  const edit = canEditChat(m)
    ? `<button type="button" class="chat-edit-btn" data-chat-edit="${m.id}" aria-label="${escapeHtml(I18N.t("chatEdit"))}"></button>`
    : "";
  const del = canDeleteChat(m) && isChatText(m)
    ? `<button type="button" class="chat-voice-del" data-voice-delete="${m.id}" aria-label="${escapeHtml(I18N.t("chatDelete"))}"></button>`
    : "";
  if (!edit && !del) return "";
  return `<div class="chat-tools">${edit}${del}</div>`;
}

function chatMessageHTML(m, stacked) {
  const mine = !!(me && !m.isAdmin && m.userId === me.id);
  const color = m.isAdmin ? "#f0a35e" : memberColor(m.userId);
  const face = mine ? "" : Photo.html({
    id: m.isAdmin ? "" : m.userId,
    nickname: m.nickname,
    hasPhoto: !m.isAdmin && m.hasPhoto,
    photoUpdatedAt: m.photoUpdatedAt,
  }, "sm");
  return `<article class="chat-row ${mine ? "mine" : "theirs"}${stacked ? " stack" : ""}" data-msg="${m.id}">
    ${face}
    <div class="chat-col">
      <div class="chat-bubble" data-msg="${m.id}">
        <p class="chat-name" style="color:${color}">${escapeHtml(m.nickname)}</p>
        ${chatBodyHTML(m)}
        <span class="chat-time">${escapeHtml(formatChatWhen(m.createdAt))}</span>
      </div>
      ${chatActionsHTML(m)}
      ${chatReactionsHTML(m)}
    </div>
  </article>`;
}

function chatTimeMs(iso) {
  const t = Date.parse(iso);
  return Number.isNaN(t) ? 0 : t;
}

function scrollChatToLastSeen(lastSeen) {
  const list = chatListEl();
  if (!list) return;
  const seenMs = chatTimeMs(lastSeen);
  if (seenMs) {
    let lastRead = null;
    for (const m of chatMessages) {
      if (chatTimeMs(m.createdAt) <= seenMs) lastRead = m;
    }
    const el = lastRead && list.querySelector(`[data-msg="${lastRead.id}"]`);
    if (el) {
      const top = el.getBoundingClientRect().top - list.getBoundingClientRect().top + list.scrollTop;
      list.scrollTop = Math.max(0, top - Math.max(0, (list.clientHeight - el.offsetHeight) / 2));
      return;
    }
  }
  list.scrollTop = list.scrollHeight;
}

function renderChat(keepTop, lastSeen) {
  const list = chatListEl();
  if (!list) return;
  const atBottom = list.scrollHeight - list.scrollTop - list.clientHeight < 48;
  list.innerHTML = chatMessages.length
    ? chatMessages.map((m, i) => {
      const prev = chatMessages[i - 1];
      const newDay = !prev || chatDayKey(prev.createdAt) !== chatDayKey(m.createdAt);
      const stacked = !newDay && !!(prev && chatAuthorKey(prev) === chatAuthorKey(m));
      const heading = newDay && formatChatDay(m.createdAt)
        ? `<p class="chat-day">${escapeHtml(formatChatDay(m.createdAt))}</p>`
        : "";
      return heading + chatMessageHTML(m, stacked);
    }).join("")
    : `<p class="muted">${I18N.t("noMessages")}</p>`;
  list.querySelectorAll("audio[data-voice-audio]").forEach(bindVoiceAudio);
  if (keepTop != null && !atBottom) {
    list.scrollTop = keepTop;
    return;
  }
  if (lastSeen) {
    scrollChatToLastSeen(lastSeen);
    return;
  }
  list.scrollTop = list.scrollHeight;
}

function applyReactions(messageId, reactions) {
  const m = chatMessages.find((x) => x.id === messageId);
  if (!m) return;
  const list = chatListEl();
  m.reactions = reactions || [];
  renderChat(list?.scrollTop);
}

function appendChat(msg) {
  if (!msg?.id || chatMessages.some((m) => m.id === msg.id)) return;
  chatMessages.push(msg);
  persistOpenDM();
  renderChat();
}

function upsertChat(msg) {
  if (!msg?.id) return;
  const i = chatMessages.findIndex((m) => m.id === msg.id);
  if (i < 0) {
    appendChat(msg);
    return;
  }
  const list = chatListEl();
  chatMessages[i] = { ...chatMessages[i], ...msg };
  persistOpenDM();
  renderChat(list?.scrollTop);
}

function removeChat(id) {
  const next = chatMessages.filter((m) => m.id !== id);
  if (next.length === chatMessages.length) return;
  const list = chatListEl();
  chatMessages = next;
  persistOpenDM();
  renderChat(list?.scrollTop);
}

let editingChatId = "";

function canDeleteChat(m) {
  if (isDMRoom(chatRoom) || isDMRoom(m?.room)) return false;
  return !!(me && m && !m.isAdmin && m.userId === me.id);
}

async function saveChatEdit(id, text) {
  if (!chatRoom || !id) return;
  try {
    const data = await api(`/api/chats/${encodeURIComponent(chatRoom)}/messages/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body: JSON.stringify({ text }),
    });
    editingChatId = "";
    upsertChat(data.message);
  } catch (err) {
    showError(chatErrorEl(), err.message);
  }
}

async function deleteChatMessage(id) {
  if (!chatRoom || !id) return;
  if (!confirm(I18N.t("confirmDeleteMessage"))) return;
  try {
    await api(`/api/chats/${encodeURIComponent(chatRoom)}/messages/${encodeURIComponent(id)}`, { method: "DELETE" });
    removeChat(id);
  } catch (err) {
    showError(chatErrorEl(), err.message);
  }
}

function streamChatOpen() {
  return !!document.getElementById("stream-dialog")?.open;
}

function chatListEl() {
  return document.getElementById(streamChatOpen() ? "stream-chat-list" : "chat-list");
}

function chatTextEl() {
  return document.getElementById(streamChatOpen() ? "stream-chat-text" : "chat-text");
}

function chatErrorEl() {
  return document.getElementById(streamChatOpen() ? "stream-chat-error" : "chat-error");
}

function chatFormEl() {
  return document.getElementById(streamChatOpen() ? "stream-chat-form" : "chat-form");
}

function chatRecEl() {
  return document.getElementById(streamChatOpen() ? "stream-chat-rec" : "chat-rec");
}

function chatRecTimeEl() {
  return document.getElementById(streamChatOpen() ? "stream-chat-rec-time" : "chat-rec-time");
}

function chatEmojiToggleEl() {
  return document.getElementById(streamChatOpen() ? "stream-chat-emoji-toggle" : "chat-emoji-toggle");
}

function chatEmojiPanelEl() {
  return document.getElementById(streamChatOpen() ? "stream-chat-emoji-panel" : "chat-emoji-panel");
}

function chatTitle(room, title) {
  if (title) return title;
  if (isDMRoom(room)) return chatPeer?.nickname || I18N.t("chatPrivate");
  if (isLeadRoom(room)) {
    const lead = leadChats.find((c) => c.room === room);
    return leadChatLabel(lead) || chatPeer?.nickname || I18N.t("chatLeadFallback");
  }
  if (room === LIVE_ROOM) return I18N.t("chat.live");
  if (CHAT_ROOMS.includes(room)) return I18N.t(`chat.${room}`);
  return I18N.t("eventChat");
}

function paintChatComposerMode() {
  document.getElementById("chat-form")?.classList.toggle("temp-dm", isDMRoom(chatRoom));
  const brand = document.querySelector("#chat-dialog .brand");
  if (brand) brand.textContent = I18N.t(isDMRoom(chatRoom) ? "chatPrivate" : "chatBrand");
  paintChatCallActions();
}

let voiceRec = null;

function voiceMime() {
  const types = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus"];
  if (!window.MediaRecorder) return "";
  for (const t of types) {
    if (MediaRecorder.isTypeSupported(t)) return t;
  }
  return "";
}

function setVoiceRecording(on) {
  const form = chatFormEl();
  const rec = chatRecEl();
  if (form) form.classList.toggle("recording", on);
  if (rec) rec.hidden = !on;
}

function stopVoiceTracks() {
  voiceRec?.stream?.getTracks().forEach((t) => t.stop());
}

function discardVoiceRecord() {
  if (voiceRec?.timer) clearInterval(voiceRec.timer);
  if (voiceRec?.recorder && voiceRec.recorder.state !== "inactive") {
    voiceRec.discard = true;
    try { voiceRec.recorder.stop(); } catch {}
  }
  stopVoiceTracks();
  voiceRec = null;
  setVoiceRecording(false);
  const time = chatRecTimeEl();
  if (time) time.textContent = "0:00";
}

async function startVoiceRecord() {
  if (isDMRoom(chatRoom)) return;
  const errEl = chatErrorEl();
  showError(errEl, "");
  if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
    showError(errEl, I18N.t("errVoiceUnsupported"));
    return;
  }
  setChatEmojiOpen(false);
  let stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  } catch {
    showError(errEl, I18N.t("errVoiceDenied"));
    return;
  }
  const mime = voiceMime();
  const recorder = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
  const chunks = [];
  const started = Date.now();
  recorder.ondataavailable = (e) => { if (e.data?.size) chunks.push(e.data); };
  recorder.onstop = () => {
    stopVoiceTracks();
    const discard = !voiceRec || voiceRec.discard;
    const type = recorder.mimeType || mime || "audio/webm";
    const ms = Date.now() - started;
    voiceRec = null;
    setVoiceRecording(false);
    if (discard) return;
    sendVoice(new Blob(chunks, { type }), ms);
  };
  voiceRec = {
    recorder,
    stream,
    started,
    discard: false,
    timer: setInterval(() => {
      const ms = Date.now() - started;
      const time = chatRecTimeEl();
      if (time) time.textContent = formatVoiceDur(ms);
      if (ms >= VOICE_MAX_MS) finishVoiceRecord(false);
    }, 200),
  };
  setVoiceRecording(true);
  recorder.start(250);
}

function finishVoiceRecord(discard) {
  if (!voiceRec) return;
  if (voiceRec.timer) clearInterval(voiceRec.timer);
  voiceRec.discard = discard;
  if (voiceRec.recorder && voiceRec.recorder.state !== "inactive") {
    voiceRec.recorder.stop();
    return;
  }
  stopVoiceTracks();
  voiceRec = null;
  setVoiceRecording(false);
}

async function sendVoice(blob, ms) {
  const errEl = chatErrorEl();
  if (!chatRoom || !blob || blob.size < 64 || ms < 400) {
    showError(errEl, I18N.t("errVoiceEmpty"));
    return;
  }
  const ext = blob.type.includes("mp4") ? "m4a" : blob.type.includes("ogg") ? "ogg" : blob.type.includes("wav") ? "wav" : "webm";
  const form = new FormData();
  form.append("file", blob, `voice.${ext}`);
  form.append("durationMs", String(Math.min(VOICE_MAX_MS, Math.round(ms))));
  try {
    const res = await fetch(`${CHAT_API}/${encodeURIComponent(chatRoom)}/voice`, {
      method: "POST",
      credentials: "same-origin",
      body: form,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(I18N.error(data.error || res.statusText));
    appendChat(data.message);
  } catch (err) {
    showError(errEl, err.message);
  }
}

function bindVoiceAudio(audio) {
  const id = audio.dataset.voiceAudio;
  audio.addEventListener("timeupdate", () => {
    const bar = document.querySelector(`[data-voice-bar="${id}"]`);
    const durEl = document.querySelector(`[data-voice-dur="${id}"]`);
    if (bar && audio.duration) bar.style.width = `${(audio.currentTime / audio.duration) * 100}%`;
    if (durEl) durEl.textContent = formatVoiceDur((audio.duration ? audio.duration - audio.currentTime : audio.currentTime) * 1000);
  });
  audio.addEventListener("ended", () => {
    const btn = document.querySelector(`[data-voice="${id}"]`);
    const bar = document.querySelector(`[data-voice-bar="${id}"]`);
    const durEl = document.querySelector(`[data-voice-dur="${id}"]`);
    const msg = chatMessages.find((m) => m.id === id);
    if (btn) {
      btn.classList.remove("on");
      btn.setAttribute("aria-label", I18N.t("chatVoicePlay"));
    }
    if (bar) bar.style.width = "0%";
    if (durEl) durEl.textContent = formatVoiceDur(msg?.durationMs || (audio.duration || 0) * 1000);
  });
}

function toggleChatVoice(id) {
  const audio = document.querySelector(`audio[data-voice-audio="${id}"]`);
  const btn = document.querySelector(`[data-voice="${id}"]`);
  if (!audio || !btn) return;
  document.querySelectorAll("audio[data-voice-audio]").forEach((el) => {
    if (el === audio) return;
    el.pause();
    const other = document.querySelector(`[data-voice="${el.dataset.voiceAudio}"]`);
    if (other) {
      other.classList.remove("on");
      other.setAttribute("aria-label", I18N.t("chatVoicePlay"));
    }
  });
  if (!audio.paused) {
    audio.pause();
    btn.classList.remove("on");
    btn.setAttribute("aria-label", I18N.t("chatVoicePlay"));
    return;
  }
  audio.play().catch(() => {});
  btn.classList.add("on");
  btn.setAttribute("aria-label", I18N.t("chatVoicePause"));
}

function showEphemeralChat(room, peer, messages) {
  const local = rememberedDM(room);
  chatRoom = room;
  chatPeer = peer && peer.id
    ? { id: peer.id, nickname: peer.nickname || local.peer?.nickname || "" }
    : (local.peer || chatPeer);
  chatMessages = mergeDMMessages(local.messages, messages);
  rememberDMMessages(room, chatMessages, chatPeer);
  renderChatTabs();
  document.getElementById("chat-title").textContent = chatTitle(room, chatPeer?.nickname);
  discardVoiceRecord();
  document.getElementById("chat-text").value = "";
  showError(document.getElementById("chat-error"), "");
  const input = document.getElementById("chat-text");
  input.placeholder = I18N.t("chatWrite");
  paintChatComposerMode();
  showTab("chat");
  setChatFull(true);
  paintChatSize();
  renderChat();
  input.focus();
}

async function openPrivateChat(peerId, nickname) {
  if (!me || !peerId || peerId === me.id) return;
  try {
    if (isDMRoom(chatRoom) && dmPeerId(chatRoom) !== peerId) {
      hangupCall(true);
      await api(`/api/dms/${encodeURIComponent(dmPeerId(chatRoom))}/close`, { method: "POST" }).catch(() => {});
    }
    const data = await api(`/api/dms/${encodeURIComponent(peerId)}`, { method: "POST" });
    showEphemeralChat(data.room, data.peer || { id: peerId, nickname: nickname || "" }, data.messages || []);
  } catch (err) {
    showError(document.getElementById("chat-error"), err.message);
  }
}

function receiveDMOpen(data) {
  if (!data?.room || !isDMRoom(data.room)) return;
  if (isDMRoom(chatRoom) && chatRoom !== data.room) {
    notifyDMClose(chatRoom);
  }
  showEphemeralChat(data.room, data.peer, data.messages || []);
}

function receiveDMClose(data) {
  if (!data?.room || data.room !== chatRoom) return;
  dmIgnoreClose = true;
  showTab("home");
  dmIgnoreClose = false;
}

async function openChat(room, title) {
  const event = room.startsWith("event:");
  const lead = leadChats.find((c) => c.room === room);
  if (!me || isDMRoom(room) || (!event && !lead && !canUseChatRoom(room))) return;
  if (isDMRoom(chatRoom)) {
    hangupCall(true);
    notifyDMClose(chatRoom);
  }
  chatPeer = lead?.peer || null;
  chatRoom = room;
  renderChatTabs();
  document.getElementById("chat-title").textContent = chatTitle(room, title);
  discardVoiceRecord();
  document.getElementById("chat-text").value = "";
  showError(document.getElementById("chat-error"), "");
  paintChatComposerMode();
  const data = await api(`/api/chats/${encodeURIComponent(room)}`);
  chatMessages = data.messages || [];
  chatUnread[room] = 0;
  renderChatTabs();
  const input = document.getElementById("chat-text");
  input.placeholder = I18N.t("chatWrite");
  showTab("chat");
  setChatFull(true);
  paintChatSize();
  renderChat(undefined, data.lastSeen || "");
  input.focus();
}

const STREAM_ICE = { iceServers: [{ urls: "stun:stun.l.google.com:19302" }] };

function wsSend(obj) {
  if (memberWS?.readyState === WebSocket.OPEN) {
    memberWS.send(JSON.stringify(obj));
  }
}

let callSession = null;

function dmRoomFor(a, b) {
  if (!a || !b || a === b) return "";
  return a < b ? `dm:${a}:${b}` : `dm:${b}:${a}`;
}

function paintChatCallActions() {
  const box = document.getElementById("chat-call-actions");
  if (box) box.hidden = !isDMRoom(chatRoom);
  const busy = !!(callSession && callSession.state && callSession.state !== "ended");
  ["chat-call-audio", "chat-call-video"].forEach((id) => {
    const btn = document.getElementById(id);
    if (btn) btn.disabled = busy;
  });
}

function setCallStatus(key) {
  const el = document.getElementById("call-status");
  if (el) el.textContent = key ? I18N.t(key) : "";
}

function paintIncomingCall() {
  const title = document.getElementById("call-incoming-title");
  const text = document.getElementById("call-incoming-text");
  const name = callSession?.peerName || I18N.t("callBrand");
  if (title) title.textContent = name;
  if (text) {
    text.textContent = I18N.t(callSession?.kind === "video" ? "callIncomingVideo" : "callIncomingAudio");
  }
}

function fsElement() {
  return document.fullscreenElement || document.webkitFullscreenElement || null;
}

function requestCallFs(el) {
  const fn = el.requestFullscreen || el.webkitRequestFullscreen || el.webkitRequestFullScreen;
  return fn ? Promise.resolve(fn.call(el)) : Promise.reject();
}

function exitCallFs() {
  const fn = document.exitFullscreen || document.webkitExitFullscreen;
  return fn && fsElement() ? Promise.resolve(fn.call(document)) : Promise.resolve();
}

function paintCallSize() {
  const btn = document.getElementById("call-size");
  const stage = document.getElementById("call-stage");
  if (!btn || !stage) return;
  const video = !!(callSession?.kind === "video" && !stage.hidden);
  btn.hidden = !video;
  const full = stage.classList.contains("full");
  const label = I18N.t(full ? "callReduce" : "callExpand");
  btn.setAttribute("aria-label", label);
  btn.setAttribute("aria-pressed", full ? "true" : "false");
}

let callFsLock = false;

async function setCallFull(full) {
  const stage = document.getElementById("call-stage");
  if (!stage || callFsLock) return;
  callFsLock = true;
  try {
    stage.classList.toggle("full", full);
    document.body.classList.toggle("call-fs", full);
    if (full) {
      try { await requestCallFs(stage); } catch {}
    } else {
      try { await exitCallFs(); } catch {}
    }
  } finally {
    callFsLock = false;
    paintCallSize();
  }
}

function syncCallFullscreen() {
  const stage = document.getElementById("call-stage");
  if (!stage) return;
  const native = fsElement() === stage;
  if (native) {
    stage.classList.add("full");
    document.body.classList.add("call-fs");
  } else if (stage.classList.contains("full") && !callFsLock) {
    stage.classList.remove("full");
    document.body.classList.remove("call-fs");
  }
  paintCallSize();
}

function showCallStage() {
  const stage = document.getElementById("call-stage");
  if (!stage) return;
  stage.hidden = false;
  stage.classList.toggle("audio", callSession?.kind !== "video");
  if (callSession?.kind !== "video") setCallFull(false);
  paintChatCallActions();
  paintCallSize();
}

function hideCallStage() {
  const stage = document.getElementById("call-stage");
  if (stage) {
    stage.hidden = true;
    stage.classList.remove("audio");
  }
  setCallFull(false);
  const remote = document.getElementById("call-remote");
  const local = document.getElementById("call-local");
  if (remote) remote.srcObject = null;
  if (local) local.srcObject = null;
}

function closeIncomingCall() {
  const dialog = document.getElementById("call-incoming");
  if (dialog?.open) dialog.close();
}

function stopCallMedia(session) {
  session?.local?.getTracks().forEach((t) => t.stop());
  if (session?.pc) {
    session.pc.ontrack = null;
    session.pc.onicecandidate = null;
    session.pc.onconnectionstatechange = null;
    session.pc.close();
  }
  if (session?.timer) clearTimeout(session.timer);
}

function teardownCall() {
  stopCallMedia(callSession);
  callSession = null;
  closeIncomingCall();
  hideCallStage();
  paintChatCallActions();
}

function hangupCall(notify) {
  const peer = callSession?.peerId;
  const state = callSession?.state;
  teardownCall();
  if (notify && peer) {
    const type = state === "out" ? "callCancel" : state === "in" ? "callDecline" : "callHangup";
    wsSend({ type, data: { to: peer } });
  }
}

async function attachCallMedia(kind) {
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new Error(I18N.t("callNeedMedia"));
  }
  const video = kind === "video" ? { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 720 } } : false;
  return navigator.mediaDevices.getUserMedia({ audio: true, video });
}

function bindCallPeer(pc, peerId) {
  pc.onicecandidate = (e) => {
    if (e.candidate) wsSend({ type: "callIce", data: { to: peerId, candidate: e.candidate } });
  };
  pc.ontrack = (e) => {
    const remote = document.getElementById("call-remote");
    if (!remote) return;
    remote.srcObject = e.streams[0] || new MediaStream([e.track]);
    remote.play().catch(() => {});
  };
  pc.onconnectionstatechange = () => {
    if (!callSession || callSession.pc !== pc) return;
    if (pc.connectionState === "connected") setCallStatus("callActive");
    if (["failed", "closed"].includes(pc.connectionState)) hangupCall(false);
  };
}

async function flushCallIce(session) {
  if (!session?.pc?.remoteDescription || !session.pendingIce?.length) return;
  const queued = session.pendingIce.splice(0);
  for (const candidate of queued) {
    try { await session.pc.addIceCandidate(candidate); } catch {}
  }
}

function startCallTimer() {
  if (!callSession) return;
  if (callSession.timer) clearTimeout(callSession.timer);
  callSession.timer = setTimeout(() => {
    if (callSession && (callSession.state === "out" || callSession.state === "in")) {
      hangupCall(true);
      setCallStatus("callBusy");
    }
  }, 40000);
}

async function startCall(kind) {
  const peerId = chatPeer?.id || dmPeerId(chatRoom);
  if (!me || !peerId || !isDMRoom(chatRoom)) return;
  if (callSession) return;
  kind = kind === "video" ? "video" : "audio";
  let stream;
  try {
    stream = await attachCallMedia(kind);
  } catch {
    showError(document.getElementById("chat-error"), I18N.t("callNeedMedia"));
    return;
  }
  const pc = new RTCPeerConnection(STREAM_ICE);
  stream.getTracks().forEach((t) => pc.addTrack(t, stream));
  const local = document.getElementById("call-local");
  if (local) {
    local.srcObject = stream;
    local.play().catch(() => {});
  }
  callSession = {
    peerId,
    peerName: chatPeer?.nickname || "",
    kind,
    state: "out",
    pc,
    local: stream,
    pendingIce: [],
  };
  bindCallPeer(pc, peerId);
  showCallStage();
  setCallStatus("callCalling");
  startCallTimer();
  try {
    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    wsSend({ type: "callInvite", data: { to: peerId, kind, sdp: pc.localDescription } });
  } catch {
    hangupCall(true);
    showError(document.getElementById("chat-error"), I18N.t("callNeedMedia"));
  }
}

function onCallInvite(data) {
  const from = data?.from;
  if (!from || !me || from === me.id) return;
  if (callSession) {
    wsSend({ type: "callBusy", data: { to: from } });
    return;
  }
  callSession = {
    peerId: from,
    peerName: data.nickname || "",
    kind: data.kind === "video" ? "video" : "audio",
    state: "in",
    offer: data.sdp,
    pendingIce: [],
  };
  paintIncomingCall();
  const dialog = document.getElementById("call-incoming");
  if (dialog && !dialog.open) dialog.showModal();
  startCallTimer();
  showDesktopNotice(`${callSession.peerName} · ${I18N.t("callBrand")}`, I18N.t(callSession.kind === "video" ? "callIncomingVideo" : "callIncomingAudio"), {
    kind: "call",
    tag: `call:${from}`,
  });
}

async function acceptCall() {
  if (!callSession || callSession.state !== "in") return;
  const { peerId, peerName, kind, offer } = callSession;
  closeIncomingCall();
  if (me && isDMRoom(chatRoom) && dmPeerId(chatRoom) !== peerId) {
    notifyDMClose(chatRoom);
  }
  if (me && (!isDMRoom(chatRoom) || dmPeerId(chatRoom) !== peerId)) {
    showEphemeralChat(dmRoomFor(me.id, peerId), { id: peerId, nickname: peerName }, []);
  }
  let stream;
  try {
    stream = await attachCallMedia(kind);
  } catch {
    wsSend({ type: "callDecline", data: { to: peerId } });
    teardownCall();
    showError(document.getElementById("chat-error"), I18N.t("callNeedMedia"));
    return;
  }
  const pc = new RTCPeerConnection(STREAM_ICE);
  stream.getTracks().forEach((t) => pc.addTrack(t, stream));
  const local = document.getElementById("call-local");
  if (local) {
    local.srcObject = stream;
    local.play().catch(() => {});
  }
  callSession.pc = pc;
  callSession.local = stream;
  callSession.state = "up";
  bindCallPeer(pc, peerId);
  showCallStage();
  setCallStatus("callConnecting");
  try {
    await pc.setRemoteDescription(offer);
    await flushCallIce(callSession);
    const answer = await pc.createAnswer();
    await pc.setLocalDescription(answer);
    wsSend({ type: "callAnswer", data: { to: peerId, kind, sdp: pc.localDescription } });
    if (callSession.timer) clearTimeout(callSession.timer);
  } catch {
    hangupCall(true);
    showError(document.getElementById("chat-error"), I18N.t("callNeedMedia"));
  }
}

function declineCall() {
  const peer = callSession?.peerId;
  teardownCall();
  if (peer) wsSend({ type: "callDecline", data: { to: peer } });
}

async function onCallAnswer(data) {
  if (!callSession || callSession.state !== "out" || data?.from !== callSession.peerId || !data?.sdp) return;
  try {
    await callSession.pc.setRemoteDescription(data.sdp);
    callSession.state = "up";
    if (callSession.timer) clearTimeout(callSession.timer);
    setCallStatus("callConnecting");
    await flushCallIce(callSession);
  } catch {
    hangupCall(true);
  }
}

async function onCallIce(data) {
  if (!callSession || data?.from !== callSession.peerId || !data?.candidate) return;
  if (!callSession.pc || !callSession.pc.remoteDescription) {
    callSession.pendingIce.push(data.candidate);
    return;
  }
  try { await callSession.pc.addIceCandidate(data.candidate); } catch {}
}

function onCallEnded(status) {
  teardownCall();
  if (status && paneVisible("chat-dialog")) {
    showError(document.getElementById("chat-error"), I18N.t(status));
  }
}

function handleCallMessage(msg) {
  switch (msg.type) {
    case "callInvite":
      onCallInvite(msg.data);
      return true;
    case "callAnswer":
      onCallAnswer(msg.data);
      return true;
    case "callIce":
      onCallIce(msg.data);
      return true;
    case "callDecline":
      if (callSession && msg.data?.from === callSession.peerId) onCallEnded("callDeclined");
      return true;
    case "callBusy":
      if (callSession && (!msg.data?.from || msg.data.from === callSession.peerId)) onCallEnded("callBusy");
      return true;
    case "callHangup":
    case "callCancel":
      if (callSession && msg.data?.from === callSession.peerId) onCallEnded("callEnded");
      return true;
    default:
      return false;
  }
}

document.getElementById("chat-call-audio")?.addEventListener("click", () => startCall("audio"));
document.getElementById("chat-call-video")?.addEventListener("click", () => startCall("video"));
document.getElementById("call-accept")?.addEventListener("click", () => acceptCall());
document.getElementById("call-decline")?.addEventListener("click", () => declineCall());
document.getElementById("call-hangup")?.addEventListener("click", () => hangupCall(true));
document.getElementById("call-size")?.addEventListener("click", () => {
  const stage = document.getElementById("call-stage");
  setCallFull(!stage?.classList.contains("full"));
});
document.addEventListener("fullscreenchange", syncCallFullscreen);
document.addEventListener("webkitfullscreenchange", syncCallFullscreen);
document.getElementById("call-incoming")?.addEventListener("cancel", (e) => {
  e.preventDefault();
  declineCall();
});

function applyLiveStream(stream, announce) {
  const next = stream && stream.userId ? { userId: stream.userId, nickname: stream.nickname || "" } : null;
  const wasId = liveStream?.userId || "";
  liveStream = next;
  paintStreamButtons();
  paintNewsTicker();
  if (!next) {
    if (wasId) stopWatch(false);
    return;
  }
  if (announce && next.userId !== me?.id && next.userId !== wasId) {
    showDesktopNotice(`${next.nickname} ${I18N.t("streamLive")}`, I18N.t("streamPlay"), {
      kind: "stream",
      tag: "stream",
    });
  }
}

function paintStreamButtons() {
  const rec = document.getElementById("btn-header-record");
  const play = document.getElementById("btn-header-play");
  const wrap = document.getElementById("stream-source");
  if (!rec || !play) return;
  if (wrap) wrap.hidden = !me?.streamer;
  rec.classList.toggle("on", !!pubStream);
  const recLabel = I18N.t(pubStream ? "streamStop" : "streamStart");
  rec.setAttribute("aria-label", recLabel);
  rec.setAttribute("data-tip", recLabel);
  rec.setAttribute("aria-pressed", pubStream ? "true" : "false");
  const live = !!liveStream;
  play.disabled = !live;
  play.classList.toggle("live", live);
  const playLabel = I18N.t("streamPlay");
  play.setAttribute("aria-label", playLabel);
  play.setAttribute("data-tip", playLabel);
}

function openStreamDialog(publishing) {
  const video = document.getElementById("stream-video");
  const who = liveStream?.nickname || me?.nickname || I18N.t("streamBrand");
  document.getElementById("stream-who").textContent = who;
  document.getElementById("stream-status").textContent = I18N.t(publishing ? "streamPublishing" : "streamWatching");
  if (publishing && pubSource === "file") {
    video.muted = false;
    video.play().catch(() => {});
  } else if (publishing && pubStream) {
    video.srcObject = pubStream;
    video.muted = true;
    video.play().catch(() => {});
  } else {
    video.muted = false;
  }
  const dialog = document.getElementById("stream-dialog");
  const wasOpen = dialog.open;
  if (!dialog.open) dialog.showModal();
  if (!wasOpen) setStreamChatVisible(true);
  loadLiveChat().catch((err) => showError(chatErrorEl(), err.message));
}

function setStreamChatVisible(open) {
  const dialog = document.getElementById("stream-dialog");
  const show = document.getElementById("stream-chat-show");
  if (!dialog) return;
  dialog.classList.toggle("chat-hidden", !open);
  if (show) show.hidden = open;
  if (open && dialog.open && chatRoom === LIVE_ROOM) {
    renderChat(chatListEl()?.scrollTop);
  }
}

async function loadLiveChat() {
  if (chatRoom && chatRoom !== LIVE_ROOM && paneVisible("chat-dialog")) {
    savedChat = { room: chatRoom, title: document.getElementById("chat-title").textContent, messages: chatMessages };
  }
  discardVoiceRecord();
  editingChatId = "";
  chatRoom = LIVE_ROOM;
  const input = chatTextEl();
  if (input) {
    input.value = "";
    input.placeholder = I18N.t("chatWrite");
  }
  showError(chatErrorEl(), "");
  const data = await api(`/api/chats/${encodeURIComponent(LIVE_ROOM)}`);
  chatMessages = data.messages || [];
  renderChat(undefined, data.lastSeen || "");
}

function unloadLiveChat() {
  discardVoiceRecord();
  editingChatId = "";
  if (savedChat && paneVisible("chat-dialog")) {
    chatRoom = savedChat.room;
    chatMessages = savedChat.messages;
    document.getElementById("chat-title").textContent = savedChat.title;
    savedChat = null;
    renderChat();
    renderChatTabs();
    return;
  }
  savedChat = null;
  if (chatRoom === LIVE_ROOM) {
    chatRoom = "";
    chatMessages = [];
  }
}

function closeStreamDialog() {
  const dialog = document.getElementById("stream-dialog");
  if (dialog.open) dialog.close();
  const video = document.getElementById("stream-video");
  if (!pubStream) {
    video.srcObject = null;
    stopWatch(false);
  }
}

function captureVideoStream(video) {
  const fn = video.captureStream || video.mozCaptureStream;
  return fn ? fn.call(video) : null;
}

function bindPublishEnded(stream) {
  stream.getTracks().forEach((t) => {
    t.addEventListener("ended", () => {
      if (pubStream === stream) stopPublish();
    }, { once: true });
  });
}

function clearPublishMedia() {
  Object.values(pubPeers).forEach((pc) => pc.close());
  pubPeers = {};
  const stream = pubStream;
  pubStream = null;
  if (stream) stream.getTracks().forEach((t) => t.stop());
  const video = document.getElementById("stream-video");
  if (video) {
    video.pause();
    video.removeAttribute("src");
    video.srcObject = null;
    video.loop = false;
    try { video.load(); } catch {}
  }
  if (pubFileURL) {
    URL.revokeObjectURL(pubFileURL);
    pubFileURL = "";
  }
  pubSource = "";
}

function beginPublish(stream, source) {
  pubStream = stream;
  pubSource = source;
  bindPublishEnded(stream);
  wsSend({ type: "streamStart" });
  paintStreamButtons();
  openStreamDialog(true);
}

function resetLocalStream(ended) {
  clearPublishMedia();
  stopWatch(false);
  if (ended) liveStream = null;
  const dialog = document.getElementById("stream-dialog");
  if (dialog?.open) dialog.close();
  paintStreamButtons();
}

async function startPublishCamera() {
  if (!me?.streamer) return;
  if (!navigator.mediaDevices?.getUserMedia) {
    alert(I18N.t("streamNeedCamera"));
    return;
  }
  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: true,
      video: { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 720 } },
    });
    beginPublish(stream, "camera");
  } catch {
    alert(I18N.t("streamNeedCamera"));
  }
}

async function startPublishDisplay() {
  if (!me?.streamer) return;
  if (!navigator.mediaDevices?.getDisplayMedia) {
    alert(I18N.t("streamNeedWindow"));
    return;
  }
  try {
    let stream;
    try {
      stream = await navigator.mediaDevices.getDisplayMedia({
        video: { frameRate: { ideal: 30 } },
        audio: true,
      });
    } catch (err) {
      if (err?.name === "NotAllowedError") return;
      stream = await navigator.mediaDevices.getDisplayMedia({
        video: { frameRate: { ideal: 30 } },
        audio: false,
      });
    }
    beginPublish(stream, "display");
  } catch (err) {
    if (err?.name === "NotAllowedError") return;
    alert(I18N.t("streamNeedWindow"));
  }
}

async function startPublishFile(file) {
  if (!me?.streamer || !file) return;
  const video = document.getElementById("stream-video");
  if (!video || !(video.captureStream || video.mozCaptureStream)) {
    alert(I18N.t("streamNeedFile"));
    return;
  }
  clearPublishMedia();
  pubFileURL = URL.createObjectURL(file);
  video.srcObject = null;
  video.src = pubFileURL;
  video.loop = true;
  video.muted = false;
  video.playsInline = true;
  try {
    await video.play();
  } catch {
    clearPublishMedia();
    alert(I18N.t("streamNeedFile"));
    return;
  }
  const stream = captureVideoStream(video);
  if (!stream || !stream.getVideoTracks().length) {
    clearPublishMedia();
    alert(I18N.t("streamNeedFile"));
    return;
  }
  beginPublish(stream, "file");
}

function stopPublish() {
  wsSend({ type: "streamStop" });
  clearPublishMedia();
  const dialog = document.getElementById("stream-dialog");
  if (dialog?.open) dialog.close();
  paintStreamButtons();
}

function stopWatch(closeDialog) {
  if (subPeer) {
    subPeer.close();
    subPeer = null;
  }
  const video = document.getElementById("stream-video");
  if (video && !pubStream) video.srcObject = null;
  if (closeDialog) {
    const dialog = document.getElementById("stream-dialog");
    if (dialog?.open) dialog.close();
  }
}

async function startWatch() {
  if (!liveStream) {
    alert(I18N.t("streamNone"));
    return;
  }
  if (liveStream.userId === me?.id && pubStream) {
    openStreamDialog(true);
    return;
  }
  openStreamDialog(false);
  wsSend({ type: "streamWatch" });
}

async function onStreamWatch(from) {
  if (!pubStream || !from) return;
  if (pubPeers[from]) pubPeers[from].close();
  const pc = new RTCPeerConnection(STREAM_ICE);
  pubPeers[from] = pc;
  pubStream.getTracks().forEach((t) => pc.addTrack(t, pubStream));
  pc.onicecandidate = (e) => {
    if (e.candidate) wsSend({ type: "streamIce", data: { to: from, candidate: e.candidate } });
  };
  pc.onconnectionstatechange = () => {
    if (["failed", "closed", "disconnected"].includes(pc.connectionState)) {
      pc.close();
      delete pubPeers[from];
    }
  };
  try {
    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    wsSend({ type: "streamOffer", data: { to: from, sdp: pc.localDescription } });
  } catch {
    pc.close();
    delete pubPeers[from];
  }
}

async function onStreamOffer(from, sdp) {
  if (!sdp || !from) return;
  if (subPeer) subPeer.close();
  subPeer = new RTCPeerConnection(STREAM_ICE);
  subPeer.ontrack = (e) => {
    const video = document.getElementById("stream-video");
    video.srcObject = e.streams[0] || new MediaStream([e.track]);
    video.muted = false;
    video.play().catch(() => {});
  };
  subPeer.onicecandidate = (e) => {
    if (e.candidate) wsSend({ type: "streamIce", data: { to: from, candidate: e.candidate } });
  };
  try {
    await subPeer.setRemoteDescription(sdp);
    const answer = await subPeer.createAnswer();
    await subPeer.setLocalDescription(answer);
    wsSend({ type: "streamAnswer", data: { to: from, sdp: subPeer.localDescription } });
  } catch {
    stopWatch(false);
  }
}

async function onStreamAnswer(from, sdp) {
  const pc = pubPeers[from];
  if (!pc || !sdp) return;
  try {
    await pc.setRemoteDescription(sdp);
  } catch {}
}

async function onStreamIce(from, candidate) {
  const pc = pubPeers[from] || subPeer;
  if (!pc || !candidate) return;
  try {
    await pc.addIceCandidate(candidate);
  } catch {}
}

function handleStreamMessage(msg) {
  switch (msg.type) {
    case "streamLive":
      applyLiveStream(msg.data, true);
      return true;
    case "streamEnded":
      applyLiveStream(null, false);
      clearPublishMedia();
      stopWatch(true);
      paintStreamButtons();
      return true;
    case "streamBusy":
      stopPublish();
      alert(I18N.t("streamBusy"));
      return true;
    case "streamDenied":
      stopPublish();
      alert(I18N.t("streamDenied"));
      return true;
    case "streamWatch":
      onStreamWatch(msg.data?.from);
      return true;
    case "streamOffer":
      onStreamOffer(msg.data?.from, msg.data?.sdp);
      return true;
    case "streamAnswer":
      onStreamAnswer(msg.data?.from, msg.data?.sdp);
      return true;
    case "streamIce":
      onStreamIce(msg.data?.from, msg.data?.candidate);
      return true;
    default:
      return false;
  }
}

function connectWS() {
  const proto = location.protocol === "https:" ? "wss" : "ws";
  const ws = new WebSocket(`${proto}://${location.host}/ws/client`);
  memberWS = ws;
  ws.onmessage = (ev) => {
    let msg = {};
    try { msg = JSON.parse(ev.data); } catch { return; }
    if (handleStreamMessage(msg)) return;
    if (handleCallMessage(msg)) return;
    if (msg.type === "online") {
      paintOnline(msg.data);
      return;
    }
    if (msg.type === "dmOpen") {
      receiveDMOpen(msg.data);
      return;
    }
    if (msg.type === "dmClose") {
      receiveDMClose(msg.data);
      return;
    }
    if (msg.type === "chat") {
      noteChatMessage(msg.data);
      if (chatRoom && msg.data?.room === chatRoom) appendChat(msg.data);
      return;
    }
    if (msg.type === "chatUpdate") {
      if (chatRoom && msg.data?.room === chatRoom) upsertChat(msg.data);
      return;
    }
    if (msg.type === "react") {
      if (chatRoom && msg.data?.room === chatRoom) applyReactions(msg.data.messageId, msg.data.reactions);
      return;
    }
    if (msg.type === "chatDelete") {
      if (chatRoom && msg.data?.room === chatRoom) removeChat(msg.data.messageId);
      return;
    }
    if (msg.type === "changed") {
      api("/api/me").then((data) => {
        me = data.user;
        applyUnread(data.unread);
        applyLeadChats(data.leadChats);
        applyLiveStream(data.stream, false);
        paintNewsTicker(data.newsTicker);
        paintOnline(data.online);
        paintBirthdays(data.birthdays);
        renderChatTabs();
        if (me.mustChangePassword) {
          showGate("password");
          return;
        }
        if (!me.streamer && pubStream) stopPublish();
        paintMyChannels();
        paintStreamButtons();
        loadMixer().catch(() => {});
      }).catch(() => {});
      if (!me?.mustChangePassword) {
        loadDates().catch(() => {});
        if (paneVisible("proposals-dialog")) loadProposals().catch(() => {});
        if (paneVisible("directory-dialog")) loadDirectory().catch(() => {});
        if (paneVisible("archive-dialog") && !importQueueBusy) loadArchive().catch(() => {});
        if (paneVisible("gallery-hub")) loadGalleryHub().catch(() => {});
        if (document.getElementById("gallery-dialog").open && galleryDateId) openGallery(galleryDateId).catch(() => {});
        if (document.getElementById("promo-dialog")?.open && promoDateId) openPromo(promoDateId).catch(() => {});
      }
    }
  };
  ws.onclose = () => {
    if (memberWS === ws) memberWS = null;
    resetLocalStream(true);
    hangupCall(false);
    setTimeout(connectWS, 2000);
  };
}

I18N.onChange(() => {
  I18N.apply();
  paintBirthdays();
  paintNewsTicker();
  paintThemeButtons();
  paintArchiveAuto();
  if (archiveAutoFile) {
    setArchiveAutoReview(true, {
      kind: archiveAutoKind,
      instrument: document.getElementById("archive-create-instrument")?.value || "",
    });
  }
  paintInstallButtons();
  paintOnline();
  if (me && !me.mustChangePassword) {
    document.getElementById("who-name").textContent = me.nickname;
    document.getElementById("who-meta").textContent = `${I18N.role(me.role)} · ${I18N.subrole(me.subrole)} · ${me.email}`;
    Photo.paint(document.getElementById("who-photo"), me);
    paintInfoButton(document.getElementById("who-info"), me);
    paintMyChannels();
    renderChatTabs();
    paintNoticesButton();
    paintStreamButtons();
    paintPlannerBar();
    fillPlannerCategories();
    paintChatCallActions();
    paintCallSize();
    if (document.getElementById("call-incoming")?.open) paintIncomingCall();
    if (callSession && document.getElementById("call-stage") && !document.getElementById("call-stage").hidden) {
      const key = callSession.state === "out" ? "callCalling" : callSession.state === "up" ? "callActive" : "callConnecting";
      setCallStatus(key);
    }
    paintChatSize();
    if (document.getElementById("stream-dialog").open) {
      const input = chatTextEl();
      if (input) input.placeholder = I18N.t("chatWrite");
      if (chatRoom === LIVE_ROOM) renderChat(chatListEl()?.scrollTop);
    }
    if (paneVisible("chat-dialog") && chatRoom && chatRoom !== LIVE_ROOM) {
      const date = chatRoom.startsWith("event:")
        ? dates.find((d) => d.id === chatRoom.slice("event:".length))
        : null;
      document.getElementById("chat-title").textContent = chatTitle(chatRoom, chatPeer?.nickname || date?.title);
      document.getElementById("chat-text").placeholder = I18N.t("chatWrite");
      paintChatComposerMode();
      renderChat(document.getElementById("chat-list").scrollTop);
    }
    if (paneVisible("proposals-dialog")) renderProposalList();
    if (document.getElementById("titles-dialog")?.open) showTitlesList();
    if (paneVisible("directory-dialog")) renderDirectory();
    if (paneVisible("archive-dialog")) {
      renderArchive();
      renderArchiveDropbox();
    }
    paintHubShare();
    if (paneVisible("gallery-hub")) renderGalleryHub();
    if (document.getElementById("gallery-dialog").open) {
      paintGallerySize();
      renderGallery();
    }
    if (paneVisible("calendar-dialog")) {
      document.getElementById("calendar-copy").textContent = I18N.t("copyLink");
    }
    render();
  }
});

document.getElementById("chat-tabs").addEventListener("click", async (e) => {
  const btn = e.target.closest("[data-chat]");
  if (!btn || btn.hidden) return;
  try {
    await openChat(btn.dataset.chat);
  } catch (err) {
    alert(err.message);
  }
});

function paintChatSize() {
  const dialog = document.getElementById("chat-dialog");
  const shrink = document.getElementById("chat-shrink");
  const expand = document.getElementById("chat-expand");
  if (!dialog || !shrink || !expand) return;
  const full = dialog.classList.contains("full");
  shrink.disabled = !full;
  expand.disabled = full;
  shrink.setAttribute("aria-pressed", full ? "false" : "true");
  expand.setAttribute("aria-pressed", full ? "true" : "false");
}

function setChatFull(full) {
  const dialog = document.getElementById("chat-dialog");
  dialog.classList.toggle("full", full);
  paintChatSize();
  const list = document.getElementById("chat-list");
  if (list) list.scrollTop = list.scrollHeight;
}

document.getElementById("chat-close").addEventListener("click", () => {
  showTab("home");
});

async function sendChat() {
  if (!chatRoom) return;
  const input = chatTextEl();
  const errEl = chatErrorEl();
  showError(errEl, "");
  const text = input.value.trim();
  if (!text) return;
  try {
    const path = isDMRoom(chatRoom)
      ? `/api/dms/${encodeURIComponent(dmPeerId(chatRoom) || chatPeer?.id || "")}/messages`
      : `/api/chats/${encodeURIComponent(chatRoom)}`;
    const data = await api(path, {
      method: "POST",
      body: JSON.stringify({ text }),
    });
    input.value = "";
    input.style.height = "";
    setChatEmojiOpen(false);
    appendChat(data.message);
  } catch (err) {
    showError(errEl, err.message);
  }
}

function bindChatComposer(prefix) {
  const form = document.getElementById(`${prefix}chat-form`);
  const text = document.getElementById(`${prefix}chat-text`);
  const voice = document.getElementById(`${prefix}chat-voice`);
  const media = document.getElementById(`${prefix}chat-media`);
  const file = document.getElementById(`${prefix}chat-media-file`);
  const cancel = document.getElementById(`${prefix}chat-rec-cancel`);
  const send = document.getElementById(`${prefix}chat-rec-send`);
  form?.addEventListener("submit", async (e) => {
    e.preventDefault();
    await sendChat();
  });
  text?.addEventListener("keydown", (e) => {
    if (e.key !== "Enter" || e.shiftKey) return;
    e.preventDefault();
    sendChat();
  });
  voice?.addEventListener("click", () => startVoiceRecord());
  media?.addEventListener("click", () => file?.click());
  file?.addEventListener("change", async (e) => {
    const picked = e.target.files?.[0];
    e.target.value = "";
    if (!picked) return;
    await sendChatMedia(picked);
  });
  cancel?.addEventListener("click", () => finishVoiceRecord(true));
  send?.addEventListener("click", () => finishVoiceRecord(false));
}
bindChatComposer("");
bindChatComposer("stream-");

async function sendChatMedia(file) {
  const errEl = chatErrorEl();
  if (!chatRoom || !file || isDMRoom(chatRoom)) return;
  const form = new FormData();
  form.append("file", file, file.name || "media");
  try {
    showError(errEl, "");
    const res = await fetch(`${CHAT_API}/${encodeURIComponent(chatRoom)}/media`, {
      method: "POST",
      credentials: "same-origin",
      body: form,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(I18N.error(data.error || res.statusText));
    appendChat(data.message);
  } catch (err) {
    showError(errEl, err.message);
  }
}
function setChatEmojiOpen(open) {
  const toggle = chatEmojiToggleEl();
  const panel = chatEmojiPanelEl();
  if (!toggle || !panel) return;
  panel.hidden = !open;
  toggle.setAttribute("aria-expanded", open ? "true" : "false");
}

function insertChatEmoji(emoji) {
  const input = chatTextEl();
  const start = input.selectionStart ?? input.value.length;
  const end = input.selectionEnd ?? input.value.length;
  const next = input.value.slice(0, start) + emoji + input.value.slice(end);
  if (input.maxLength > 0 && next.length > input.maxLength) return;
  input.value = next;
  const pos = start + [...emoji].length;
  input.focus();
  input.setSelectionRange(pos, pos);
}

function setupChatEmojiPicker(toggleId, panelId) {
  const toggle = document.getElementById(toggleId);
  const panel = document.getElementById(panelId);
  if (!toggle || !panel) return;
  panel.innerHTML = COMPOSE_EMOJIS.map((emoji) => `<button type="button" data-emoji="${emoji}">${emoji}</button>`).join("");
  toggle.addEventListener("click", (e) => {
    e.preventDefault();
    setChatEmojiOpen(panel.hidden);
  });
  panel.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-emoji]");
    if (!btn) return;
    insertChatEmoji(btn.dataset.emoji);
  });
}
setupChatEmojiPicker("chat-emoji-toggle", "chat-emoji-panel");
setupChatEmojiPicker("stream-chat-emoji-toggle", "stream-chat-emoji-panel");
document.addEventListener("pointerdown", (e) => {
  if (e.target.closest(".chat-emoji")) return;
  setChatEmojiOpen(false);
});
document.getElementById("stream-dialog").addEventListener("close", () => setChatEmojiOpen(false));

document.getElementById("schedule-close").addEventListener("click", () => {
  document.getElementById("schedule-dialog").close();
});

function titleClipboardLine(item) {
  const title = item?.title || "";
  const names = (item?.soloists || []).map((s) => s.nickname).filter(Boolean);
  if (!title) return "";
  return names.length ? `${title} — ${I18N.t("soloLabel")}: ${names.join(", ")}` : title;
}

function titleListHeader(date) {
  return [
    date?.title,
    date?.location,
    formatWhen(date?.startsAt),
  ].map((s) => String(s || "").trim()).filter(Boolean).join(" · ");
}

function titlesClipboardText(date, items) {
  const parts = [];
  const head = titleListHeader(date);
  if (head) parts.push(head);
  TITLE_SETS.forEach((set) => {
    const rows = items.filter((item) => titleSetOfItem(item) === set);
    const lines = rows.map((item) => titleClipboardLine(item)).filter(Boolean);
    if (!lines.length) return;
    if (parts.length) parts.push("");
    parts.push(titleSetLabel(set));
    lines.forEach((line, i) => parts.push(`${i + 1}. ${line}`));
  });
  return parts.join("\n");
}

async function copyText(text) {
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text);
    return;
  }
  const ta = document.createElement("textarea");
  ta.value = text;
  ta.setAttribute("readonly", "");
  ta.style.position = "fixed";
  ta.style.left = "-9999px";
  document.body.appendChild(ta);
  ta.select();
  document.execCommand("copy");
  ta.remove();
}

function flashCopyBtn(btn) {
  if (!btn) return;
  btn.classList.add("copied");
  btn.setAttribute("aria-label", I18N.t("titlesCopied"));
  clearTimeout(btn._copyFlash);
  btn._copyFlash = setTimeout(() => {
    btn.classList.remove("copied");
    btn.setAttribute("aria-label", I18N.t("copyTitles"));
  }, 1400);
}

document.getElementById("titles-copy").addEventListener("click", async () => {
  const date = dates.find((d) => d.id === titlesDateId);
  const titles = date?.titles || [];
  if (!titles.length) return;
  try {
    await copyText(titlesClipboardText(date, titles));
    flashCopyBtn(document.getElementById("titles-copy"));
  } catch (err) {
    alert(err.message);
  }
});

document.getElementById("titles-close").addEventListener("click", () => {
  document.getElementById("titles-dialog").close();
});

document.getElementById("titles-dialog").addEventListener("close", () => {
  titlesDateId = "";
  document.getElementById("title-detail").innerHTML = "";
});

async function toggleTitleOhSchreck(itemId) {
  if (!titlesDateId || !itemId) return;
  const data = await api(`/api/dates/${encodeURIComponent(titlesDateId)}/titles/${encodeURIComponent(itemId)}/ohschreck`, {
    method: "POST",
  });
  const next = data.title;
  if (!next?.id) {
    await loadDates();
    showTitlesList();
    return;
  }
  dates = dates.map((d) => {
    if (d.id !== titlesDateId) return d;
    return { ...d, titles: (d.titles || []).map((t) => (t.id === next.id ? { ...t, ...next } : t)) };
  });
  showTitlesList();
}

document.getElementById("titles-list").addEventListener("click", async (e) => {
  const shock = e.target.closest("[data-ohschreck]");
  if (shock) {
    try {
      await toggleTitleOhSchreck(shock.dataset.ohschreck);
    } catch (err) {
      alert(err.message);
    }
    return;
  }
  const btn = e.target.closest("[data-title]");
  if (!btn) return;
  await openTitleDetail(btn.dataset.title);
});

document.getElementById("title-detail").addEventListener("click", (e) => {
  const tool = archiveFileToolButton(e);
  if (tool) {
    runArchiveFileTool(tool);
    return;
  }
  if (!e.target.closest("[data-titles-back]")) return;
  showTitlesList();
});

async function onChatListSubmit(e) {
  const form = e.target.closest("[data-chat-save]");
  if (!form) return;
  e.preventDefault();
  const text = form.querySelector("textarea")?.value || "";
  await saveChatEdit(form.dataset.chatSave, text);
}

async function onChatListClick(e) {
  const edit = e.target.closest("[data-chat-edit]");
  if (edit) {
    editingChatId = edit.dataset.chatEdit;
    renderChat(chatListEl()?.scrollTop);
    document.querySelector(`[data-chat-save="${editingChatId}"] textarea`)?.focus();
    return;
  }
  if (e.target.closest("[data-chat-edit-cancel]")) {
    editingChatId = "";
    renderChat(chatListEl()?.scrollTop);
    return;
  }
  const trash = e.target.closest("[data-voice-delete]");
  if (trash) {
    const m = chatMessages.find((x) => x.id === trash.dataset.voiceDelete);
    if (canDeleteChat(m)) await deleteChatMessage(m.id);
    return;
  }
  const voice = e.target.closest("[data-voice]");
  if (voice) {
    toggleChatVoice(voice.dataset.voice);
    return;
  }
  const pick = e.target.closest("[data-pick]");
  if (pick) {
    const box = document.querySelector(`[data-picker="${pick.dataset.pick}"]`);
    if (box) box.hidden = !box.hidden;
    return;
  }
  const btn = e.target.closest("[data-react]");
  if (!btn || !chatRoom) return;
  try {
    const data = await api(`/api/chats/${encodeURIComponent(chatRoom)}/messages/${encodeURIComponent(btn.dataset.id)}/react`, {
      method: "POST",
      body: JSON.stringify({ emoji: btn.dataset.react }),
    });
    applyReactions(data.message.id, data.message.reactions);
  } catch (err) {
    showError(chatErrorEl(), err.message);
  }
}

document.getElementById("chat-list").addEventListener("submit", onChatListSubmit);
document.getElementById("stream-chat-list").addEventListener("submit", onChatListSubmit);
document.getElementById("chat-list").addEventListener("click", onChatListClick);
document.getElementById("stream-chat-list").addEventListener("click", onChatListClick);

function roleAllowsBank(role) {
  return role === "band" || role === "orchestra" || role === "technician";
}

function paintBankFields(role) {
  const wrap = document.getElementById("info-bank-wrap");
  if (wrap) wrap.hidden = !roleAllowsBank(role);
}

function hasInfo(user) {
  return !!(user?.address || user?.phone || user?.birthday || user?.altEmail || user?.memberSince || user?.iban || user?.bic);
}

function paintInfoButton(btn, user) {
  if (!btn) return;
  btn.textContent = I18N.t(user?.birthday ? "modifyInfo" : "addInfo");
  btn.classList.toggle("has-info", hasInfo(user));
}

function fillInfoForm(user = {}) {
  document.getElementById("info-address").value = user.address || "";
  document.getElementById("info-phone").value = user.phone || "";
  document.getElementById("info-alt-email").value = user.altEmail || "";
  document.getElementById("info-birthday").value = user.birthday || "";
  document.getElementById("info-member-since").value = user.memberSince || "";
  document.getElementById("info-iban").value = user.iban || "";
  document.getElementById("info-bic").value = user.bic || "";
  paintBankFields(user.role);
  showError(document.getElementById("info-error"), "");
}

function readInfoForm() {
  const allow = roleAllowsBank(me?.role);
  return {
    address: document.getElementById("info-address").value,
    phone: document.getElementById("info-phone").value,
    altEmail: document.getElementById("info-alt-email").value,
    birthday: document.getElementById("info-birthday").value,
    memberSince: document.getElementById("info-member-since").value,
    iban: allow ? document.getElementById("info-iban").value : "",
    bic: allow ? document.getElementById("info-bic").value : "",
  };
}

document.getElementById("who-info").addEventListener("click", () => {
  fillInfoForm(me || {});
  document.getElementById("info-dialog").showModal();
});

document.getElementById("info-close").addEventListener("click", () => {
  document.getElementById("info-dialog").close();
});

document.getElementById("info-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const errEl = document.getElementById("info-error");
  showError(errEl, "");
  try {
    const data = await api("/api/me/info", { method: "PATCH", body: JSON.stringify(readInfoForm()) });
    me = data.user;
    Photo.paint(document.getElementById("who-photo"), me);
    paintInfoButton(document.getElementById("who-info"), me);
    document.getElementById("info-dialog").close();
  } catch (err) {
    showError(errEl, err.message);
  }
});

function proposalBadge(status) {
  if (status === "accepted") return "accepted";
  if (status === "declined") return "cancelled";
  return "voting";
}

function proposalLink(url) {
  if (!url) return "";
  return `<a href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(url)}</a>`;
}

async function loadProposals() {
  const data = await api("/api/proposals");
  proposals = data.proposals || [];
  renderProposalList();
}

function renderProposalList() {
  const list = document.getElementById("proposals-list");
  if (!proposals.length) {
    list.innerHTML = `<p class="muted">${I18N.t("noProposals")}</p>`;
    return;
  }
  list.innerHTML = proposals.map((p) => `
    <article class="proposal-card">
      <div class="proposal-head">
        <div>
          <strong>${escapeHtml(p.title)}</strong>
          <p class="proposal-by">${escapeHtml(I18N.t("proposedBy"))} <b>${escapeHtml(p.nickname || "—")}</b></p>
        </div>
        <span class="badge ${proposalBadge(p.status)}">${escapeHtml(I18N.status(p.status))}</span>
      </div>
      <p class="meta">${escapeHtml(formatWhen(p.createdAt))}</p>
      ${p.url ? `<p class="proposal-url">${proposalLink(p.url)}</p>` : ""}
      ${p.comment ? `<p class="proposal-comment"><span class="label">${escapeHtml(I18N.t("adminComment"))}</span>${escapeHtml(p.comment)}</p>` : ""}
      <div class="proposal-vote-row">
        ${proposalVoteButton(p, "up", "👍", "proposalVoteUp")}
        ${proposalVoteButton(p, "neutral", "➖", "proposalVoteNeutral")}
        ${proposalVoteButton(p, "down", "👎", "proposalVoteDown")}
      </div>
    </article>
  `).join("");
}

function proposalVoteButton(p, choice, icon, labelKey) {
  const votes = p.votes || {};
  const count = choice === "up" ? (votes.up || 0) : choice === "down" ? (votes.down || 0) : (votes.neutral || 0);
  const on = p.myVote === choice;
  return `<button type="button" class="proposal-vote${on ? " active" : ""}" data-proposal-vote="${escapeHtml(p.id)}" data-choice="${choice}" aria-pressed="${on}" aria-label="${escapeHtml(I18N.t(labelKey))}">${icon} ${count}</button>`;
}

async function setProposalVote(id, choice) {
  const p = proposals.find((x) => x.id === id);
  const next = p?.myVote === choice ? "" : choice;
  const data = await api(`/api/proposals/${encodeURIComponent(id)}/vote`, {
    method: "PUT",
    body: JSON.stringify({ choice: next }),
  });
  if (data.proposal) {
    proposals = proposals.map((item) => item.id === data.proposal.id ? data.proposal : item);
  } else {
    await loadProposals();
    return;
  }
  renderProposalList();
}

function phoneHref(phone) {
  const n = String(phone || "").replace(/[^\d+]/g, "");
  return n ? `tel:${n}` : "";
}

async function loadDirectory() {
  const data = await api("/api/directory");
  directory = data.people || [];
  renderDirectory();
}

function renderDirectory() {
  const list = document.getElementById("directory-list");
  const q = document.getElementById("directory-search").value.trim().toLowerCase();
  const rows = directory.filter((p) => {
    if (!q) return true;
    const hay = `${p.nickname} ${p.email} ${p.altEmail || ""} ${p.phone} ${I18N.role(p.role)} ${I18N.subrole(p.subrole)}`.toLowerCase();
    return hay.includes(q);
  });
  if (!rows.length) {
    list.innerHTML = `<p class="muted">${I18N.t("noContacts")}</p>`;
    return;
  }
  list.innerHTML = rows.map((p) => {
    const mail = p.email ? `<p><a href="mailto:${escapeHtml(p.email)}">${escapeHtml(p.email)}</a></p>` : "";
    const alt = p.altEmail ? `<p><a href="mailto:${escapeHtml(p.altEmail)}">${escapeHtml(p.altEmail)}</a></p>` : "";
    const tel = phoneHref(p.phone);
    const phone = p.phone
      ? `<p>${tel ? `<a href="${escapeHtml(tel)}">${escapeHtml(p.phone)}</a>` : escapeHtml(p.phone)}</p>`
      : "";
    return `
    <article class="directory-card">
      ${Photo.html(p, "sm")}
      <div>
        <strong>${escapeHtml(p.nickname)}</strong>
        <p class="meta">${escapeHtml(I18N.role(p.role))} · ${escapeHtml(I18N.subrole(p.subrole))}</p>
        ${mail}${alt}${phone}
      </div>
    </article>
  `;
  }).join("");
}

async function loadArchive() {
  const data = await api("/api/archive");
  archiveItems = data.archive || [];
  renderArchive();
  try {
    await loadDropbox();
  } catch {
    archiveDropbox = [];
    renderArchiveDropbox();
  }
}

function paintArchiveAuto() {
  const btn = document.getElementById("archive-auto");
  if (btn) btn.hidden = !archiveAutoOn;
}

function dropboxItems() {
  return archiveDropbox || [];
}

function dropboxByID(id) {
  return dropboxItems().find((item) => item.id === id);
}

function dropboxFromName(item) {
  return item.createdByName || me?.nickname || "";
}

function importQueueStatusLabel(item) {
  const local = importLocal[item.id] || {};
  if (local.status === "classifying") return I18N.t("archiveImportReading");
  if (local.status === "importing") return I18N.t("archiveImportImporting");
  if (local.status === "error") return local.error || I18N.t("errArchiveAuto");
  if (item.title) return I18N.t("archiveImportReady");
  return I18N.t("archiveImportQueued");
}

function syncImportQueueFromDom() {
  document.querySelectorAll("#archive-import-body tr[data-id]").forEach((tr) => {
    const item = dropboxByID(tr.dataset.id);
    if (!item) return;
    const local = importLocal[item.id] || {};
    if (local.status === "classifying" || local.status === "importing") return;
    if (tr.querySelector("[data-pick]")) {
      if (tr.querySelector("[data-pick]").checked) importSelected.add(item.id);
      else importSelected.delete(item.id);
    }
    item.title = tr.querySelector("[data-title]")?.value ?? item.title;
    item.author = tr.querySelector("[data-author]")?.value ?? item.author;
    item.instrument = tr.querySelector("[data-instrument]")?.value ?? item.instrument;
  });
}

function selectedDropboxItems() {
  return dropboxItems().filter((item) => importSelected.has(item.id));
}

function paintImportQueueActions() {
  const n = selectedDropboxItems().length;
  const classify = document.getElementById("archive-import-classify");
  const commit = document.getElementById("archive-import-commit");
  const remove = document.getElementById("archive-import-remove");
  const attach = document.getElementById("archive-import-attach");
  const search = document.getElementById("archive-import-song");
  if (classify) classify.disabled = importQueueBusy || !n;
  if (commit) commit.disabled = importQueueBusy || !n;
  if (remove) remove.disabled = importQueueBusy || !n;
  if (attach) attach.disabled = importQueueBusy || !n || !importAttachID;
  if (search) search.disabled = importQueueBusy;
  const all = document.getElementById("archive-import-all");
  const items = dropboxItems();
  if (all) {
    all.disabled = importQueueBusy || !items.length;
    all.checked = items.length > 0 && items.every((item) => importSelected.has(item.id));
    all.indeterminate = n > 0 && n < items.length;
  }
}

function importAttachSongs() {
  return archiveItems.filter((item) => item.status !== "trashed");
}

function renderImportSongPick() {
  const list = document.getElementById("archive-import-song-list");
  const empty = document.getElementById("archive-import-song-empty");
  const search = document.getElementById("archive-import-song");
  if (!list || !empty) return;
  if (search) search.placeholder = I18N.t("archivePickSearch");
  const songs = importAttachSongs();
  if (importAttachID && !songs.some((item) => item.id === importAttachID)) importAttachID = "";
  const q = (search?.value || "").trim().toLowerCase();
  let rows = songs;
  if (q) {
    rows = songs.filter((item) => `${item.title} ${item.composer || ""}`.toLowerCase().includes(q));
  } else if (!importAttachID) {
    list.innerHTML = "";
    empty.hidden = false;
    empty.textContent = I18N.t("archiveImportPickHint");
    paintImportQueueActions();
    return;
  } else {
    rows = songs.filter((item) => item.id === importAttachID);
  }
  if (!rows.length) {
    list.innerHTML = "";
    empty.hidden = false;
    empty.textContent = I18N.t("archiveImportPickEmpty");
    paintImportQueueActions();
    return;
  }
  empty.hidden = true;
  list.innerHTML = rows.slice(0, 16).map((item) => `
    <button type="button" class="archive-pick-item${item.id === importAttachID ? " is-on" : ""}" data-attach-song="${item.id}" aria-pressed="${item.id === importAttachID ? "true" : "false"}">
      <strong>${escapeHtml(item.title)}</strong>
      ${item.composer ? `<span>${escapeHtml(item.composer)}</span>` : ""}
    </button>`).join("");
  paintImportQueueActions();
}

function setImportQueueStatus(msg) {
  const el = document.getElementById("archive-import-status");
  if (!el) return;
  el.hidden = !msg;
  el.textContent = msg || "";
}

function paintArchiveDropbox() {
  const box = document.getElementById("archive-dropbox");
  if (!box) return;
  const list = document.getElementById("archive-list");
  const create = document.getElementById("archive-create");
  const detail = document.getElementById("archive-detail");
  box.hidden = !me || !list || list.hidden || (create && !create.hidden) || (detail && !detail.hidden);
  const archiver = canTrashArchive();
  const title = document.getElementById("archive-dropbox-title");
  const hint = document.getElementById("archive-dropbox-hint");
  if (title) {
    title.setAttribute("data-i18n", archiver ? "archiveImport" : "archiveDropbox");
    title.textContent = I18N.t(archiver ? "archiveImport" : "archiveDropbox");
  }
  if (hint) {
    hint.setAttribute("data-i18n", archiver ? "archiveImportHint" : "archiveDropboxHint");
    hint.textContent = I18N.t(archiver ? "archiveImportHint" : "archiveDropboxHint");
  }
  const toolbar = document.getElementById("archive-import-toolbar");
  const table = document.getElementById("archive-import-table-wrap");
  const attachWrap = document.getElementById("archive-import-attach-wrap");
  const mine = document.getElementById("archive-dropbox-mine");
  if (toolbar) toolbar.hidden = !archiver;
  if (table) table.hidden = !archiver;
  if (attachWrap) attachWrap.hidden = !archiver;
  if (mine) mine.hidden = archiver;
}

function renderArchiveDropbox() {
  paintArchiveDropbox();
  const empty = document.getElementById("archive-import-empty");
  const items = dropboxItems();
  if (empty) {
    empty.hidden = items.length > 0;
    empty.setAttribute("data-i18n", canTrashArchive() ? "archiveImportEmpty" : "archiveDropboxEmpty");
    empty.textContent = I18N.t(canTrashArchive() ? "archiveImportEmpty" : "archiveDropboxEmpty");
  }
  if (canTrashArchive()) {
    const body = document.getElementById("archive-import-body");
    if (!body) return;
    body.innerHTML = items.map((item) => {
      const local = importLocal[item.id] || {};
      const busy = local.status === "classifying" || local.status === "importing";
      return `<tr data-id="${item.id}">
        <td><input type="checkbox" data-pick ${importSelected.has(item.id) ? "checked" : ""} ${importQueueBusy ? "disabled" : ""} /></td>
        <td>${escapeHtml(item.name)}</td>
        <td>${escapeHtml(dropboxFromName(item))}</td>
        <td>${escapeHtml(archiveKindLabel(item.kind))}</td>
        <td><input type="text" data-title value="${escapeHtml(item.title || "")}" maxlength="200" ${busy || importQueueBusy ? "disabled" : ""} /></td>
        <td><input type="text" data-author value="${escapeHtml(item.author || "")}" maxlength="200" ${busy || importQueueBusy ? "disabled" : ""} /></td>
        <td><input type="text" data-instrument value="${escapeHtml(item.instrument || "")}" maxlength="40" placeholder="${escapeHtml(I18N.t("archiveRoleHint"))}" ${busy || importQueueBusy ? "disabled" : ""} /></td>
        <td class="archive-import-status${local.status === "error" ? " is-error" : ""}">${escapeHtml(importQueueStatusLabel(item))}</td>
      </tr>`;
    }).join("");
    renderImportSongPick();
    return;
  }
  const mine = document.getElementById("archive-dropbox-mine");
  if (!mine) return;
  mine.innerHTML = items.map((item) => `
    <li data-id="${item.id}">
      <strong>${escapeHtml(item.name)}</strong>
      <span class="muted">${escapeHtml(archiveKindLabel(item.kind))} · ${escapeHtml(I18N.t("archiveDropboxWaiting"))}</span>
      <button type="button" class="btn ghost" data-dropbox-remove="${item.id}">${escapeHtml(I18N.t("archiveDropboxRemove"))}</button>
    </li>`).join("");
}

async function loadDropbox() {
  const data = await api("/api/archive/dropbox");
  archiveDropbox = data.items || [];
  renderArchiveDropbox();
}

async function addImportQueueFiles(files) {
  const errEl = document.getElementById("archive-import-error");
  let skipped = 0;
  let added = 0;
  showError(errEl, "");
  for (const file of files || []) {
    const fd = new FormData();
    fd.append("file", file);
    try {
      const res = await fetch("/api/archive/dropbox", { method: "POST", credentials: "same-origin", body: fd });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(I18N.error(data.error || res.statusText));
      if (data.item?.id) importSelected.add(data.item.id);
      added += 1;
    } catch {
      skipped += 1;
    }
  }
  showError(errEl, skipped ? I18N.t("archiveImportSkipped") : "");
  setImportQueueStatus("");
  if (added) await loadDropbox();
  else renderArchiveDropbox();
}

async function classifySelectedImport() {
  syncImportQueueFromDom();
  const rows = selectedDropboxItems();
  const errEl = document.getElementById("archive-import-error");
  if (!rows.length || importQueueBusy) {
    showError(errEl, I18N.t("archiveImportNone"));
    return;
  }
  importQueueBusy = true;
  showError(errEl, "");
  paintImportQueueActions();
  let done = 0;
  for (const item of rows) {
    importLocal[item.id] = { status: "classifying", error: "" };
    renderArchiveDropbox();
    setImportQueueStatus(`${I18N.t("archiveImportReading")} ${done + 1}/${rows.length}`);
    try {
      const data = await api(`/api/archive/dropbox/${encodeURIComponent(item.id)}/auto`, { method: "POST", body: "{}" });
      Object.assign(item, data.item || {});
      importLocal[item.id] = { status: "ready", error: "" };
    } catch (err) {
      importLocal[item.id] = { status: "error", error: err.message };
    }
    done += 1;
  }
  importQueueBusy = false;
  setImportQueueStatus("");
  await loadDropbox();
}

async function commitSelectedImport() {
  syncImportQueueFromDom();
  const rows = selectedDropboxItems();
  const errEl = document.getElementById("archive-import-error");
  if (!rows.length || importQueueBusy) {
    showError(errEl, I18N.t("archiveImportNone"));
    return;
  }
  const missing = rows.filter((item) => !String(item.title || "").trim());
  if (missing.length) {
    missing.forEach((item) => {
      importLocal[item.id] = { status: "error", error: I18N.t("archiveImportNeedTitle") };
    });
    renderArchiveDropbox();
    showError(errEl, I18N.t("archiveImportNeedTitle"));
    return;
  }
  importQueueBusy = true;
  showError(errEl, "");
  paintImportQueueActions();
  let done = 0;
  for (const item of rows) {
    importLocal[item.id] = { status: "importing", error: "" };
    renderArchiveDropbox();
    setImportQueueStatus(`${I18N.t("archiveImportImporting")} ${done + 1}/${rows.length}`);
    try {
      await api(`/api/archive/dropbox/${encodeURIComponent(item.id)}/import`, {
        method: "POST",
        body: JSON.stringify({
          title: item.title.trim(),
          author: (item.author || "").trim(),
          instrument: (item.instrument || "").trim(),
        }),
      });
      importSelected.delete(item.id);
      delete importLocal[item.id];
      done += 1;
      await loadArchive();
    } catch (err) {
      importLocal[item.id] = { status: "error", error: err.message };
    }
  }
  importQueueBusy = false;
  setImportQueueStatus("");
  await loadArchive();
}

async function attachSelectedImport() {
  syncImportQueueFromDom();
  const rows = selectedDropboxItems();
  const errEl = document.getElementById("archive-import-error");
  if (!rows.length || importQueueBusy) {
    showError(errEl, I18N.t("archiveImportNone"));
    return;
  }
  if (!importAttachID) {
    showError(errEl, I18N.t("archiveImportNeedSong"));
    return;
  }
  importQueueBusy = true;
  showError(errEl, "");
  paintImportQueueActions();
  let done = 0;
  for (const item of rows) {
    importLocal[item.id] = { status: "importing", error: "" };
    renderArchiveDropbox();
    setImportQueueStatus(`${I18N.t("archiveImportImporting")} ${done + 1}/${rows.length}`);
    try {
      await api(`/api/archive/dropbox/${encodeURIComponent(item.id)}/attach`, {
        method: "POST",
        body: JSON.stringify({
          itemId: importAttachID,
          instrument: (item.instrument || "").trim(),
        }),
      });
      importSelected.delete(item.id);
      delete importLocal[item.id];
      done += 1;
      await loadArchive();
    } catch (err) {
      importLocal[item.id] = { status: "error", error: err.message };
    }
  }
  importQueueBusy = false;
  setImportQueueStatus("");
  await loadArchive();
}

async function removeSelectedImport() {
  syncImportQueueFromDom();
  const rows = selectedDropboxItems();
  if (!rows.length || importQueueBusy) return;
  importQueueBusy = true;
  showError(document.getElementById("archive-import-error"), "");
  for (const item of rows) {
    try {
      await api(`/api/archive/dropbox/${encodeURIComponent(item.id)}`, { method: "DELETE" });
      importSelected.delete(item.id);
      delete importLocal[item.id];
    } catch (err) {
      importLocal[item.id] = { status: "error", error: err.message };
    }
  }
  importQueueBusy = false;
  setImportQueueStatus("");
  await loadDropbox();
}

function archiveKindLabel(kind) {
  if (kind === "audio") return I18N.t("archiveAudio");
  if (kind === "sheet") return I18N.t("archiveSheet");
  if (kind === "lyrics") return I18N.t("archiveLyrics");
  return kind || "";
}

function setArchiveAutoReview(on, suggestion) {
  archiveAutoFile = on ? archiveAutoFile : null;
  archiveAutoKind = on ? (suggestion?.kind || archiveAutoKind) : "";
  const hint = document.getElementById("archive-auto-hint");
  const kindEl = document.getElementById("archive-auto-kind");
  const inst = document.getElementById("archive-create-instrument");
  const instLabel = document.getElementById("archive-create-instrument-label");
  const authorLabel = document.getElementById("archive-create-author-label");
  const save = document.getElementById("archive-create-save");
  const accept = document.getElementById("archive-create-accept");
  if (hint) hint.hidden = !on;
  if (kindEl) {
    kindEl.hidden = !on;
    kindEl.textContent = on && archiveAutoKind ? `${I18N.t("archiveAutoKind")}: ${archiveKindLabel(archiveAutoKind)}` : "";
  }
  if (inst) {
    inst.hidden = !on;
    inst.value = on ? (suggestion?.instrument || inst.value || "") : "";
  }
  if (instLabel) instLabel.hidden = !on;
  if (authorLabel) authorLabel.setAttribute("data-i18n", on ? "archiveAutoAuthor" : "archiveComposerOpt");
  if (authorLabel) authorLabel.textContent = I18N.t(on ? "archiveAutoAuthor" : "archiveComposerOpt");
  if (save) save.hidden = on;
  if (accept) accept.hidden = !on;
}

function showArchiveCreate(show) {
  document.getElementById("archive-create").hidden = !show;
  document.getElementById("archive-toolbar").hidden = show;
  document.getElementById("archive-list").hidden = show;
  document.getElementById("archive-search").hidden = show;
  document.querySelector("label[for=archive-search]").hidden = show;
  if (show) {
    document.getElementById("archive-detail").hidden = true;
    document.getElementById("archive-create-title").value = "";
    document.getElementById("archive-create-composer").value = "";
    setArchiveAutoReview(false);
    showError(document.getElementById("archive-create-error"), "");
    document.getElementById("archive-create-title").focus();
  }
  renderArchiveDropbox();
}

function showArchiveList() {
  document.getElementById("archive-detail").hidden = true;
  document.getElementById("archive-detail").innerHTML = "";
  document.getElementById("archive-create").hidden = true;
  document.getElementById("archive-toolbar").hidden = false;
  document.getElementById("archive-list").hidden = false;
  document.getElementById("archive-search").hidden = false;
  document.querySelector("label[for=archive-search]").hidden = false;
  setArchiveAutoReview(false);
  paintArchiveAuto();
  renderArchive();
  renderArchiveDropbox();
}

function renderArchive() {
  const list = document.getElementById("archive-list");
  if (list.hidden) return;
  const q = document.getElementById("archive-search").value.trim().toLowerCase();
  const rows = archiveItems.filter((item) => {
    if (!q) return true;
    const hay = `${item.title} ${item.composer || ""}`.toLowerCase();
    return hay.includes(q);
  });
  if (!rows.length) {
    list.innerHTML = `<p class="muted">${I18N.t("archiveNoItems")}</p>`;
    return;
  }
  list.innerHTML = rows.map((item) =>
    `<button type="button" class="title-item" data-archive-item="${escapeHtml(item.id)}"><span class="title-item-text"><strong>${escapeHtml(item.title)}</strong>${item.composer ? `<p>${escapeHtml(item.composer)}</p>` : ""}</span></button>`
  ).join("");
}

async function openArchiveItem(itemId) {
  const list = document.getElementById("archive-list");
  const detail = document.getElementById("archive-detail");
  try {
    const data = await api(`/api/archive/${encodeURIComponent(itemId)}`);
    list.hidden = true;
    detail.hidden = false;
    document.getElementById("archive-create").hidden = true;
    document.getElementById("archive-toolbar").hidden = true;
    document.getElementById("archive-search").hidden = true;
    document.querySelector("label[for=archive-search]").hidden = true;
    renderArchiveDropbox();
    detail.innerHTML = titleMaterialHTML(data.item, "archive") + archiveManageHTML(data.item);
    for (const el of detail.querySelectorAll("[data-text-src]")) {
      try {
        const res = await fetch(el.dataset.textSrc, { credentials: "same-origin" });
        el.textContent = await res.text();
      } catch {
        el.textContent = "";
      }
    }
  } catch (err) {
    alert(err.message);
  }
}

document.getElementById("archive-close").addEventListener("click", () => {
  showTab("home");
});
document.getElementById("archive-close-bottom").addEventListener("click", () => {
  showTab("home");
});

document.getElementById("archive-search").addEventListener("input", renderArchive);

document.getElementById("archive-list").addEventListener("click", async (e) => {
  const btn = e.target.closest("[data-archive-item]");
  if (!btn) return;
  await openArchiveItem(btn.dataset.archiveItem);
});

document.getElementById("archive-detail").addEventListener("submit", async (e) => {
  const form = e.target.closest("[data-archive-edit]");
  if (!form) return;
  e.preventDefault();
  const errEl = form.querySelector("[data-archive-edit-error]");
  showError(errEl, "");
  try {
    const data = await api(`/api/archive/${encodeURIComponent(form.dataset.archiveEdit)}`, {
      method: "PATCH",
      body: JSON.stringify({
        title: form.querySelector("#archive-edit-title")?.value || "",
        composer: form.querySelector("#archive-edit-composer")?.value || "",
      }),
    });
    await loadArchive();
    await openArchiveItem(data.item.id);
  } catch (err) {
    showError(errEl, err.message);
  }
});

document.getElementById("archive-detail").addEventListener("click", (e) => {
  const tool = archiveFileToolButton(e);
  if (tool) {
    runArchiveFileTool(tool);
    return;
  }
  if (e.target.closest("[data-archive-back]")) {
    showArchiveList();
    return;
  }
  const trashItem = e.target.closest("[data-archive-trash]");
  if (trashItem) {
    if (!confirm(I18N.t("confirmDeleteArchive"))) return;
    api(`/api/archive/${encodeURIComponent(trashItem.dataset.archiveTrash)}`, { method: "DELETE" })
      .then(async () => {
        await loadArchive();
        showArchiveList();
      })
      .catch((err) => alert(err.message));
    return;
  }
  const trashFile = e.target.closest("[data-archive-trash-file]");
  if (trashFile) {
    if (!confirm(I18N.t("confirmDeleteFile"))) return;
    api(`/api/archive/${encodeURIComponent(trashFile.dataset.item)}/files/${encodeURIComponent(trashFile.dataset.file)}`, { method: "DELETE" })
      .then(async (data) => {
        await loadArchive();
        await openArchiveItem(data.item.id);
      })
      .catch((err) => alert(err.message));
    return;
  }
  const addLink = e.target.closest("[data-archive-add-link]");
  if (addLink) {
    const box = document.querySelector("[data-archive-id]");
    if (!box) return;
    const url = document.querySelector("[data-archive-link-url]")?.value || "";
    const name = document.querySelector("[data-archive-link-name]")?.value || "";
    api(`/api/archive/${encodeURIComponent(box.dataset.archiveId)}/links`, {
      method: "POST",
      body: JSON.stringify({ url, name }),
    }).then(async (data) => {
      await loadArchive();
      await openArchiveItem(data.item.id);
    }).catch((err) => alert(err.message));
    return;
  }
  const upload = e.target.closest("[data-archive-upload]");
  if (!upload) return;
  const kind = upload.dataset.archiveUpload;
  const input = openArchiveFilePicker("archive-member-file", kind, upload.dataset.accept || archiveKindAccept(kind));
  if (!input) return;
  input.addEventListener("change", onArchiveMemberFile);
  input.click();
});

document.getElementById("archive-new").addEventListener("click", () => showArchiveCreate(true));

function openImportQueuePicker() {
  const input = document.getElementById("archive-import-file");
  if (!input || importQueueBusy) return;
  input.value = "";
  input.click();
}

document.getElementById("archive-import-drop")?.addEventListener("click", openImportQueuePicker);
document.getElementById("archive-import-drop")?.addEventListener("keydown", (e) => {
  if (e.key === "Enter" || e.key === " ") {
    e.preventDefault();
    openImportQueuePicker();
  }
});
["dragenter", "dragover"].forEach((type) => {
  document.getElementById("archive-import-drop")?.addEventListener(type, (e) => {
    e.preventDefault();
    e.currentTarget.classList.add("drag");
  });
});
document.getElementById("archive-import-drop")?.addEventListener("dragleave", (e) => {
  e.currentTarget.classList.remove("drag");
});
document.getElementById("archive-import-drop")?.addEventListener("drop", (e) => {
  e.preventDefault();
  e.currentTarget.classList.remove("drag");
  if (importQueueBusy) return;
  addImportQueueFiles(e.dataTransfer?.files);
});
document.getElementById("archive-import-file")?.addEventListener("change", (e) => {
  addImportQueueFiles(e.target.files);
  e.target.value = "";
});
document.getElementById("archive-import-classify")?.addEventListener("click", () => classifySelectedImport());
document.getElementById("archive-import-commit")?.addEventListener("click", () => commitSelectedImport());
document.getElementById("archive-import-attach")?.addEventListener("click", () => attachSelectedImport());
document.getElementById("archive-import-remove")?.addEventListener("click", () => removeSelectedImport());
document.getElementById("archive-import-song")?.addEventListener("input", () => renderImportSongPick());
document.getElementById("archive-import-song-list")?.addEventListener("click", (e) => {
  const btn = e.target.closest("[data-attach-song]");
  if (!btn || importQueueBusy) return;
  importAttachID = importAttachID === btn.dataset.attachSong ? "" : btn.dataset.attachSong;
  renderImportSongPick();
});
document.getElementById("archive-import-all")?.addEventListener("change", (e) => {
  if (importQueueBusy) return;
  syncImportQueueFromDom();
  dropboxItems().forEach((item) => {
    if (e.target.checked) importSelected.add(item.id);
    else importSelected.delete(item.id);
  });
  renderArchiveDropbox();
});
document.getElementById("archive-import-body")?.addEventListener("change", (e) => {
  const pick = e.target.closest("[data-pick]");
  const tr = e.target.closest("tr[data-id]");
  const item = tr && dropboxByID(tr.dataset.id);
  if (pick && item) {
    if (pick.checked) importSelected.add(item.id);
    else importSelected.delete(item.id);
  }
  if (item) {
    item.title = tr.querySelector("[data-title]")?.value ?? item.title;
    item.author = tr.querySelector("[data-author]")?.value ?? item.author;
    item.instrument = tr.querySelector("[data-instrument]")?.value ?? item.instrument;
  }
  paintImportQueueActions();
});
document.getElementById("archive-import-body")?.addEventListener("input", (e) => {
  const tr = e.target.closest("tr[data-id]");
  const item = tr && dropboxByID(tr.dataset.id);
  if (!item) return;
  item.title = tr.querySelector("[data-title]")?.value ?? item.title;
  item.author = tr.querySelector("[data-author]")?.value ?? item.author;
  item.instrument = tr.querySelector("[data-instrument]")?.value ?? item.instrument;
});
document.getElementById("archive-import-body")?.addEventListener("click", (e) => {
  if (e.target.closest("input")) return;
  const tr = e.target.closest("tr[data-id]");
  const item = tr && dropboxByID(tr.dataset.id);
  if (!item || importQueueBusy) return;
  if (importSelected.has(item.id)) importSelected.delete(item.id);
  else importSelected.add(item.id);
  renderArchiveDropbox();
});
document.getElementById("archive-dropbox-mine")?.addEventListener("click", async (e) => {
  const btn = e.target.closest("[data-dropbox-remove]");
  if (!btn || importQueueBusy) return;
  try {
    await api(`/api/archive/dropbox/${encodeURIComponent(btn.dataset.dropboxRemove)}`, { method: "DELETE" });
    await loadDropbox();
  } catch (err) {
    showError(document.getElementById("archive-import-error"), err.message);
  }
});

document.getElementById("archive-auto")?.addEventListener("click", () => {
  const input = document.getElementById("archive-auto-file");
  if (!input) return;
  input.value = "";
  input.click();
});

document.getElementById("archive-auto-file")?.addEventListener("change", async (e) => {
  const file = e.target.files?.[0];
  const errEl = document.getElementById("archive-create-error");
  if (!file) return;
  showArchiveCreate(true);
  showError(errEl, "");
  const hint = document.getElementById("archive-auto-hint");
  if (hint) {
    hint.hidden = false;
    hint.textContent = I18N.t("archiveAutoBusy");
  }
  try {
    const fd = new FormData();
    fd.append("file", file);
    const res = await fetch("/api/archive/auto", { method: "POST", credentials: "same-origin", body: fd });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(I18N.error(data.error || res.statusText));
    archiveAutoFile = file;
    archiveAutoKind = data.kind || "";
    document.getElementById("archive-create-title").value = data.title || "";
    document.getElementById("archive-create-composer").value = data.author || "";
    setArchiveAutoReview(true, data);
    document.getElementById("archive-create-title").focus();
  } catch (err) {
    archiveAutoFile = null;
    setArchiveAutoReview(false);
    showError(errEl, err.message);
  } finally {
    e.target.value = "";
  }
});

document.getElementById("archive-create-cancel").addEventListener("click", () => showArchiveList());

document.getElementById("archive-create").addEventListener("submit", async (e) => {
  e.preventDefault();
  const errEl = document.getElementById("archive-create-error");
  showError(errEl, "");
  try {
    const data = await api("/api/archive", {
      method: "POST",
      body: JSON.stringify({
        title: document.getElementById("archive-create-title").value,
        composer: document.getElementById("archive-create-composer").value,
      }),
    });
    if (archiveAutoFile && archiveAutoKind) {
      const fd = new FormData();
      fd.append("file", archiveAutoFile);
      fd.append("kind", archiveAutoKind);
      const role = document.getElementById("archive-create-instrument")?.value || "";
      if (role) fd.append("role", role);
      const res = await fetch(`/api/archive/${encodeURIComponent(data.item.id)}/files`, {
        method: "POST",
        credentials: "same-origin",
        body: fd,
      });
      const uploaded = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(I18N.error(uploaded.error || res.statusText));
    }
    archiveAutoFile = null;
    setArchiveAutoReview(false);
    await loadArchive();
    await openArchiveItem(data.item.id);
  } catch (err) {
    showError(errEl, err.message);
  }
});

async function onArchiveMemberFile(e) {
  const input = e.target;
  const file = input.files?.[0];
  const kind = input.dataset.kind;
  const box = document.querySelector("[data-archive-id]");
  if (!file || !kind || !box) return;
  const role = document.querySelector(`[data-archive-role="${kind}"]`)?.value || "";
  const fd = new FormData();
  fd.append("file", file);
  fd.append("kind", kind);
  if (role) fd.append("role", role);
  try {
    const res = await fetch(`/api/archive/${encodeURIComponent(box.dataset.archiveId)}/files`, {
      method: "POST",
      credentials: "same-origin",
      body: fd,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(I18N.error(data.error || res.statusText));
    await loadArchive();
    await openArchiveItem(data.item.id);
  } catch (err) {
    alert(err.message);
  } finally {
    input.value = "";
  }
}
document.getElementById("archive-member-file").addEventListener("change", onArchiveMemberFile);

document.getElementById("directory-close").addEventListener("click", () => {
  showTab("home");
});
document.getElementById("directory-close-bottom").addEventListener("click", () => {
  showTab("home");
});

document.getElementById("directory-search").addEventListener("input", renderDirectory);

async function openCalendar() {
  const errEl = document.getElementById("calendar-error");
  const urlEl = document.getElementById("calendar-url");
  const openEl = document.getElementById("calendar-open");
  const copyEl = document.getElementById("calendar-copy");
  showError(errEl, "");
  urlEl.value = "";
  openEl.removeAttribute("href");
  copyEl.textContent = I18N.t("copyLink");
  try {
    const data = await api("/api/me/calendar");
    urlEl.value = data.url || "";
    if (data.webcalUrl) openEl.href = data.webcalUrl;
    showTab("calendar");
    urlEl.focus();
    urlEl.select();
  } catch (err) {
    showError(errEl, err.message);
    showTab("calendar");
  }
}

document.getElementById("calendar-close").addEventListener("click", () => {
  showTab("home");
});

document.getElementById("calendar-copy").addEventListener("click", async () => {
  const url = document.getElementById("calendar-url").value;
  const copyEl = document.getElementById("calendar-copy");
  if (!url) return;
  try {
    await navigator.clipboard.writeText(url);
    copyEl.textContent = I18N.t("copied");
    setTimeout(() => {
      copyEl.textContent = I18N.t("copyLink");
    }, 1600);
  } catch {
    document.getElementById("calendar-url").select();
  }
});

document.getElementById("propose-close").addEventListener("click", () => {
  showTab("home");
});
document.getElementById("propose-close-bottom").addEventListener("click", () => {
  showTab("home");
});

document.getElementById("propose-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const errEl = document.getElementById("propose-error");
  showError(errEl, "");
  try {
    await api("/api/proposals", {
      method: "POST",
      body: JSON.stringify({
        title: document.getElementById("propose-title").value,
        url: document.getElementById("propose-url").value,
      }),
    });
    await loadProposals();
    showTab("proposals");
  } catch (err) {
    showError(errEl, err.message);
  }
});

document.getElementById("proposals-list").addEventListener("click", async (e) => {
  const btn = e.target.closest("[data-proposal-vote]");
  if (!btn) return;
  try {
    await setProposalVote(btn.dataset.proposalVote, btn.dataset.choice);
  } catch (err) {
    alert(err.message);
  }
});

document.getElementById("proposals-close").addEventListener("click", () => {
  showTab("home");
});
document.getElementById("proposals-close-bottom").addEventListener("click", () => {
  showTab("home");
});

Photo.bind({
  canRemove: () => !!(me && me.hasPhoto),
  onFile: async (blob) => {
    const data = await Photo.upload("/api/me/photo", blob);
    me = data.user;
    Photo.paint(document.getElementById("who-photo"), me);
    paintInfoButton(document.getElementById("who-info"), me);
  },
  onRemove: async () => {
    const data = await Photo.remove("/api/me/photo");
    me = data.user;
    Photo.paint(document.getElementById("who-photo"), me);
    paintInfoButton(document.getElementById("who-info"), me);
  },
});

boot();
