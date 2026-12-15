// 광주 버스 조회 — 고속·시외버스 (국토교통부 TAGO)
// index.html의 메인 스크립트 다음에 불러와요.
    // ---------- 🚍 고속·시외버스 (ExpBusInfo / SuburbsBusInfo) ----------
    const BUS_KINDS = {
      exp: { label: "고속버스", path: "/1613000/ExpBusInfo", termOp: "GetExpBusTrminlList", ttOp: "GetStrtpntAlocFndExpbusInfo", cache: "gjbis_expterms",
             def: ["광주(유·스퀘어)", "센트럴시티(서울)"],
             chips: [["광주(유·스퀘어)", "센트럴시티(서울)"], ["광주(유·스퀘어)", "서울경부"], ["광주(유·스퀘어)", "동서울"], ["광주(유·스퀘어)", "대전복합"], ["광주(유·스퀘어)", "부산"], ["센트럴시티(서울)", "광주(유·스퀘어)"]],
             grades: ["프리미엄", "우등", "고속", "일반", "심야프리미엄", "심야우등", "심야고속", "일반심야"] },
      sub: { label: "시외버스", path: "/1613000/SuburbsBusInfo", termOp: "GetSuberbsBusTrminlList", ttOp: "GetStrtpntAlocFndSuberbsBusInfo", cache: "gjbis_subterms",
             def: ["서울남부", "태안"],
             chips: [["서울남부", "태안"], ["서울남부", "청주"], ["동서울", "춘천"], ["광주금호직행", "순천"], ["송정", "목포역"]],
             grades: ["프리미엄", "우등", "일반", "주말프리", "심야프리", "심야일반", "심야우등", "주말심프"] }
    };
    const expState = { kind: "exp", data: {}, items: [], meta: null };
    const expCfg = () => BUS_KINDS[expState.kind];
    const expTerms = () => expState.data[expState.kind] || null;
    const ymd = d => `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}`;
    const hm = t => { const v = String(t || ""); return v.length >= 12 ? `${v.slice(8, 10)}:${v.slice(10, 12)}` : "-"; };
    const expToDate = t => { const v = String(t); return new Date(+v.slice(0, 4), +v.slice(4, 6) - 1, +v.slice(6, 8), +v.slice(8, 10), +v.slice(10, 12)); };
    const normT = v => String(v || "").replace(/\s+/g, "").toLowerCase();
    const durTxt = m => m >= 60 ? `${Math.floor(m / 60)}시간${m % 60 ? ` ${m % 60}분` : ""}` : `${m}분`;

    function expSetKind(kind) {
      const changed = expState.kind !== kind;
      expState.kind = kind;
      $("expKindExp").style.cssText = kind === "exp" ? "background:var(--primary);color:#fff;border-color:var(--primary);" : "";
      $("expKindSub").style.cssText = kind === "sub" ? "background:var(--primary);color:#fff;border-color:var(--primary);" : "";
      $("expGrade").innerHTML = `<option value="">모든 등급</option>` + expCfg().grades.map(g => `<option>${g}</option>`).join("");
      if (changed) {
        $("expDep").value = expCfg().def[0]; $("expArr").value = expCfg().def[1];
        expState.items = []; expState.meta = null; $("expResult").innerHTML = "";
      }
      $("expChips").innerHTML = ""; $("expTermList").innerHTML = "";
      if (getEncodedServiceKey() && !state.usingMock) expLoadTerminals().catch(() => {});
    }

    async function expLoadTerminals() {
      const cfg = expCfg(), kind = expState.kind;
      if (!expState.data[kind]) {
        let list = null;
        try {
          const c = JSON.parse(localStorage.getItem(cfg.cache) || "null");
          if (c && Date.now() - c.t < 7 * 864e5 && c.list?.length) list = c.list;
        } catch {}
        if (!list) {
          list = await callTago(cfg.path, cfg.termOp, { numOfRows: 3000, pageNo: 1 });
          try { localStorage.setItem(cfg.cache, JSON.stringify({ t: Date.now(), list })); } catch {}
        }
        // 같은 이름에 ID가 여러 개(예: 센트럴시티 경부/호남선) → 이름으로 묶기, "_수수료" 항목 제외
        const byName = new Map(), city = new Map();
        list.filter(t => !String(t.terminalNm).includes("수수료")).forEach(t => {
          const n = String(t.terminalNm);
          if (!byName.has(n)) byName.set(n, []);
          byName.get(n).push(String(t.terminalId));
          if (t.cityName && !city.has(n)) city.set(n, t.cityName);
        });
        expState.data[kind] = { byName, city };
      }
      if (kind !== expState.kind) return;
      const { byName, city } = expState.data[kind];
      $("expTermList").innerHTML = [...byName.keys()].sort((a, b) => a.localeCompare(b, "ko"))
        .map(n => `<option value="${esc(n)}">${city.get(n) ? esc(city.get(n)) : ""}</option>`).join("");
      const chips = cfg.chips.filter(([a, b]) => byName.has(a) && byName.has(b));
      $("expChips").innerHTML = chips.map(([a, b]) => `<button type="button" class="chip" data-exp="${esc(a)}|${esc(b)}">${esc(a.replace(/\(.*\)/, ""))} → ${esc(b)}</button>`).join("");
    }

    function expFindName(q) {
      const n = normT(q);
      if (!n) return null;
      const names = [...expTerms().byName.keys()];
      return names.find(x => normT(x) === n) || names.find(x => normT(x).startsWith(n)) || names.find(x => normT(x).includes(n)) || null;
    }

    function expSwap() { const a = $("expDep").value; $("expDep").value = $("expArr").value; $("expArr").value = a; }

    async function expSearch() {
      const out = $("expResult");
      if (!getEncodedServiceKey()) { out.innerHTML = `<div class="status-note err">로그인한 뒤에 조회할 수 있어요.</div>`; return; }
      out.innerHTML = `<p class="muted">터미널 정보를 확인하는 중...</p>`;
      try { await expLoadTerminals(); } catch (err) { out.innerHTML = errorHtml("터미널 목록을 불러오지 못했어요", err); return; }
      const depN = expFindName($("expDep").value), arrN = expFindName($("expArr").value);
      if (!depN || !arrN) {
        out.innerHTML = `<div class="status-note err">「${esc(!depN ? $("expDep").value : $("expArr").value)}」 터미널을 찾지 못했어요. 목록에서 골라 주세요.</div>`;
        return;
      }
      if (depN === arrN) { out.innerHTML = `<div class="status-note err">출발과 도착 터미널이 같아요.</div>`; return; }
      $("expDep").value = depN; $("expArr").value = arrN;
      const day = ($("expDate").value || "").replaceAll("-", "") || ymd(new Date());
      out.innerHTML = `<p class="muted">${esc(depN)} → ${esc(arrN)} 시간표를 불러오는 중...</p>`;
      const pairs = [];
      const byName = expTerms().byName;
      byName.get(depN).forEach(d => byName.get(arrN).forEach(a => pairs.push([d, a])));
      const items = [];
      let lastErr = null;
      for (const [d, a] of pairs.slice(0, 9)) {
        try {
          const r = await callTago(expCfg().path, expCfg().ttOp, { depTerminalId: d, arrTerminalId: a, depPlandTime: day, numOfRows: 300, pageNo: 1 });
          items.push(...r);
        } catch (err) { lastErr = err; }
      }
      if (!items.length && lastErr) { out.innerHTML = errorHtml("시간표를 불러오지 못했어요", lastErr); return; }
      const seen = new Set();
      expState.items = items.filter(i => { const k = `${i.depPlandTime}|${i.gradeNm}|${i.routeId}`; if (seen.has(k)) return false; seen.add(k); return true; })
        .sort((a, b) => String(a.depPlandTime).localeCompare(String(b.depPlandTime)));
      expState.meta = { depN, arrN, day, kind: expState.kind };
      expState.live = null;
      expRender();
      if (expState.kind === "exp" && day === ymd(new Date())) expLoadLive(pairs);
    }

    function expRender() {
      const out = $("expResult");
      if (!expState.meta) return;
      const { depN, arrN, day, kind } = expState.meta;
      const kindLabel = BUS_KINDS[kind].label;
      const now = new Date(), isToday = day === ymd(now);
      const g = $("expGrade").value;
      let list = expState.items.filter(i => !g || i.gradeNm === g);
      const hiddenPast = isToday && $("expUpcoming").checked ? list.filter(i => expToDate(i.depPlandTime) < now).length : 0;
      if (hiddenPast) list = list.filter(i => expToDate(i.depPlandTime) >= now);
      const dayTxt = `${day.slice(0, 4)}.${day.slice(4, 6)}.${day.slice(6, 8)}`;
      if (!expState.items.length) {
        out.innerHTML = `<div class="status-note err">${dayTxt} ${esc(depN)} → ${esc(arrN)} ${kindLabel} 정보가 없어요.<br><span class="muted">${kind === "exp"
          ? "직행 노선이 없거나 아직 시간표가 올라오지 않은 날짜일 수 있어요. 같은 도시의 다른 터미널(예: 서울경부 ↔ 센트럴시티)도 확인해 보세요."
          : "시외버스는 운수회사가 국토교통부에 등록한 노선만 나와요. 광주·전남 일부 노선은 아직 등록되지 않아 안 나올 수 있어요. 비슷한 이름의 다른 터미널(예: 광주금호직행, 송정)로도 찾아보거나, 고속버스로 바꿔 조회해 보세요."}</span></div>`;
        return;
      }
      const prices = expState.items.map(i => Number(i.charge)).filter(Boolean);
      const next = list.find(i => expToDate(i.depPlandTime) >= now);
      out.innerHTML = expLiveHtml() + `
        <div style="font-size:18px; font-weight:800;">${kindLabel} · ${esc(depN)} → ${esc(arrN)} <span class="muted" style="font-size:13px; font-weight:400;">${dayTxt}</span></div>
        <div class="status-note ok" style="font-size:15px;">
          하루 <strong>${expState.items.length}회</strong> 운행 · 요금 <strong>${Math.min(...prices) === Math.max(...prices) ? `${Math.min(...prices).toLocaleString()}원` : `${Math.min(...prices).toLocaleString()}원 ~ ${Math.max(...prices).toLocaleString()}원`}</strong>
          ${isToday && next ? ` · 다음 버스 <strong style="color:var(--primary);">${hm(next.depPlandTime)}</strong> (${durTxt(Math.max(0, Math.round((expToDate(next.depPlandTime) - now) / 60000)))} 후)` : ""}
          ${hiddenPast ? `<br><span class="muted" style="font-size:12px;">이미 출발한 ${hiddenPast}대는 숨겼어요. 「지금 이후 버스만」을 끄면 모두 보여요.</span>` : ""}
        </div>
        ${list.length ? `<div style="overflow-x:auto;"><table class="table" style="width:100%; border-collapse:collapse; font-size:15px;">
          <thead><tr style="text-align:left; border-bottom:2px solid var(--border);"><th style="padding:8px;">출발</th><th>도착</th><th>걸리는 시간</th><th>등급</th><th style="text-align:right; padding-right:8px;">요금</th></tr></thead>
          <tbody>${list.map(i => {
            const mins = Math.round((expToDate(i.arrPlandTime) - expToDate(i.depPlandTime)) / 60000);
            const past = expToDate(i.depPlandTime) < now;
            const premium = /프리미엄/.test(i.gradeNm), night = /심야/.test(i.gradeNm);
            return `<tr style="border-bottom:1px solid var(--border);${past ? " opacity:.45;" : ""}">
              <td style="padding:8px; font-weight:800; font-size:17px;">${hm(i.depPlandTime)}</td>
              <td>${hm(i.arrPlandTime)}</td>
              <td>${mins > 0 ? durTxt(mins) : "-"}</td>
              <td><span class="line-tag" style="${premium ? "background:#7c3aed;color:#fff;" : night ? "background:#1e293b;color:#fff;" : ""}">${esc(i.gradeNm)}</span></td>
              <td style="text-align:right; padding-right:8px; white-space:nowrap;">${Number(i.charge).toLocaleString()}원</td>
            </tr>`;
          }).join("")}</tbody></table></div>` : `<p class="muted">조건에 맞는 버스가 없어요. 등급을 「모든 등급」으로 바꾸거나 「지금 이후 버스만」을 꺼 보세요.</p>`}`;
    }

    $("expChips").addEventListener("click", e => {
      const b = e.target.closest("[data-exp]"); if (!b) return;
      const [a, c] = b.dataset.exp.split("|"); $("expDep").value = a; $("expArr").value = c; expSearch();
    });
    expSetKind("exp");
    (() => { const d = new Date(); $("expDate").value = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; })();


    // 🛣 지금 달리는 고속버스 (ExpBusArrInfo) — 터미널코드 = 시간표 ID에서 "NAEK"를 뺀 3자리
    async function expLoadLive(pairs) {
      const codes = [...new Set(pairs.filter(([d, a]) => /^NAEK\d{3}$/.test(d) && /^NAEK\d{3}$/.test(a)).map(([d, a]) => `${d.slice(4)}|${a.slice(4)}`))];
      if (!codes.length) return;
      expState.live = { loading: true, items: [] };
      expRender();
      const items = [];
      for (const c of codes.slice(0, 6)) {
        const [d, a] = c.split("|");
        try { items.push(...await callTago("/1613000/ExpBusArrInfo", "GetExpBusArrPrdtInfo", { depTmnCd: d, arrTmnCd: a, numOfRows: 100, pageNo: 1 })); } catch {}
      }
      items.sort((x, y) => String(x.arrPrdtTm).localeCompare(String(y.arrPrdtTm)));
      expState.live = { loading: false, items, at: new Date() };
      expRender();
    }

    function expLiveHtml() {
      const L = expState.live;
      if (!L || expState.meta?.kind !== "exp") return "";
      if (L.loading) return `<div class="status-note" style="margin-bottom:10px;">🛣 지금 달리고 있는 버스를 확인하는 중...</div>`;
      if (!L.items.length) return `<div class="status-note" style="margin-bottom:10px;">🛣 지금 이 구간을 달리고 있는 고속버스는 없어요.</div>`;
      const rmn = t => String(t || "").replace(/^0?0시간\s*/, "").replace(/^0(\d)시간/, "$1시간").replace(/\s0(\d)분/, " $1분");
      return `<div class="card" style="margin:0 0 12px; border-left:5px solid var(--ok);">
        <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap;">
          <strong style="font-size:17px;">🛣 지금 달리고 있는 버스 ${L.items.length}대</strong>
          <button class="btn secondary small" onclick="expRefreshLive()">🔄 새로고침</button>
        </div>
        <div class="muted" style="font-size:12px;">${L.at.toLocaleTimeString("ko-KR")} 기준 · 국토교통부 고속버스 도착정보</div>
        ${L.items.map(i => {
          const done = /도착/.test(String(i.rmnTm)) || /도착/.test(String(i.curLocNm));
          return `<div class="list-item" style="padding:8px 10px; margin-top:6px;"><div style="flex:1;">
            <div><strong>${esc(i.depTm)} 출발</strong> <span class="muted">${esc(i.depTmnNm)} → ${esc(i.arrTmnNm)}</span>
              <span class="line-tag">${esc(i.busGrdNm || "")}</span> <span class="muted" style="font-size:12px;">${esc(i.corpNm || "")}</span></div>
            <div style="margin-top:3px;">${done ? "✅ 도착했어요" : `🚍 지금 <strong>${esc(i.curLocNm || "-")}</strong> 지나는 중`}</div>
          </div>
          <div style="text-align:right; white-space:nowrap;">
            ${done ? "" : `<div style="font-size:17px; font-weight:800; color:var(--primary);">${esc(rmn(i.rmnTm))} 후</div>`}
            <div class="muted" style="font-size:12px;">도착 예정 ${esc(String(i.arrPrdtTm || "").slice(11))}</div>
          </div></div>`;
        }).join("")}
      </div>`;
    }

    function expRefreshLive() {
      const m = expState.meta; if (!m || m.kind !== "exp") return;
      const byName = expState.data.exp.byName, pairs = [];
      byName.get(m.depN).forEach(d => byName.get(m.arrN).forEach(a => pairs.push([d, a])));
      expLoadLive(pairs);
    }


// =====================================================================
// 🧭 길찾기 2.0 — 거리 제한 없음 · 지하철 1호선 · 장거리(KTX/고속버스)
// index.html의 길찾기 함수들을 같은 이름으로 다시 정의해서 바꿔 끼워요.
// =====================================================================
const GJ_CENTER = { LATITUDE: 35.1595, LONGITUDE: 126.8526 };
const GJ_RADIUS_M = 22000;                // 이 안쪽이면 광주 시내 경로
const ACCESS_STEPS = [1000, 2000, 3000, 5000];
const TAXI_KMH = 28;                      // 시내 택시 평균 속도
const SUBWAY_NAMES = ["녹동", "소태", "학동·증심사입구", "남광주", "문화전당", "금남로4가", "금남로5가", "양동시장", "돌고개", "농성", "화정", "쌍촌", "운천", "상무", "김대중컨벤션센터", "공항", "송정공원", "광주송정", "도산", "평동"];
const HUBS = {
  train: { name: "광주송정역", re: /^광주송정역/, fallback: { lat: 35.1375, lng: 126.7915 }, id: "NAT031857" },
  bus: { name: "광주종합버스터미널(유·스퀘어)", re: /^광주종합버스터미널/, fallback: { lat: 35.1615, lng: 126.8803 }, code: "500" }
};
// 지역(ISO) → 열차 도시코드
const ISO_TO_TRAIN = { "KR-11": 11, "KR-50": 12, "KR-26": 21, "KR-27": 22, "KR-28": 23, "KR-29": 24, "KR-30": 25, "KR-31": 26, "KR-41": 31, "KR-42": 32, "KR-51": 32, "KR-43": 33, "KR-44": 34, "KR-45": 35, "KR-52": 35, "KR-46": 36, "KR-47": 37, "KR-48": 38, "KR-49": 39 };
const MAJOR_STATIONS = ["서울", "용산", "수서", "광명", "행신", "영등포", "부산", "동대구", "대구", "대전", "서대전", "오송", "천안아산", "익산", "전주", "정읍", "목포", "나주", "순천", "여수엑스포", "울산(통도사)", "포항", "신경주", "창원중앙", "마산", "진주", "강릉", "청주", "평택", "수원", "공주", "김천(구미)"];

const isSub = ln => !!(ln && ln.line && ln.line.isSubway);
const lineName = ln => isSub(ln) ? ln.line.LINE_NAME : `${ln.line.LINE_NAME}번`;
const taxiMin = d => (d * 1.35 / 1000) / TAXI_KMH * 60 + 3;
const inGwangju = p => distM(GJ_CENTER, llOf(p)) <= GJ_RADIUS_M;
const sleepMs = ms => new Promise(r => setTimeout(r, ms));
const hhmm = d => `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
const parseYmdHm = t => { const v = String(t); return new Date(+v.slice(0, 4), +v.slice(4, 6) - 1, +v.slice(6, 8), +v.slice(8, 10), +v.slice(10, 12)); };

function hubPoint(h) {
  const m = state.stations.filter(s => h.re.test(String(s.BUSSTOP_NAME)) && Number(s.LATITUDE));
  if (!m.length) return { ...h.fallback, name: h.name };
  return { lat: m.reduce((a, s) => a + +s.LATITUDE, 0) / m.length, lng: m.reduce((a, s) => a + +s.LONGITUDE, 0) / m.length, name: h.name };
}

// ---- 지하철 1호선 역 좌표: 시내버스 정류장 이름("○○역", "○○역1번출구")에서 계산 ----
function subwayStations() {
  const out = [];
  SUBWAY_NAMES.forEach((nm, k) => {
    const keys = nm.split("·");
    const re = new RegExp(`^(${keys.map(x => x.replace(/[()]/g, "")).join("|")})[^가-힣]*역`);
    const m = state.stations.filter(s => Number(s.LATITUDE) && (re.test(String(s.BUSSTOP_NAME)) || keys.some(x => String(s.BUSSTOP_NAME).startsWith(`${x}역`))));
    let p = null;
    if (m.length) {
      const c0 = m[0], near = m.filter(s => distM(c0, s) < 700);
      p = { LATITUDE: near.reduce((a, s) => a + +s.LATITUDE, 0) / near.length, LONGITUDE: near.reduce((a, s) => a + +s.LONGITUDE, 0) / near.length };
    }
    out.push({ BUSSTOP_ID: `SUB${k}`, BUSSTOP_NAME: `${nm}역`, isSubway: true, ...(p || {}) });
  });
  // 좌표를 못 찾은 역은 앞뒤 역의 중간으로
  out.forEach((s, k) => {
    if (s.LATITUDE) return;
    const a = out.slice(0, k).reverse().find(x => x.LATITUDE), b = out.slice(k + 1).find(x => x.LATITUDE);
    if (a && b) { s.LATITUDE = (a.LATITUDE + b.LATITUDE) / 2; s.LONGITUDE = (a.LONGITUDE + b.LONGITUDE) / 2; }
    else if (a || b) { s.LATITUDE = (a || b).LATITUDE; s.LONGITUDE = (a || b).LONGITUDE; }
  });
  return out.filter(s => s.LATITUDE);
}

function planBuildNetwork() {
  const bus = state.stations.filter(s => Number(s.LATITUDE) && Number(s.LONGITUDE));
  const subs = subwayStations();
  const stops = [...bus, ...subs];
  const idx = new Map(stops.map((s, i) => [String(s.BUSSTOP_ID), i]));
  const CELL = 0.004, grid = new Map();
  stops.forEach((s, i) => { const k = `${Math.floor(+s.LATITUDE / CELL)}:${Math.floor(+s.LONGITUDE / CELL)}`; if (!grid.has(k)) grid.set(k, []); grid.get(k).push(i); });
  const near = (p, maxD) => {
    const out = [], cy = Math.floor(p.LATITUDE / CELL), cx = Math.floor(p.LONGITUDE / CELL), r = Math.ceil(maxD / 350) + 1;
    for (let y = cy - r; y <= cy + r; y++) for (let x = cx - r; x <= cx + r; x++) {
      (grid.get(`${y}:${x}`) || []).forEach(i => { const d = distM(p, stops[i]); if (d <= maxD) out.push({ i, d }); });
    }
    return out;
  };
  // 환승 도보: 정류장 ↔ 정류장 300m, 지하철역 ↔ 정류장 350m (+계단 80m)
  const xfer = stops.map(s => near(s, s.isSubway ? 350 : XFER_MAX_M)
    .map(o => (s.isSubway || stops[o.i].isSubway) ? { i: o.i, d: o.d + 80 } : o));
  const lines = [];
  for (const l of state.lines) {
    const raw0 = state.lineStationsCache[String(l.LINE_ID)] || [];
    const ids = [];
    raw0.forEach(st => { const si = idx.get(String(st.BUSSTOP_ID)); if (si !== undefined) ids.push({ si, st }); });
    if (ids.length < 2) continue;
    const cum = [0];
    for (let k = 1; k < ids.length; k++) cum.push(cum[k - 1] + Math.max(0.8, distM(stops[ids[k - 1].si], stops[ids[k].si]) / BUS_MPM + DWELL_MIN));
    const iv = Number(l.RUN_INTERVAL);
    lines.push({ line: l, seq: ids.map(o => o.si), raw: ids.map(o => o.st), cum, wait: iv > 0 ? Math.min(15, Math.max(2, iv / 2)) : 7 });
  }
  // 지하철 1호선 (양방향) — 표정속도 약 35km/h, 배차 약 8분
  if (subs.length >= 2) {
    const mk = (arr, dirName, id) => {
      const cum = [0];
      for (let k = 1; k < arr.length; k++) cum.push(cum[k - 1] + Math.max(1.5, distM(arr[k - 1], arr[k]) / 580 + 0.5));
      lines.push({ line: { LINE_ID: id, LINE_NAME: "지하철 1호선", isSubway: true, RUN_INTERVAL: 8, dirName }, seq: arr.map(s => idx.get(s.BUSSTOP_ID)), raw: arr, cum, wait: 4 });
    };
    mk(subs, `${subs[subs.length - 1].BUSSTOP_NAME.replace(/역$/, "")} 방면`, "SUBWAY1_A");
    mk([...subs].reverse(), `${subs[0].BUSSTOP_NAME.replace(/역$/, "")} 방면`, "SUBWAY1_B");
  }
  return { stops, idx, near, xfer, lines };
}

// planRaptor — 출발/도착 정류장 탐색 반경을 planState.accessM 으로 바꿀 수 있게
function planRaptor(net, origin, dest, walkW, xferPen, maxRounds = 3, banLines = new Set()) {
  const R = planState.accessM || ACCESS_MAX_M;
  const N = net.stops.length;
  const access = net.near(llOf(origin), R);
  const egress = new Map(net.near(llOf(dest), R).map(o => [o.i, o.d]));
  const labels = [], best = new Float64Array(N).fill(Infinity), bestRound = new Int8Array(N).fill(-1);
  const L0 = new Map();
  access.forEach(({ i, d }) => { const c = walkMin(d) * walkW; L0.set(i, { c, p: { type: "access", d } }); if (c < best[i]) { best[i] = c; bestRound[i] = 0; } });
  labels.push(L0);
  const journeys = [];
  let bestTotal = Infinity;
  for (let k = 1; k <= maxRounds; k++) {
    const prevBest = Float64Array.from(best), prevRound = Int8Array.from(bestRound);
    const Lk = new Map(), pen = k > 1 ? xferPen : 0;
    for (let li = 0; li < net.lines.length; li++) {
      const ln = net.lines[li];
      if (banLines.has(String(ln.line.LINE_ID))) continue;
      let boardVal = Infinity, boardPos = -1;
      for (let q = 0; q < ln.seq.length; q++) {
        const s = ln.seq[q];
        if (boardPos >= 0) {
          const c = boardVal + ln.cum[q];
          if (c < best[s] && c < bestTotal) { best[s] = c; bestRound[s] = k; Lk.set(s, { c, p: { type: "bus", li, from: boardPos, to: q, fromStop: ln.seq[boardPos], fromRound: prevRound[ln.seq[boardPos]] } }); }
        }
        if (prevRound[s] >= 0 && prevRound[s] < k) {
          const v = prevBest[s] + ln.wait + pen - ln.cum[q];
          if (v < boardVal) { boardVal = v; boardPos = q; }
        }
      }
    }
    [...Lk.entries()].filter(([, v]) => v.p.type === "bus").forEach(([s, v]) => {
      net.xfer[s].forEach(({ i, d }) => {
        if (i === s) return;
        const c = v.c + walkMin(d) * walkW;
        if (c < best[i] && c < bestTotal) { best[i] = c; bestRound[i] = k; Lk.set(i, { c, p: { type: "walk", from: s, d } }); }
      });
    });
    labels.push(Lk);
    if (!Lk.size) break;
    let bk = null;
    for (const [s, v] of Lk) {
      if (v.p.type !== "bus" || !egress.has(s)) continue;
      const tot = v.c + walkMin(egress.get(s)) * walkW;
      if (!bk || tot < bk.tot) bk = { s, tot };
    }
    if (bk && bk.tot < bestTotal) { bestTotal = bk.tot; journeys.push(planReconstruct(net, labels, k, bk.s, egress.get(bk.s))); }
  }
  return journeys.filter(Boolean);
}

// 시내 구간 경로 찾기 (반경을 넓혀 가며). 결과: { list, accessM }
function localRoutes(from, to) {
  const net = planState.net;
  for (const R of ACCESS_STEPS) {
    planState.accessM = R;
    const cands = [];
    cands.push(...planRaptor(net, from, to, 1.0, 2));
    cands.push(...planRaptor(net, from, to, 4.0, 3));
    cands.push(...planRaptor(net, from, to, 1.5, 12));
    if (cands.length) {
      const f0 = [...cands].sort((a, b) => a.total - b.total)[0];
      const fb = f0.legs.find(l => l.type === "bus");
      if (fb) cands.push(...planRaptor(net, from, to, 1.0, 2, 3, new Set([String(fb.ln.line.LINE_ID)])));
      const uniq = new Map();
      cands.forEach(j => { if (!uniq.has(j.sig) || uniq.get(j.sig).total > j.total) uniq.set(j.sig, j); });
      planState.accessM = null;
      return { list: [...uniq.values()], accessM: R };
    }
  }
  planState.accessM = null;
  return { list: [], accessM: null };
}

function taxiJourney(d) {
  return { taxiOnly: true, legs: [], walk: 0, ride: taxiMin(d), wait: 0, transfers: 0, buses: 0, total: taxiMin(d), road: d * 1.35 };
}

async function findShortestRoute() {
  const out = $("shortestResult");
  if (!planState.start || !planState.end) { out.innerHTML = `<p class="error">지도에서 ${!planState.start ? "🟢 출발지" : "🔴 도착지"}를 먼저 눌러 주세요.</p>`; return; }
  const straight = distM(llOf(planState.start), llOf(planState.end));
  if (straight < 80) { out.innerHTML = `<p style="color:var(--warn);">출발지와 도착지가 너무 가까워요. 걸어서 가세요 🚶</p>`; return; }
  $("shortestBtn").disabled = true;
  try {
    let failed = 0;
    ({ failed } = await ensureAllLineStopsLoaded());
    out.innerHTML = `<p class="muted">가장 좋은 경로를 계산하는 중이에요...</p>`;
    await sleepMs(20);
    if (!planState.net || !planState.net.lines.some(isSub)) planState.net = planBuildNetwork();
    const warn = !failed ? "" : state.lineStopsQuota
      ? `<div class="status-note err">오늘 공공데이터포털 <strong>일일 호출 한도</strong>를 다 써서 ${failed}개 노선 정보를 불러오지 못했어요. 한도는 <strong>매일 밤 12시</strong>에 다시 채워져요.</div>`
      : `<div class="status-note err">${failed}개 노선 정보를 불러오지 못해 일부 경로가 빠졌을 수 있어요. 잠시 후 다시 「경로 찾기」를 눌러 주세요.</div>`;
    const sIn = inGwangju(planState.start), eIn = inGwangju(planState.end);
    if (sIn && eIn) return planRenderLocal(warn, straight);
    if (!sIn && !eIn) {
      planState.results = [taxiJourney(straight)];
      out.innerHTML = warn + `<div class="status-note err">출발지와 도착지가 모두 광주 밖이에요. 이 사이트는 <strong>광주에서 출발하거나 광주로 도착하는</strong> 장거리 경로를 찾아 드려요.</div>` + planCardHtml(planState.results[0], 0, ["🚗 자동차"]);
      return;
    }
    return await planRenderIntercity(warn, sIn);
  } finally { $("shortestBtn").disabled = false; }
}

function planRenderLocal(warn, straight) {
  const out = $("shortestResult");
  const { list: all, accessM } = localRoutes(planState.start, planState.end);
  const walkOnly = { walkOnly: true, walk: walkM(straight), total: walkMin(straight), transfers: 0, buses: 0, ride: 0, wait: 0, legs: [] };
  const taxi = taxiJourney(straight);
  if (!all.length) {
    planState.results = straight < 3000 ? [walkOnly, taxi] : [taxi, walkOnly];
    out.innerHTML = warn + `<div class="status-note err">5km 안에서 이용할 수 있는 버스·지하철 경로를 찾지 못했어요. 걷거나 택시를 이용해 주세요.</div>` +
      planState.results.map((j, i) => planCardHtml(j, i, [j.taxiOnly ? "🚕 택시" : "🚶 걸어가기"])).join("");
    planState.scrollOnShow = false; planShowOnMap(0);
    return;
  }
  const fastest = [...all].sort((a, b) => a.total - b.total)[0];
  const leastWalk = [...all].sort((a, b) => a.walk - b.walk || a.total - b.total)[0];
  const fewestX = [...all].sort((a, b) => a.transfers - b.transfers || a.total - b.total)[0];
  const withSub = all.filter(j => j.legs.some(l => l.type === "bus" && isSub(l.ln))).sort((a, b) => a.total - b.total)[0];
  let list = all.filter(j => j === leastWalk || j === fewestX || j === withSub || j.total <= fastest.total * 1.8 + 10)
    .sort((a, b) => (b === fastest) - (a === fastest) || (b === leastWalk) - (a === leastWalk) || a.total - b.total).slice(0, 5);
  if (withSub && !list.includes(withSub)) list.push(withSub);
  if (straight < 1500 && walkOnly.total <= fastest.total + 5) list.push(walkOnly);
  if (straight > 2500) list.push(taxi);
  planState.results = list;
  const far = accessM > 1000 ? `<div class="status-note">가까운 곳에 정류장이 없어서 <strong>${accessM / 1000}km</strong> 안의 정류장·지하철역까지 넓혀서 찾았어요.</div>` : "";
  $("shortestResult").innerHTML = warn + far + `
    <div class="muted" style="font-size:13px; margin-bottom:6px;">🟢 ${esc(planState.start.name)} → 🔴 ${esc(planState.end.name)} · 직선거리 ${fmtM(straight)}</div>` +
    list.map((j, i) => {
      const tags = [];
      if (j === fastest) tags.push("⏱ 가장 빠른 길");
      if (j === leastWalk) tags.push("🚶 걷기 가장 적은 길");
      if (j === fewestX && j.transfers < fastest.transfers) tags.push("🔁 환승 가장 적은 길");
      if (j === withSub) tags.push("🚇 지하철 포함");
      if (j.walkOnly) tags.push("🚶 걸어가기");
      if (j.taxiOnly) tags.push("🚕 택시");
      return planCardHtml(j, i, tags);
    }).join("") +
    `<p class="muted" style="font-size:12px;">* 시간은 거리·배차간격으로 계산한 예상값이에요 (도보 분속 ${WALK_MPM}m, 버스 평균 시속 약 20km, 지하철 약 35km, 기다리는 시간 = 배차간격의 절반). 첫 버스는 실시간 도착 정보도 함께 보여 드려요.</p>`;
  planState.scrollOnShow = false;
  planShowOnMap(0);
  list.forEach((j, i) => planLoadRealtime(j, i));
}

// ---------- 장거리: 광주 ↔ 다른 도시 (KTX·고속버스) ----------
async function reverseGeocode(p) {
  try {
    const r = await fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&accept-language=ko&lat=${p.lat}&lon=${p.lng}`);
    const j = await r.json();
    return j.address || {};
  } catch { return {}; }
}
async function geocode(q) {
  try {
    const r = await fetch(`https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&accept-language=ko&countrycodes=kr&q=${encodeURIComponent(q)}`);
    const j = await r.json();
    return j[0] ? { lat: +j[0].lat, lng: +j[0].lon } : null;
  } catch { return null; }
}
const shortCity = a => String(a.city || a.county || a.town || a.province || a.state || "").replace(/(특별자치시|특별자치도|특별시|광역시|시|군|도)$/, "");

async function planRenderIntercity(warn, startInGJ) {
  const out = $("shortestResult");
  const other = startInGJ ? planState.end : planState.start;
  out.innerHTML = `<p class="muted">광주 밖 지역이에요. KTX·고속버스 경로를 찾는 중이에요... (10~20초)</p>`;
  const addr = await reverseGeocode(other);
  const city = shortCity(addr), iso = addr["ISO3166-2-lvl4"];
  const cityLabel = [addr.city || addr.county || addr.province, addr.borough || addr.suburb].filter(Boolean).join(" ") || "도착 지역";
  // 광주 밖 지점에 붙은 "○○ 근처"(광주 정류장 이름)는 지역 이름으로 바꾸기
  if (/^지도에서 고른 곳/.test(other.name || "")) {
    other.name = `${cityLabel}의 고른 곳`;
    $(startInGJ ? "planEndText" : "planStartText").value = other.name;
  }
  const now = new Date(), day = ymd(now);
  const options = [];

  // 1) KTX/열차
  const trainCity = ISO_TO_TRAIN[iso];
  if (trainCity && trainCity !== 24) {
    try {
      let sts = await callTago(TRAIN_PATH, "GetCtyAcctoTrainSttnList", { cityCode: trainCity, numOfRows: 300, pageNo: 1 });
      const hint = [addr.borough, addr.suburb, addr.city, addr.county, addr.town].filter(Boolean).map(x => String(x).replace(/(구|동|시|군|읍|면)$/, ""));
      const rank = s => (hint.some(h => h && String(s.nodename).startsWith(h)) ? 0 : 1) * 100 + (MAJOR_STATIONS.indexOf(s.nodename) >= 0 ? MAJOR_STATIONS.indexOf(s.nodename) : 99);
      sts = sts.sort((a, b) => rank(a) - rank(b)).slice(0, 5);
      for (const s of sts) {
        const [dep, arr] = startInGJ ? [HUBS.train.id, s.nodeid] : [s.nodeid, HUBS.train.id];
        try {
          const items = await callTago(TRAIN_PATH, "GetStrtpntAlocFndTrainInfo", { depPlaceId: dep, arrPlaceId: arr, depPlandTime: day, numOfRows: 200, pageNo: 1 });
          if (items.length) options.push({ kind: "train", station: s.nodename, items: items.map(t => ({ dep: parseYmdHm(t.depplandtime), arr: parseYmdHm(t.arrplandtime), name: `${t.traingradename} ${Number(t.trainno)}`, fare: Number(t.adultcharge) || 0, from: t.depplacename, to: t.arrplacename })) });
        } catch {}
      }
    } catch {}
  }
  // 2) 고속버스 (유·스퀘어)
  if (city) {
    try {
      const tm = await callTago("/1613000/ExpBusArrInfo", "GetExpBusTmnList", { tmnNm: city, numOfRows: 50, pageNo: 1 });
      for (const t of tm.slice(0, 5)) {
        const [dep, arr] = startInGJ ? [HUBS.bus.code, t.tmnCd] : [t.tmnCd, HUBS.bus.code];
        try {
          const items = await callTago("/1613000/ExpBusInfo", "GetStrtpntAlocFndExpbusInfo", { depTerminalId: `NAEK${dep}`, arrTerminalId: `NAEK${arr}`, depPlandTime: day, numOfRows: 300, pageNo: 1 });
          if (items.length) options.push({ kind: "bus", station: t.tmnNm, items: items.map(b => ({ dep: parseYmdHm(b.depPlandTime), arr: parseYmdHm(b.arrPlandTime), name: `${b.gradeNm} 고속버스`, fare: Number(b.charge) || 0, from: b.depPlaceNm, to: b.arrPlaceNm })) });
        } catch {}
      }
    } catch {}
  }

  // 3) 광주 쪽 시내 구간 + 현지 구간(택시/도보 추정) 붙이기
  const cards = [];
  for (const kind of ["train", "bus"]) {
    const hub = hubPoint(HUBS[kind]);
    const loc = startInGJ ? localRoutes(planState.start, hub) : localRoutes(hub, planState.end);
    const gjDirect = distM(llOf(startInGJ ? planState.start : planState.end), llOf(hub));
    let gj = loc.list.sort((a, b) => a.total - b.total)[0];
    if (!gj || gj.total > taxiMin(gjDirect) + 25) gj = gj || null;
    const gjMin = gj ? gj.total : taxiMin(gjDirect);
    for (const o of options.filter(x => x.kind === kind)) {
      let far = null;
      if (cards.length < 6) { far = await geocode(`${o.station}${kind === "train" ? "역" : " 터미널"} ${addr.city || addr.province || ""}`); await sleepMs(1100); }
      const farD = far ? distM(llOf(far), llOf(other)) : null;
      const farMin = farD == null ? 20 : farD < 900 ? walkMin(farD) : taxiMin(farD);
      // 광주 출발: 지금 + 시내구간 + 여유 10분 이후 첫 편 / 광주 도착: 현지구간 이후 첫 편
      const ready = new Date(now.getTime() + ((startInGJ ? gjMin : farMin) + 10) * 60000);
      const pick = o.items.filter(t => t.dep >= ready).sort((a, b) => a.dep - b.dep)[0];
      if (!pick) { cards.push({ none: true, o, kind }); continue; }
      const arriveAll = new Date(pick.arr.getTime() + (startInGJ ? farMin : gjMin) * 60000);
      cards.push({ kind, o, pick, gj, gjMin, hub, far, farD, farMin, arriveAll, total: (arriveAll - now) / 60000 });
    }
  }
  const ok = cards.filter(c => !c.none).sort((a, b) => a.arriveAll - b.arriveAll);
  // 같은 종류·같은 역은 하나만
  const seen = new Set(), list = ok.filter(c => { const k = c.kind + c.o.station; if (seen.has(k)) return false; seen.add(k); return true; }).slice(0, 4);
  planState.results = list.map(c => {
    const j = c.gj || taxiJourney(distM(llOf(startInGJ ? planState.start : planState.end), llOf(c.hub)));
    return { ...j, hub: c.hub, hubSide: startInGJ ? "end" : "start" };
  });
  if (!list.length) {
    const none = cards.filter(c => c.none).map(c => `${c.kind === "train" ? "🚄" : "🚍"} ${esc(c.o.station)}`).join(", ");
    out.innerHTML = warn + `<div class="status-note err">${esc(cityLabel)}까지 오늘 탈 수 있는 KTX·고속버스를 찾지 못했어요.${none ? `<br>오늘 남은 편이 없는 노선: ${none} — 내일 첫차는 「🚆 기차 시간표」·「🚍 고속·시외버스」 탭에서 확인하세요.` : ""}</div>` +
      (planState.results = [taxiJourney(distM(llOf(planState.start), llOf(planState.end)))], planCardHtml(planState.results[0], 0, ["🚗 자동차"]));
    return;
  }
  const fastest = list[0], cheapest = [...list].sort((a, b) => a.pick.fare - b.pick.fare)[0];
  out.innerHTML = warn + `<div class="muted" style="font-size:13px; margin-bottom:6px;">🟢 ${esc(planState.start.name)} → 🔴 ${esc(planState.end.name)} (${esc(cityLabel)}) · 직선거리 ${fmtM(distM(llOf(planState.start), llOf(planState.end)))}</div>` +
    list.map((c, i) => planIntercityCard(c, i, startInGJ, [c === fastest ? "⏱ 가장 빨리 도착" : "", c === cheapest && list.length > 1 ? "💰 가장 저렴" : ""].filter(Boolean))).join("") +
    `<p class="muted" style="font-size:12px;">* 열차·고속버스는 오늘 시간표 기준이에요. 광주 시내 구간은 버스·지하철 예상 시간이고, 다른 도시 안의 이동은 택시(또는 도보) 예상 시간이에요. 좌석은 코레일·SRT·고속버스 예매 앱에서 꼭 확인하세요.</p>`;
  planState.scrollOnShow = false;
  planShowOnMap(0);
}

function planIntercityCard(c, i, startInGJ, tags) {
  const icon = c.kind === "train" ? "🚄" : "🚍";
  const hubName = c.hub.name, farName = `${c.o.station}${c.kind === "train" ? "역" : " 터미널"}`;
  const gjPart = c.gj
    ? `${c.gj.legs.filter(l => l.type === "bus").map(l => lineName(l.ln)).join(" → ") || "도보"} · 약 ${fmtMin(c.gj.total)}`
    : `택시 약 ${fmtMin(c.gjMin)}`;
  const farPart = c.farD == null ? "현지 교통 이용 (약 20분 예상)" : c.farD < 900 ? `걸어서 약 ${fmtMin(c.farMin)} (${fmtM(walkM(c.farD))})` : `택시 약 ${fmtMin(c.farMin)} (도로 약 ${(c.farD * 1.35 / 1000).toFixed(1)}km)`;
  let n = 1;
  const step = (ic, html) => `<div style="display:flex; gap:10px; padding:8px 0; border-top:1px dashed var(--border);"><div style="font-size:18px; width:26px; text-align:center;">${ic}</div><div style="flex:1;"><span class="muted" style="font-size:12px;">${n++}단계</span><br>${html}</div></div>`;
  const local = step("🚌", `<strong>${startInGJ ? `${esc(planState.start.name)} → ${esc(hubName)}` : `${esc(hubName)} → ${esc(planState.end.name)}`}</strong><br><span class="muted">${esc(gjPart)}</span>
      ${c.gj ? `<br><button class="btn secondary small" style="margin-top:4px;" onclick="planShowOnMap(${i}); planShowLocalDetail(${i})">시내 구간 자세히 보기</button><div data-ic-detail="${i}"></div>` : ""}`);
  const main = step(icon, `<strong>${hhmm(c.pick.dep)}</strong> ${esc(c.pick.from || (startInGJ ? hubName : farName))} 출발 → <strong>${hhmm(c.pick.arr)}</strong> ${esc(c.pick.to || (startInGJ ? farName : hubName))} 도착<br>
      <span class="line-tag">${esc(c.pick.name)}</span> <span class="muted">${durTxt(Math.round((c.pick.arr - c.pick.dep) / 60000))}${c.pick.fare ? ` · ${c.pick.fare.toLocaleString()}원` : ""}</span>
      ${(() => { const nx = c.o.items.filter(t => t.dep > c.pick.dep).sort((a, b) => a.dep - b.dep).slice(0, 3); return nx.length ? `<br><span class="muted" style="font-size:12px;">다음 편: ${nx.map(t => hhmm(t.dep)).join(", ")}</span>` : ""; })()}`);
  const farStep = step(c.farD != null && c.farD < 900 ? "🚶" : "🚕", `<strong>${startInGJ ? `${esc(farName)} → ${esc(planState.end.name)}` : `${esc(planState.start.name)} → ${esc(farName)}`}</strong><br><span class="muted">${esc(farPart)}</span>`);
  const steps = startInGJ ? local + main + farStep : farStep + main + local;
  return `<div class="card" data-plan-card="${i}" style="margin-top:10px; border-left:5px solid ${i === 0 ? "var(--ok)" : "var(--primary)"};">
    <div style="display:flex; justify-content:space-between; align-items:baseline; gap:8px; flex-wrap:wrap;">
      <div><span style="font-size:24px; font-weight:800;">${hhmm(c.arriveAll)} 도착</span> <span class="muted">(약 ${durTxt(Math.round(c.total))} 후)</span></div>
      <div>${tags.map(t => `<span class="line-tag" style="margin-left:4px;">${t}</span>`).join("")}</div>
    </div>
    <div style="margin:4px 0 8px;"><span class="line-tag" style="background:var(--primary); color:#fff;">${icon} ${c.kind === "train" ? "열차" : "고속버스"} · ${esc(farName)}</span> <span class="muted" style="font-size:13px;">${hhmm(c.pick.dep)} 출발${c.pick.fare ? ` · ${c.pick.fare.toLocaleString()}원` : ""}</span></div>
    <details ${i === 0 ? "open" : ""}><summary style="cursor:pointer; font-weight:700;">자세한 경로 보기</summary>${steps}</details>
  </div>`;
}

function planShowLocalDetail(i) {
  const box = document.querySelector(`[data-ic-detail="${i}"]`);
  const j = planState.results[i];
  if (!box || !j) return;
  if (box.innerHTML) { box.innerHTML = ""; return; }
  const saved = { start: planState.start, end: planState.end };
  if (j.hub) planState[j.hubSide] = { lat: j.hub.lat, lng: j.hub.lng, name: j.hub.name };
  box.innerHTML = planCardHtml(j, `ic${i}`, []).replace(/<button class="btn secondary" style="margin-top:8px;" onclick="planShowOnMap\([^)]*\)">[^<]*<\/button>/, "");
  planState.start = saved.start; planState.end = saved.end;
}

// ---------- 카드·지도: 지하철·택시 표시 ----------
function planCardHtml(j, i, tags) {
  if (j.taxiOnly) {
    return `<div class="card" data-plan-card="${i}" style="margin-top:10px; border-left:5px solid #f59e0b;">
      <div style="display:flex; justify-content:space-between; align-items:baseline; gap:8px; flex-wrap:wrap;"><div style="font-size:24px; font-weight:800;">${fmtMin(j.total)}</div>
      <div>${tags.map(t => `<span class="line-tag" style="margin-left:4px;">${t}</span>`).join("")}</div></div>
      <div class="muted" style="font-size:13px;">도로 거리 약 ${(j.road / 1000).toFixed(1)}km 예상 · 교통 상황에 따라 달라져요</div>
      <button class="btn secondary" style="margin-top:8px;" onclick="planShowOnMap(${typeof i === "number" ? i : 0})">🗺 지도에 표시</button></div>`;
  }
  const busMin = j.legs.filter(l => l.type === "bus" && !isSub(l.ln)).reduce((a, l) => a + l.minutes, 0);
  const subMin = j.legs.filter(l => l.type === "bus" && isSub(l.ln)).reduce((a, l) => a + l.minutes, 0);
  const head = `
    <div style="display:flex; justify-content:space-between; align-items:baseline; gap:8px; flex-wrap:wrap;">
      <div style="font-size:24px; font-weight:800;">${fmtMin(j.total)}</div>
      <div>${tags.map(t => `<span class="line-tag" style="margin-left:4px;">${t}</span>`).join("")}</div>
    </div>
    <div class="muted" style="font-size:13px; margin:2px 0 8px;">
      🚶 걷기 ${fmtM(j.walk)} (${fmtMin(j.walk / WALK_MPM)})${busMin ? ` · 🚌 버스 ${fmtMin(busMin)}` : ""}${subMin ? ` · 🚇 지하철 ${fmtMin(subMin)}` : ""} · ⏳ 기다림 약 ${fmtMin(j.wait)} · 🔁 환승 ${j.transfers}번
    </div>
    ${j.walkOnly ? "" : `<div style="margin-bottom:8px;">${j.legs.filter(l => l.type === "bus").map(l => `<span class="line-tag" style="background:${isSub(l.ln) ? "#16a34a" : "var(--primary)"}; color:#fff;">${isSub(l.ln) ? "🚇 " : ""}${esc(lineName(l.ln))}</span>`).join(" → ")}</div>`}`;
  let steps = "", n = 1;
  const step = (icon, html) => `<div style="display:flex; gap:10px; padding:8px 0; border-top:1px dashed var(--border);"><div style="font-size:18px; width:26px; text-align:center;">${icon}</div><div style="flex:1;"><span class="muted" style="font-size:12px;">${n++}단계</span><br>${html}</div></div>`;
  const pname = s => s.isSubway ? `${esc(s.BUSSTOP_NAME)}(지하철)` : `${esc(s.BUSSTOP_NAME)} 정류장`;
  if (j.walkOnly) {
    steps = step("🚶", `<strong>${esc(planState.start.name)}</strong>에서 <strong>${esc(planState.end.name)}</strong>까지 걸어가기<br><span class="muted">약 ${fmtM(j.walk)} · ${fmtMin(j.total)}</span>`);
  } else {
    const firstBusIdx = j.legs.findIndex(x => x.type === "bus" && !isSub(x.ln));
    j.legs.forEach((l, k) => {
      if (l.type === "access") {
        if (l.d < 30) return;
        steps += step("🚶", `<strong>${esc(planState.start.name)}</strong> → <strong>${pname(l.stop)}</strong>까지 걷기<br><span class="muted">약 ${fmtM(walkM(l.d))} · ${fmtMin(walkMin(l.d))}</span>`);
      } else if (l.type === "bus" && isSub(l.ln)) {
        const s0 = l.stops[0], s1 = l.stops[l.stops.length - 1];
        steps += step("🚇", `<strong>${esc(s0.BUSSTOP_NAME)}</strong>에서 <strong style="color:#16a34a; font-size:17px;">지하철 1호선</strong> 타기 <span class="muted" style="font-size:12px;">(${esc(l.ln.line.dirName)})</span><br><span class="muted" style="font-size:13px;">배차 약 ${l.ln.line.RUN_INTERVAL}분 · 평균 ${fmtMin(l.wait)} 기다림</span>`);
        steps += step("🚆", `<strong>${l.stops.length - 1}개 역</strong> 이동 · 약 ${fmtMin(l.minutes)}
          <details style="margin-top:4px;"><summary class="muted" style="cursor:pointer; font-size:13px;">지나가는 역 보기</summary><div style="font-size:13px; margin-top:4px; line-height:1.8;">${l.stops.map(s => esc(s.BUSSTOP_NAME)).join(" → ")}</div></details>`);
        steps += step("🔔", `<strong>${esc(s1.BUSSTOP_NAME)}</strong>에서 내리기`);
      } else if (l.type === "bus") {
        const st0 = l.stops[0], st1 = l.stops[l.stops.length - 1];
        const info = state.stationById.get(String(st0.BUSSTOP_ID)) || st0;
        const dir = info.NEXT_BUSSTOP ? `${esc(info.NEXT_BUSSTOP)} 방면` : (l.stops[1] ? `다음 정류장: ${esc(l.stops[1].BUSSTOP_NAME)}` : "");
        steps += step("🚏", `<strong>${esc(st0.BUSSTOP_NAME)}</strong> 정류장에서 <strong style="color:var(--primary); font-size:17px;">${esc(l.ln.line.LINE_NAME)}번</strong> 타기
          <span class="muted" style="font-size:12px;">(${dir}${info.ARS_ID ? ` · 정류장 번호 ${esc(info.ARS_ID)}` : ""})</span><br>
          <span class="muted" style="font-size:13px;">배차 약 ${esc(l.ln.line.RUN_INTERVAL || "?")}분 · 평균 ${fmtMin(l.wait)} 기다림</span>
          ${firstBusIdx === k ? `<div data-plan-rt="${i}" style="font-size:13px; margin-top:2px;"></div>` : ""}`);
        const mid = l.stops.slice(1, -1);
        steps += step("🚌", `<strong>${l.stops.length - 1}개 정류장</strong> 이동 · 약 ${fmtMin(l.minutes)}
          ${mid.length ? `<details style="margin-top:4px;"><summary class="muted" style="cursor:pointer; font-size:13px;">지나가는 정류장 보기</summary>
            <div style="font-size:13px; margin-top:4px; line-height:1.8;">${l.stops.map((s, x) => `<span class="stop-pill"${x === 0 || x === l.stops.length - 1 ? ' style="font-weight:700;"' : ""}>${esc(s.BUSSTOP_NAME)}</span>`).join(" → ")}</div></details>` : ""}`);
        steps += step("🔔", `<strong>${esc(st1.BUSSTOP_NAME)}</strong> 정류장에서 내리기${mid.length >= 1 ? ` <span class="muted" style="font-size:12px;">(바로 전 정류장: ${esc(l.stops[l.stops.length - 2].BUSSTOP_NAME)})</span>` : ""}`);
      } else if (l.type === "xfer") {
        const same = l.from.BUSSTOP_NAME === l.to.BUSSTOP_NAME;
        steps += step("🔁", `환승: <strong>${pname(l.from)}</strong> → <strong>${pname(l.to)}</strong>으로 걷기${same ? " (길 건너편)" : ""}<br><span class="muted">약 ${fmtM(walkM(l.d))} · ${fmtMin(walkMin(l.d))}</span>`);
      } else if (l.type === "egress") {
        if (l.d < 30) { steps += step("🏁", `<strong>${esc(planState.end.name)}</strong> 도착!`); return; }
        steps += step("🏁", `<strong>${pname(l.stop)}</strong> → <strong>${esc(planState.end.name)}</strong>까지 걷기<br><span class="muted">약 ${fmtM(walkM(l.d))} · ${fmtMin(walkMin(l.d))}</span>`);
      }
    });
  }
  return `<div class="card" data-plan-card="${i}" style="margin-top:10px; border-left:5px solid ${i === 0 ? "var(--ok)" : "var(--primary)"};">
    ${head}
    <details ${i === 0 ? "open" : ""}><summary style="cursor:pointer; font-weight:700;">자세한 경로 보기</summary>${steps}</details>
    <button class="btn secondary" style="margin-top:8px;" onclick="planShowOnMap(${typeof i === "number" ? i : 0})">🗺 이 경로 지도에 표시</button>
  </div>`;
}

async function planLoadRealtime(j, i) {
  const bus = j.legs && j.legs.find(l => l.type === "bus" && !isSub(l.ln));
  const box = document.querySelector(`[data-plan-rt="${i}"]`);
  if (!bus || !box || state.usingMock) return;
  box.innerHTML = `<span class="muted">실시간 도착 정보 확인 중...</span>`;
  try {
    const list = bisList(await callBis("arriveInfo", { BUSSTOP_ID: bus.stops[0].BUSSTOP_ID }), "ARRIVE_LIST")
      .filter(a => String(a.LINE_ID) === String(bus.ln.line.LINE_ID) || String(a.LINE_NAME) === String(bus.ln.line.LINE_NAME))
      .sort((a, b) => Number(a.REMAIN_MIN) - Number(b.REMAIN_MIN));
    box.innerHTML = list.length
      ? `⏰ 실시간: <strong style="color:var(--ok);">${list.map(a => (String(a.ARRIVE_FLAG) === "1" || Number(a.REMAIN_MIN) <= 1) ? "곧 도착" : `${esc(a.REMAIN_MIN)}분 후`).slice(0, 2).join(", ")}</strong> <span class="muted">(${esc(list[0].REMAIN_STOP)}정류장 전)</span>`
      : `<span class="muted">⏰ 지금 이 정류장으로 오는 ${esc(bus.ln.line.LINE_NAME)}번 실시간 정보가 없어요.</span>`;
  } catch { box.innerHTML = ""; }
}

function planShowOnMap(i) {
  const j = planState.results[i];
  if (!j || !planEnsureMap()) return;
  const lay = planState.layer; lay.clearLayers();
  const pts = [];
  let S = [planState.start.lat, planState.start.lng], E = [planState.end.lat, planState.end.lng];
  if (j.hub) {
    const H = [j.hub.lat, j.hub.lng];
    if (j.hubSide === "end") E = H; else S = H;
    L.marker(H, { icon: L.divIcon({ className: "", html: `<div style="background:#7c3aed;color:#fff;padding:2px 6px;border-radius:8px;font-size:12px;font-weight:700;white-space:nowrap;">🚉 ${esc(j.hub.name)}</div>`, iconAnchor: [0, 22] }) }).addTo(lay);
  }
  const ll = s => stopLatLng(s);
  const walkLine = (a, b) => { if (a && b) { L.polyline([a, b], { color: "#6b7280", weight: 4, dashArray: "6 8" }).addTo(lay); pts.push(a, b); } };
  if (j.walkOnly) walkLine(S, E);
  if (j.taxiOnly) { L.polyline([S, E], { color: "#f59e0b", weight: 4, dashArray: "2 8" }).addTo(lay); pts.push(S, E); }
  const colors = ["#2563eb", "#f97316", "#9333ea"];
  let bi = 0;
  (j.legs || []).forEach(l => {
    if (l.type === "access") walkLine(S, ll(l.stop));
    else if (l.type === "egress") walkLine(ll(l.stop), E);
    else if (l.type === "xfer") walkLine(ll(l.from), ll(l.to));
    else if (l.type === "bus") {
      const sub = isSub(l.ln), c = sub ? "#16a34a" : colors[bi++ % colors.length], nm = lineName(l.ln);
      const path = l.stops.map(ll).filter(Boolean);
      L.polyline(path, { color: c, weight: sub ? 8 : 6, opacity: 0.85 }).addTo(lay).bindTooltip(nm, { sticky: true });
      path.forEach((p, x) => { if (x > 0 && x < path.length - 1) L.circleMarker(p, { radius: 3, color: c, fillColor: "#fff", fillOpacity: 1, weight: 2 }).addTo(lay); });
      const a = path[0], b = path[path.length - 1];
      if (a) L.marker(a, { icon: L.divIcon({ className: "", html: `<div style="background:${c};color:#fff;padding:2px 6px;border-radius:8px;font-size:12px;font-weight:700;white-space:nowrap;">${sub ? "🚇" : "🚏"} ${esc(nm)} 타기</div>`, iconAnchor: [0, 22] }) }).addTo(lay).bindPopup(`<strong>${esc(l.stops[0].BUSSTOP_NAME)}</strong><br>${esc(nm)} 타는 곳`);
      if (b) L.marker(b, { icon: L.divIcon({ className: "", html: `<div style="background:#111827;color:#fff;padding:2px 6px;border-radius:8px;font-size:12px;white-space:nowrap;">🔔 내리기</div>`, iconAnchor: [0, 22] }) }).addTo(lay).bindPopup(`<strong>${esc(l.stops[l.stops.length - 1].BUSSTOP_NAME)}</strong><br>${esc(nm)} 내리는 곳`);
      pts.push(...path);
    }
  });
  if (pts.length) planState.map.fitBounds(pts, { padding: [30, 30] });
  document.querySelectorAll("[data-plan-card]").forEach(c => c.style.boxShadow = c.dataset.planCard === String(i) ? "0 0 0 2px var(--primary)" : "");
  if (planState.scrollOnShow) $("planMap").scrollIntoView({ behavior: "smooth", block: "center" });
  planState.scrollOnShow = true;
}

// 안내 문구 업데이트
(() => {
  const note = document.querySelector("#tab-shortest .row .muted");
  if (note) note.textContent = "버스·지하철 1호선·도보를 모두 비교하고, 광주 밖이면 KTX·고속버스 경로도 찾아요. 거리 제한 없어요.";
})();
