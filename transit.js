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
    cands.push(...planRaptor(net, from, to, 1.0, 2, 4));
    cands.push(...planRaptor(net, from, to, 4.0, 3, 4));
    cands.push(...planRaptor(net, from, to, 1.5, 12, 3));
    if (cands.length) {
      const f0 = [...cands].sort((a, b) => a.total - b.total)[0];
      const fb = f0.legs.find(l => l.type === "bus");
      if (fb) cands.push(...planRaptor(net, from, to, 1.0, 2, 4, new Set([String(fb.ln.line.LINE_ID)])));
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

async function findShortestRouteTransit() {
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
    // 광주 시내버스가 닿는 곳(양쪽 5km 안에 정류장)이면 거리와 상관없이 먼저 시내 경로를 찾아요
    const net = planState.net;
    if (net.near(llOf(planState.start), 5000).length && net.near(llOf(planState.end), 5000).length) {
      const pre = localRoutes(planState.start, planState.end);
      if (pre.list.length || (sIn && eIn)) return planRenderLocal(warn, straight, pre);
    }
    if (sIn && eIn) return planRenderLocal(warn, straight);
    if (!sIn && !eIn) {
      planState.results = [taxiJourney(straight)];
      out.innerHTML = warn + `<div class="status-note err">출발지와 도착지가 모두 광주 밖이에요. 이 사이트는 <strong>광주에서 출발하거나 광주로 도착하는</strong> 장거리 경로를 찾아 드려요.</div>` + planCardHtml(planState.results[0], 0, ["🚗 자동차"]);
      return;
    }
    return await planRenderIntercity(warn, sIn);
  } finally { $("shortestBtn").disabled = false; }
}

function planRenderLocal(warn, straight, pre) {
  const out = $("shortestResult");
  const { list: all, accessM } = pre || localRoutes(planState.start, planState.end);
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
  if (typeof planHistorySave === "function") planHistorySave();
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
  const arrive = new Date(Date.now() + j.total * 60000);
  const head = `
    <div style="display:flex; justify-content:space-between; align-items:baseline; gap:8px; flex-wrap:wrap;">
      <div><span style="font-size:13px; color:var(--muted);">총 걸리는 시간</span> <span style="font-size:24px; font-weight:800;">${fmtMin(j.total)}</span>
        <span style="font-size:14px; font-weight:700; margin-left:6px;">· ${hhmm(arrive)} 도착 예정</span>
        <span class="line-tag" style="margin-left:6px; background:${j.transfers ? "#fef3c7" : "#dcfce7"}; color:#111;">${j.walkOnly ? "걸어가기" : j.transfers ? `🔁 환승 ${j.transfers}번` : "환승 없음"}</span></div>
      <div>${tags.map(t => `<span class="line-tag" style="margin-left:4px;">${t}</span>`).join("")}</div>
    </div>
    <div class="muted" style="font-size:13px; margin:2px 0 8px;">
      🚶 걷기 ${fmtM(j.walk)} (${fmtMin(j.walk / WALK_MPM)})${busMin ? ` · 🚌 버스 ${fmtMin(busMin)}` : ""}${subMin ? ` · 🚇 지하철 ${fmtMin(subMin)}` : ""} · ⏳ 기다림 약 ${fmtMin(j.wait)} · 🔁 환승 ${j.transfers}번
    </div>
    ${j.walkOnly ? "" : planTimelineHtml(j)}
    ${j.walkOnly ? "" : `<div style="margin-bottom:8px;">${j.legs.filter(l => l.type === "bus").map(l => `<span class="line-tag" style="background:${isSub(l.ln) ? "#16a34a" : "var(--primary)"}; color:#fff;">${isSub(l.ln) ? "🚇 " : ""}${esc(lineName(l.ln))}</span>`).join(" → ")}</div>`}`;
  let steps = "", n = 1;
  const step = (icon, html) => `<div style="display:flex; gap:10px; padding:8px 0; border-top:1px dashed var(--border);"><div style="font-size:18px; width:26px; text-align:center;">${icon}</div><div style="flex:1;"><span class="muted" style="font-size:12px;">${n++}단계</span><br>${html}</div></div>`;
  const pname = s => s.isSubway ? `${esc(s.BUSSTOP_NAME)}(지하철)` : `${esc(s.BUSSTOP_NAME)} 정류장`;
  if (j.walkOnly) {
    steps = step("🚶", `<strong>${esc(planState.start.name)}</strong>에서 <strong>${esc(planState.end.name)}</strong>까지 걸어가기<br><span class="muted">약 ${fmtM(j.walk)} · ${fmtMin(j.total)}</span>`);
  } else {
    const firstBusIdx = j.legs.findIndex(x => x.type === "bus" && !isSub(x.ln));
    j.legs.forEach((l, k) => {
      if (l.type === "bus" && k > 0 && j.legs[k - 1].type === "bus")
        steps += step("🔁", `<strong style="color:#b45309;">환승</strong>: 내린 곳에서 그대로 <strong>${esc(lineName(l.ln))}</strong>(으)로 갈아타기`);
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
        const nextBus = j.legs.slice(k + 1).find(x => x.type === "bus");
        steps += step("🔁", `<strong style="color:#b45309;">환승</strong>: <strong>${pname(l.from)}</strong> → <strong>${pname(l.to)}</strong>으로 걷기${same ? " (길 건너편)" : ""}${nextBus ? ` → <strong>${esc(lineName(nextBus.ln))}</strong> 갈아타기` : ""}<br><span class="muted">약 ${fmtM(walkM(l.d))} · ${fmtMin(walkMin(l.d))}</span>`);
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
      const sub = isSub(l.ln), c = typeof planLineColor === "function" ? planLineColor(l.ln) : (sub ? "#16a34a" : colors[bi++ % colors.length]), nm = lineName(l.ln);
      const path = l.stops.map(ll).filter(Boolean);
      L.polyline(path, { color: c, weight: sub ? 8 : 6, opacity: 0.85 }).addTo(lay).bindTooltip(nm, { sticky: true });
      path.forEach((p, x) => { if (x > 0 && x < path.length - 1) L.circleMarker(p, { radius: 3, color: c, fillColor: "#fff", fillOpacity: 1, weight: 2 }).addTo(lay); });
      const a = path[0], b = path[path.length - 1];
      if (a && !sub && typeof busSignIcon === "function") L.marker(a, { icon: busSignIcon(c, true), zIndexOffset: 300 }).addTo(lay);
      if (b && !sub && typeof busSignIcon === "function") L.marker(b, { icon: busSignIcon("#374151", false), zIndexOffset: 300 }).addTo(lay);
      if (a) L.marker(a, { icon: L.divIcon({ className: "", html: `<div style="background:${c};color:#fff;padding:2px 6px;border-radius:8px;font-size:12px;font-weight:700;white-space:nowrap;">${sub ? "🚇" : "🚏"} ${esc(nm)} 타기</div>`, iconAnchor: [-14, 36] }) }).addTo(lay).bindPopup(`<strong>${esc(l.stops[0].BUSSTOP_NAME)}</strong><br>${esc(nm)} 타는 곳`);
      if (b) L.marker(b, { icon: L.divIcon({ className: "", html: `<div style="background:#111827;color:#fff;padding:2px 6px;border-radius:8px;font-size:12px;white-space:nowrap;">🔔 내리기</div>`, iconAnchor: [-10, 30] }) }).addTo(lay).bindPopup(`<strong>${esc(l.stops[l.stops.length - 1].BUSSTOP_NAME)}</strong><br>${esc(nm)} 내리는 곳`);
      pts.push(...path);
    }
  });
  if (pts.length) planState.map.fitBounds(pts, { padding: [30, 30] });
  document.querySelectorAll("[data-plan-card]").forEach(c => { const on = c.dataset.planCard === String(i); if (c.classList.contains("nv-card")) c.classList.toggle("sel", on); else c.style.boxShadow = on ? "0 0 0 2px var(--primary)" : ""; });
  if (planState.scrollOnShow) $("planMap").scrollIntoView({ behavior: "smooth", block: "center" });
  planState.scrollOnShow = true;
}

// 안내 문구 업데이트
(() => {
  const note = document.querySelector("#tab-shortest .row .muted");
  if (note) note.textContent = "버스·지하철 1호선·도보를 모두 비교하고, 광주 밖이면 KTX·고속버스 경로도 찾아요. 거리 제한 없어요.";
})();


// =====================================================================
// 🧭 길찾기 3.0 — 노선 데이터 내장 · 환승 최대 3번 · 총 소요시간 막대
//                 · 노선 환승 검색 · 깔끔한 지도 · 주변 가게
// =====================================================================

// ---------- 총 걸리는 시간 막대 (걷기·기다림·버스·지하철·환승) ----------
function planTimelineHtml(j) {
  const segs = [];
  (j.legs || []).forEach(l => {
    if (l.type === "access" || l.type === "egress") { if (l.d >= 30) segs.push({ m: walkMin(l.d), c: "#9ca3af", t: "🚶 걷기" }); }
    else if (l.type === "xfer") segs.push({ m: walkMin(l.d), c: "#f59e0b", t: "🔁 환승 걷기" });
    else if (l.type === "bus") {
      segs.push({ m: l.wait, c: "#fde68a", t: "⏳ 기다림" });
      segs.push({ m: l.minutes, c: isSub(l.ln) ? "#16a34a" : "#2563eb", t: `${isSub(l.ln) ? "🚇" : "🚌"} ${lineName(l.ln)}` });
    }
  });
  const sum = segs.reduce((a, x) => a + x.m, 0) || 1;
  const bar = segs.map(x => `<div title="${esc(x.t)} 약 ${Math.max(1, Math.round(x.m))}분" style="flex:${Math.max(x.m, sum * 0.03)}; background:${x.c}; height:100%; display:flex; align-items:center; justify-content:center; color:#fff; font-size:11px; font-weight:700; overflow:hidden; white-space:nowrap;">${x.m >= sum * 0.12 ? Math.round(x.m) + "분" : ""}</div>`).join("");
  const xferWait = (j.legs || []).filter((l, k) => l.type === "bus" && k > 1).reduce((a, l) => a + l.wait, 0);
  const xferWalk = (j.legs || []).filter(l => l.type === "xfer").reduce((a, l) => a + walkMin(l.d), 0);
  return `<div style="display:flex; height:20px; border-radius:6px; overflow:hidden; margin:4px 0 4px; gap:2px;">${bar}</div>
    ${j.transfers ? `<div class="muted" style="font-size:12px; margin-bottom:6px;">환승에 드는 시간: 걷기 약 ${fmtMin(xferWalk)} + 갈아탈 차 기다리기 약 ${fmtMin(xferWait)}</div>` : ""}`;
}

// ---------- 노선별 정류장 데이터 내장(lines.json) → 공공데이터 하루 한도와 상관없이 길찾기 ----------
let LINE_BUNDLE = null;
async function loadLineBundle() {
  if (LINE_BUNDLE !== null) return LINE_BUNDLE;
  try { const r = await fetch("lines.json?v=1"); LINE_BUNDLE = r.ok ? await r.json() : false; } catch { LINE_BUNDLE = false; }
  return LINE_BUNDLE;
}
function applyLineBundle(b) {
  if (!b || !b.d || !state.stationById || !state.stationById.size) return 0;
  let n = 0;
  for (const [lid, ids] of Object.entries(b.d)) {
    const cur = state.lineStationsCache[lid];
    if (cur && cur.length) continue;
    const fl = (b.f && b.f[lid]) || {};
    state.lineStationsCache[lid] = ids.map((id, i) => {
      const s = state.stationById.get(String(id)) || {};
      return { SEQ: i + 1, BUSSTOP_ID: id, BUSSTOP_NAME: s.BUSSTOP_NAME || `정류장 ${id}`, ARS_ID: s.ARS_ID || "", RETURN_FLAG: fl[i] || 1 };
    });
    n++;
  }
  return n;
}

async function getLineStops(lid) {
  if (!state.lineStationsCache[lid] && !state.usingMock) applyLineBundle(await loadLineBundle());
  if (state.lineStationsCache[lid]) return state.lineStationsCache[lid];
  let stops;
  if (state.usingMock) stops = MOCK.lineStations[lid] || [];
  else {
    const root = await callBis("lineStationInfo", { LINE_ID: lid });
    stops = bisList(root, "BUSSTOP_LIST").sort((a, b) => Number(a.SEQ) - Number(b.SEQ));
  }
  state.lineStationsCache[lid] = stops;
  return stops;
}

async function ensureAllLineStopsLoaded() {
  if (!state.usingMock) {
    loadStopsFromStorage();
    applyLineBundle(await loadLineBundle());
  }
  const missing = state.lines.map(l => String(l.LINE_ID)).filter(lid => !(state.lineStationsCache[lid] || []).length);
  state.lineStopsQuota = false;
  if (!missing.length) return { failed: 0 };
  const bar = $("shortestProgress");
  bar.classList.remove("hidden");
  let done = 0, failed = 0, quota = false;
  const total = missing.length, queue = [...missing];
  const worker = async () => {
    while (queue.length && !quota) {
      const lid = queue.shift();
      let ok = false;
      for (let k = 0; k < 3 && !ok; k++) {
        try { delete state.lineStationsCache[lid]; await getLineStops(lid); ok = (state.lineStationsCache[lid] || []).length > 0 || state.usingMock; if (!ok) break; }
        catch (e) {
          const m = String(e.message || e);
          if (m.includes("오류 22") || m.includes("LIMITED_NUMBER")) { quota = true; break; }
          await sleepMs(m.includes("오류 23") ? 1200 * (k + 1) : 600);
        }
      }
      if (!ok) { failed++; state.lineStationsCache[lid] = state.lineStationsCache[lid] || []; }
      done++;
      bar.firstElementChild.style.width = `${Math.round((done / total) * 100)}%`;
      $("shortestResult").innerHTML = `<p class="muted">새로 생긴 노선 정보 불러오는 중... ${done}/${total}</p>`;
      await sleepMs(120);
    }
  };
  await Promise.all([worker(), worker()]);
  if (quota) failed += queue.length;
  bar.classList.add("hidden");
  if (!state.usingMock) saveStopsToStorage();
  state.lineStopsQuota = quota;
  // 내장 데이터에 없는 일부 노선(주로 마을버스)만 빠진 경우는 조용히 넘어가요
  const covered = state.lines.filter(l => (state.lineStationsCache[String(l.LINE_ID)] || []).length).length;
  return { failed: covered >= state.lines.length * 0.7 ? 0 : failed, partial: failed };
}

// ---------- 🔁 노선 환승 검색: A번 → B번 어디서 갈아타요? ----------
function xferLineOptions() {
  const net = planState.net;
  return (net ? net.lines : []).filter((ln, k, arr) => arr.findIndex(o => lineName(o) === lineName(ln)) === k).map(ln => lineName(ln));
}
async function xferSearch() {
  const out = $("xferResult");
  const qa = $("xferA").value.trim(), qb = $("xferB").value.trim();
  if (!qa || !qb) { out.innerHTML = `<p class="error">타는 버스와 갈아탈 버스를 모두 입력해 주세요. (예: 01, 518, 지하철 1호선)</p>`; return; }
  out.innerHTML = `<p class="muted">노선 정보를 준비하는 중이에요...</p>`;
  await ensureAllLineStopsLoaded();
  if (!planState.net || !planState.net.lines.some(isSub)) planState.net = planBuildNetwork();
  const net = planState.net;
  const norm = q => q.replace(/\s|번$/g, "").replace(/^지하철1호선$|^1호선$|^지하철$/, "지하철1호선");
  const find = q => net.lines.filter(ln => lineName(ln).replace(/\s|번$/g, "") === norm(q));
  const A = find(qa), B = find(qb);
  if (!A.length || !B.length) { out.innerHTML = `<p class="error">「${esc(!A.length ? qa : qb)}」 노선을 찾지 못했어요. 목록에서 골라 주세요.</p>`; return; }
  const res = new Map();
  A.forEach(la => la.seq.forEach((si, pa) => {
    net.xfer[si].forEach(({ i, d }) => {
      B.forEach(lb => {
        const pb = lb.seq.indexOf(i);
        if (pb < 0) return;
        const sa = net.stops[si], sb = net.stops[i];
        const key = `${sa.BUSSTOP_NAME}>${sb.BUSSTOP_NAME}`;
        if (!res.has(key) || res.get(key).d > d) res.set(key, { sa, sb, d: si === i ? 0 : d, la, lb, pa, pb });
      });
    });
    const pb = B.map(lb => lb.seq.indexOf(si)).find(x => x >= 0);
    if (pb !== undefined) { const sa = net.stops[si]; res.set(`${sa.BUSSTOP_NAME}>${sa.BUSSTOP_NAME}`, { sa, sb: sa, d: 0, la, lb: B[0], pa, pb }); }
  }));
  const list = [...res.values()].sort((a, b) => a.d - b.d || a.pa - b.pa);
  planState.xferList = list;
  if (!list.length) {
    out.innerHTML = `<div class="status-note err"><strong>${esc(lineName(A[0]))}</strong>과(와) <strong>${esc(lineName(B[0]))}</strong>은(는) 걸어서 갈아탈 수 있는 정류장(300m 이내)이 없어요. 위 「경로 찾기」로 다른 버스를 거쳐 가는 길을 찾아 보세요.</div>`;
    return;
  }
  out.innerHTML = `<div class="muted" style="font-size:13px; margin:6px 0;"><strong>${esc(lineName(A[0]))}</strong> → <strong>${esc(lineName(B[0]))}</strong> 갈아탈 수 있는 곳 ${list.length}곳 (가까운 순)</div>` +
    list.slice(0, 15).map((x, k) => `<div class="card" style="margin-top:6px; padding:10px;">
      <div style="font-weight:700;">${k + 1}. ${esc(x.sa.BUSSTOP_NAME)}${x.sb !== x.sa ? ` → ${esc(x.sb.BUSSTOP_NAME)}` : ""}</div>
      <div class="muted" style="font-size:13px;">${x.d < 15 ? "같은 정류장에서 바로 갈아타요" : `걸어서 약 ${fmtM(walkM(x.d))} · ${fmtMin(walkMin(x.d))}${x.sa.BUSSTOP_NAME === x.sb.BUSSTOP_NAME ? " (길 건너편)" : ""}`}
        ${x.sa.ARS_ID ? ` · 정류장 번호 ${esc(x.sa.ARS_ID)}` : ""}</div>
      <button class="btn secondary small" style="margin-top:4px;" onclick="xferShow(${k})">🗺 지도에서 보기</button>
      <button class="btn secondary small" style="margin-top:4px;" onclick="xferUseAsStart(${k})">🟢 여기를 출발지로</button>
    </div>`).join("");
}
function xferShow(k) {
  const x = planState.xferList && planState.xferList[k];
  if (!x || !planEnsureMap()) return;
  const lay = planState.layer; lay.clearLayers();
  const a = stopLatLng(x.sa), b = stopLatLng(x.sb);
  [[x.la, "#2563eb"], [x.lb, "#f97316"]].forEach(([ln, c]) => {
    const path = ln.seq.map(si => stopLatLng(planState.net.stops[si])).filter(Boolean);
    L.polyline(path, { color: c, weight: 5, opacity: 0.7 }).addTo(lay).bindTooltip(lineName(ln), { sticky: true });
  });
  if (a) L.marker(a, { icon: L.divIcon({ className: "", html: `<div style="background:#b45309;color:#fff;padding:2px 6px;border-radius:8px;font-size:12px;font-weight:700;white-space:nowrap;">🔁 ${esc(x.sa.BUSSTOP_NAME)}</div>`, iconAnchor: [0, 22] }) }).addTo(lay);
  if (b && x.sb !== x.sa) { L.polyline([a, b], { color: "#6b7280", weight: 4, dashArray: "6 8" }).addTo(lay); }
  planState.map.setView(a || b, 17);
  $("planMap").scrollIntoView({ behavior: "smooth", block: "center" });
}
function xferUseAsStart(k) {
  const x = planState.xferList && planState.xferList[k];
  if (!x) return;
  const p = stopLatLng(x.sa);
  planSetPoint("start", { lat: p[0], lng: p[1] }, `${x.sa.BUSSTOP_NAME} 정류장`);
  $("planMap").scrollIntoView({ behavior: "smooth", block: "center" });
}

// ---------- 🗺 깔끔한 지도 + 위성 + 주변 가게 ----------
// 브이월드(국토교통부) 정밀 지도: 키를 VWORLD_KEY 에 넣거나 지도 위 「🔑 정밀 지도」 버튼으로 입력
const VWORLD_KEY = "5732D765-07C7-4CB0-A35B-905028E5D6DC";
const vworldKey = () => { try { return VWORLD_KEY || localStorage.getItem("gjbis_vworld_key") || ""; } catch { return VWORLD_KEY; } };
const BASE_TILES = () => {
  const k = vworldKey(), t = {};
  if (k) {
    const vw = (layer, ext) => L.tileLayer(`https://api.vworld.kr/req/wmts/1.0.0/${k}/${layer}/{z}/{y}/{x}.${ext}`, { maxNativeZoom: 19, maxZoom: 21, minZoom: 6, attribution: '&copy; <a href="https://www.vworld.kr" target="_blank">브이월드(국토교통부)</a>' });
    t["🗺 정밀 지도"] = vw("Base", "png");
    t["🛰 위성 + 이름"] = L.layerGroup([vw("Satellite", "jpeg"), vw("Hybrid", "png")]);
    t["🌙 어두운 지도"] = vw("midnight", "png");
    t["🌫 회색 지도"] = vw("white", "png");
  }
  t["🗺 기본 지도"] = L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxNativeZoom: 19, maxZoom: 21, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' });
  if (!k) t["🛰 위성 사진"] = L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}", { maxNativeZoom: 19, maxZoom: 21, attribution: "Tiles &copy; Esri" });
  return t;
};
function vworldAskKey() {
  const cur = vworldKey();
  const v = prompt("브이월드에서 받은 인증키를 붙여 넣어 주세요.\n(지우고 확인을 누르면 기본 지도로 돌아가요)", cur);
  if (v === null) return;
  try { if (v.trim()) localStorage.setItem("gjbis_vworld_key", v.trim()); else localStorage.removeItem("gjbis_vworld_key"); localStorage.removeItem("gjbis_basemap2"); } catch {}
  location.reload();
}
function addBaseLayers(m) {
  const t = BASE_TILES(), names = Object.keys(t);
  let pick = names[0];
  try { const s = localStorage.getItem("gjbis_basemap2"); if (s && t[s]) pick = s; } catch {}
  t[pick].addTo(m);
  m.setMaxZoom(19); m._baseTiles = t; // 19보다 더 확대하면 바탕 지도 글씨가 늘어나서 흐려져요
  m.__layersCtl = L.control.layers(t, vwOverlays(), { position: "topright", collapsed: true }).addTo(m);
  addMapTools(m);
  m.on("baselayerchange", e => { try { localStorage.setItem("gjbis_basemap2", e.name); } catch {} });
  // 정밀 지도 키 버튼 / 키 오류 안내
  const kb = L.control({ position: "bottomleft" });
  kb.onAdd = () => {
    const d = L.DomUtil.create("button");
    d.style.cssText = "margin-bottom:4px;padding:4px 8px;border-radius:12px;border:none;background:#fff;box-shadow:0 1px 4px rgba(0,0,0,.35);font-size:12px;cursor:pointer;";
    d.innerHTML = "🗺 정밀 지도 켜기";
    L.DomEvent.on(d, "click", e => {
      L.DomEvent.stop(e);
      const want = "🗺 정밀 지도";
      if (!t[want]) { vworldAskKey(); return; }
      Object.entries(t).forEach(([nm, l]) => { if (nm !== want && m.hasLayer(l)) m.removeLayer(l); });
      if (!m.hasLayer(t[want])) t[want].addTo(m);
      try { localStorage.setItem("gjbis_basemap2", want); } catch {}
    });
    return d;
  };
  kb.addTo(m);
  if (vworldKey()) {
    let bad = 0, ok = 0, warned = false;
    const watch = lay => (lay.eachLayer ? lay.eachLayer(watch) : lay.on && (lay.on("tileerror", () => { bad++; check(); }), lay.on("tileload", () => ok++)));
    const check = () => {
      if (warned || bad < 6 || ok > bad) return;
      if (m.__kk || (window.GJ_KAKAO && window.kakao)) return; // 카카오 지도일 땐 브이월드를 일부러 안 불러와요
      warned = true;
      const box = L.control({ position: "topleft" });
      box.onAdd = () => { const d = L.DomUtil.create("div"); d.style.cssText = "background:#fff7ed;border:1px solid #f97316;border-radius:8px;padding:6px 8px;font-size:12px;max-width:230px;"; d.className = "gj-vw-warn"; d.innerHTML = "⚠️ 브이월드 지도를 불러오지 못했어요. 키가 맞는지, 브이월드에 <b>dbadmin78-ux.github.io</b> 주소를 등록했는지 확인해 주세요. 오른쪽 위 ▤에서 「기본 지도」로 바꿀 수 있어요."; return d; };
      box.addTo(m);
    };
    Object.values(t).forEach(watch);
  }
}

const POI_EPS = ["https://overpass.kumi.systems/api/interpreter", "https://overpass-api.de/api/interpreter", "https://maps.mail.ru/osm/tools/overpass/api/interpreter"];
const POI_CELL = 0.01;               // 약 1km 격자로 나눠서 받아 두기
const poiCache = new Map();          // 격자 → 장소 목록
const POI_CAT = {
  "amenity:restaurant": ["🍽", "음식점", "food"], "amenity:fast_food": ["🍔", "패스트푸드", "food"], "amenity:food_court": ["🍽", "푸드코트", "food"],
  "amenity:cafe": ["☕", "카페", "cafe"], "amenity:ice_cream": ["🍦", "아이스크림", "cafe"], "shop:bakery": ["🥐", "빵집", "cafe"],
  "amenity:bar": ["🍺", "술집", "bar"], "amenity:pub": ["🍺", "술집", "bar"],
  "shop:convenience": ["🏪", "편의점", "conv"], "shop:supermarket": ["🛒", "마트", "mart"], "shop:department_store": ["🏬", "백화점", "mart"], "shop:mall": ["🏬", "쇼핑몰", "mart"],
  "amenity:pharmacy": ["💊", "약국", "pharm"], "amenity:hospital": ["🏥", "병원", "hosp"], "amenity:clinic": ["🏥", "의원", "hosp"], "amenity:doctors": ["🏥", "의원", "hosp"], "amenity:dentist": ["🦷", "치과", "hosp"],
  "amenity:bank": ["🏦", "은행", "bank"], "amenity:atm": ["🏧", "ATM", "bank"], "amenity:post_office": ["📮", "우체국", "bank"],
  "amenity:fuel": ["⛽", "주유소", "gas"], "amenity:parking": ["🅿", "주차장", "park"], "amenity:cinema": ["🎬", "영화관", "etc"], "amenity:library": ["📚", "도서관", "etc"], "amenity:toilets": ["🚻", "화장실", "etc"],
  "tourism:hotel": ["🏨", "호텔", "hotel"], "tourism:motel": ["🛏", "모텔", "motel"], "tourism:guest_house": ["🛏", "숙소", "motel"], "tourism:attraction": ["📸", "명소", "etc"], "tourism:museum": ["🏛", "박물관", "etc"],
  "leisure:fitness_centre": ["🏋", "헬스장", "etc"], "leisure:park": ["🌳", "공원", "etc"],
  "shop:clothes": ["👕", "옷가게", "shop"], "shop:hairdresser": ["💇", "미용실", "hair"], "shop:beauty": ["💅", "뷰티·네일", "hair"], "shop:cosmetics": ["💄", "화장품", "shop"], "shop:mobile_phone": ["📱", "휴대폰", "shop"],
  "shop:optician": ["👓", "안경점", "shop"], "shop:books": ["📚", "서점", "shop"], "shop:florist": ["💐", "꽃집", "shop"], "shop:laundry": ["🧺", "세탁소", "shop"], "shop:dry_cleaning": ["🧺", "세탁소", "shop"],
  "shop:butcher": ["🥩", "정육점", "mart"], "shop:greengrocer": ["🥬", "과일·채소", "mart"], "shop:car_repair": ["🔧", "정비소", "etc"], "shop:electronics": ["🔌", "전자제품", "shop"]
};
const POI_GROUPS = { all: "전체", food: "🍽 음식점", cafe: "☕ 카페·빵", conv: "🏪 편의점", mart: "🛒 마트", gas: "⛽ 주유소", hotel: "🏨 호텔", motel: "🛏 모텔·숙박", hair: "💇 미용실", bank: "🏦 은행·ATM", pharm: "💊 약국", hosp: "🏥 병원·의원", er: "🚑 응급진료", bar: "🍺 술집", park: "🅿 주차장", shop: "🛍 기타 가게", etc: "📍 기타" };
const POI_COLOR = { food: "#dc2626", cafe: "#a16207", conv: "#0369a1", mart: "#7c3aed", gas: "#c2410c", hotel: "#0f766e", motel: "#be185d", hair: "#a21caf", bank: "#2563eb", pharm: "#15803d", hosp: "#be123c", er: "#dc2626", bar: "#b45309", park: "#1d4ed8", shop: "#6d28d9", etc: "#4b5563" };
// 🚑 응급실: 병·의원 위치 API에서 응급의료기관(dutyEmcls가 G099가 아닌 곳)만 골라요
const erCache = new Map();
async function erFetch(lat, lng) {
  const key = `${(lat / 0.05).toFixed(0)}:${(lng / 0.05).toFixed(0)}`;
  if (erCache.has(key)) return erCache.get(key);
  const p = (async () => {
    try {
      const t = await fetchApi("/B552657/HsptlAsembySearchService/getHsptlMdcncLcinfoInqire", { WGS84_LON: lng.toFixed(6), WGS84_LAT: lat.toFixed(6), pageNo: 1, numOfRows: 1000 });
      return medItems(t).filter(x => x.dutyEmcls && x.dutyEmcls !== "G099" && Number(x.latitude)).map(x => ({
        id: "er" + x.hpid, lat: Number(x.latitude), lng: Number(x.longitude), name: x.dutyName, ic: "🚑", grp: "er",
        cat: `응급진료 · ${x.dutyDivName || "병원"}${x.dutyEmcls === "G001" ? " · 권역응급의료센터" : ""}`,
        t: { phone: x.dutyTel1, "addr:full": x.dutyAddr }
      }));
    } catch { erCache.delete(key); return []; }
  })();
  erCache.set(key, p);
  return p;
}
const CUISINE = { korean: "한식", chinese: "중식", japanese: "일식", chicken: "치킨", pizza: "피자", burger: "버거", coffee_shop: "커피", noodle: "국수", sushi: "초밥", barbecue: "고기구이", western: "양식", italian: "이탈리안", ramen: "라멘", seafood: "해산물" };
function poiInfo(t) {
  for (const k of ["amenity", "shop", "tourism", "leisure"]) if (t[k]) {
    const c = POI_CAT[`${k}:${t[k]}`];
    if (c) return c;
    if (k === "shop") return ["🛍", "가게", "shop"];
  }
  return null;
}
async function osmPoiFetchCell(key) {
  if (poiCache.has(key)) return poiCache.get(key);
  const [y, x] = key.split(":").map(Number);
  const bb = `${(y * POI_CELL).toFixed(4)},${(x * POI_CELL).toFixed(4)},${((y + 1) * POI_CELL).toFixed(4)},${((x + 1) * POI_CELL).toFixed(4)}`;
  const q = `[out:json][timeout:25];(nwr["shop"](${bb});nwr["amenity"~"^(restaurant|fast_food|food_court|cafe|ice_cream|bar|pub|pharmacy|hospital|clinic|doctors|dentist|bank|atm|post_office|fuel|cinema|library|toilets)$"](${bb});nwr["tourism"~"^(hotel|motel|guest_house|attraction|museum)$"](${bb});nwr["leisure"~"^(fitness_centre|park)$"]["name"](${bb}););out center 600;`;
  const p = (async () => {
    for (const ep of POI_EPS) {
      try {
        const ctrl = new AbortController(); const tm = setTimeout(() => ctrl.abort(), 15000);
        const r = await fetch(ep, { method: "POST", body: "data=" + encodeURIComponent(q), headers: { "Content-Type": "application/x-www-form-urlencoded" }, signal: ctrl.signal });
        clearTimeout(tm);
        const j = JSON.parse(await r.text());
        const out = (j.elements || []).map(e => {
          const t = e.tags || {}, info = poiInfo(t);
          const lat = e.lat ?? e.center?.lat, lng = e.lon ?? e.center?.lon;
          if (!info || lat == null) return null;
          return { id: `${e.type}${e.id}`, lat, lng, name: t["name:ko"] || t.name || "", t, ic: info[0], cat: info[1], grp: info[2] };
        }).filter(Boolean);
        return out;
      } catch { /* 다음 서버로 */ }
    }
    poiCache.delete(key);
    return null;
  })();
  poiCache.set(key, p);
  return p;
}
function poiPopup(p) {
  const t = p.t, cz = t.cuisine ? String(t.cuisine).split(/[;,]/).map(c => CUISINE[c.trim()] || "").filter(Boolean).join("·") : "";
  const addr = [t["addr:street"], t["addr:housenumber"]].filter(Boolean).join(" ") || t["addr:full"] || "";
  const q = encodeURIComponent(p.name || p.cat);
  return `<div style="min-width:180px; line-height:1.6;"><strong style="font-size:15px;">${p.ic} ${esc(p.name || p.cat)}</strong><br>
    <span class="muted">${esc(p.cat)}${cz ? ` · ${esc(cz)}` : ""}${t.brand && t.brand !== p.name ? ` · ${esc(t.brand)}` : ""}</span>
    ${t.opening_hours ? `<br>🕘 ${esc(t.opening_hours)}` : ""}${t.phone || t["contact:phone"] ? `<br>📞 <a href="tel:${esc(t.phone || t["contact:phone"])}">${esc(t.phone || t["contact:phone"])}</a>` : ""}
    ${addr ? `<br>📍 ${esc(addr)}` : ""}${t.website ? `<br>🔗 <a href="${esc(t.website)}" target="_blank" rel="noopener">홈페이지</a>` : ""}
    <br><a href="${roadviewUrl(p.lat, p.lng)}" target="_blank" rel="noopener">📷 거리 사진(로드뷰)</a>
    <br><a href="https://map.naver.com/p/search/${q}" target="_blank" rel="noopener">네이버지도</a> · <a href="https://map.kakao.com/link/search/${q}" target="_blank" rel="noopener">카카오맵</a>에서 리뷰·메뉴 보기
    <div style="display:flex; gap:6px; margin-top:8px;">
      <button type="button" class="btn small" style="flex:1; background:#e03131; border-color:#e03131; color:#fff; min-height:36px;" onclick="poiSetPlan('end', ${p.lat}, ${p.lng}, '${encodeURIComponent(p.name || p.cat).replace(/'/g, "%27")}')">🔴 도착지로</button>
      <button type="button" class="btn secondary small" style="flex:1; min-height:36px;" onclick="poiSetPlan('start', ${p.lat}, ${p.lng}, '${encodeURIComponent(p.name || p.cat).replace(/'/g, "%27")}')">🟢 출발지로</button>
    </div></div>`;
}
const poiIcon = p => convIcon(p) || L.divIcon({ className: "", iconSize: [26, 26], iconAnchor: [13, 13],
  html: `<div style="width:26px;height:26px;border-radius:50%;background:#fff;border:2px solid ${POI_COLOR[p.grp] || "#6b7280"};box-shadow:0 1px 3px rgba(0,0,0,.3);display:flex;align-items:center;justify-content:center;font-size:14px;">${p.ic}</div>` });

// map에 주변 가게 기능 붙이기. listId 가 있으면 아래에 목록도 보여 줘요.
function attachPoi(m, listId, centerFn) {
  const ctl = { on: false, layer: L.layerGroup().addTo(m), grp: "all", seq: 0, shown: new Map(), open: false };
  if (m.zoomControl) m.zoomControl.setPosition("bottomright");
  // 지도 위쪽 편의시설 분류 바 (네이버 지도처럼 눌러서 고르기)
  const bar = L.DomUtil.create("div", "poi-bar", m.getContainer());
  bar.style.cssText = "position:absolute;top:8px;left:54px;right:54px;z-index:800;display:flex;gap:5px;overflow-x:auto;scrollbar-width:none;padding:2px;-webkit-overflow-scrolling:touch;";
  L.DomEvent.disableClickPropagation(bar); L.DomEvent.disableScrollPropagation(bar);
  ["touchstart", "pointerdown", "mousedown", "dblclick"].forEach(ev => L.DomEvent.on(bar, ev, L.DomEvent.stopPropagation));

  const erNote = L.DomUtil.create("div", "", m.getContainer());
  erNote.style.cssText = "position:absolute;top:46px;left:54px;right:54px;z-index:800;display:none;background:#dc2626;color:#fff;border-radius:10px;padding:6px 10px;font-size:13px;font-weight:700;box-shadow:0 1px 4px rgba(0,0,0,.3);";
  erNote.innerHTML = `🚨 위급하면 바로 <a href="tel:119" style="color:#fff;text-decoration:underline;">119</a>에 전화하세요 · 🚑 = 응급진료 가능 병원(응급의료기관)`;
  const paintBar = () => {
    // 기본은 「상세 보기」 버튼 하나만, 누르면 큼직한 사각 버튼으로 분류가 펼쳐져요
    if (!ctl.open) {
      bar.style.cssText = "position:absolute;top:8px;left:54px;right:54px;z-index:800;display:flex;gap:5px;overflow-x:auto;scrollbar-width:none;padding:2px;";
      const on = ctl.on;
      const label = on ? `${ctl.grp === "all" ? "🏪 전체" : POI_GROUPS[ctl.grp]} · 상세 보기 ▾` : "🏪 주변 편의시설 상세 보기 ▾";
      bar.innerHTML = `<button type="button" data-barg="open" style="flex:none;border:none;border-radius:20px;padding:9px 14px;min-height:40px;background:${on ? (POI_COLOR[ctl.grp] || "#1e3a8a") : "#fff"};color:${on ? "#fff" : "#111827"};box-shadow:0 1px 4px rgba(0,0,0,.3);font-size:14px;font-weight:800;cursor:pointer;white-space:nowrap;">${label}</button>`;
    } else {
      bar.style.cssText = "position:absolute;top:8px;left:72px;width:min(272px,calc(100% - 84px));z-index:900;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px;padding:8px;background:rgba(255,255,255,.97);border-radius:14px;box-shadow:0 2px 10px rgba(0,0,0,.25);max-height:calc(100% - 24px);overflow-y:auto;";
      const items = [["close", "▴ 접기"]].concat(Object.entries(POI_GROUPS).map(([g, n]) => [g, g === "all" ? "🏪 전체" : n])).concat(ctl.on ? [["off", "✕ 끄기"]] : []);
      bar.innerHTML = items.map(([g, n]) => {
        const sp = n.indexOf(" "), ic = sp > 0 ? n.slice(0, sp) : "", tx = sp > 0 ? n.slice(sp + 1) : n;
        const on = ctl.on && g === ctl.grp;
        const bg = on ? (POI_COLOR[g] || "#1e3a8a") : g === "close" || g === "off" ? "#f1f5f9" : "#fff";
        return `<button type="button" data-barg="${g}" style="width:100%;min-height:46px;border:1px solid ${on ? bg : "#e5e7eb"};border-radius:12px;background:${bg};color:${on ? "#fff" : "#111827"};display:flex;flex-direction:row;align-items:center;justify-content:flex-start;gap:6px;padding:4px 8px;cursor:pointer;touch-action:manipulation;text-align:left;">
          <span style="font-size:20px;line-height:1;flex-shrink:0;">${ic}</span><span style="font-size:13px;font-weight:800;line-height:1.2;word-break:keep-all;">${tx}</span></button>`;
      }).join("");
    }
    erNote.style.top = (ctl.open ? 8 : bar.offsetHeight + 12) + "px";
    erNote.style.display = ctl.on && ctl.grp === "er" && !ctl.open ? "block" : "none";
  };
  bar.addEventListener("click", e => {
    const b = e.target.closest("[data-barg]");
    if (!b) return;
    const g = b.dataset.barg;
    if (g === "open" || g === "close") { ctl.open = g === "open"; paintBar(); return; }
    ctl.open = false; // 고르면 분류 목록은 자동으로 접혀요
    if (g === "off") { ctl.on = false; }
    else if (ctl.on && ctl.grp === g) { ctl.on = false; } // 같은 분류를 한 번 더 누르면 지도에서 사라져요
    else { ctl.on = true; ctl.grp = g; ctl.fitNext = g !== "all"; }
    paintBar();
    if (!ctl.on || ["er", "hosp", "pharm"].includes(g) || !(ctl.last && ctl.last.length)) refresh(); else draw(ctl.last);
  });
  ctl.paintBar = paintBar;
  m.on("popupopen", e => { const src = e.popup && e.popup._source; if (src && src._poiP) ctl.keepP = src._poiP; });
  m.on("popupclose", e => { const src = e.popup && e.popup._source; if (!ctl.drawing && src && src._poiP && ctl.keepP && src._poiP.id === ctl.keepP.id) ctl.keepP = null; });
  setTimeout(paintBar, 0);
  const listBox = listId && document.getElementById(listId);
  const renderList = (pois, note) => {
    if (!listBox) return;
    if (!ctl.on) { listBox.innerHTML = ""; return; }
    if (note) { listBox.innerHTML = `<p class="muted" style="font-size:13px;">${note}</p>`; return; }
    const c = centerFn ? centerFn() : null, ctr = c || m.getCenter();
    const C = { LATITUDE: ctr.lat, LONGITUDE: ctr.lng };
    const arr = pois.filter(p => p.name && (ctl.grp === "all" || p.grp === ctl.grp)).map(p => ({ p, d: distM(C, { LATITUDE: p.lat, LONGITUDE: p.lng }) })).sort((a, b) => a.d - b.d).slice(0, 40);
    const cnt = g => pois.filter(p => p.name && (g === "all" || p.grp === g)).length;
    listBox.innerHTML = `<h3 style="font-size:16px; margin:14px 0 6px;">${ctl.grp === "all" ? "🏪 가게·편의시설" : POI_GROUPS[ctl.grp]} <span style="color:var(--primary);">${cnt(ctl.grp)}곳</span> <span class="muted" style="font-size:12px; font-weight:400;">${c ? "내 위치" : "지도 가운데"} 기준 가까운 순 · ${ctl.grp === "cinema" ? "운영 확인한 광주 영화관 17곳" : ["er", "hosp", "pharm"].includes(ctl.grp) ? "국립중앙의료원 자료" : (typeof kkMode === "function" && kkMode() && pois.some(p => p.src === "kakao")) ? "카카오 자료 (저장하지 않음)" : typeof vworldKey === "function" && vworldKey() ? "브이월드 자료" : "OpenStreetMap 자료"}</span></h3>
      ${ctl.grp === "er" ? `<p style="font-size:13px; margin:2px 0 8px; color:#dc2626; font-weight:700;">🚨 위급하면 바로 119에 전화하세요. 아래는 24시간 응급실을 운영하는 광주 병원(응급의료기관)이에요. 가까운 순이에요.</p>` : ""}
      ${(ctl.grp === "pharm" || ctl.grp === "hosp") && typeof medSearch === "function" ? `<div style="margin:2px 0 8px;"><button type="button" class="btn small" data-poimed="1">${ctl.grp === "pharm" ? "💊 이 주변 약국" : "🏥 이 주변 병원·의원"} 영업시간·전화번호까지 자세히 보기 →</button></div>` : ""}
      ${arr.length ? `<div style="display:grid; grid-template-columns:repeat(auto-fill,minmax(230px,1fr)); gap:6px;">${arr.map(({ p, d }) => p.med ? poiMedRow(p, d) : `<div data-poiid="${p.id}" style="cursor:pointer; border:1px solid var(--border); border-radius:8px; padding:6px 8px; font-size:13px;">
        <strong>${p.ic} ${esc(p.name)}</strong><span class="muted">${esc(p.cat)} · ${fmtM(d)}${p.t.opening_hours ? ` · 🕘 ${esc(String(p.t.opening_hours).slice(0, 24))}` : ""}</span>
        <div class="poi-rb"><button type="button" class="s" onclick="event.stopPropagation(); poiSetPlan('start', ${p.lat}, ${p.lng}, '${encodeURIComponent(p.name).replace(/'/g, "%27")}')">🟢 출발</button><button type="button" class="e" onclick="event.stopPropagation(); poiSetPlan('end', ${p.lat}, ${p.lng}, '${encodeURIComponent(p.name).replace(/'/g, "%27")}')">🔴 도착</button></div></div>`).join("")}</div>`
        : `<p class="muted" style="font-size:13px;">이 근처에 등록된 장소가 아직 적어요. 가게 이름을 눌러 네이버지도·카카오맵에서도 찾아볼 수 있어요.</p>`}
      <p class="muted" style="font-size:12px;">지도를 더 확대하면 지도 위에 가게 아이콘이 더 많이 보여요. 리뷰·메뉴는 가게를 눌러 네이버지도·카카오맵 링크로 확인하세요.</p>`;
    listBox.querySelectorAll("[data-poig]").forEach(b => b.onclick = () => { ctl.grp = b.dataset.poig; ctl.fitNext = ctl.grp !== "all"; paintBar(); if (ctl.grp === "er") refresh(); else draw(ctl.last || []); });
    listBox.querySelectorAll("[data-poimed]").forEach(b => b.onclick = () => {
      const k = ctl.grp;
      showTab("tab-med");
      medState.kind = k; medState.cat = "all";
      document.querySelectorAll("#medKind .nv-tab").forEach(x => x.classList.toggle("on", x.dataset.k === k));
      medSearch({ lat: ctr.lat, lng: ctr.lng, name: c ? "내 위치" : "지도 가운데" });
    });
    listBox.querySelectorAll("[data-poiid]").forEach(b => b.onclick = () => {
      let mk = ctl.shown.get(b.dataset.poiid);
      if (!mk) {
        const p = (ctl.last || []).find(x => x.id === b.dataset.poiid);
        if (p) { mk = L.marker([p.lat, p.lng], { icon: poiIcon(p) }).bindPopup(poiPopup(p)).bindTooltip(esc(p.name), { direction: "top", offset: [0, -12], className: "poi-tip" }).addTo(ctl.layer); mk._poiP = p; ctl.shown.set(p.id, mk); }
      }
      if (mk) { ctl.keepP = mk._poiP || null; m.setView(mk.getLatLng(), Math.max(m.getZoom(), 18)); mk.openPopup(); (m.getContainer()).scrollIntoView({ behavior: "smooth", block: "center" }); } });
  };
  const draw = pois => {
    ctl.last = pois;
    ctl.drawing = true; ctl.layer.clearLayers(); ctl.shown.clear(); ctl.drawing = false;
    if (!ctl.on) { ctl.keepP = null; renderList([]); return; }
    const b = m.getBounds(), z = m.getZoom(), c = m.getCenter();
    const lim = z >= 19 ? 150 : z >= 18 ? 70 : z >= 17 ? 40 : 0;
    const cc = (centerFn && centerFn()) || c;
    const near = (x, y) => ((x.lat - cc.lat) ** 2 + (x.lng - cc.lng) ** 2) - ((y.lat - cc.lat) ** 2 + (y.lng - cc.lng) ** 2);
    // 「전체」는 화면 안 가까운 곳만, 분류를 고르면 그 분류는 확대 정도와 상관없이 가까운 순 60곳을 지도에 표시
    const sel = ctl.grp === "all"
      ? pois.filter(p => p.name && b.contains([p.lat, p.lng])).sort((x, y) => ((x.lat - c.lat) ** 2 + (x.lng - c.lng) ** 2) - ((y.lat - c.lat) ** 2 + (y.lng - c.lng) ** 2)).slice(0, lim)
      : pois.filter(p => p.name && p.grp === ctl.grp).sort(near).slice(0, 60);
    sel.forEach(p => {
      const mk = L.marker([p.lat, p.lng], { icon: poiIcon(p), zIndexOffset: ctl.grp === "all" ? -500 : 500 }).bindPopup(poiPopup(p));
      mk.bindTooltip(esc(p.name), { direction: "top", offset: [0, -12], permanent: z >= 19 || (ctl.grp !== "all" && z >= 17), className: "poi-tip" });
      mk._poiP = p; mk.addTo(ctl.layer); ctl.shown.set(p.id, mk);
    });
    // 열어 둔 정보 창은 지도가 다시 그려져도 닫기를 누를 때까지 그대로 유지
    if (ctl.keepP) {
      const kp = ctl.keepP;
      let k = ctl.shown.get(kp.id);
      if (!k) { k = L.marker([kp.lat, kp.lng], { icon: poiIcon(kp), zIndexOffset: 800 }).bindPopup(poiPopup(kp)); k._poiP = kp; k.addTo(ctl.layer); ctl.shown.set(kp.id, k); }
      const pp = k.getPopup(); pp.options.autoPan = false; k.openPopup(); pp.options.autoPan = true;
    }
    if (ctl.fitNext && sel.length) {
      ctl.fitNext = false;
      const pts = sel.slice(0, 10).map(p => [p.lat, p.lng]).concat([[cc.lat, cc.lng]]);
      const fz = Math.min(17, m.getBoundsZoom(L.latLngBounds(pts), false, L.point(60, 60)));
      if (ctl.grp !== "er" && ctl.grp !== "cinema" && fz < 16) m.setView([cc.lat, cc.lng], 16); else m.fitBounds(pts, { padding: [30, 30], maxZoom: 17 });
      m.getContainer().scrollIntoView({ behavior: "smooth", block: "center" });
    }
    renderList(pois);
  };
  const refresh = async () => {
    const my = ++ctl.seq;
    if (!ctl.on) { draw([]); return; }
    if (["er", "hosp", "pharm", "cinema"].includes(ctl.grp) && m.getZoom() < 16) {
      // 병·의원·약국·응급진료는 지도를 축소해도 국립중앙의료원 자료로 바로 보여 줘요
      renderList([], ctl.grp === "er" ? "24시간 응급진료 병원을 찾는 중이에요..." : `${POI_GROUPS[ctl.grp]} 정보를 불러오는 중이에요...`);
      const ctr = (centerFn && centerFn()) || m.getCenter();
      const list = ctl.grp === "er" ? await erFetch(ctr.lat, ctr.lng) : ctl.grp === "cinema" ? cineList() : await nmcPoiFetch(ctl.grp, ctr.lat, ctr.lng);
      if (my === ctl.seq) draw(list);
      return;
    }
    if (m.getZoom() < 16 && ctl.grp !== "all" && ctl.last && ctl.last.length) { draw(ctl.last); return; }
    if (m.getZoom() < 16) { ctl.layer.clearLayers(); ctl.shown.clear(); renderList([], "지도를 조금 더 확대하면(동네 크기) 주변 가게·식당·카페·약국·병원이 나와요."); return; }
    const b = m.getBounds(), keys = new Set();
    for (let y = Math.floor(b.getSouth() / POI_CELL); y <= Math.floor(b.getNorth() / POI_CELL); y++)
      for (let x = Math.floor(b.getWest() / POI_CELL); x <= Math.floor(b.getEast() / POI_CELL); x++) keys.add(`${y}:${x}`);
    if (keys.size > 6) return;
    if ([...keys].some(k => !(poiCache.get(k) instanceof Array))) renderList([], "주변 가게 정보를 불러오는 중이에요...");
    const parts = await Promise.all([...keys].map(async k => { const v = await poiFetchCell(k); if (v) poiCache.set(k, v); return v; }));
    if (my !== ctl.seq) return;
    if (parts.every(v => v === null)) { renderList([], "가게 정보 서버가 바빠요. 잠시 후 지도를 조금 움직이면 다시 불러와요."); return; }
    let all = parts.flat().filter(Boolean);
    if (ctl.grp === "er" || ctl.grp === "hosp" || ctl.grp === "pharm" || ctl.grp === "cinema") {
      renderList([], ctl.grp === "er" ? "24시간 응급진료 병원을 찾는 중이에요..." : `${POI_GROUPS[ctl.grp]} 정보를 불러오는 중이에요...`);
      const ctr = (centerFn && centerFn()) || m.getCenter();
      const extra = ctl.grp === "er" ? await erFetch(ctr.lat, ctr.lng) : ctl.grp === "cinema" ? cineList() : await nmcPoiFetch(ctl.grp, ctr.lat, ctr.lng);
      if (my !== ctl.seq) return;
      // 병·의원·약국은 국립중앙의료원 자료(영업시간·전화 포함)로 바꿔서 보여 줘요
      if (extra.length) all = all.filter(p => p.grp !== ctl.grp).concat(extra);
    }
    draw(all);
  };
  let tmr = null;
  m.on("moveend zoomend", () => { clearTimeout(tmr); tmr = setTimeout(refresh, 450); });
  ctl.refresh = refresh;
  setTimeout(refresh, 300);
  return ctl;
}

function ensureMap() {
  if (mapState.map) { setTimeout(() => mapState.map.invalidateSize(), 60); return true; }
  if (!window.L) {
    $("mapInfo").innerHTML = `<span class="error">지도 라이브러리를 불러오지 못했습니다. 인터넷 연결을 확인하고 새로고침하세요.</span>`;
    return false;
  }
  const m = L.map("map", { zoomControl: true }).setView([35.1595, 126.8526], 12);
  addBaseLayers(m);
  mapState.route = L.layerGroup().addTo(m);
  mapState.nearby = L.layerGroup().addTo(m);
  mapState.buses = L.layerGroup().addTo(m);
  const north = L.control({ position: "topright" });
  north.onAdd = () => { const d = L.DomUtil.create("div"); d.innerHTML = `<div style="background:#fff;border-radius:50%;width:38px;height:38px;box-shadow:0 1px 4px rgba(0,0,0,.35);display:flex;flex-direction:column;align-items:center;justify-content:center;font-weight:800;line-height:1;"><span style="color:#dc2626;font-size:13px;">▲</span><span style="font-size:12px;">N</span></div>`; d.title = "지도 위쪽이 북쪽이에요"; return d; };
  north.addTo(m);
  const myBtn = L.control({ position: "bottomright" });
  myBtn.onAdd = () => { const d = L.DomUtil.create("button"); d.innerHTML = "📍"; d.title = "내 위치로"; d.style.cssText = "width:44px;height:44px;border-radius:50%;border:none;background:#fff;box-shadow:0 1px 4px rgba(0,0,0,.35);font-size:20px;cursor:pointer;"; L.DomEvent.on(d, "click", e => { L.DomEvent.stop(e); if (mapState.myPos) { compass.follow = true; m.setView([mapState.myPos.lat, mapState.myPos.lng], 17); } else locateMe(); }); return d; };
  myBtn.addTo(m);
  L.control.scale({ imperial: false, position: "bottomleft" }).addTo(m);
  mapState.map = m;
  if (!$("poiList")) { const d = document.createElement("div"); d.id = "poiList"; $("nearbyStops").after(d); }
  mapState.poi = attachPoi(m, "poiList", () => mapState.myPos && m.getBounds().contains([mapState.myPos.lat, mapState.myPos.lng]) ? mapState.myPos : null);
  setTimeout(() => m.invalidateSize(), 60);
  return true;
}

function planEnsureMap() {
  if (planState.map) { setTimeout(() => planState.map.invalidateSize(), 60); return true; }
  if (!window.L) { $("planMap").innerHTML = `<p class="error" style="padding:12px;">지도를 불러오지 못했어요. 인터넷 연결을 확인하고 새로고침해 주세요. (정류장 이름으로는 계속 검색할 수 있어요)</p>`; return false; }
  const m = L.map("planMap").setView([35.1595, 126.8526], 12);
  addBaseLayers(m);
  L.control.scale({ imperial: false, position: "bottomleft" }).addTo(m);
  planState.layer = L.layerGroup().addTo(m);
  m.on("click", e => { if (m._photoMode) return; planSetPoint(planState.pick, { lat: e.latlng.lat, lng: e.latlng.lng }); });
  planState.map = m;
  if (!document.getElementById("planPoiList")) { const d = document.createElement("div"); d.id = "planPoiList"; document.getElementById("planMap").after(d); }
  planState.poi = attachPoi(m, "planPoiList");
  addLocateButton(m, "plan");
  planSetPickMode(planState.start ? "end" : "start");
  setTimeout(() => m.invalidateSize(), 60);
  return true;
}

// ---------- 화면에 붙이기 ----------
(() => {
  const st = document.createElement("style");
  st.textContent = `.poi-tip{background:rgba(255,255,255,.92);border:none;box-shadow:0 1px 2px rgba(0,0,0,.25);font-size:11px;padding:1px 5px;border-radius:6px;color:#111;}
    .poi-tip:before{display:none;} .leaflet-control-layers{border-radius:10px !important;} .leaflet-control-layers-toggle{width:36px !important;height:36px !important;}`;
  document.head.appendChild(st);
  const note = document.querySelector("#tab-shortest .row .muted");
  if (note) note.textContent = "버스·지하철 1호선·도보를 모두 비교해요 (환승 최대 3번, 거리 제한 없음). 광주 밖이면 KTX·고속버스 경로도 찾아요.";
  const card = document.querySelector("#tab-shortest .card");
  if (card && !$("xferCard")) {
    const c = document.createElement("div");
    c.className = "card"; c.id = "xferCard"; c.style.marginTop = "14px";
    c.innerHTML = `<h2 style="margin-top:0; font-size:18px;">🔁 환승 검색 <span class="muted" style="font-size:13px; font-weight:400;">이 버스에서 저 버스로 어디서 갈아타요?</span></h2>
      <div class="grid-2">
        <div><label class="lbl">처음 타는 버스</label><input id="xferA" class="full" list="xferLineList" placeholder="예: 01, 518, 지하철 1호선" /></div>
        <div><label class="lbl">갈아탈 버스</label><input id="xferB" class="full" list="xferLineList" placeholder="예: 진월07, 1187" /></div>
      </div>
      <datalist id="xferLineList"></datalist>
      <div class="row" style="margin-top:8px;"><button class="btn" onclick="xferSearch()">🔁 갈아타는 곳 찾기</button>
        <span class="muted" style="font-size:12px;">같은 정류장이나 300m 안(지하철역은 350m)에서 갈아탈 수 있는 곳을 보여 줘요.</span></div>
      <div id="xferResult" style="margin-top:8px;"></div>`;
    card.after(c);
    const fill = () => {
      const dl = $("xferLineList");
      if (dl.children.length || !state.lines || !state.lines.length) return;
      dl.innerHTML = [...state.lines.map(l => `${l.LINE_NAME}번`), "지하철 1호선"].map(n => `<option value="${esc(n)}">`).join("");
    };
    ["xferA", "xferB"].forEach(id => $(id).addEventListener("focus", fill));
  }
})();


// =====================================================================
// 🔍 지도 크게 보기 · 더 확대(최대 21단계) · 📷 실제 거리 사진(로드뷰)
// =====================================================================
const roadviewUrl = (lat, lng) => `https://map.kakao.com/link/roadview/${lat.toFixed(6)},${lng.toFixed(6)}`;
const streetviewUrl = (lat, lng) => `https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${lat.toFixed(6)},${lng.toFixed(6)}`;
function mapSwitchBase(m, name) {
  const t = m._baseTiles || {};
  if (!t[name]) return false;
  Object.entries(t).forEach(([nm, l]) => { if (nm !== name && m.hasLayer(l)) m.removeLayer(l); });
  if (!m.hasLayer(t[name])) t[name].addTo(m);
  return true;
}
function mapPhotoPopup(m, ll) {
  const { lat, lng } = ll;
  const html = `<div style="min-width:190px; line-height:1.9;"><strong>📷 이 위치 실제 모습</strong><br>
    <a href="${roadviewUrl(lat, lng)}" target="_blank" rel="noopener">📷 거리 사진 보기 (카카오 로드뷰)</a><br>
    <a href="${streetviewUrl(lat, lng)}" target="_blank" rel="noopener">📷 거리 사진 보기 (구글 스트리트뷰)</a><br>
    <a href="#" data-sat="1">🛰 위성 사진으로 크게 보기</a><br>
    <a href="#" data-3d="1">🏙 3D 지도로 보기</a>
    <div class="vwaddr muted" style="font-size:12px; line-height:1.5;"></div>
    <div class="muted" style="font-size:11px; line-height:1.4;">거리 사진은 새 창(카카오맵/구글)에서 열려요. 큰길 위를 고르면 사진이 있을 확률이 높아요.</div></div>`;
  const pop = L.popup({ maxWidth: 260 }).setLatLng(ll).setContent(html).openOn(m);
  setTimeout(() => {
    const a = pop.getElement() && pop.getElement().querySelector("[data-sat]");
    if (a) a.onclick = ev => { ev.preventDefault(); if (!mapSwitchBase(m, "🛰 위성 + 이름")) mapSwitchBase(m, "🛰 위성 사진"); m.setView(ll, Math.max(m.getZoom(), 19)); };
    const el = pop.getElement();
    const b3 = el && el.querySelector("[data-3d]");
    if (b3) b3.onclick = ev => { ev.preventDefault(); vwOpen3D(lat, lng); };
    const ad = el && el.querySelector(".vwaddr");
    if (ad && typeof vwAddress === "function" && vworldKey()) { ad.textContent = "주소 찾는 중..."; vwAddress(lat, lng).then(t => { ad.innerHTML = t || ""; }); }
  }, 0);
}
function addMapTools(m) {
  const box = L.control({ position: "topleft" });
  const btnCss = "display:block;width:34px;height:34px;margin-top:6px;border:none;border-radius:8px;background:#fff;box-shadow:0 1px 4px rgba(0,0,0,.35);font-size:17px;cursor:pointer;line-height:34px;padding:0;";
  box.onAdd = () => {
    const d = L.DomUtil.create("div");
    const mk = (ic, title, fn) => { const b = L.DomUtil.create("button", "", d); b.type = "button"; b.innerHTML = ic; b.title = title; b.style.cssText = btnCss; L.DomEvent.on(b, "click", e => { L.DomEvent.stop(e); fn(b); }); return b; };
    const c = m.getContainer();
    // ⛶ 전체 화면
    const full = mk("⛶", "지도 전체 화면", b => {
      const on = !c.classList.contains("map-full");
      c.classList.toggle("map-full", on);
      document.body.classList.toggle("map-full-body", on);
      b.innerHTML = on ? "✕" : "⛶"; b.title = on ? "전체 화면 닫기" : "지도 전체 화면";
      setTimeout(() => m.invalidateSize(), 80);
    });
    document.addEventListener("keydown", e => { if (e.key === "Escape" && c.classList.contains("map-full")) full.click(); });
    // ↕ 지도 크게/작게
    mk("↕", "지도 크게/작게", b => {
      if (c.classList.contains("map-full")) return;
      if (!c.dataset.h0) c.dataset.h0 = c.style.height || "";
      const big = c.dataset.big !== "1";
      c.dataset.big = big ? "1" : "0";
      c.style.height = big ? "78vh" : c.dataset.h0;
      b.style.background = big ? "#dbeafe" : "#fff";
      setTimeout(() => { m.invalidateSize(); c.scrollIntoView({ behavior: "smooth", block: "start" }); }, 80);
    });
    // 📷 거리 사진
    mk("📷", "실제 거리 사진 보기: 누른 뒤 지도에서 위치를 고르세요", b => {
      m._photoMode = !m._photoMode;
      b.style.background = m._photoMode ? "#fde68a" : "#fff";
      c.style.cursor = m._photoMode ? "crosshair" : "";
      if (m._photoMode) L.popup().setLatLng(m.getCenter()).setContent("📷 사진을 볼 위치를 지도에서 눌러 주세요").openOn(m);
      else m.closePopup();
    });
    if (vworldKey()) {
      mk("🏙", "3D 지도로 보기 (지도 가운데)", () => { const c0 = m.getCenter(); vwOpen3D(c0.lat, c0.lng); });
      mk("🖼", "지금 보이는 지도를 그림으로 저장", () => vwStaticImage(m));
    }
    return d;
  };
  box.addTo(m);
  m.on("click", e => {
    if (!m._photoMode) return;
    setTimeout(() => { m._photoMode = false; }, 0);
    m.getContainer().style.cursor = "";
    box.getContainer().querySelectorAll("button")[2].style.background = "#fff";
    mapPhotoPopup(m, e.latlng);
  });
  // 오른쪽 클릭 / 길게 누르기 → 바로 사진 메뉴
  m.on("contextmenu", e => mapPhotoPopup(m, e.latlng));
}
(() => {
  const st = document.createElement("style");
  st.textContent = `.map-full{position:fixed !important;inset:0 !important;width:100vw !important;height:100vh !important;height:100dvh !important;margin:0 !important;border-radius:0 !important;z-index:9998 !important;}
    body.map-full-body{overflow:hidden;}`;
  document.head.appendChild(st);
})();


// =====================================================================
// 🔎 브이월드 검색 API: 장소·주소 검색, 주변 가게(더 많이), 길찾기 이름 검색
// =====================================================================
function vwJsonp(params, ms = 10000) {
  const k = vworldKey();
  if (!k) return Promise.resolve(null);
  return new Promise(res => {
    const cb = "__vw" + Math.random().toString(36).slice(2);
    const s = document.createElement("script");
    const done = v => { clearTimeout(tm); try { delete window[cb]; } catch {} s.remove(); res(v); };
    const tm = setTimeout(() => done(null), ms);
    window[cb] = d => done(d && d.response);
    s.onerror = () => done(null);
    const q = new URLSearchParams({ service: "search", request: "search", version: "2.0", crs: "EPSG:4326", format: "json", errorformat: "json", key: k, ...params, callback: cb });
    s.src = "https://api.vworld.kr/req/search?" + q.toString();
    document.head.appendChild(s);
  });
}
const vwItems = r => (r && r.status === "OK" && r.result && r.result.items) || [];
const vwNorm = (i, type) => ({
  id: "vw" + (i.id || (i.point && i.point.x + i.point.y)),
  name: i.title || (i.address && (i.address.road || i.address.parcel)) || "",
  cat: i.category || (type === "address" ? "주소" : ""),
  addr: (i.address && (i.address.road || i.address.parcel)) || "",
  lat: Number(i.point && i.point.y), lng: Number(i.point && i.point.x)
});
const VW_NEAR_BOX = "126.55,34.95,127.15,35.40"; // 광주와 주변
// 장소 + 주소를 함께 찾아 가까운 것부터
async function vwSearch(query, center) {
  const near = center ? `${(center.lng - 0.25).toFixed(4)},${(center.lat - 0.25).toFixed(4)},${(center.lng + 0.25).toFixed(4)},${(center.lat + 0.25).toFixed(4)}` : VW_NEAR_BOX;
  const isAddr = /\d/.test(query) && /(로|길|동|리|가)\s*\d/.test(query);
  const jobs = [vwJsonp({ query, type: "place", size: 20, bbox: near }).then(r => vwItems(r).map(i => vwNorm(i, "place")))];
  if (isAddr) ["road", "parcel"].forEach(c => jobs.push(vwJsonp({ query, type: "address", category: c, size: 10 }).then(r => vwItems(r).map(i => vwNorm(i, "address")))));
  let list = (await Promise.all(jobs)).flat();
  if (!list.length) list = vwItems(await vwJsonp({ query, type: "place", size: 20 })).map(i => vwNorm(i, "place"));
  if (!list.length && !isAddr) list = (await Promise.all(["road", "parcel"].map(c => vwJsonp({ query, type: "address", category: c, size: 10 })))).flatMap(r => vwItems(r).map(i => vwNorm(i, "address")));
  const seen = new Set();
  list = list.filter(x => x.lat && x.lng && !/진출입시설/.test(x.cat) && !seen.has(x.name + x.addr) && seen.add(x.name + x.addr));
  const qk = query.replace(/\s/g, "");
  const exact = x => (x.name.replace(/\s/g, "") === qk || x.addr.replace(/\s|\(.*\)/g, "").endsWith(qk)) ? 0 : 1;
  if (center) list.sort((a, b) => exact(a) - exact(b) || ((a.lat - center.lat) ** 2 + (a.lng - center.lng) ** 2) - ((b.lat - center.lat) ** 2 + (b.lng - center.lng) ** 2));
  return list;
}

// ---- 주변 가게: 브이월드 장소 자료 사용(없으면 OpenStreetMap) ----
const VW_POI_QUERIES = ["식당", "한식", "음식점", "치킨", "카페", "빵", "편의점", "마트", "약국", "병원", "의원", "은행", "미용실", "주유소", "숙박", "모텔", "호텔", "주차장", "술집"];
const VW_CLASS = [
  [/비알코올음료|카페|커피/, "☕", "카페", "cafe"], [/빵|베이커리|제과|도넛/, "🥐", "빵집", "cafe"],
  [/편의점/, "🏪", "편의점", "conv"], [/슈퍼|마트|채소|과일|정육|식료품|백화점/, "🛒", "마트", "mart"],
  [/약국|의약품/, "💊", "약국", "pharm"], [/치과/, "🦷", "치과", "hosp"], [/한의원/, "🌿", "한의원", "hosp"], [/병원|의원/, "🏥", "병원", "hosp"],
  [/은행|저축|신협|새마을금고|우체국|ATM|현금자동/, "🏦", "은행", "bank"], [/미용|헤어|네일|이용업|피부관리/, "💇", "미용실", "hair"],
  [/주유소|충전소/, "⛽", "주유소", "gas"], [/호텔|관광숙박/, "🏨", "호텔", "hotel"], [/모텔|여관|여인숙|숙박|펜션|게스트/, "🛏", "모텔·숙박", "motel"],
  [/주차장/, "🅿", "주차장", "park"],
  [/치킨/, "🍗", "치킨", "food"], [/주점|호프|술집|이자카야|포장마차/, "🍺", "술집", "bar"],
  [/한식|중식|일식|양식|분식|음식|식당|고기|찌개|국수|피자|버거|패스트|레스토랑|구이|횟집|뷔페|국밥|면/, "🍽", "음식점", "food"]
];
const VW_SKIP = /진출입시설|근린생활시설|통신판매업|급식|대피장소|위험물|어린이집|교육부/;
async function vwPoiCell(bb) {
  const parts = await Promise.all(VW_POI_QUERIES.map(q => vwJsonp({ query: q, type: "place", size: 100, bbox: bb }, 12000)));
  if (parts.every(p => p === null)) return null;
  const seen = new Set(), out = [];
  parts.forEach(r => vwItems(r).forEach(i => {
    const x = vwNorm(i, "place");
    if (!x.name || !x.lat || seen.has(x.id) || VW_SKIP.test(x.cat)) return;
    let c = VW_CLASS.find(([re]) => re.test(x.cat));
    if (!c) return;
    if (c[3] === "hotel" || c[3] === "motel") c = /호텔/.test(x.name) ? [0, "🏨", "호텔", "hotel"] : [0, "🛏", "모텔·숙박", "motel"];
    seen.add(x.id);
    const sub = x.cat.split(" > ").slice(-1)[0];
    out.push({ id: x.id, lat: x.lat, lng: x.lng, name: x.name, ic: c[1], cat: sub && sub !== c[2] ? `${c[2]} · ${sub}` : c[2], grp: c[3], t: { "addr:full": x.addr } });
  }));
  return out;
}
async function poiFetchCell(key) {
  if (poiCache.has(key)) return poiCache.get(key);
  if (!vworldKey()) return osmPoiFetchCell(key);
  const [y, x] = key.split(":").map(Number);
  const bb = `${(x * POI_CELL).toFixed(4)},${(y * POI_CELL).toFixed(4)},${((x + 1) * POI_CELL).toFixed(4)},${((y + 1) * POI_CELL).toFixed(4)}`;
  const p = (async () => {
    const v = await vwPoiCell(bb);
    if (v && v.length) return v;
    poiCache.delete(key);
    return osmPoiFetchCell(key);
  })();
  poiCache.set(key, p);
  return p;
}

// ---- 🔎 지도 검색창 ----
function attachMapSearch(mapId, getMap, isPlan) {
  const mapEl = document.getElementById(mapId);
  if (!mapEl || document.getElementById(mapId + "Search")) return;
  const box = document.createElement("div");
  box.id = mapId + "Search";
  box.style.cssText = "margin-top:10px;";
  box.innerHTML = `<form style="display:flex; gap:6px;" onsubmit="return false;">
      <input type="search" class="full" placeholder="🔎 장소·가게·주소 검색 (예: 충장로 카페, 광주송정역, 상무대로 201)" style="flex:1;" />
      <button class="btn" type="submit">검색</button></form>
    <div class="vwres" style="margin-top:6px;"></div>`;
  mapEl.before(box);
  const inp = box.querySelector("input"), res = box.querySelector(".vwres");
  let layer = null;
  box.querySelector("form").addEventListener("submit", async () => {
    const q = inp.value.trim();
    if (!q) return;
    if (!vworldKey()) { res.innerHTML = `<p class="error">검색하려면 브이월드 키가 필요해요.</p>`; return; }
    const m = getMap();
    res.innerHTML = `<p class="muted">「${esc(q)}」 찾는 중...</p>`;
    const c = m ? m.getCenter() : null;
    const list = (await vwSearch(q, c ? { lat: c.lat, lng: c.lng } : null)).slice(0, 12);
    if (!list.length) { res.innerHTML = `<p class="error">「${esc(q)}」을(를) 찾지 못했어요. 다른 이름이나 주소로 해 보세요.</p>`; return; }
    res.innerHTML = `<div style="display:grid; grid-template-columns:repeat(auto-fill,minmax(240px,1fr)); gap:6px;">${list.map((x, k) => `
      <div data-k="${k}" style="cursor:pointer; border:1px solid var(--border); border-radius:8px; padding:6px 8px; font-size:13px;">
        <strong>📍 ${esc(x.name)}</strong><br><span class="muted">${esc(x.cat.split(" > ").slice(-1)[0] || "")}${x.addr && x.addr !== x.name ? ` · ${esc(x.addr)}` : ""}</span>
        ${isPlan ? `<div style="margin-top:4px;"><button type="button" class="btn secondary small" data-pt="start">🟢 출발지</button> <button type="button" class="btn secondary small" data-pt="end">🔴 도착지</button></div>` : ""}
      </div>`).join("")}</div>`;
    const show = x => {
      const mm = getMap();
      if (!mm) return;
      if (layer) mm.removeLayer(layer);
      layer = L.marker([x.lat, x.lng]).addTo(mm).bindPopup(`<strong>📍 ${esc(x.name)}</strong><br><span class="muted">${esc(x.cat)}</span>${x.addr ? `<br>${esc(x.addr)}` : ""}<br><a href="${roadviewUrl(x.lat, x.lng)}" target="_blank" rel="noopener">📷 거리 사진(로드뷰)</a>`).openPopup();
      mm.setView([x.lat, x.lng], Math.max(mm.getZoom(), 17));
      mm.getContainer().scrollIntoView({ behavior: "smooth", block: "center" });
    };
    res.querySelectorAll("[data-k]").forEach(el => el.addEventListener("click", ev => {
      const x = list[+el.dataset.k];
      const pt = ev.target.closest("[data-pt]");
      if (pt && isPlan) { ev.stopPropagation(); planEnsureMap(); planSetPoint(pt.dataset.pt, { lat: x.lat, lng: x.lng }, x.name); return; }
      show(x);
    }));
    if (list.length === 1) show(list[0]);
  });
}

// ---- 길찾기: 정류장 이름이 아니면 브이월드로 장소·주소 찾기 ----
async function planPickByName(which) {
  const v = $(which === "start" ? "planStartText" : "planEndText").value.trim();
  if (!v || v.startsWith("지도에서") || v.startsWith("내 위치") || /의 고른 곳$/.test(v)) return;
  const key = s => String(s).replace(/\s|정류장$|정류소$/g, "");
  const st = searchStations(v, 1)[0];
  if (st && Number(st.LATITUDE) && (key(st.BUSSTOP_NAME) === key(v) || !vworldKey())) {
    planEnsureMap();
    planSetPoint(which, { lat: Number(st.LATITUDE), lng: Number(st.LONGITUDE) }, `${st.BUSSTOP_NAME} 정류장`);
    if (planState.map && !(planState.start && planState.end)) planState.map.setView([Number(st.LATITUDE), Number(st.LONGITUDE)], 15);
    return;
  }
  $("shortestResult").innerHTML = `<p class="muted">「${esc(v)}」 찾는 중...</p>`;
  const list = (await vwSearch(v, { lat: 35.1595, lng: 126.8526 })).slice(0, 6);
  if (!list.length) {
    if (st && Number(st.LATITUDE)) {
      planEnsureMap();
      planSetPoint(which, { lat: Number(st.LATITUDE), lng: Number(st.LONGITUDE) }, `${st.BUSSTOP_NAME} 정류장`);
      return;
    }
    $("shortestResult").innerHTML = `<p class="error">「${esc(v)}」을(를) 찾지 못했어요. 지도에서 직접 눌러 주세요.</p>`;
    return;
  }
  const x = list[0];
  planEnsureMap();
  planSetPoint(which, { lat: x.lat, lng: x.lng }, x.name);
  if (planState.map && !(planState.start && planState.end)) planState.map.setView([x.lat, x.lng], 16);
  if (list.length > 1 && !(planState.start && planState.end)) {
    planState.nameHits = { which, list };
    $("shortestResult").innerHTML = `<p class="muted" style="font-size:13px;">「${esc(x.name)}」(${esc(x.addr)})으로 정했어요. 다른 곳이면 골라 주세요:
      ${list.slice(1).map((y, k) => `<button type="button" class="chip" onclick="planPickHit(${k + 1})">${esc(y.name)} <span class="muted">${esc(y.addr.split(" ").slice(1, 3).join(" "))}</span></button>`).join(" ")}</p>`;
  }
}
function planPickHit(k) {
  const h = planState.nameHits, x = h && h.list[k];
  if (!x) return;
  planSetPoint(h.which, { lat: x.lat, lng: x.lng }, x.name);
  if (planState.map) planState.map.setView([x.lat, x.lng], 16);
}
(() => {
  attachMapSearch("map", () => (ensureMap() ? mapState.map : null), false);
  attachMapSearch("planMap", () => (planEnsureMap() ? planState.map : null), true);
  [["planStartText", "예: 광주송정역, 충장로 카페, 상무대로 201"], ["planEndText", "예: 광주시청, 국립아시아문화전당"]].forEach(([id, ph]) => { const el = document.getElementById(id); if (el) el.placeholder = `지도를 누르거나 정류장·장소·주소 입력 (${ph})`; });
})();


// =====================================================================
// 🗺 브이월드 추가 기능: 겹쳐 보기(지적도·경계·건물·용도지역), 3D 지도,
//    지도 그림 저장(Static Map), 누른 곳 주소(주소 API)
// =====================================================================
function vwOverlays() {
  const k = vworldKey();
  if (!k) return null;
  const wms = (layers, styles, minZoom) => L.tileLayer.wms("https://api.vworld.kr/req/wms", {
    layers, styles, format: "image/png", transparent: true, version: "1.3.0", uppercase: true,
    key: k, domain: location.hostname, minZoom: minZoom || 6, maxZoom: 21, opacity: 0.85,
    attribution: '&copy; <a href="https://www.vworld.kr" target="_blank">브이월드</a>'
  });
  return {
    "📐 지적도(땅 경계·지번)": wms("lp_pa_cbnd_bubun,lp_pa_cbnd_bonbun", "lp_pa_cbnd_bubun,lp_pa_cbnd_bonbun", 16),
    "🏢 건물(도로명주소)": wms("lt_c_spbd", "lt_c_spbd", 15),
    "🏘 동(읍면동) 경계": wms("lt_c_ademd", "lt_c_ademd", 11),
    "🗾 구(시군구) 경계": wms("lt_c_adsigg", "lt_c_adsigg", 8),
    "🟩 용도지역": wms("lt_c_uq111", "lt_c_uq111", 12)
  };
}
function vwOpen3D(lat, lng) {
  const url = `map3d.html?lat=${lat.toFixed(6)}&lng=${lng.toFixed(6)}`;
  let box = document.getElementById("vw3dBox");
  if (box) box.remove();
  box = document.createElement("div");
  box.id = "vw3dBox";
  box.style.cssText = "position:fixed;inset:0;z-index:10000;background:#000;";
  box.innerHTML = `<iframe src="${url}" style="width:100%;height:100%;border:0;" allow="fullscreen"></iframe>
    <button type="button" style="position:absolute;top:8px;right:8px;z-index:2;width:40px;height:40px;border:none;border-radius:50%;background:#fff;font-size:18px;box-shadow:0 1px 4px rgba(0,0,0,.4);cursor:pointer;" title="닫기">✕</button>`;
  box.querySelector("button").onclick = () => box.remove();
  document.body.appendChild(box);
}
window.addEventListener("message", e => { if (e.data === "close3d") { const b = document.getElementById("vw3dBox"); if (b) b.remove(); } });
function vwStaticUrl(lat, lng, zoom, w, h, base, marker) {
  const p = new URLSearchParams({ service: "image", request: "getmap", key: vworldKey(), format: "png", basemap: base || "GRAPHIC",
    center: `${lng.toFixed(6)},${lat.toFixed(6)}`, crs: "epsg:4326", zoom: String(Math.max(6, Math.min(18, Math.round(zoom)))), size: `${Math.round(w)},${Math.round(h)}` });
  if (marker) p.set("marker", `point:${lng.toFixed(6)} ${lat.toFixed(6)}`);
  return "https://api.vworld.kr/req/image?" + p.toString();
}
function vwStaticImage(m) {
  const c = m.getCenter(), z = m.getZoom(), sz = m.getSize();
  const w = Math.min(1024, sz.x), h = Math.min(1024, sz.y);
  const sat = Object.entries(m._baseTiles || {}).some(([n, l]) => /위성/.test(n) && m.hasLayer(l));
  const url = vwStaticUrl(c.lat, c.lng, z, w, h, sat ? "PHOTO_HYBRID" : "GRAPHIC", true);
  let box = document.getElementById("vwImgBox");
  if (box) box.remove();
  box = document.createElement("div");
  box.id = "vwImgBox";
  box.style.cssText = "position:fixed;inset:0;z-index:10000;background:rgba(0,0,0,.75);display:flex;align-items:center;justify-content:center;padding:12px;";
  box.innerHTML = `<div style="background:#fff;border-radius:12px;padding:10px;max-width:96vw;max-height:94vh;overflow:auto;text-align:center;">
      <div style="font-weight:700;margin-bottom:6px;">🖼 지금 보이는 지도 그림</div>
      <img src="${url}" alt="지도 그림" style="max-width:100%;border-radius:8px;border:1px solid #ddd;" />
      <div class="muted" style="font-size:12px;margin:6px 0;">휴대폰은 그림을 길게 눌러 저장, PC는 오른쪽 클릭 → 이미지 저장하세요.</div>
      <a class="btn secondary small" href="${url}" target="_blank" rel="noopener">새 창에서 열기</a>
      <button type="button" class="btn small">닫기</button></div>`;
  box.querySelector("button").onclick = () => box.remove();
  box.addEventListener("click", e => { if (e.target === box) box.remove(); });
  document.body.appendChild(box);
}
function vwAddress(lat, lng) {
  const k = vworldKey();
  if (!k) return Promise.resolve("");
  return new Promise(res => {
    const cb = "__vwa" + Math.random().toString(36).slice(2);
    const s = document.createElement("script");
    const done = v => { clearTimeout(tm); try { delete window[cb]; } catch {} s.remove(); res(v); };
    const tm = setTimeout(() => done(""), 8000);
    window[cb] = d => {
      const r = d && d.response, list = (r && r.status === "OK" && r.result) || [];
      const road = list.find(x => x.type === "road"), parcel = list.find(x => x.type === "parcel");
      done([road && `🏠 ${esc(road.text)}`, parcel && `📌 지번 ${esc(parcel.text.split(" ").slice(-2).join(" "))}`, (road || parcel) && (road || parcel).zipcode && `✉ 우편번호 ${esc((road || parcel).zipcode)}`].filter(Boolean).join("<br>"));
    };
    s.onerror = () => done("");
    const q = new URLSearchParams({ service: "address", request: "getAddress", version: "2.0", crs: "epsg:4326", point: `${lng},${lat}`, format: "json", type: "both", zipcode: "true", simple: "false", key: k, callback: cb });
    s.src = "https://api.vworld.kr/req/address?" + q.toString();
    document.head.appendChild(s);
  });
}


// =====================================================================
// 🧭 길찾기 결과 화면 (네이버 길찾기 스타일): 정렬 탭 · 구간 막대 · 타임라인
// =====================================================================
const NV_KIND_COLOR = { "1": "#e5484d", "2": "#1f6feb", "3": "#2b9a3e", "4": "#e8a400", "5": "#7c3aed" };
const NV_SUBWAY = "#009088";
function planLineColor(ln) { return isSub(ln) ? NV_SUBWAY : (NV_KIND_COLOR[String(ln.line.LINE_KIND)] || "#1f6feb"); }
const nvBadge = (ln, big) => `<span class="nv-badge${big ? " big" : ""}" style="background:${planLineColor(ln)};">${isSub(ln) ? "🚇 1호선" : `🚌 ${esc(ln.line.LINE_NAME)}번`}</span>`;
(() => {
  const st = document.createElement("style");
  st.textContent = `
  .nv-head{display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin:4px 0 8px;}
  .nv-od{font-size:14px;font-weight:700;} .nv-od .muted{font-weight:400;}
  .nv-tabs{display:flex;gap:0;border-bottom:1px solid var(--border);margin-bottom:4px;overflow-x:auto;}
  .nv-tab{border:none;background:none;padding:9px 12px;font-size:14px;color:var(--muted);cursor:pointer;border-bottom:3px solid transparent;white-space:nowrap;font-weight:600;}
  .nv-tab.on{color:var(--text,#111);border-bottom-color:#03c75a;font-weight:800;}
  .nv-card{border:1px solid var(--border);border-radius:14px;padding:14px 14px 10px;margin-top:10px;background:var(--card,#fff);cursor:pointer;transition:box-shadow .15s,border-color .15s;}
  .nv-card:hover{box-shadow:0 2px 10px rgba(0,0,0,.08);}
  .nv-card.sel{border-color:#03c75a;box-shadow:0 0 0 2px rgba(3,199,90,.22);}
  .nv-top{display:flex;align-items:baseline;gap:10px;flex-wrap:wrap;}
  .nv-min{font-size:27px;font-weight:800;letter-spacing:-.5px;line-height:1.1;}
  .nv-min small{font-size:16px;font-weight:700;margin-left:1px;}
  .nv-arr{font-size:14px;color:var(--muted);}
  .nv-tags{margin-left:auto;display:flex;gap:4px;flex-wrap:wrap;}
  .nv-tags span{font-size:11px;padding:2px 8px;border-radius:10px;background:#e6f9ee;color:#08883f;font-weight:800;}
  .nv-sub{color:var(--muted);font-size:13px;margin:3px 0 10px;}
  .nv-sub b{color:var(--text,#111);font-weight:700;}
  .nv-bar{display:flex;height:24px;border-radius:12px;overflow:hidden;gap:2px;background:#f1f3f5;}
  .nv-seg{display:flex;align-items:center;justify-content:center;font-size:11px;font-weight:800;color:#fff;min-width:24px;white-space:nowrap;overflow:hidden;padding:0 4px;}
  .nv-seg.walk{background:#dde1e6;color:#59606a;} .nv-seg.wait{background:#fff3bf;color:#8a6d00;}
  .nv-rides{margin-top:10px;display:flex;flex-direction:column;gap:7px;}
  .nv-ride{display:flex;align-items:center;gap:8px;font-size:14px;flex-wrap:wrap;}
  .nv-badge{display:inline-flex;align-items:center;padding:2px 8px;border-radius:6px;color:#fff;font-weight:800;font-size:13px;line-height:1.4;white-space:nowrap;}
  .nv-badge.big{font-size:14px;padding:3px 10px;}
  .nv-rt{font-size:12.5px;color:#e03131;font-weight:700;}
  .nv-more{display:flex;justify-content:space-between;align-items:center;margin-top:10px;padding-top:8px;border-top:1px solid var(--border);font-size:13px;}
  .nv-more button{border:none;background:none;color:var(--primary);font-weight:700;cursor:pointer;font-size:13px;padding:4px 0;}
  .nv-tl{margin-top:6px;}
  .nv-row{display:flex;gap:10px;}
  .nv-rail{width:20px;display:flex;flex-direction:column;align-items:center;flex-shrink:0;}
  .nv-dot{width:14px;height:14px;border-radius:50%;border:3px solid;background:#fff;margin-top:3px;flex-shrink:0;}
  .nv-dot.fill{background:currentColor;}
  .nv-line{flex:1;width:5px;border-radius:3px;margin:2px 0;min-height:18px;}
  .nv-line.walk{width:3px;background:repeating-linear-gradient(#b8bec6 0 4px,transparent 4px 8px) !important;}
  .nv-body{flex:1;padding-bottom:12px;font-size:14px;}
  .nv-body .t{font-weight:700;} .nv-body .s{color:var(--muted);font-size:12.5px;margin-top:2px;}
  .nv-stops{font-size:12.5px;color:var(--muted);line-height:1.9;margin-top:4px;}
  .nv-note{font-size:12px;color:var(--muted);margin-top:8px;}
  `;
  document.head.appendChild(st);
})();

function nvSorted(kind) {
  const all = planState.allResults || planState.results || [];
  const real = all.filter(j => !j.walkOnly && !j.taxiOnly), extra = all.filter(j => j.walkOnly);
  const by = {
    best: [...real].sort((a, b) => (a.total + a.transfers * 4 + a.walk / 150) - (b.total + b.transfers * 4 + b.walk / 150)),
    time: [...real].sort((a, b) => a.total - b.total),
    xfer: [...real].sort((a, b) => a.transfers - b.transfers || a.total - b.total),
    walk: [...real].sort((a, b) => a.walk - b.walk || a.total - b.total),
    sub: real.filter(j => j.legs.some(l => l.type === "bus" && isSub(l.ln))).sort((a, b) => a.total - b.total)
  }[kind] || real;
  return by; // 걸어서만 가는 경로는 대중교통 결과에 넣지 않아요 (🚶 도보 탭에서 볼 수 있어요)
}
function nvRender(kind) {
  planState.nvKind = kind;
  const sorted = nvSorted(kind);
  const list = [...sorted.filter(j => !j.offHours), ...sorted.filter(j => j.offHours)];
  planState.results = list;
  const all = planState.allResults.filter(j => !j.walkOnly && !j.taxiOnly);
  const fastest = [...all].filter(j => !j.offHours).sort((a, b) => a.total - b.total)[0];
  const leastWalk = [...all].sort((a, b) => a.walk - b.walk)[0];
  const fewestX = [...all].sort((a, b) => a.transfers - b.transfers || a.total - b.total)[0];
  const box = $("nvList");
  if (!box) return;
  box.innerHTML = list.length ? list.map((j, i) => {
    const tags = [];
    if (j === fastest) tags.push("최소시간");
    if (j === fewestX && fewestX.transfers < (fastest ? fastest.transfers : 9)) tags.push("최소환승");
    if (j === leastWalk && j !== fastest) tags.push("최소도보");
    if (j.offHours) tags.splice(0, tags.length, `🌙 ${j.offHours}`);
    return planCardHtml(j, i, tags);
  }).join("") : `<p class="muted" style="padding:16px 4px;">${all.length ? "이 조건에 맞는 경로가 없어요." : "버스·지하철로 가는 경로가 없어요. 가까운 거리라면 위쪽 🚶 <b>도보</b>를 눌러 걸어가는 길을 확인해 보세요."}</p>`;
  document.querySelectorAll(".nv-tab").forEach(b => b.classList.toggle("on", b.dataset.k === kind));
  planState.scrollOnShow = false;
  if (list.length) planShowOnMap(0);
  list.forEach((j, i) => planLoadRealtime(j, i));
}

function planRenderLocal(warn, straight, pre) {
  const out = $("shortestResult");
  if (typeof planHistorySave === "function") planHistorySave();
  const { list: all, accessM } = pre || localRoutes(planState.start, planState.end);
  const walkOnly = { walkOnly: true, walk: walkM(straight), total: walkMin(straight), transfers: 0, buses: 0, ride: 0, wait: 0, legs: [] };
  const taxi = taxiJourney(straight);
  const extras = [];
  if (!all.length || (straight < 1500)) extras.push(walkOnly);
  // 비슷한 경로 정리 (같은 버스 조합은 하나만)
  const seen = new Set();
  const uniq = [...all].sort((a, b) => a.total - b.total).filter(j => {
    const k = j.legs.filter(l => l.type === "bus").map(l => lineName(l.ln)).join(">");
    if (seen.has(k)) return false; seen.add(k); return true;
  }).slice(0, 8);
  // 지금 안 다니는 버스·지하철 경로는 표시하고 뒤로 보내요
  uniq.forEach(j => { j.offHours = planOffHours(j); });
  const runNow = uniq.filter(j => !j.offHours);
  planState.allResults = [...uniq, ...extras];
  planState.noRunNow = uniq.length > 0 && !runNow.length;
  const far = accessM > 1000 ? `<div class="status-note">가까운 정류장이 없어서 <strong>${accessM / 1000}km</strong> 안의 정류장·역까지 넓혀서 찾았어요.</div>` : "";
  const none = !all.length ? `<div class="status-note err">이용할 수 있는 버스·지하철 경로를 찾지 못했어요. 위의 🚶 도보나 🚗 자동차 탭을 이용해 주세요.</div>`
    : planState.noRunNow ? `<div class="status-note err">🌙 지금은 버스·지하철 운행 시간이 아니에요. 위의 🚗 자동차 탭을 보거나, 아래 첫차 경로를 참고하세요.</div>` : "";
  out.innerHTML = warn + far + none + `
    <div class="nv-head"><div class="nv-od">🟢 ${esc(planState.start.name)} <span class="muted">→</span> 🔴 ${esc(planState.end.name)} <span class="muted" style="font-size:12px;">· 직선 ${fmtM(straight)}</span></div></div>
    ${all.length ? `<div class="nv-tabs">
      <button type="button" class="nv-tab" data-k="best">추천순</button><button type="button" class="nv-tab" data-k="time">최소시간</button>
      <button type="button" class="nv-tab" data-k="xfer">최소환승</button><button type="button" class="nv-tab" data-k="walk">최소도보</button>
      ${uniq.some(j => j.legs.some(l => l.type === "bus" && isSub(l.ln))) ? `<button type="button" class="nv-tab" data-k="sub">🚇 지하철 포함</button>` : ""}</div>` : ""}
    <div id="nvList"></div>
    <p class="nv-note">* 시간은 배차간격·거리로 계산한 예상값이고, 첫 번째로 탈 버스는 실시간 도착 정보를 함께 보여 줘요.</p>`;
  out.querySelectorAll(".nv-tab").forEach(b => b.onclick = () => nvRender(b.dataset.k));
  nvRender(all.length ? "best" : "time");
}

function planCardHtml(j, i, tags) {
  const arrive = new Date(Date.now() + j.total * 60000);
  const top = `<div class="nv-top"><div class="nv-min">${Math.floor(j.total / 60) ? `${Math.floor(j.total / 60)}<small>시간</small> ` : ""}${Math.round(j.total % 60)}<small>분</small></div>
    <div class="nv-arr">${hhmm(arrive)} 도착</div>
    <div class="nv-tags">${(tags || []).map(t => `<span>${esc(t)}</span>`).join("")}</div></div>`;
  const sel = typeof i === "number" ? i : 0;
  const wrap = (inner, extraAttr = "") => `<div class="nv-card" data-plan-card="${i}" ${extraAttr} onclick="if(!event.target.closest('button,a,summary,details')) planShowOnMap(${sel})">${inner}</div>`;
  if (j.taxiOnly) return wrap(`${top}<div class="nv-sub">🚕 <b>택시</b> · 도로 약 ${(j.road / 1000).toFixed(1)}km · 교통 상황에 따라 달라져요</div>
    <div class="nv-bar"><div class="nv-seg" style="flex:1;background:#f59f00;">🚕 택시 ${fmtMin(j.total)}</div></div>`);
  if (j.walkOnly) return wrap(`${top}<div class="nv-sub">🚶 <b>도보</b> ${fmtM(j.walk)}</div>
    <div class="nv-bar"><div class="nv-seg walk" style="flex:1;">🚶 걸어서 ${fmtMin(j.total)}</div></div>`);
  const walkMinT = Math.round(j.walk / WALK_MPM);
  const sub = `<div class="nv-sub">도보 <b>${walkMinT}분</b> · ${j.transfers ? `환승 <b>${j.transfers}회</b>` : "<b>환승 없음</b>"} · 기다림 약 ${Math.round(j.wait)}분</div>`;
  // 구간 막대
  const segs = [];
  j.legs.forEach(l => {
    if ((l.type === "access" || l.type === "egress" || l.type === "xfer") && l.d >= 30) segs.push({ m: walkMin(l.d), cls: "walk", t: `🚶${Math.max(1, Math.round(walkMin(l.d)))}분`, full: `🚶 도보 ${Math.max(1, Math.round(walkMin(l.d)))}분` });
    else if (l.type === "bus") {
      const nm = isSub(l.ln) ? "🚇1호선" : esc(l.ln.line.LINE_NAME);
      const no = isSub(l.ln) ? "1호선" : `${esc(l.ln.line.LINE_NAME)}번`;
      segs.push({ m: l.minutes + l.wait, c: planLineColor(l.ln), cls: "bus", t: `${isSub(l.ln) ? "🚇" : "🚌"}(${no}) ${Math.round(l.minutes)}분`, full: `${isSub(l.ln) ? "🚇" : "🚌"} (${no}) ${Math.round(l.minutes)}분` });
    }
  });
  const sum = segs.reduce((a, s) => a + s.m, 0) || 1;
  const bar = `<div class="nv-bar">${segs.map(s => `<div class="nv-seg ${s.cls || ""}" style="flex:${Math.max(s.m, sum * (s.cls === "bus" ? 0.24 : 0.07))};${s.c ? `background:${s.c};` : ""}" title="${s.full}">${s.m >= sum * 0.28 ? s.full : s.t}</div>`).join("")}</div>`;
  // 타는 곳 요약
  const buses = j.legs.filter(l => l.type === "bus");
  const firstBus = buses.find(l => !isSub(l.ln));
  const walkBefore = l => { const k = j.legs.indexOf(l), p = j.legs[k - 1]; return p && (p.type === "access" || p.type === "xfer") && p.d >= 30 ? `<span class="muted" style="font-size:12px;white-space:nowrap;">🚶 ${Math.max(1, Math.round(walkMin(p.d)))}분 →</span>` : ""; };
  const eg = j.legs.find(l => l.type === "egress" && l.d >= 30);
  const rides = `<div class="nv-rides">${buses.map((l, k) => `<div class="nv-ride">${walkBefore(l)}${nvBadge(l.ln)}<span class="nv-time">⏱ ${Math.max(1, Math.round(l.minutes))}분</span><span><b>${esc(l.stops[0].BUSSTOP_NAME)}</b>${isSub(l.ln) && !/역$/.test(l.stops[0].BUSSTOP_NAME) ? "역" : ""} 승차</span>
      <span class="nv-cnt">· ${l.stops.length - 1}${isSub(l.ln) ? "개 역" : "정류장"} 이동</span>
      ${l === firstBus ? `<span class="nv-rt" data-plan-rt="${i}"></span>` : ""}</div>`).join("")}${eg ? `<div class="nv-ride"><span class="muted" style="font-size:12.5px;">하차 후 🚶 도보 ${Math.max(1, Math.round(walkMin(eg.d)))}분 (${fmtM(walkM(eg.d))}) → 🔴 도착</span></div>` : ""}</div>`;
  // 상세 타임라인
  const rows = [];
  const row = (dotColor, title, body, lineColor, walkLine, fill) => rows.push({ dotColor, title, body, lineColor, walkLine, fill });
  const pname = s => s.isSubway && !/역$/.test(s.BUSSTOP_NAME) ? `${esc(s.BUSSTOP_NAME)}역` : esc(s.BUSSTOP_NAME);
  const acc = j.legs.find(l => l.type === "access");
  row("#03c75a", `출발 · ${esc(planState.start.name)}`, acc && acc.d >= 30 ? `도보 ${fmtMin(walkMin(acc.d))} · ${fmtM(walkM(acc.d))}` : "", null, true, true);
  j.legs.forEach((l, k) => {
    if (l.type === "bus") {
      const c = planLineColor(l.ln), s0 = l.stops[0], s1 = l.stops[l.stops.length - 1];
      const info = state.stationById.get(String(s0.BUSSTOP_ID)) || s0;
      const dir = isSub(l.ln) ? `${esc(l.ln.line.dirName || "")}` : (info.NEXT_BUSSTOP ? `${esc(info.NEXT_BUSSTOP)} 방면` : (l.stops[1] ? `${esc(l.stops[1].BUSSTOP_NAME)} 방면` : ""));
      const prevBus = k > 0 && j.legs[k - 1].type === "bus";
      row(c, `${prevBus ? `<span style="color:#b45309;">환승</span> · ` : ""}${pname(s0)} ${nvBadge(l.ln, true)} 승차`,
        `${dir}${info.ARS_ID && !isSub(l.ln) ? ` · 정류장 ${esc(info.ARS_ID)}` : ""} · 배차 ${esc(l.ln.line.RUN_INTERVAL || "?")}분${l === firstBus ? `<div class="nv-rt" data-plan-rt="${i}" style="margin-top:2px;"></div>` : ""}
         <details style="margin-top:4px;"><summary class="muted" style="cursor:pointer;font-size:12.5px;">${l.stops.length - 1}${isSub(l.ln) ? "개 역" : "개 정류장"} 이동 · ${fmtMin(l.minutes)}</summary>
         <div class="nv-stops">${l.stops.map((s, x) => x === 0 || x === l.stops.length - 1 ? `<b style="color:var(--text,#111);">${esc(s.BUSSTOP_NAME)}</b>` : esc(s.BUSSTOP_NAME)).join(" · ")}</div></details>`, c, false);
      const nx = j.legs[k + 1];
      const walkAfter = nx && (nx.type === "xfer" || nx.type === "egress") && nx.d >= 30;
      row(c, `${pname(s1)} 하차`, walkAfter ? `${nx.type === "xfer" ? "환승 " : ""}도보 ${fmtMin(walkMin(nx.d))} · ${fmtM(walkM(nx.d))}${nx.type === "xfer" && nx.from.BUSSTOP_NAME === nx.to.BUSSTOP_NAME ? " (길 건너편)" : ""}` : (nx && nx.type === "bus" ? "같은 곳에서 갈아타요" : ""), walkAfter ? null : (nx && nx.type === "bus" ? "#b45309" : null), true);
    }
  });
  row("#e03131", `도착 · ${esc(planState.end.name)}`, "", null, false, true);
  const tl = `<div class="nv-tl">${rows.map((r, x) => `<div class="nv-row"><div class="nv-rail"><div class="nv-dot${r.fill ? " fill" : ""}" style="border-color:${r.dotColor};color:${r.dotColor};"></div>
      ${x < rows.length - 1 ? `<div class="nv-line${r.walkLine && !r.lineColor ? " walk" : ""}" style="background:${r.lineColor || "transparent"};"></div>` : ""}</div>
      <div class="nv-body"><div class="t">${r.title}</div>${r.body ? `<div class="s">${r.body}</div>` : ""}</div></div>`).join("")}</div>`;
  const open = i === 0;
  return wrap(`${top}${sub}${bar}${rides}
    <div class="nv-more"><span class="muted">${buses.map(l => isSub(l.ln) ? "지하철" : `${esc(l.ln.line.LINE_NAME)}번`).join(" → ")}</span>
      <button type="button" onclick="const c=this.closest('.nv-card');const t=c.querySelector('.nv-tl-wrap');t.hidden=!t.hidden;this.textContent=t.hidden?'상세 경로 ▾':'접기 ▴';">${open ? "접기 ▴" : "상세 경로 ▾"}</button></div>
    <div class="nv-tl-wrap" ${open ? "" : "hidden"}>${tl}</div>`);
}

async function planLoadRealtime(j, i) {
  const bus = j.legs && j.legs.find(l => l.type === "bus" && !isSub(l.ln));
  const boxes = document.querySelectorAll(`[data-plan-rt="${i}"]`);
  if (!bus || !boxes.length || state.usingMock) return;
  const put = h => boxes.forEach(b => b.innerHTML = h);
  if (j._rt && Date.now() - j._rtAt < 30000) { put(j._rt); return; }
  put(`<span class="muted" style="font-weight:400;">실시간 확인 중...</span>`);
  try {
    const list = bisList(await callBis("arriveInfo", { BUSSTOP_ID: bus.stops[0].BUSSTOP_ID }), "ARRIVE_LIST")
      .filter(a => String(a.LINE_ID) === String(bus.ln.line.LINE_ID) || String(a.LINE_NAME) === String(bus.ln.line.LINE_NAME))
      .sort((a, b) => Number(a.REMAIN_MIN) - Number(b.REMAIN_MIN));
    j._rt = list.length
      ? `${list.slice(0, 2).map(a => (String(a.ARRIVE_FLAG) === "1" || Number(a.REMAIN_MIN) <= 1) ? "곧 도착" : `${esc(a.REMAIN_MIN)}분`).join(" · ")} <span style="font-weight:400;color:var(--muted);">(${esc(list[0].REMAIN_STOP)}정류장 전)</span>`
      : `<span style="font-weight:400;color:var(--muted);">실시간 정보 없음</span>`;
    j._rtAt = Date.now();
    put(j._rt);
  } catch { put(""); }
}


// =====================================================================
// 🕘 길찾기 검색 내역: 자동 저장 · 다시 찾기 · 하나씩/전체 삭제 (이 기기에만 저장)
// =====================================================================
const PLAN_HIST_KEY = "gjbis_plan_history";
function planHistLoad() { try { return JSON.parse(localStorage.getItem(PLAN_HIST_KEY) || "[]"); } catch { return []; } }
function planHistStore(list) { try { localStorage.setItem(PLAN_HIST_KEY, JSON.stringify(list.slice(0, 30))); } catch {} }
function planHistorySave() {
  const s = planState.start, e = planState.end;
  if (!s || !e) return;
  const pt = p => ({ lat: +(+p.lat).toFixed(6), lng: +(+p.lng).toFixed(6), name: String(p.name || "").slice(0, 60) });
  const item = { s: pt(s), e: pt(e), at: Date.now() };
  const same = x => x.s.name === item.s.name && x.e.name === item.e.name && Math.abs(x.s.lat - item.s.lat) < 1e-4 && Math.abs(x.e.lat - item.e.lat) < 1e-4;
  const list = planHistLoad().filter(x => !same(x));
  list.unshift(item);
  planHistStore(list);
  planHistoryRender();
}
function planHistoryDelete(k) {
  const list = planHistLoad();
  list.splice(k, 1);
  planHistStore(list);
  planHistoryRender();
}
function planHistoryClear() {
  if (!confirm("길찾기 검색 내역을 모두 지울까요? 지운 내역은 되돌릴 수 없어요.")) return;
  planHistStore([]);
  planHistoryRender();
}
function planHistoryUse(k) {
  const x = planHistLoad()[k];
  if (!x) return;
  planEnsureMap();
  planState.start = planState.end = null;
  planSetPoint("start", { lat: x.s.lat, lng: x.s.lng }, x.s.name);
  planSetPoint("end", { lat: x.e.lat, lng: x.e.lng }, x.e.name);
  findShortestRoute();
  $("shortestResult").scrollIntoView({ behavior: "smooth", block: "start" });
}
function planHistoryRender() {
  const box = document.getElementById("planHistory");
  if (!box) return;
  const list = planHistLoad();
  const ago = t => { const m = Math.round((Date.now() - t) / 60000); return m < 1 ? "방금" : m < 60 ? `${m}분 전` : m < 1440 ? `${Math.round(m / 60)}시간 전` : `${new Date(t).getMonth() + 1}/${new Date(t).getDate()}`; };
  const open = box.dataset.open === "1";
  box.innerHTML = !list.length ? "" : `
    <div style="display:flex; justify-content:space-between; align-items:center; margin:10px 0 4px;">
      <strong style="font-size:15px;">🕘 최근 길찾기 <span class="muted" style="font-weight:400; font-size:12px;">${list.length}개</span></strong>
      <span><button type="button" class="btn secondary small" onclick="planHistoryClear()">🗑 전체 삭제</button></span>
    </div>
    <div style="display:flex; flex-direction:column; gap:4px;">
      ${list.slice(0, open ? 30 : 5).map((x, k) => `
        <div style="display:flex; align-items:center; gap:6px; border:1px solid var(--border); border-radius:10px; padding:7px 10px;">
          <button type="button" onclick="planHistoryUse(${k})" title="이 경로 다시 찾기" style="flex:1; text-align:left; border:none; background:none; cursor:pointer; font-size:14px; padding:0; color:inherit; min-width:0;">
            <span style="color:#03c75a;">●</span> ${esc(x.s.name)} <span class="muted">→</span> <span style="color:#e03131;">●</span> ${esc(x.e.name)}
            <span class="muted" style="font-size:12px; margin-left:4px;">${ago(x.at)}</span>
          </button>
          <button type="button" onclick="planHistoryDelete(${k})" title="이 내역 삭제" style="border:none; background:none; cursor:pointer; font-size:16px; color:var(--muted); padding:2px 6px;">✕</button>
        </div>`).join("")}
    </div>
    ${list.length > 5 ? `<button type="button" class="btn secondary small" style="margin-top:6px;" onclick="const b=document.getElementById('planHistory'); b.dataset.open=b.dataset.open==='1'?'0':'1'; planHistoryRender();">${open ? "접기" : `더 보기 (${list.length - 5}개)`}</button>` : ""}
    <div class="muted" style="font-size:11px; margin-top:4px;">검색 내역은 이 기기(브라우저)에만 저장돼요.</div>`;
}
(() => {
  const res = document.getElementById("shortestResult");
  if (res && !document.getElementById("planHistory")) {
    const d = document.createElement("div");
    d.id = "planHistory";
    res.before(d);
    planHistoryRender();
  }
})();


// =====================================================================
// 🚏 지도 위 버스정류장 표시: 동그라미 → 버스 정류장 표지판 아이콘
// =====================================================================
function busSignSvg(c, w, h) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 24 34" style="display:block;filter:drop-shadow(0 1px 1.5px rgba(0,0,0,.45));">
    <rect x="10.8" y="15" width="2.4" height="18" rx="1" fill="#4b5563"/>
    <ellipse cx="12" cy="33" rx="4" ry="1" fill="rgba(0,0,0,.25)"/>
    <rect x="1.5" y="1" width="21" height="17" rx="3.5" fill="${c}" stroke="#fff" stroke-width="1.6"/>
    <rect x="6" y="4" width="12" height="10" rx="2.2" fill="#fff"/>
    <rect x="7.4" y="5.4" width="9.2" height="4" rx=".8" fill="${c}"/>
    <rect x="7.4" y="10.3" width="2.2" height="1.4" rx=".5" fill="${c}"/>
    <rect x="14.4" y="10.3" width="2.2" height="1.4" rx=".5" fill="${c}"/>
    <rect x="7.2" y="14" width="2" height="1.6" rx=".5" fill="#fff"/>
    <rect x="14.8" y="14" width="2" height="1.6" rx=".5" fill="#fff"/>
  </svg>`;
}
function busSignIcon(c, big) {
  const w = big ? 30 : 20, h = Math.round(w * 34 / 24);
  return L.divIcon({ className: "", html: busSignSvg(c, w, h), iconSize: [w, h], iconAnchor: [w / 2, h - 1], popupAnchor: [0, -h + 4], tooltipAnchor: [w / 2, -h / 2] });
}
function addStopMarker(layer, s, style) {
  const ll = stopLatLng(s);
  if (!ll) return null;
  const big = ((style && style.radius) || 6) >= 7;
  const fc = style && style.fillColor && !/^#fff(fff)?$/i.test(style.fillColor) ? style.fillColor : null;
  const c = big ? "#1f6feb" : (fc || (style && style.color) || "#1f6feb");
  const mk = L.marker(ll, { icon: busSignIcon(c, big), zIndexOffset: big ? 400 : 0, riseOnHover: true }).addTo(layer);
  if (s.BUSSTOP_NAME) mk.bindTooltip(esc(s.BUSSTOP_NAME), { direction: "top", offset: [0, -6], className: "poi-tip" });
  mk.bindPopup(() => stopPopupHtml(s));
  mk.on("popupopen", () => fillPopupArrivals(s.BUSSTOP_ID));
  return mk;
}


// =====================================================================
// 🗺 버스 위치(TAGO) 탭: 노선 진행 경로(방향 화살표) + 실시간 버스 위치 지도
// =====================================================================
const tagoMapState = { map: null, line: null, stops: [], timer: null, busLayer: null, buses: [], dir: 0, last: [] };
const tagoDirOf = (stops, b) => { const k = stops.findIndex(s => String(s.SEQ) === String(b.SEQ)); return k >= 0 && k >= tagoSplit(stops) && tagoSplit(stops) < stops.length - 1 ? 1 : 0; };
function tagoBearing(a, b) {
  const y = (b[1] - a[1]) * Math.cos(a[0] * Math.PI / 180), x = b[0] - a[0];
  return (Math.atan2(y, x) * 180 / Math.PI + 360) % 360; // 북쪽 0도, 시계 방향
}
function tagoSplit(stops) {
  const t = stops.findIndex(s => Number(s.RETURN_FLAG) === 3);
  return t > 0 && t < stops.length - 1 ? t : stops.length - 1;
}
const TAGO_DIR_COLOR = ["#1f6feb", "#f76707"];
function tagoBusIcon(c) {
  return L.divIcon({ className: "", iconSize: [34, 34], iconAnchor: [17, 17], popupAnchor: [0, -16],
    html: `<div style="width:34px;height:34px;border-radius:50%;background:${c};border:3px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,.45);display:flex;align-items:center;justify-content:center;font-size:17px;">🚌</div>` });
}
function tagoDrawRoute(line, stops) {
  const el = document.getElementById("tagoMap");
  if (!el || !window.L) return;
  if (tagoMapState.map) { try { tagoMapState.map.remove(); } catch {} tagoMapState.map = null; }
  const m = L.map(el).setView([35.1595, 126.8526], 12);
  addBaseLayers(m);
  L.control.scale({ imperial: false, position: "bottomleft" }).addTo(m);
  tagoMapState.map = m; tagoMapState.line = line; tagoMapState.stops = stops;
  addLocateButton(m, "tago");
  const lay = L.layerGroup().addTo(m);
  const pts = stops.map(s => stopLatLng(s));
  const turn = tagoSplit(stops);
  const parts = [[0, turn], [turn, stops.length - 1]];
  const all = [];
  const sel = tagoMapState.dir;
  parts.forEach(([a, b], d) => {
    if (sel !== "all" && sel !== d) return;
    const path = pts.slice(a, b + 1).filter(Boolean);
    if (path.length < 2) return;
    all.push(...path);
    L.polyline(path, { color: "#fff", weight: 9, opacity: 0.9 }).addTo(lay);
    L.polyline(path, { color: TAGO_DIR_COLOR[d], weight: 5, opacity: 0.95 }).addTo(lay)
      .bindTooltip(`${d ? "②" : "①"} ${esc(stops[a].BUSSTOP_NAME)} → ${esc(stops[b].BUSSTOP_NAME)} 방향`, { sticky: true });
    // 진행 방향 화살표 (약 5정류장마다)
    for (let k = a + 2; k < b; k += 5) {
      const p = pts[k], q = pts[k + 1];
      if (!p || !q) continue;
      const mid = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2], deg = tagoBearing(p, q);
      L.marker(mid, { interactive: false, zIndexOffset: 200, icon: L.divIcon({ className: "", iconSize: [18, 18], iconAnchor: [9, 9],
        html: `<div style="width:18px;height:18px;border-radius:50%;background:${TAGO_DIR_COLOR[d]};color:#fff;display:flex;align-items:center;justify-content:center;font-size:11px;font-weight:900;transform:rotate(${deg - 90}deg);box-shadow:0 0 0 2px #fff;">➤</div>` }) }).addTo(lay);
    }
  });
  // 정류장 표지판 (기점·회차·종점은 크게)
  stops.forEach((s, k) => {
    const p = pts[k];
    if (!p) return;
    if (sel !== "all" && turn < stops.length - 1 && (sel === 0 ? k > turn : k < turn)) return;
    const key = k === 0 || k === turn || k === stops.length - 1;
    const c = k <= turn ? TAGO_DIR_COLOR[0] : TAGO_DIR_COLOR[1];
    const mk = L.marker(p, { icon: busSignIcon(key ? "#111827" : c, key), zIndexOffset: key ? 300 : 0 }).addTo(lay);
    mk.bindTooltip(`${k + 1}. ${esc(s.BUSSTOP_NAME)}${k === 0 ? " (기점)" : k === turn && turn < stops.length - 1 ? (sel === "all" ? " (회차)" : sel === 0 ? " (종점)" : " (기점)") : k === stops.length - 1 ? " (종점)" : ""}`, { direction: "top", offset: [0, -8], className: "poi-tip", permanent: key });
    mk.bindPopup(() => stopPopupHtml(state.stationById.get(String(s.BUSSTOP_ID)) || s));
    mk.on("popupopen", () => fillPopupArrivals(s.BUSSTOP_ID));
  });
  tagoMapState.busLayer = L.layerGroup().addTo(m);
  if (all.length) m.fitBounds(all, { padding: [24, 24] });
  setTimeout(() => m.invalidateSize(), 80);
}
function tagoDrawBuses(buses) {
  const m = tagoMapState.map, stops = tagoMapState.stops;
  if (!m || !tagoMapState.busLayer) return;
  tagoMapState.busLayer.clearLayers();
  tagoMapState.buses = [];
  const turn = tagoSplit(stops);
  const bySeq = new Map(stops.map((s, k) => [String(s.SEQ), k]));
  buses.forEach((b, i) => {
    let k = bySeq.get(String(b.SEQ));
    if (k === undefined) k = stops.findIndex(s => String(s.BUSSTOP_ID) === String(b.CURR_STOP_ID));
    const s = stops[k] || state.stationById.get(String(b.CURR_STOP_ID));
    let ll = stopLatLng(s || { BUSSTOP_ID: b.CURR_STOP_ID });
    if (!ll) return;
    // 다음 정류장 쪽으로 살짝 옮겨서 '가는 중'으로 보이게
    const nx = k >= 0 ? stopLatLng(stops[k + 1]) : null;
    if (nx) ll = [ll[0] + (nx[0] - ll[0]) * 0.3, ll[1] + (nx[1] - ll[1]) * 0.3];
    const d = k >= 0 && k >= turn && turn < stops.length - 1 ? 1 : 0;
    if (tagoMapState.dir !== "all" && tagoMapState.dir !== d) return;
    const next = k >= 0 && stops[k + 1] ? stops[k + 1].BUSSTOP_NAME : "";
    const end = d ? stops[stops.length - 1].BUSSTOP_NAME : stops[turn].BUSSTOP_NAME;
    const mk = L.marker(ll, { icon: tagoBusIcon(TAGO_DIR_COLOR[d]), zIndexOffset: 1000 }).addTo(tagoMapState.busLayer)
      .bindPopup(`<strong>🚌 ${esc(tagoMapState.line.LINE_NAME)}번 ${esc(b.CARNO || "")}</strong><br>
        지금: <b>${esc(s ? s.BUSSTOP_NAME : "-")}</b> 지나는 중${next ? `<br>다음: ${esc(next)}` : ""}<br>
        <span class="muted">${esc(end)} 방면${String(b.LOW_BUS) === "1" ? " · ♿ 저상버스" : ""}</span>`);
    tagoMapState.buses[i] = mk;
  });
}
function tagoFocusBus(i) {
  const mk = tagoMapState.buses[i];
  if (!mk || !tagoMapState.map) return;
  document.getElementById("tagoMap").scrollIntoView({ behavior: "smooth", block: "center" });
  tagoMapState.map.setView(mk.getLatLng(), 16);
  mk.openPopup();
}
async function tagoRefreshBuses() {
  const line = tagoMapState.line;
  if (!line || !document.getElementById("tagoMap")) return;
  const tab = document.getElementById("tab-tago");
  if (tab && tab.classList.contains("hidden")) return;
  try {
    const buses = bisList(await callBis("busLocationInfo", { LINE_ID: line.LINE_ID }), "BUSLOCATION_LIST").sort((a, b) => Number(a.SEQ) - Number(b.SEQ));
    if (tagoMapState.line !== line) return;
    tagoMapState.last = buses;
    tagoDrawBuses(buses);
    tagoRenderList();
    const t = document.getElementById("tagoMapTime");
    if (t) t.textContent = `운행 ${buses.length}대 · ${new Date().toLocaleTimeString("ko-KR")} 기준`;
  } catch {}
}

async function tagoBisFallback(routeNo) {
  const box = $("tagoResult");
  const norm = v => String(v ?? "").replace(/\s+/g, "").replace(/번$/, "").toLowerCase();
  const line = state.lines.find(l => norm(l.LINE_NAME) === norm(routeNo))
    || state.lines.find(l => norm(l.LINE_NAME).includes(norm(routeNo)));
  $("tagoPick").classList.add("hidden");
  clearInterval(tagoMapState.timer);
  const note = `<details class="muted" style="font-size:12px; margin-top:8px;"><summary style="cursor:pointer;">왜 광주 BIS 정보로 보이나요?</summary>
    인증키에 「국토교통부_(TAGO)_버스노선정보」 서비스가 아직 활용신청되지 않았어요. 공공데이터포털(data.go.kr)에서 이 서비스를 검색해 「활용신청」을 누르면 TAGO 정보로 바뀝니다. 지금 보이는 위치 정보도 실시간이라 그대로 쓰셔도 돼요.</details>`;
  if (!line) {
    box.innerHTML = `<div class="status-note err">「${esc(routeNo)}」번 버스를 찾지 못했어요. 번호를 다시 확인하거나 위의 예시 버튼을 눌러 보세요.</div>` + note;
    return;
  }
  const lid = String(line.LINE_ID);
  box.innerHTML = `<p class="muted">${esc(lineLabel(line))} 버스 위치를 확인하는 중...</p>`;
  let stops = [], buses = [];
  try {
    stops = await getLineStops(lid);
    buses = state.usingMock
      ? (stops.length > 2 ? [{ CARNO: "광주77바0000(샘플)", CURR_STOP_ID: stops[1].BUSSTOP_ID, SEQ: stops[1].SEQ, LOW_BUS: "1" }] : [])
      : bisList(await callBis("busLocationInfo", { LINE_ID: lid }), "BUSLOCATION_LIST");
  } catch (err) {
    box.innerHTML = errorHtml("버스 위치를 불러오지 못했어요", err);
    return;
  }
  buses.sort((a, b) => Number(a.SEQ) - Number(b.SEQ));
  const turn = tagoSplit(stops);
  const idxBySeq = new Map(stops.map((s, k) => [String(s.SEQ), k]));
  const first = stops[0], mid = stops[turn], last = stops[stops.length - 1];
  box.innerHTML = `
    <div style="font-size:24px; font-weight:800; color:var(--primary);">${esc(lineLabel(line))} 버스</div>
    <div class="muted">${esc(line.DIR_UP_NAME)} ↔ ${esc(line.DIR_DOWN_NAME)}${line.RUN_INTERVAL ? ` · 배차 약 ${esc(line.RUN_INTERVAL)}분` : ""}${line.FIRST_RUN_TIME ? ` · 첫차 ${esc(line.FIRST_RUN_TIME)} · 막차 ${esc(line.LAST_RUN_TIME || "")}` : ""}</div>
    <div class="status-note ${buses.length ? "ok" : ""}" style="font-size:15px;">
      ${buses.length ? `지금 <strong>${buses.length}대</strong>가 운행 중이에요.` : "지금 운행 중인 버스가 없어요. (운행 시간이 아니거나 정보가 없음)"}
      <span class="muted" style="font-size:12px;"> · ${new Date().toLocaleTimeString("ko-KR")} 기준 (광주 BIS)</span>
    </div>
    ${stops.length > 1 && turn < stops.length - 1 ? `
    <div class="nv-tabs" id="tagoDirTabs" style="margin-top:10px;">
      <button type="button" class="nv-tab" data-d="0">① ${esc(first.BUSSTOP_NAME)} → ${esc(mid.BUSSTOP_NAME)} <span class="muted" style="font-weight:400;">${buses.filter(b => tagoDirOf(stops, b) === 0).length}대</span></button>
      <button type="button" class="nv-tab" data-d="1">② ${esc(mid.BUSSTOP_NAME)} → ${esc(last.BUSSTOP_NAME)} <span class="muted" style="font-weight:400;">${buses.filter(b => tagoDirOf(stops, b) === 1).length}대</span></button>
      <button type="button" class="nv-tab" data-d="all">양방향 함께</button>
    </div>` : ""}
    ${stops.length > 1 ? `
    <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:6px; margin-top:10px;">
      <strong style="font-size:16px;">🗺 노선 진행 경로와 버스 위치</strong>
      <label class="muted" style="font-size:13px;"><input type="checkbox" id="tagoAuto" checked /> 20초마다 자동 새로고침</label>
    </div>
    <div style="display:flex; gap:12px; flex-wrap:wrap; font-size:13px; margin:4px 0;">
      <span><span style="display:inline-block;width:22px;height:5px;border-radius:3px;background:${TAGO_DIR_COLOR[0]};vertical-align:middle;"></span> ① ${esc(first.BUSSTOP_NAME)} → ${esc(mid.BUSSTOP_NAME)}</span>
      ${turn < stops.length - 1 ? `<span><span style="display:inline-block;width:22px;height:5px;border-radius:3px;background:${TAGO_DIR_COLOR[1]};vertical-align:middle;"></span> ② ${esc(mid.BUSSTOP_NAME)} → ${esc(last.BUSSTOP_NAME)}</span>` : ""}
      <span class="muted">➤ 가는 방향 · 🚌 지금 버스 위치</span>
    </div>
    <div id="tagoMap" style="height:460px; border-radius:10px; border:1px solid var(--border); z-index:0;"></div>
    <div id="tagoMapTime" class="muted" style="font-size:12px; margin-top:4px;"></div>` : ""}
    <div id="tagoBusList" style="margin-top:10px;"></div>
    <div class="row" style="margin-top:12px;">
      <button class="btn" onclick="tagoFindRoute()">🔄 새로고침</button>
      <button class="btn secondary" onclick="showTab('tab-easy'); easyOpenLine('${esc(lid)}')">정류장별로 자세히 보기</button>
    </div>` + note;
  tagoMapState.line = line; tagoMapState.stops = stops; tagoMapState.last = buses;
  if (tagoMapState.lineId !== lid) { tagoMapState.dir = 0; tagoMapState.lineId = lid; }
  document.querySelectorAll("#tagoDirTabs .nv-tab").forEach(btn => btn.onclick = () => tagoSetDir(btn.dataset.d === "all" ? "all" : Number(btn.dataset.d)));
  tagoMarkDirTabs();
  tagoRenderList();
  if (stops.length > 1) {
    tagoDrawRoute(line, stops);
    tagoDrawBuses(buses);
    const t = document.getElementById("tagoMapTime");
    if (t) t.textContent = `운행 ${buses.length}대 · ${new Date().toLocaleTimeString("ko-KR")} 기준 · 버스를 누르면 지금 위치·다음 정류장이 나와요`;
    if (!state.usingMock) tagoMapState.timer = setInterval(() => { const cb = document.getElementById("tagoAuto"); if (cb && cb.checked) tagoRefreshBuses(); }, 20000);
  }
}
function tagoMarkDirTabs() {
  document.querySelectorAll("#tagoDirTabs .nv-tab").forEach(b => b.classList.toggle("on", String(b.dataset.d) === String(tagoMapState.dir)));
}
function tagoSetDir(d) {
  tagoMapState.dir = d;
  tagoMarkDirTabs();
  if (tagoMapState.line) { tagoDrawRoute(tagoMapState.line, tagoMapState.stops); tagoDrawBuses(tagoMapState.last); }
  tagoRenderList();
}
function tagoRenderList() {
  const box = document.getElementById("tagoBusList");
  const stops = tagoMapState.stops, buses = tagoMapState.last || [];
  if (!box || !stops.length) return;
  const turn = tagoSplit(stops), first = stops[0], mid = stops[turn], last = stops[stops.length - 1];
  const idx = new Map(stops.map((s, k) => [String(s.SEQ), k]));
  const item = (b, i) => {
    const k = idx.get(String(b.SEQ)), s = stops[k];
    const nm = s ? s.BUSSTOP_NAME : (state.stationById.get(String(b.CURR_STOP_ID))?.BUSSTOP_NAME || "-");
    const d = tagoDirOf(stops, b);
    const end = d ? last.BUSSTOP_NAME : mid.BUSSTOP_NAME;
    const left = k !== undefined ? (d ? stops.length - 1 - k : turn - k) : null;
    return `<div class="list-item" style="cursor:pointer;" onclick="tagoFocusBus(${i})"><div>
      <strong><span style="color:${TAGO_DIR_COLOR[d]};">●</span> 🚌 ${esc(b.CARNO || "운행 버스")}</strong>${String(b.LOW_BUS) === "1" ? ' <span class="muted" style="font-size:12px;">♿ 저상</span>' : ""}
      <div style="margin-top:4px;">지금 <strong>${esc(nm)}</strong> 근처 <span class="muted" style="font-size:12px;">(${esc(end)} 방면${left !== null && left >= 0 ? ` · ${left}정류장 남음` : ""})</span></div>
    </div><span class="muted" style="font-size:12px;">🗺 지도</span></div>`;
  };
  const groups = turn < stops.length - 1 ? [[0, `① ${first.BUSSTOP_NAME} → ${mid.BUSSTOP_NAME}`], [1, `② ${mid.BUSSTOP_NAME} → ${last.BUSSTOP_NAME}`]] : [[0, `${first.BUSSTOP_NAME} → ${last.BUSSTOP_NAME}`]];
  const sel = tagoMapState.dir;
  box.innerHTML = groups.filter(([d]) => sel === "all" || sel === d || groups.length === 1).map(([d, title]) => {
    const list = buses.map((b, i) => [b, i]).filter(([b]) => tagoDirOf(stops, b) === d);
    return `<div style="font-weight:800; margin:10px 0 4px; color:${TAGO_DIR_COLOR[d]};">${esc(title)} <span class="muted" style="font-weight:400; font-size:13px;">${list.length}대</span></div>` +
      (list.length ? list.map(([b, i]) => item(b, i)).join("") : `<p class="muted" style="font-size:13px;">이 방향으로 운행 중인 버스가 없어요.</p>`);
  }).join("");
}


// =====================================================================
// 📍 주변 정류장 찾기 (버스 위치 탭): 내 위치·장소·주소 주변 정류장, 지나는 버스, 실시간 도착
// =====================================================================
const nearState = { map: null, lay: null, center: null, list: [] };
async function nearLinesByStop() {
  if (nearState.byStop) return nearState.byStop;
  try { loadStopsFromStorage(); applyLineBundle(await loadLineBundle()); } catch {}
  const by = new Map();
  (state.lines || []).forEach(l => (state.lineStationsCache[String(l.LINE_ID)] || []).forEach(s => {
    const k = String(s.BUSSTOP_ID);
    if (!by.has(k)) by.set(k, new Map());
    by.get(k).set(String(l.LINE_ID), l);
  }));
  nearState.byStop = by;
  return by;
}
function nearUseMyLocation() {
  const out = $("nearResult");
  if (!navigator.geolocation) { out.innerHTML = `<p class="error">이 브라우저는 위치 기능을 지원하지 않아요.</p>`; return; }
  out.innerHTML = `<p class="muted">내 위치를 찾는 중이에요... 위치 권한을 물으면 「허용」을 눌러 주세요.</p>`;
  navigator.geolocation.getCurrentPosition(
    p => nearSearch({ lat: p.coords.latitude, lng: p.coords.longitude, name: "내 위치" }),
    e => { out.innerHTML = `<p class="error">${e.code === 1 ? "위치 권한이 꺼져 있어요. 주소창 왼쪽 자물쇠(🔒) → 위치 → 허용으로 바꿔 주세요." : "현재 위치를 가져오지 못했어요."} 아래에 장소나 주소를 입력해도 돼요.</p>`; },
    { enableHighAccuracy: true, timeout: 15000, maximumAge: 30000 });
}
async function nearByPlace() {
  const q = $("nearPlace").value.trim();
  const out = $("nearResult");
  if (!q) { out.innerHTML = `<p class="error">장소나 주소를 입력해 주세요. (예: 충장로, 광주시청, 상무대로 201)</p>`; return; }
  out.innerHTML = `<p class="muted">「${esc(q)}」 찾는 중...</p>`;
  const st = searchStations(q, 1)[0];
  let hit = null;
  if (typeof vwSearch === "function" && vworldKey()) hit = (await vwSearch(q, { lat: 35.1595, lng: 126.8526 }))[0];
  if (!hit && st && Number(st.LATITUDE)) hit = { lat: Number(st.LATITUDE), lng: Number(st.LONGITUDE), name: st.BUSSTOP_NAME };
  if (!hit) { out.innerHTML = `<p class="error">「${esc(q)}」을(를) 찾지 못했어요. 다른 이름이나 주소로 해 보세요.</p>`; return; }
  nearSearch({ lat: hit.lat, lng: hit.lng, name: hit.name });
}
async function nearSearch(c) {
  const out = $("nearResult");
  const R = Number($("nearRadius").value) || 500;
  nearState.center = c;
  const C = { LATITUDE: c.lat, LONGITUDE: c.lng };
  const list = (state.stations || []).filter(s => Number(s.LATITUDE))
    .map(s => ({ s, d: distM(C, s) })).filter(x => x.d <= R).sort((a, b) => a.d - b.d).slice(0, 40);
  nearState.list = list;
  if (!list.length) {
    out.innerHTML = `<div class="status-note err">「${esc(c.name)}」 반경 ${R >= 1000 ? R / 1000 + "km" : R + "m"} 안에 정류장이 없어요. 반경을 넓혀 보세요.</div>`;
    return;
  }
  const by = await nearLinesByStop();
  out.innerHTML = `
    <div class="muted" style="font-size:13px; margin:6px 0;">📍 <b style="color:var(--text,#111);">${esc(c.name)}</b> 주변 ${R >= 1000 ? R / 1000 + "km" : R + "m"} · 정류장 <b style="color:var(--text,#111);">${list.length}곳</b> (가까운 순)</div>
    <div id="nearMap" style="height:380px; border-radius:10px; border:1px solid var(--border); z-index:0;"></div>
    <div style="display:flex; flex-direction:column; gap:6px; margin-top:8px;">
    ${list.map(({ s, d }, k) => {
      const lines = [...(by.get(String(s.BUSSTOP_ID)) || new Map()).values()].sort((a, b) => String(a.LINE_NAME).localeCompare(String(b.LINE_NAME), "ko", { numeric: true }));
      const dir = typeof bearingDeg === "function" ? `${dirName(bearingDeg(C, s))}쪽 ` : "";
      return `<div class="nv-card" style="cursor:default; padding:10px 12px; margin-top:0;" data-near="${k}">
        <div style="display:flex; justify-content:space-between; gap:8px; align-items:flex-start;">
          <div style="min-width:0;">
            <div style="font-weight:800; font-size:15px; cursor:pointer;" onclick="nearFocus(${k})">🚏 ${esc(s.BUSSTOP_NAME)}</div>
            <div class="muted" style="font-size:12.5px;">${dir}${Math.round(d)}m · 걸어서 약 ${Math.max(1, Math.round(d * 1.3 / 67))}분${s.ARS_ID ? ` · 정류장 번호 ${esc(s.ARS_ID)}` : ""}${s.NEXT_BUSSTOP ? ` · ${esc(s.NEXT_BUSSTOP)} 방면` : ""}</div>
          </div>
          <button type="button" class="btn secondary small" onclick="nearArrivals(${k})">⏰ 도착 정보</button>
        </div>
        ${lines.length ? `<div style="display:flex; flex-wrap:wrap; gap:4px; margin-top:6px;">${lines.map(l => `<button type="button" class="nv-badge" style="border:none; cursor:pointer; background:${NV_KIND_COLOR[String(l.LINE_KIND)] || "#1f6feb"};" title="${esc(l.LINE_NAME)}번 버스 위치 보기" onclick="nearOpenLine('${esc(l.LINE_NAME)}')">${esc(l.LINE_NAME)}</button>`).join("")}</div>` : ""}
        <div class="near-arr" style="margin-top:4px;"></div>
      </div>`;
    }).join("")}
    </div>
    <p class="muted" style="font-size:12px;">버스 번호를 누르면 그 버스의 노선과 지금 위치를 아래에 보여 줘요.</p>`;
  nearDrawMap();
}
function nearDrawMap() {
  const el = document.getElementById("nearMap"), c = nearState.center;
  if (!el || !window.L || !c) return;
  if (nearState.map) { try { nearState.map.remove(); } catch {} }
  const m = L.map(el).setView([c.lat, c.lng], 16);
  addBaseLayers(m);
  nearState.map = m;
  addLocateButton(m, "near");
  const lay = L.layerGroup().addTo(m);
  const R = Number($("nearRadius").value) || 500;
  L.circle([c.lat, c.lng], { radius: R, color: "#1f6feb", weight: 1.5, fillOpacity: 0.05, dashArray: "4 6" }).addTo(lay);
  L.marker([c.lat, c.lng], { zIndexOffset: 900, icon: L.divIcon({ className: "", iconSize: [20, 20], iconAnchor: [10, 10],
    html: `<div style="width:20px;height:20px;border-radius:50%;background:#e03131;border:3px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,.4);"></div>` }) })
    .addTo(lay).bindTooltip(esc(c.name), { permanent: true, direction: "top", offset: [0, -10], className: "poi-tip" });
  nearState.markers = nearState.list.map(({ s }) => addStopMarker(lay, s, { radius: 9 }));
  const pts = nearState.list.map(({ s }) => [Number(s.LATITUDE), Number(s.LONGITUDE)]).concat([[c.lat, c.lng]]);
  if (pts.length > 1) m.fitBounds(pts, { padding: [30, 30], maxZoom: 17 });
  setTimeout(() => m.invalidateSize(), 80);
}
function nearFocus(k) {
  const mk = nearState.markers && nearState.markers[k];
  if (!mk || !nearState.map) return;
  document.getElementById("nearMap").scrollIntoView({ behavior: "smooth", block: "center" });
  nearState.map.setView(mk.getLatLng(), 18);
  mk.openPopup();
}
async function nearArrivals(k) {
  const x = nearState.list[k];
  const box = document.querySelector(`[data-near="${k}"] .near-arr`);
  if (!x || !box) return;
  if (box.innerHTML) { box.innerHTML = ""; return; }
  box.innerHTML = `<span class="muted" style="font-size:13px;">실시간 도착 정보 확인 중...</span>`;
  try {
    const list = (state.usingMock ? MOCK.arrivals : bisList(await callBis("arriveInfo", { BUSSTOP_ID: x.s.BUSSTOP_ID }), "ARRIVE_LIST"))
      .sort((a, b) => Number(a.REMAIN_MIN) - Number(b.REMAIN_MIN));
    box.innerHTML = list.length ? `<div style="display:flex; flex-direction:column; gap:3px; font-size:13.5px;">${list.slice(0, 12).map(a => `
      <div><span class="nv-badge" style="background:${NV_KIND_COLOR[String(a.LINE_KIND)] || "#1f6feb"};">${esc(a.LINE_NAME)}</span>
        <b style="color:#e03131;">${String(a.ARRIVE_FLAG) === "1" || Number(a.REMAIN_MIN) <= 1 ? "곧 도착" : `${esc(a.REMAIN_MIN)}분 후`}</b>
        <span class="muted" style="font-size:12px;">${esc(a.REMAIN_STOP)}정류장 전${a.DIR_END ? ` · ${esc(a.DIR_END)} 방면` : ""}${String(a.LOW_BUS) === "1" ? " · ♿" : ""}</span></div>`).join("")}</div>`
      : `<span class="muted" style="font-size:13px;">지금 이 정류장으로 오는 버스 정보가 없어요.</span>`;
  } catch (e) { box.innerHTML = `<span class="error" style="font-size:13px;">도착 정보를 불러오지 못했어요.</span>`; }
}
function nearOpenLine(no) {
  $("tagoBusNo").value = no;
  tagoFindRoute();
  setTimeout(() => $("tagoResult").scrollIntoView({ behavior: "smooth", block: "start" }), 300);
}
(() => {
  const tab = document.getElementById("tab-tago");
  if (!tab || document.getElementById("nearCard")) return;
  const card = document.createElement("div");
  card.className = "card"; card.id = "nearCard"; card.style.marginTop = "14px";
  card.innerHTML = `<h2 style="margin-top:0; font-size:18px;">📍 주변 정류장 찾기 <span class="muted" style="font-size:13px; font-weight:400;">가까운 정류장·지나는 버스·실시간 도착</span></h2>
    <div class="row" style="gap:6px; flex-wrap:wrap;">
      <button class="btn" type="button" onclick="nearUseMyLocation()">📍 내 위치 주변</button>
      <input type="text" id="nearPlace" class="grow" placeholder="또는 장소·주소 입력 (예: 충장로, 광주시청, 상무대로 201)" onkeydown="if(event.key==='Enter') nearByPlace()" style="min-width:180px;" />
      <button class="btn secondary" type="button" onclick="nearByPlace()">🔎 찾기</button>
      <select id="nearRadius" title="찾을 반경"><option value="300">300m</option><option value="500" selected>500m</option><option value="1000">1km</option></select>
    </div>
    <div id="nearResult" style="margin-top:8px;"></div>`;
  const first = tab.querySelector(".card");
  if (first) first.after(card); else tab.prepend(card);
})();


// =====================================================================
// 📍 길찾기 지도 '내 위치' 버튼: 파란 점 + 정확도 원 + 출발지·도착지로 쓰기
// =====================================================================
function addLocateButton(m, kind) {
  const st = { mk: null, acc: null };
  const ctl = L.control({ position: "bottomright" });
  ctl.onAdd = () => {
    const d = L.DomUtil.create("button");
    d.type = "button"; d.innerHTML = "📍"; d.title = "내 위치 찾기";
    d.style.cssText = "width:44px;height:44px;border-radius:50%;border:none;background:#fff;box-shadow:0 1px 4px rgba(0,0,0,.35);font-size:20px;cursor:pointer;";
    L.DomEvent.on(d, "click", e => {
      L.DomEvent.stop(e);
      if (!navigator.geolocation) { alert("이 브라우저는 위치 기능을 지원하지 않아요."); return; }
      d.innerHTML = "⏳";
      navigator.geolocation.getCurrentPosition(pos => {
        d.innerHTML = "📍";
        const ll = [pos.coords.latitude, pos.coords.longitude], acc = Math.min(pos.coords.accuracy || 30, 300);
        if (st.mk) { m.removeLayer(st.mk); m.removeLayer(st.acc); }
        st.acc = L.circle(ll, { radius: acc, color: "#1f6feb", weight: 1, fillColor: "#1f6feb", fillOpacity: 0.12 }).addTo(m);
        st.mk = L.marker(ll, { zIndexOffset: 2000, icon: L.divIcon({ className: "", iconSize: [22, 22], iconAnchor: [11, 11],
          html: `<div style="width:22px;height:22px;border-radius:50%;background:#1f6feb;border:4px solid #fff;box-shadow:0 0 0 2px rgba(31,111,235,.35),0 1px 4px rgba(0,0,0,.4);"></div>` }) }).addTo(m);
        if (kind === "plan") {
          st.mk.bindPopup(`<strong>📍 내 위치</strong><br><span class="muted">정확도 약 ${Math.round(acc)}m</span><br>
            <button type="button" class="btn small" data-me="start" style="margin-top:4px;">🟢 출발지로</button>
            <button type="button" class="btn secondary small" data-me="end" style="margin-top:4px;">🔴 도착지로</button>`);
          st.mk.on("popupopen", ev => ev.popup.getElement().querySelectorAll("[data-me]").forEach(b => b.onclick = () => {
            planSetPoint(b.dataset.me, { lat: ll[0], lng: ll[1] }, "내 위치"); m.closePopup();
          }));
        } else st.mk.bindPopup(`<strong>📍 내 위치</strong><br><span class="muted">정확도 약 ${Math.round(acc)}m</span>`);
        m.setView(ll, Math.max(m.getZoom(), 16));
        st.mk.openPopup();
      }, err => {
        d.innerHTML = "📍";
        alert(err.code === 1 ? "위치 권한이 꺼져 있어요. 주소창 왼쪽 자물쇠(🔒) → 위치 → 허용으로 바꿔 주세요." : "현재 위치를 가져오지 못했어요.");
      }, { enableHighAccuracy: true, timeout: 15000, maximumAge: 30000 });
    });
    return d;
  };
  ctl.addTo(m);
}


// =====================================================================
// 🔁 환승 검색을 길찾기에서 분리 → 별도 화면(tab-xfer) + 전용 지도
// =====================================================================
const xferMapState = { map: null, lay: null };
(() => {
  const card = document.getElementById("xferCard");
  const before = document.getElementById("tab-shortest");
  if (!card || !before || document.getElementById("tab-xfer")) return;
  const sec = document.createElement("section");
  sec.id = "tab-xfer"; sec.className = "tab-panel hidden";
  before.after(sec);
  card.style.marginTop = "0";
  sec.appendChild(card);
  const m = document.createElement("div");
  m.id = "xferMap";
  m.style.cssText = "height:420px; margin-top:12px; border-radius:10px; border:1px solid var(--border); z-index:0;";
  card.appendChild(m);
  const tabs = document.querySelector("header .tabs");
  const b = document.createElement("button");
  b.className = "tab-btn"; b.dataset.tab = "tab-xfer"; b.textContent = "🔁 환승 검색";
  b.addEventListener("click", () => {
    document.querySelectorAll(".tab-btn[data-tab]").forEach(x => x.classList.remove("active"));
    document.querySelectorAll(".tab-panel").forEach(p => p.classList.add("hidden"));
    b.classList.add("active");
    sec.classList.remove("hidden");
    setTimeout(() => { if (xferEnsureMap()) xferMapState.map.invalidateSize(); }, 60);
  });
  if (tabs) tabs.appendChild(b);
})();
function xferEnsureMap() {
  if (xferMapState.map) return true;
  const el = document.getElementById("xferMap");
  if (!el || !window.L) return false;
  const m = L.map(el).setView([35.1595, 126.8526], 12);
  addBaseLayers(m);
  L.control.scale({ imperial: false, position: "bottomleft" }).addTo(m);
  addLocateButton(m, "xfer");
  xferMapState.map = m;
  xferMapState.lay = L.layerGroup().addTo(m);
  return true;
}
function xferShow(k) {
  const x = planState.xferList && planState.xferList[k];
  if (!x || !xferEnsureMap()) return;
  const lay = xferMapState.lay; lay.clearLayers();
  const a = stopLatLng(x.sa), b = stopLatLng(x.sb);
  const pts = [];
  [[x.la, planLineColor(x.la)], [x.lb, x.la === x.lb ? "#f97316" : planLineColor(x.lb) === planLineColor(x.la) ? "#f97316" : planLineColor(x.lb)]].forEach(([ln, c]) => {
    const path = ln.seq.map(si => stopLatLng(planState.net.stops[si])).filter(Boolean);
    pts.push(...path);
    L.polyline(path, { color: "#fff", weight: 8, opacity: 0.85 }).addTo(lay);
    L.polyline(path, { color: c, weight: 5, opacity: 0.9 }).addTo(lay).bindTooltip(lineName(ln), { sticky: true });
  });
  if (a) L.marker(a, { icon: busSignIcon("#b45309", true), zIndexOffset: 800 }).addTo(lay)
    .bindTooltip(`🔁 ${esc(x.sa.BUSSTOP_NAME)}에서 갈아타기`, { permanent: true, direction: "top", offset: [0, -30], className: "poi-tip" });
  if (b && x.sb !== x.sa) {
    L.marker(b, { icon: busSignIcon("#374151", false), zIndexOffset: 700 }).addTo(lay);
    L.polyline([a, b], { color: "#6b7280", weight: 4, dashArray: "6 8" }).addTo(lay);
  }
  xferMapState.map.setView(a || b, 17);
  document.getElementById("xferMap").scrollIntoView({ behavior: "smooth", block: "center" });
}
function xferUseAsStart(k) {
  const x = planState.xferList && planState.xferList[k];
  if (!x) return;
  const p = stopLatLng(x.sa);
  showTab("tab-shortest");
  planEnsureMap();
  planSetPoint("start", { lat: p[0], lng: p[1] }, `${x.sa.BUSSTOP_NAME} 정류장`);
  setTimeout(() => $("planMap").scrollIntoView({ behavior: "smooth", block: "center" }), 150);
}


// =====================================================================
// 🚌 버스 위치(번호 검색): 기본은 정류장 목록(글자) → 정류장 누르면 도착 정보, 지도는 버튼으로 따로
// =====================================================================
async function tagoBisFallback(routeNo) {
  const box = $("tagoResult");
  const norm = v => String(v ?? "").replace(/\s+/g, "").replace(/번$/, "").toLowerCase();
  const line = state.lines.find(l => norm(l.LINE_NAME) === norm(routeNo))
    || state.lines.find(l => norm(l.LINE_NAME).includes(norm(routeNo)));
  $("tagoPick").classList.add("hidden");
  clearInterval(tagoMapState.timer);
  if (tagoMapState.map) { try { tagoMapState.map.remove(); } catch {} tagoMapState.map = null; }
  const note = `<details class="muted" style="font-size:12px; margin-top:8px;"><summary style="cursor:pointer;">왜 광주 BIS 정보로 보이나요?</summary>
    인증키에 「국토교통부_(TAGO)_버스노선정보」 서비스가 아직 활용신청되지 않았어요. 공공데이터포털(data.go.kr)에서 이 서비스를 검색해 「활용신청」을 누르면 TAGO 정보로 바뀝니다. 지금 보이는 위치 정보도 실시간이라 그대로 쓰셔도 돼요.</details>`;
  if (!line) {
    box.innerHTML = `<div class="status-note err">「${esc(routeNo)}」번 버스를 찾지 못했어요. 번호를 다시 확인하거나 위의 예시 버튼을 눌러 보세요.</div>` + note;
    return;
  }
  const lid = String(line.LINE_ID);
  box.innerHTML = `<p class="muted">${esc(lineLabel(line))} 버스 정류장과 위치를 확인하는 중...</p>`;
  let stops = [], buses = [];
  try {
    stops = await getLineStops(lid);
    buses = state.usingMock
      ? (stops.length > 2 ? [{ CARNO: "광주77바0000(샘플)", CURR_STOP_ID: stops[1].BUSSTOP_ID, SEQ: stops[1].SEQ, LOW_BUS: "1" }] : [])
      : bisList(await callBis("busLocationInfo", { LINE_ID: lid }), "BUSLOCATION_LIST");
  } catch (err) {
    box.innerHTML = errorHtml("버스 정보를 불러오지 못했어요", err);
    return;
  }
  buses.sort((a, b) => Number(a.SEQ) - Number(b.SEQ));
  const turn = tagoSplit(stops);
  const first = stops[0], mid = stops[turn], last = stops[stops.length - 1];
  if (tagoMapState.lineId !== lid) { tagoMapState.dir = 0; tagoMapState.lineId = lid; tagoMapState.open = new Set(); }
  if (!tagoMapState.open) tagoMapState.open = new Set();
  box.innerHTML = `
    <style>
      .tg-stop{display:flex;align-items:flex-start;gap:10px;padding:9px 6px;border-bottom:1px solid var(--border);cursor:pointer;}
      .tg-stop:hover{background:rgba(31,111,235,.05);}
      .tg-no{min-width:30px;height:24px;border-radius:12px;color:#fff;font-size:12px;font-weight:800;display:flex;align-items:center;justify-content:center;flex:none;}
      .tg-name{font-size:15.5px;font-weight:700;}
      .tg-tag{font-size:11px;font-weight:800;border-radius:6px;padding:1px 6px;margin-left:4px;background:#111827;color:#fff;vertical-align:middle;}
      .tg-bus{display:inline-block;margin-top:3px;font-size:13px;font-weight:700;color:#e03131;}
      .tg-arr{margin-top:6px;}
      .tg-arr:empty{display:none;}
      .tg-more{margin-left:auto;font-size:12px;color:var(--muted, #6b7280);white-space:nowrap;flex:none;}
    </style>
    <div class="tg-head">
      <div class="tg-title"><span class="tg-ic" style="background:${NV_KIND_COLOR[String(line.LINE_KIND)] || "#2068e3"};">🚌</span><b>${esc(line.LINE_NAME)}</b><span class="tg-kind" style="color:${NV_KIND_COLOR[String(line.LINE_KIND)] || "#2068e3"};">${({ "1": "급행간선", "2": "간선", "3": "지선", "4": "마을버스" })[String(line.LINE_KIND)] || "시내버스"}</span></div>
      <dl class="tg-info">
        <dt>운행지역</dt><dd><b>광주</b> · ${esc(first.BUSSTOP_NAME)} ↔ ${esc(mid.BUSSTOP_NAME)}</dd>
        ${line.FIRST_RUN_TIME ? `<dt>운행시간</dt><dd>첫차 ${esc(line.FIRST_RUN_TIME)}, 막차 ${esc(line.LAST_RUN_TIME || "")}</dd>` : ""}
        ${line.RUN_INTERVAL ? `<dt>배차간격</dt><dd>약 ${esc(line.RUN_INTERVAL)}분</dd>` : ""}
      </dl>
    </div>
    <div class="tg-live">
      <span id="tagoCount">${buses.length ? `지금 <strong>${buses.length}대</strong>가 운행 중이에요.` : "지금 운행 중인 버스가 없어요. (운행 시간이 아니거나 정보가 없음)"}</span>
      <span class="muted" style="font-size:12px;" id="tagoTime"> · ${new Date().toLocaleTimeString("ko-KR")} 기준 (광주 BIS)</span>
    </div>
    ${stops.length > 1 && turn < stops.length - 1 ? `
    <div class="nv-tabs" id="tagoDirTabs" style="margin-top:10px;">
      <button type="button" class="nv-tab" data-d="0">${esc(mid.BUSSTOP_NAME)} 방면</button>
      <button type="button" class="nv-tab" data-d="1">${esc(last.BUSSTOP_NAME)} 방면</button>
      <button type="button" class="nv-tab" data-d="all">양방향 함께</button>
    </div>` : ""}
    <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:6px; margin-top:12px;">
      <strong style="font-size:16px;">🚏 정류장 목록 <span class="muted" style="font-size:13px; font-weight:400;">정류장을 누르면 버스 도착 정보가 나와요</span></strong>
      <label class="muted" style="font-size:13px;"><input type="checkbox" id="tagoAuto" checked /> 20초마다 새로고침</label>
    </div>
    <div id="tagoStopList" style="margin-top:4px;"></div>
    <div class="row" style="margin-top:12px;">
      <button class="btn" id="tagoMapBtn" onclick="tagoToggleMap()">🗺 지도로 보기</button>
      <button class="btn secondary" onclick="tagoFindRoute()">🔄 새로고침</button>
    </div>
    <div id="tagoMapWrap" class="hidden" style="margin-top:10px;">
      <div style="display:flex; gap:12px; flex-wrap:wrap; font-size:13px; margin:4px 0;">
        <span><span style="display:inline-block;width:22px;height:5px;border-radius:3px;background:${TAGO_DIR_COLOR[0]};vertical-align:middle;"></span> ① ${esc(first.BUSSTOP_NAME)} → ${esc(mid.BUSSTOP_NAME)}</span>
        ${turn < stops.length - 1 ? `<span><span style="display:inline-block;width:22px;height:5px;border-radius:3px;background:${TAGO_DIR_COLOR[1]};vertical-align:middle;"></span> ② ${esc(mid.BUSSTOP_NAME)} → ${esc(last.BUSSTOP_NAME)}</span>` : ""}
        <span class="muted">➤ 가는 방향 · 🚌 지금 버스 위치</span>
      </div>
      <div id="tagoMap" style="height:460px; border-radius:10px; border:1px solid var(--border); z-index:0;"></div>
      <div id="tagoMapTime" class="muted" style="font-size:12px; margin-top:4px;">버스를 누르면 지금 위치·다음 정류장이 나와요</div>
    </div>` + note;
  tagoMapState.line = line; tagoMapState.stops = stops; tagoMapState.last = buses;
  document.querySelectorAll("#tagoDirTabs .nv-tab").forEach(btn => btn.onclick = () => tagoSetDir(btn.dataset.d === "all" ? "all" : Number(btn.dataset.d)));
  tagoMarkDirTabs();
  tagoRenderList();
  if (!state.usingMock) tagoMapState.timer = setInterval(() => { const cb = document.getElementById("tagoAuto"); if (cb && cb.checked) tagoRefreshBuses(); }, 20000);
}
function tagoMapOpen() {
  const w = document.getElementById("tagoMapWrap");
  return !!(w && !w.classList.contains("hidden"));
}
function tagoToggleMap(force) {
  const w = document.getElementById("tagoMapWrap"), b = document.getElementById("tagoMapBtn");
  if (!w) return;
  const open = force === undefined ? w.classList.contains("hidden") : force;
  w.classList.toggle("hidden", !open);
  if (b) b.textContent = open ? "🗺 지도 닫기" : "🗺 지도로 보기";
  if (open) {
    if (!tagoMapState.map) { tagoDrawRoute(tagoMapState.line, tagoMapState.stops); tagoDrawBuses(tagoMapState.last || []); }
    else setTimeout(() => tagoMapState.map.invalidateSize(), 60);
    if (force === undefined) w.scrollIntoView({ behavior: "smooth", block: "start" });
  }
}
function tagoSetDir(d) {
  tagoMapState.dir = d;
  tagoMarkDirTabs();
  if (tagoMapState.line && tagoMapOpen()) { tagoDrawRoute(tagoMapState.line, tagoMapState.stops); tagoDrawBuses(tagoMapState.last || []); }
  else if (tagoMapState.map) { try { tagoMapState.map.remove(); } catch {} tagoMapState.map = null; }
  tagoRenderList();
}
async function tagoRefreshBuses() {
  const line = tagoMapState.line;
  if (!line || !document.getElementById("tagoStopList")) return;
  const tab = document.getElementById("tab-tago");
  if (tab && tab.classList.contains("hidden")) return;
  try {
    const buses = bisList(await callBis("busLocationInfo", { LINE_ID: line.LINE_ID }), "BUSLOCATION_LIST").sort((a, b) => Number(a.SEQ) - Number(b.SEQ));
    if (tagoMapState.line !== line) return;
    tagoMapState.last = buses;
    if (tagoMapState.map) tagoDrawBuses(buses);
    tagoRenderList();
    const c = document.getElementById("tagoCount"), t = document.getElementById("tagoTime");
    if (c) c.innerHTML = buses.length ? `지금 <strong>${buses.length}대</strong>가 운행 중이에요.` : "지금 운행 중인 버스가 없어요.";
    if (t) t.textContent = ` · ${new Date().toLocaleTimeString("ko-KR")} 기준 (광주 BIS)`;
  } catch {}
}
function tagoRenderList() {
  const box = document.getElementById("tagoStopList");
  const stops = tagoMapState.stops, buses = tagoMapState.last || [];
  if (!box || !stops.length) return;
  const turn = tagoSplit(stops), hasTurn = turn < stops.length - 1;
  const busAt = new Map();
  buses.forEach(b => {
    let k = stops.findIndex(s => String(s.SEQ) === String(b.SEQ));
    if (k < 0) k = stops.findIndex(s => String(s.BUSSTOP_ID) === String(b.CURR_STOP_ID));
    if (k < 0) return;
    if (!busAt.has(k)) busAt.set(k, []);
    busAt.get(k).push(b);
  });
  const sel = tagoMapState.dir;
  const groups = hasTurn ? [[0, 0, turn], [1, turn, stops.length - 1]] : [[0, 0, stops.length - 1]];
  const row = (k, d, a, b) => {
    const s = stops[k];
    const tag = k === a ? (d === 0 ? "기점" : (sel === "all" ? "" : "출발")) : k === b ? (d === 0 && hasTurn ? (sel === "all" ? "회차" : "종점") : "종점") : "";
    const bs = busAt.get(k) || [];
    // 양방향을 함께 볼 때 회차 정류장 버스는 한 번만
    const showBus = bs.filter(x => !(hasTurn && k === turn && sel === "all" && d === 1));
    return `<div class="tg-stop${k === a ? " first" : ""}${k === b ? " last" : ""}" data-k="${k}" onclick="tagoStopArr(${k})" style="--lc:${TAGO_DIR_COLOR[d]};">
      <span class="tg-node${showBus.length ? " bus" : ""}">${showBus.length ? "🚌" : ""}</span>
      <div style="flex:1; min-width:0;">
        <div class="tg-name">${esc(s.BUSSTOP_NAME)}${tag ? `<span class="tg-tag">${tag}</span>` : ""}</div>
        ${s.ARS_ID ? `<div class="tg-ars">${esc(s.ARS_ID)}</div>` : ""}
        ${showBus.map(x => `<div class="tg-bus">🚌 지금 여기 · ${esc(x.CARNO || "운행 버스")}${String(x.LOW_BUS) === "1" ? " ♿" : ""}</div>`).join("")}
        <div class="tg-arr" data-arr="${k}"></div>
      </div>
      <span class="tg-more">도착 정보 ▾</span>
    </div>`;
  };
  box.innerHTML = groups.filter(([d]) => sel === "all" || sel === d || groups.length === 1).map(([d, a, b]) => {
    const cnt = [...busAt.entries()].filter(([k]) => k >= a && k <= b && !(hasTurn && k === turn && d === 1)).reduce((n, [, v]) => n + v.length, 0);
    const title = `${hasTurn ? (d ? "② " : "① ") : ""}${stops[a].BUSSTOP_NAME} → ${stops[b].BUSSTOP_NAME}`;
    let html = `<div style="font-weight:800; margin:10px 0 2px; color:${TAGO_DIR_COLOR[d]};">${esc(title)} <span class="muted" style="font-weight:400; font-size:13px;">${b - a + 1}개 정류장 · 버스 ${cnt}대</span></div>`;
    for (let k = a; k <= b; k++) html += row(k, d, a, b);
    return html;
  }).join("");
  // 열어 둔 정류장 도착 정보는 새로고침해도 유지
  [...tagoMapState.open].forEach(k => { if (box.querySelector(`[data-arr="${k}"]`)) tagoLoadArr(k); });
}
function tagoStopArr(k) {
  if (!tagoMapState.open) tagoMapState.open = new Set();
  const boxes = document.querySelectorAll(`#tagoStopList [data-arr="${k}"]`);
  if (tagoMapState.open.has(k)) {
    tagoMapState.open.delete(k);
    boxes.forEach(b => { b.innerHTML = ""; b.closest(".tg-stop").querySelector(".tg-more").textContent = "도착 정보 ▾"; });
    return;
  }
  tagoMapState.open.add(k);
  tagoLoadArr(k);
}
async function tagoLoadArr(k) {
  const s = tagoMapState.stops[k], line = tagoMapState.line;
  const boxes = [...document.querySelectorAll(`#tagoStopList [data-arr="${k}"]`)];
  if (!s || !boxes.length) return;
  boxes.forEach(b => { b.closest(".tg-stop").querySelector(".tg-more").textContent = "닫기 ▴"; if (!b.innerHTML) b.innerHTML = `<span class="muted" style="font-size:13px;">도착 정보 확인 중...</span>`; });
  let html;
  try {
    const list = (state.usingMock ? MOCK.arrivals : bisList(await callBis("arriveInfo", { BUSSTOP_ID: s.BUSSTOP_ID }), "ARRIVE_LIST"))
      .sort((a, b) => Number(a.REMAIN_MIN) - Number(b.REMAIN_MIN));
    const mine = a => String(a.LINE_ID) === String(line.LINE_ID) || String(a.LINE_NAME).replace(/\s/g, "") === String(line.LINE_NAME).replace(/\s/g, "");
    const fmt = a => `<div style="margin:2px 0;"><span class="nv-badge" style="background:${NV_KIND_COLOR[String(a.LINE_KIND)] || "#1f6feb"};">${esc(a.LINE_NAME)}</span>
      <b style="color:#e03131;">${String(a.ARRIVE_FLAG) === "1" || Number(a.REMAIN_MIN) <= 1 ? "곧 도착" : `${esc(a.REMAIN_MIN)}분 후`}</b>
      <span class="muted" style="font-size:12px;">${esc(a.REMAIN_STOP)}정류장 전${a.DIR_END ? ` · ${esc(a.DIR_END)} 방면` : ""}${String(a.LOW_BUS) === "1" ? " · ♿" : ""}</span></div>`;
    const my = list.filter(mine), other = list.filter(a => !mine(a));
    html = `<div style="font-size:13.5px; background:rgba(31,111,235,.06); border-radius:8px; padding:8px 10px;" onclick="event.stopPropagation()">
      <div style="font-weight:800; margin-bottom:2px;">${esc(line.LINE_NAME)}번</div>
      ${my.length ? my.map(fmt).join("") : `<div class="muted">지금 이 정류장으로 오는 ${esc(line.LINE_NAME)}번 정보가 없어요.</div>`}
      ${other.length ? `<div style="font-weight:800; margin:6px 0 2px;">이 정류장의 다른 버스</div>${other.slice(0, 8).map(fmt).join("")}` : ""}
      <div style="margin-top:6px; display:flex; gap:6px; flex-wrap:wrap;">
        <button type="button" class="btn small secondary" onclick="tagoFocusStop(${k})">🗺 지도에서 보기</button>
      </div></div>`;
  } catch (e) {
    html = `<span class="error" style="font-size:13px;">도착 정보를 불러오지 못했어요. ${esc(e.message || "")}</span>`;
  }
  if (tagoMapState.open.has(k)) boxes.forEach(b => { if (b.isConnected) b.innerHTML = html; });
}
function tagoFocusStop(k) {
  const ll = stopLatLng(tagoMapState.stops[k]);
  tagoToggleMap(true);
  const go = () => { if (!tagoMapState.map || !ll) return; tagoMapState.map.setView(ll, 17); L.popup().setLatLng(ll).setContent(`<strong>${k + 1}. ${esc(tagoMapState.stops[k].BUSSTOP_NAME)}</strong>`).openOn(tagoMapState.map); };
  setTimeout(go, 120);
  document.getElementById("tagoMapWrap").scrollIntoView({ behavior: "smooth", block: "start" });
}
function tagoFocusBus(i) {
  tagoToggleMap(true);
  setTimeout(() => { const mk = tagoMapState.buses[i]; if (mk && tagoMapState.map) { tagoMapState.map.setView(mk.getLatLng(), 16); mk.openPopup(); } }, 150);
}


// =====================================================================
// 💊 주변 약국·병원 찾기 (국립중앙의료원 약국/병·의원 위치정보 API)
// =====================================================================
const MED_API = {
  pharm: { lc: "/B552657/ErmctInsttInfoInqireService/getParmacyLcinfoInqire", bass: "/B552657/ErmctInsttInfoInqireService/getParmacyBassInfoInqire", ic: "💊", nm: "약국", color: "#2b9a3e" },
  hosp: { lc: "/B552657/HsptlAsembySearchService/getHsptlMdcncLcinfoInqire", bass: "/B552657/HsptlAsembySearchService/getHsptlBassInfoInqire", ic: "🏥", nm: "병원·의원", color: "#e5484d" }
};
const medState = { kind: "pharm", center: null, list: [], map: null, lay: null, cat: "all", detail: {} };
function medItems(text) {
  const doc = new DOMParser().parseFromString(text, "text/xml");
  const code = doc.querySelector("resultCode")?.textContent;
  if (code && code !== "00") throw new Error(`${code}: ${doc.querySelector("resultMsg")?.textContent || "오류"}`);
  return [...doc.querySelectorAll("item")].map(it => Object.fromEntries([...it.children].map(c => [c.tagName, c.textContent.trim()])));
}
const medHm = v => { v = String(v || "").padStart(4, "0"); return /^\d{4}$/.test(v) ? `${v.slice(0, 2)}:${v.slice(2)}` : ""; };
function medOpenNow(s, e) {
  if (!s || !e) return null;
  const d = new Date(), now = d.getHours() * 100 + d.getMinutes();
  s = Number(s); e = Number(e);
  if (e <= s) e += 2400;
  return (now >= s && now < e) || (now + 2400 >= s && now + 2400 < e);
}
function medTodayIdx() { const g = new Date().getDay(); return g === 0 ? 7 : g; } // 1=월 … 7=일
function medSetKind(k) {
  medState.kind = k; medState.cat = "all";
  document.querySelectorAll("#medKind .nv-tab").forEach(b => b.classList.toggle("on", b.dataset.k === k));
  if (medState.center) medSearch(medState.center);
}
function medUseMyLocation() {
  const out = $("medResult");
  if (!navigator.geolocation) { out.innerHTML = `<p class="error">이 브라우저는 위치 기능을 지원하지 않아요.</p>`; return; }
  out.innerHTML = `<p class="muted">내 위치를 찾는 중이에요... 위치 권한을 물으면 「허용」을 눌러 주세요.</p>`;
  navigator.geolocation.getCurrentPosition(
    p => medSearch({ lat: p.coords.latitude, lng: p.coords.longitude, name: "내 위치" }),
    e => { out.innerHTML = `<p class="error">${e.code === 1 ? "위치 권한이 꺼져 있어요. 주소창 왼쪽 자물쇠(🔒) → 위치 → 허용으로 바꿔 주세요." : "현재 위치를 가져오지 못했어요."} 위 칸에 장소나 주소를 입력해도 돼요.</p>`; },
    { enableHighAccuracy: true, timeout: 15000, maximumAge: 30000 });
}
async function medByPlace() {
  const q = $("medPlace").value.trim(), out = $("medResult");
  if (!q) { out.innerHTML = `<p class="error">장소나 주소를 입력해 주세요. (예: 광주시청, 충장로, 상무대로 201)</p>`; return; }
  out.innerHTML = `<p class="muted">「${esc(q)}」 찾는 중...</p>`;
  let hit = null;
  try { if (typeof vwSearch === "function" && vworldKey()) hit = (await vwSearch(q, { lat: 35.1595, lng: 126.8526 }))[0]; } catch {}
  const st = !hit && searchStations(q, 1)[0];
  if (!hit && st && Number(st.LATITUDE)) hit = { lat: Number(st.LATITUDE), lng: Number(st.LONGITUDE), name: st.BUSSTOP_NAME };
  if (!hit) { out.innerHTML = `<p class="error">「${esc(q)}」을(를) 찾지 못했어요. 다른 이름이나 주소로 해 보세요.</p>`; return; }
  medSearch({ lat: hit.lat, lng: hit.lng, name: hit.name });
}
async function medSearch(c) {
  medState.center = c;
  const K = MED_API[medState.kind], out = $("medResult");
  out.innerHTML = `<p class="muted">「${esc(c.name)}」 주변 ${K.nm}을(를) 찾는 중...</p>`;
  try {
    const text = await fetchApi(K.lc, { WGS84_LON: c.lng.toFixed(6), WGS84_LAT: c.lat.toFixed(6), pageNo: 1, numOfRows: 60 });
    medState.list = medItems(text).filter(x => Number(x.latitude)).sort((a, b) => Number(a.distance) - Number(b.distance));
  } catch (e) {
    out.innerHTML = errorHtml(`${K.nm} 정보를 불러오지 못했어요`, e);
    return;
  }
  medRender();
  if (medMapOpen()) medDrawMap();
}
function medFiltered() {
  const only = $("medOpenOnly") && $("medOpenOnly").checked;
  return medState.list.map((x, i) => [x, i]).filter(([x]) =>
    (medState.cat === "all" || x.dutyDivName === medState.cat) && (!only || medOpenNow(x.startTime, x.endTime) === true));
}
function medRender() {
  const out = $("medResult"), K = MED_API[medState.kind], c = medState.center;
  if (!c) return;
  const cats = [...new Set(medState.list.map(x => x.dutyDivName).filter(Boolean))];
  const rows = medFiltered();
  const openCnt = medState.list.filter(x => medOpenNow(x.startTime, x.endTime) === true).length;
  out.innerHTML = `
    <div class="status-note ok" style="font-size:15px;">「${esc(c.name)}」 주변 ${K.nm} <strong>${medState.list.length}곳</strong> · 지금 영업 중 <strong>${openCnt}곳</strong>
      <span class="muted" style="font-size:12px;"> · 가까운 순</span></div>
    ${medState.kind === "hosp" && cats.length > 1 ? `<div style="display:flex; gap:6px; flex-wrap:wrap; margin:8px 0;">
      ${["all", ...cats].map(k => `<button type="button" class="chip${medState.cat === k ? " on" : ""}" style="border-radius:16px; padding:5px 12px; border:1px solid var(--border); background:${medState.cat === k ? "#1e3a8a" : "transparent"}; color:${medState.cat === k ? "#fff" : "inherit"}; cursor:pointer; font-size:13px;" onclick="medState.cat=${JSON.stringify(k).replace(/"/g, "&quot;")}; medRender(); if (medMapOpen()) medDrawMap();">${k === "all" ? "전체" : esc(k)}</button>`).join("")}
    </div>` : ""}
    ${rows.length ? rows.map(([x, i]) => {
      const op = medOpenNow(x.startTime, x.endTime);
      const dist = Number(x.distance);
      return `<div class="list-item" style="cursor:pointer; align-items:flex-start;" onclick="medDetail(${i})" data-med="${i}"><div style="flex:1; min-width:0;">
        <strong style="font-size:15.5px;">${K.ic} ${esc(x.dutyName)}</strong>
        ${x.dutyDivName && medState.kind === "hosp" ? `<span class="muted" style="font-size:12px;"> ${esc(x.dutyDivName)}</span>` : ""}
        ${op === true ? `<span style="font-size:12px; font-weight:800; color:#2b9a3e;"> ● 영업 중</span>` : op === false ? `<span style="font-size:12px; font-weight:800; color:#868e96;"> ● 영업 종료</span>` : ""}
        <div style="font-size:13.5px; margin-top:3px;">오늘 ${x.startTime ? `${medHm(x.startTime)} ~ ${medHm(x.endTime)}` : "시간 정보 없음"}
          <span class="muted"> · ${dist < 1 ? `${Math.round(dist * 1000)}m` : `${dist.toFixed(1)}km`}</span></div>
        <div class="muted" style="font-size:12.5px; margin-top:2px;">${esc(x.dutyAddr || "")}</div>
        <div class="med-det" style="margin-top:6px;"></div>
        <div style="display:flex; gap:6px; flex-wrap:wrap; margin-top:6px;" onclick="event.stopPropagation()">
          ${x.dutyTel1 ? `<a class="btn small" style="text-decoration:none; display:inline-flex; align-items:center;" href="tel:${esc(x.dutyTel1.replace(/[^0-9-]/g, ""))}">📞 ${esc(x.dutyTel1)}</a>` : ""}
          <button type="button" class="btn small secondary" onclick="medRoute(${i})">🧭 길찾기</button>
          <button type="button" class="btn small secondary" onclick="medFocus(${i})">🗺 지도</button>
        </div>
      </div><span class="muted" style="font-size:12px; white-space:nowrap;">진료시간 ▾</span></div>`;
    }).join("") : `<p class="muted">조건에 맞는 곳이 없어요.</p>`}
    <p class="muted" style="font-size:12px; margin-top:8px;">※ 국립중앙의료원 정보예요. 공휴일·휴진 등으로 실제와 다를 수 있으니 방문 전 전화로 확인해 주세요.</p>`;
}
async function medDetail(i) {
  const x = medState.list[i], el = document.querySelector(`[data-med="${i}"] .med-det`);
  if (!x || !el) return;
  if (el.innerHTML) { el.innerHTML = ""; return; }
  el.innerHTML = `<span class="muted" style="font-size:13px;">요일별 진료시간 확인 중...</span>`;
  try {
    let d = medState.detail[x.hpid];
    if (!d) { d = medItems(await fetchApi(MED_API[medState.kind].bass, { HPID: x.hpid, pageNo: 1, numOfRows: 1 }))[0] || {}; medState.detail[x.hpid] = d; }
    const names = ["", "월", "화", "수", "목", "금", "토", "일", "공휴일"], today = medTodayIdx();
    const rows = names.slice(1).map((n, j) => {
      const k = j + 1, s = d[`dutyTime${k}s`], e = d[`dutyTime${k}c`];
      return `<tr style="${k === today ? "font-weight:800; color:var(--primary);" : ""}"><td style="padding:1px 10px 1px 0;">${n}${k === today ? " (오늘)" : ""}</td><td>${s ? `${medHm(s)} ~ ${medHm(e)}` : `<span class="muted">휴무·정보 없음</span>`}</td></tr>`;
    }).join("");
    el.innerHTML = `<div style="font-size:13px; background:rgba(31,111,235,.06); border-radius:8px; padding:8px 10px;" onclick="event.stopPropagation()">
      <table style="border-collapse:collapse;">${rows}</table>
      ${d.dgidIdName ? `<div style="margin-top:6px;"><b>진료과목</b> ${esc(d.dgidIdName)}</div>` : ""}
      ${d.dutyMapimg ? `<div style="margin-top:4px;"><b>찾아가는 길</b> ${esc(d.dutyMapimg)}</div>` : ""}
      ${d.dutyInf ? `<div class="muted" style="margin-top:4px;">${esc(d.dutyInf)}</div>` : ""}</div>`;
  } catch (e) {
    el.innerHTML = `<span class="error" style="font-size:13px;">진료시간을 불러오지 못했어요. ${esc(e.message || "")}</span>`;
  }
}
function medRoute(i) {
  const x = medState.list[i];
  if (!x) return;
  showTab("tab-shortest");
  planEnsureMap();
  if (medState.center && medState.center.name === "내 위치") planSetPoint("start", { lat: medState.center.lat, lng: medState.center.lng }, "내 위치");
  planSetPoint("end", { lat: Number(x.latitude), lng: Number(x.longitude) }, x.dutyName);
  setTimeout(() => $("planMap").scrollIntoView({ behavior: "smooth", block: "center" }), 150);
}
function medMapOpen() { const w = document.getElementById("medMapWrap"); return !!(w && !w.classList.contains("hidden")); }
function medToggleMap(force) {
  const w = $("medMapWrap"), b = $("medMapBtn");
  const open = force === undefined ? w.classList.contains("hidden") : force;
  w.classList.toggle("hidden", !open);
  b.textContent = open ? "🗺 지도 닫기" : "🗺 지도로 보기";
  if (open) { medDrawMap(); if (force === undefined) w.scrollIntoView({ behavior: "smooth", block: "start" }); }
}
function medDrawMap() {
  const el = document.getElementById("medMap");
  if (!el || !window.L) return;
  if (!medState.map) {
    const m = L.map(el).setView([35.1595, 126.8526], 14);
    addBaseLayers(m);
    L.control.scale({ imperial: false, position: "bottomleft" }).addTo(m);
    addLocateButton(m, "med");
    medState.map = m; medState.lay = L.layerGroup().addTo(m);
  }
  setTimeout(() => medState.map.invalidateSize(), 60);
  const lay = medState.lay; lay.clearLayers(); medState.marks = {};
  const c = medState.center, K = MED_API[medState.kind];
  if (!c) return;
  const pts = [[c.lat, c.lng]];
  L.marker([c.lat, c.lng], { zIndexOffset: 900, icon: L.divIcon({ className: "", iconSize: [22, 22], iconAnchor: [11, 11],
    html: `<div style="width:22px;height:22px;border-radius:50%;background:#1f6feb;border:4px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,.4);"></div>` }) }).addTo(lay).bindTooltip(esc(c.name), { direction: "top" });
  medFiltered().forEach(([x, i]) => {
    const ll = [Number(x.latitude), Number(x.longitude)], op = medOpenNow(x.startTime, x.endTime);
    pts.push(ll);
    const col = op === false ? "#868e96" : K.color;
    medState.marks[i] = L.marker(ll, { icon: L.divIcon({ className: "", iconSize: [30, 30], iconAnchor: [15, 15], popupAnchor: [0, -14],
      html: `<div style="width:30px;height:30px;border-radius:50%;background:${col};border:3px solid #fff;box-shadow:0 2px 5px rgba(0,0,0,.4);display:flex;align-items:center;justify-content:center;font-size:15px;">${K.ic}</div>` }) })
      .addTo(lay).bindPopup(`<strong>${esc(x.dutyName)}</strong>${op === true ? ` <span style="color:#2b9a3e;font-weight:800;">영업 중</span>` : op === false ? ` <span style="color:#868e96;">영업 종료</span>` : ""}<br>
        오늘 ${x.startTime ? `${medHm(x.startTime)} ~ ${medHm(x.endTime)}` : "시간 정보 없음"}<br>
        <span class="muted">${esc(x.dutyAddr || "")}</span><br>${x.dutyTel1 ? `📞 <a href="tel:${esc(x.dutyTel1)}">${esc(x.dutyTel1)}</a><br>` : ""}
        <button type="button" class="btn small" style="margin-top:4px;" onclick="medRoute(${i})">🧭 길찾기</button>`);
  });
  if (pts.length > 1) medState.map.fitBounds(pts.slice(0, 25), { padding: [24, 24], maxZoom: 17 });
  else medState.map.setView(pts[0], 16);
}
function medFocus(i) {
  medToggleMap(true);
  setTimeout(() => { const mk = medState.marks && medState.marks[i]; if (mk) { medState.map.setView(mk.getLatLng(), 17); mk.openPopup(); } }, 150);
  $("medMapWrap").scrollIntoView({ behavior: "smooth", block: "start" });
}
(() => {
  const before = document.getElementById("tab-expbus") || document.querySelector(".tab-panel:last-of-type");
  if (!before || document.getElementById("tab-med")) return;
  const sec = document.createElement("section");
  sec.id = "tab-med"; sec.className = "tab-panel hidden";
  sec.innerHTML = `<div class="card" id="medCard">
    <h2 style="margin-top:0; font-size:18px;">💊 주변 약국·병원 찾기</h2>
    <p class="muted" style="margin-top:0;">내 위치나 장소 주변의 약국·병의원을 가까운 순으로 보여 줘요. 오늘 영업시간과 지금 문을 열었는지도 함께 나와요.</p>
    <div class="nv-tabs" id="medKind">
      <button type="button" class="nv-tab on" data-k="pharm">💊 약국</button>
      <button type="button" class="nv-tab" data-k="hosp">🏥 병원·의원</button>
    </div>
    <div class="row" style="margin-top:10px; gap:6px; flex-wrap:wrap;">
      <button class="btn" type="button" onclick="medUseMyLocation()">📍 내 위치 주변</button>
      <input id="medPlace" class="grow" placeholder="장소·주소 (예: 광주시청, 충장로, 상무대로 201)" style="min-width:180px;" />
      <button class="btn secondary" type="button" onclick="medByPlace()">검색</button>
    </div>
    <label class="muted" style="font-size:13px; display:inline-block; margin-top:8px;"><input type="checkbox" id="medOpenOnly" /> 지금 영업 중인 곳만 보기</label>
    <div id="medResult" style="margin-top:10px;"></div>
    <div class="row" style="margin-top:10px;"><button class="btn secondary" type="button" id="medMapBtn" onclick="medToggleMap()">🗺 지도로 보기</button></div>
    <div id="medMapWrap" class="hidden" style="margin-top:8px;">
      <div id="medMap" style="height:420px; border-radius:10px; border:1px solid var(--border); z-index:0;"></div>
      <div class="muted" style="font-size:12px; margin-top:4px;">초록 💊·빨강 🏥 = 영업 중, 회색 = 영업 종료 · 파란 점 = 검색 위치</div>
    </div></div>`;
  before.after(sec);
  sec.querySelectorAll("#medKind .nv-tab").forEach(b => b.onclick = () => medSetKind(b.dataset.k));
  sec.querySelector("#medPlace").addEventListener("keydown", e => { if (e.key === "Enter") medByPlace(); });
  sec.querySelector("#medOpenOnly").addEventListener("change", () => { medRender(); if (medMapOpen()) medDrawMap(); });
  const tabs = document.querySelector("header .tabs");
  const b = document.createElement("button");
  b.className = "tab-btn"; b.dataset.tab = "tab-med"; b.textContent = "💊 약국·병원";
  b.addEventListener("click", () => {
    document.querySelectorAll(".tab-btn[data-tab]").forEach(x => x.classList.remove("active"));
    document.querySelectorAll(".tab-panel").forEach(p => p.classList.add("hidden"));
    b.classList.add("active");
    sec.classList.remove("hidden");
    if (medState.map) setTimeout(() => medState.map.invalidateSize(), 60);
  });
  if (tabs) tabs.appendChild(b);
})();


// =====================================================================
// ⛽ 주변 주유소 찾기 (브이월드 장소 자료) + 가격은 오피넷·네이버·카카오 링크
// =====================================================================
const gasState = { center: null, list: [], map: null, lay: null, marks: {}, brand: "all", lpg: false };
const GAS_BRANDS = [
  [/SK|에스케이/i, "SK에너지", "#e4002b"], [/GS|지에스/i, "GS칼텍스", "#00a651"], [/S-?OIL|에쓰오일|에스오일/i, "S-OIL", "#f6b400"],
  [/현대|오일뱅크/i, "HD현대오일뱅크", "#0057b8"], [/알뜰|농협|NH|ex-?oil|이엑스/i, "알뜰·농협", "#7c3aed"]
];
function gasBrand(x) {
  const s = `${x.name} ${x.cat}`;
  const b = GAS_BRANDS.find(([re]) => re.test(s));
  return b ? { nm: b[1], c: b[2] } : { nm: "기타", c: "#6b7280" };
}
function gasUseMyLocation() {
  const out = $("gasResult");
  if (!navigator.geolocation) { out.innerHTML = `<p class="error">이 브라우저는 위치 기능을 지원하지 않아요.</p>`; return; }
  out.innerHTML = `<p class="muted">내 위치를 찾는 중이에요... 위치 권한을 물으면 「허용」을 눌러 주세요.</p>`;
  navigator.geolocation.getCurrentPosition(
    p => gasSearch({ lat: p.coords.latitude, lng: p.coords.longitude, name: "내 위치" }),
    e => { out.innerHTML = `<p class="error">${e.code === 1 ? "위치 권한이 꺼져 있어요. 주소창 왼쪽 자물쇠(🔒) → 위치 → 허용으로 바꿔 주세요." : "현재 위치를 가져오지 못했어요."} 위 칸에 장소나 주소를 입력해도 돼요.</p>`; },
    { enableHighAccuracy: true, timeout: 15000, maximumAge: 30000 });
}
async function gasByPlace() {
  const q = $("gasPlace").value.trim(), out = $("gasResult");
  if (!q) { out.innerHTML = `<p class="error">장소나 주소를 입력해 주세요. (예: 광주시청, 상무대로 201)</p>`; return; }
  out.innerHTML = `<p class="muted">「${esc(q)}」 찾는 중...</p>`;
  let hit = null;
  try { hit = (await vwSearch(q, { lat: 35.1595, lng: 126.8526 }))[0]; } catch {}
  const st = !hit && searchStations(q, 1)[0];
  if (!hit && st && Number(st.LATITUDE)) hit = { lat: Number(st.LATITUDE), lng: Number(st.LONGITUDE), name: st.BUSSTOP_NAME };
  if (!hit) { out.innerHTML = `<p class="error">「${esc(q)}」을(를) 찾지 못했어요. 다른 이름이나 주소로 해 보세요.</p>`; return; }
  gasSearch({ lat: hit.lat, lng: hit.lng, name: hit.name });
}
async function gasSearch(c) {
  gasState.center = c;
  const out = $("gasResult");
  const R = Number($("gasRadius").value) || 3000;
  out.innerHTML = `<p class="muted">「${esc(c.name)}」 주변 주유소를 찾는 중...</p>`;
  const dLat = R / 111000, dLng = R / (111000 * Math.cos(c.lat * Math.PI / 180));
  const bbox = `${(c.lng - dLng).toFixed(5)},${(c.lat - dLat).toFixed(5)},${(c.lng + dLng).toFixed(5)},${(c.lat + dLat).toFixed(5)}`;
  const qs = ["주유소", "셀프주유소"].concat(gasState.lpg ? ["충전소", "LPG"] : []);
  const parts = await Promise.all(qs.flatMap(q => [1, 2].map(page => vwJsonp({ query: q, type: "place", size: 100, page, bbox }, 12000))));
  if (parts.every(p => p === null)) { out.innerHTML = `<p class="error">주유소 정보를 불러오지 못했어요. 잠시 후 다시 해 보세요.</p>`; return; }
  const seen = new Set(), C = { LATITUDE: c.lat, LONGITUDE: c.lng };
  const raw = parts.flatMap(r => vwItems(r).map(i => vwNorm(i, "place")))
    .filter(x => x.lat && x.name && /주유|충전|LPG|가스/i.test(`${x.name} ${x.cat}`) && !/전기|수소|세차장$|부품|정비/.test(x.name + x.cat) && !seen.has(x.id) && seen.add(x.id))
    .map(x => ({ ...x, d: distM(C, { LATITUDE: x.lat, LONGITUDE: x.lng }), b: gasBrand(x), self: /셀프/.test(x.name), lpg: /충전소|LPG|가스/i.test(x.name + x.cat) && !/주유/.test(x.name) }))
    .filter(x => x.d <= R * 1.05 && !/진출입시설|자동판매기|의복|의류/.test(x.cat) && !/(입구|사거리|삼거리|교차로|앞)$/.test(x.name));
  // 같은 주소에 여러 번 등록된 주유소는 하나로 합쳐요
  const groups = new Map();
  raw.forEach(x => {
    const a = String(x.addr || "").replace(/^(전남광주통합특별시|광주광역시|광주)\s*/, "").replace(/\s+/g, "");
    const k = a || `${x.lat.toFixed(4)},${x.lng.toFixed(4)}`;
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(x);
  });
  gasState.list = [...groups.values()].map(g => {
    const named = g.slice().sort((p, q) => (q.b.nm !== "기타") - (p.b.nm !== "기타") || q.name.length - p.name.length);
    const best = { ...named[0] };
    best.b = (g.find(x => x.b.nm !== "기타") || best).b;
    best.self = g.some(x => x.self);
    best.d = Math.min(...g.map(x => x.d));
    return best;
  }).sort((a, b) => a.d - b.d);
  gasState.brand = "all";
  gasRender();
  if (gasMapOpen()) gasDrawMap();
}
function gasFiltered() {
  const selfOnly = $("gasSelf") && $("gasSelf").checked;
  return gasState.list.map((x, i) => [x, i]).filter(([x]) => (gasState.brand === "all" || x.b.nm === gasState.brand) && (!selfOnly || x.self));
}
function gasLinks(x) {
  const q = encodeURIComponent(x.name);
  return `<a class="btn small" style="text-decoration:none; display:inline-flex; align-items:center;" href="https://m.map.naver.com/search2/search.naver?query=${q}" target="_blank" rel="noopener">💰 가격 보기(네이버)</a>
    <a class="btn small secondary" style="text-decoration:none; display:inline-flex; align-items:center;" href="https://map.kakao.com/link/search/${q}" target="_blank" rel="noopener">카카오맵</a>`;
}
function gasRender() {
  const out = $("gasResult"), c = gasState.center;
  if (!c) return;
  const brands = [...new Set(gasState.list.map(x => x.b.nm))];
  const rows = gasFiltered();
  out.innerHTML = `
    <div class="status-note ok" style="font-size:15px;">「${esc(c.name)}」 주변 주유소 <strong>${gasState.list.length}곳</strong>
      <span class="muted" style="font-size:12px;"> · 가까운 순 · 셀프 ${gasState.list.filter(x => x.self).length}곳</span></div>
    ${brands.length > 1 ? `<div style="display:flex; gap:6px; flex-wrap:wrap; margin:8px 0;">
      ${["all", ...brands].map(k => {
        const col = k === "all" ? "#1e3a8a" : (gasState.list.find(x => x.b.nm === k) || {}).b.c;
        const on = gasState.brand === k;
        return `<button type="button" data-gasb="${esc(k)}" style="border-radius:16px; padding:5px 12px; border:1px solid ${on ? col : "var(--border)"}; background:${on ? col : "transparent"}; color:${on ? "#fff" : "inherit"}; cursor:pointer; font-size:13px; font-weight:700;">${k === "all" ? "전체" : esc(k)} ${k === "all" ? gasState.list.length : gasState.list.filter(x => x.b.nm === k).length}</button>`;
      }).join("")}</div>` : ""}
    ${rows.length ? rows.map(([x, i]) => `<div class="list-item" style="align-items:flex-start;"><div style="flex:1; min-width:0;">
        <strong style="font-size:15.5px;">⛽ ${esc(x.name)}</strong>
        <span style="font-size:11px; font-weight:800; color:#fff; background:${x.b.c}; border-radius:6px; padding:1px 6px; margin-left:4px;">${esc(x.b.nm)}</span>
        ${x.self ? `<span style="font-size:11px; font-weight:800; color:#1e3a8a; border:1px solid #1e3a8a; border-radius:6px; padding:0 5px; margin-left:2px;">셀프</span>` : ""}
        ${x.lpg ? `<span style="font-size:11px; font-weight:800; color:#b45309; border:1px solid #b45309; border-radius:6px; padding:0 5px; margin-left:2px;">LPG</span>` : ""}
        <div style="font-size:13.5px; margin-top:3px;">${fmtM(x.d)} <span class="muted">· ${esc(x.addr || "")}</span></div>
        <div style="display:flex; gap:6px; flex-wrap:wrap; margin-top:6px;">
          ${gasLinks(x)}
          <button type="button" class="btn small secondary" onclick="gasRoute(${i})">🧭 길찾기</button>
          <button type="button" class="btn small secondary" onclick="gasFocus(${i})">🗺 지도</button>
        </div></div></div>`).join("") : `<p class="muted">조건에 맞는 주유소가 없어요. 반경을 넓혀 보세요.</p>`}
    <p class="muted" style="font-size:12px; margin-top:8px;">※ 리터당 가격은 「💰 가격 보기」를 누르면 네이버지도에서 바로 확인할 수 있어요. 전국 최저가 비교는 <a href="https://www.opinet.co.kr" target="_blank" rel="noopener">오피넷(한국석유공사)</a>에서도 볼 수 있어요.</p>`;
  out.querySelectorAll("[data-gasb]").forEach(b => b.onclick = () => { gasState.brand = b.dataset.gasb; gasRender(); if (gasMapOpen()) gasDrawMap(); });
}
function gasRoute(i) {
  const x = gasState.list[i];
  if (!x) return;
  showTab("tab-shortest");
  planEnsureMap();
  if (gasState.center && gasState.center.name === "내 위치") planSetPoint("start", { lat: gasState.center.lat, lng: gasState.center.lng }, "내 위치");
  planSetPoint("end", { lat: x.lat, lng: x.lng }, x.name);
  setTimeout(() => $("planMap").scrollIntoView({ behavior: "smooth", block: "center" }), 150);
}
function gasMapOpen() { const w = document.getElementById("gasMapWrap"); return !!(w && !w.classList.contains("hidden")); }
function gasToggleMap(force) {
  const w = $("gasMapWrap"), b = $("gasMapBtn");
  const open = force === undefined ? w.classList.contains("hidden") : force;
  w.classList.toggle("hidden", !open);
  b.textContent = open ? "🗺 지도 닫기" : "🗺 지도로 보기";
  if (open) { gasDrawMap(); if (force === undefined) w.scrollIntoView({ behavior: "smooth", block: "start" }); }
}
function gasDrawMap() {
  const el = document.getElementById("gasMap");
  if (!el || !window.L) return;
  if (!gasState.map) {
    const m = L.map(el).setView([35.1595, 126.8526], 14);
    addBaseLayers(m);
    L.control.scale({ imperial: false, position: "bottomleft" }).addTo(m);
    addLocateButton(m, "gas");
    gasState.map = m; gasState.lay = L.layerGroup().addTo(m);
  }
  setTimeout(() => gasState.map.invalidateSize(), 60);
  const lay = gasState.lay; lay.clearLayers(); gasState.marks = {};
  const c = gasState.center;
  if (!c) return;
  const pts = [[c.lat, c.lng]];
  L.marker([c.lat, c.lng], { zIndexOffset: 900, icon: L.divIcon({ className: "", iconSize: [22, 22], iconAnchor: [11, 11],
    html: `<div style="width:22px;height:22px;border-radius:50%;background:#1f6feb;border:4px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,.4);"></div>` }) }).addTo(lay).bindTooltip(esc(c.name), { direction: "top" });
  gasFiltered().forEach(([x, i]) => {
    pts.push([x.lat, x.lng]);
    gasState.marks[i] = L.marker([x.lat, x.lng], { icon: L.divIcon({ className: "", iconSize: [30, 30], iconAnchor: [15, 15], popupAnchor: [0, -14],
      html: `<div style="width:30px;height:30px;border-radius:50%;background:${x.b.c};border:3px solid #fff;box-shadow:0 2px 5px rgba(0,0,0,.4);display:flex;align-items:center;justify-content:center;font-size:15px;">⛽</div>` }) })
      .addTo(lay).bindTooltip(esc(x.name), { direction: "top", offset: [0, -14], className: "poi-tip" })
      .bindPopup(`<strong>⛽ ${esc(x.name)}</strong><br><span class="muted">${esc(x.b.nm)}${x.self ? " · 셀프" : ""} · ${fmtM(x.d)}</span><br><span class="muted">${esc(x.addr || "")}</span>
        <div style="display:flex; gap:4px; flex-wrap:wrap; margin-top:6px;">${gasLinks(x)}<button type="button" class="btn small secondary" onclick="gasRoute(${i})">🧭 길찾기</button></div>`);
  });
  if (pts.length > 1) gasState.map.fitBounds(pts.slice(0, 30), { padding: [24, 24], maxZoom: 16 });
  else gasState.map.setView(pts[0], 15);
}
function gasFocus(i) {
  gasToggleMap(true);
  setTimeout(() => { const mk = gasState.marks[i]; if (mk) { gasState.map.setView(mk.getLatLng(), 17); mk.openPopup(); } }, 150);
  $("gasMapWrap").scrollIntoView({ behavior: "smooth", block: "start" });
}
(() => {
  const before = document.getElementById("tab-map");
  if (!before || document.getElementById("tab-gas")) return;
  const sec = document.createElement("section");
  sec.id = "tab-gas"; sec.className = "tab-panel hidden";
  sec.innerHTML = `<div class="card" id="gasCard">
    <h2 style="margin-top:0; font-size:18px;">⛽ 주변 주유소 찾기</h2>
    <p class="muted" style="margin-top:0;">내 위치나 장소 주변 주유소를 가까운 순으로 보여 줘요. 브랜드·셀프 여부로 골라 볼 수 있고, 「💰 가격 보기」로 리터당 가격을 바로 확인할 수 있어요.</p>
    <div class="row" style="gap:6px; flex-wrap:wrap;">
      <button class="btn" type="button" onclick="gasUseMyLocation()">📍 내 위치 주변</button>
      <input id="gasPlace" class="grow" placeholder="장소·주소 (예: 광주시청, 상무대로 201)" style="min-width:180px;" />
      <button class="btn secondary" type="button" onclick="gasByPlace()">검색</button>
    </div>
    <div style="display:flex; gap:12px; flex-wrap:wrap; align-items:center; margin-top:8px; font-size:13px;" class="muted">
      <label>반경 <select id="gasRadius"><option value="1000">1km</option><option value="2000">2km</option><option value="3000" selected>3km</option><option value="5000">5km</option></select></label>
      <label><input type="checkbox" id="gasSelf" /> 셀프 주유소만</label>
      <label><input type="checkbox" id="gasLpg" /> LPG 충전소도 함께</label>
    </div>
    <div id="gasResult" style="margin-top:10px;"></div>
    <div class="row" style="margin-top:10px;"><button class="btn secondary" type="button" id="gasMapBtn" onclick="gasToggleMap()">🗺 지도로 보기</button></div>
    <div id="gasMapWrap" class="hidden" style="margin-top:8px;">
      <div id="gasMap" style="height:420px; border-radius:10px; border:1px solid var(--border); z-index:0;"></div>
      <div class="muted" style="font-size:12px; margin-top:4px;">색깔 = 브랜드 (빨강 SK · 초록 GS · 노랑 S-OIL · 파랑 현대 · 보라 알뜰·농협) · 파란 점 = 검색 위치</div>
    </div></div>`;
  before.after(sec);
  sec.querySelector("#gasPlace").addEventListener("keydown", e => { if (e.key === "Enter") gasByPlace(); });
  sec.querySelector("#gasSelf").addEventListener("change", () => { gasRender(); if (gasMapOpen()) gasDrawMap(); });
  sec.querySelector("#gasLpg").addEventListener("change", e => { gasState.lpg = e.target.checked; if (gasState.center) gasSearch(gasState.center); });
  sec.querySelector("#gasRadius").addEventListener("change", () => { if (gasState.center) gasSearch(gasState.center); });
  const tabs = document.querySelector("header .tabs");
  const b = document.createElement("button");
  b.className = "tab-btn"; b.dataset.tab = "tab-gas"; b.textContent = "⛽ 주변 주유소";
  b.addEventListener("click", () => {
    document.querySelectorAll(".tab-btn[data-tab]").forEach(x => x.classList.remove("active"));
    document.querySelectorAll(".tab-panel").forEach(p => p.classList.add("hidden"));
    b.classList.add("active");
    sec.classList.remove("hidden");
    if (gasState.map) setTimeout(() => gasState.map.invalidateSize(), 60);
  });
  if (tabs) tabs.appendChild(b);
})();


// =====================================================================
// 🚏 가까운 정류소: 광주 시내버스 하위 메뉴로 분리 / 지도 화면의 버스 새로고침·20초 갱신 제거
// =====================================================================
(() => {
  // 지도·내 위치 화면 정리
  const mapTab = document.getElementById("tab-map");
  if (mapTab) {
    mapTab.querySelectorAll('button[onclick="refreshMapBuses()"]').forEach(b => b.remove());
    const auto = document.getElementById("mapAutoRefresh");
    if (auto) { auto.checked = false; const lb = auto.closest("label"); if (lb) lb.style.display = "none"; }
    const me = mapTab.querySelector('button[onclick="locateMe()"]');
    if (me) me.textContent = "📍 내 위치";
    const ns = document.getElementById("nearbyStops");
    if (ns) ns.style.display = "none";
  }
  // 가까운 정류소 화면 만들기 (주변 정류장 찾기 카드를 옮겨 와요)
  const card = document.getElementById("nearCard");
  const after = document.getElementById("tab-tago");
  if (!card || !after || document.getElementById("tab-nearstop")) return;
  const sec = document.createElement("section");
  sec.id = "tab-nearstop"; sec.className = "tab-panel hidden";
  after.after(sec);
  card.style.marginTop = "0";
  sec.appendChild(card);
  const tabs = document.querySelector("header .tabs");
  const b = document.createElement("button");
  b.className = "tab-btn"; b.dataset.tab = "tab-nearstop"; b.textContent = "🚏 가까운 정류소";
  b.addEventListener("click", () => {
    document.querySelectorAll(".tab-btn[data-tab]").forEach(x => x.classList.remove("active"));
    document.querySelectorAll(".tab-panel").forEach(p => p.classList.add("hidden"));
    b.classList.add("active");
    sec.classList.remove("hidden");
    if (nearState.map) setTimeout(() => nearState.map.invalidateSize(), 60);
    // 처음 열면 내 위치 주변 정류소를 바로 찾아요
    const out = document.getElementById("nearResult");
    if (out && !out.innerHTML.trim() && !nearState.autoTried) { nearState.autoTried = true; nearUseMyLocation(); }
  });
  if (tabs) tabs.appendChild(b);
})();


// =====================================================================
// 🧭 메뉴 다시 구성: 광주 시내버스 · 지도·길찾기 · 열차 · 고속·시외버스
// =====================================================================
const MAIN_NAV = [
  { k: "bus", ic: "🚌", t: "광주 시내버스", d: "도착·위치·정류장", subs: [["tab-easy", "🔍 버스·정류장 검색"], ["tab-tago", "📍 버스 위치"], ["tab-nearstop", "🚏 가까운 정류소"], ["tab-station", "⏱ 정류장 도착 정보"], ["tab-route", "📋 노선 자세히"], ["tab-xfer", "🔁 환승 검색"]] },
  { k: "map", ic: "🗺", t: "지도·길찾기", d: "길찾기·내 위치·주유소", subs: [["tab-shortest", "🧭 길찾기"], ["tab-map", "📍 지도·내 위치"], ["tab-gas", "⛽ 주변 주유소"]] },
  { k: "train", ic: "🚄", t: "열차", d: "KTX·SRT·무궁화", subs: [["tab-train", "🚄 열차 시간표"]] },
  { k: "exp", ic: "🚍", t: "고속·시외버스", d: "시간표·실시간 도착", subs: [["tab-expbus", "🚍 고속·시외버스"]] },
  { k: "med", ic: "💊", t: "약국·병원", d: "주변 약국·병의원", subs: [["tab-med", "💊 주변 약국·병원"]] }
];
(() => {
  const tabs = document.querySelector("header .tabs");
  if (!tabs || document.getElementById("mainNav")) return;
  const st = document.createElement("style");
  st.textContent = `
    header .tabs{display:none !important;}
    #mainNav{display:grid;grid-template-columns:repeat(5,1fr);gap:8px;margin-top:16px;}
    #mainNav .mn{border:none;border-radius:14px;padding:12px 6px 10px;background:rgba(255,255,255,.14);color:#fff;cursor:pointer;text-align:center;transition:background .15s,transform .1s;line-height:1.25;}
    #mainNav .mn:hover{background:rgba(255,255,255,.24);}
    #mainNav .mn:active{transform:scale(.97);}
    #mainNav .mn .i{font-size:26px;display:block;margin-bottom:3px;}
    #mainNav .mn .t{font-size:15px;font-weight:800;display:block;white-space:nowrap;}
    #mainNav .mn .d{font-size:11px;opacity:.8;display:block;margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
    #mainNav .mn.on{background:#fff;color:#1e3a8a;box-shadow:0 4px 14px rgba(0,0,0,.18);}
    #subNav{display:flex;flex-wrap:wrap;gap:6px;margin-top:10px;}
    #subNav::-webkit-scrollbar{display:none;}
    #subNav .sn{border:1px solid rgba(255,255,255,.35);background:transparent;color:#fff;border-radius:20px;padding:7px 14px;font-size:14px;font-weight:600;cursor:pointer;white-space:nowrap;}
    #subNav .sn.on{background:#fff;color:#1e3a8a;border-color:#fff;font-weight:800;}
    #subNav:empty{display:none;}
    body.locked #mainNav, body.locked #subNav{display:none !important;}
    @media (max-width:560px){#mainNav{gap:6px;} #mainNav .mn{padding:10px 2px 8px;} #mainNav .mn .i{font-size:22px;} #mainNav .mn .t{font-size:11px;letter-spacing:-.6px;white-space:normal;word-break:keep-all;} #mainNav .mn .d{display:none;} #subNav{gap:5px;} #subNav .sn{padding:6px 10px;font-size:13px;}}
  `;
  document.head.appendChild(st);
  const nav = document.createElement("div");
  nav.id = "mainNav";
  nav.innerHTML = MAIN_NAV.map(g => `<button type="button" class="mn" data-g="${g.k}"><span class="i">${g.ic}</span><span class="t">${g.t}</span><span class="d">${g.d}</span></button>`).join("");
  const sub = document.createElement("div");
  sub.id = "subNav";
  tabs.after(nav);
  nav.after(sub);
  const lastSub = {};
  try { Object.assign(lastSub, JSON.parse(localStorage.getItem("gjbis_nav_last") || "{}")); } catch {}
  const groupOf = tab => MAIN_NAV.find(g => g.subs.some(s => s[0] === tab));
  const paint = tab => {
    const g = groupOf(tab);
    if (!g) return;
    nav.querySelectorAll(".mn").forEach(b => b.classList.toggle("on", b.dataset.g === g.k));
    sub.innerHTML = g.subs.length > 1 ? g.subs.map(([id, label]) => `<button type="button" class="sn${id === tab ? " on" : ""}" data-tab="${id}">${label}</button>`).join("") : "";
    lastSub[g.k] = tab;
    try { localStorage.setItem("gjbis_nav_last", JSON.stringify(lastSub)); localStorage.setItem("gjbis_nav_tab", tab); } catch {}
  };
  const go = tab => {
    const btn = document.querySelector(`.tab-btn[data-tab="${tab}"]`);
    if (btn) btn.click(); else paint(tab);
  };
  nav.addEventListener("click", e => {
    const b = e.target.closest(".mn");
    if (!b) return;
    const g = MAIN_NAV.find(x => x.k === b.dataset.g);
    go(lastSub[g.k] && g.subs.some(s => s[0] === lastSub[g.k]) ? lastSub[g.k] : g.subs[0][0]);
  });
  sub.addEventListener("click", e => { const b = e.target.closest(".sn"); if (b) go(b.dataset.tab); });
  // 원래 탭 버튼이 눌리면(다른 기능에서 showTab 호출 포함) 새 메뉴도 같이 바뀌어요
  document.querySelectorAll(".tab-btn[data-tab]").forEach(btn => btn.addEventListener("click", () => paint(btn.dataset.tab)));
  let start = "tab-easy";
  try { const s = localStorage.getItem("gjbis_nav_tab"); if (s && groupOf(s) && document.getElementById(s)) start = s; } catch {}
  const cur = document.querySelector(".tab-btn.active");
  if (cur && cur.dataset.tab !== start) { paint(start); setTimeout(() => go(start), 0); } else paint(cur ? cur.dataset.tab : start);
})();


// =====================================================================
// 🗺 노선 「지도에서 보기」: 노선을 그린 뒤 내 위치와 가장 가까운 이 노선 정류장을 함께 보여 줘요
// =====================================================================
async function showLineOnMap(lid) {
  if (!ensureMap()) return;
  mapState.lineId = String(lid || "");
  mapState.route.clearLayers();
  mapState.buses.clearLayers();
  if (!lid) { $("mapInfo").textContent = ""; return; }
  const line = state.lines.find(l => String(l.LINE_ID) === String(lid));
  $("mapInfo").textContent = `${line ? line.LINE_NAME + "번" : ""} 노선을 불러오는 중...`;
  let stops;
  try { stops = await getLineStops(String(lid)); }
  catch (err) { $("mapInfo").innerHTML = `<span class="error">노선 정류소 조회 실패: ${esc(err.message)}</span>`; return; }
  const pts = stops.map(stopLatLng).filter(Boolean);
  if (pts.length > 1) L.polyline(pts, { color: "#1d4ed8", weight: 5, opacity: 0.7 }).addTo(mapState.route);
  stops.forEach(s => addStopMarker(mapState.route, s, { radius: 4, color: "#1d4ed8", weight: 2, fillColor: "#fff", fillOpacity: 1 }));
  if (pts.length) mapState.map.fitBounds(L.latLngBounds(pts), { padding: [30, 30] });
  await refreshMapBuses();
  lineFocusNearMe(String(lid), stops, line);
}
async function lineFocusNearMe(lid, stops, line) {
  if (!mapState.myPos) {
    if (compass.watchId == null) { mapState.autoLocated = true; locateMe(); }
    for (let i = 0; i < 48 && !mapState.myPos; i++) await new Promise(r => setTimeout(r, 250));
  }
  const me = mapState.myPos;
  if (!me || mapState.lineId !== lid) return;
  const M = { LATITUDE: me.lat, LONGITUDE: me.lng };
  let best = null;
  stops.forEach(s => {
    const ll = stopLatLng(s);
    if (!ll) return;
    const d = distM(M, { LATITUDE: ll[0], LONGITUDE: ll[1] });
    if (!best || d < best.d) best = { s, ll, d };
  });
  if (!best) { mapState.map.setView([me.lat, me.lng], 16); return; }
  L.marker(best.ll, { icon: busSignIcon("#b45309", true), zIndexOffset: 900 }).addTo(mapState.route)
    .bindTooltip(`🚏 가장 가까운 ${esc(line ? line.LINE_NAME : "")}번 정류장 · ${esc(best.s.BUSSTOP_NAME)} (${fmtM(best.d)})`, { permanent: true, direction: "top", offset: [0, -30], className: "poi-tip" })
    .bindPopup(() => stopPopupHtml(state.stationById.get(String(best.s.BUSSTOP_ID)) || best.s)).on("popupopen", () => fillPopupArrivals(best.s.BUSSTOP_ID));
  mapState.map.fitBounds(L.latLngBounds([[me.lat, me.lng], best.ll]).pad(0.35), { maxZoom: 17 });
  const info = $("mapInfo");
  if (info && !info.querySelector(".near-me-line")) info.insertAdjacentHTML("beforeend", `<div class="near-me-line" style="margin-top:4px;">📍 내 위치에서 가장 가까운 ${esc(line ? line.LINE_NAME : "")}번 정류장은 <strong>${esc(best.s.BUSSTOP_NAME)}</strong> (${fmtM(best.d)})이에요. 전체 노선은 지도를 축소해서 보세요.</div>`);
}


// =====================================================================
// 📱 모바일 지도 최적화: 화면 폭에 꽉 차게, 높이는 화면 비율로, 버튼·팝업은 손가락 크기로
// =====================================================================
(() => {
  if (document.getElementById("mobileMapCss")) return;
  const ids = ["map", "planMap", "tagoMap", "nearMap", "xferMap", "medMap", "gasMap"];
  const all = ids.map(i => `#${i}`).join(",");
  const small = ids.map(i => `#${i}:not([data-big="1"])`).join(",");
  const st = document.createElement("style");
  st.id = "mobileMapCss";
  st.textContent = `
    @media (max-width:640px){
      main.container{padding:12px;}
      main .card{padding:14px;}
      ${small}{height:min(66vh,560px) !important;min-height:320px;}
      ${all}{margin-left:-14px !important;margin-right:-14px !important;width:calc(100% + 28px) !important;border-radius:0 !important;border-left:0 !important;border-right:0 !important;}
      .leaflet-bar a{width:38px !important;height:38px !important;line-height:38px !important;font-size:20px !important;}
      .leaflet-touch .leaflet-bar a{width:38px !important;height:38px !important;line-height:38px !important;}
      .leaflet-popup-content{margin:10px 12px !important;font-size:14px;line-height:1.5;max-width:calc(100vw - 90px) !important;}
      .leaflet-popup-content .btn{padding:8px 12px;}
      .leaflet-popup-content a{display:inline-block;padding:2px 0;}
      .poi-tip{font-size:11px !important;padding:1px 5px !important;}
      .leaflet-control-attribution{font-size:9px !important;max-width:55vw;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
      .leaflet-top .leaflet-control{margin-top:8px !important;}
      .leaflet-left .leaflet-control{margin-left:8px !important;}
      .leaflet-right .leaflet-control{margin-right:8px !important;}
      .leaflet-bottom .leaflet-control{margin-bottom:8px !important;}
      .leaflet-control-scale{margin-bottom:6px !important;}
    }`;
  document.head.appendChild(st);
  // 화면을 돌리거나 크기가 바뀌면 지도를 다시 맞춰요
  const fix = () => [mapState, planState, tagoMapState, nearState, xferMapState, medState, gasState].forEach(o => { try { if (o && o.map) o.map.invalidateSize(); } catch {} });
  window.addEventListener("orientationchange", () => setTimeout(fix, 300));
})();


// =====================================================================
// 🏪 편의점은 브랜드별 색 배지(이름 표시)로 구분
// =====================================================================
const CONV_BRANDS = [
  [/GS25|지에스25|지에스리테일/i, "GS25", "#1d74d4", "#fff"], [/^CU|씨유|\bCU\b/i, "CU", "#7b2d8e", "#fff"],
  [/세븐|7-?eleven/i, "세븐", "#00843d", "#fff"], [/이마트24|emart24/i, "이마트24", "#f2b705", "#222"],
  [/미니스톱|ministop/i, "미니스톱", "#003da5", "#fff"]
];
function convIcon(p) {
  if (!p || p.grp !== "conv") return null;
  const b = CONV_BRANDS.find(([re]) => re.test(p.name || ""));
  const [t, bg, fg] = b ? [b[1], b[2], b[3]] : ["편의점", "#0ea5e9", "#fff"];
  return L.divIcon({ className: "", iconSize: [64, 22], iconAnchor: [32, 11], popupAnchor: [0, -10],
    html: `<div style="width:max-content;margin:0 auto;height:18px;padding:0 6px;border-radius:9px;background:${bg};color:${fg};border:2px solid #fff;box-shadow:0 1px 3px rgba(0,0,0,.4);font:800 11px/18px -apple-system,'Noto Sans KR',sans-serif;white-space:nowrap;">🏪 ${t}</div>` });
}


// =====================================================================
// 🗺 지도·내 위치: 주변 가게·편의시설은 지도 위쪽 분류 바로만 보여 줘요 (지도 아래 목록 숨김)
// =====================================================================
(() => {
  if (document.getElementById("poiListHideCss")) return;
  const st = document.createElement("style");
  st.id = "poiListHideCss";
  st.textContent = "";
  document.head.appendChild(st);
})();


// =====================================================================
// 🗺 지도·내 위치: 근처 버스정류장 표시 끄기 (가까운 정류소는 「광주 시내버스 > 가까운 정류소」에서)
// =====================================================================
function showNearbyStops() {
  try { if (mapState.nearby) mapState.nearby.clearLayers(); } catch {}
  setTimeout(() => {
    const info = document.getElementById("mapInfo");
    if (info) info.innerHTML = info.innerHTML.replace(/\s*주황색 점은 가까운 정류장이며, 누르면 실시간 도착 정보가 나와요\./, "");
  }, 0);
}


// =====================================================================
// 🗺 지도·내 위치: 버스 노선 선택 칸 숨김 (노선은 「노선 자세히 > 지도에서 보기」로)
// =====================================================================
(() => {
  const sel = document.getElementById("mapLineSelect");
  if (sel) sel.style.display = "none";
  // 위쪽 「📍 내 위치」 버튼도 숨김 (지도 안 오른쪽 아래 📍 버튼으로 찾기)
  const me = document.querySelector('#tab-map button[onclick="locateMe()"]');
  if (me) { const row = me.closest(".row"); me.style.display = "none"; if (row && ![...row.children].some(c => c.style.display !== "none" && c.offsetParent !== null && c !== me && c !== sel)) row.style.display = "none"; }
})();


// =====================================================================
// 🚄 열차 시간표: 이미 출발한 열차는 숨기고, 필요하면 「지난 열차 보기」로 펼치기
// =====================================================================
(() => {
  const box = document.getElementById("trainResult");
  if (!box || document.getElementById("trainPastCss")) return;
  const st = document.createElement("style");
  st.id = "trainPastCss";
  st.textContent = "#trainResult:not(.show-past) .train-past{display:none !important;}";
  document.head.appendChild(st);
  const decorate = () => {
    const past = box.querySelectorAll(".train-past").length;
    const all = box.querySelectorAll(".list-item").length;
    if (!all || box.querySelector(".train-past-ctl")) return;
    box.classList.remove("show-past");
    const ctl = document.createElement("div");
    ctl.className = "train-past-ctl";
    ctl.style.cssText = "margin:8px 0;font-size:13px;";
    if (past === all) ctl.innerHTML = `<div class="status-note">이 날짜의 열차는 모두 출발했어요. 다른 날짜를 골라 보세요.</div>`;
    if (past) {
      const b = document.createElement("button");
      b.type = "button"; b.className = "btn secondary small";
      const paint = () => { b.textContent = box.classList.contains("show-past") ? `▴ 지난 열차 ${past}편 숨기기` : `▾ 이미 출발한 열차 ${past}편 보기`; };
      paint();
      b.onclick = () => { box.classList.toggle("show-past"); paint(); };
      ctl.appendChild(b);
    }
    const first = box.firstElementChild;
    if (first) first.after(ctl); else box.prepend(ctl);
  };
  new MutationObserver(() => decorate()).observe(box, { childList: true });
})();


// =====================================================================
// 🔎 지도 검색창 자동완성: 입력하는 동안 실제 장소·주소 후보를 보여 줘요 (브이월드 검색 API)
// =====================================================================
async function acSearch(q, c) {
  const bbox = c ? `${(c.lng - 0.3).toFixed(4)},${(c.lat - 0.3).toFixed(4)},${(c.lng + 0.3).toFixed(4)},${(c.lat + 0.3).toFixed(4)}` : VW_NEAR_BOX;
  const jobs = [
    vwJsonp({ query: q, type: "place", size: 7, bbox }, 6000).then(r => vwItems(r).map(i => ({ ...vwNorm(i, "place"), kind: "place" }))),
    vwJsonp({ query: q, type: "address", category: "road", size: 5 }, 6000).then(r => vwItems(r).map(i => ({ ...vwNorm(i, "address"), kind: "addr" }))),
    vwJsonp({ query: q, type: "district", category: "L4", size: 3 }, 6000).then(r => vwItems(r).map(i => ({ id: "d" + i.id, name: i.title, addr: "", cat: "행정구역", lat: Number(i.point && i.point.y), lng: Number(i.point && i.point.x), kind: "area" })))
  ];
  if (/\d/.test(q)) jobs.push(vwJsonp({ query: q, type: "address", category: "parcel", size: 4 }, 6000).then(r => vwItems(r).map(i => ({ ...vwNorm(i, "address"), kind: "addr" }))));
  const parts = await Promise.all(jobs.map(j => j.catch(() => [])));
  const seen = new Set(), qk = q.replace(/\s/g, "");
  const out = parts.flat().filter(x => x && x.lat && x.lng && x.name && (x.kind === "place" || !c || (Math.abs(x.lat - c.lat) < 0.5 && Math.abs(x.lng - c.lng) < 0.6)) && !/진출입시설/.test(x.cat || "") && !seen.has(x.name + x.addr) && seen.add(x.name + x.addr));
  const score = x => (x.name.replace(/\s/g, "").startsWith(qk) ? 0 : x.name.replace(/\s/g, "").includes(qk) ? 1 : 2) + (x.kind === "area" ? -0.5 : 0);
  return out.sort((a, b) => score(a) - score(b)).slice(0, 10);
}
function acAttach(box) {
  const inp = box.querySelector('input[type="search"]'), form = box.querySelector("form");
  if (!inp || inp.dataset.ac) return;
  inp.dataset.ac = "1";
  inp.setAttribute("autocomplete", "off");
  form.style.position = "relative";
  const dd = document.createElement("div");
  dd.className = "ac-dd";
  dd.style.cssText = "position:absolute;left:0;right:0;top:calc(100% + 4px);z-index:2000;background:#fff;border:1px solid var(--border);border-radius:10px;box-shadow:0 6px 18px rgba(0,0,0,.15);max-height:320px;overflow:auto;display:none;";
  form.appendChild(dd);
  let seq = 0, tmr = null, list = [], idx = -1;
  const hl = (s, q) => { const i = s.indexOf(q); return i < 0 ? esc(s) : esc(s.slice(0, i)) + `<b style="color:var(--primary);">${esc(q)}</b>` + esc(s.slice(i + q.length)); };
  const close = () => { dd.style.display = "none"; idx = -1; };
  const paint = q => {
    if (!list.length) { dd.innerHTML = `<div class="muted" style="padding:10px 12px;font-size:13px;">「${esc(q)}」로 시작하는 장소·주소가 없어요.</div>`; dd.style.display = "block"; return; }
    dd.innerHTML = list.map((x, k) => `<div data-ac="${k}" style="padding:8px 12px;cursor:pointer;border-bottom:1px solid #f1f5f9;font-size:14px;${k === idx ? "background:#eff6ff;" : ""}">
      <div>${x.kind === "addr" ? "🏠" : x.kind === "area" ? "🗺" : "📍"} ${hl(x.name, q)}</div>
      <div class="muted" style="font-size:12px;">${esc(x.kind === "area" ? "동네" : (x.cat || "").split(" > ").slice(-1)[0] || "주소")}${x.addr && x.addr !== x.name ? ` · ${esc(x.addr)}` : ""}</div></div>`).join("");
    dd.style.display = "block";
  };
  const pick = x => {
    close();
    inp.value = x.name;
    const res = box.querySelector(".vwres");
    if (res) res.innerHTML = "";
    // 지도에서 바로 보여 주기
    const mapEl = box.nextElementSibling;
    const st = [mapState, planState, window.srchState].find(s => s && s.map && s.map.getContainer() === mapEl);
    const m = st && st.map;
    if (!m) { form.requestSubmit(); return; }
    if (acAttach.layer) { try { acAttach.layer.remove(); } catch {} }
    acAttach.layer = L.marker([x.lat, x.lng]).addTo(m).bindPopup(`<strong>${x.kind === "addr" ? "🏠" : "📍"} ${esc(x.name)}</strong>${x.addr && x.addr !== x.name ? `<br>${esc(x.addr)}` : ""}<br><a href="${roadviewUrl(x.lat, x.lng)}" target="_blank" rel="noopener">📷 거리 사진(로드뷰)</a>${st === planState ? `<div style="margin-top:6px;"><button type="button" class="btn small" data-acpt="start">🟢 출발지로</button> <button type="button" class="btn secondary small" data-acpt="end">🔴 도착지로</button></div>` : ""}`);
    acAttach.layer.on("popupopen", ev => ev.popup.getElement().querySelectorAll("[data-acpt]").forEach(b => b.onclick = () => { planSetPoint(b.dataset.acpt, { lat: x.lat, lng: x.lng }, x.name); m.closePopup(); }));
    m.setView([x.lat, x.lng], x.kind === "area" ? 15 : Math.max(m.getZoom(), 17));
    acAttach.layer.openPopup();
    m.getContainer().scrollIntoView({ behavior: "smooth", block: "center" });
  };
  inp.addEventListener("input", () => {
    clearTimeout(tmr);
    const q = inp.value.trim();
    if (q.length < 2 || !vworldKey()) { close(); return; }
    tmr = setTimeout(async () => {
      const my = ++seq;
      dd.innerHTML = `<div class="muted" style="padding:10px 12px;font-size:13px;">찾는 중...</div>`; dd.style.display = "block";
      const mapEl = box.nextElementSibling;
      const st = [mapState, planState, window.srchState].find(s => s && s.map && s.map.getContainer() === mapEl);
      const c = st && st.map ? st.map.getCenter() : { lat: 35.1595, lng: 126.8526 };
      const r = await acSearch(q, { lat: c.lat, lng: c.lng });
      if (my !== seq || inp.value.trim() !== q) return;
      list = r; idx = -1; paint(q);
    }, 300);
  });
  inp.addEventListener("keydown", e => {
    if (dd.style.display === "none" || !list.length) return;
    if (e.key === "ArrowDown") { e.preventDefault(); idx = Math.min(list.length - 1, idx + 1); paint(inp.value.trim()); }
    else if (e.key === "ArrowUp") { e.preventDefault(); idx = Math.max(0, idx - 1); paint(inp.value.trim()); }
    else if (e.key === "Enter" && idx >= 0) { e.preventDefault(); pick(list[idx]); }
    else if (e.key === "Escape") close();
  });
  dd.addEventListener("mousedown", e => e.preventDefault());
  dd.addEventListener("click", e => { const el = e.target.closest("[data-ac]"); if (el) pick(list[+el.dataset.ac]); });
  inp.addEventListener("blur", () => setTimeout(close, 150));
  form.addEventListener("submit", close);
}
(() => {
  const scan = () => document.querySelectorAll('[id$="Search"] form input[type="search"]').forEach(i => acAttach(i.closest('[id$="Search"]')));
  scan();
  new MutationObserver(scan).observe(document.querySelector("main") || document.body, { childList: true, subtree: true });
})();


// =====================================================================
// 🔎 길찾기 출발지·도착지 입력 자동완성: 정류장 + 실제 장소·주소 후보
// =====================================================================
function acAttachPlan(id, which) {
  const inp = document.getElementById(id);
  if (!inp || inp.dataset.ac) return;
  inp.dataset.ac = "1";
  inp.removeAttribute("list");               // 기존 정류장 목록(datalist)과 겹치지 않게
  inp.setAttribute("autocomplete", "off");
  inp.removeAttribute("onchange");
  inp.onchange = null;
  inp.addEventListener("change", () => { if (inp.value !== inp.dataset.picked) planPickByName(which); });
  const wrap = inp.parentElement;
  if (getComputedStyle(wrap).position === "static") wrap.style.position = "relative";
  const dd = document.createElement("div");
  dd.className = "ac-dd";
  dd.style.cssText = "position:absolute;left:0;right:0;z-index:2000;background:#fff;border:1px solid var(--border);border-radius:10px;box-shadow:0 6px 18px rgba(0,0,0,.15);max-height:320px;overflow:auto;display:none;";
  inp.after(dd);
  const place = () => { dd.style.top = (inp.offsetTop + inp.offsetHeight + 4) + "px"; dd.style.left = inp.offsetLeft + "px"; dd.style.width = inp.offsetWidth + "px"; dd.style.right = "auto"; };
  let seq = 0, tmr = null, list = [], idx = -1;
  const hl = (s, q) => { const i = s.indexOf(q); return i < 0 ? esc(s) : esc(s.slice(0, i)) + `<b style="color:var(--primary);">${esc(q)}</b>` + esc(s.slice(i + q.length)); };
  const close = () => { dd.style.display = "none"; idx = -1; };
  const paint = q => {
    place();
    if (!list.length) { dd.innerHTML = `<div class="muted" style="padding:10px 12px;font-size:13px;">「${esc(q)}」에 맞는 정류장·장소·주소가 없어요.</div>`; dd.style.display = "block"; return; }
    dd.innerHTML = list.map((x, k) => `<div data-ac="${k}" style="padding:8px 12px;cursor:pointer;border-bottom:1px solid #f1f5f9;font-size:14px;${k === idx ? "background:#eff6ff;" : ""}">
      <div>${x.kind === "stop" ? "🚏" : x.kind === "addr" ? "🏠" : x.kind === "area" ? "🗺" : "📍"} ${hl(x.name, q)}</div>
      <div class="muted" style="font-size:12px;">${x.dist != null ? `<b style="color:#3182f6;">${fmtM(x.dist)}</b> · ` : ""}${esc(x.kind === "stop" ? "버스 정류장" : x.kind === "area" ? "동네" : (x.cat || "").split(" > ").slice(-1)[0] || "주소")}${x.addr && x.addr !== x.name ? ` · ${esc(x.addr)}` : ""}</div></div>`).join("");
    dd.style.display = "block";
  };
  const pick = x => {
    close();
    const nm = x.kind === "stop" ? `${x.name} 정류장` : x.name;
    inp.value = nm; inp.dataset.picked = nm;
    planEnsureMap();
    planSetPoint(which, { lat: x.lat, lng: x.lng }, nm);
    inp.dataset.picked = inp.value;
  };
  inp.addEventListener("input", () => {
    clearTimeout(tmr);
    const q = inp.value.trim();
    if (q.length < 1) { close(); return; }
    // 정류장은 바로, 장소·주소는 조금 뒤에 이어서 보여 줘요
    // 도착지는 출발지에서 가까운 순으로 보여 줘요
    const ref = which === "end" && planState.start ? planState.start : null;
    const near = arr => { if (!ref) return arr; arr.forEach(x => { x.dist = distM({ LATITUDE: ref.lat, LONGITUDE: ref.lng }, { LATITUDE: x.lat, LONGITUDE: x.lng }); }); return arr.sort((a, b) => a.dist - b.dist); };
    const stops = near(searchStations(q, ref ? 60 : 4).filter(s => Number(s.LATITUDE) && Number(s.LONGITUDE))
      .map(s => ({ kind: "stop", name: s.BUSSTOP_NAME, addr: s.ARS_ID ? `정류장 번호 ${s.ARS_ID}` : "", lat: Number(s.LATITUDE), lng: Number(s.LONGITUDE) }))).slice(0, 4);
    list = stops; idx = -1;
    if (stops.length) paint(q); else close();
    if (q.length < 2 || !vworldKey()) return;
    tmr = setTimeout(async () => {
      const my = ++seq;
      const c = ref || (planState.map ? planState.map.getCenter() : { lat: 35.1595, lng: 126.8526 });
      const r = await acSearch(q, { lat: c.lat, lng: c.lng });
      if (my !== seq || inp.value.trim() !== q) return;
      list = ref ? near(stops.concat(r)).slice(0, 12) : stops.concat(r).slice(0, 12); idx = -1; paint(q);
    }, 300);
  });
  inp.addEventListener("keydown", e => {
    if (dd.style.display === "none" || !list.length) return;
    if (e.key === "ArrowDown") { e.preventDefault(); idx = Math.min(list.length - 1, idx + 1); paint(inp.value.trim()); }
    else if (e.key === "ArrowUp") { e.preventDefault(); idx = Math.max(0, idx - 1); paint(inp.value.trim()); }
    else if (e.key === "Enter") { e.preventDefault(); pick(list[Math.max(0, idx)]); }
    else if (e.key === "Escape") close();
  });
  dd.addEventListener("mousedown", e => e.preventDefault());
  dd.addEventListener("click", e => { const el = e.target.closest("[data-ac]"); if (el) pick(list[+el.dataset.ac]); });
  inp.addEventListener("blur", () => setTimeout(close, 150));
}
acAttachPlan("planStartText", "start");
acAttachPlan("planEndText", "end");


// =====================================================================
// 🔎 버스 번호·정류장 이름 자동완성 (실제 광주 BIS 노선·정류장 자료)
// =====================================================================
function busAcList(q, opt) {
  const raw = String(q || "").trim();
  if (!raw) return [];
  const out = [];
  if (opt.lines) {
    const n = normalizeBusNum(raw.replace(/번$/, ""));
    const rank = s => (s === n ? 0 : s.startsWith(n) ? 1 : 2);
    (state.lines || []).filter(l => normalizeBusNum(l.LINE_NAME).includes(n) || (n.length >= 2 && `${l.DIR_UP_NAME}${l.DIR_DOWN_NAME}`.includes(raw)))
      .sort((a, b) => rank(normalizeBusNum(a.LINE_NAME)) - rank(normalizeBusNum(b.LINE_NAME)) || normalizeBusNum(a.LINE_NAME).localeCompare(normalizeBusNum(b.LINE_NAME), "ko", { numeric: true }))
      .slice(0, opt.stops ? 5 : 10).forEach(l => out.push({ kind: "line", l }));
  }
  if (opt.stops) {
    const k = raw.replace(/\s+/g, "").toLowerCase();
    searchStations(raw, 60).filter(s => String(s.BUSSTOP_NAME || "").replace(/\s+/g, "").toLowerCase().includes(k) || String(s.ARS_ID) === raw)
      .slice(0, opt.lines ? 7 : 10).forEach(s => out.push({ kind: "stop", s }));
  }
  return out;
}
function busAcAttach(id, opt) {
  const inp = document.getElementById(id);
  if (!inp || inp.dataset.bac) return;
  inp.dataset.bac = "1";
  inp.removeAttribute("list");
  inp.setAttribute("autocomplete", "off");
  const wrap = inp.parentElement;
  if (getComputedStyle(wrap).position === "static") wrap.style.position = "relative";
  const dd = document.createElement("div");
  dd.className = "ac-dd";
  dd.style.cssText = "position:absolute;z-index:2000;background:#fff;border:1px solid var(--border);border-radius:10px;box-shadow:0 6px 18px rgba(0,0,0,.15);max-height:340px;overflow:auto;display:none;color:var(--text);text-align:left;";
  inp.after(dd);
  let list = [], idx = -1;
  const hl = (s, q) => { s = String(s || ""); const i = q ? s.indexOf(q) : -1; return i < 0 ? esc(s) : esc(s.slice(0, i)) + `<b style="color:#1d4ed8;background:#fef08a;border-radius:3px;">${esc(q)}</b>` + esc(s.slice(i + q.length)); };
  // 색 배지 안에서는 노란 바탕 + 검은 글씨로 일치한 글자를 또렷하게
  const hlb = (s, q) => { s = String(s || ""); const i = q ? s.indexOf(q) : -1; return i < 0 ? esc(s) : esc(s.slice(0, i)) + `<span style="background:#fde047;color:#111827;border-radius:3px;padding:0 1px;">${esc(q)}</span>` + esc(s.slice(i + q.length)); };
  const close = () => { dd.style.display = "none"; idx = -1; };
  const paint = () => {
    const q = inp.value.trim().replace(/번$/, "");
    dd.style.top = (inp.offsetTop + inp.offsetHeight + 4) + "px"; dd.style.left = inp.offsetLeft + "px"; dd.style.width = Math.max(inp.offsetWidth, 260) + "px";
    if (!list.length) { dd.innerHTML = `<div class="muted" style="padding:10px 12px;font-size:13px;">「${esc(inp.value.trim())}」와(과) 맞는 ${opt.lines && opt.stops ? "버스·정류장" : opt.lines ? "버스 번호" : "정류장"}이 없어요.</div>`; dd.style.display = "block"; return; }
    let lastKind = "";
    dd.innerHTML = list.map((x, k) => {
      const head = opt.lines && opt.stops && x.kind !== lastKind ? `<div style="padding:5px 12px;font-size:12px;font-weight:800;color:var(--muted, #6b7280);background:#f8fafc;">${x.kind === "line" ? "🚌 버스" : "🚏 정류장"}</div>` : "";
      lastKind = x.kind;
      const sel = k === idx ? "background:#eff6ff;" : "";
      if (x.kind === "line") {
        const l = x.l, c = (typeof NV_KIND_COLOR !== "undefined" && NV_KIND_COLOR[String(l.LINE_KIND)]) || "#1f6feb";
        return head + `<div data-bac="${k}" style="padding:8px 12px;cursor:pointer;border-bottom:1px solid #f1f5f9;${sel}">
          <span style="display:inline-block;min-width:44px;text-align:center;background:${c};color:#fff;border-radius:6px;padding:1px 6px;font-weight:800;font-size:14px;">${hlb(l.LINE_NAME, q)}</span>
          <span style="font-size:12px;color:${c};font-weight:700;"> ${esc(kindShort(l.LINE_KIND))}</span>
          <div class="muted" style="font-size:12px;margin-top:2px;">${esc(l.DIR_UP_NAME)} ↔ ${esc(l.DIR_DOWN_NAME)}${l.RUN_INTERVAL ? ` · 배차 ${esc(l.RUN_INTERVAL)}분` : ""}</div></div>`;
      }
      const s = x.s;
      return head + `<div data-bac="${k}" style="padding:8px 12px;cursor:pointer;border-bottom:1px solid #f1f5f9;${sel}">
        <div style="font-size:14px;font-weight:700;">🚏 ${hl(s.BUSSTOP_NAME, inp.value.trim())}</div>
        <div class="muted" style="font-size:12px;">정류장 번호 ${esc(s.ARS_ID || "-")}${s.NEXT_BUSSTOP ? ` · ${esc(s.NEXT_BUSSTOP)} 방면` : ""}</div></div>`;
    }).join("");
    dd.style.display = "block";
  };
  const pick = x => {
    close();
    if (x.kind === "line") { inp.value = x.l.LINE_NAME; opt.onLine && opt.onLine(x.l); }
    else { inp.value = x.s.BUSSTOP_NAME; opt.onStop && opt.onStop(x.s); }
  };
  inp.addEventListener("input", () => { list = busAcList(inp.value, opt); idx = -1; if (inp.value.trim()) paint(); else close(); });
  inp.addEventListener("focus", () => { if (inp.value.trim()) { list = busAcList(inp.value, opt); paint(); } });
  inp.addEventListener("keydown", e => {
    if (dd.style.display === "none" || !list.length) return;
    if (e.key === "ArrowDown") { e.preventDefault(); idx = Math.min(list.length - 1, idx + 1); paint(); }
    else if (e.key === "ArrowUp") { e.preventDefault(); idx = Math.max(0, idx - 1); paint(); }
    else if (e.key === "Enter" && idx >= 0) { e.preventDefault(); e.stopImmediatePropagation(); pick(list[idx]); }
    else if (e.key === "Escape") close();
  }, true);
  dd.addEventListener("mousedown", e => e.preventDefault());
  dd.addEventListener("click", e => { const el = e.target.closest("[data-bac]"); if (el) pick(list[+el.dataset.bac]); });
  inp.addEventListener("blur", () => setTimeout(close, 150));
}
busAcAttach("easyQuery", { lines: true, stops: true, onLine: l => { clearTimeout(debounceTimers.easy); easyOpenLine(l.LINE_ID); }, onStop: s => { clearTimeout(debounceTimers.easy); easyOpenStop(s.BUSSTOP_ID); } });
busAcAttach("stationQuery", { stops: true, onStop: s => {
  clearTimeout(debounceTimers.station);
  const others = searchStations(s.BUSSTOP_NAME).filter(x => String(x.BUSSTOP_ID) !== String(s.BUSSTOP_ID));
  fillStationSelect("stationIdSelect", [s, ...others]);
  $("stationIdSelect").value = String(s.BUSSTOP_ID);
  $("stationMatchInfo").textContent = `「${s.BUSSTOP_NAME}」 (정류장 번호 ${s.ARS_ID || "-"}) 도착 정보예요.`;
  loadArriveInfo(String(s.BUSSTOP_ID));
} });
busAcAttach("routeQuery", { lines: true, onLine: l => { renderLines(); selectLine(l); } });
busAcAttach("tagoBusNo", { lines: true, onLine: () => tagoFindRoute() });


// =====================================================================
// 🕘 최근 길찾기: 체크박스로 골라서 삭제
// =====================================================================
function phs() { return window.__phsSet || (window.__phsSet = new Set()); }
function planHistoryToggle(at, on) { at = Number(at); if (on) phs().add(at); else phs().delete(at); planHistoryRender(); }
function planHistoryToggleAll(on) {
  const box = document.getElementById("planHistory");
  const shown = planHistLoad().slice(0, 30);
  shown.forEach(x => on ? phs().add(x.at) : phs().delete(x.at));
  planHistoryRender();
}
function planHistoryDeleteSelected() {
  const n = phs().size;
  if (!n) return;
  if (!confirm(`고른 길찾기 내역 ${n}개를 지울까요? 지운 내역은 되돌릴 수 없어요.`)) return;
  planHistStore(planHistLoad().filter(x => !phs().has(x.at)));
  phs().clear();
  planHistoryRender();
}
function planHistoryRender() {
  const box = document.getElementById("planHistory");
  if (!box) return;
  const list = planHistLoad();
  [...phs()].forEach(at => { if (!list.some(x => x.at === at)) phs().delete(at); });
  const ago = t => { const m = Math.round((Date.now() - t) / 60000); return m < 1 ? "방금" : m < 60 ? `${m}분 전` : m < 1440 ? `${Math.round(m / 60)}시간 전` : `${new Date(t).getMonth() + 1}/${new Date(t).getDate()}`; };
  const prevSc = box.querySelector(".ph-scroll"), keepTop = prevSc ? prevSc.scrollTop : 0;
  const shown = list.slice(0, 30);
  const allOn = shown.length && shown.every(x => phs().has(x.at));
  const n = phs().size;
  box.innerHTML = !list.length ? "" : `
    <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:6px; margin:10px 0 4px;">
      <label style="font-size:15px; font-weight:800; display:flex; align-items:center; gap:6px; cursor:pointer;">
        <input type="checkbox" ${allOn ? "checked" : ""} onchange="planHistoryToggleAll(this.checked)" style="width:18px;height:18px;" title="보이는 내역 모두 선택" />
        🕘 최근 길찾기 <span class="muted" style="font-weight:400; font-size:12px;">${list.length}개</span>
      </label>
      <span style="display:flex; gap:6px;">
        <button type="button" class="btn small" ${n ? "" : "disabled style=\"opacity:.45;cursor:default;\""} onclick="planHistoryDeleteSelected()">🗑 선택 삭제${n ? ` (${n})` : ""}</button>
        <button type="button" class="btn secondary small" onclick="planHistoryClear()">전체 삭제</button>
      </span>
    </div>
    <div class="ph-scroll" style="display:flex; flex-direction:column; gap:4px; max-height:232px; overflow-y:auto; overscroll-behavior:contain; padding-right:4px;">
      ${shown.map((x, k) => `
        <label style="display:flex; align-items:center; gap:8px; border:1px solid ${phs().has(x.at) ? "var(--primary)" : "var(--border)"}; background:${phs().has(x.at) ? "rgba(31,111,235,.06)" : "transparent"}; border-radius:10px; padding:7px 10px; cursor:pointer;">
          <input type="checkbox" ${phs().has(x.at) ? "checked" : ""} onchange="planHistoryToggle(${x.at}, this.checked)" style="width:18px;height:18px;flex:none;" />
          <span style="flex:1; min-width:0; font-size:14px;">
            <span style="color:#03c75a;">●</span> ${esc(x.s.name)} <span class="muted">→</span> <span style="color:#e03131;">●</span> ${esc(x.e.name)}
            <span class="muted" style="font-size:12px; margin-left:4px;">${ago(x.at)}</span>
          </span>
          <button type="button" class="btn secondary small" onclick="event.preventDefault(); planHistoryUse(${k})" title="이 경로 다시 찾기" style="flex:none;">다시 찾기</button>
        </label>`).join("")}
    </div>
    ${shown.length > 5 ? `<div class="muted" style="font-size:11.5px; margin-top:4px;">↕ 목록을 위아래로 밀어서 더 볼 수 있어요</div>` : ""}
    <div class="muted" style="font-size:11px; margin-top:4px;">체크한 내역만 「선택 삭제」로 지울 수 있어요. 검색 내역은 이 기기(브라우저)에만 저장돼요.</div>`;
  const sc = box.querySelector(".ph-scroll"); if (sc) sc.scrollTop = keepTop;
}
(() => {
  const st = document.createElement("style");
  st.textContent = `.ph-scroll{scrollbar-width:thin;scrollbar-color:#b0b8c1 transparent;}
  .ph-scroll::-webkit-scrollbar{width:6px;} .ph-scroll::-webkit-scrollbar-thumb{background:#b0b8c1;border-radius:3px;} .ph-scroll::-webkit-scrollbar-track{background:transparent;}`;
  document.head.appendChild(st);
})();
planHistoryRender();


// =====================================================================
// 🎨 자동완성 목록 잘 보이게 · 🔓 로그인 정보는 「실시간 API」 옆에 · 🚌 버스 노선을 두 방향으로 나눠 보기
// =====================================================================
(() => {
  if (!document.getElementById("acCss")) {
    const st = document.createElement("style");
    st.id = "acCss";
    st.textContent = `
      .ac-dd{background:#fff !important;color:#0f172a !important;}
      .ac-dd .muted{color:#475569 !important;}
      .ac-dd [data-ac]:hover,.ac-dd [data-bac]:hover{background:#dbeafe !important;}
      .ac-dd [data-ac][style*="background:#eff6ff"],.ac-dd [data-bac][style*="background:#eff6ff"]{background:#bfdbfe !important;box-shadow:inset 4px 0 0 #1d4ed8;}
      .ac-dd b{color:#1d4ed8;background:#fef08a;border-radius:3px;}
      #loginMini{display:inline-flex;align-items:center;gap:6px;margin-left:6px;vertical-align:middle;}
      #loginMini .lm-tag{font-size:12px;font-weight:700;background:rgba(255,255,255,.18);border:1px solid rgba(255,255,255,.45);border-radius:999px;padding:2px 9px;}
      #loginMini button{font-size:12px;font-weight:700;border-radius:999px;padding:2px 10px;border:1px solid rgba(255,255,255,.6);background:transparent;color:inherit;cursor:pointer;}
      .easy-dirs{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:6px;}
      .easy-dirs .ed-col{border:1px solid var(--border);border-radius:12px;padding:6px 4px 8px;min-width:0;}
      .easy-dirs .ed-head{font-weight:800;font-size:14px;padding:6px 8px 8px;border-bottom:1px solid var(--border);margin-bottom:4px;}
      .easy-dirs .stop-line{font-size:14px;margin-left:10px;padding:9px 8px 9px 22px;word-break:keep-all;}
      @media (max-width:560px){.easy-dirs{gap:6px;}.easy-dirs .stop-line{font-size:13px;padding:8px 4px 8px 18px;margin-left:8px;}.easy-dirs .ed-head{font-size:13px;padding:6px 6px 8px;}}
    `;
    document.head.appendChild(st);
  }
  // 로그인 정보: 제목 옆 「실시간 API」 배지 바로 옆에 작게 표시
  const badge = document.getElementById("modeBadge"), box = document.getElementById("loggedInBox");
  if (badge && box && !document.getElementById("loginMini")) {
    const mini = document.createElement("span");
    mini.id = "loginMini";
    mini.innerHTML = `<span class="lm-tag">🔓 로그인됨</span><button type="button" onclick="logout()">로그아웃</button>`;
    badge.after(mini);
    const sync = () => { const on = !box.classList.contains("hidden"); mini.style.display = on ? "inline-flex" : "none"; box.style.display = "none"; };
    sync();
    new MutationObserver(sync).observe(box, { attributes: true, attributeFilter: ["class"] });
  }
})();
async function easyOpenLine(lid, silent) {
  lid = String(lid);
  const line = state.lines.find(l => String(l.LINE_ID) === lid);
  if (!line) return;
  easyState.view = "line"; easyState.id = lid;
  const box = $("easyDetail");
  $("easyMapBtn").onclick = () => { mapState.lineId = lid; showTab("tab-map"); $("mapLineSelect").value = lid; showLineOnMap(lid); };
  if (!silent) { easyShowDetail(); box.innerHTML = `<p class="muted">${esc(lineLabel(line))} 버스 위치를 확인하는 중...</p>`; }
  let stops = [], buses = [];
  try {
    stops = await getLineStops(lid);
    buses = state.usingMock ? [] : bisList(await callBis("busLocationInfo", { LINE_ID: lid }), "BUSLOCATION_LIST");
  } catch (err) {
    box.innerHTML = errorHtml("정보를 불러오지 못했어요", err);
    return;
  }
  if (easyState.view !== "line" || easyState.id !== lid) return;
  const busBySeq = new Map();
  buses.forEach(b => { const k = String(b.SEQ); busBySeq.set(k, (busBySeq.get(k) || 0) + 1); });
  const interval = Number(line.RUN_INTERVAL) ? ` · 약 ${esc(line.RUN_INTERVAL)}분마다` : "";
  const turn = stops.length ? tagoSplit(stops) : 0;
  const hasTurn = stops.length > 1 && turn < stops.length - 1;
  const col = (a, b, d) => {
    const seg = stops.slice(a, b + 1);
    const cnt = seg.reduce((n, s, i) => n + (d === 1 && i === 0 ? 0 : (busBySeq.get(String(s.SEQ)) || 0)), 0);
    return `<div class="ed-col">
      <div class="ed-head" style="color:${TAGO_DIR_COLOR[d]};">${hasTurn ? (d ? "② " : "① ") : ""}${esc(stops[a].BUSSTOP_NAME)} → ${esc(stops[b].BUSSTOP_NAME)}
        <div class="muted" style="font-size:12px;font-weight:400;margin-top:2px;">${seg.length}개 정류장 · 버스 ${cnt}대</div></div>
      ${seg.map((s, i) => {
        const n = d === 1 && i === 0 ? 0 : busBySeq.get(String(s.SEQ));
        const tag = (a + i) === turn && hasTurn ? ` <span class="past-badge">${d ? "출발" : "회차"}</span>` : "";
        return `<div class="stop-line ${n ? "has-bus" : ""}" data-stop="${esc(s.BUSSTOP_ID)}" style="border-left-color:${TAGO_DIR_COLOR[d]}55;">
          ${esc(s.BUSSTOP_NAME)}${tag}${n ? ` <span class="bus-here">🚌${n > 1 ? `×${n}` : ""}</span>` : ""}</div>`;
      }).join("")}</div>`;
  };
  box.innerHTML = `
    <div style="font-size:26px; font-weight:800; color:var(--primary);">${esc(lineLabel(line))} 버스</div>
    <div class="muted" style="margin-top:4px;">${esc(line.DIR_UP_NAME)} ↔ ${esc(line.DIR_DOWN_NAME)}</div>
    <div class="muted" style="font-size:13px;">첫차 ${esc(line.FIRST_RUN_TIME)} · 막차 ${esc(line.LAST_RUN_TIME)}${interval}</div>
    <div class="status-note ${buses.length ? "ok" : ""}" style="font-size:15px;">
      ${buses.length ? `지금 <strong>${buses.length}대</strong>가 운행 중이에요. 🚌 표시가 버스가 있는 곳이에요.` : "지금 운행 중인 버스가 없어요. (운행 시간이 아니거나 정보가 없음)"}
      <span class="muted" style="font-size:12px;"> · ${new Date().toLocaleTimeString("ko-KR")} 기준, 20초마다 자동 갱신</span>
    </div>
    <div class="muted" style="font-size:13px; margin:10px 0 4px;">정류장을 누르면 그 정류장의 도착 시간을 볼 수 있어요.</div>
    ${!stops.length ? `<p class="muted">정류장 정보가 없어요.</p>` : hasTurn
      ? `<div class="easy-dirs">${col(0, turn, 0)}${col(turn, stops.length - 1, 1)}</div>`
      : `<div class="easy-dirs" style="grid-template-columns:1fr;">${col(0, stops.length - 1, 0)}</div>`}`;
  startEasyTimer(20000);
}


// =====================================================================
// 🧭 편의시설을 눌러 「도착지로 / 출발지로」 바로 길찾기 (네이버 지도처럼)
// =====================================================================
function poiSetPlan(which, lat, lng, encName) {
  const name = decodeURIComponent(encName || "");
  const me = mapState && mapState.myPos;
  try { mapState.map && mapState.map.closePopup(); } catch {}
  showTab("tab-shortest");
  planEnsureMap();
  planSetPoint(which, { lat: Number(lat), lng: Number(lng) }, name);
  // 도착지만 정했고 출발지가 비어 있으면 내 위치를 출발지로
  if (which === "end" && !planState.start && me) planSetPoint("start", { lat: me.lat, lng: me.lng }, "내 위치");
  if (planState.start && planState.end) findShortestRoute();
  setTimeout(() => { const el = document.getElementById(planState.start && planState.end ? "shortestResult" : "planMap"); if (el) el.scrollIntoView({ behavior: "smooth", block: "start" }); }, 200);
}


// =====================================================================
// 🏥 병·의원·약국·응급진료: 시간과 상관없이 보이도록 「지역 목록」 API로 바꾸기
//    (위치 API는 지금 문 연 곳만 돌려줘서 밤에는 0곳이 나와요)
// =====================================================================
const NMC_GU = [["동구", 35.146, 126.923], ["서구", 35.152, 126.870], ["남구", 35.133, 126.902], ["북구", 35.174, 126.912], ["광산구", 35.140, 126.794]];
const nmcReqCache = new Map();
function nmcReq(path, params) {
  const key = path + JSON.stringify(params);
  if (!nmcReqCache.has(key)) {
    const p = fetchApi(path, { ...params, pageNo: 1, numOfRows: 2000 }).then(t => medItems(t).filter(x => Number(x.wgs84Lat) && Number(x.wgs84Lon)))
      .catch(e => { nmcReqCache.delete(key); throw e; });
    nmcReqCache.set(key, p);
  }
  return nmcReqCache.get(key);
}
function nmcGuNear(lat, lng, n) {
  return NMC_GU.map(g => [g[0], (g[1] - lat) ** 2 + ((g[2] - lng) * 0.82) ** 2]).sort((a, b) => a[1] - b[1]).slice(0, n).map(g => g[0]);
}
function nmcNorm(x, kind, lat, lng) {
  const d = medTodayIdx(), s = x[`dutyTime${d}s`] || "", e = x[`dutyTime${d}c`] || "";
  const la = Number(x.wgs84Lat), lo = Number(x.wgs84Lon);
  const dist = distM({ LATITUDE: lat, LONGITUDE: lng }, { LATITUDE: la, LONGITUDE: lo });
  return { ...x, kind, dutyDivName: x.dutyDivNam || (kind === "pharm" ? "약국" : "병원"), latitude: la, longitude: lo, startTime: s, endTime: e, distance: (dist / 1000).toFixed(2), er: x.dutyEryn === "1" };
}
// kind: pharm | hosp | er  → 가까운 순 목록
async function nmcNearby(kind, lat, lng) {
  const H = "/B552657/HsptlAsembySearchService/getHsptlMdcncListInfoInqire", P = "/B552657/ErmctInsttInfoInqireService/getParmacyListInfoInqire";
  let jobs;
  if (kind === "er") jobs = NMC_GU.flatMap(([g]) => ["A", "B"].map(z => nmcReq(H, { Q0: "전남광주통합특별시", Q1: g, QZ: z })));
  else if (kind === "hosp") jobs = nmcGuNear(lat, lng, 2).map(g => nmcReq(H, { Q0: "전남광주통합특별시", Q1: g }));
  else jobs = nmcGuNear(lat, lng, 2).flatMap(g => ["광주광역시", "전남광주통합특별시"].map(q0 => nmcReq(P, { Q0: q0, Q1: g })));
  const parts = await Promise.all(jobs.map(j => j.catch(() => null)));
  if (parts.every(p => p === null)) throw new Error("국립중앙의료원 정보를 불러오지 못했어요");
  const seen = new Set();
  return parts.flat().filter(x => x && !seen.has(x.hpid) && seen.add(x.hpid) && (kind !== "er" || x.dutyEryn === "1"))
    .map(x => nmcNorm(x, kind, lat, lng)).sort((a, b) => a.distance - b.distance);
}
function nmcToPoi(x) {
  const open = medOpenNow(x.startTime, x.endTime);
  const ic = x.kind === "er" ? "🚑" : x.kind === "pharm" ? "💊" : /치과/.test(x.dutyDivName) ? "🦷" : /한의원|한방/.test(x.dutyDivName) ? "🌿" : "🏥";
  const hours = x.kind === "er" ? "응급실 24시간 운영" : x.startTime ? `오늘 ${medHm(x.startTime)}~${medHm(x.endTime)}${open === true ? " (영업 중)" : open === false ? " (영업 종료)" : ""}` : "오늘 휴무·시간 정보 없음";
  return { id: "n" + x.hpid, lat: x.latitude, lng: x.longitude, name: x.dutyName, ic, grp: x.kind, cat: x.kind === "er" ? `24시간 응급실 · ${x.dutyEmclsName || x.dutyDivName}` : x.dutyDivName,
    t: { phone: x.dutyTel1, "addr:full": x.dutyAddr, opening_hours: hours }, med: { open: x.kind === "er" ? true : open, hours, plain: x.startTime ? `오늘 ${medHm(x.startTime)}~${medHm(x.endTime)}` : "오늘 휴무·시간 정보 없음", er: x.kind === "er" } };
}
async function erFetch(lat, lng) { try { return (await nmcNearby("er", lat, lng)).map(nmcToPoi); } catch { return []; } }
async function nmcPoiFetch(kind, lat, lng) { try { return (await nmcNearby(kind, lat, lng)).slice(0, 150).map(nmcToPoi); } catch { return []; } }
// 목록 한 줄을 네이버 지도처럼: 영업 상태 · 오늘 시간 · 전화 · 도착지로
function poiMedRow(p, d) {
  const m = p.med, st = m.er ? `<b style="color:#dc2626;">● 24시간 응급실</b>` : m.open === true ? `<b style="color:#16a34a;">● 영업 중</b>` : m.open === false ? `<b style="color:#868e96;">● 영업 종료</b>` : "";
  const enc = encodeURIComponent(p.name).replace(/'/g, "%27");
  return `<div data-poiid="${p.id}" style="cursor:pointer; border:1px solid var(--border); border-radius:10px; padding:8px 10px; font-size:13px; line-height:1.5;">
    <strong style="font-size:14.5px;">${p.ic} ${esc(p.name)}</strong> <span class="muted" style="font-size:12px;">${esc(p.cat)}</span>
    <div>${st} <span class="muted">${esc(m.er ? "" : m.plain)}${m.er ? "" : " · "}${fmtM(d)}</span></div>
    <div class="muted" style="font-size:12px;">${esc(p.t["addr:full"] || "")}</div>
    <div style="display:flex; gap:6px; margin-top:6px;" onclick="event.stopPropagation()">
      ${p.t.phone ? `<a class="btn small secondary" style="text-decoration:none; display:inline-flex; align-items:center; min-height:34px;" href="tel:${esc(p.t.phone)}">📞 전화</a>` : ""}
      <button type="button" class="btn small" style="background:#e03131; border-color:#e03131; color:#fff; min-height:34px;" onclick="poiSetPlan('end', ${p.lat}, ${p.lng}, '${enc}')">🔴 도착지로</button>
    </div></div>`;
}
// 약국·병원 메뉴도 밤에 0곳이 나오지 않게 같은 방식으로
async function medSearch(c) {
  medState.center = c;
  const K = MED_API[medState.kind], out = $("medResult");
  out.innerHTML = `<p class="muted">「${esc(c.name)}」 주변 ${K.nm}을(를) 찾는 중...</p>`;
  try {
    medState.list = (await nmcNearby(medState.kind, c.lat, c.lng)).slice(0, 60);
  } catch (e) {
    out.innerHTML = errorHtml(`${K.nm} 정보를 불러오지 못했어요`, e);
    return;
  }
  medRender();
  if (medMapOpen()) medDrawMap();
}


// =====================================================================
// 🗺 동·구 이름으로 검색하면 네이버 지도처럼 그 동네 경계(영역)를 지도에 그려 줘요 (브이월드 행정경계)
// =====================================================================
const AREA_RE = /(동|가|읍|면|리|구|군)$/;
function areaJsonp(params) {
  return new Promise(res => {
    const cb = "__area" + Date.now() + Math.floor(Math.random() * 1e5);
    const s = document.createElement("script");
    const qs = Object.entries({ service: "data", request: "GetFeature", key: vworldKey(), domain: location.origin, geometry: "true", attribute: "true", format: "json", crs: "EPSG:4326", size: "10", ...params })
      .map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join("&");
    const done = d => { try { delete window[cb]; s.remove(); } catch {} res(d); };
    window[cb] = done;
    s.src = `https://api.vworld.kr/req/data?${qs}&callback=${cb}`;
    s.onerror = () => done(null);
    document.head.appendChild(s);
    setTimeout(() => done(null), 9000);
  });
}
async function areaFind(q, c) {
  const full = String(q || "").trim();
  const last = full.split(/\s+/).pop().replace(/\(.*\)$/, "");
  if (!last || !AREA_RE.test(last)) return null;
  const isGu = /(구|군)$/.test(last);
  const [data, col] = isGu ? ["LT_C_ADSIGG_INFO", "sig_kor_nm"] : ["LT_C_ADEMD_INFO", "emd_kor_nm"];
  const d = await areaJsonp({ data, attrFilter: `${col}:=:${last}` });
  const fs = d && d.response && d.response.result && d.response.result.featureCollection && d.response.result.featureCollection.features || [];
  if (!fs.length) return null;
  const score = f => {
    const fn = f.properties.full_nm || "";
    if (full.includes(" ") && fn.replace(/\s/g, "").endsWith(full.replace(/\s/g, ""))) return -2;
    if (/광주/.test(fn)) return -1;
    const b = L.geoJSON(f).getBounds().getCenter();
    return c ? Math.hypot(b.lat - c.lat, b.lng - c.lng) : 0;
  };
  return fs.slice().sort((a, b) => score(a) - score(b))[0];
}
function areaShow(m, f) {
  if (m._areaLayer) { try { m.removeLayer(m._areaLayer); } catch {} }
  const lay = L.geoJSON(f, { interactive: false, style: { color: "#1d4ed8", weight: 3, opacity: 0.9, fillColor: "#3b82f6", fillOpacity: 0.08, dashArray: "8 5" } }).addTo(m);
  const g = L.layerGroup([lay]).addTo(m);
  const b = lay.getBounds();
  const nm = (f.properties.full_nm || "").replace(/^(전남광주통합특별시|광주광역시)\s*/, "");
  L.marker(b.getCenter(), { interactive: false, icon: L.divIcon({ className: "", iconSize: [0, 0],
    html: `<div style="transform:translate(-50%,-50%);white-space:nowrap;background:#1d4ed8;color:#fff;font-weight:800;font-size:13px;padding:4px 10px;border-radius:999px;box-shadow:0 2px 6px rgba(0,0,0,.3);">📍 ${esc(nm)}</div>` }) }).addTo(g);
  m._areaLayer = g;
  m.fitBounds(b, { padding: [24, 24] });
}
async function areaSearchOn(m, q) {
  if (!m || !vworldKey()) return false;
  const f = await areaFind(q, m.getCenter());
  if (!f) return false;
  areaShow(m, f);
  return true;
}
(() => {
  const hook = box => {
    const form = box.querySelector("form"), inp = box.querySelector('input[type="search"]');
    if (!form || !inp || form.dataset.area) return;
    form.dataset.area = "1";
    const mapOf = () => { const el = box.nextElementSibling; const st = [mapState, planState, window.srchState].find(s => s && s.map && s.map.getContainer() === el); return st && st.map; };
    // 검색 버튼(엔터)으로 동·구 이름을 찾으면 경계도 같이 그려요
    form.addEventListener("submit", () => { const q = inp.value.trim(); if (AREA_RE.test(q.split(/\s+/).pop())) areaSearchOn(mapOf(), q); });
    // 자동완성에서 동네(🗺)를 고르면 경계를 그려요
    box.addEventListener("click", e => {
      const el = e.target.closest(".ac-dd [data-ac]");
      if (!el) return;
      setTimeout(() => { const q = inp.value.trim(); if (AREA_RE.test(q.split(/\s+/).pop())) areaSearchOn(mapOf(), q); }, 50);
    }, true);
  };
  const scan = () => document.querySelectorAll('[id$="Search"]').forEach(b => { if (b.querySelector("form")) hook(b); });
  scan();
  new MutationObserver(scan).observe(document.querySelector("main") || document.body, { childList: true, subtree: true });
})();


// =====================================================================
// 🧭 길찾기 2.0: 네이버처럼 「대중교통 · 자동차 · 도보 · 자전거」 나눠 보기
//   - 대중교통: 운행 시간(첫차·막차) 반영, 지금 안 다니는 버스·지하철은 뒤로 보내고 표시
//   - 자동차·도보·자전거: 실제 도로를 따라 계산 (OpenStreetMap 경로 서버)
// =====================================================================
const ROAD_MODES = {
  car: { p: "routed-car", ic: "🚗", nm: "자동차", c: "#2563eb" },
  foot: { p: "routed-foot", ic: "🚶", nm: "도보", c: "#16a34a" },
  bike: { p: "routed-bike", ic: "🚲", nm: "자전거", c: "#f59f00" }
};
const SUBWAY_HOURS = [5 * 60 + 30, 24 * 60]; // 광주 도시철도 1호선 대략 05:30 ~ 24:00
const roadCache = new Map();
async function roadFetch(mode, s, e) {
  const key = `${mode}:${s.lat.toFixed(5)},${s.lng.toFixed(5)}:${e.lat.toFixed(5)},${e.lng.toFixed(5)}`;
  if (roadCache.has(key)) return roadCache.get(key);
  const p = (async () => {
    const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 12000);
    try {
      const r = await fetch(`https://routing.openstreetmap.de/${ROAD_MODES[mode].p}/route/v1/driving/${s.lng},${s.lat};${e.lng},${e.lat}?overview=full&geometries=geojson&steps=true&alternatives=true`, { signal: ctl.signal });
      const j = await r.json();
      if (j.code !== "Ok" || !j.routes || !j.routes.length) throw new Error(j.message || "경로 없음");
      return j.routes;
    } finally { clearTimeout(t); }
  })();
  roadCache.set(key, p);
  p.catch(() => roadCache.delete(key));
  return p;
}
const hmToMin = v => { const m = String(v || "").match(/(\d{1,2}):?(\d{2})/); return m ? Number(m[1]) * 60 + Number(m[2]) : null; };
// 이 경로의 버스·지하철이 지금 다니는지 확인 (안 다니면 이유를 글로 돌려줘요)
function planOffHours(j) {
  const d = new Date();
  let t = d.getHours() * 60 + d.getMinutes();
  for (const l of j.legs || []) {
    if (l.type === "bus") {
      t += l.wait || 0;
      const tt = t % 1440;
      if (isSub(l.ln)) {
        if (tt < SUBWAY_HOURS[0] || tt >= SUBWAY_HOURS[1]) return `지하철 운행 종료 (첫차 05:30쯤)`;
      } else {
        const f = hmToMin(l.ln.line.FIRST_RUN_TIME), la = hmToMin(l.ln.line.LAST_RUN_TIME);
        // 막차는 기점 출발 시각이라 중간 정류장은 1시간 정도 늦게까지 지나가요
        if (f != null && la != null && (tt < f || tt > la + 60)) return `${l.ln.line.LINE_NAME}번 운행 종료 (첫차 ${l.ln.line.FIRST_RUN_TIME})`;
      }
      t += l.minutes || 0;
    } else t += walkMin(l.d || 0);
  }
  return "";
}
// 택시 시간은 실제 도로 경로(자동차)가 있으면 그걸로
function taxiJourney(d) {
  const car = planState.carRoute;
  if (car && planState.start && planState.end && car.key === planRoadKey()) {
    const min = Math.round(car.duration / 60 * 1.15 + 2);
    return { taxiOnly: true, legs: [], walk: 0, ride: min, wait: 0, transfers: 0, buses: 0, total: min, road: car.distance };
  }
  return { taxiOnly: true, legs: [], walk: 0, ride: taxiMin(d), wait: 0, transfers: 0, buses: 0, total: taxiMin(d), road: d * 1.35 };
}
const planRoadKey = () => `${planState.start.lat},${planState.start.lng}:${planState.end.lat},${planState.end.lng}`;
function planModeBar() {
  const res = document.getElementById("shortestResult");
  if (!res) return;
  let bar = document.getElementById("planModes");
  if (!bar) {
    bar = document.createElement("div");
    bar.id = "planModes";
    bar.style.cssText = "display:grid;grid-template-columns:repeat(4,1fr);gap:6px;margin:12px 0 8px;";
    res.before(bar);
    const road = document.createElement("div");
    road.id = "roadResult";
    res.after(road);
  }
  const mode = planState.mode || "transit";
  const items = [["transit", "🚌", "대중교통"], ["car", "🚗", "자동차"], ["foot", "🚶", "도보"], ["bike", "🚲", "자전거"]];
  bar.innerHTML = items.map(([k, ic, nm]) => {
    const on = k === mode, sum = planState.modeSum && planState.modeSum[k];
    return `<button type="button" data-mode="${k}" style="border:1.5px solid ${on ? "#1d4ed8" : "var(--border)"};background:${on ? "#1d4ed8" : "#fff"};color:${on ? "#fff" : "#111827"};border-radius:12px;padding:8px 4px;min-height:54px;cursor:pointer;font-weight:800;font-size:14px;line-height:1.25;">
      <div style="font-size:19px;">${ic}</div>${nm}${sum ? `<div style="font-size:12px;font-weight:700;opacity:.9;">${sum}</div>` : ""}</button>`;
  }).join("");
  bar.querySelectorAll("[data-mode]").forEach(b => b.onclick = () => { planState.mode = b.dataset.mode; findShortestRoute(); });
}
const KO_TURN = { left: "좌회전", right: "우회전", "slight left": "왼쪽 방향", "slight right": "오른쪽 방향", "sharp left": "크게 좌회전", "sharp right": "크게 우회전", straight: "직진", uturn: "유턴" };
function roadStepText(s) {
  const m = s.maneuver || {}, road = s.name ? `「${s.name}」` : "";
  if (m.type === "depart") return `출발 ${road ? road + " 방향" : ""}`;
  if (m.type === "arrive") return "도착";
  if (m.type === "roundabout" || m.type === "rotary") return `회전교차로에서 ${m.exit || ""}번째 출구 ${road}`;
  const turn = KO_TURN[m.modifier] || "진행";
  return `${turn} ${road}`.trim();
}
function roadRender(mode, routes) {
  const box = document.getElementById("roadResult"), M = ROAD_MODES[mode];
  planState.roadRoutes = routes;
  const card = (r, i) => {
    const min = Math.round(r.duration / 60 * (mode === "car" ? 1.15 : 1)) + (mode === "car" ? 2 : 0);
    const arr = new Date(Date.now() + min * 60000);
    const steps = (r.legs[0].steps || []).filter(s => s.distance > 15 || s.maneuver.type === "arrive");
    return `<div class="nv-card" data-road="${i}" style="cursor:pointer;">
      <div class="nv-top"><div class="nv-min">${Math.floor(min / 60) ? `${Math.floor(min / 60)}<small>시간</small> ` : ""}${min % 60}<small>분</small></div>
        <div class="nv-arr">${hhmm(arr)} 도착</div><div class="nv-tags">${i === 0 ? `<span>${mode === "car" ? "추천" : "최단"}</span>` : `<span>다른 길 ${i}</span>`}</div></div>
      <div class="nv-sub">${M.ic} <b>${M.nm}</b> · 거리 <b>${(r.distance / 1000).toFixed(1)}km</b>${mode === "car" ? " · 실시간 교통은 반영되지 않은 예상 시간이에요" : mode === "foot" ? " · 걷는 속도 시속 약 4~5km 기준" : " · 시속 약 15km 기준"}</div>
      <div class="nv-bar"><div class="nv-seg" style="flex:1;background:${M.c};">${M.ic} ${M.nm} ${fmtMin(min)}</div></div>
      ${steps.length ? `<details ${i === 0 ? "open" : ""} style="margin-top:8px;"><summary class="muted" style="cursor:pointer;font-size:13px;">길 안내 ${steps.length}단계</summary>
        <ol style="margin:6px 0 0 18px;padding:0;font-size:13.5px;line-height:1.7;">${steps.map(s => `<li>${esc(roadStepText(s))} <span class="muted">${s.distance >= 1 && s.maneuver.type !== "arrive" ? fmtM(s.distance) : ""}</span></li>`).join("")}</ol></details>` : ""}
    </div>`;
  };
  box.innerHTML = `<div class="nv-head"><div class="nv-od">🟢 ${esc(planState.start.name)} <span class="muted">→</span> 🔴 ${esc(planState.end.name)}</div></div>
    ${routes.slice(0, 3).map(card).join("")}
    <p class="nv-note">* 경로는 OpenStreetMap 도로 자료로 계산했어요.${mode === "car" ? " 출퇴근 시간에는 더 걸릴 수 있어요." : ""}</p>`;
  box.querySelectorAll("[data-road]").forEach(c => c.onclick = e => { if (!e.target.closest("summary,details")) roadShowOnMap(Number(c.dataset.road)); });
  roadShowOnMap(0);
}
function roadShowOnMap(i) {
  const r = planState.roadRoutes && planState.roadRoutes[i];
  if (!r || !planEnsureMap()) return;
  const lay = planState.layer; lay.clearLayers();
  const M = ROAD_MODES[planState.mode];
  const ll = r.geometry.coordinates.map(([x, y]) => [y, x]);
  L.polyline(ll, { color: "#fff", weight: 9, opacity: 0.9 }).addTo(lay);
  L.polyline(ll, { color: M.c, weight: 6, opacity: 0.95, dashArray: planState.mode === "foot" ? "2 8" : null, lineCap: "round" }).addTo(lay);
  planState.map.fitBounds(L.latLngBounds(ll), { padding: [30, 30] });
  document.querySelectorAll("#roadResult [data-road]").forEach(c => c.style.outline = Number(c.dataset.road) === i ? "2px solid #1d4ed8" : "none");
}
async function findShortestRoute() {
  planModeBar();
  const res = document.getElementById("shortestResult"), road = document.getElementById("roadResult");
  const mode = planState.mode || "transit";
  if (!planState.start || !planState.end) return findShortestRouteTransit();
  const s = planState.start, e = planState.end, key = planRoadKey();
  if (planState.modeKey !== key) { planState.modeKey = key; planState.modeSum = {}; planState.carRoute = null; }
  // 각 이동수단 예상 시간을 탭에 미리 보여 줘요
  ["car", "foot", "bike"].forEach(m => roadFetch(m, s, e).then(rs => {
    if (planState.modeKey !== key) return;
    const min = Math.round(rs[0].duration / 60 * (m === "car" ? 1.15 : 1)) + (m === "car" ? 2 : 0);
    planState.modeSum[m] = fmtMin(min);
    if (m === "car") planState.carRoute = { key, duration: rs[0].duration, distance: rs[0].distance };
    planModeBar();
  }).catch(() => {}));
  if (mode === "transit") {
    road.innerHTML = ""; res.style.display = "";
    try { const rs = await Promise.race([roadFetch("car", s, e), sleepMs(2500).then(() => null)]); if (rs) planState.carRoute = { key, duration: rs[0].duration, distance: rs[0].distance }; } catch {}
    await findShortestRouteTransit();
    const best = (planState.results || []).find(j => !j.walkOnly && !j.taxiOnly && !j.offHours);
    if (best) { planState.modeSum.transit = fmtMin(best.total); planModeBar(); }
    return;
  }
  res.style.display = "none";
  if (typeof planHistorySave === "function") planHistorySave();
  road.innerHTML = `<p class="muted">${ROAD_MODES[mode].ic} ${ROAD_MODES[mode].nm} 경로를 찾는 중이에요...</p>`;
  try { roadRender(mode, await roadFetch(mode, s, e)); }
  catch (err) { road.innerHTML = `<div class="status-note err">${ROAD_MODES[mode].nm} 경로를 찾지 못했어요. 잠시 후 다시 해 보세요. (${esc(err.message || "")})</div>`; }
}
setTimeout(planModeBar, 0);


// =====================================================================
// 🧭 길찾기 입력칸 두 줄(출발 / 도착) + 대중교통 카드: 버스 번호와 시간 구분
// =====================================================================
(() => {
  const st = document.createElement("style");
  st.textContent = `
  .plan-od2{display:grid !important;grid-template-columns:1fr 44px;gap:0 8px;border:1.5px solid var(--border);border-radius:14px;padding:4px 8px 4px 12px;background:#fff;}
  .plan-od2 > div:not(.plan-swap){grid-column:1;display:flex;align-items:center;gap:8px;min-height:50px;}
  .plan-od2 > div:first-child{border-bottom:1px solid var(--border);}
  .plan-od2 .lbl{margin:0 !important;flex:0 0 auto;font-size:14px;font-weight:800;white-space:nowrap;}
  .plan-od2 input{flex:1;min-width:0;border:none !important;box-shadow:none !important;outline:none;font-size:16px;padding:10px 4px;background:transparent;}
  .plan-od2 .plan-swap{grid-column:2;grid-row:1 / span 2;display:flex;align-items:center;justify-content:center;}
  .plan-od2 .plan-swap button{width:40px;height:40px;border-radius:50%;border:1px solid var(--border);background:#f8f9fa;font-size:19px;cursor:pointer;}
  .nv-ride{row-gap:4px;}
  .nv-badge{font-size:14px;padding:3px 9px;border-radius:7px;}
  .nv-time{display:inline-flex;align-items:center;gap:3px;padding:2px 8px;border-radius:7px;border:1.5px solid #343a40;color:#111827;background:#fff;font-weight:800;font-size:13px;white-space:nowrap;}
  .nv-cnt{font-size:12px;color:var(--muted);white-space:nowrap;}
  .nv-seg.bus{font-size:12px;}
  `;
  document.head.appendChild(st);
  const fix = () => {
    const a = document.getElementById("planStartText"), b = document.getElementById("planEndText");
    if (!a || !b) return;
    const g = a.closest(".grid-2");
    if (!g || g.classList.contains("plan-od2")) return;
    g.classList.add("plan-od2");
    const la = a.parentElement.querySelector(".lbl"), lb = b.parentElement.querySelector(".lbl");
    if (la) la.textContent = "🟢 출발";
    if (lb) lb.textContent = "🔴 도착";
    a.placeholder = "출발지 입력 (예: 광주송정역)";
    b.placeholder = "도착지 입력 (예: 국립아시아문화전당)";
    const sw = document.createElement("div");
    sw.className = "plan-swap";
    sw.innerHTML = `<button type="button" title="출발·도착 바꾸기" onclick="planSwap()">⇅</button>`;
    g.appendChild(sw);
  };
  fix(); setTimeout(fix, 500); setTimeout(fix, 2000);
})();


// =====================================================================
// 🔎 지도 검색 메뉴 (길찾기에서 분리): 장소·가게·주소·동네 검색 전용 지도
// =====================================================================
window.srchState = { map: null };
function srchEnsureMap() {
  const S = window.srchState;
  if (S.map) { setTimeout(() => S.map.invalidateSize(), 60); return true; }
  if (!window.L) return false;
  const m = L.map("srchMap").setView([35.1595, 126.8526], 13);
  addBaseLayers(m);
  L.control.scale({ imperial: false, position: "bottomleft" }).addTo(m);
  S.map = m;
  S.poi = attachPoi(m, "srchPoiList");
  addLocateButton(m, "plan");
  setTimeout(() => m.invalidateSize(), 60);
  return true;
}
function srchGoPlan() {
  const b = document.querySelector('.tab-btn[data-tab="tab-shortest"]');
  if (b) b.click();
  if (planState.start && planState.end) setTimeout(() => findShortestRoute(), 300);
}
(() => {
  // 길찾기 화면의 장소 검색창은 없애요 (출발지·도착지 칸에서 바로 검색돼요)
  const old = document.getElementById("planMapSearch");
  if (old) old.remove();
  if (document.getElementById("tab-msearch")) return;
  const sec = document.createElement("section");
  sec.id = "tab-msearch";
  sec.className = "tab-panel hidden";
  sec.innerHTML = `<div class="card">
    <h2 style="margin-top:0;font-size:20px;">🔎 지도 검색 <span class="muted" style="font-size:13px;font-weight:400;">(장소·가게·주소·동네)</span></h2>
    <p class="muted" style="margin:0 0 4px;font-size:13px;">예: 충장로 카페, 광주송정역, 상무대로 201, 치평동 · 결과에서 🟢출발지 / 🔴도착지를 누르면 길찾기에 넣어져요.</p>
    <div id="srchPlanNote" class="status-note" style="display:none;margin-top:8px;font-size:14px;"></div>
    <div id="srchMap" style="height:min(62vh,520px);margin-top:10px;border-radius:12px;border:1px solid var(--border);z-index:0;"></div>
    <div id="srchPoiList"></div>
  </div>`;
  const after = document.getElementById("tab-map") || document.querySelector("main .tab-panel:last-of-type");
  after.after(sec);
  attachMapSearch("srchMap", () => (srchEnsureMap() ? window.srchState.map : null), true);
  // 검색 결과에서 출발지·도착지를 고르면 안내와 「길찾기로」 버튼
  const box = document.getElementById("srchMapSearch");
  if (box) box.addEventListener("click", e => {
    const pt = e.target.closest("[data-pt]");
    if (!pt) return;
    setTimeout(() => {
      const n = document.getElementById("srchPlanNote");
      const s = planState.start, en = planState.end;
      n.style.display = "";
      n.innerHTML = `🟢 출발: <b>${s ? esc(s.name || "고른 곳") : "아직 없음"}</b> · 🔴 도착: <b>${en ? esc(en.name || "고른 곳") : "아직 없음"}</b>
        <button type="button" class="btn small" style="margin-left:6px;" onclick="srchGoPlan()">🧭 길찾기로 ${s && en ? "경로 보기" : "가기"}</button>`;
    }, 50);
  }, true);
  // 메뉴(지도·길찾기 묶음)에 「지도 검색」 추가
  const g = MAIN_NAV.find(x => x.k === "map");
  if (g && !g.subs.some(s => s[0] === "tab-msearch")) { g.subs.splice(1, 0, ["tab-msearch", "🔎 지도 검색"]); g.d = "길찾기·지도 검색·내 위치"; }
  const tabs = document.querySelector("header .tabs");
  const b = document.createElement("button");
  b.className = "tab-btn"; b.dataset.tab = "tab-msearch"; b.textContent = "🔎 지도 검색";
  b.addEventListener("click", () => {
    document.querySelectorAll(".tab-btn[data-tab]").forEach(x => x.classList.remove("active"));
    document.querySelectorAll(".tab-panel").forEach(p => p.classList.add("hidden"));
    b.classList.add("active");
    sec.classList.remove("hidden");
    srchEnsureMap();
    document.querySelectorAll("#mainNav .mn").forEach(x => x.classList.toggle("on", x.dataset.g === "map"));
    document.querySelectorAll("#subNav .sn").forEach(x => x.classList.toggle("on", x.dataset.tab === "tab-msearch"));
    try { localStorage.setItem("gjbis_nav_tab", "tab-msearch"); } catch {}
  });
  if (tabs) tabs.appendChild(b);
  // 메뉴 다시 그리기 (지금 지도·길찾기 묶음이 열려 있으면 하위 메뉴에 바로 보이게)
  const d = document.querySelector('#mainNav .mn[data-g="map"] .d');
  if (d && g) d.textContent = g.d;
  const sub = document.getElementById("subNav");
  const act = document.querySelector(".tab-btn.active");
  if (sub && act && g && g.subs.some(s => s[0] === act.dataset.tab)) {
    sub.innerHTML = g.subs.map(([id, label]) => `<button type="button" class="sn${id === act.dataset.tab ? " on" : ""}" data-tab="${id}">${label}</button>`).join("");
  }
})();


// =====================================================================
// 🚇 광주 지하철 1호선 열차 시간표 (광주교통공사 grtcTimetable · grtcRequiretime)
//   - 역·요일·방향별 시간표, 다음 열차까지 남은 시간, 도착역을 고르면 소요시간·도착 시각
//   - 자료는 자주 바뀌지 않아서 한 번 받으면 이 기기에 7일간 보관해요
// =====================================================================
const SUBWAY_STORE = "gjbis_subway_tt_v2";
const subwayState = { data: null, req: null, loading: null };
const swHm = v => { v = String(v || "").replace(/\D/g, "").padStart(4, "0"); return Number(v.slice(0, 2)) * 60 + Number(v.slice(2)); };
const swFmt = m => `${String(Math.floor(m / 60) % 24).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
const swShort = n => String(n || "").replace(/\(.*\)/, "").replace(/역$/, "");
// 광주교통공사 API는 가끔 응답이 멈춰서, 6초 안에 안 오면 다시 요청해요 (최대 6번)
async function swGet(path, params) {
  const key = getEncodedServiceKey();
  if (!key) throw new Error("로그인 후 이용할 수 있어요 (인증키 없음)");
  const qs = new URLSearchParams(params).toString();
  let last;
  for (let k = 0; k < 6; k++) {
    const ctl = new AbortController(), tm = setTimeout(() => ctl.abort(), 6000 + k * 1500);
    try {
      const r = await fetch(`${API_BASE}${path}?serviceKey=${key}&${qs}`, { signal: ctl.signal });
      const t = await r.text();
      const items = medItems(t);
      return { t, items };
    } catch (e) { last = e; await new Promise(r => setTimeout(r, 400)); }
    finally { clearTimeout(tm); }
  }
  throw new Error(last && last.name === "AbortError" ? "응답 시간 초과" : (last && last.message) || "요청 실패");
}
async function swFetchAll(path, rows) {
  rows = Math.min(rows, 500); // 한 번에 최대 500건
  const first = await swGet(path, { pageNo: 1, numOfRows: rows });
  const doc = new DOMParser().parseFromString(first.t, "text/xml");
  const total = Number(doc.querySelector("totalCount")?.textContent || 0);
  const pages = Math.ceil(total / rows), todo = [], res = [];
  for (let p = 2; p <= pages; p++) todo.push(p);
  let fail = 0;
  await Promise.all(Array.from({ length: 4 }, async () => {
    while (todo.length) { const p = todo.shift(); try { res[p] = (await swGet(path, { pageNo: p, numOfRows: rows })).items; } catch { fail++; } }
  }));
  let items = first.items;
  res.forEach(a => { if (a) items = items.concat(a); });
  items.partial = fail > 0;
  return items;
}
async function subwayLoad(force) {
  if (subwayState.data && !force) return subwayState.data;
  if (!force) {
    try {
      const s = JSON.parse(localStorage.getItem(SUBWAY_STORE) || "null");
      if (s && s.v === 1 && Date.now() - s.t < 7 * 864e5 && s.st && Object.keys(s.st).length > 5) { subwayState.data = s; swApplyHours(s); return s; }
    } catch {}
  }
  if (subwayState.loading) return subwayState.loading;
  subwayState.loading = (async () => {
    const [tt, rq] = await Promise.all([
      swFetchAll("/B551232/grtcTimetable/timetable", 3000),
      swFetchAll("/B551232/grtcRequiretime/requiretime", 1000).catch(() => [])
    ]);
    // st: { 역코드: { n: 역이름, d: { 요일: { 방향: [[분, 종착역코드], ...] } } } }
    const st = {}, names = {};
    tt.forEach(x => {
      const c = x.subwayCord, day = x.day || "평일", dir = x.direction || "1";
      if (!c || !x.time) return;
      names[c] = x.subwayName; if (x.endCord) names[x.endCord] = names[x.endCord] || x.endName;
      let m = swHm(x.time); if (m < 180) m += 1440; // 자정 넘어 다니는 열차
      const o = st[c] || (st[c] = { n: x.subwayName, d: {} });
      ((o.d[day] || (o.d[day] = {}))[dir] || (o.d[day][dir] = [])).push([m, x.endCord]);
    });
    Object.values(st).forEach(o => Object.values(o.d).forEach(dd => Object.values(dd).forEach(a => a.sort((p, q) => p[0] - q[0]))));
    // rq: { "출발-도착": [초, 통과역수] }
    const req = {};
    rq.forEach(x => {
      const t = String(x.time || "").split(":").map(Number);
      if (x.startCord && x.endCord && t.length === 2) req[`${x.startCord}-${x.endCord}`] = [t[0] * 60 + t[1], Number(x.transfer) || 0];
      if (x.startCord) names[x.startCord] = names[x.startCord] || x.startName;
      if (x.endCord) names[x.endCord] = names[x.endCord] || x.endName;
    });
    const data = { v: 1, t: Date.now(), st, req, names, upd: (tt[0] && tt[0].updateDt) || "", partial: !!tt.partial };
    // 일부만 받았으면 저장하지 않고 다음에 다시 받아요
    if (!tt.partial) try { localStorage.setItem(SUBWAY_STORE, JSON.stringify(data)); } catch {}
    subwayState.data = data;
    swApplyHours(data);
    return data;
  })();
  try { return await subwayState.loading; } finally { subwayState.loading = null; }
}
// 길찾기에서 쓰는 지하철 운행 시간(첫차·막차)을 실제 시간표로 맞춰요
function swApplyHours(d) {
  try {
    let lo = 1e9, hi = 0;
    Object.values(d.st).forEach(o => Object.values(o.d["평일"] || {}).forEach(a => a.forEach(([m]) => { lo = Math.min(lo, m); hi = Math.max(hi, m); })));
    if (lo < 1e9 && typeof SUBWAY_HOURS !== "undefined") { SUBWAY_HOURS[0] = lo; SUBWAY_HOURS[1] = hi + 1; }
  } catch {}
}
function swTodayDay(days) {
  const w = new Date().getDay();
  if (w === 6 && days.includes("토요일")) return "토요일";
  if (w === 0 || w === 6) return days.find(d => /휴일|공휴|일요/.test(d)) || days.find(d => d !== "평일") || "평일";
  return days.includes("평일") ? "평일" : days[0];
}
function swReq(d, a, b) {
  const r = d.req[`${a}-${b}`] || d.req[`${b}-${a}`];
  if (r) return r;
  // 자료에 없으면 한 역에 약 2분으로 어림잡아요
  const n = Math.abs(Number(a) - Number(b));
  return [n * 125, n];
}
function subwayRender() {
  const d = subwayState.data, box = document.getElementById("swResult");
  if (!d || !box) return;
  const from = document.getElementById("swFrom").value, to = document.getElementById("swTo").value;
  const day = document.getElementById("swDay").value, showPast = document.getElementById("swPast").checked;
  const o = d.st[from];
  if (!o) { box.innerHTML = `<p class="muted">역을 골라 주세요.</p>`; return; }
  const now = new Date(), nowM = now.getHours() * 60 + now.getMinutes() + (now.getHours() < 3 ? 1440 : 0);
  const isToday = day === swTodayDay(Object.keys(o.d));
  const codes = Object.keys(d.st).sort();
  const lowName = swShort(d.names[codes[0]]), highName = swShort(d.names[codes[codes.length - 1]]);
  const dirInfo = { "1": `⬅ ${lowName} 방면`, "2": `${highName} 방면 ➡` };
  // 도착역을 골랐으면 그쪽으로 가는 방향의 열차만
  let dirs = ["1", "2"], rq = null;
  if (to && to !== from) {
    dirs = [Number(to) < Number(from) ? "1" : "2"];
    rq = swReq(d, from, to);
  }
  const reach = (dir, end) => !to || to === from || !end || (dir === "1" ? Number(end) <= Number(to) : Number(end) >= Number(to));
  const col = dir => {
    const all = ((o.d[day] || {})[dir] || []).filter(([, e]) => reach(dir, e));
    if (!all.length) return `<div class="sw-col"><div class="sw-h">${dirInfo[dir]}</div><p class="muted">이 방향 열차가 없어요 (종착역).</p></div>`;
    const next = isToday ? all.find(([m]) => m >= nowM) : null;
    const nextTwo = isToday ? all.filter(([m]) => m >= nowM).slice(0, 2) : [];
    const head = nextTwo.length ? nextTwo.map(([m, e], k) => `<div class="sw-next${k ? " s2" : ""}"><b>${k ? "다음" : "이번"} 열차 ${swFmt(m)}</b> <span>${m - nowM <= 0 ? "곧 도착" : `${m - nowM}분 후`}</span> <small>${esc(swShort(d.names[e]) || "")}행</small>${rq ? ` <small>→ ${esc(swShort(d.names[to]))} ${swFmt(m + Math.round(rq[0] / 60))} 도착</small>` : ""}</div>`).join("")
      : isToday ? `<div class="sw-next none">🌙 오늘 열차가 끝났어요 · 첫차 ${swFmt(all[0][0])}</div>` : "";
    // 시간대별 표
    const byH = {};
    all.forEach(([m, e]) => { if (isToday && !showPast && m < nowM) return; (byH[Math.floor(m / 60)] = byH[Math.floor(m / 60)] || []).push([m, e]); });
    const lastEnd = all.length ? all[all.length - 1][1] : "";
    const rows = Object.keys(byH).map(Number).sort((a, b) => a - b).map(h => `<div class="sw-row"><div class="sw-hh">${String(h % 24).padStart(2, "0")}</div><div class="sw-mm">${byH[h].map(([m, e]) => {
      const past = isToday && m < nowM, isNext = next && m === next[0];
      const short = e && e !== lastEnd && e !== (dir === "1" ? codes[0] : codes[codes.length - 1]);
      return `<span class="${past ? "past" : ""}${isNext ? " nx" : ""}" title="${esc(swShort(d.names[e]) || "")}행">${String(m % 60).padStart(2, "0")}${short ? `<sup>${esc(swShort(d.names[e]).slice(0, 2))}</sup>` : ""}</span>`;
    }).join("")}</div></div>`).join("");
    return `<div class="sw-col"><div class="sw-h">${dirInfo[dir]} <small>첫차 ${swFmt(all[0][0])} · 막차 ${swFmt(all[all.length - 1][0])}</small></div>${head}
      <div class="sw-tbl">${rows || `<p class="muted" style="padding:8px;">남은 열차가 없어요.</p>`}</div></div>`;
  };
  const trip = rq ? `<div class="sw-trip">🚇 <b>${esc(swShort(o.n))}</b> → <b>${esc(swShort(d.names[to]))}</b> · ${rq[1]}개 역 · 약 <b>${Math.floor(rq[0] / 60)}분${rq[0] % 60 ? ` ${rq[0] % 60}초` : ""}</b></div>` : "";
  box.innerHTML = `${d.partial ? `<div class="status-note err" style="margin-top:8px;">서버 응답이 느려 시간표 일부만 받았어요. <button type="button" class="btn small" onclick="subwayOpen(true)">다시 받기</button></div>` : ""}${trip}<div class="sw-cols">${dirs.map(col).join("")}</div>
    <p class="muted" style="font-size:12px;margin-top:8px;">* 광주교통공사 열차 시간표(기준일 ${esc(String(d.upd).replace(/(\d{4})(\d{2})(\d{2})/, "$1.$2.$3"))}) · 작은 글씨(예: <sup>소태</sup>)는 그 역까지만 가는 열차예요. 실제 운행과 조금 다를 수 있어요.</p>`;
  const nx = box.querySelector(".sw-mm .nx");
  if (nx && isToday) setTimeout(() => nx.scrollIntoView({ block: "nearest" }), 50);
}
async function subwayOpen(force) {
  const box = document.getElementById("swResult");
  box.innerHTML = `<p class="muted">🚇 광주 지하철 시간표를 불러오는 중이에요... (처음 한 번만 조금 걸려요)</p>`;
  let d;
  try { d = await subwayLoad(force); }
  catch (e) { box.innerHTML = `<div class="status-note err">시간표를 불러오지 못했어요: ${esc(e.message)}<br><button type="button" class="btn small" style="margin-top:6px;" onclick="subwayOpen(true)">다시 시도</button></div>`; return; }
  const codes = Object.keys(d.st).sort();
  const fromSel = document.getElementById("swFrom"), toSel = document.getElementById("swTo"), daySel = document.getElementById("swDay");
  if (!fromSel.options.length) {
    let last = "109";
    try { last = localStorage.getItem("gjbis_sw_from") || last; } catch {}
    fromSel.innerHTML = codes.map(c => `<option value="${c}"${c === last ? " selected" : ""}>${esc(swShort(d.st[c].n))}</option>`).join("");
    toSel.innerHTML = `<option value="">(선택 안 함)</option>` + codes.map(c => `<option value="${c}">${esc(swShort(d.st[c].n))}</option>`).join("");
    const days = [...new Set(codes.flatMap(c => Object.keys(d.st[c].d)))];
    daySel.innerHTML = days.map(x => `<option${x === swTodayDay(days) ? " selected" : ""}>${esc(x)}</option>`).join("");
  }
  subwayRender();
}
function subwaySwap() {
  const f = document.getElementById("swFrom"), t = document.getElementById("swTo");
  if (!t.value) return;
  const a = f.value; f.value = t.value; t.value = a;
  subwayRender();
}
(() => {
  if (document.getElementById("tab-subway")) return;
  const st = document.createElement("style");
  st.textContent = `
  .sw-sel{display:grid;grid-template-columns:1fr 40px 1fr;gap:8px;align-items:end;}
  .sw-sel select{width:100%;font-size:16px;padding:10px;border-radius:10px;}
  .sw-sel .sw-swap{height:44px;border-radius:50%;border:1px solid var(--border);background:#f8f9fa;font-size:18px;cursor:pointer;}
  .sw-opt{display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-top:10px;}
  .sw-opt select{font-size:15px;padding:8px 10px;border-radius:10px;}
  .sw-trip{margin:12px 0 4px;padding:10px 12px;border-radius:12px;background:#e6f6f4;color:#05665f;font-size:15px;}
  .sw-cols{display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:12px;margin-top:10px;}
  .sw-col{border:1px solid var(--border);border-radius:14px;overflow:hidden;background:#fff;}
  .sw-h{background:#009088;color:#fff;font-weight:800;padding:10px 12px;font-size:15px;}
  .sw-h small{font-weight:600;opacity:.9;font-size:12px;margin-left:4px;}
  .sw-next{padding:9px 12px;border-bottom:1px solid var(--border);font-size:14px;display:flex;gap:6px;align-items:baseline;flex-wrap:wrap;}
  .sw-next b{font-size:16px;} .sw-next span{color:#e03131;font-weight:800;} .sw-next small{color:var(--muted);}
  .sw-next.s2{background:#fafafa;} .sw-next.s2 b{font-size:14px;} .sw-next.none{color:var(--muted);}
  .sw-tbl{max-height:420px;overflow:auto;}
  .sw-row{display:flex;border-bottom:1px solid #f1f3f5;}
  .sw-hh{flex:0 0 44px;text-align:center;font-weight:800;background:#f8f9fa;padding:6px 0;font-size:14px;}
  .sw-mm{flex:1;display:flex;flex-wrap:wrap;gap:2px 10px;padding:6px 10px;font-size:14px;font-variant-numeric:tabular-nums;}
  .sw-mm .past{color:#c0c4ca;}
  .sw-mm .nx{background:#009088;color:#fff;border-radius:6px;padding:0 5px;font-weight:800;}
  .sw-mm sup{font-size:9px;color:#e8590c;margin-left:1px;}
  `;
  document.head.appendChild(st);
  const sec = document.createElement("section");
  sec.id = "tab-subway";
  sec.className = "tab-panel hidden";
  sec.innerHTML = `<div class="card">
    <h2 style="margin-top:0;font-size:20px;">🚇 광주 지하철 시간표 <span class="muted" style="font-size:13px;font-weight:400;">(1호선 · 광주교통공사)</span></h2>
    <div class="sw-sel">
      <div><label class="lbl">🟢 타는 역</label><select id="swFrom"></select></div>
      <button type="button" class="sw-swap" title="바꾸기" onclick="subwaySwap()">⇄</button>
      <div><label class="lbl">🔴 내릴 역 <span class="muted" style="font-weight:400;">(선택)</span></label><select id="swTo"></select></div>
    </div>
    <div class="sw-opt">
      <label class="lbl" style="margin:0;">요일</label><select id="swDay"></select>
      <label style="font-size:14px;display:flex;align-items:center;gap:4px;"><input type="checkbox" id="swPast"> 지난 열차도 보기</label>
      <button type="button" class="btn secondary small" onclick="subwayRender()">↻ 지금 시각으로</button>
    </div>
    <div id="swResult" style="margin-top:6px;"></div>
  </div>`;
  const after = document.getElementById("tab-train") || document.querySelector("main .tab-panel:last-of-type");
  after.after(sec);
  sec.querySelector("#swFrom").addEventListener("change", e => { try { localStorage.setItem("gjbis_sw_from", e.target.value); } catch {} subwayRender(); });
  ["swTo", "swDay", "swPast"].forEach(id => sec.querySelector("#" + id).addEventListener("change", subwayRender));
  // 열차 메뉴에 「광주 지하철 시간표」 추가
  const g = MAIN_NAV.find(x => x.k === "train");
  if (g && !g.subs.some(s => s[0] === "tab-subway")) { g.subs.push(["tab-subway", "🚇 광주 지하철 시간표"]); g.d = "KTX·SRT·광주 지하철"; }
  const dd = document.querySelector('#mainNav .mn[data-g="train"] .d');
  if (dd && g) dd.textContent = g.d;
  const tabs = document.querySelector("header .tabs");
  const b = document.createElement("button");
  b.className = "tab-btn"; b.dataset.tab = "tab-subway"; b.textContent = "🚇 광주 지하철 시간표";
  b.addEventListener("click", () => {
    document.querySelectorAll(".tab-btn[data-tab]").forEach(x => x.classList.remove("active"));
    document.querySelectorAll(".tab-panel").forEach(p => p.classList.add("hidden"));
    b.classList.add("active");
    sec.classList.remove("hidden");
    document.querySelectorAll("#mainNav .mn").forEach(x => x.classList.toggle("on", x.dataset.g === "train"));
    const sub = document.getElementById("subNav");
    if (sub && g) sub.innerHTML = g.subs.map(([id, label]) => `<button type="button" class="sn${id === "tab-subway" ? " on" : ""}" data-tab="${id}">${label}</button>`).join("");
    try { localStorage.setItem("gjbis_nav_tab", "tab-subway"); } catch {}
    subwayOpen();
  });
  if (tabs) tabs.appendChild(b);
  // 열차 시간표 화면에서도 하위 메뉴가 보이게
  const tr = document.querySelector('.tab-btn[data-tab="tab-train"]');
  if (tr) tr.addEventListener("click", () => setTimeout(() => {
    const sub = document.getElementById("subNav");
    if (sub && g) sub.innerHTML = g.subs.map(([id, label]) => `<button type="button" class="sn${id === "tab-train" ? " on" : ""}" data-tab="${id}">${label}</button>`).join("");
  }, 0));
  const act = document.querySelector(".tab-btn.active");
  const sub = document.getElementById("subNav");
  if (act && act.dataset.tab === "tab-train" && sub && g) sub.innerHTML = g.subs.map(([id, label]) => `<button type="button" class="sn${id === "tab-train" ? " on" : ""}" data-tab="${id}">${label}</button>`).join("");
  // 1분마다 「몇 분 후」 갱신
  setInterval(() => { if (!sec.classList.contains("hidden") && subwayState.data) subwayRender(); }, 60000);
  // 저장된 시간표가 있으면 길찾기 지하철 운행 시간에 바로 반영
  try { const s = JSON.parse(localStorage.getItem(SUBWAY_STORE) || "null"); if (s && s.st) { subwayState.data = s; swApplyHours(s); } } catch {}
})();

// =====================================================================
// 🧭 길찾기: 출발지·도착지 칸 옆에 「경로 찾기」 버튼
// =====================================================================
async function planGoBtn() {
  const a = document.getElementById("planStartText"), b = document.getElementById("planEndText");
  const need = (inp, st) => inp && inp.value.trim() && (!st || (st.name && st.name !== inp.value.trim() && !inp.value.includes(st.name)));
  try {
    if (need(a, planState.start)) await planPickByName("start");
    if (need(b, planState.end)) await planPickByName("end");
  } catch {}
  findShortestRoute();
}
(() => {
  const st = document.createElement("style");
  st.textContent = `
  .plan-od2{grid-template-columns:1fr 42px 68px !important;}
  .plan-od2 > div.plan-go{grid-column:3;grid-row:1 / span 2;display:flex;align-items:stretch;padding:6px 0;border:none;min-height:0;}
  .plan-od2 .plan-go button{width:100%;border:none;border-radius:12px;background:#03c75a;color:#fff;font-weight:800;font-size:13px;line-height:1.3;cursor:pointer;}
  .plan-od2 .plan-go button span{display:block;font-size:20px;}
  .plan-od2 .plan-go button:active{transform:scale(.97);}
  #shortestBtn{display:none !important;}
  `;
  document.head.appendChild(st);
  const fix = () => {
    const g = document.querySelector(".plan-od2");
    if (!g || g.querySelector(".plan-go")) return !!g;
    const d = document.createElement("div");
    d.className = "plan-go";
    d.innerHTML = `<button type="button" title="경로 찾기" onclick="planGoBtn()"><span>🔍</span>경로<br>찾기</button>`;
    g.appendChild(d);
    return true;
  };
  if (!fix()) { setTimeout(fix, 600); setTimeout(fix, 2500); }
})();


// =====================================================================
// 🌤 날씨: ① 오늘·주간 날씨 (Open-Meteo, 인증키 없이) ② 기후 연보 (기상청 지상기상연보 SfcYearlyInfoService)
// =====================================================================
const WX_PLACES = [
  ["here", "📍 내 위치"], ["35.1601,126.8514", "광주 (시청)"], ["35.1461,126.9231", "동구"], ["35.1520,126.8900", "서구"],
  ["35.1330,126.9020", "남구"], ["35.1740,126.9120", "북구"], ["35.1395,126.7937", "광산구"]
];
const WX_CODE = {
  0: ["☀️", "맑음"], 1: ["🌤", "대체로 맑음"], 2: ["⛅", "구름 조금"], 3: ["☁️", "흐림"], 45: ["🌫", "안개"], 48: ["🌫", "안개(서리)"],
  51: ["🌦", "약한 이슬비"], 53: ["🌦", "이슬비"], 55: ["🌧", "강한 이슬비"], 56: ["🌧", "어는 이슬비"], 57: ["🌧", "어는 이슬비"],
  61: ["🌧", "약한 비"], 63: ["🌧", "비"], 65: ["🌧", "강한 비"], 66: ["🌧", "어는 비"], 67: ["🌧", "강한 어는 비"],
  71: ["🌨", "약한 눈"], 73: ["🌨", "눈"], 75: ["❄️", "많은 눈"], 77: ["🌨", "싸락눈"], 80: ["🌦", "약한 소나기"], 81: ["🌧", "소나기"],
  82: ["⛈", "강한 소나기"], 85: ["🌨", "눈 소나기"], 86: ["❄️", "강한 눈 소나기"], 95: ["⛈", "뇌우"], 96: ["⛈", "우박 동반 뇌우"], 99: ["⛈", "강한 우박 뇌우"]
};
const wxCode = c => WX_CODE[c] || ["🌡", "알 수 없음"];
const WX_DIR = ["북", "북북동", "북동", "동북동", "동", "동남동", "남동", "남남동", "남", "남남서", "남서", "서남서", "서", "서북서", "북서", "북북서"];
const wxDir = d => WX_DIR[Math.round(((d % 360) + 360) % 360 / 22.5) % 16];
function wxPm(v, two) {
  if (v == null || isNaN(v)) return ["-", "#868e96"];
  const lim = two ? [15, 35, 75] : [30, 80, 150];
  return v <= lim[0] ? ["좋음", "#1c7ed6"] : v <= lim[1] ? ["보통", "#2b9a3e"] : v <= lim[2] ? ["나쁨", "#e8590c"] : ["매우 나쁨", "#e03131"];
}
const wxState = { pos: null, name: "" };
async function wxGetPos(sel) {
  if (sel !== "here") { const [a, b] = sel.split(",").map(Number); return { lat: a, lng: b, name: (WX_PLACES.find(p => p[0] === sel) || [])[1] }; }
  if (typeof mapState !== "undefined" && mapState.myPos) return { lat: mapState.myPos.lat, lng: mapState.myPos.lng, name: "내 위치" };
  return new Promise(res => {
    if (!navigator.geolocation) return res({ lat: 35.1601, lng: 126.8514, name: "광주 (시청)", fallback: true });
    navigator.geolocation.getCurrentPosition(p => res({ lat: p.coords.latitude, lng: p.coords.longitude, name: "내 위치" }),
      () => res({ lat: 35.1601, lng: 126.8514, name: "광주 (시청)", fallback: true }), { enableHighAccuracy: false, timeout: 8000, maximumAge: 300000 });
  });
}
async function wxLoad() {
  const box = document.getElementById("wxNow"), sel = document.getElementById("wxPlace").value;
  box.innerHTML = `<p class="muted">🌤 날씨를 불러오는 중이에요...</p>`;
  const p = await wxGetPos(sel);
  try { localStorage.setItem("gjbis_wx_place", sel); } catch {}
  const q = `latitude=${p.lat.toFixed(4)}&longitude=${p.lng.toFixed(4)}&timezone=Asia%2FSeoul`;
  let f, a = null;
  try {
    const [r1, r2] = await Promise.all([
      fetch(`https://api.open-meteo.com/v1/forecast?${q}&current=temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,weather_code,wind_speed_10m,wind_direction_10m,is_day&hourly=temperature_2m,precipitation_probability,precipitation,weather_code,is_day&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,precipitation_sum,sunrise,sunset,uv_index_max&forecast_days=7&wind_speed_unit=ms`),
      fetch(`https://air-quality-api.open-meteo.com/v1/air-quality?${q}&current=pm10,pm2_5`).catch(() => null)
    ]);
    f = await r1.json();
    if (r2) a = await r2.json().catch(() => null);
    if (!f.current) throw new Error(f.reason || "자료 없음");
  } catch (e) { box.innerHTML = `<div class="status-note err">날씨를 불러오지 못했어요: ${esc(e.message)} <button type="button" class="btn small" onclick="wxLoad()">다시 시도</button></div>`; return; }
  const c = f.current, [ic, nm] = wxNight(c.weather_code, c.is_day), d = f.daily;
  const pm10 = a && a.current ? a.current.pm10 : null, pm25 = a && a.current ? a.current.pm2_5 : null;
  const g10 = wxPm(pm10), g25 = wxPm(pm25, true);
  // 앞으로 24시간
  const nowIdx = Math.max(0, f.hourly.time.findIndex(t => t >= c.time.slice(0, 13)));
  const hrs = f.hourly.time.slice(nowIdx, nowIdx + 24).map((t, k) => {
    const i = nowIdx + k, [hi] = wxNight(f.hourly.weather_code[i], f.hourly.is_day[i]);
    return `<div class="wx-h"><div class="t">${k ? `${Number(t.slice(11, 13))}시` : "지금"}</div><div class="i">${hi}</div><div class="v">${Math.round(f.hourly.temperature_2m[i])}°</div><div class="p">${f.hourly.precipitation_probability[i] ? `💧${f.hourly.precipitation_probability[i]}%` : "&nbsp;"}</div><div class="mm${f.hourly.precipitation[i] > 0 ? " on" : ""}">${f.hourly.precipitation[i] > 0 ? `${f.hourly.precipitation[i] < 1 ? f.hourly.precipitation[i].toFixed(1) : Math.round(f.hourly.precipitation[i] * 10) / 10}mm` : "0mm"}</div></div>`;
  }).join("");
  const days = d.time.map((t, i) => {
    const dt = new Date(t + "T00:00"), [di, dn] = wxCode(d.weather_code[i]);
    const wd = i === 0 ? "오늘" : i === 1 ? "내일" : "일월화수목금토"[dt.getDay()] + "요일";
    return `<div class="wx-d"><div class="w">${wd}<small>${dt.getMonth() + 1}/${dt.getDate()}</small></div><div class="i" title="${dn}">${di}</div><div class="r">${d.precipitation_probability_max[i] ? `💧${d.precipitation_probability_max[i]}%` : ""}${d.precipitation_sum[i] > 0 ? ` <b class="rmm">☔ ${Math.round(d.precipitation_sum[i] * 10) / 10}mm</b>` : ""}</div><div class="tt"><span class="lo">${Math.round(d.temperature_2m_min[i])}°</span> / <span class="hi">${Math.round(d.temperature_2m_max[i])}°</span></div></div>`;
  }).join("");
  box.innerHTML = `
    <div class="wx-now">
      <div class="big"><span class="ic">${ic}</span><span class="tp">${Math.round(c.temperature_2m)}°</span></div>
      <div class="desc"><b>${esc(p.name || "")}</b> · ${nm}<br>
        체감 ${Math.round(c.apparent_temperature)}° · 최고 ${Math.round(d.temperature_2m_max[0])}° / 최저 ${Math.round(d.temperature_2m_min[0])}°</div>
    </div>
    <div class="wx-grid">
      <div><span>습도</span><b>${c.relative_humidity_2m}%</b></div>
      <div><span>바람</span><b>${wxDir(c.wind_direction_10m)} ${c.wind_speed_10m.toFixed(1)}m/s</b></div>
      <div><span>강수량 (지금)</span><b>${c.precipitation}mm</b><small>오늘 하루 ${Math.round((d.precipitation_sum[0] || 0) * 10) / 10}mm</small></div>
      <div><span>미세먼지</span><b style="color:${g10[1]}">${g10[0]}</b><small>${pm10 != null ? Math.round(pm10) + "㎍/㎥" : ""}</small></div>
      <div><span>초미세먼지</span><b style="color:${g25[1]}">${g25[0]}</b><small>${pm25 != null ? Math.round(pm25) + "㎍/㎥" : ""}</small></div>
      <div><span>자외선(최대)</span><b>${d.uv_index_max[0] != null ? d.uv_index_max[0].toFixed(0) : "-"}</b></div>
      <div><span>해 뜸</span><b>${d.sunrise[0].slice(11, 16)}</b></div>
      <div><span>해 짐</span><b>${d.sunset[0].slice(11, 16)}</b></div>
    </div>
    ${p.fallback && sel === "here" ? `<p class="muted" style="font-size:12px;">위치 권한이 없어 광주 시청 기준으로 보여 드려요.</p>` : ""}
    <h3 class="wx-t">⏱ 시간별 (24시간)</h3><div class="wx-hours">${hrs}</div>
    <h3 class="wx-t">📅 주간 (7일)</h3><div class="wx-days">${days}</div>
    <p class="muted" style="font-size:12px;margin-top:8px;">* 예보: Open-Meteo (${c.time.replace("T", " ")} 기준) · 미세먼지는 모델 예측값이라 에어코리아 측정값과 다를 수 있어요. 기상청 실시간 예보(단기예보 API)를 활용신청하시면 그 자료로 바꿀 수 있어요.</p>`;
}

// ---- 기후 연보 (기상청 지상기상연보) ----
const wxYearCache = {};
async function wxYearGet(op, year) {
  const k = `${op}:${year}`;
  if (wxYearCache[k]) return wxYearCache[k];
  try { const s = JSON.parse(localStorage.getItem("gjbis_wxy_" + k) || "null"); if (s) return wxYearCache[k] = s; } catch {}
  const t = await fetchApi(`/1360000/SfcYearlyInfoService/${op}`, { pageNo: 1, numOfRows: 300, dataType: "JSON", year });
  const j = JSON.parse(t), h = j.response && j.response.header;
  if (h && h.resultCode !== "00") throw new Error(h.resultMsg || "오류");
  const list = (((j.response.body.items || {}).item || [])[0] || {}).temp;
  const info = (list && list.info) || [];
  try { localStorage.setItem("gjbis_wxy_" + k, JSON.stringify(info)); } catch {}
  return wxYearCache[k] = info;
}
const wxN = (v, div = 10) => { const n = Number(String(v ?? "").replace(/^0+(?=\d)/, "")); return v == null || v === "" || v === "null" || isNaN(n) ? null : n / div; };
const wxDate = v => { v = String(v || "").replace(/\D/g, ""); return v.length >= 8 ? `${Number(v.slice(4, 6))}월 ${Number(v.slice(6, 8))}일` : v.length === 4 ? `${Number(v.slice(0, 2))}월 ${Number(v.slice(2))}일` : ""; };
const wxSign = (v, u) => v == null ? "-" : `${v > 0 ? "+" : ""}${Number(v.toFixed(1))}${u}`;
async function wxYearLoad() {
  const box = document.getElementById("wxYear"), y = document.getElementById("wxYearSel").value, stn = document.getElementById("wxStn").value || "156";
  box.innerHTML = `<p class="muted">📊 ${y}년 기후 자료를 불러오는 중이에요...</p>`;
  let s1, s2, ta, rn;
  try {
    [s1, s2, ta, rn] = await Promise.all(["getYearSumry", "getYearSumry2", "getAvgTaAnamaly", "getRnAnamaly"].map(op => wxYearGet(op, y).catch(e => { if (op === "getYearSumry") throw e; return []; })));
  } catch (e) { box.innerHTML = `<div class="status-note err">${esc(y)}년 자료를 불러오지 못했어요: ${esc(e.message)}</div>`; return; }
  // 지점 목록 채우기
  const stSel = document.getElementById("wxStn");
  if (stSel.options.length < 2 && s1.length) {
    const cur = stSel.value || "156";
    stSel.innerHTML = [...s1].sort((a, b) => (a.stn_id == 156 ? -1 : b.stn_id == 156 ? 1 : a.stn_ko.localeCompare(b.stn_ko, "ko"))).map(x => `<option value="${x.stn_id}"${String(x.stn_id) === cur ? " selected" : ""}>${esc(x.stn_ko)}</option>`).join("");
  }
  const f = arr => arr.find(x => String(x.stn_id) === String(stn)) || {};
  const a = f(s1), b = f(s2), t = f(ta), r = f(rn);
  if (!a.stn_ko) { box.innerHTML = `<p class="muted">이 지점의 ${esc(y)}년 자료가 없어요.</p>`; return; }
  const card = (ic, label, val, sub) => `<div class="wy-c"><div class="l">${ic} ${label}</div><div class="v">${val}</div>${sub ? `<div class="s">${sub}</div>` : ""}</div>`;
  const T = wxN(a.va_lst_03), Ta = wxN(a.va_lst_04), R = wxN(a.va_lst_11), Ra = wxN(a.va_lst_12);
  const sun = wxN(b.va_lst_03), sunA = wxN(b.va_lst_04), wind = wxN(b.va_lst_09);
  const cards = [
    card("🌡", "연평균 기온", T != null ? `${T.toFixed(1)}℃` : "-", `평년보다 ${wxSign(Ta, "℃")}`),
    card("🔥", "가장 더웠던 날", wxN(a.va_lst_06) != null ? `${wxN(a.va_lst_06).toFixed(1)}℃` : "-", wxDate(a.va_lst_07)),
    card("🥶", "가장 추웠던 날", wxN(a.va_lst_09) != null ? `${wxN(a.va_lst_09).toFixed(1)}℃` : "-", wxDate(a.va_lst_10)),
    card("☔", "연 강수량", R != null ? `${Math.round(R).toLocaleString()}mm` : "-", `평년보다 ${wxSign(Ra != null ? Math.round(Ra) : null, "mm")}`),
    card("🌧", "하루 최다 비", wxN(a.va_lst_13) != null ? `${wxN(a.va_lst_13).toFixed(1)}mm` : "-", wxDate(a.va_lst_14)),
    card("📆", "비 온 날", a.va_lst_17 && a.va_lst_17 !== "null" ? `${Number(a.va_lst_17)}일` : "-", "하루 1mm 이상"),
    card("💧", "평균 습도", b.va_lst_01 && b.va_lst_01 !== "null" ? `${Number(b.va_lst_01)}%` : "-", ""),
    card("☀️", "일조 시간", sun != null ? `${Math.round(sun).toLocaleString()}시간` : "-", sunA != null ? `평년보다 ${wxSign(Math.round(sunA), "시간")}` : ""),
    card("🌬", "평균 풍속", wind != null ? `${wind.toFixed(1)}m/s` : "-", ""),
    card("❄️", "눈 온 날", b.va_lst_19 && b.va_lst_19 !== "null" ? `${Number(b.va_lst_19)}일` : "-", ""),
    card("🧊", "얼음 언 날", b.va_lst_18 && b.va_lst_18 !== "null" ? `${Number(b.va_lst_18)}일` : "-", ""),
    card("⚡", "천둥·번개", b.va_lst_15 && b.va_lst_15 !== "null" ? `${Number(b.va_lst_15)}일` : "-", `안개 ${b.va_lst_16 && b.va_lst_16 !== "null" ? Number(b.va_lst_16) : "-"}일`)
  ].join("");
  // 월별 평년차 막대
  const bars = (o, div, unit, pos, neg) => {
    const vals = Array.from({ length: 12 }, (_, i) => wxN(o[`va_mon_${String(i + 1).padStart(2, "0")}`], div));
    if (vals.every(v => v == null)) return `<p class="muted">자료가 없어요.</p>`;
    const mx = Math.max(...vals.map(v => Math.abs(v || 0)), 0.1);
    return `<div class="wy-bars">${vals.map((v, i) => `<div class="wy-b"><div class="up">${v > 0 ? `<i style="height:${v / mx * 100}%;background:${pos};"></i>` : ""}</div><div class="dn">${v < 0 ? `<i style="height:${-v / mx * 100}%;background:${neg};"></i>` : ""}</div><div class="m">${i + 1}월</div><div class="n">${v == null ? "-" : wxSign(unit === "mm" ? Math.round(v) : v, "")}</div></div>`).join("")}</div>`;
  };
  box.innerHTML = `<div class="wy-head"><b>${esc(a.stn_ko)}</b> · ${esc(y)}년 기후 요약</div>
    <div class="wy-cards">${cards}</div>
    <h3 class="wx-t">🌡 달마다 기온, 평년과 비교 <small class="muted">(℃, 위=더 따뜻)</small></h3>${bars(t, 10, "℃", "#e8590c", "#1c7ed6")}
    <h3 class="wx-t">☔ 달마다 강수량, 평년과 비교 <small class="muted">(mm, 위=더 많이)</small></h3>${bars(r, 10, "mm", "#1c7ed6", "#e8590c")}
    <p class="muted" style="font-size:12px;margin-top:8px;">* 기상청 지상기상연보 (1년에 한 번 발간 · 평년=30년 평균)</p>`;
}

(() => {
  if (document.getElementById("tab-weather")) return;
  const st = document.createElement("style");
  st.textContent = `
  #mainNav{grid-template-columns:repeat(6,1fr) !important;}
  @media (max-width:560px){#mainNav{grid-template-columns:repeat(3,1fr) !important;} #mainNav .mn .t{font-size:13px !important;} #mainNav .mn .i{font-size:22px;}}
  .wx-bar{display:flex;gap:8px;flex-wrap:wrap;align-items:center;}
  .wx-bar select{font-size:16px;padding:9px 10px;border-radius:10px;}
  .wx-now{display:flex;align-items:center;gap:16px;margin-top:12px;padding:16px;border-radius:16px;background:linear-gradient(135deg,#4dabf7,#1c7ed6);color:#fff;}
  .wx-now .big{display:flex;align-items:center;gap:6px;} .wx-now .ic{font-size:52px;line-height:1;} .wx-now .tp{font-size:50px;font-weight:800;letter-spacing:-2px;}
  .wx-now .desc{font-size:15px;line-height:1.6;}
  .wx-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:6px;margin-top:10px;}
  .wx-grid div{border:1px solid var(--border);border-radius:12px;padding:8px;text-align:center;background:#fff;}
  .wx-grid span{display:block;font-size:12px;color:var(--muted);} .wx-grid b{font-size:15px;} .wx-grid small{display:block;font-size:11px;color:var(--muted);}
  @media (max-width:560px){.wx-grid{grid-template-columns:repeat(2,1fr);} .wx-now .ic{font-size:42px;} .wx-now .tp{font-size:42px;}}
  .wx-t{font-size:16px;margin:16px 0 8px;}
  .wx-hours{display:flex;gap:4px;overflow-x:auto;padding-bottom:6px;}
  .wx-h{flex:0 0 54px;text-align:center;border:1px solid var(--border);border-radius:12px;padding:6px 2px;background:#fff;}
  .wx-h .t{font-size:12px;color:var(--muted);} .wx-h .i{font-size:22px;} .wx-h .v{font-weight:800;} .wx-h .p{font-size:11px;color:#1c7ed6;}
  .wx-days{border:1px solid var(--border);border-radius:14px;overflow:hidden;background:#fff;}
  .wx-d{display:grid;grid-template-columns:90px 40px 1fr auto;align-items:center;gap:6px;padding:9px 12px;border-bottom:1px solid #f1f3f5;}
  .wx-d:last-child{border-bottom:none;} .wx-d .w{font-weight:700;} .wx-d .w small{color:var(--muted);font-weight:400;margin-left:4px;}
  .wx-d .i{font-size:22px;text-align:center;} .wx-d .r{font-size:12px;color:#1c7ed6;} .wx-d .lo{color:#1c7ed6;font-weight:700;} .wx-d .hi{color:#e03131;font-weight:700;}
  .wy-head{margin:12px 0 8px;font-size:16px;}
  .wy-cards{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:8px;}
  .wy-c{border:1px solid var(--border);border-radius:12px;padding:10px;background:#fff;}
  .wy-c .l{font-size:12.5px;color:var(--muted);} .wy-c .v{font-size:20px;font-weight:800;margin-top:2px;} .wy-c .s{font-size:12px;color:var(--muted);}
  .wy-bars{display:grid;grid-template-columns:repeat(12,1fr);gap:3px;border:1px solid var(--border);border-radius:12px;padding:8px 6px;background:#fff;}
  .wy-b{display:flex;flex-direction:column;align-items:center;}
  .wy-b .up,.wy-b .dn{height:46px;width:70%;display:flex;} .wy-b .up{align-items:flex-end;border-bottom:1px solid #adb5bd;} .wy-b .dn{align-items:flex-start;}
  .wy-b i{display:block;width:100%;border-radius:3px;}
  .wy-b .m{font-size:11px;color:var(--muted);margin-top:2px;} .wy-b .n{font-size:10px;font-weight:700;white-space:nowrap;}
  `;
  document.head.appendChild(st);
  const yNow = new Date().getFullYear();
  const mk = (id, inner) => { const s = document.createElement("section"); s.id = id; s.className = "tab-panel hidden"; s.innerHTML = `<div class="card">${inner}</div>`; return s; };
  let savedPlace = "here";
  try { savedPlace = localStorage.getItem("gjbis_wx_place") || savedPlace; } catch {}
  const s1 = mk("tab-weather", `<h2 style="margin-top:0;font-size:20px;">🌤 오늘·주간 날씨</h2>
    <div class="wx-bar"><select id="wxPlace">${WX_PLACES.map(([v, n]) => `<option value="${v}"${v === savedPlace ? " selected" : ""}>${n}</option>`).join("")}</select>
      <button type="button" class="btn secondary small" onclick="wxLoad()">↻ 새로고침</button></div>
    <div id="wxNow"></div>`);
  const s2 = mk("tab-climate", `<h2 style="margin-top:0;font-size:20px;">📊 기후 연보 <span class="muted" style="font-size:13px;font-weight:400;">(기상청 지상기상연보)</span></h2>
    <div class="wx-bar"><select id="wxStn"><option value="156">광주</option></select>
      <select id="wxYearSel">${Array.from({ length: 12 }, (_, i) => yNow - 1 - i).map(y => `<option value="${y}">${y}년</option>`).join("")}</select></div>
    <div id="wxYear"></div>`);
  const host = document.getElementById("tab-subway") || document.getElementById("tab-train") || document.querySelector("main .tab-panel:last-of-type");
  host.after(s1); s1.after(s2);
  s1.querySelector("#wxPlace").addEventListener("change", wxLoad);
  s2.querySelector("#wxStn").addEventListener("change", wxYearLoad);
  s2.querySelector("#wxYearSel").addEventListener("change", wxYearLoad);
  // 메뉴: 「날씨」 묶음 추가
  const g = { k: "wx", ic: "🌤", t: "날씨", d: "오늘·주간·기후", subs: [["tab-weather", "🌤 오늘·주간 날씨"], ["tab-climate", "📊 기후 연보"]] };
  if (!MAIN_NAV.some(x => x.k === "wx")) MAIN_NAV.push(g);
  const nav = document.getElementById("mainNav");
  if (nav && !nav.querySelector('[data-g="wx"]')) nav.insertAdjacentHTML("beforeend", `<button type="button" class="mn" data-g="wx"><span class="i">${g.ic}</span><span class="t">${g.t}</span><span class="d">${g.d}</span></button>`);
  const tabs = document.querySelector("header .tabs");
  const loaded = {};
  [[s1, "tab-weather", "🌤 오늘·주간 날씨", wxLoad], [s2, "tab-climate", "📊 기후 연보", wxYearLoad]].forEach(([sec, id, label, fn]) => {
    const b = document.createElement("button");
    b.className = "tab-btn"; b.dataset.tab = id; b.textContent = label;
    b.addEventListener("click", () => {
      document.querySelectorAll(".tab-btn[data-tab]").forEach(x => x.classList.remove("active"));
      document.querySelectorAll(".tab-panel").forEach(p => p.classList.add("hidden"));
      b.classList.add("active");
      sec.classList.remove("hidden");
      document.querySelectorAll("#mainNav .mn").forEach(x => x.classList.toggle("on", x.dataset.g === "wx"));
      const sub = document.getElementById("subNav");
      if (sub) sub.innerHTML = g.subs.map(([i2, l2]) => `<button type="button" class="sn${i2 === id ? " on" : ""}" data-tab="${i2}">${l2}</button>`).join("");
      try { localStorage.setItem("gjbis_nav_tab", id); } catch {}
      if (!loaded[id] || id === "tab-weather") { loaded[id] = 1; fn(); }
    });
    if (tabs) tabs.appendChild(b);
  });
})();

// 밤에는 맑음·구름 조금을 달 아이콘으로
function wxNight(code, day) { const x = wxCode(code); return day === 0 && code <= 2 ? ["🌙", x[1]] : x; }


// =====================================================================
// 🚇 광주 지하철 시간표 2.0: 초보자용 (노선도에서 역 누르기 · 역 이름 검색 · 가까운 역)
//   - 서버 오류 응답(시간 초과 등)을 「열차 0대」로 착각해 빈 시간표가 저장되던 문제 수정
//   - 역·요일 목록은 자료를 받기 전에도 바로 보여요
// =====================================================================
const SW_STORE3 = "gjbis_subway_tt_v3";
try { localStorage.removeItem("gjbis_subway_tt_v1"); localStorage.removeItem("gjbis_subway_tt_v2"); } catch {}
const swValid = d => !!(d && d.st && Object.keys(d.st).length >= 15);
if (!swValid(subwayState.data)) subwayState.data = null;
const SW_CODES = SUBWAY_NAMES.map((n, k) => String(100 + k));
const SW_DAYS = ["평일", "토요일", "휴일"];
const swNameOf = c => SUBWAY_NAMES[Number(c) - 100] || (subwayState.data && swShort(subwayState.data.names[c])) || c;
async function swGet(path, params) {
  const key = getEncodedServiceKey();
  if (!key) throw new Error("로그인한 뒤에 볼 수 있어요");
  const qs = new URLSearchParams(params).toString();
  let last;
  for (let k = 0; k < 6; k++) {
    const ctl = new AbortController(), tm = setTimeout(() => ctl.abort(), 7000 + k * 2000);
    try {
      const r = await fetch(`${API_BASE}${path}?serviceKey=${key}&${qs}`, { signal: ctl.signal });
      const t = await r.text();
      // 포털 오류 응답(시간 초과·키 오류)은 자료가 아니에요 → 다시 요청
      if (/OpenAPI_ServiceResponse|cmmMsgHeader/.test(t)) { const m = t.match(/<returnAuthMsg>([^<]*)/); throw new Error(m ? m[1] : "서비스 오류"); }
      if (!/<totalCount>/.test(t)) throw new Error("응답 형식이 달라요");
      return { t, items: medItems(t) };
    } catch (e) {
      last = e;
      if (/등록되지 않은|SERVICE_KEY|인증/.test(e.message || "")) break;
      await sleepMs(500 + k * 500);
    } finally { clearTimeout(tm); }
  }
  throw new Error(last && last.name === "AbortError" ? "응답 시간 초과" : (last && last.message) || "요청 실패");
}
async function swFetchAll(path, rows, prog) {
  rows = Math.min(rows, 500);
  const first = await swGet(path, { pageNo: 1, numOfRows: rows });
  const total = Number((first.t.match(/<totalCount>(\d+)/) || [])[1] || 0);
  const pages = Math.max(1, Math.ceil(total / rows)), todo = [], res = [];
  for (let p = 2; p <= pages; p++) todo.push(p);
  let done = 1, fail = 0;
  if (prog) prog(done, pages);
  await Promise.all(Array.from({ length: 4 }, async () => {
    while (todo.length) {
      const p = todo.shift();
      try { res[p] = (await swGet(path, { pageNo: p, numOfRows: rows })).items; } catch { fail++; }
      done++; if (prog) prog(done, pages);
    }
  }));
  let items = first.items;
  res.forEach(a => { if (a) items = items.concat(a); });
  items.partial = fail > 0;
  return items;
}
async function subwayLoad(force) {
  if (!force && swValid(subwayState.data)) return subwayState.data;
  if (!force) {
    try {
      const s = JSON.parse(localStorage.getItem(SW_STORE3) || "null");
      if (swValid(s) && Date.now() - s.t < 7 * 864e5) { subwayState.data = s; swApplyHours(s); return s; }
    } catch {}
  }
  // 사이트에 들어 있는 시간표 파일(subway.json)을 먼저 써요 → 서버가 멈춰도 바로 열려요
  try {
    const r = await fetch("subway.json?v=1");
    const d = r.ok ? await r.json() : null;
    if (swValid(d)) { subwayState.data = d; swApplyHours(d); return d; }
  } catch {}
  if (subwayState.loading) return subwayState.loading;
  subwayState.loading = (async () => {
    subwayState.prog = [0, 24];
    const [tt, rq] = await Promise.all([
      swFetchAll("/B551232/grtcTimetable/timetable", 500, (a, b) => { subwayState.prog = [a, b]; swProgPaint(); }),
      swFetchAll("/B551232/grtcRequiretime/requiretime", 500).catch(() => [])
    ]);
    const st = {}, names = {};
    tt.forEach(x => {
      const c = x.subwayCord, day = x.day || "평일", dir = x.direction || "1";
      if (!c || !x.time) return;
      names[c] = x.subwayName; if (x.endCord) names[x.endCord] = names[x.endCord] || x.endName;
      let m = swHm(x.time); if (m < 180) m += 1440;
      const o = st[c] || (st[c] = { n: x.subwayName, d: {} });
      ((o.d[day] || (o.d[day] = {}))[dir] || (o.d[day][dir] = [])).push([m, x.endCord]);
    });
    Object.values(st).forEach(o => Object.values(o.d).forEach(dd => Object.values(dd).forEach(a => a.sort((p, q) => p[0] - q[0]))));
    const req = {};
    rq.forEach(x => {
      const t = String(x.time || "").split(":").map(Number);
      if (x.startCord && x.endCord && t.length === 2) req[`${x.startCord}-${x.endCord}`] = [t[0] * 60 + t[1], Number(x.transfer) || 0];
    });
    const data = { v: 3, t: Date.now(), st, req, names, upd: (tt[0] && tt[0].updateDt) || "", partial: !!tt.partial };
    if (!swValid(data)) throw new Error("시간표 자료를 받지 못했어요 (서버 응답 없음)");
    if (!tt.partial) try { localStorage.setItem(SW_STORE3, JSON.stringify(data)); } catch {}
    subwayState.data = data;
    swApplyHours(data);
    return data;
  })();
  try { return await subwayState.loading; } finally { subwayState.loading = null; }
}
function swProgPaint() {
  const box = document.getElementById("swResult");
  if (!box || !subwayState.loading) return;
  const [a, b] = subwayState.prog || [0, 24], pct = Math.round(a / Math.max(b, 1) * 100);
  box.innerHTML = `<div class="sw-load"><div>🚇 시간표를 받고 있어요... <b>${pct}%</b></div>
    <div class="bar"><i style="width:${pct}%"></i></div>
    <div class="muted" style="font-size:12.5px;">처음 한 번만 20~30초쯤 걸려요. 그동안 역을 골라 두세요. 다음부터는 바로 열려요.</div></div>`;
}
// ---- 화면 ----
function swPaintPick() {
  const f = document.getElementById("swFrom"), t = document.getElementById("swTo");
  if (!f) return;
  const from = f.value, to = t.value, mode = subwayState.pickMode || "from";
  const lo = to ? Math.min(+from, +to) : 0, hi = to ? Math.max(+from, +to) : 0;
  document.querySelectorAll("#swLine [data-c]").forEach(b => {
    const c = b.dataset.c;
    b.className = "sw-st" + (c === from ? " from" : c === to ? " to" : to && +c > lo && +c < hi ? " mid" : "");
  });
  document.getElementById("swFromName").textContent = from ? swNameOf(from) : "골라 주세요";
  document.getElementById("swToName").textContent = to ? swNameOf(to) : "선택 안 함 (시간표만 보기)";
  document.getElementById("swPickFrom").classList.toggle("on", mode === "from");
  document.getElementById("swPickTo").classList.toggle("on", mode === "to");
  document.getElementById("swHint").innerHTML = mode === "from" ? "👇 노선도에서 <b>타는 역</b>을 누르세요" : "👇 이제 <b>내릴 역</b>을 누르세요 (안 골라도 돼요)";
}
function swPick(c) {
  const f = document.getElementById("swFrom"), t = document.getElementById("swTo");
  if ((subwayState.pickMode || "from") === "from") {
    f.value = c; if (t.value === c) t.value = "";
    try { localStorage.setItem("gjbis_sw_from", c); } catch {}
    subwayState.pickMode = "to";
  } else {
    if (c === f.value) { subwayState.pickMode = "from"; swPaintPick(); return; }
    t.value = c;
  }
  swPaintPick();
  swShow();
}
function swShow() {
  if (swValid(subwayState.data)) subwayRender();
  else if (subwayState.loading) swProgPaint();
}
async function swNearest() {
  const btn = document.getElementById("swNear");
  if (!navigator.geolocation) { alert("이 기기는 위치 기능을 쓸 수 없어요."); return; }
  btn.textContent = "⏳ 찾는 중...";
  navigator.geolocation.getCurrentPosition(p => {
    btn.textContent = "📍 가까운 역";
    let list = [];
    try { list = subwayStations(); } catch {}
    const me = { LATITUDE: p.coords.latitude, LONGITUDE: p.coords.longitude };
    let best = null;
    list.forEach((s, k) => { if (!s.LATITUDE) return; const d = distM(me, s); if (!best || d < best.d) best = { k, d }; });
    if (!best) { alert("역 위치 정보를 불러오지 못했어요. 노선도에서 직접 눌러 주세요."); return; }
    subwayState.pickMode = "from";
    swPick(String(100 + best.k));
    const n = document.getElementById("swNearInfo");
    n.textContent = `가장 가까운 역은 ${swNameOf(String(100 + best.k))}역 (약 ${best.d >= 1000 ? (best.d / 1000).toFixed(1) + "km" : Math.round(best.d / 10) * 10 + "m"})이에요.`;
  }, () => { btn.textContent = "📍 가까운 역"; alert("위치 권한이 없어요. 노선도에서 역을 직접 눌러 주세요."); }, { timeout: 10000, maximumAge: 120000 });
}
function swBuildUi() {
  const sec = document.getElementById("tab-subway");
  if (!sec || sec.dataset.v2) return;
  sec.dataset.v2 = "1";
  let last = "109";
  try { last = localStorage.getItem("gjbis_sw_from") || last; } catch {}
  if (!SW_CODES.includes(last)) last = "109";
  const today = swTodayDay(SW_DAYS);
  sec.innerHTML = `<div class="card">
    <h2 style="margin-top:0;font-size:20px;">🚇 광주 지하철 시간표 <span class="muted" style="font-size:13px;font-weight:400;">(1호선)</span></h2>
    <div class="sw-find">
      <input type="search" id="swSearch" placeholder="🔎 역 이름 검색 (예: 상무, 송정, 문화전당)" autocomplete="off">
      <button type="button" class="btn secondary" id="swNear" onclick="swNearest()">📍 가까운 역</button>
    </div>
    <div id="swNearInfo" class="muted" style="font-size:13px;margin-top:4px;"></div>
    <div class="sw-pick">
      <button type="button" id="swPickFrom" class="sw-pk from" onclick="subwayState.pickMode='from';swPaintPick()"><small>🟢 타는 역</small><b id="swFromName"></b></button>
      <button type="button" class="sw-swap2" title="타는 역·내릴 역 바꾸기" onclick="subwaySwap();swPaintPick()">⇄</button>
      <button type="button" id="swPickTo" class="sw-pk to" onclick="subwayState.pickMode='to';swPaintPick()"><small>🔴 내릴 역</small><b id="swToName"></b></button>
    </div>
    <div id="swHint" class="sw-hint"></div>
    <div class="sw-line" id="swLine">${SW_CODES.map(c => `<button type="button" data-c="${c}" class="sw-st">${esc(SUBWAY_NAMES[+c - 100])}</button>`).join("")}</div>
    <div class="sw-opt">
      <span class="lbl" style="margin:0;">요일</span>
      <div class="sw-days">${SW_DAYS.map(d => `<button type="button" data-day="${d}" class="${d === today ? "on" : ""}">${d}${d === today ? " (오늘)" : ""}</button>`).join("")}</div>
      <label style="font-size:14px;display:flex;align-items:center;gap:4px;"><input type="checkbox" id="swPast"> 지난 열차도 보기</label>
      <button type="button" class="btn secondary small" id="swClearTo">내릴 역 지우기</button>
    </div>
    <select id="swFrom" hidden>${SW_CODES.map(c => `<option value="${c}"${c === last ? " selected" : ""}>${esc(SUBWAY_NAMES[+c - 100])}</option>`).join("")}</select>
    <select id="swTo" hidden><option value="">(선택 안 함)</option>${SW_CODES.map(c => `<option value="${c}">${esc(SUBWAY_NAMES[+c - 100])}</option>`).join("")}</select>
    <select id="swDay" hidden>${SW_DAYS.map(d => `<option${d === today ? " selected" : ""}>${d}</option>`).join("")}</select>
    <div id="swResult" style="margin-top:6px;"></div>
  </div>`;
  subwayState.pickMode = "to";
  sec.querySelector("#swLine").addEventListener("click", e => { const b = e.target.closest("[data-c]"); if (b) swPick(b.dataset.c); });
  sec.querySelector(".sw-days").addEventListener("click", e => {
    const b = e.target.closest("[data-day]"); if (!b) return;
    sec.querySelectorAll(".sw-days button").forEach(x => x.classList.toggle("on", x === b));
    sec.querySelector("#swDay").value = b.dataset.day; swShow();
  });
  sec.querySelector("#swPast").addEventListener("change", swShow);
  sec.querySelector("#swClearTo").addEventListener("click", () => { sec.querySelector("#swTo").value = ""; subwayState.pickMode = "to"; swPaintPick(); swShow(); });
  const inp = sec.querySelector("#swSearch");
  const norm = s => String(s).replace(/\s|역$/g, "").replace(/·/g, "");
  const match = q => SW_CODES.filter(c => { const n = norm(SUBWAY_NAMES[+c - 100]); return n.includes(q) || (q === "공항" && c === "115") || (q.length >= 2 && /^김대중|마륵|컨벤션/.test(q) && c === "114"); });
  inp.addEventListener("input", () => {
    const q = norm(inp.value);
    sec.querySelectorAll("#swLine [data-c]").forEach(b => b.classList.toggle("dim", !!q && !match(q).includes(b.dataset.c)));
  });
  inp.addEventListener("keydown", e => {
    if (e.key !== "Enter") return;
    e.preventDefault();
    const q = norm(inp.value), m = q ? match(q) : [];
    if (!m.length) { document.getElementById("swNearInfo").textContent = `「${inp.value}」 역을 찾지 못했어요. 노선도에서 골라 주세요.`; return; }
    swPick(m[0]); inp.value = ""; sec.querySelectorAll("#swLine .dim").forEach(b => b.classList.remove("dim"));
    document.getElementById("swNearInfo").textContent = "";
  });
  swPaintPick();
}
async function subwayOpen(force) {
  swBuildUi();
  swPaintPick();
  const box = document.getElementById("swResult");
  if (!force && swValid(subwayState.data)) { subwayRender(); return; }
  swProgPaint();
  if (!subwayState.loading) box.innerHTML = `<p class="muted">🚇 시간표를 확인하는 중이에요...</p>`;
  try { await subwayLoad(force); }
  catch (e) {
    box.innerHTML = `<div class="status-note err">시간표를 불러오지 못했어요: ${esc(e.message)}<br>광주교통공사 서버가 잠시 느릴 수 있어요.
      <button type="button" class="btn small" style="margin-top:6px;" onclick="subwayOpen(true)">↻ 다시 받기</button></div>`;
    return;
  }
  subwayRender();
}
(() => {
  const st = document.createElement("style");
  st.textContent = `
  .sw-find{display:flex;gap:8px;}
  .sw-find input{flex:1;min-width:0;font-size:16px;padding:11px 12px;border-radius:12px;border:1.5px solid var(--border);}
  .sw-pick{display:grid;grid-template-columns:1fr 44px 1fr;gap:8px;margin-top:10px;align-items:center;}
  .sw-pk{border:2px solid var(--border);border-radius:14px;background:#fff;padding:8px 10px;text-align:left;cursor:pointer;min-height:58px;}
  .sw-pk small{display:block;font-size:12px;color:var(--muted);} .sw-pk b{font-size:17px;}
  .sw-pk.from.on{border-color:#16a34a;box-shadow:0 0 0 3px rgba(22,163,74,.15);} .sw-pk.to.on{border-color:#e03131;box-shadow:0 0 0 3px rgba(224,49,49,.12);}
  .sw-swap2{width:44px;height:44px;border-radius:50%;border:1px solid var(--border);background:#f8f9fa;font-size:18px;cursor:pointer;}
  .sw-hint{margin:10px 0 6px;font-size:14px;color:#05665f;}
  .sw-line{display:grid;grid-template-columns:repeat(auto-fill,minmax(96px,1fr));gap:6px;padding:10px;border-radius:14px;background:#f1f8f7;border:1px solid #cfe9e6;}
  .sw-st{min-height:46px;border:2px solid #009088;border-radius:12px;background:#fff;color:#05665f;font-weight:700;font-size:14px;cursor:pointer;padding:4px;word-break:keep-all;line-height:1.2;}
  .sw-st:active{transform:scale(.97);}
  .sw-st.from{background:#16a34a;border-color:#16a34a;color:#fff;} .sw-st.to{background:#e03131;border-color:#e03131;color:#fff;}
  .sw-st.mid{background:#d3f0ec;} .sw-st.dim{opacity:.25;}
  .sw-days{display:flex;gap:4px;}
  .sw-days button{border:1.5px solid var(--border);background:#fff;border-radius:18px;padding:7px 12px;font-size:14px;cursor:pointer;}
  .sw-days button.on{background:#009088;border-color:#009088;color:#fff;font-weight:800;}
  .sw-load{margin-top:10px;padding:12px;border-radius:12px;background:#f8f9fa;font-size:15px;}
  .sw-load .bar{height:10px;border-radius:5px;background:#e9ecef;margin:8px 0;overflow:hidden;} .sw-load .bar i{display:block;height:100%;background:#009088;transition:width .3s;}
  @media (max-width:560px){.sw-line{grid-template-columns:repeat(3,1fr);} .sw-st{font-size:13px;}}
  `;
  document.head.appendChild(st);
  // 이미 지하철 화면이 열려 있으면 새 화면으로 바로 바꿔요
  const sec = document.getElementById("tab-subway");
  if (sec && !sec.classList.contains("hidden")) subwayOpen();
  // 로그인 후 몇 초 뒤 미리 받아 두면 메뉴를 열 때 바로 보여요
  let tries = 0;
  const pre = setInterval(() => {
    tries++;
    if (tries > 30 || swValid(subwayState.data) || subwayState.loading) { if (tries > 30 || swValid(subwayState.data)) clearInterval(pre); return; }
    if (!document.body.classList.contains("locked")) {
      clearInterval(pre);
      try { const s = JSON.parse(localStorage.getItem(SW_STORE3) || "null"); if (swValid(s)) { subwayState.data = s; swApplyHours(s); return; } } catch {}
      subwayLoad().then(() => { const s2 = document.getElementById("tab-subway"); if (s2 && !s2.classList.contains("hidden")) subwayRender(); }).catch(() => {});
    }
  }, 8000);
})();

// 길찾기 출발지·도착지 입력 상자 가로 길이 줄이기
(() => { const st = document.createElement("style"); st.textContent = `.plan-od2{max-width:520px;}`; document.head.appendChild(st); })();

// 지하철 노선도 버튼: 한 줄에 4개(휴대폰 3개), 긴 역 이름은 자연스러운 곳에서 두 줄로
(() => {
  const st = document.createElement("style");
  st.textContent = `
  .sw-line{grid-template-columns:repeat(4,1fr) !important;gap:8px !important;}
  .sw-st{min-height:56px !important;font-size:15px !important;white-space:normal !important;word-break:keep-all !important;overflow-wrap:anywhere;line-height:1.25 !important;padding:6px 4px !important;}
  .sw-pk b{display:block;white-space:normal;word-break:keep-all;overflow-wrap:anywhere;line-height:1.25;font-size:16px;}
  @media (max-width:560px){.sw-line{grid-template-columns:repeat(3,1fr) !important;} .sw-st{font-size:14px !important;}}
  `;
  document.head.appendChild(st);
  const BR = { "학동·증심사입구": "학동·<wbr>증심사입구", "김대중컨벤션센터": "김대중<wbr>컨벤션센터" };
  const fix = () => {
    document.querySelectorAll("#tab-subway .sw-st, #swFromName, #swToName").forEach(el => {
      const t = el.textContent;
      if (BR[t] && !el.querySelector("wbr")) el.innerHTML = BR[t];
    });
  };
  new MutationObserver(fix).observe(document.querySelector("main") || document.body, { childList: true, subtree: true });
  fix();
})();


// =====================================================================
// 🎨 전체 디자인 정리: 글꼴(Pretendard)·색·카드·입력칸·버튼을 한 가지 스타일로
// =====================================================================
(() => {
  if (document.getElementById("designV2")) return;
  const ln = document.createElement("link");
  ln.rel = "stylesheet";
  ln.href = "https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css";
  document.head.appendChild(ln);
  const st = document.createElement("style");
  st.id = "designV2";
  st.textContent = `
  :root{--bg:#f2f4f6;--card:#fff;--primary:#3182f6;--primary-soft:#e8f3ff;--text:#191f28;--muted:#6b7684;--border:#e5e8eb;--ok:#03b26c;--warn:#f59f00;--err:#f04452;}
  body{font-family:"Pretendard Variable",Pretendard,-apple-system,BlinkMacSystemFont,"Apple SD Gothic Neo","Noto Sans KR",sans-serif;background:var(--bg);color:var(--text);letter-spacing:-.2px;-webkit-font-smoothing:antialiased;}
  /* 머리글 */
  header{background:linear-gradient(160deg,#1b64da 0%,#3182f6 100%);padding:18px 20px 16px;box-shadow:0 2px 12px rgba(27,100,218,.18);}
  header h1{font-size:21px !important;font-weight:800;letter-spacing:-.5px;margin:0;}
  header .badge{background:rgba(255,255,255,.2);font-weight:600;}
  #mainNav{gap:8px !important;margin-top:14px !important;}
  #mainNav .mn{border-radius:16px !important;background:rgba(255,255,255,.13) !important;padding:12px 6px 10px !important;transition:background .15s,transform .1s;}
  #mainNav .mn:hover{background:rgba(255,255,255,.22) !important;}
  #mainNav .mn.on{background:#fff !important;color:#1b64da !important;box-shadow:0 6px 18px rgba(0,0,0,.14) !important;}
  #mainNav .mn .t{font-weight:800 !important;}
  #subNav{gap:6px !important;margin-top:12px !important;}
  #subNav .sn{border:none !important;background:rgba(255,255,255,.16) !important;color:#fff !important;border-radius:999px !important;padding:8px 14px !important;font-weight:600 !important;}
  #subNav .sn.on{background:#fff !important;color:#1b64da !important;font-weight:800 !important;}
  /* 본문 카드 */
  .container{padding:16px;}
  .card{border:none !important;border-radius:20px !important;padding:20px !important;box-shadow:0 1px 2px rgba(0,0,0,.04),0 6px 20px rgba(15,23,42,.05) !important;margin-bottom:14px;}
  .card h2{font-size:19px !important;font-weight:800;letter-spacing:-.4px;margin-bottom:12px;}
  .card h3{font-weight:800;letter-spacing:-.3px;}
  /* 입력칸 */
  input:not([type=checkbox]):not([type=radio]):not([type=range]),select{border:1.5px solid var(--border) !important;border-radius:12px !important;font-size:15px;padding:11px 14px;background:#fff;transition:border-color .15s,box-shadow .15s;font-family:inherit;}
  input:not([type=checkbox]):not([type=radio]):focus,select:focus{outline:none;border-color:var(--primary) !important;box-shadow:0 0 0 3px rgba(49,130,246,.15) !important;}
  .easy-input{border:1.5px solid var(--border) !important;}
  .easy-input:focus{border-color:var(--primary) !important;}
  .plan-od2 input{border:none !important;box-shadow:none !important;}
  .plan-od2{border:1.5px solid var(--border) !important;border-radius:16px !important;}
  /* 버튼 */
  button,.btn{font-family:inherit;letter-spacing:-.2px;}
  button.btn{background:var(--primary);border-radius:12px !important;font-weight:700;padding:11px 18px;transition:filter .15s,transform .05s;}
  button.btn:hover{filter:brightness(.95);}
  button.btn:active{transform:scale(.98);}
  button.btn.secondary{background:#f2f4f6 !important;color:#333d4b !important;}
  button.btn.secondary:hover{background:#e5e8eb !important;filter:none;}
  button.btn.small{border-radius:10px !important;padding:7px 12px;font-size:13px;}
  .chip{border:none !important;background:#f2f4f6 !important;color:#333d4b;border-radius:999px !important;font-weight:600;padding:8px 14px;}
  .chip:hover{background:#e8f3ff !important;color:#1b64da;}
  /* 안내·목록 */
  .status-note{border:none !important;background:#f9fafb !important;border-radius:12px !important;color:#4e5968;padding:11px 14px;}
  .status-note.err{background:#fff0f1 !important;color:#d22030 !important;}
  .status-note.ok{background:#e8faf1 !important;color:#028a55 !important;}
  .list-item,.easy-card{border:1px solid #eef0f2 !important;border-radius:14px !important;}
  .easy-card:hover{background:#f7fafe !important;border-color:#cfe2ff !important;}
  .easy-card .big{color:var(--primary);}
  .line-tag{background:var(--primary-soft);color:#1b64da;border-radius:8px;}
  .stop-pill{background:#f2f4f6;border:none;border-radius:999px;}
  .muted{color:var(--muted);}
  /* 길찾기·결과 카드 */
  .nv-card{border:1px solid #eef0f2 !important;border-radius:18px !important;box-shadow:0 1px 3px rgba(0,0,0,.03);}
  .nv-card.sel{border-color:var(--primary) !important;box-shadow:0 0 0 3px rgba(49,130,246,.14) !important;}
  .nv-tab.on{border-bottom-color:var(--primary) !important;}
  .nv-tags span{background:#e8f3ff !important;color:#1b64da !important;}
  #planModes button{border-radius:14px !important;}
  #planModes button[style*="#1d4ed8"]{background:var(--primary) !important;border-color:var(--primary) !important;}
  .plan-od2 .plan-go button{background:var(--primary) !important;}
  /* 지도 */
  .leaflet-container{border-radius:16px;font-family:inherit;}
  [id$="Map"],#map{border-radius:16px !important;border:none !important;box-shadow:0 1px 3px rgba(0,0,0,.08);}
  /* 지하철·날씨 */
  .sw-pk{border-radius:16px !important;}
  .sw-line{background:#f4fbfa !important;border:none !important;border-radius:16px !important;}
  .sw-col,.wx-days,.wy-bars,.wy-c,.wx-grid div,.wx-h{border-color:#eef0f2 !important;}
  .wx-now{background:linear-gradient(150deg,#3182f6,#1b64da) !important;border-radius:20px !important;}
  /* 로그인 화면 */
  body.locked main > .card:first-child{border-radius:24px !important;box-shadow:0 10px 40px rgba(15,23,42,.10) !important;}
  @media (max-width:560px){
    .container{padding:12px;}
    .card{padding:16px !important;border-radius:18px !important;}
    header{padding:14px 14px 12px;}
    header h1{font-size:18px !important;}
  }
  `;
  document.head.appendChild(st);
})();

// 날씨: 시간별·일별 강수량 표시
(() => { const st = document.createElement("style"); st.textContent = `
  .wx-h{flex-basis:58px !important;}
  .wx-h .mm{font-size:11px;color:#adb5bd;margin-top:1px;} .wx-h .mm.on{color:#1c7ed6;font-weight:800;}
  .wx-d .rmm{color:#1c7ed6;font-weight:800;margin-left:4px;}
  .wx-d{grid-template-columns:86px 36px 1fr auto !important;}
  `; document.head.appendChild(st); })();


// =====================================================================
// 🚦 광주 C-ITS (6290000/gjcitsdata): 스쿨존 · 주정차 단속구간 · 공영주차장(실시간) · 도로 소통
//   브이월드 지도에 표시하고, 이름·주소로 검색하면 그 위치로 이동해요
// =====================================================================
const citsState = { map: null, data: {}, layers: {}, on: { school: true, pz: false, lot: true, traffic: false }, hl: null, trafficAt: null, traffic: null };
const CITS_KIND = {
  school: { ic: "🚸", nm: "스쿨존", color: "#f59f00" },
  pz: { ic: "🚫", nm: "주정차 단속구간", color: "#e03131" },
  lot: { ic: "🅿️", nm: "공영주차장 (실시간)", color: "#1c7ed6" },
  traffic: { ic: "🚦", nm: "도로 소통", color: "#2b9a3e" }
};
async function citsGet(op, params) {
  const t = await fetchApi(`/6290000/gjcitsdata/${op}`, params || {});
  const j = JSON.parse(t);
  if (j.resultCode !== 0 && j.resultCode !== "0") throw new Error(j.resultMsg || "오류");
  return j.data || [];
}
// "경도,위도 경도,위도 ..." → 링 여러 개 (첫 점으로 돌아오면 링 하나가 끝나요)
function citsRings(offset) {
  const pts = String(offset || "").trim().split(/\s+/).map(p => p.split(",").map(Number)).filter(p => p.length === 2 && p[0] > 120 && p[1] > 30);
  const rings = []; let cur = [];
  pts.forEach(p => {
    cur.push([p[1], p[0]]);
    if (cur.length > 2 && p[0] === cur[0][1] && p[1] === cur[0][0]) { rings.push(cur); cur = []; }
  });
  if (cur.length > 2) rings.push(cur);
  return rings;
}
async function citsLoad(kind) {
  if (citsState.data[kind]) return citsState.data[kind];
  let list = [];
  if (kind === "school") list = (await citsGet("getSchoolZone", { offerDate: "20211231" })).map(x => ({ kind, id: x.zoneId, name: x.name, addr: x.address || "", rings: citsRings(x.offset), lat: +x.latitude, lng: +x.longitude }));
  if (kind === "pz") list = (await citsGet("getParkingZone")).map(x => ({ kind, id: x.zoneId, name: x.name, addr: "", rings: citsRings(x.offset), lat: +x.latitude, lng: +x.longitude }));
  if (kind === "lot") list = (await citsGet("getFreeParkingSpace")).map(x => ({ kind, id: x.id, name: x.name, addr: x.address || "", total: +x.totalAbleCnt || 0, able: +x.ableCnt || 0, upd: x.modifyDate, lat: +x.latitude, lng: +x.longitude }));
  list.forEach(x => {
    if ((!x.lat || !x.lng) && x.rings && x.rings[0]) { const r = x.rings[0]; x.lat = r.reduce((a, p) => a + p[0], 0) / r.length; x.lng = r.reduce((a, p) => a + p[1], 0) / r.length; }
  });
  citsState.data[kind] = list;
  return list;
}
function citsLotColor(x) { const r = x.total ? x.able / x.total : 0; return x.able === 0 ? "#e03131" : r < 0.2 ? "#f08c00" : "#2b9a3e"; }
function citsPopup(x) {
  const K = CITS_KIND[x.kind];
  if (x.kind === "lot") return `<b>${K.ic} ${esc(x.name)}</b><br>${esc(x.addr)}<br>
    빈자리 <b style="color:${citsLotColor(x)};font-size:15px;">${x.able}</b> / 전체 ${x.total}면${x.upd ? `<br><span class="muted">${esc(String(x.upd).slice(5, 16))} 기준</span>` : ""}
    <br><button type="button" class="btn small" style="margin-top:4px;" onclick="poiSetPlan && poiSetPlan('end',${x.lat},${x.lng},'${encodeURIComponent(x.name).replace(/'/g, "%27")}')">🔴 도착지로</button>`;
  return `<b>${K.ic} ${esc(x.name)}</b>${x.addr ? `<br>${esc(x.addr)}` : ""}<br><span class="muted">${K.nm}${x.kind === "school" ? " · 시속 30km 제한, 주정차 금지" : " · 주정차 단속 구역"}</span>`;
}
function citsDraw(kind) {
  const m = citsState.map; if (!m) return;
  if (citsState.layers[kind]) { m.removeLayer(citsState.layers[kind]); citsState.layers[kind] = null; }
  if (!citsState.on[kind] || kind === "traffic") return;
  const list = citsState.data[kind] || [], K = CITS_KIND[kind], g = L.layerGroup();
  list.forEach(x => {
    if (kind === "lot") {
      const c = citsLotColor(x);
      x.layer = L.marker([x.lat, x.lng], { icon: L.divIcon({ className: "", iconSize: [54, 34], iconAnchor: [27, 34],
        html: `<div class="cits-lot" style="border-color:${c}"><b style="background:${c}">P</b>${x.able}</div>` }) }).bindPopup(citsPopup(x)).addTo(g);
    } else {
      x.layer = L.polygon(x.rings, { color: K.color, weight: 2, fillColor: K.color, fillOpacity: 0.18 }).bindPopup(citsPopup(x)).addTo(g);
    }
  });
  g.addTo(m);
  citsState.layers[kind] = g;
}
async function citsToggle(kind) {
  citsState.on[kind] = !citsState.on[kind];
  citsPaintBar();
  if (kind === "traffic") return citsTraffic();
  if (citsState.on[kind]) {
    const note = document.getElementById("citsNote");
    note.textContent = `${CITS_KIND[kind].nm} 불러오는 중...`;
    try { await citsLoad(kind); note.textContent = ""; } catch (e) { note.textContent = `${CITS_KIND[kind].nm}를 불러오지 못했어요: ${e.message}`; citsState.on[kind] = false; citsPaintBar(); return; }
  }
  citsDraw(kind);
  citsSearch();
}
function citsPaintBar() {
  const bar = document.getElementById("citsBar"); if (!bar) return;
  bar.innerHTML = Object.entries(CITS_KIND).map(([k, K]) => `<button type="button" data-k="${k}" class="${citsState.on[k] ? "on" : ""}" style="--c:${K.color}">${K.ic} ${K.nm}${citsState.data[k] ? ` <small>${citsState.data[k].length}</small>` : ""}</button>`).join("");
}
// ---- 도로 소통 (속도) : 최근 자료가 있는 시간을 찾아 링크를 색칠 ----
async function citsTrafficFind() {
  if (citsState.traffic) return citsState.traffic;
  const p = n => String(n).padStart(2, "0");
  for (let h = 0; h <= 12; h++) {
    const d = new Date(Date.now() - h * 3600e3), key = `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}${p(d.getHours())}`;
    try {
      const list = await citsGet("getTrafficStatistic", { offerDate: key });
      if (list.length) { const map = new Map(); list.forEach(x => map.set(String(x.linkId), +x.speed)); citsState.traffic = { map, at: list[0].prcnDtm || key }; return citsState.traffic; }
    } catch {}
  }
  return null;
}
async function citsTraffic() {
  const m = citsState.map, note = document.getElementById("citsNote");
  if (citsState.layers.traffic) { m.removeLayer(citsState.layers.traffic); citsState.layers.traffic = null; }
  if (!citsState.on.traffic) { note.textContent = ""; return; }
  note.textContent = "🚦 최근 도로 소통 자료를 찾는 중...";
  const tr = await citsTrafficFind();
  if (!tr) { note.textContent = "🚦 광주 C-ITS 서버에 최근 12시간 도로 소통 자료가 없어요. 잠시 후 다시 켜 보세요."; return; }
  if (m.getZoom() < 14) { note.textContent = `🚦 도로 소통(${tr.at} 기준)은 지도를 조금 더 확대하면 보여요.`; return; }
  const b = m.getBounds(), key = vworldKey();
  const url = `https://api.vworld.kr/req/data?service=data&request=GetFeature&data=LT_L_MOCTLINK&key=${key}&domain=${location.hostname}&geomFilter=BOX(${b.getWest().toFixed(5)},${b.getSouth().toFixed(5)},${b.getEast().toFixed(5)},${b.getNorth().toFixed(5)})&size=1000&geometry=true&attribute=true&format=json&crs=EPSG:4326`;
  const d = await new Promise(res => { const cb = "__cits" + Math.random().toString(36).slice(2); window[cb] = x => { res(x); delete window[cb]; }; const s = document.createElement("script"); s.src = url + "&callback=" + cb; s.onerror = () => res(null); document.head.appendChild(s); setTimeout(() => res(null), 12000); });
  const feats = d && d.response && d.response.result ? d.response.result.featureCollection.features : [];
  const g = L.layerGroup(); let n = 0;
  feats.forEach(f => {
    const sp = tr.map.get(String(f.properties.link_id)); if (sp == null) return;
    const c = sp >= 40 ? "#2b9a3e" : sp >= 20 ? "#f08c00" : "#e03131";
    const lines = f.geometry.type === "MultiLineString" ? f.geometry.coordinates : [f.geometry.coordinates];
    lines.forEach(ln => L.polyline(ln.map(([x, y]) => [y, x]), { color: c, weight: 5, opacity: 0.85 }).bindTooltip(`${esc(f.properties.road_name || "도로")} · 시속 ${sp}km`).addTo(g));
    n++;
  });
  if (citsState.on.traffic) { g.addTo(m); citsState.layers.traffic = g; }
  note.innerHTML = `🚦 도로 소통 ${esc(tr.at)} 기준 · 이 화면 ${n}개 구간 <span style="color:#2b9a3e">■ 원활(40km↑)</span> <span style="color:#f08c00">■ 서행</span> <span style="color:#e03131">■ 정체(20km↓)</span>`;
}
// ---- 검색 ----
function citsSearch() {
  const q = (document.getElementById("citsQ") || {}).value || "", box = document.getElementById("citsList");
  if (!box) return;
  const norm = s => String(s).replace(/\s/g, "").toLowerCase(), qq = norm(q);
  const all = Object.keys(CITS_KIND).filter(k => k !== "traffic" && citsState.data[k] && (qq || citsState.on[k])).flatMap(k => citsState.data[k]);
  let list = qq ? all.filter(x => norm(x.name + x.addr).includes(qq)) : all.filter(x => x.kind === "lot");
  if (!qq && !list.length) { box.innerHTML = `<p class="muted">학교·어린이집·주차장 이름이나 주소로 찾아보세요. 예: 만호초, 상무역, 금화로</p>`; return; }
  const total = list.length; list = list.slice(0, 60);
  box.innerHTML = `<div class="muted" style="font-size:13px;margin:8px 0 4px;">${qq ? `「${esc(q)}」 검색 결과 ${total}곳` : "🅿️ 공영주차장 빈자리 (실시간)"}</div>` + (list.length ? list.map((x, i) => {
    const K = CITS_KIND[x.kind];
    return `<button type="button" class="cits-item" data-i="${i}"><span class="ic">${K.ic}</span><span class="tx"><b>${esc(x.name)}</b><small>${K.nm}${x.addr ? " · " + esc(x.addr) : ""}</small></span>${x.kind === "lot" ? `<span class="cnt" style="color:${citsLotColor(x)}">${x.able}<small>/${x.total}</small></span>` : ""}</button>`;
  }).join("") : `<p class="muted">찾는 곳이 없어요. 다른 이름으로 검색해 보세요.</p>`);
  box.querySelectorAll(".cits-item").forEach(b => b.onclick = () => citsFocus(list[+b.dataset.i]));
}
function citsFocus(x) {
  const m = citsState.map; if (!m || !x) return;
  if (!citsState.on[x.kind]) { citsState.on[x.kind] = true; citsPaintBar(); citsDraw(x.kind); }
  if (citsState.hl) { m.removeLayer(citsState.hl); citsState.hl = null; }
  if (x.rings && x.rings.length) {
    citsState.hl = L.polygon(x.rings, { color: "#1b64da", weight: 4, fillOpacity: 0.08, dashArray: "6 4" }).addTo(m);
    m.fitBounds(citsState.hl.getBounds(), { padding: [40, 40], maxZoom: 18 });
  } else m.setView([x.lat, x.lng], 17);
  setTimeout(() => { if (x.layer) x.layer.openPopup(); }, 350);
  m.getContainer().scrollIntoView({ behavior: "smooth", block: "center" });
}
function citsEnsureMap() {
  if (citsState.map) { setTimeout(() => citsState.map.invalidateSize(), 60); return true; }
  if (!window.L) return false;
  const m = L.map("citsMap").setView([35.1595, 126.8526], 12);
  addBaseLayers(m);
  L.control.scale({ imperial: false, position: "bottomleft" }).addTo(m);
  addLocateButton(m, "plan");
  citsState.map = m;
  let tm = null;
  m.on("moveend", () => { if (citsState.on.traffic) { clearTimeout(tm); tm = setTimeout(citsTraffic, 500); } });
  setTimeout(() => m.invalidateSize(), 60);
  return true;
}
async function citsOpen() {
  citsEnsureMap();
  citsPaintBar();
  const note = document.getElementById("citsNote");
  if (!getEncodedServiceKey()) { note.textContent = "로그인한 뒤에 볼 수 있어요."; return; }
  note.textContent = "광주 C-ITS 자료를 불러오는 중...";
  const kinds = Object.keys(CITS_KIND).filter(k => k !== "traffic");
  await Promise.all(kinds.map(k => citsLoad(k).catch(() => null)));
  note.textContent = "";
  kinds.forEach(citsDraw);
  citsPaintBar();
  citsSearch();
}
(() => {
  if (document.getElementById("tab-cits")) return;
  const st = document.createElement("style");
  st.textContent = `
  #citsBar{display:flex;gap:6px;flex-wrap:wrap;margin:10px 0;}
  #citsBar button{border:1.5px solid var(--border);background:#fff;border-radius:999px;padding:8px 13px;font-size:14px;font-weight:700;cursor:pointer;color:#333d4b;}
  #citsBar button.on{background:var(--c);border-color:var(--c);color:#fff;}
  #citsBar small{opacity:.85;font-weight:600;}
  .cits-find{display:flex;gap:8px;}
  .cits-find input{flex:1;min-width:0;}
  #citsNote{font-size:13px;color:#4e5968;min-height:18px;margin-top:6px;}
  .cits-lot{display:flex;align-items:center;gap:3px;background:#fff;border:2px solid;border-radius:10px;padding:2px 6px 2px 2px;font-weight:800;font-size:13px;box-shadow:0 2px 6px rgba(0,0,0,.25);white-space:nowrap;width:max-content;}
  .cits-lot b{color:#fff;border-radius:7px;padding:1px 6px;font-size:12px;}
  #citsList{max-height:420px;overflow:auto;margin-top:6px;}
  .cits-item{display:flex;align-items:center;gap:10px;width:100%;text-align:left;border:1px solid #eef0f2;background:#fff;border-radius:14px;padding:10px 12px;margin-top:6px;cursor:pointer;}
  .cits-item:hover{background:#f7fafe;border-color:#cfe2ff;}
  .cits-item .ic{font-size:22px;} .cits-item .tx{flex:1;min-width:0;} .cits-item .tx b{display:block;font-size:15px;} .cits-item .tx small{color:var(--muted);font-size:12.5px;}
  .cits-item .cnt{font-size:20px;font-weight:800;white-space:nowrap;} .cits-item .cnt small{font-size:12px;color:var(--muted);font-weight:600;}
  `;
  document.head.appendChild(st);
  const sec = document.createElement("section");
  sec.id = "tab-cits";
  sec.className = "tab-panel hidden";
  sec.innerHTML = `<div class="card">
    <h2 style="margin-top:0;font-size:20px;">🚦 교통·주차 정보 <span class="muted" style="font-size:13px;font-weight:400;">(광주 C-ITS)</span></h2>
    <form class="cits-find" onsubmit="event.preventDefault();citsSearch();">
      <input type="search" id="citsQ" placeholder="🔎 스쿨존·주차장·단속구간 검색 (예: 만호초, 상무역, 금화로)" autocomplete="off">
      <button class="btn" type="submit">검색</button>
    </form>
    <div id="citsBar"></div>
    <div id="citsNote"></div>
    <div id="citsMap" style="height:min(60vh,500px);margin-top:6px;border-radius:16px;z-index:0;"></div>
    <div id="citsList"></div>
  </div>`;
  const host = document.getElementById("tab-msearch") || document.getElementById("tab-map");
  host.after(sec);
  sec.querySelector("#citsBar").addEventListener("click", e => { const b = e.target.closest("[data-k]"); if (b) citsToggle(b.dataset.k); });
  let tq = null;
  sec.querySelector("#citsQ").addEventListener("input", () => { clearTimeout(tq); tq = setTimeout(citsSearch, 250); });
  const g = MAIN_NAV.find(x => x.k === "map");
  if (g && !g.subs.some(s => s[0] === "tab-cits")) g.subs.splice(2, 0, ["tab-cits", "🚦 교통·주차"]);
  const tabs = document.querySelector("header .tabs");
  const b = document.createElement("button");
  b.className = "tab-btn"; b.dataset.tab = "tab-cits"; b.textContent = "🚦 교통·주차";
  let opened = false;
  b.addEventListener("click", () => {
    document.querySelectorAll(".tab-btn[data-tab]").forEach(x => x.classList.remove("active"));
    document.querySelectorAll(".tab-panel").forEach(p => p.classList.add("hidden"));
    b.classList.add("active");
    sec.classList.remove("hidden");
    document.querySelectorAll("#mainNav .mn").forEach(x => x.classList.toggle("on", x.dataset.g === "map"));
    const sub = document.getElementById("subNav");
    if (sub && g) sub.innerHTML = g.subs.map(([id, label]) => `<button type="button" class="sn${id === "tab-cits" ? " on" : ""}" data-tab="${id}">${label}</button>`).join("");
    try { localStorage.setItem("gjbis_nav_tab", "tab-cits"); } catch {}
    if (!opened) { opened = true; citsOpen(); } else { citsEnsureMap(); if (citsState.data.lot) { citsState.data.lot = null; citsLoad("lot").then(() => { citsDraw("lot"); citsSearch(); }).catch(() => {}); } }
  });
  if (tabs) tabs.appendChild(b);
  const act = document.querySelector(".tab-btn.active"), sub = document.getElementById("subNav");
  if (sub && act && g && g.subs.some(s => s[0] === act.dataset.tab)) sub.innerHTML = g.subs.map(([id, label]) => `<button type="button" class="sn${id === act.dataset.tab ? " on" : ""}" data-tab="${id}">${label}</button>`).join("");
})();


// =====================================================================
// 🧰 지도 왼쪽 도구: 네이버 지도처럼 선 아이콘 + 아래 글씨 (전체화면·크게·거리뷰·3D·저장)
// =====================================================================
const MT_ICON = {
  full: '<path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  big: '<path d="M12 3v18M8 7l4-4 4 4M8 17l4 4 4-4"/>',
  small: '<path d="M12 3v7M12 14v7M8 6l4 4 4-4M8 18l4-4 4 4"/>',
  photo: '<circle cx="12" cy="5" r="2.5"/><path d="M9.5 21v-5.5L8 14.5V11a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v3.5l-1.5 1V21"/>',
  d3: '<path d="M12 2.8l8.5 4.7v9L12 21.2l-8.5-4.7v-9z"/><path d="M12 21.2v-9.4M20.5 7.5L12 11.8 3.5 7.5"/>',
  save: '<rect x="3.5" y="4" width="17" height="14" rx="2"/><path d="M3.5 15l5-4.5 4 3.5 3-2.5 5 4"/><circle cx="15.5" cy="8.5" r="1.5"/>'
};
const mtSvg = k => `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${MT_ICON[k]}</svg>`;
function addMapTools(m) {
  const box = L.control({ position: "topleft" });
  let photoBtn = null;
  box.onAdd = () => {
    const d = L.DomUtil.create("div", "mt-bar");
    L.DomEvent.disableClickPropagation(d);
    const mk = (icon, label, title, fn) => {
      const b = L.DomUtil.create("button", "mt-btn", d);
      b.type = "button"; b.title = title;
      b.innerHTML = `${mtSvg(icon)}<span>${label}</span>`;
      L.DomEvent.on(b, "click", e => { L.DomEvent.stop(e); fn(b); });
      return b;
    };
    const set = (b, icon, label, on) => { b.innerHTML = `${mtSvg(icon)}<span>${label}</span>`; b.classList.toggle("on", !!on); };
    const c = m.getContainer();
    const full = mk("full", "전체화면", "지도 전체 화면", b => {
      const on = !c.classList.contains("map-full");
      c.classList.toggle("map-full", on);
      document.body.classList.toggle("map-full-body", on);
      set(b, on ? "close" : "full", on ? "닫기" : "전체화면", on);
      b.title = on ? "전체 화면 닫기" : "지도 전체 화면";
      setTimeout(() => m.invalidateSize(), 80);
    });
    document.addEventListener("keydown", e => { if (e.key === "Escape" && c.classList.contains("map-full")) full.click(); });
    mk("big", "크게", "지도 크게/작게", b => {
      if (c.classList.contains("map-full")) return;
      if (!c.dataset.h0) c.dataset.h0 = c.style.height || "";
      const big = c.dataset.big !== "1";
      c.dataset.big = big ? "1" : "0";
      c.style.height = big ? "78vh" : c.dataset.h0;
      set(b, big ? "small" : "big", big ? "작게" : "크게", big);
      setTimeout(() => { m.invalidateSize(); c.scrollIntoView({ behavior: "smooth", block: "start" }); }, 80);
    });
    photoBtn = mk("photo", "거리뷰", "실제 거리 사진 보기: 누른 뒤 지도에서 위치를 고르세요", b => {
      m._photoMode = !m._photoMode;
      b.classList.toggle("on", m._photoMode);
      c.style.cursor = m._photoMode ? "crosshair" : "";
      if (m._photoMode) L.popup().setLatLng(m.getCenter()).setContent("🚶 거리 사진을 볼 위치를 지도에서 눌러 주세요").openOn(m);
      else m.closePopup();
    });
    if (vworldKey()) {
      mk("traffic", "교통", "실시간 교통 정보 보기/끄기 (국가교통정보센터)", b => trToggle(m, b));
      mk("d3", "3D", "3D 지도로 보기 (지도 가운데)", () => { const c0 = m.getCenter(); vwOpen3D(c0.lat, c0.lng); });
      mk("save", "저장", "지금 보이는 지도를 그림으로 저장", () => vwStaticImage(m));
    }
    return d;
  };
  box.addTo(m);
  m.on("click", e => {
    if (!m._photoMode) return;
    setTimeout(() => { m._photoMode = false; }, 0);
    m.getContainer().style.cursor = "";
    if (photoBtn) photoBtn.classList.remove("on");
    mapPhotoPopup(m, e.latlng);
  });
  m.on("contextmenu", e => mapPhotoPopup(m, e.latlng));
}
(() => {
  const st = document.createElement("style");
  st.textContent = `
  .mt-bar{background:#fff;border-radius:12px;box-shadow:0 1px 5px rgba(0,0,0,.22);overflow:hidden;width:54px;margin-top:8px !important;}
  .mt-btn{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;width:100%;height:56px;border:none;border-bottom:1px solid #f1f3f5;background:#fff;color:#333d4b;cursor:pointer;padding:6px 0 5px;font-family:inherit;}
  .mt-btn:last-child{border-bottom:none;}
  .mt-btn span{font-size:11px;font-weight:600;letter-spacing:-.4px;line-height:1.1;white-space:nowrap;}
  .mt-btn:hover{background:#f7fafe;color:#1b64da;}
  .mt-btn.on{background:#e8f3ff;color:#1b64da;}
  .mt-btn svg{flex-shrink:0;}
  @media (max-width:560px){ .mt-bar{width:50px;} .mt-btn{height:52px;} .mt-btn span{font-size:10.5px;} }
  `;
  document.head.appendChild(st);
})();


// =====================================================================
// 🚦 교통·주차 화면 다듬기
//   - 멀리서 볼 때(확대 14 미만) 스쿨존·단속구간은 작은 표시로 → 정체 구간처럼 보이지 않게
//   - 버튼 켜짐(✓)/꺼짐 구분, 색 안내
//   - 도로 소통: 원활(초록)·서행(주황)·정체(빨강) 굵고 선명하게
// =====================================================================
const CITS_ZOOM_SHAPE = 14;
function citsDraw(kind) {
  const m = citsState.map; if (!m) return;
  if (citsState.layers[kind]) { m.removeLayer(citsState.layers[kind]); citsState.layers[kind] = null; }
  if (!citsState.on[kind] || kind === "traffic") return;
  const list = citsState.data[kind] || [], K = CITS_KIND[kind], g = L.layerGroup();
  const near = m.getZoom() >= CITS_ZOOM_SHAPE;
  list.forEach(x => {
    if (kind === "lot") {
      const c = citsLotColor(x);
      x.layer = L.marker([x.lat, x.lng], { zIndexOffset: 500, icon: L.divIcon({ className: "", iconSize: [54, 34], iconAnchor: [27, 34],
        html: `<div class="cits-lot" style="border-color:${c}"><b style="background:${c}">P</b>${x.able}</div>` }) }).bindPopup(citsPopup(x)).addTo(g);
    } else if (near) {
      x.layer = L.polygon(x.rings, kind === "school"
        ? { color: "#e8a400", weight: 2.5, dashArray: "6 4", fillColor: "#ffd43b", fillOpacity: 0.28 }
        : { color: "#c92a2a", weight: 2.5, fillColor: "#ff8787", fillOpacity: 0.22 }).bindPopup(citsPopup(x)).addTo(g);
    } else {
      x.layer = L.marker([x.lat, x.lng], { icon: L.divIcon({ className: "", iconSize: [22, 22], iconAnchor: [11, 11],
        html: `<div class="cits-dot ${kind}">${kind === "school" ? "🚸" : "🚫"}</div>` }) }).bindPopup(citsPopup(x)).addTo(g);
    }
  });
  g.addTo(m);
  citsState.layers[kind] = g;
}
function citsPaintBar() {
  const bar = document.getElementById("citsBar"); if (!bar) return;
  bar.innerHTML = Object.entries(CITS_KIND).map(([k, K]) => `<button type="button" data-k="${k}" class="${citsState.on[k] ? "on" : ""}" style="--c:${k === "school" ? "#e8a400" : K.color}" title="${citsState.on[k] ? "누르면 지도에서 숨겨요" : "누르면 지도에 보여요"}">${citsState.on[k] ? "✓ " : ""}${K.ic} ${K.nm}${citsState.data[k] ? ` <small>${citsState.data[k].length}</small>` : ""}</button>`).join("")
    + `<div class="cits-legend"><span><i style="background:#ffd43b;border:2px dashed #e8a400"></i>스쿨존</span><span><i style="background:#ff8787;border:2px solid #c92a2a"></i>주정차 단속</span>
       <span class="tr"><b style="background:#12b886"></b>원활 <b style="background:#fd7e14"></b>서행 <b style="background:#e03131"></b>정체 <small>(도로 소통)</small></span></div>`;
}
async function citsTrafficFind() {
  if (citsState.traffic) return citsState.traffic;
  const p = n => String(n).padStart(2, "0");
  for (let h = 0; h <= 12; h++) {
    const d = new Date(Date.now() - h * 3600e3), key = `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}${p(d.getHours())}`;
    try {
      const list = await citsGet("getTrafficStatistic", { offerDate: key });
      if (list.length) {
        const map = new Map();
        list.forEach(x => map.set(String(x.linkId), { sp: +x.speed, gr: String(x.grade || "") }));
        citsState.traffic = { map, at: list[0].prcnDtm || key };
        return citsState.traffic;
      }
    } catch {}
  }
  return null;
}
// 소통 등급: C-ITS 등급(1 원활·2 지체·3 정체)이 있으면 그대로, 없으면 속도로 (30km↑ 원활, 15~30 서행, 15 미만 정체)
function citsLevel(v) {
  const g = v.gr;
  if (g === "1" || g === "원활") return 0;
  if (g === "2" || g === "지체" || g === "서행") return 1;
  if (g === "3" || g === "정체") return 2;
  return v.sp >= 30 ? 0 : v.sp >= 15 ? 1 : 2;
}
const CITS_LV = [["원활", "#12b886"], ["서행", "#fd7e14"], ["정체", "#e03131"]];
async function citsTraffic() {
  const m = citsState.map, note = document.getElementById("citsNote");
  if (citsState.layers.traffic) { m.removeLayer(citsState.layers.traffic); citsState.layers.traffic = null; }
  if (!citsState.on.traffic) { note.textContent = ""; return; }
  note.textContent = "🚦 최근 도로 소통 자료를 찾는 중...";
  const tr = await citsTrafficFind();
  if (!tr) {
    note.innerHTML = `🚦 <b>광주 C-ITS 서버에 지금 도로 소통(속도) 자료가 없어요.</b> 자료가 다시 올라오면 이 버튼을 눌렀을 때 도로가 초록·주황·빨강으로 표시돼요.`;
    return;
  }
  if (m.getZoom() < 14) { note.textContent = `🚦 도로 소통(${tr.at} 기준)은 지도를 조금 더 확대하면 보여요.`; return; }
  const b = m.getBounds(), key = vworldKey();
  const url = `https://api.vworld.kr/req/data?service=data&request=GetFeature&data=LT_L_MOCTLINK&key=${key}&domain=${location.hostname}&geomFilter=BOX(${b.getWest().toFixed(5)},${b.getSouth().toFixed(5)},${b.getEast().toFixed(5)},${b.getNorth().toFixed(5)})&size=1000&geometry=true&attribute=true&format=json&crs=EPSG:4326`;
  const d = await new Promise(res => { const cb = "__cits" + Math.random().toString(36).slice(2); window[cb] = x => { res(x); delete window[cb]; }; const s = document.createElement("script"); s.src = url + "&callback=" + cb; s.onerror = () => res(null); document.head.appendChild(s); setTimeout(() => res(null), 12000); });
  const feats = d && d.response && d.response.result ? d.response.result.featureCollection.features : [];
  const casing = L.layerGroup(), top = L.layerGroup(), cnt = [0, 0, 0];
  feats.forEach(f => {
    const v = tr.map.get(String(f.properties.link_id)); if (!v) return;
    const lv = citsLevel(v), [nm, c] = CITS_LV[lv]; cnt[lv]++;
    const lines = f.geometry.type === "MultiLineString" ? f.geometry.coordinates : [f.geometry.coordinates];
    lines.forEach(ln => {
      const ll = ln.map(([x, y]) => [y, x]);
      L.polyline(ll, { color: "#fff", weight: 10, opacity: 0.95, lineCap: "round" }).addTo(casing);
      L.polyline(ll, { color: c, weight: 6, opacity: 1, lineCap: "round" }).bindTooltip(`${esc(f.properties.road_name || "도로")} · ${nm} (시속 ${v.sp}km)`, { sticky: true }).addTo(top);
    });
  });
  const g = L.layerGroup([casing, top]);
  if (citsState.on.traffic) { g.addTo(m); citsState.layers.traffic = g; }
  note.innerHTML = `🚦 도로 소통 ${esc(tr.at)} 기준 · 이 화면 <b style="color:#12b886">원활 ${cnt[0]}</b> · <b style="color:#fd7e14">서행 ${cnt[1]}</b> · <b style="color:#e03131">정체 ${cnt[2]}</b> 구간`;
}
(() => {
  const st = document.createElement("style");
  st.textContent = `
  .cits-dot{width:22px;height:22px;border-radius:50%;background:#fff;display:flex;align-items:center;justify-content:center;font-size:13px;box-shadow:0 1px 3px rgba(0,0,0,.35);}
  .cits-dot.school{border:2px solid #e8a400;} .cits-dot.pz{border:2px solid #c92a2a;}
  #citsBar button{transition:background .15s;}
  #citsBar button:not(.on){background:#fff;color:#4e5968;}
  .cits-legend{flex-basis:100%;display:flex;flex-wrap:wrap;gap:4px 14px;font-size:12.5px;color:#4e5968;margin-top:4px;}
  .cits-legend span{display:inline-flex;align-items:center;gap:4px;}
  .cits-legend i{display:inline-block;width:14px;height:12px;border-radius:3px;}
  .cits-legend b{display:inline-block;width:18px;height:6px;border-radius:3px;margin-left:4px;}
  `;
  document.head.appendChild(st);
  // 확대·축소할 때 스쿨존·단속구간을 표시 ↔ 구역으로 바꿔 그려요
  const hook = setInterval(() => {
    const m = citsState.map; if (!m) return;
    clearInterval(hook);
    let near = m.getZoom() >= CITS_ZOOM_SHAPE;
    m.on("zoomend", () => {
      const n = m.getZoom() >= CITS_ZOOM_SHAPE;
      if (n !== near) { near = n; citsDraw("school"); citsDraw("pz"); }
    });
  }, 1000);
})();

// 교통·주차: 처음 열 때 스쿨존은 꺼 둬요 (418곳이라 지도가 복잡해져서) · 표시 크기 줄이기
citsState.on.school = false;
(() => { const st = document.createElement("style"); st.textContent = `.cits-dot{width:18px !important;height:18px !important;font-size:10px !important;}`; document.head.appendChild(st); })();

// =====================================================================
// 🚸 스쿨존을 「어린이 보호구역」 표지판 모양으로 (멀리: 표지판 아이콘 · 가까이: 구역 + 이름 표지판)
// =====================================================================
function citsDraw(kind) {
  const m = citsState.map; if (!m) return;
  if (citsState.layers[kind]) { m.removeLayer(citsState.layers[kind]); citsState.layers[kind] = null; }
  if (!citsState.on[kind] || kind === "traffic") return;
  const list = citsState.data[kind] || [], g = L.layerGroup();
  const near = m.getZoom() >= CITS_ZOOM_SHAPE;
  list.forEach(x => {
    if (kind === "lot") {
      const c = citsLotColor(x);
      x.layer = L.marker([x.lat, x.lng], { zIndexOffset: 500, icon: L.divIcon({ className: "", iconSize: [54, 34], iconAnchor: [27, 34],
        html: `<div class="cits-lot" style="border-color:${c}"><b style="background:${c}">P</b>${x.able}</div>` }) }).bindPopup(citsPopup(x)).addTo(g);
      return;
    }
    if (kind === "school") {
      if (near) {
        L.polygon(x.rings, { color: "#e8a400", weight: 2.5, dashArray: "6 4", fillColor: "#ffd43b", fillOpacity: 0.25 }).bindPopup(citsPopup(x)).addTo(g);
        x.layer = L.marker([x.lat, x.lng], { zIndexOffset: 300, icon: L.divIcon({ className: "", iconSize: [120, 40], iconAnchor: [60, 20],
          html: `<div class="sz-sign big"><span class="t">🚸 어린이보호구역</span><span class="n">${esc(x.name)}</span></div>` }) }).bindPopup(citsPopup(x)).addTo(g);
      } else {
        x.layer = L.marker([x.lat, x.lng], { icon: L.divIcon({ className: "", iconSize: [34, 34], iconAnchor: [17, 17],
          html: `<div class="sz-sign"><span class="i">🚸</span><span class="s">스쿨존</span></div>` }) }).bindPopup(citsPopup(x)).addTo(g);
      }
      return;
    }
    // 주정차 단속구간
    x.layer = near
      ? L.polygon(x.rings, { color: "#c92a2a", weight: 2.5, fillColor: "#ff8787", fillOpacity: 0.22 }).bindPopup(citsPopup(x)).addTo(g)
      : L.marker([x.lat, x.lng], { icon: L.divIcon({ className: "", iconSize: [18, 18], iconAnchor: [9, 9], html: `<div class="cits-dot pz">🚫</div>` }) }).bindPopup(citsPopup(x)).addTo(g);
  });
  g.addTo(m);
  citsState.layers[kind] = g;
}
(() => {
  const st = document.createElement("style");
  st.textContent = `
  .sz-sign{width:34px;height:34px;box-sizing:border-box;background:#ffd400;border:2.5px solid #d6336c;border-radius:7px;display:flex;flex-direction:column;align-items:center;justify-content:center;box-shadow:0 1px 4px rgba(0,0,0,.35);line-height:1;}
  .sz-sign .i{font-size:14px;} .sz-sign .s{font-size:8.5px;font-weight:900;color:#1a1a1a;letter-spacing:-.6px;margin-top:1px;}
  .sz-sign.big{width:auto;min-width:120px;height:auto;padding:4px 8px;border-radius:9px;}
  .sz-sign.big .t{font-size:12px;font-weight:900;color:#1a1a1a;white-space:nowrap;}
  .sz-sign.big .n{font-size:11px;font-weight:700;color:#5c3b00;white-space:nowrap;margin-top:2px;max-width:150px;overflow:hidden;text-overflow:ellipsis;}
  .cits-legend i.sz{width:16px;height:16px;background:#ffd400;border:2px solid #d6336c;border-radius:4px;font-size:9px;line-height:12px;text-align:center;font-style:normal;}
  `;
  document.head.appendChild(st);
})();
// 색 안내에서도 스쿨존을 표지판 모양으로
const _citsPaintBarLegend = () => {
  const lg = document.querySelector("#citsBar .cits-legend span:first-child");
  if (lg && !lg.dataset.sz) { lg.dataset.sz = "1"; lg.innerHTML = `<i class="sz">🚸</i>스쿨존(어린이보호구역)`; }
};
new MutationObserver(_citsPaintBarLegend).observe(document.body, { childList: true, subtree: true });

// 교통·주차: 「도로 소통」 버튼과 그 색 안내 빼기
delete CITS_KIND.traffic;
citsState.on.traffic = false;
(() => { const st = document.createElement("style"); st.textContent = `.cits-legend .tr{display:none !important;}`; document.head.appendChild(st); })();

// =====================================================================
// 🌤 날씨: 구·동 이름으로 검색 (예: 치평동, 봉선동, 수완동, 서구) · 최근 검색한 곳 기억
// =====================================================================
const WX_CUSTOM_KEY = "gjbis_wx_custom";
function wxCustomList() { try { return JSON.parse(localStorage.getItem(WX_CUSTOM_KEY) || "[]"); } catch { return []; } }
function wxAddOption(v, name, select) {
  const sel = document.getElementById("wxPlace"); if (!sel) return;
  let o = [...sel.options].find(x => x.value === v);
  if (!o) { o = document.createElement("option"); o.value = v; o.textContent = "🔎 " + name; sel.appendChild(o); }
  if (select) sel.value = v;
}
async function wxGetPos(sel) {
  if (sel !== "here") {
    const [a, b] = sel.split(",").map(Number);
    const opt = [...document.getElementById("wxPlace").options].find(x => x.value === sel);
    return { lat: a, lng: b, name: opt ? opt.textContent.replace(/^🔎\s*/, "") : "" };
  }
  if (typeof mapState !== "undefined" && mapState.myPos) return { lat: mapState.myPos.lat, lng: mapState.myPos.lng, name: "내 위치" };
  return new Promise(res => {
    if (!navigator.geolocation) return res({ lat: 35.1601, lng: 126.8514, name: "광주 (시청)", fallback: true });
    navigator.geolocation.getCurrentPosition(p => res({ lat: p.coords.latitude, lng: p.coords.longitude, name: "내 위치" }),
      () => res({ lat: 35.1601, lng: 126.8514, name: "광주 (시청)", fallback: true }), { enableHighAccuracy: false, timeout: 8000, maximumAge: 300000 });
  });
}
async function wxFindArea(q) {
  const box = "126.55,34.95,127.15,35.40";
  const dist = async (query, cat) => {
    const r = await vwJsonp({ query, type: "district", category: cat, size: 8, bbox: box });
    return vwItems(r).map(i => ({ name: String(i.title || "").replace(/^(전남광주통합특별시|광주광역시)\s*/, ""), lat: +i.point.y, lng: +i.point.x }));
  };
  let list = await dist(q, "L4");
  if (!list.length) list = await dist(q, "L3");
  if (!list.length && !/[동구읍면리]$/.test(q)) list = await dist(q + "동", "L4");
  if (!list.length) list = (await vwSearch(q, { lat: 35.1595, lng: 126.8526 })).slice(0, 6).map(x => ({ name: x.name + (x.addr && x.addr !== x.name ? ` (${x.addr.split(" ").slice(1, 3).join(" ")})` : ""), lat: x.lat, lng: x.lng }));
  return list.filter(x => x.lat && x.lng);
}
async function wxSearchArea() {
  const inp = document.getElementById("wxQ"), res = document.getElementById("wxHits");
  const q = inp.value.trim(); if (!q) return;
  res.innerHTML = `<span class="muted">「${esc(q)}」 찾는 중...</span>`;
  let list = [];
  try { list = await wxFindArea(q); } catch {}
  if (!list.length) { res.innerHTML = `<span class="error">「${esc(q)}」을(를) 찾지 못했어요. 예: 치평동, 봉선동, 서구</span>`; return; }
  const pick = x => {
    const v = `${x.lat.toFixed(4)},${x.lng.toFixed(4)}`;
    wxAddOption(v, x.name, true);
    const saved = wxCustomList().filter(y => y.v !== v); saved.unshift({ v, n: x.name });
    try { localStorage.setItem(WX_CUSTOM_KEY, JSON.stringify(saved.slice(0, 6))); } catch {}
    res.innerHTML = ""; inp.value = "";
    wxLoad();
  };
  if (list.length === 1) return pick(list[0]);
  res.innerHTML = `<span class="muted" style="font-size:13px;">어느 곳인가요?</span> ` + list.map((x, i) => `<button type="button" class="chip" data-i="${i}">${esc(x.name)}</button>`).join("");
  res.querySelectorAll("[data-i]").forEach(b => b.onclick = () => pick(list[+b.dataset.i]));
}
(() => {
  const bar = document.querySelector("#tab-weather .wx-bar");
  if (!bar || document.getElementById("wxQ")) return;
  const f = document.createElement("form");
  f.className = "wx-find";
  f.innerHTML = `<input type="search" id="wxQ" placeholder="🔎 구·동 이름으로 날씨 찾기 (예: 치평동, 봉선동, 수완동)" autocomplete="off"><button class="btn" type="submit">찾기</button>`;
  f.addEventListener("submit", e => { e.preventDefault(); wxSearchArea(); });
  bar.before(f);
  const hits = document.createElement("div"); hits.id = "wxHits"; hits.style.cssText = "margin:6px 0;display:flex;flex-wrap:wrap;gap:4px;align-items:center;";
  f.after(hits);
  // 최근 검색한 곳을 목록에 다시 넣어요
  const savedSel = (() => { try { return localStorage.getItem("gjbis_wx_place"); } catch { return null; } })();
  wxCustomList().forEach(x => wxAddOption(x.v, x.n, false));
  if (savedSel && [...document.getElementById("wxPlace").options].some(o => o.value === savedSel)) document.getElementById("wxPlace").value = savedSel;
  const st = document.createElement("style");
  st.textContent = `.wx-find{display:flex;gap:8px;margin-bottom:4px;} .wx-find input{flex:1;min-width:0;}`;
  document.head.appendChild(st);
})();

// 지도·길찾기 하위 메뉴에서 「⛽ 주변 주유소」 빼기 (주유소는 지도 「주변 편의시설 상세 보기 → 주유소」로 볼 수 있어요)
(() => {
  const g = MAIN_NAV.find(x => x.k === "map");
  if (!g) return;
  g.subs = g.subs.filter(s => s[0] !== "tab-gas");
  const sub = document.getElementById("subNav"), act = document.querySelector(".tab-btn.active");
  if (sub && act && g.subs.some(s => s[0] === act.dataset.tab)) {
    sub.innerHTML = g.subs.map(([id, label]) => `<button type="button" class="sn${id === act.dataset.tab ? " on" : ""}" data-tab="${id}">${label}</button>`).join("");
  }
  const d = document.querySelector('#mainNav .mn[data-g="map"] .d');
  if (d) d.textContent = "길찾기·지도 검색·교통";
})();


// =====================================================================
// 🚦 실시간 교통 (국가교통정보센터 ITS 교통소통정보) → 브이월드 도로 링크에 초록·주황·빨강
//   ITS 키는 로그인한 사람의 공공데이터포털 키로만 풀리도록 암호화되어 있어요
// =====================================================================
const ITS_ENC = { salt: "xEMWFs1QV0KKBPJlyc+NLA==", iv: "JTb6Vmc5VgOQeUQE", ct: "QfVOnqXtqyamwcXlMRp6tj/IzRVRmcTHUEHzJP3G6xhYulRzsHPa6xG2g9cNmn1g", iter: 100000 };
let itsKeyCache = null;
async function itsKey() {
  if (itsKeyCache) return itsKeyCache;
  const pass = getEncodedServiceKey();
  if (!pass) throw new Error("로그인한 뒤에 볼 수 있어요");
  const enc = new TextEncoder(), b = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  const base = await crypto.subtle.importKey("raw", enc.encode(pass), "PBKDF2", false, ["deriveKey"]);
  const k = await crypto.subtle.deriveKey({ name: "PBKDF2", salt: b(ITS_ENC.salt), iterations: ITS_ENC.iter, hash: "SHA-256" }, base, { name: "AES-GCM", length: 256 }, false, ["decrypt"]);
  itsKeyCache = new TextDecoder().decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: b(ITS_ENC.iv) }, k, b(ITS_ENC.ct)));
  return itsKeyCache;
}
const trLinkGeo = new Map(); // 링크 모양 기억 (link_id → [[lat,lng]...] 여러 줄)
const TR_LV = [["원활", "#12b886"], ["서행", "#fd7e14"], ["정체", "#e03131"]];
// 도로 제한속도와 비교 (60% 이상 원활 · 30~60% 서행 · 30% 미만 정체), 제한속도를 모르면 30/15km 기준
const trLevel = (sp, max) => max > 0 ? (sp / max >= 0.6 ? 0 : sp / max >= 0.3 ? 1 : 2) : (sp >= 30 ? 0 : sp >= 15 ? 1 : 2);
function trVworldLinks(b, page) {
  const key = vworldKey();
  const url = `https://api.vworld.kr/req/data?service=data&request=GetFeature&data=LT_L_MOCTLINK&key=${key}&domain=${location.hostname}&geomFilter=BOX(${b.getWest().toFixed(5)},${b.getSouth().toFixed(5)},${b.getEast().toFixed(5)},${b.getNorth().toFixed(5)})&size=1000&page=${page}&geometry=true&attribute=true&columns=link_id,road_name,max_spd&format=json&crs=EPSG:4326`;
  return new Promise(res => {
    const cb = "__tr" + Math.random().toString(36).slice(2), s = document.createElement("script");
    const done = v => { clearTimeout(tm); try { delete window[cb]; } catch {} s.remove(); res(v); };
    const tm = setTimeout(() => done(null), 15000);
    window[cb] = d => done(d && d.response);
    s.onerror = () => done(null);
    s.src = url + "&callback=" + cb;
    document.head.appendChild(s);
  });
}
async function trLoadGeo(b) {
  const first = await trVworldLinks(b, 1);
  const take = r => {
    const fs = r && r.status === "OK" && r.result ? r.result.featureCollection.features : [];
    fs.forEach(f => {
      const id = String(f.properties.link_id);
      if (trLinkGeo.has(id)) return;
      const lines = f.geometry.type === "MultiLineString" ? f.geometry.coordinates : [f.geometry.coordinates];
      trLinkGeo.set(id, { name: f.properties.road_name || "", max: +f.properties.max_spd || 0, lines: lines.map(ln => ln.map(([x, y]) => [y, x])) });
    });
  };
  take(first);
  const pages = Math.min(Number(first && first.page && first.page.total) || 1, 5);
  if (pages > 1) (await Promise.all(Array.from({ length: pages - 1 }, (_, i) => trVworldLinks(b, i + 2)))).forEach(take);
}
function trInfo(m, html) {
  if (!m._trInfo) {
    const c = L.control({ position: "bottomleft" });
    c.onAdd = () => { const d = L.DomUtil.create("div", "tr-info"); L.DomEvent.disableClickPropagation(d); return d; };
    c.addTo(m); m._trInfo = c;
  }
  const el = m._trInfo.getContainer();
  el.style.display = html ? "" : "none";
  el.innerHTML = html || "";
}
async function trRefresh(m) {
  const T = m._tr; if (!T || !T.on) return;
  const seq = ++T.seq;
  // 멀리서 볼 때(확대 14 미만)는 국가교통정보센터 실시간 교통 타일, 가까이서는 도로별 선
  if (!T.tile) T.tile = L.tileLayer("https://its.go.kr:9443/geoserver/gwc/service/wmts/rest/ntic:N_LEVEL_{z}/ntic:REALTIME/EPSG:3857/EPSG:3857:{z}/{y}/{x}?format=image/png8", { minZoom: 7, maxNativeZoom: 15, maxZoom: 21, opacity: 0.9, zIndex: 350, attribution: "국가교통정보센터" });
  if (m.getZoom() < 14) {
    if (T.group) T.group.clearLayers();
    if (!m.hasLayer(T.tile)) T.tile.addTo(m);
    trInfo(m, `🚦 실시간 교통 <span class="lg"><b style="background:#12b886"></b>원활</span><span class="lg"><b style="background:#fd7e14"></b>서행</span><span class="lg"><b style="background:#e03131"></b>정체</span> <span style="opacity:.7">· 확대하면 도로별 속도</span>`);
    return;
  }
  if (m.hasLayer(T.tile)) m.removeLayer(T.tile);
  trInfo(m, `🚦 실시간 교통 불러오는 중...`);
  const b = m.getBounds().pad(0.15);
  let items = [];
  try {
    const key = await itsKey();
    const u = `https://openapi.its.go.kr:9443/trafficInfo?apiKey=${key}&type=all&drcType=all&minX=${b.getWest().toFixed(5)}&maxX=${b.getEast().toFixed(5)}&minY=${b.getSouth().toFixed(5)}&maxY=${b.getNorth().toFixed(5)}&getType=json`;
    const ctl = new AbortController(), tm = setTimeout(() => ctl.abort(), 15000);
    const j = await (await fetch(u, { signal: ctl.signal })).json();
    clearTimeout(tm);
    items = (j.body && j.body.items) || [];
  } catch (e) { if (seq === T.seq) trInfo(m, `🚦 실시간 교통을 불러오지 못했어요: ${esc(e.message || "")}`); return; }
  await trLoadGeo(b);
  if (seq !== T.seq || !T.on) return;
  if (!T.group) T.group = L.layerGroup().addTo(m);
  T.group.clearLayers();
  const rend = T.rend || (T.rend = L.canvas({ padding: 0.3 }));
  const cnt = [0, 0, 0]; let at = "";
  items.forEach(x => {
    const g = trLinkGeo.get(String(x.linkId)); if (!g) return;
    const sp = +x.speed; if (!(sp >= 0)) return;
    const lv = trLevel(sp, g.max), [nm, c] = TR_LV[lv]; cnt[lv]++;
    at = at || String(x.createdDate || "");
    g.lines.forEach(ll => {
      L.polyline(ll, { renderer: rend, color: "#fff", weight: 8, opacity: 0.9, lineCap: "round", interactive: false }).addTo(T.group);
      L.polyline(ll, { renderer: rend, color: c, weight: 4.5, opacity: 1, lineCap: "round" }).bindTooltip(`${esc(x.roadName || g.name || "도로")} · ${nm} (시속 ${sp}km)`, { sticky: true }).addTo(T.group);
    });
  });
  const hm = at.length >= 12 ? `${at.slice(8, 10)}:${at.slice(10, 12)}` : "";
  trInfo(m, `🚦 실시간 교통 ${hm ? hm + " 기준" : ""} <span class="lg"><b style="background:#12b886"></b>원활 ${cnt[0]}</span><span class="lg"><b style="background:#fd7e14"></b>서행 ${cnt[1]}</span><span class="lg"><b style="background:#e03131"></b>정체 ${cnt[2]}</span>`);
}
function trToggle(m, btn) {
  const T = m._tr || (m._tr = { on: false, seq: 0 });
  T.on = !T.on;
  if (btn) btn.classList.toggle("on", T.on);
  if (T.on) {
    if (!T.bound) { T.bound = true; let tm = null; m.on("moveend", () => { if (T.on) { clearTimeout(tm); tm = setTimeout(() => trRefresh(m), 600); } }); }
    T.timer = setInterval(() => { if (T.tile) T.tile.setUrl(T.tile._url.split("&_=")[0] + "&_=" + Date.now()); trRefresh(m); }, 5 * 60 * 1000);
    trRefresh(m);
  } else {
    clearInterval(T.timer); T.seq++;
    if (T.group) T.group.clearLayers();
    if (T.tile && m.hasLayer(T.tile)) m.removeLayer(T.tile);
    trInfo(m, "");
  }
}
MT_ICON.traffic = '<rect x="8" y="2.5" width="8" height="19" rx="3"/><circle cx="12" cy="7" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="12" cy="17" r="1.6"/>';
(() => {
  const st = document.createElement("style");
  st.textContent = `
  .tr-info{background:rgba(255,255,255,.95);border-radius:10px;padding:5px 9px;font-size:12px;font-weight:600;color:#333d4b;box-shadow:0 1px 4px rgba(0,0,0,.25);margin-bottom:4px !important;max-width:calc(100vw - 120px);}
  .tr-info .lg{margin-left:8px;white-space:nowrap;} .tr-info .lg b{display:inline-block;width:14px;height:5px;border-radius:3px;margin-right:3px;vertical-align:middle;}
  `;
  document.head.appendChild(st);
})();

// =====================================================================
// 📱 편의시설 정보 창(팝업): 스마트폰에서 누르기 편한 카드 모양 (큰 버튼 2×2 + 바로가기)
// =====================================================================
function poiPopup(p) {
  const t = p.t || {}, cz = t.cuisine ? String(t.cuisine).split(/[;,]/).map(c => CUISINE[c.trim()] || "").filter(Boolean).join("·") : "";
  const addr = [t["addr:street"], t["addr:housenumber"]].filter(Boolean).join(" ") || t["addr:full"] || "";
  const name = p.name || p.cat, q = encodeURIComponent(name), enc = encodeURIComponent(name).replace(/'/g, "%27");
  const phone = t.phone || t["contact:phone"] || "";
  const tags = [p.cat, cz, t.brand && t.brand !== p.name ? t.brand : ""].filter(Boolean);
  const st = p.med ? (p.med.er ? `<span class="pp-st er">● 24시간 응급실</span>` : p.med.open === true ? `<span class="pp-st on">● 영업 중</span>` : p.med.open === false ? `<span class="pp-st off">● 영업 종료</span>` : "") : "";
  const rows = [
    t.opening_hours ? `<div class="pp-row"><span>🕘</span><div>${esc(t.opening_hours)}</div></div>` : "",
    addr ? `<div class="pp-row"><span>📍</span><div>${esc(addr)}</div></div>` : "",
    phone ? `<div class="pp-row"><span>📞</span><div>${esc(phone)}</div></div>` : ""
  ].join("");
  return `<div class="pp">
    <div class="pp-h"><div class="pp-ic">${p.ic || "📍"}</div><div class="pp-t"><b>${esc(name)}</b><div class="pp-tags">${tags.map(x => `<span>${esc(x)}</span>`).join("")}${st}</div></div></div>
    ${rows ? `<div class="pp-rows">${rows}</div>` : ""}
    <div class="pp-btns">
      <button type="button" class="pp-b end" onclick="poiSetPlan('end', ${p.lat}, ${p.lng}, '${enc}')">🔴<span>도착지로</span></button>
      <button type="button" class="pp-b" onclick="poiSetPlan('start', ${p.lat}, ${p.lng}, '${enc}')">🟢<span>출발지로</span></button>
      ${phone ? `<a class="pp-b" href="tel:${esc(phone)}">📞<span>전화</span></a>` : `<a class="pp-b" href="https://map.naver.com/p/search/${q}" target="_blank" rel="noopener">ℹ️<span>상세 정보</span></a>`}
      <a class="pp-b" href="${roadviewUrl(p.lat, p.lng)}" target="_blank" rel="noopener">📷<span>거리뷰</span></a>
    </div>
    <div class="pp-links">
      <a href="https://map.naver.com/p/search/${q}" target="_blank" rel="noopener"><b style="background:#03c75a">N</b>네이버 리뷰</a>
      <a href="https://map.kakao.com/link/search/${q}" target="_blank" rel="noopener"><b style="background:#fee500;color:#191919">K</b>카카오 리뷰</a>
      ${t.website ? `<a href="${esc(t.website)}" target="_blank" rel="noopener"><b style="background:#495057">🔗</b>홈페이지</a>` : ""}
    </div>
  </div>`;
}
(() => {
  const st = document.createElement("style");
  st.textContent = `
  .leaflet-popup-content:has(.pp){margin:14px 14px 12px !important;width:auto !important;min-width:236px;max-width:min(290px,calc(100vw - 70px));}
  .leaflet-popup-content-wrapper:has(.pp){border-radius:18px !important;box-shadow:0 6px 24px rgba(0,0,0,.22) !important;}
  .leaflet-container a.leaflet-popup-close-button{width:34px !important;height:34px !important;font-size:24px !important;line-height:32px !important;color:#8b95a1 !important;top:4px !important;right:4px !important;}
  .pp{font-family:inherit;color:#191f28;}
  .pp-h{display:flex;gap:10px;align-items:flex-start;padding-right:22px;}
  .pp-ic{flex:0 0 40px;height:40px;border-radius:12px;background:#f2f4f6;display:flex;align-items:center;justify-content:center;font-size:22px;}
  .pp-t{min-width:0;} .pp-t b{display:block;font-size:16.5px;font-weight:800;line-height:1.3;letter-spacing:-.3px;word-break:keep-all;}
  .pp-tags{display:flex;flex-wrap:wrap;gap:4px;margin-top:4px;}
  .pp-tags span{font-size:11.5px;background:#f2f4f6;color:#4e5968;border-radius:6px;padding:2px 7px;font-weight:600;}
  .pp-tags .pp-st{background:none;padding:2px 0;font-weight:800;} .pp-st.on{color:#03b26c;} .pp-st.off{color:#8b95a1;} .pp-st.er{color:#f04452;}
  .pp-rows{margin-top:10px;border-top:1px solid #f2f4f6;padding-top:8px;}
  .pp-row{display:flex;gap:8px;font-size:13.5px;line-height:1.45;padding:3px 0;color:#333d4b;} .pp-row span{flex:0 0 18px;}
  .pp-btns{display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-top:10px;}
  .pp-b{display:flex;align-items:center;justify-content:center;gap:5px;min-height:46px;border:none;border-radius:12px;background:#f2f4f6;color:#191f28 !important;font-size:15px;font-weight:700;text-decoration:none !important;cursor:pointer;font-family:inherit;-webkit-tap-highlight-color:transparent;}
  .pp-b span{font-size:14px;}
  .pp-b:active{transform:scale(.97);background:#e5e8eb;}
  .pp-b.end{background:#f04452;color:#fff !important;}
  .pp-links{display:flex;gap:6px;margin-top:8px;flex-wrap:wrap;}
  .pp-links a{flex:1;display:flex;align-items:center;justify-content:center;gap:5px;min-height:38px;border:1px solid #e5e8eb;border-radius:10px;font-size:12.5px;font-weight:700;color:#333d4b !important;text-decoration:none !important;white-space:nowrap;padding:0 6px;}
  .pp-links a b{display:inline-flex;align-items:center;justify-content:center;width:18px;height:18px;border-radius:5px;color:#fff;font-size:11px;}
  `;
  document.head.appendChild(st);
})();

// 선택된 분류(칩) 글씨가 안 보이던 문제: 선택 칩은 파란 바탕 + 흰 글씨로 확실하게
(() => {
  const st = document.createElement("style");
  st.textContent = `.chip.on,.chip.on:hover{background:#3182f6 !important;color:#fff !important;font-weight:700;box-shadow:0 2px 6px rgba(49,130,246,.3);}`;
  document.head.appendChild(st);
})();


// =====================================================================
// 🧭 웹 내비게이션 (자동차·도보·자전거): GPS 따라가기 + 음성 안내 + 경로 이탈 시 다시 찾기
//    + 카카오맵 길안내로 넘기기
// =====================================================================
const navState = { on: false };
const NAV_ARROW = { straight: 0, "slight right": 45, right: 90, "sharp right": 135, uturn: 180, "sharp left": -135, left: -90, "slight left": -45 };
function navKakaoUrl(mode, s, e) {
  const by = mode === "foot" ? "walk" : mode === "bike" ? "bicycle" : mode === "transit" ? "traffic" : "car";
  const p = x => `${encodeURIComponent(String(x.name || "지점").replace(/[,/]/g, " "))},${x.lat},${x.lng}`;
  return s ? `https://map.kakao.com/link/by/${by}/${p(s)}/${p(e)}` : `https://map.kakao.com/link/to/${p(e)}`;
}
// 회전 지점 안내 문장 (음성·화면 공통)
function navPhrase(st) {
  const m = st.maneuver || {}, road = st.name ? `${st.name} 방향으로 ` : "";
  const turn = KO_TURN[m.modifier] || "";
  switch (m.type) {
    case "arrive": return "목적지";
    case "roundabout": case "rotary": case "exit roundabout": case "exit rotary": return `회전교차로에서 ${m.exit || ""}번째 출구로 나가세요`;
    case "on ramp": return `${road}진입로로 들어가세요`;
    case "off ramp": return `${turn && turn !== "직진" ? turn.replace("회전", "") + "쪽 " : ""}출구로 나가세요`;
    case "fork": return `갈림길에서 ${m.modifier && m.modifier.includes("left") ? "왼쪽" : m.modifier && m.modifier.includes("right") ? "오른쪽" : "직진"} 길로 가세요`;
    case "merge": return `${road}합류하세요`;
    case "end of road": return `길 끝에서 ${turn || "회전"}하세요`;
    case "uturn": return "유턴하세요";
    default: return m.modifier === "straight" ? `${road}직진하세요` : /방향$/.test(turn) ? `${st.name ? st.name + " 쪽, " : ""}${turn}으로 가세요` : `${road}${turn || "진행"}하세요`;
  }
}
const navImportant = st => { const m = st.maneuver || {}; if (m.type === "depart") return false; if (["new name", "continue", "notification"].includes(m.type) && (!m.modifier || m.modifier === "straight" || m.modifier.startsWith("slight"))) return false; return true; };
const navFmtD = d => d >= 1000 ? `${(d / 1000).toFixed(d >= 10000 ? 0 : 1)}km` : `${Math.max(0, Math.round(d / 10) * 10)}m`;
const navSayD = d => d >= 1000 ? `${(d / 1000).toFixed(1).replace(/\.0$/, "")}킬로미터` : `${Math.round(d / 50) * 50 || Math.round(d / 10) * 10}미터`;
// 좌표 → 미터 평면 (광주 근처라 단순 평면으로 충분해요)
const navXY = (lat, lng, o) => [(lng - o[1]) * 111320 * Math.cos(o[0] * Math.PI / 180), (lat - o[0]) * 110540];
function navPrepare(route) {
  const ll = route.geometry.coordinates.map(([x, y]) => [y, x]);
  const o = ll[0], xy = ll.map(p => navXY(p[0], p[1], o)), cum = [0];
  for (let i = 1; i < xy.length; i++) cum.push(cum[i - 1] + Math.hypot(xy[i][0] - xy[i - 1][0], xy[i][1] - xy[i - 1][1]));
  let from = 0;
  const steps = (route.legs[0].steps || []).map(st => {
    const [x, y] = navXY(st.maneuver.location[1], st.maneuver.location[0], o);
    let bi = from, bd = Infinity;
    for (let i = from; i < xy.length; i++) { const d = Math.hypot(xy[i][0] - x, xy[i][1] - y); if (d < bd) { bd = d; bi = i; } if (bd < 1 && i > bi + 5) break; }
    from = bi;
    return { st, at: cum[bi], txt: navPhrase(st), imp: navImportant(st) || st.maneuver.type === "arrive" };
  });
  return { route, ll, o, xy, cum, total: cum[cum.length - 1], steps };
}
// 경로 위에서 지금 위치에 가장 가까운 지점 (거리, 출발부터 간 거리)
function navSnap(P, lat, lng) {
  const [px, py] = navXY(lat, lng, P.o);
  let best = { d: Infinity, along: 0, i: 0 };
  const lo = Math.max(0, (navState.segI || 0) - 30);
  const scan = (a, b) => {
    for (let i = a; i < b; i++) {
      const [ax, ay] = P.xy[i], [bx, by] = P.xy[i + 1], dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy;
      const t = L2 ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / L2)) : 0;
      const d = Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
      if (d < best.d) best = { d, along: P.cum[i] + t * Math.sqrt(L2), i };
    }
  };
  scan(lo, P.xy.length - 1);
  if (best.d > 60 && lo > 0) scan(0, lo);
  return best;
}
function navSpeak(text, force) {
  if (!navState.voice && !force) return;
  try {
    if (!("speechSynthesis" in window)) return;
    const u = new SpeechSynthesisUtterance(text);
    u.lang = "ko-KR"; u.rate = 1.05;
    const v = speechSynthesis.getVoices().find(v => /ko[-_]KR/i.test(v.lang));
    if (v) u.voice = v;
    speechSynthesis.cancel(); speechSynthesis.speak(u);
  } catch {}
  navState.lastSaid = text;
}
async function navWake(on) {
  try {
    if (on && "wakeLock" in navigator) navState.wake = await navigator.wakeLock.request("screen");
    else if (!on && navState.wake) { await navState.wake.release(); navState.wake = null; }
  } catch {}
}
document.addEventListener("visibilitychange", () => { if (navState.on && document.visibilityState === "visible") navWake(true); });
function navUi() {
  let ui = document.getElementById("navUi");
  if (ui) return ui;
  ui = document.createElement("div");
  ui.id = "navUi";
  ui.innerHTML = `
    <div class="nav-top"><div class="nav-arrow" id="navArrow"></div><div class="nav-tx"><div class="nav-dist" id="navDist">경로 준비 중</div><div class="nav-msg" id="navMsg">GPS 위치를 찾고 있어요...</div><div class="nav-then" id="navThen"></div></div></div>
    <div id="navMap"></div>
    <div class="nav-side">
      <button type="button" id="navFollow" class="nav-sb on" title="내 위치 따라가기">📍<span>따라가기</span></button>
      <button type="button" id="navAll" class="nav-sb" title="전체 경로 보기">🗺<span>전체</span></button>
      <button type="button" id="navTr" class="nav-sb" title="실시간 교통">🚦<span>교통</span></button>
      <button type="button" id="navVoice" class="nav-sb on" title="음성 안내 켜기/끄기">🔊<span>음성</span></button>
    </div>
    <div class="nav-bot">
      <div class="nav-sum"><div><b id="navRemD">-</b><small>남은 거리</small></div><div><b id="navRemT">-</b><small>남은 시간</small></div><div><b id="navEta">-</b><small>도착 예정</small></div></div>
      <div class="nav-btns"><a id="navKakao" class="nav-kk" target="_blank" rel="noopener"><b>K</b>카카오맵으로</a><button type="button" id="navStop" class="nav-stop">안내 종료</button></div>
      <div class="nav-warn" id="navWarn"></div>
    </div>`;
  document.body.appendChild(ui);
  ui.querySelector("#navStop").onclick = () => navStop();
  ui.querySelector("#navVoice").onclick = e => { navState.voice = !navState.voice; e.currentTarget.classList.toggle("on", navState.voice); e.currentTarget.innerHTML = navState.voice ? "🔊<span>음성</span>" : "🔇<span>음성 끔</span>"; if (navState.voice) navSpeak("음성 안내를 켰어요", true); else try { speechSynthesis.cancel(); } catch {} };
  ui.querySelector("#navFollow").onclick = () => navFollow(true);
  ui.querySelector("#navAll").onclick = () => { navFollow(false); if (navState.P) navState.map.fitBounds(L.latLngBounds(navState.P.ll), { padding: [40, 40] }); };
  ui.querySelector("#navTr").onclick = e => { if (navState.map && typeof trToggle === "function") trToggle(navState.map, e.currentTarget); };
  return ui;
}
function navFollow(on) {
  navState.follow = on;
  document.getElementById("navFollow").classList.toggle("on", on);
  if (on && navState.pos) navState.map.setView([navState.pos.lat, navState.pos.lng], navState.mode === "car" ? 17 : 18, { animate: true });
}
function navDrawRoute() {
  const P = navState.P, g = navState.rlay;
  g.clearLayers();
  const c = ROAD_MODES[navState.mode].c;
  L.polyline(P.ll, { color: "#fff", weight: 12, opacity: 0.95 }).addTo(g);
  navState.line = L.polyline(P.ll, { color: c, weight: 8, opacity: 0.95, lineCap: "round" }).addTo(g);
  navState.done = L.polyline([], { color: "#adb5bd", weight: 8, opacity: 0.95, lineCap: "round" }).addTo(g);
  P.steps.filter(s => s.imp && s.st.maneuver.type !== "arrive").forEach(s => L.circleMarker([s.st.maneuver.location[1], s.st.maneuver.location[0]], { radius: 4, color: "#fff", weight: 2, fillColor: "#191f28", fillOpacity: 1 }).addTo(g));
  L.marker(P.ll[P.ll.length - 1], { icon: L.divIcon({ className: "", html: `<div class="nav-goal">🏁</div>`, iconSize: [30, 30], iconAnchor: [6, 28] }) }).addTo(g);
}
function navSetRoute(route, keepSaid) {
  navState.P = navPrepare(route);
  navState.segI = 0; navState.off = 0;
  if (!keepSaid) navState.said = new Set();
  navState.durF = (route.duration * (navState.mode === "car" ? 1.15 : 1)) / Math.max(1, route.distance);
  navDrawRoute();
}
async function navStart(mode, route) {
  if (!route || !planState.end) return;
  const ui = navUi();
  Object.assign(navState, { on: true, mode, end: planState.end, start: planState.start, voice: navState.voice !== false, follow: true, pos: null, arrived: false, lastRe: 0 });
  ui.classList.add("show"); document.body.classList.add("nav-open");
  document.getElementById("navTr").style.display = mode === "car" ? "" : "none";
  document.getElementById("navKakao").href = navKakaoUrl(mode, null, planState.end);
  document.getElementById("navWarn").textContent = "";
  if (!navState.map) {
    const m = L.map("navMap", { zoomControl: false, attributionControl: true });
    const t = BASE_TILES(); (t["🗺 정밀 지도"] || t[Object.keys(t)[0]]).addTo(m);
    m.setMaxZoom(19);
    navState.rlay = L.layerGroup().addTo(m);
    navState.me = L.marker([0, 0], { icon: L.divIcon({ className: "", html: `<div class="nav-me"><div class="nav-me-a"></div></div>`, iconSize: [36, 36], iconAnchor: [18, 18] }), zIndexOffset: 1000, interactive: false });
    m.on("dragstart", () => navFollow(false));
    navState.map = m;
  }
  setTimeout(() => navState.map.invalidateSize(), 50);
  navSetRoute(route);
  navState.map.fitBounds(L.latLngBounds(navState.P.ll), { padding: [40, 40] });
  try { speechSynthesis.getVoices(); } catch {}
  navSpeak(`${ROAD_MODES[mode].nm} 안내를 시작합니다. ${planState.end.name}까지 ${navSayD(route.distance)}입니다.`);
  navWake(true);
  if (navState.sim) return;
  if (!navigator.geolocation) { document.getElementById("navMsg").textContent = "이 기기에서는 위치를 받을 수 없어요"; return; }
  navState.watch = navigator.geolocation.watchPosition(
    p => navFeed(p.coords.latitude, p.coords.longitude, p.coords.heading, p.coords.speed, p.coords.accuracy),
    err => { document.getElementById("navMsg").textContent = err.code === 1 ? "위치 권한이 꺼져 있어요. 주소창 자물쇠(🔒) → 위치 → 허용으로 바꿔 주세요" : "GPS 신호를 찾는 중이에요..."; },
    { enableHighAccuracy: true, maximumAge: 1000, timeout: 20000 });
}
function navStop() {
  if (navState.watch != null) navigator.geolocation.clearWatch(navState.watch);
  navState.watch = null; navState.on = false;
  clearInterval(navState.simT);
  try { speechSynthesis.cancel(); } catch {}
  navWake(false);
  if (navState.map && navState.map._tr && navState.map._tr.on) trToggle(navState.map, document.getElementById("navTr"));
  document.getElementById("navUi").classList.remove("show"); document.body.classList.remove("nav-open");
}
async function navReroute(lat, lng) {
  const now = Date.now();
  if (navState.rerouting || now - navState.lastRe < 12000) return;
  navState.rerouting = true; navState.lastRe = now;
  document.getElementById("navMsg").textContent = "경로를 벗어나서 새 길을 찾고 있어요...";
  navSpeak("경로를 벗어났습니다. 새 경로를 찾습니다.");
  try {
    const rs = await roadFetch(navState.mode, { lat, lng }, navState.end);
    if (navState.on && rs && rs[0]) { navSetRoute(rs[0]); navSpeak("새 경로로 안내합니다."); }
  } catch { document.getElementById("navWarn").textContent = "새 경로를 찾지 못했어요. 잠시 뒤 다시 시도해요."; }
  navState.rerouting = false;
}
function navFeed(lat, lng, heading, speed, acc) {
  if (!navState.on || !navState.P) return;
  const prev = navState.pos;
  navState.pos = { lat, lng };
  const P = navState.P, m = navState.map;
  if (!m.hasLayer(navState.me)) navState.me.addTo(m);
  navState.me.setLatLng([lat, lng]);
  let hd = heading;
  if ((hd == null || isNaN(hd)) && prev) { const [dx, dy] = navXY(lat, lng, [prev.lat, prev.lng]); if (Math.hypot(dx, dy) > 3) hd = (Math.atan2(dx, dy) * 180 / Math.PI + 360) % 360; }
  if (hd != null && !isNaN(hd)) { navState.hd = hd; const a = navState.me.getElement() && navState.me.getElement().querySelector(".nav-me-a"); if (a) a.style.transform = `rotate(${hd}deg)`; }
  if (navState.follow) m.setView([lat, lng], Math.max(m.getZoom(), navState.mode === "car" ? 16 : 17), { animate: true, duration: 0.5 });
  const sn = navSnap(P, lat, lng);
  navState.segI = sn.i;
  // 경로 이탈: 정확도가 괜찮은데 3번 연속으로 멀면 다시 찾아요
  const lim = navState.mode === "car" ? 50 : 35;
  if (sn.d > lim && (acc == null || acc < 80)) { if (++navState.off >= 3) { navState.off = 0; navReroute(lat, lng); } }
  else navState.off = 0;
  navState.done.setLatLngs(P.ll.slice(0, sn.i + 1).concat([[lat, lng]]));
  const remain = Math.max(0, P.total - sn.along);
  const sec = remain * navState.durF;
  document.getElementById("navRemD").textContent = navFmtD(remain);
  document.getElementById("navRemT").textContent = sec >= 3600 ? `${Math.floor(sec / 3600)}시간 ${Math.round(sec % 3600 / 60)}분` : `${Math.max(1, Math.round(sec / 60))}분`;
  document.getElementById("navEta").textContent = hhmm(new Date(Date.now() + sec * 1000));
  if (remain < 25 || (sn.d < 40 && P.total - sn.along < 30)) {
    if (!navState.arrived) { navState.arrived = true; navSpeak("목적지 부근에 도착했습니다. 안내를 종료합니다."); }
    navBanner({ txt: "목적지 도착", st: { maneuver: { type: "arrive" } } }, 0, null);
    return;
  }
  const nexts = P.steps.filter(s => s.imp && s.at > sn.along + 3);
  const nx = nexts[0], nx2 = nexts[1];
  if (!nx) return;
  const d = nx.at - sn.along;
  navBanner(nx, d, nx2 && nx2.at - nx.at < 150 ? nx2 : null);
  // 음성: 자동차는 1km·300m·직전, 도보·자전거는 100m·직전
  const marks = navState.mode === "car" ? [[1000, 1200, "a"], [300, 380, "b"], [0, 70, "c"]] : [[100, 130, "b"], [0, 25, "c"]];
  const key = `${nx.st.maneuver.location.join(",")}`;
  for (const [lo, hi, tag] of marks) {
    if (d <= hi && d >= lo - 40 && !navState.said.has(key + tag)) {
      marks.forEach(([, , t]) => { if (t <= tag) navState.said.add(key + t); });
      const what = nx.st.maneuver.type === "arrive" ? (tag === "c" ? "잠시 후 목적지입니다" : `${navSayD(d)} 앞에 목적지가 있습니다`) : tag === "c" ? `잠시 후 ${nx.txt}` : `${navSayD(d)} 앞에서 ${nx.txt}`;
      navSpeak(what + (tag === "c" && nx2 && nx2.at - nx.at < 150 ? `. 이어서 ${nx2.txt}` : ""));
      break;
    }
  }
}
function navBanner(nx, d, then) {
  const m = nx.st.maneuver || {}, ar = document.getElementById("navArrow");
  if (m.type === "arrive") ar.innerHTML = `<span style="font-size:40px;">🏁</span>`;
  else if (m.type === "roundabout" || m.type === "rotary") ar.innerHTML = `<span style="font-size:40px;">🔄</span>`;
  else {
    const deg = NAV_ARROW[m.modifier] != null ? NAV_ARROW[m.modifier] : 0;
    ar.innerHTML = m.modifier === "uturn"
      ? `<svg viewBox="0 0 48 48" width="52" height="52"><path d="M30 40V18a8 8 0 0 0-16 0v12" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round"/><path d="M6 26l8 9 8-9" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/></svg>`
      : `<svg viewBox="0 0 48 48" width="52" height="52" style="transform:rotate(${deg}deg)"><path d="M24 42V10M12 22l12-12 12 12" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  }
  document.getElementById("navDist").textContent = m.type === "arrive" && !d ? "도착" : navFmtD(d);
  document.getElementById("navMsg").textContent = nx.txt === "목적지" ? `${navState.end.name} 도착` : nx.txt;
  document.getElementById("navThen").textContent = then ? `그다음 ${then.txt === "목적지" ? "목적지" : then.txt}` : "";
}
// 테스트·연습용: 경로를 따라 가상으로 움직여 봐요 (navSimulate(속도 m/s))
function navSimulate(v) {
  const P = navState.P; if (!P) return;
  let a = 0; clearInterval(navState.simT);
  navState.simT = setInterval(() => {
    a += v || 15;
    if (a > P.total + 30 || !navState.on) { clearInterval(navState.simT); return; }
    let i = P.cum.findIndex(c => c >= a); if (i < 1) i = P.cum.length - 1;
    const t = (a - P.cum[i - 1]) / Math.max(1e-6, P.cum[i] - P.cum[i - 1]), p = P.ll[i - 1], q = P.ll[i];
    navFeed(p[0] + (q[0] - p[0]) * Math.min(1, t), p[1] + (q[1] - p[1]) * Math.min(1, t), null, v, 5);
  }, 1000);
}
// 경로 카드에 「안내 시작」·「카카오맵」 버튼 달기
const _navRoadRender0 = roadRender;
roadRender = function (mode, routes) {
  _navRoadRender0(mode, routes);
  document.querySelectorAll("#roadResult [data-road]").forEach(card => {
    const i = Number(card.dataset.road);
    const row = document.createElement("div");
    row.className = "nav-cardbtns";
    row.innerHTML = `<button type="button" class="nav-go">🧭 ${mode === "car" ? "내비" : ROAD_MODES[mode].nm} 안내 시작</button><a class="nav-kk2" target="_blank" rel="noopener" href="${navKakaoUrl(mode, planState.start, planState.end)}"><b>K</b>카카오맵 길안내</a>`;
    row.addEventListener("click", e => e.stopPropagation());
    row.querySelector(".nav-go").onclick = () => navStart(mode, routes[i]);
    const sub = card.querySelector(".nv-bar") || card.querySelector(".nv-sub");
    (sub || card.firstElementChild).after(row);
  });
};
(() => {
  const st = document.createElement("style");
  st.textContent = `
  #navUi{position:fixed;inset:0;z-index:10000;background:#f2f4f6;display:none;flex-direction:column;font-family:inherit;}
  #navUi.show{display:flex;} body.nav-open{overflow:hidden;}
  #navMap{flex:1;min-height:0;}
  .nav-top{display:flex;align-items:center;gap:12px;background:#1b64da;color:#fff;padding:12px 14px calc(12px);padding-top:max(12px,env(safe-area-inset-top));box-shadow:0 2px 10px rgba(0,0,0,.25);z-index:2;}
  .nav-arrow{flex:0 0 62px;height:62px;border-radius:16px;background:rgba(255,255,255,.16);display:flex;align-items:center;justify-content:center;}
  .nav-tx{min-width:0;flex:1;} .nav-dist{font-size:30px;font-weight:900;line-height:1.05;letter-spacing:-.5px;}
  .nav-msg{font-size:17px;font-weight:700;line-height:1.3;margin-top:2px;word-break:keep-all;} .nav-then{font-size:13px;opacity:.85;margin-top:2px;}
  #navMap{position:relative;z-index:0;}
  .nav-side{position:absolute;right:10px;top:calc(100px + env(safe-area-inset-top));z-index:1000;display:flex;flex-direction:column;gap:8px;}
  .nav-sb{width:58px;min-height:54px;border:none;border-radius:14px;background:#fff;box-shadow:0 2px 8px rgba(0,0,0,.2);font-size:19px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1px;cursor:pointer;font-family:inherit;color:#333d4b;}
  .nav-sb span{font-size:10.5px;font-weight:700;} .nav-sb.on{background:#e8f3ff;color:#1b64da;box-shadow:0 0 0 2px #3182f6 inset,0 2px 8px rgba(0,0,0,.2);}
  .nav-bot{background:#fff;padding:10px 12px;padding-bottom:max(10px,env(safe-area-inset-bottom));box-shadow:0 -2px 10px rgba(0,0,0,.12);z-index:2;}
  .nav-sum{display:grid;grid-template-columns:repeat(3,1fr);text-align:center;}
  .nav-sum b{display:block;font-size:20px;font-weight:900;color:#191f28;} .nav-sum small{font-size:11.5px;color:#8b95a1;font-weight:600;}
  .nav-btns{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:10px;}
  .nav-stop,.nav-kk{min-height:50px;border:none;border-radius:14px;font-size:16px;font-weight:800;cursor:pointer;display:flex;align-items:center;justify-content:center;gap:6px;text-decoration:none !important;font-family:inherit;}
  .nav-stop{background:#f04452;color:#fff;} .nav-kk{background:#fee500;color:#191919 !important;}
  .nav-kk b,.nav-kk2 b{display:inline-flex;align-items:center;justify-content:center;width:20px;height:20px;border-radius:6px;background:#191919;color:#fee500;font-size:12px;}
  .nav-warn{font-size:12px;color:#f04452;text-align:center;margin-top:4px;} .nav-warn:empty{display:none;}
  .nav-me{width:36px;height:36px;display:flex;align-items:center;justify-content:center;}
  .nav-me-a{width:0;height:0;border-left:11px solid transparent;border-right:11px solid transparent;border-bottom:26px solid #3182f6;filter:drop-shadow(0 0 2px #fff) drop-shadow(0 1px 3px rgba(0,0,0,.45));transition:transform .4s;}
  .nav-goal{font-size:26px;filter:drop-shadow(0 1px 2px rgba(0,0,0,.4));}
  .nav-cardbtns{display:grid;grid-template-columns:1.25fr 1fr;gap:6px;margin-top:8px;}
  .nav-go,.nav-kk2{min-height:46px;border-radius:12px;font-size:14.5px;font-weight:800;display:flex;align-items:center;justify-content:center;gap:5px;cursor:pointer;text-decoration:none !important;font-family:inherit;}
  .nav-go{border:none;background:#3182f6;color:#fff;} .nav-kk2{background:#fee500;color:#191919 !important;border:none;}
  #navUi .tr-info{max-width:calc(100vw - 30px);}
  `;
  document.head.appendChild(st);
})();

// =====================================================================
// 👀 글씨가 잘 보이게: 전체 화면 글자색·배경색 대비 점검 후 보정 (명암비 4.5:1 이상 목표)
// =====================================================================
(() => {
  const st = document.createElement("style");
  st.textContent = `
  :root{--primary:#2068e3;--muted:#5d6876;--err:#d6303f;}
  header{background:linear-gradient(160deg,#1550b8 0%,#1d64d8 100%) !important;}
  #mainNav .mn .d{opacity:.95 !important;}
  #mainNav .mn.on .d{color:#1550b8 !important;opacity:1 !important;}
  #mainNav .mn.on{color:#1550b8 !important;}
  #subNav .sn.on,.lm-tag{font-weight:800 !important;}
  .wx-now{background:linear-gradient(150deg,#2068e3,#1550b8) !important;}
  /* 선택된 칩: 흰 글씨인데 바탕이 연회색으로 덮이던 문제 */
  .chip[style*="color: rgb(255, 255, 255)"],.chip[style*="color:#fff"],.chip[style*="color: #fff"],.chip.on,.chip.on:hover{background:var(--primary) !important;color:#fff !important;}
  .chip[style*="rgb(220, 38, 38)"],.chip[style*="#dc2626"]{background:#dc2626 !important;color:#fff !important;}
  .chip[style*="rgb(22, 163, 74)"],.chip[style*="#16a34a"]{background:#15803d !important;color:#fff !important;}
  /* 눌러 놓은(꺼진) 버튼: 흐리게 대신 회색 바탕 + 진한 회색 글씨 */
  button.btn[disabled]{opacity:1 !important;background:#eef0f2 !important;color:#56606e !important;}
  /* 빨간 오류 글씨, 파란 글씨 링크 */
  .error,p.error,span.error{color:#d6303f !important;}
  #shortestResult button[style*="color:var(--primary)"],.nv-card summary{color:#1d64d8;}
  .ac-dd b[style*="#3182f6"]{color:#1d64d8 !important;}
  .nav-go{background:var(--primary) !important;}
  /* 날씨: 0mm·강수확률 글씨 */
  .wx-h .mm{color:#6b7684 !important;} .wx-h .mm.on,.wx-d .rmm{color:#1864ab !important;}
  .wx-now .desc,.wx-now small{opacity:1 !important;}
  #tab-weather .r{color:#1864ab !important;}
  /* 안내 문구 */
  .status-note.ok{color:#027a4a !important;}
  /* C-ITS: 켠 버튼 바탕색이 밝을 때 글씨 */
  #tab-cits button.on[style*="#e8a400"]{background:#f5b700 !important;color:#191f28 !important;}
  #tab-cits button.on[style*="#1c7ed6"]{background:#1864ab !important;}
  #tab-cits button.on[style*="#e03131"]{background:#c92a2a !important;}
  .cits-item .cnt[style*="#f08c00"]{color:#c2410c !important;}
  .cits-item .cnt[style*="#2b9a3e"]{color:#1e7b34 !important;}
  /* 지하철 방면 머리글 */
  .sw-h{background:#00796f !important;} .sw-h small{opacity:1 !important;}
  `;
  document.head.appendChild(st);
})();
(() => {
  const st = document.createElement("style");
  st.textContent = `
  .nav-sum small{color:#5d6876 !important;} .nav-then{opacity:1 !important;}
  #planModes button div{opacity:1 !important;}
  div[style*="background:#16a34a"]{background:#15803d !important;}
  `;
  document.head.appendChild(st);
})();

// =====================================================================
// 🍽 믿을 만한 맛집: 공공데이터(모범음식점 + 착한가격업소)를 가까운 순으로 보여 줘요
//    (행정안전부 모범음식점정보 조회서비스 · 행정안전부 착한가격업소 등록현황)
// =====================================================================
const FOOD = { list: null, filt: "all", kind: "all", map: null, layer: null, center: null, loading: false };
const FOOD_STORE = "gjbis_food_v1", FOOD_GEO = "gjbis_food_geo_v1";
const FOOD_KINDS = [["all", "전체"], ["한식", "🍚 한식"], ["중식", "🥟 중식"], ["일식", "🍣 일식"], ["양식", "🍝 양식"], ["분식", "🍢 분식"], ["고기", "🥩 고기"], ["기타", "🍴 기타"]];
function foodKind(t) {
  t = String(t || "");
  if (/고기|갈비|삼겹|정육|숯불|오리|곱창|족발|보쌈/.test(t)) return "고기";
  if (/중국|중식|짜장|짬뽕/.test(t)) return "중식";
  if (/일식|일본|초밥|스시|돈까스|돈가스|회|우동|라멘/.test(t)) return "일식";
  if (/양식|경양식|피자|파스타|햄버거|스테이크|레스토랑/.test(t)) return "양식";
  if (/분식|김밥|떡볶|만두|라면/.test(t)) return "분식";
  if (/한식|백반|국밥|탕|찌개|냉면|국수|칼국수|한정식|비빔|죽|해장|추어|순대|닭|삼계/.test(t)) return "한식";
  return "기타";
}
const foodNorm = s => String(s || "").replace(/\(.*?\)|㈜|주식회사|\s|[·.,'"-]/g, "").toLowerCase();
const foodGu = a => (String(a || "").match(/(동구|서구|남구|북구|광산구)/) || [])[1] || "";
class FoodKeyError extends Error {}
function foodKeyCheck(txt, status) {
  if (/SERVICE_KEY_IS_NOT_REGISTERED|SERVICE_ACCESS_DENIED|유효하지 않은 인증키|등록되지 않은/.test(txt) || status === 401 || status === 403) throw new FoodKeyError("미신청");
}
// 1) 모범음식점 (apis.data.go.kr, 한 번에 100개까지)
async function foodFetchModel(key) {
  const out = [];
  for (let p = 1; p <= 30; p++) {
    const u = `https://apis.data.go.kr/1741000/excellent_restaurant_info/info?serviceKey=${key}&pageNo=${p}&numOfRows=100&returnType=json&cond%5BROAD_NM_ADDR%3A%3ALIKE%5D=${encodeURIComponent("광주광역시")}`;
    const r = await fetch(u), t = await r.text();
    foodKeyCheck(t, r.status);
    let j; try { j = JSON.parse(t); } catch { throw new Error("모범음식점 응답을 읽지 못했어요"); }
    const body = (j.response && j.response.body) || {};
    let items = body.items && body.items.item; if (items && !Array.isArray(items)) items = [items];
    (items || []).forEach(x => {
      if (x.DSGN_RTRCN_YMD || x.CLSBIZ_YMD || /폐업|취소|말소/.test(x.SALS_STTS_NM || "")) return;
      const addr = x.ROAD_NM_ADDR || x.LCTN_ADDR || "";
      if (!/광주/.test(addr)) return;
      out.push({ m: 1, name: x.BSNSSP_NM, addr, addr2: x.LCTN_ADDR || "", tel: x.TELNO || "", food: x.PRINC_FD_KND || x.FD_OF_TYPE || "", since: x.DSGN_YMD || "" });
    });
    if (!items || !items.length || p * 100 >= Number(body.totalCount || 0)) break;
  }
  return out;
}
// 2) 착한가격업소 (api.odcloud.kr: 분기마다 주소가 바뀌어서 최신 주소를 먼저 찾아요)
async function foodFetchGood(key) {
  const doc = await (await fetch("https://infuser.odcloud.kr/oas/docs?namespace=15172358/v1")).json();
  const path = Object.keys(doc.paths || {}).sort().pop();
  if (!path) throw new Error("착한가격업소 데이터 주소를 찾지 못했어요");
  const get = async q => { const r = await fetch(`https://api.odcloud.kr/api${path}?serviceKey=${key}&returnType=JSON&${q}`), t = await r.text(); foodKeyCheck(t, r.status); return JSON.parse(t); };
  let rows = [];
  let j = await get(`page=1&perPage=1000&cond%5B${encodeURIComponent("광역")}%3A%3AEQ%5D=${encodeURIComponent("광주광역시")}`);
  if (j.data && j.data.length) {
    rows = j.data;
    for (let p = 2; rows.length < (j.matchCount || 0) && p <= 10; p++) rows = rows.concat((await get(`page=${p}&perPage=1000&cond%5B${encodeURIComponent("광역")}%3A%3AEQ%5D=${encodeURIComponent("광주광역시")}`)).data || []);
  } else {
    // 조건 검색이 안 되면 전체를 받아서 광주만 골라요
    for (let p = 1; p <= 30; p++) {
      const d = await get(`page=${p}&perPage=1000`);
      rows = rows.concat((d.data || []).filter(x => /광주광역시/.test(x["광역"] || x["시도"] || x["주소"] || "")));
      if (!d.data || d.data.length < 1000) break;
    }
  }
  const pick = (x, re) => { const k = Object.keys(x).find(k => re.test(k)); return k ? x[k] : ""; };
  return rows.filter(x => !/개인서비스|이미용|세탁|미용/.test((x["구분"] || "") + (x["업종1(대분류)"] || ""))).map(x => {
    const menus = [];
    for (let i = 1; i <= 5; i++) { const n = x[`착한가격메뉴 품목${i}`], pr = x[`착한가격메뉴 가격${i}`]; if (n) menus.push([n, pr]); }
    return { g: 1, name: x["업소명"], addr: x["주소"] || "", tel: pick(x, /연락처|전화/), food: x["업종2(세분류)"] || x["업종1(대분류)"] || "", menus };
  }).filter(x => x.name && /광주/.test(x.addr));
}
function foodMerge(a, b) {
  const map = new Map();
  [...a, ...b].forEach(x => {
    const k = foodNorm(x.name) + "|" + foodGu(x.addr);
    const o = map.get(k);
    if (o) { o.m = o.m || x.m; o.g = o.g || x.g; o.menus = o.menus || x.menus; o.tel = o.tel || x.tel; o.food = o.food || x.food; if (x.m) o.since = x.since; }
    else map.set(k, { ...x });
  });
  return [...map.values()].map(x => ({ ...x, kind: foodKind(x.food + " " + x.name) }));
}
// 주소 → 지도 위치 (브이월드, 한 번 찾은 곳은 이 기기에 저장)
function foodGeoCache() { try { return JSON.parse(localStorage.getItem(FOOD_GEO) || "{}"); } catch { return {}; } }
async function foodGeocode(list, onProg) {
  const cache = foodGeoCache();
  const todo = list.filter(x => !cache[x.addr]);
  let done = 0;
  const one = async x => {
    const q = x.addr.replace(/\s*\(.*$/, "").replace(/,.*$/, "").trim();
    let it = vwItems(await vwJsonp({ type: "address", category: "road", query: q, size: 1 }))[0];
    if (!it && x.addr2) it = vwItems(await vwJsonp({ type: "address", category: "parcel", query: x.addr2, size: 1 }))[0];
    if (!it) it = vwItems(await vwJsonp({ type: "place", query: `${x.name} ${foodGu(x.addr)}`, size: 1, bbox: "126.64,35.05,127.02,35.26" }))[0];
    cache[x.addr] = it && it.point ? [Number(Number(it.point.y).toFixed(6)), Number(Number(it.point.x).toFixed(6))] : 0;
    if (++done % 10 === 0) { onProg && onProg(done, todo.length); try { localStorage.setItem(FOOD_GEO, JSON.stringify(cache)); } catch {} }
  };
  for (let i = 0; i < todo.length; i += 6) await Promise.all(todo.slice(i, i + 6).map(one));
  try { localStorage.setItem(FOOD_GEO, JSON.stringify(cache)); } catch {}
  list.forEach(x => { const c = cache[x.addr]; if (c) { x.lat = c[0]; x.lng = c[1]; } });
}
async function foodLoad(force) {
  const st = document.getElementById("foodStatus");
  const say = (h, cls) => { st.className = "status-note" + (cls ? " " + cls : ""); st.innerHTML = h; st.style.display = ""; };
  if (!force) { try { const c = JSON.parse(localStorage.getItem(FOOD_STORE) || "null"); if (c && Date.now() - c.at < 3 * 864e5 && c.list && c.list.length) { FOOD.list = c.list; foodRender(); return; } } catch {} }
  const key = typeof getEncodedServiceKey === "function" ? getEncodedServiceKey() : "";
  if (!key) { say("🔒 로그인하면 맛집 정보를 불러올 수 있어요.", "err"); return; }
  if (FOOD.loading) return;
  FOOD.loading = true;
  say("⏳ 모범음식점·착한가격업소 정보를 불러오는 중이에요...");
  const errs = [];
  const [m, g] = await Promise.all([
    foodFetchModel(key).catch(e => { errs.push(["모범음식점", "행정안전부_모범음식점정보 조회서비스", e]); return []; }),
    foodFetchGood(key).catch(e => { errs.push(["착한가격업소", "행정안전부_착한가격업소 등록현황", e]); return []; })
  ]);
  const list = foodMerge(m, g);
  if (!list.length) {
    FOOD.loading = false;
    say(errs.map(([n, api, e]) => e instanceof FoodKeyError ? `⚠️ <b>${n}</b>: 공공데이터포털에서 「${api}」 <b>활용신청</b>이 필요해요. (자동 승인, 승인 후 실제 사용까지 최대 1시간 정도 걸려요)` : `⚠️ <b>${n}</b>: ${esc(e.message || "불러오지 못했어요")}`).join("<br>") || "불러온 가게가 없어요.", "err");
    return;
  }
  say(`📍 가게 ${list.length}곳의 위치를 찾는 중이에요... (처음 한 번만 오래 걸려요)`);
  await foodGeocode(list, (d, n) => say(`📍 가게 위치를 찾는 중이에요... ${d} / ${n}`));
  FOOD.list = list.filter(x => x.lat);
  try { localStorage.setItem(FOOD_STORE, JSON.stringify({ at: Date.now(), list: FOOD.list })); } catch {}
  FOOD.loading = false;
  FOOD.warn = errs.map(([n, api, e]) => e instanceof FoodKeyError ? `${n}은(는) 「${api}」 활용신청 후 함께 나와요.` : `${n} 정보를 일부 불러오지 못했어요.`).join(" ");
  foodRender();
}
function foodEnsureMap() {
  if (FOOD.map) { setTimeout(() => FOOD.map.invalidateSize(), 60); return; }
  const m = L.map("foodMap").setView([35.1595, 126.8526], 14);
  addBaseLayers(m);
  L.control.scale({ imperial: false, position: "bottomleft" }).addTo(m);
  FOOD.layer = L.layerGroup().addTo(m);
  FOOD.map = m;
  m.on("moveend", () => { FOOD.center = m.getCenter(); foodRender(true); });
  setTimeout(() => m.invalidateSize(), 60);
}
function foodMyPos() {
  const st = document.getElementById("foodStatus");
  if (!navigator.geolocation) return;
  navigator.geolocation.getCurrentPosition(p => {
    FOOD.map.setView([p.coords.latitude, p.coords.longitude], 16);
    if (FOOD.me) FOOD.me.remove();
    FOOD.me = L.circleMarker([p.coords.latitude, p.coords.longitude], { radius: 8, color: "#fff", weight: 3, fillColor: "#2068e3", fillOpacity: 1 }).addTo(FOOD.map);
  }, () => { st.className = "status-note err"; st.style.display = ""; st.textContent = "위치 권한이 꺼져 있어요. 지도를 움직여서 찾고 싶은 동네로 옮겨 주세요."; }, { enableHighAccuracy: true, timeout: 10000 });
}
function foodItemIcon(x) {
  const ic = x.m && x.g ? "🏅" : x.m ? "🏅" : "💰", bg = x.m && x.g ? "#7c3aed" : x.m ? "#b45309" : "#15803d";
  return L.divIcon({ className: "", html: `<div class="food-pin" style="background:${bg}">${ic}</div>`, iconSize: [30, 30], iconAnchor: [15, 15] });
}
function foodRender(fromMove) {
  const box = document.getElementById("foodList"), st = document.getElementById("foodStatus");
  if (!FOOD.list) return;
  if (!fromMove) { st.style.display = FOOD.warn ? "" : "none"; if (FOOD.warn) { st.className = "status-note"; st.textContent = "ℹ️ " + FOOD.warn; } }
  const c = FOOD.center || (FOOD.map && FOOD.map.getCenter()) || { lat: 35.1595, lng: 126.8526 };
  const all = FOOD.list.filter(x => (FOOD.filt === "all" || (FOOD.filt === "m" ? x.m : x.g)) && (FOOD.kind === "all" || x.kind === FOOD.kind))
    .map(x => ({ x, d: distM({ LATITUDE: c.lat, LONGITUDE: c.lng }, { LATITUDE: x.lat, LONGITUDE: x.lng }) }))
    .sort((a, b) => (a.d - (a.x.m && a.x.g ? 300 : 0)) - (b.d - (b.x.m && b.x.g ? 300 : 0)));
  const near = all.slice(0, 40);
  FOOD.layer.clearLayers();
  near.forEach(({ x }) => {
    const p = { lat: x.lat, lng: x.lng, ic: x.m ? "🏅" : "💰", name: x.name, cat: [x.m ? "모범음식점" : "", x.g ? "착한가격업소" : "", x.food].filter(Boolean).join(" · "), t: { phone: x.tel, "addr:full": x.addr } };
    L.marker([x.lat, x.lng], { icon: foodItemIcon(x) }).bindPopup(poiPopup(p)).bindTooltip(esc(x.name), { direction: "top", offset: [0, -14], className: "poi-tip" }).addTo(FOOD.layer);
  });
  const cnt = document.getElementById("foodCount");
  if (cnt) cnt.textContent = `지도 가운데에서 가까운 ${near.length}곳 (전체 ${all.length}곳)`;
  box.innerHTML = near.length ? near.map(({ x, d }, i) => {
    const q = encodeURIComponent(x.name + " " + (foodGu(x.addr) ? "광주 " + foodGu(x.addr) : "광주"));
    const enc = encodeURIComponent(x.name).replace(/'/g, "%27");
    return `<div class="food-it" data-fi="${i}">
      <div class="food-h"><b>${esc(x.name)}</b><span class="food-d">${fmtM(d)}</span></div>
      <div class="food-tags">${x.m ? `<span class="t-m">🏅 모범음식점</span>` : ""}${x.g ? `<span class="t-g">💰 착한가격</span>` : ""}${x.food ? `<span>${esc(x.food)}</span>` : ""}</div>
      ${x.menus && x.menus.length ? `<div class="food-menu">${x.menus.slice(0, 3).map(([n, pr]) => `${esc(n)} <b>${pr ? Number(String(pr).replace(/[^0-9]/g, "")).toLocaleString() + "원" : ""}</b>`).join(" · ")}</div>` : ""}
      <div class="food-addr">📍 ${esc(x.addr)}</div>
      <div class="food-btns">
        <a href="https://map.naver.com/p/search/${q}" target="_blank" rel="noopener"><b style="background:#03c75a">N</b>네이버 리뷰</a>
        <a href="https://map.kakao.com/link/search/${q}" target="_blank" rel="noopener"><b style="background:#fee500;color:#191919">K</b>카카오 리뷰</a>
        <button type="button" onclick="poiSetPlan('end', ${x.lat}, ${x.lng}, '${enc}')">🔴 도착지로</button>
        ${x.tel ? `<a href="tel:${esc(x.tel)}">📞 전화</a>` : ""}
      </div></div>`;
  }).join("") : `<p class="muted" style="padding:12px 4px;">이 조건에 맞는 가게가 없어요. 지도를 움직이거나 분류를 바꿔 보세요.</p>`;
  box.querySelectorAll("[data-fi]").forEach(el => el.addEventListener("click", e => {
    if (e.target.closest("a,button")) return;
    const { x } = near[Number(el.dataset.fi)];
    FOOD.map.setView([x.lat, x.lng], Math.max(FOOD.map.getZoom(), 17));
    setTimeout(() => FOOD.layer.eachLayer(l => { const ll = l.getLatLng && l.getLatLng(); if (ll && ll.lat === x.lat && ll.lng === x.lng) l.openPopup(); }), 400);
    document.getElementById("foodMap").scrollIntoView({ behavior: "smooth", block: "center" });
  }));
}
function foodPaintChips() {
  const f = document.getElementById("foodFilt"), k = document.getElementById("foodKind");
  f.innerHTML = [["all", "전체"], ["m", "🏅 모범음식점"], ["g", "💰 착한가격업소"]].map(([v, l]) => `<button type="button" class="chip${FOOD.filt === v ? " on" : ""}" data-v="${v}">${l}</button>`).join("");
  k.innerHTML = FOOD_KINDS.map(([v, l]) => `<button type="button" class="chip${FOOD.kind === v ? " on" : ""}" data-v="${v}">${l}</button>`).join("");
  f.onclick = e => { const b = e.target.closest("[data-v]"); if (!b) return; FOOD.filt = b.dataset.v; foodPaintChips(); foodRender(true); };
  k.onclick = e => { const b = e.target.closest("[data-v]"); if (!b) return; FOOD.kind = b.dataset.v; foodPaintChips(); foodRender(true); };
}
(() => {
  if (document.getElementById("tab-food")) return;
  const sec = document.createElement("section");
  sec.id = "tab-food";
  sec.className = "tab-panel hidden";
  sec.innerHTML = `<div class="card">
    <h2 style="margin-top:0;">🍽 믿을 만한 맛집 <span class="muted" style="font-size:13px;font-weight:400;">(모범음식점 · 착한가격업소)</span></h2>
    <p class="muted" style="margin:0 0 8px;font-size:13px;">구청이 위생·서비스를 심사해 지정한 <b>모범음식점</b>과, 행정안전부가 가격이 착한 곳으로 정한 <b>착한가격업소</b>를 지도 가운데에서 가까운 순으로 보여 줘요. 맛 평가는 가게마다 <b>네이버·카카오 리뷰</b> 버튼으로 바로 확인해 보세요.</p>
    <div id="foodFilt" class="food-chips"></div>
    <div id="foodKind" class="food-chips" style="margin-top:6px;"></div>
    <div style="display:flex;gap:6px;margin-top:10px;flex-wrap:wrap;">
      <button type="button" class="btn small" id="foodMe">📍 내 위치 주변</button>
      <button type="button" class="btn small secondary" id="foodReload">🔄 새로 불러오기</button>
    </div>
    <div id="foodStatus" class="status-note" style="display:none;margin-top:8px;font-size:14px;"></div>
    <div id="foodMap" style="height:min(55vh,460px);margin-top:10px;border-radius:12px;z-index:0;"></div>
    <div id="foodCount" class="muted" style="font-size:12.5px;margin:10px 2px 4px;"></div>
    <div id="foodList"></div>
    <p class="muted" style="font-size:11.5px;margin-top:10px;">자료: 행정안전부 모범음식점정보 조회서비스 · 행정안전부 착한가격업소 등록현황 (공공데이터포털). 지정이 바뀐 곳은 실제와 다를 수 있어요.</p>
  </div>`;
  const after = document.getElementById("tab-msearch") || document.getElementById("tab-map");
  after.after(sec);
  foodPaintChips();
  sec.querySelector("#foodMe").onclick = () => foodMyPos();
  sec.querySelector("#foodReload").onclick = () => foodLoad(true);
  const g = MAIN_NAV.find(x => x.k === "map");
  if (g && !g.subs.some(s => s[0] === "tab-food")) { const i = g.subs.findIndex(s => s[0] === "tab-msearch"); g.subs.splice(i >= 0 ? i + 1 : 1, 0, ["tab-food", "🍽 맛집"]); }
  const tabs = document.querySelector("header .tabs");
  const b = document.createElement("button");
  b.className = "tab-btn"; b.dataset.tab = "tab-food"; b.textContent = "🍽 맛집";
  b.addEventListener("click", () => {
    document.querySelectorAll(".tab-btn[data-tab]").forEach(x => x.classList.remove("active"));
    document.querySelectorAll(".tab-panel").forEach(p => p.classList.add("hidden"));
    b.classList.add("active");
    sec.classList.remove("hidden");
    foodEnsureMap();
    document.querySelectorAll("#mainNav .mn").forEach(x => x.classList.toggle("on", x.dataset.g === "map"));
    const sub = document.getElementById("subNav");
    if (sub && g) sub.innerHTML = g.subs.map(([id, label]) => `<button type="button" class="sn${id === "tab-food" ? " on" : ""}" data-tab="${id}">${label}</button>`).join("");
    try { localStorage.setItem("gjbis_nav_tab", "tab-food"); } catch {}
    if (!FOOD.list) foodLoad(false);
  });
  if (tabs) tabs.appendChild(b);
  const sub = document.getElementById("subNav"), act = document.querySelector(".tab-btn.active");
  if (sub && act && g && g.subs.some(s => s[0] === act.dataset.tab)) sub.innerHTML = g.subs.map(([id, label]) => `<button type="button" class="sn${id === act.dataset.tab ? " on" : ""}" data-tab="${id}">${label}</button>`).join("");
  const st = document.createElement("style");
  st.textContent = `
  .food-chips{display:flex;flex-wrap:wrap;gap:6px;} .food-chips .chip{padding:8px 12px;font-size:13.5px;}
  .food-pin{width:30px;height:30px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:16px;border:2px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,.35);}
  .food-it{border:1px solid #eef0f2;border-radius:14px;padding:12px;margin-top:8px;cursor:pointer;background:#fff;}
  .food-it:hover{border-color:#cfe2ff;}
  .food-h{display:flex;justify-content:space-between;gap:8px;align-items:baseline;} .food-h b{font-size:16px;font-weight:800;word-break:keep-all;}
  .food-d{font-size:13px;font-weight:800;color:#1d64d8;white-space:nowrap;}
  .food-tags{display:flex;flex-wrap:wrap;gap:4px;margin-top:5px;} .food-tags span{font-size:12px;font-weight:700;border-radius:6px;padding:2px 7px;background:#f2f4f6;color:#4e5968;}
  .food-tags .t-m{background:#fff4e6;color:#9a3412;} .food-tags .t-g{background:#ebfbee;color:#166534;}
  .food-menu{font-size:13px;color:#333d4b;margin-top:6px;} .food-menu b{color:#166534;}
  .food-addr{font-size:12.5px;color:#5d6876;margin-top:4px;}
  .food-btns{display:grid;grid-template-columns:repeat(2,1fr);gap:6px;margin-top:8px;}
  .food-btns a,.food-btns button{min-height:42px;display:flex;align-items:center;justify-content:center;gap:5px;border:1px solid #e5e8eb;border-radius:10px;background:#fff;font-size:13px;font-weight:700;color:#333d4b !important;text-decoration:none !important;cursor:pointer;font-family:inherit;}
  .food-btns a b{display:inline-flex;align-items:center;justify-content:center;width:18px;height:18px;border-radius:5px;color:#fff;font-size:11px;}
  `;
  document.head.appendChild(st);
})();

// 큰 메뉴에서 「약국·병원」 빼기 (병의원·약국·응급진료는 지도의 주변 편의시설에서 볼 수 있어요)
(() => {
  const i = MAIN_NAV.findIndex(x => x.k === "med");
  if (i >= 0) MAIN_NAV.splice(i, 1);
  const b = document.querySelector('#mainNav .mn[data-g="med"]');
  if (b) b.remove();
  const st = document.createElement("style");
  st.textContent = `#mainNav{grid-template-columns:repeat(5,1fr) !important;}
  @media (max-width:560px){#mainNav{grid-template-columns:repeat(5,1fr) !important;gap:5px !important;} #mainNav .mn{padding:10px 2px 8px !important;} #mainNav .mn .t{font-size:11.5px !important;letter-spacing:-.6px;}}`;
  document.head.appendChild(st);
  let last = ""; try { last = localStorage.getItem("gjbis_nav_tab") || ""; } catch {}
  if (last === "tab-med") setTimeout(() => { const t = document.querySelector('.tab-btn[data-tab="tab-easy"]'); if (t) t.click(); }, 0);
})();

// 편의시설 분류: 「술집」 빼고 「극장(영화관·공연장)」 넣기
(() => {
  const order = Object.entries(POI_GROUPS).map(([k, v]) => k === "bar" ? ["cinema", "🎬 극장"] : [k, v]);
  Object.keys(POI_GROUPS).forEach(k => delete POI_GROUPS[k]);
  order.forEach(([k, v]) => { POI_GROUPS[k] = v; });
  delete POI_COLOR.bar; POI_COLOR.cinema = "#0e7490";
  delete POI_CAT["amenity:bar"]; delete POI_CAT["amenity:pub"];
  POI_CAT["amenity:cinema"] = ["🎬", "영화관", "cinema"];
  POI_CAT["amenity:theatre"] = ["🎭", "공연장", "cinema"];
  POI_CAT["amenity:arts_centre"] = ["🎭", "문화예술회관", "cinema"];
  const qi = VW_POI_QUERIES.indexOf("술집");
  if (qi >= 0) VW_POI_QUERIES.splice(qi, 1, "영화관", "극장", "공연장");
  const ci = VW_CLASS.findIndex(c => c[3] === "bar");
  if (ci >= 0) VW_CLASS.splice(ci, 1);
  VW_CLASS.unshift([/영화관|영화상영|극장|시네마|공연장|공연시설|소극장|아트홀|예술회관/, "🎬", "극장", "cinema"]);
})();
// 영화관은 상영관(제1관, 제2관…)마다 따로 나와서 한 곳으로 묶어요
const _vwPoiCell0 = vwPoiCell;
vwPoiCell = async function (bb) {
  const r = await _vwPoiCell0(bb);
  if (!Array.isArray(r)) return r;
  const seen = new Set();
  return r.filter(x => {
    if (x.grp !== "cinema") return true;
    const base = String(x.name).replace(/\s*(제\s*)?\d+\s*관$/, "").replace(/\s*(IMAX|4DX|SCREENX|SUITE|골드클래스|씨네앤포레|리클라이너).*$/i, "").trim();
    if (seen.has(base)) return false;
    seen.add(base); x.name = base; return true;
  });
};

// 🎬 극장 위치 아이콘: 영화관 브랜드별 색 배지(브랜드 이름 표시)
const CINE_BRANDS = [
  [/CGV|씨지브이/i, "CGV", "#e51937", "#fff"], [/메가박스|megabox/i, "메가박스", "#351f66", "#fff"],
  [/롯데시네마|lotte\s*cinema/i, "롯데시네마", "#ed1c24", "#fff"], [/씨네Q|cineq/i, "씨네Q", "#00a0e9", "#fff"],
  [/광주극장/, "광주극장", "#7a4b1e", "#fff"]
];
function cineIcon(p) {
  if (!p || p.grp !== "cinema") return null;
  const b = CINE_BRANDS.find(([re]) => re.test(p.name || ""));
  const [t, bg, fg] = b ? ["🎬 " + b[1], b[2], b[3]] : [/공연|음악|아트홀|예술|소극장|극장$/.test((p.name || "") + (p.cat || "")) && !/영화/.test(p.cat || "") ? "🎭 공연장" : "🎬 극장", "#0e7490", "#fff"];
  return L.divIcon({ className: "", iconSize: [80, 22], iconAnchor: [40, 11], popupAnchor: [0, -10],
    html: `<div style="width:max-content;margin:0 auto;height:18px;padding:0 7px;border-radius:9px;background:${bg};color:${fg};border:2px solid #fff;box-shadow:0 1px 3px rgba(0,0,0,.4);font:800 11px/18px -apple-system,'Noto Sans KR',sans-serif;white-space:nowrap;">${t}</div>` });
}
const _convIcon0 = convIcon;
convIcon = function (p) { return cineIcon(p) || _convIcon0(p); };

// 지도·길찾기 하위 메뉴 순서: 1) 지도 검색 2) 길찾기
(() => {
  const g = MAIN_NAV.find(x => x.k === "map");
  if (!g) return;
  const pick = id => g.subs.find(s => s[0] === id);
  const a = pick("tab-msearch"), b = pick("tab-shortest");
  if (!a || !b) return;
  g.subs = [a, b, ...g.subs.filter(s => s !== a && s !== b)];
  g.d = "지도 검색·길찾기·내 위치";
  const d = document.querySelector('#mainNav .mn[data-g="map"] .d');
  if (d) d.textContent = g.d;
  const sub = document.getElementById("subNav"), act = document.querySelector(".tab-btn.active");
  if (sub && act && g.subs.some(s => s[0] === act.dataset.tab)) sub.innerHTML = g.subs.map(([id, label]) => `<button type="button" class="sn${id === act.dataset.tab ? " on" : ""}" data-tab="${id}">${label}</button>`).join("");
})();

// =====================================================================
// 🎬 광주 영화관: 실제 운영 중인 곳만 (2026년 12월 각 사 지점 목록·보도로 확인한 17곳)
//    지도 자료(브이월드·OSM)의 영화관·공연장은 쓰지 않고 이 목록만 보여 줘요
// =====================================================================
const CINEMAS = [
  ["CGV", "광주금남로", "동구 중앙로160번길 16-7", 35.14682, 126.91465], ["CGV", "광주충장로", "동구 중앙로 163", 35.14878, 126.91314],
  ["CGV", "광주상무", "서구 시청로 67", 35.15429, 126.85101], ["CGV", "광주용봉", "북구 문화소통로 170", 35.18251, 126.91209],
  ["CGV", "광주첨단", "광산구 임방울대로826번길 29-31", 35.21641, 126.85067], ["CGV", "광주하남", "광산구 용아로400번길 30", 35.17798, 126.80647],
  ["롯데시네마", "광주(백화점)", "동구 독립로 268 롯데백화점", 35.15456, 126.91218], ["롯데시네마", "충장로", "동구 충장로안길 12", 35.14805, 126.91452],
  ["롯데시네마", "수완(아울렛)", "광산구 장신로 98", 35.18981, 126.82013], ["롯데시네마", "광주광산", "광산구 무진대로 272-8", 35.16010, 126.80968],
  ["롯데시네마", "광주첨단", "광산구 첨단중앙로182번길 8", 35.22122, 126.84202],
  ["메가박스", "광주상무", "서구 시청로60번길 21-6", 35.15461, 126.85389], ["메가박스", "광주하남", "광산구 풍영철길로 15", 35.16290, 126.81166],
  ["메가박스", "전대(광주)", "북구 우치로 60", 35.17264, 126.91256], ["메가박스", "첨단", "광산구 앰코로 35", 35.22153, 126.85239],
  ["독립·예술", "광주극장", "동구 충장로46번길 10", 35.14991, 126.91208], ["독립·예술", "광주독립영화관", "동구 제봉로 96", 35.14692, 126.92227]
].map(([b, n, a, lat, lng], i) => ({ id: "cine" + i, lat, lng, grp: "cinema", ic: "🎬", brand: b,
  name: b === "독립·예술" ? n : `${b} ${n}`, label: b === "독립·예술" ? n : `${b === "롯데시네마" ? "롯데시네마" : b} ${n.replace(/^광주(?=[가-힣])/, "")}`,
  cat: b === "독립·예술" ? "독립·예술영화관" : "영화관", t: { "addr:full": "광주 " + a } }));
function cineList() { return CINEMAS.map(c => ({ ...c, t: { ...c.t } })); }
// 지도 자료의 영화관·공연장은 빼고, 그 칸 안에 있는 확인된 영화관만 넣어요
const _vwPoiCell1 = vwPoiCell;
vwPoiCell = async function (bb) {
  const r = await _vwPoiCell1(bb);
  if (!Array.isArray(r)) return r;
  const [x1, y1, x2, y2] = bb.split(",").map(Number);
  return r.filter(p => p.grp !== "cinema").concat(cineList().filter(c => c.lng >= x1 && c.lng < x2 && c.lat >= y1 && c.lat < y2));
};
delete POI_CAT["amenity:cinema"]; delete POI_CAT["amenity:theatre"]; delete POI_CAT["amenity:arts_centre"];
// 극장 아이콘: 브랜드 색 + 지점 이름까지 크게
cineIcon = function (p) {
  if (!p || p.grp !== "cinema") return null;
  const b = CINE_BRANDS.find(([re]) => re.test(p.name || ""));
  const bg = p.brand === "독립·예술" ? "#7a4b1e" : b ? b[2] : "#0e7490";
  const txt = p.label || p.name;
  return L.divIcon({ className: "", iconSize: [170, 28], iconAnchor: [85, 14], popupAnchor: [0, -12], tooltipAnchor: [0, -14],
    html: `<div style="width:max-content;max-width:170px;margin:0 auto;height:24px;padding:0 9px;border-radius:12px;background:${bg};color:#fff;border:2px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,.45);font:800 12.5px/20px -apple-system,'Pretendard','Noto Sans KR',sans-serif;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;letter-spacing:-.3px;">🎬 ${esc(txt)}</div>` });
};

// =====================================================================
// 👆 지도 아무 곳이나 누르면: 그 자리의 건물·가게 이름과 주소를 보여 주고 출발지/도착지로 고를 수 있어요
//    (지도 검색 · 지도·내 위치 지도)
// =====================================================================
function vwAddrJsonp(lat, lng) {
  const k = vworldKey();
  if (!k) return Promise.resolve(null);
  return new Promise(res => {
    const cb = "__vwa" + Math.random().toString(36).slice(2), s = document.createElement("script");
    const done = v => { clearTimeout(tm); try { delete window[cb]; } catch {} s.remove(); res(v); };
    const tm = setTimeout(() => done(null), 8000);
    window[cb] = d => done(d && d.response);
    s.onerror = () => done(null);
    s.src = `https://api.vworld.kr/req/address?service=address&request=getAddress&version=2.0&crs=epsg:4326&point=${lng},${lat}&format=json&type=both&zipcode=false&simple=false&key=${k}&callback=${cb}`;
    document.head.appendChild(s);
  });
}
const tapDist = (a, b) => distM({ LATITUDE: a.lat, LONGITUDE: a.lng }, { LATITUDE: b.lat, LONGITUDE: b.lng });
function tapRow(p, d) {
  const enc = encodeURIComponent(p.name).replace(/'/g, "%27");
  return `<div class="tap-row"><div class="tap-n"><b>${p.ic || "📍"} ${esc(p.name)}</b><small>${esc(p.cat || "")}${d != null ? ` · ${Math.round(d)}m` : ""}</small></div>
    <div class="tap-b"><button type="button" class="s" onclick="poiSetPlan('start', ${p.lat}, ${p.lng}, '${enc}')">출발</button><button type="button" class="e" onclick="poiSetPlan('end', ${p.lat}, ${p.lng}, '${enc}')">도착</button></div></div>`;
}
async function mapTapInfo(m, ll) {
  const pt = { lat: ll.lat, lng: ll.lng };
  const pop = L.popup({ maxWidth: 300, minWidth: 240, autoPanPadding: [20, 20], className: "tap-pop" }).setLatLng(ll)
    .setContent(`<div class="tap"><div class="tap-h">📍 이 자리 찾는 중...</div></div>`).openOn(m);
  // 1) 주소
  const ar = await vwAddrJsonp(pt.lat, pt.lng);
  const res = (ar && ar.status === "OK" && ar.result) || [];
  const road = (res.find(r => r.type === "road") || {}).text || "", parcel = (res.find(r => r.type === "parcel") || {}).text || "";
  const addr = (road || parcel).replace(/^전남광주통합특별시|^광주광역시/, "광주").trim();
  let bld = "";
  if (road) { const it = vwItems(await vwJsonp({ type: "address", category: "road", query: road.replace(/\s*\(.*\)$/, ""), size: 1 }))[0]; bld = (it && it.address && (it.address.bldnm || "")) || ""; }
  // 2) 주변 가게·시설 (이미 받아 둔 칸 + 그 자리 칸)
  const cy = Math.floor(pt.lat / POI_CELL), cx = Math.floor(pt.lng / POI_CELL);
  let near = [];
  try {
    const v = await poiFetchCell(`${cy}:${cx}`);
    if (Array.isArray(v)) poiCache.set(`${cy}:${cx}`, v);
    near = (Array.isArray(v) ? v : []).map(p => ({ p, d: tapDist(pt, p) })).filter(x => x.d <= 60).sort((a, b) => a.d - b.d).slice(0, 4);
  } catch {}
  if (!m.hasLayer(pop)) return;
  const here = { name: bld || addr || "고른 위치", lat: pt.lat, lng: pt.lng, ic: bld ? "🏢" : "📍", cat: bld ? addr : (road && parcel ? parcel.replace(/^전남광주통합특별시|^광주광역시/, "광주") : "") };
  pop.setContent(`<div class="tap">
    <div class="tap-h">${near.length ? "이 근처 건물·가게" : "이 자리"}</div>
    ${near.map(({ p, d }) => tapRow(p, d)).join("")}
    ${tapRow(here, null)}
    <div class="tap-f">「출발」·「도착」을 누르면 길찾기에 바로 넣어져요.</div>
  </div>`);
  setTimeout(() => { try { pop._adjustPan && pop._adjustPan(); } catch {} }, 30);
}
function addMapTap(m) {
  if (!m || m._tapOn) return;
  m._tapOn = true;
  m.on("preclick", () => { m._hadPopup = !!(m._popup && m.hasLayer(m._popup)); });
  m.on("click", e => {
    if (m._photoMode || m._hadPopup) return;
    if (e.originalEvent && e.originalEvent.target && e.originalEvent.target.closest && e.originalEvent.target.closest(".leaflet-control")) return;
    mapTapInfo(m, e.latlng);
  });
}
(() => {
  const st = document.createElement("style");
  st.textContent = `
  .tap-pop .leaflet-popup-content{margin:12px 12px 10px !important;}
  .tap-h{font-size:13px;font-weight:800;color:#5d6876;margin:0 22px 6px 2px;}
  .tap-row{display:flex;align-items:center;gap:8px;padding:8px 2px;border-top:1px solid #f2f4f6;}
  .tap-n{flex:1;min-width:0;} .tap-n b{display:block;font-size:14.5px;font-weight:800;color:#191f28;line-height:1.3;overflow-wrap:anywhere;}
  .tap{max-height:min(46vh,300px);overflow-y:auto;overscroll-behavior:contain;}
  .tap-n small{display:block;font-size:12px;color:#5d6876;margin-top:2px;line-height:1.3;}
  .tap-b{display:flex;gap:5px;flex:0 0 auto;}
  .tap-b button{min-width:50px;min-height:40px;border:none;border-radius:10px;font-size:13.5px;font-weight:800;cursor:pointer;font-family:inherit;}
  .tap-b .s{background:#e6f7ee;color:#0b7a3e;} .tap-b .e{background:#d6303f;color:#fff;}
  .tap-f{font-size:11.5px;color:#5d6876;margin-top:6px;}
  `;
  document.head.appendChild(st);
  // 지도가 만들어지면 붙여요
  const _srch0 = srchEnsureMap;
  srchEnsureMap = function () { const r = _srch0.apply(this, arguments); if (window.srchState && window.srchState.map) addMapTap(window.srchState.map); return r; };
  const _ens0 = ensureMap;
  ensureMap = function () { const r = _ens0.apply(this, arguments); try { if (mapState.map) addMapTap(mapState.map); } catch {} return r; };
  setTimeout(() => { if (window.srchState && window.srchState.map) addMapTap(window.srchState.map); try { if (mapState.map) addMapTap(mapState.map); } catch {} }, 1500);
})();

// =====================================================================
// 📱 지도 글씨·상세 보기 손보기 + 지도 검색에서 바로 출발지·도착지 고르고 길찾기
// =====================================================================
(() => {
  const st = document.createElement("style");
  st.textContent = `
  /* 지도 위 가게 이름: 더 크고 진하게, 흰 바탕 */
  .leaflet-container .leaflet-tooltip.poi-tip{font-size:12.5px !important;font-weight:800 !important;padding:2px 7px !important;color:#191f28 !important;background:#fff !important;
    border:1px solid rgba(0,0,0,.14) !important;border-radius:7px !important;box-shadow:0 1px 4px rgba(0,0,0,.28) !important;letter-spacing:-.3px;white-space:nowrap;}
  /* 상세 보기(분류) 펼침: 지도 폭 전체, 다른 버튼 위로, 큼직한 버튼 */
  .leaflet-container .poi-bar[style*="grid"]{left:6px !important;right:6px !important;width:auto !important;z-index:1100 !important;max-height:calc(100% - 14px);overflow-y:auto !important;
    grid-template-columns:repeat(auto-fill,minmax(112px,1fr)) !important;gap:7px !important;padding:10px !important;}
  .leaflet-container .poi-bar[style*="grid"] button{min-height:52px !important;border-radius:12px !important;}
  .leaflet-container .poi-bar[style*="grid"] button span:last-child{font-size:14px !important;}
  .leaflet-container .poi-bar [data-barg="open"]{min-height:44px !important;font-size:14px !important;}
  /* 지도 아래 가게 목록: 누르기 쉬운 카드 + 출발/도착 버튼 */
  [data-poiid]{padding:10px 10px !important;border-radius:12px !important;font-size:14px !important;display:flex;flex-direction:column;gap:6px;}
  [data-poiid] strong{font-size:15px;}
  .poi-rb{display:grid;grid-template-columns:1fr 1fr;gap:6px;}
  .poi-rb button{min-height:40px;border:none;border-radius:10px;font-size:13.5px;font-weight:800;cursor:pointer;font-family:inherit;}
  .poi-rb .s{background:#e6f7ee;color:#0b7a3e;} .poi-rb .e{background:#d6303f;color:#fff;}
  /* 지도 검색: 출발·도착 막대 */
  #srchPlanNote{display:none !important;}
  #srchRoute{border:1.5px solid var(--border);border-radius:16px;padding:8px 10px;margin-top:10px;background:#fff;}
  .srb-r{display:flex;align-items:center;gap:8px;min-height:40px;}
  .srb-r + .srb-r{border-top:1px solid #f2f4f6;}
  .srb-dot{flex:0 0 12px;height:12px;border-radius:50%;} .srb-dot.s{background:#16a34a;} .srb-dot.e{background:#dc2626;}
  .srb-l{flex:0 0 auto;font-size:13px;font-weight:800;color:#5d6876;}
  .srb-n{flex:1;min-width:0;font-size:14.5px;font-weight:700;color:#191f28;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
  .srb-n.empty{color:#8b95a1;font-weight:600;font-size:13px;white-space:normal;}
  .srb-x{flex:0 0 36px;height:36px;border:none;border-radius:10px;background:#f2f4f6;color:#4e5968;font-size:15px;cursor:pointer;}
  .srb-me{flex:0 0 auto;min-height:36px;border:none;border-radius:10px;background:#e8f3ff;color:#1d64d8;font-size:12.5px;font-weight:800;padding:0 10px;cursor:pointer;font-family:inherit;}
  .srb-btns{display:grid;grid-template-columns:auto 1fr;gap:6px;margin-top:8px;}
  .srb-btns button{min-height:48px;border:none;border-radius:12px;font-size:15px;font-weight:800;cursor:pointer;font-family:inherit;}
  .srb-sw{padding:0 14px;background:#f2f4f6;color:#333d4b;} .srb-go{background:var(--primary);color:#fff;} .srb-go:disabled{background:#eef0f2;color:#56606e;}
  `;
  document.head.appendChild(st);
})();
// 지도 위 이름표가 겹치면 겹친 것은 숨겨요
function poiDeclutter(m) {
  const pane = m.getPane && m.getPane("tooltipPane");
  if (!pane) return;
  const tips = [...pane.querySelectorAll(".leaflet-tooltip")];
  tips.forEach(t => { t.style.visibility = ""; });
  const placed = [];
  tips.forEach(t => {
    const r = t.getBoundingClientRect();
    if (!r.width) return;
    if (placed.some(p => r.left < p.right + 2 && r.right > p.left - 2 && r.top < p.bottom + 1 && r.bottom > p.top - 1)) t.style.visibility = "hidden";
    else placed.push(r);
  });
}
function addDeclutter(m) {
  if (!m || m._declOn) return;
  m._declOn = true;
  let tm = null;
  const run = () => { clearTimeout(tm); tm = setTimeout(() => poiDeclutter(m), 120); };
  m.on("zoomend moveend layeradd tooltipopen", run);
}
const _addMapTap0 = addMapTap;
addMapTap = function (m) { _addMapTap0(m); addDeclutter(m); };
[window.srchState && window.srchState.map, typeof mapState !== "undefined" && mapState.map].forEach(m => { if (m) addDeclutter(m); });

// 지도 검색 화면에서는 출발·도착을 골라도 화면을 옮기지 않고 위 막대에 모아 둬요
function srchRouteBar() {
  const sec = document.getElementById("tab-msearch");
  if (!sec) return;
  let bar = document.getElementById("srchRoute");
  if (!bar) {
    bar = document.createElement("div");
    bar.id = "srchRoute";
    const mapEl = document.getElementById("srchMap");
    mapEl.parentElement.insertBefore(bar, mapEl);
    bar.addEventListener("click", e => {
      const b = e.target.closest("[data-sr]");
      if (!b) return;
      const k = b.dataset.sr;
      if (k === "go") { srchGoPlan(); return; }
      if (k === "swap") { if (typeof planSwap === "function") planSwap(); srchRouteBar(); return; }
      if (k === "me") {
        if (!navigator.geolocation) return;
        b.textContent = "찾는 중...";
        navigator.geolocation.getCurrentPosition(p => { planEnsureMap(); planSetPoint("start", { lat: p.coords.latitude, lng: p.coords.longitude }, "내 위치"); srchRouteBar(); },
          () => { b.textContent = "위치 권한 필요"; }, { enableHighAccuracy: true, timeout: 12000, maximumAge: 30000 });
        return;
      }
      if (k === "xs" || k === "xe") {
        const w = k === "xs" ? "start" : "end", mk = w === "start" ? "mStart" : "mEnd";
        planState[w] = null;
        const inp = document.getElementById(w === "start" ? "planStartText" : "planEndText"); if (inp) inp.value = "";
        if (planState[mk] && planState.map) { planState.map.removeLayer(planState[mk]); planState[mk] = null; }
        srchRouteBar();
      }
    });
  }
  const s = planState.start, en = planState.end;
  const row = (w, p) => `<div class="srb-r"><span class="srb-dot ${w === "start" ? "s" : "e"}"></span><span class="srb-l">${w === "start" ? "출발" : "도착"}</span>
    ${p ? `<span class="srb-n">${esc(p.name || "고른 곳")}</span><button type="button" class="srb-x" data-sr="${w === "start" ? "xs" : "xe"}" title="지우기">✕</button>`
        : `<span class="srb-n empty">지도에서 장소를 누르거나 검색해서 「${w === "start" ? "출발" : "도착"}」을 누르세요</span>${w === "start" ? `<button type="button" class="srb-me" data-sr="me">📍 내 위치</button>` : ""}`}</div>`;
  bar.innerHTML = row("start", s) + row("end", en) +
    `<div class="srb-btns"><button type="button" class="srb-sw" data-sr="swap" title="출발·도착 바꾸기">⇅</button>
     <button type="button" class="srb-go" data-sr="go" ${s && en ? "" : "disabled"}>🧭 ${s && en ? "길찾기 (경로 보기)" : "출발·도착을 고르면 길찾기"}</button></div>`;
}
const _poiSetPlan0 = poiSetPlan;
poiSetPlan = function (which, lat, lng, encName) {
  const act = document.querySelector(".tab-btn.active");
  if (!act || act.dataset.tab !== "tab-msearch") return _poiSetPlan0.apply(this, arguments);
  const name = decodeURIComponent(encName || "");
  try { window.srchState.map.closePopup(); } catch {}
  planEnsureMap();
  planSetPoint(which, { lat: Number(lat), lng: Number(lng) }, name);
  srchRouteBar();
  const bar = document.getElementById("srchRoute");
  if (bar) { bar.style.boxShadow = "0 0 0 3px rgba(32,104,227,.35)"; setTimeout(() => { bar.style.boxShadow = ""; }, 900); }
};
(() => {
  const b = document.querySelector('.tab-btn[data-tab="tab-msearch"]');
  if (b) b.addEventListener("click", () => setTimeout(srchRouteBar, 50));
  const box = document.getElementById("srchMapSearch");
  if (box) box.addEventListener("click", e => { if (e.target.closest("[data-pt]")) setTimeout(srchRouteBar, 80); }, true);
  if (document.querySelector('.tab-btn.active[data-tab="tab-msearch"]')) setTimeout(srchRouteBar, 50);
})();

// 📱 지도 오른쪽 버튼(휴대폰은 길게 누르기) 창: 큼직한 버튼 카드로 깔끔하게
function mapPhotoPopup(m, ll) {
  const { lat, lng } = ll;
  const html = `<div class="mpp">
    <div class="mpp-h">📍 이 위치</div>
    <div class="mpp-addr">주소 찾는 중...</div>
    <div class="mpp-g">
      <a class="mpp-b" href="${roadviewUrl(lat, lng)}" target="_blank" rel="noopener"><span>📷</span>카카오 로드뷰</a>
      <a class="mpp-b" href="${streetviewUrl(lat, lng)}" target="_blank" rel="noopener"><span>🌐</span>구글 거리뷰</a>
      <button type="button" class="mpp-b" data-sat="1"><span>🛰</span>위성 사진</button>
      <button type="button" class="mpp-b" data-3d="1"><span>🏙</span>3D 지도</button>
    </div>
    <div class="mpp-r"><button type="button" class="mpp-s" data-pp="start">🟢 출발지로</button><button type="button" class="mpp-e" data-pp="end">🔴 도착지로</button></div>
    <div class="mpp-f">거리 사진은 새 창에서 열려요. 큰길 위를 고르면 사진이 있을 확률이 높아요.</div>
  </div>`;
  const pop = L.popup({ maxWidth: 300, minWidth: 250, autoPanPadding: [16, 16], className: "mpp-pop" }).setLatLng(ll).setContent(html).openOn(m);
  let name = "";
  setTimeout(() => {
    const el = pop.getElement();
    if (!el) return;
    el.querySelector("[data-sat]").onclick = () => { if (!mapSwitchBase(m, "🛰 위성 + 이름")) mapSwitchBase(m, "🛰 위성 사진"); m.closePopup(); m.setView(ll, Math.max(m.getZoom(), 19)); };
    el.querySelector("[data-3d]").onclick = () => vwOpen3D(lat, lng);
    el.querySelectorAll("[data-pp]").forEach(b => b.onclick = () => { m.closePopup(); poiSetPlan(b.dataset.pp, lat, lng, encodeURIComponent(name || "지도에서 고른 곳")); });
    const ad = el.querySelector(".mpp-addr");
    if (typeof vwAddrJsonp === "function" && vworldKey()) {
      vwAddrJsonp(lat, lng).then(r => {
        const res = (r && r.status === "OK" && r.result) || [];
        const road = (res.find(x => x.type === "road") || {}).text || "", parcel = (res.find(x => x.type === "parcel") || {}).text || "";
        const t = s => s.replace(/^전남광주통합특별시|^광주광역시/, "광주").trim();
        name = t(road || parcel);
        ad.innerHTML = name ? `<b>${esc(t(road || parcel))}</b>${road && parcel ? `<small>${esc(t(parcel))}</small>` : ""}` : "주소가 없는 곳이에요";
      });
    } else ad.textContent = "";
  }, 0);
}
(() => {
  const st = document.createElement("style");
  st.textContent = `
  .mpp-pop .leaflet-popup-content{margin:12px 12px 10px !important;}
  .mpp-pop .leaflet-popup-content-wrapper{border-radius:18px !important;}
  .mpp-h{font-size:13px;font-weight:800;color:#5d6876;margin-right:24px;}
  .mpp-addr{margin:3px 0 10px;font-size:14.5px;color:#191f28;line-height:1.35;} .mpp-addr b{display:block;font-weight:800;} .mpp-addr small{display:block;font-size:12px;color:#5d6876;margin-top:2px;}
  .mpp-g{display:grid;grid-template-columns:1fr 1fr;gap:6px;}
  .mpp-b{min-height:50px;display:flex;align-items:center;justify-content:center;gap:6px;border:1px solid #e5e8eb;border-radius:12px;background:#fff;font-size:14px;font-weight:800;color:#191f28 !important;text-decoration:none !important;cursor:pointer;font-family:inherit;padding:0 6px;}
  .mpp-b span{font-size:18px;} .mpp-b:active{background:#f2f4f6;}
  .mpp-r{display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-top:6px;}
  .mpp-r button{min-height:48px;border:none;border-radius:12px;font-size:14.5px;font-weight:800;cursor:pointer;font-family:inherit;}
  .mpp-s{background:#e6f7ee;color:#0b7a3e;} .mpp-e{background:#d6303f;color:#fff;}
  .mpp-f{font-size:11.5px;color:#5d6876;margin-top:8px;line-height:1.4;}
  `;
  document.head.appendChild(st);
})();
(() => {
  const st = document.createElement("style");
  st.textContent = `@media (max-width:640px){
  .leaflet-container:has(.leaflet-popup) .mt-bar,
  .leaflet-container:has(.leaflet-popup) .poi-bar,
  .leaflet-container:has(.leaflet-popup) .leaflet-control-layers{visibility:hidden !important;}}`;
  document.head.appendChild(st);
})();

// =====================================================================
// 🖥 넓은 화면(PC·태블릿 가로)에서는 네이버 지도처럼: 왼쪽은 검색·목록, 오른쪽은 지도 꽉 차게
//    (휴대폰처럼 좁은 화면은 지금처럼 위아래로 보여요)
// =====================================================================
const SPLIT = { min: 1000, left: 440, el: null, busy: false };
function splitPickMap(panel) {
  const known = ["map", "srchMap", "foodMap", "citsMap", "gasMap", "planMap", "xferMap", "medMap"];
  const els = [...panel.querySelectorAll(".leaflet-container")].filter(el => !el.closest("#navUi") && getComputedStyle(el).display !== "none" && el.offsetParent !== null);
  return els.find(el => known.includes(el.id)) || els.sort((a, b) => b.offsetHeight - a.offsetHeight)[0] || null;
}
function splitPlace() {
  if (!SPLIT.el) return;
  const hd = document.querySelector("header"), top = Math.max(0, hd ? hd.getBoundingClientRect().bottom : 0);
  document.documentElement.style.setProperty("--split-top", top + "px");
}
function splitApply() {
  if (SPLIT.busy) return;
  const panel = document.querySelector(".tab-panel:not(.hidden)");
  const wide = window.innerWidth >= SPLIT.min && !document.body.classList.contains("map-full-body") && !document.body.classList.contains("nav-open");
  const next = wide && panel ? splitPickMap(panel) : null;
  if (next === SPLIT.el && (!next || next.classList.contains("split-map"))) { splitPlace(); return; }
  if (SPLIT.el) SPLIT.el.classList.remove("split-map");
  SPLIT.el = next;
  document.body.classList.toggle("split-on", !!next);
  if (next) { next.classList.add("split-map"); splitPlace(); }
  SPLIT.busy = true;
  setTimeout(() => { window.dispatchEvent(new Event("resize")); SPLIT.busy = false; }, 30);
}
(() => {
  const st = document.createElement("style");
  st.textContent = `
  body.split-on main.container{max-width:none !important;width:${SPLIT.left}px !important;margin-left:0 !important;margin-right:0 !important;padding-left:16px !important;padding-right:12px !important;box-sizing:border-box;}
  body.split-on main.container .card{max-width:100%;}
  .leaflet-container.split-map:not(.map-full){position:fixed !important;top:var(--split-top,0px) !important;left:${SPLIT.left}px !important;right:0 !important;bottom:0 !important;
    width:auto !important;height:auto !important;min-height:0 !important;max-height:none !important;margin:0 !important;border-radius:0 !important;border:0 !important;border-left:1px solid #e5e8eb !important;z-index:20;}
  body.split-on .leaflet-container.split-map [title="지도 크게/작게"]{display:none !important;}
  `;
  document.head.appendChild(st);
  let raf = 0;
  window.addEventListener("scroll", () => { if (!SPLIT.el || raf) return; raf = requestAnimationFrame(() => { raf = 0; splitPlace(); }); }, { passive: true });
  window.addEventListener("resize", () => { if (!SPLIT.busy) setTimeout(splitApply, 60); });
  document.addEventListener("click", () => setTimeout(splitApply, 250), true);
  setTimeout(splitApply, 800);
  setInterval(() => { if (window.innerWidth >= SPLIT.min) splitApply(); }, 1500);
})();

// 🚌 버스 노선 화면(버스 위치): 네이버 지도처럼 노선 정보 + 세로 선 정류장 목록, 넓은 화면에서는 지도가 바로 오른쪽에
(() => {
  const st = document.createElement("style");
  st.textContent = `
  .tg-head{padding:4px 2px 12px;border-bottom:1px solid #eef0f2;}
  .tg-title{display:flex;align-items:center;gap:8px;} .tg-title b{font-size:26px;font-weight:900;letter-spacing:-.5px;color:#191f28;}
  .tg-ic{width:30px;height:30px;border-radius:8px;display:inline-flex;align-items:center;justify-content:center;font-size:16px;}
  .tg-kind{font-size:13px;font-weight:800;}
  .tg-info{display:grid;grid-template-columns:auto 1fr;gap:6px 14px;margin:12px 0 0;font-size:14px;}
  .tg-info dt{color:#5d6876;font-weight:600;} .tg-info dd{margin:0;color:#191f28;font-weight:600;}
  .tg-live{display:flex;align-items:center;justify-content:flex-end;gap:4px;font-size:13px;color:#333d4b;padding:10px 2px;border-bottom:1px solid #eef0f2;}
  .tg-live strong{color:#d6303f;}
  #tagoDirTabs{display:flex;gap:6px;margin:12px 0 4px !important;border:none !important;background:none !important;}
  #tagoDirTabs .nv-tab{flex:1;min-height:40px;border-radius:20px !important;font-size:14px;font-weight:800;}
  #tagoStopList .tg-stop{position:relative;padding:12px 8px 12px 48px;border-bottom:1px solid #f2f4f6;align-items:center;}
  #tagoStopList .tg-stop::before{content:"";position:absolute;left:22px;top:0;bottom:0;width:4px;background:var(--lc,#2068e3);opacity:.9;}
  #tagoStopList .tg-stop.first::before{top:50%;} #tagoStopList .tg-stop.last::before{bottom:50%;}
  #tagoStopList .tg-node{position:absolute;left:13px;top:50%;transform:translateY(-50%);width:22px;height:22px;border-radius:50%;background:#fff;border:2.5px solid var(--lc,#2068e3);box-sizing:border-box;
    display:flex;align-items:center;justify-content:center;font-size:12px;z-index:1;}
  #tagoStopList .tg-node:not(.bus)::after{content:"";width:6px;height:6px;border-right:2px solid var(--lc,#2068e3);border-bottom:2px solid var(--lc,#2068e3);transform:translateY(-2px) rotate(45deg);}
  #tagoStopList .tg-node.bus{width:28px;height:28px;left:10px;background:#d6303f;border-color:#fff;box-shadow:0 1px 4px rgba(0,0,0,.35);font-size:14px;}
  #tagoStopList .tg-name{font-size:16px;font-weight:700;color:#191f28;}
  #tagoStopList .tg-ars{font-size:13px;color:#5d6876;margin-top:2px;}
  #tagoStopList .tg-bus{display:inline-block;margin-top:5px;font-size:12.5px;font-weight:800;color:#fff;background:#d6303f;border-radius:6px;padding:2px 8px;}
  #tagoStopList .tg-tag{background:#e8f3ff;color:#1d64d8;border-radius:6px;font-size:11.5px;padding:1px 6px;}
  #tagoStopList .tg-more{font-size:12.5px;color:#5d6876;}
  `;
  document.head.appendChild(st);
  // 넓은 화면에서는 노선을 열자마자 지도를 오른쪽에 바로 보여 줘요
  const _tbf0 = tagoBisFallback;
  tagoBisFallback = async function () {
    const r = await _tbf0.apply(this, arguments);
    try { if (window.innerWidth >= SPLIT.min && tagoMapState.stops && tagoMapState.stops.length) tagoToggleMap(true); } catch {}
    return r;
  };
})();

// 🚌 노선 경로를 실제 도로를 따라 그려요 (정류장끼리 직선 연결 → 도로 경로) + 넓은 화면 지도 고정 오류 수정
const TAGO_ROAD = new Map();
async function tagoRoadPath(lid, a, b, pts) {
  const key = `${lid}:${a}:${b}`;
  if (TAGO_ROAD.has(key)) return TAGO_ROAD.get(key);
  const p = (async () => {
    const seg = pts.slice(a, b + 1);
    const out = [];
    for (let i = 0; i < seg.length - 1; i += 79) {
      const part = seg.slice(i, Math.min(seg.length, i + 80));
      if (part.length < 2) break;
      const c = part.map(q => `${q[1].toFixed(6)},${q[0].toFixed(6)}`).join(";");
      const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 15000);
      try {
        const r = await fetch(`https://routing.openstreetmap.de/routed-car/route/v1/driving/${c}?overview=full&geometries=geojson&continue_straight=true&approaches=${part.map(() => "curb").join(";")}`, { signal: ctl.signal });
        const j = await r.json();
        if (j.code !== "Ok" || !j.routes || !j.routes[0]) throw new Error(j.message || "경로 없음");
        const g = j.routes[0].geometry.coordinates.map(([x, y]) => [y, x]);
        out.push(...(out.length ? g.slice(1) : g));
      } finally { clearTimeout(t); }
    }
    return out;
  })();
  TAGO_ROAD.set(key, p);
  p.catch(() => TAGO_ROAD.delete(key));
  return p;
}
// 선을 따라 일정 간격(m)마다 방향 화살표
function tagoArrows(lay, path, color, every) {
  const R = 6371000, rad = Math.PI / 180;
  const dist = (p, q) => { const x = (q[1] - p[1]) * rad * Math.cos((p[0] + q[0]) / 2 * rad), y = (q[0] - p[0]) * rad; return Math.sqrt(x * x + y * y) * R; };
  let acc = every / 2;
  for (let i = 1; i < path.length; i++) {
    const p = path[i - 1], q = path[i], d = dist(p, q);
    if (d <= 0) continue;
    let left = d;
    while (acc <= left) {
      const f = 1 - (left - acc) / d;
      const pos = [p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f];
      const deg = tagoBearing(p, q);
      L.marker(pos, { interactive: false, zIndexOffset: 200, icon: L.divIcon({ className: "", iconSize: [14, 14], iconAnchor: [7, 7],
        html: `<div style="width:14px;height:14px;display:flex;align-items:center;justify-content:center;transform:rotate(${deg - 90}deg);color:#fff;font-size:11px;font-weight:900;line-height:1;text-shadow:0 0 2px ${color};">➤</div>` }) }).addTo(lay);
      left -= acc; acc = every;
    }
    acc -= left;
  }
}
function tagoFit() {
  const m = tagoMapState.map, b = tagoMapState.bounds;
  if (!m || !b || !b.length || tagoMapState.userView) return;
  m.invalidateSize();
  m.fitBounds(b, { padding: [30, 30] });
}
function tagoDrawRoute(line, stops) {
  const el = document.getElementById("tagoMap");
  if (!el || !window.L) return;
  if (tagoMapState.map) { try { tagoMapState.map.remove(); } catch {} tagoMapState.map = null; }
  const m = L.map(el).setView([35.1595, 126.8526], 12);
  addBaseLayers(m);
  L.control.scale({ imperial: false, position: "bottomleft" }).addTo(m);
  tagoMapState.map = m; tagoMapState.line = line; tagoMapState.stops = stops;
  addLocateButton(m, "tago");
  const routeLay = L.layerGroup().addTo(m);
  const lay = L.layerGroup().addTo(m);
  const pts = stops.map(s => stopLatLng(s));
  const turn = tagoSplit(stops);
  const parts = turn < stops.length - 1 ? [[0, turn], [turn, stops.length - 1]] : [[0, stops.length - 1]];
  const all = [];
  const sel = tagoMapState.dir;
  const lid = String(line && line.LINE_ID);
  const draw = (path, d, a, b, road) => {
    const c = TAGO_DIR_COLOR[d];
    L.polyline(path, { color: "#fff", weight: road ? 11 : 9, opacity: 0.95, lineJoin: "round" }).addTo(routeLay);
    L.polyline(path, { color: c, weight: road ? 7 : 5, opacity: road ? 0.95 : 0.55, dashArray: road ? null : "6 8", lineJoin: "round" }).addTo(routeLay)
      .bindTooltip(`${esc(stops[b].BUSSTOP_NAME)} 방면`, { sticky: true });
    if (road) tagoArrows(routeLay, path, c, 450);
  };
  const jobs = [];
  parts.forEach(([a, b], d) => {
    if (sel !== "all" && sel !== d) return;
    const path = pts.slice(a, b + 1).filter(Boolean);
    if (path.length < 2) return;
    all.push(...path);
    jobs.push({ a, b, d, path });
  });
  // 먼저 정류장끼리 점선으로 보여 주고, 도로 경로를 받으면 실제 길을 따라 다시 그려요
  jobs.forEach(j => draw(j.path, j.d, j.a, j.b, false));
  Promise.all(jobs.map(j => tagoRoadPath(lid, j.a, j.b, pts).then(g => ({ j, g })).catch(() => ({ j, g: null })))).then(res => {
    if (tagoMapState.map !== m) return;
    if (!res.some(r => r.g && r.g.length > 1)) return;
    routeLay.clearLayers();
    res.forEach(({ j, g }) => draw(g && g.length > 1 ? g : j.path, j.d, j.a, j.b, !!(g && g.length > 1)));
  });
  stops.forEach((s, k) => {
    const p = pts[k];
    if (!p) return;
    if (sel !== "all" && turn < stops.length - 1 && (sel === 0 ? k > turn : k < turn)) return;
    const key = k === 0 || k === turn || k === stops.length - 1;
    const c = k <= turn ? TAGO_DIR_COLOR[0] : TAGO_DIR_COLOR[1];
    const mk = L.marker(p, { icon: busSignIcon(key ? "#111827" : c, key), zIndexOffset: key ? 300 : 0 }).addTo(lay);
    mk.bindTooltip(`${k + 1}. ${esc(s.BUSSTOP_NAME)}${k === 0 ? " (기점)" : k === turn && turn < stops.length - 1 ? (sel === "all" ? " (회차)" : sel === 0 ? " (종점)" : " (기점)") : k === stops.length - 1 ? " (종점)" : ""}`, { direction: "top", offset: [0, -14] });
    mk.bindPopup(() => stopPopupHtml(state.stationById.get(String(s.BUSSTOP_ID)) || s));
    mk.on("popupopen", () => fillPopupArrivals(s.BUSSTOP_ID));
  });
  tagoMapState.busLayer = L.layerGroup().addTo(m);
  tagoMapState.bounds = all; tagoMapState.userView = false;
  if (all.length) m.fitBounds(all, { padding: [30, 30] });
  setTimeout(tagoFit, 120);
  setTimeout(tagoFit, 700);
}
// 넓은 화면: 오른쪽에 고정된 지도(position:fixed)를 '안 보임'으로 잘못 판단해 켜졌다 꺼졌다 하던 문제 수정
function splitPickMap(panel) {
  const known = ["map", "srchMap", "foodMap", "citsMap", "gasMap", "planMap", "xferMap", "medMap", "tagoMap"];
  const els = [...panel.querySelectorAll(".leaflet-container")].filter(el => !el.closest("#navUi") && !el.closest(".hidden")
    && getComputedStyle(el).display !== "none" && (el.classList.contains("split-map") || el.offsetParent !== null));
  return els.find(el => known.includes(el.id)) || els.sort((a, b) => b.offsetHeight - a.offsetHeight)[0] || null;
}
function splitApply() {
  if (SPLIT.busy) return;
  const panel = document.querySelector(".tab-panel:not(.hidden)");
  const wide = window.innerWidth >= SPLIT.min && !document.body.classList.contains("map-full-body") && !document.body.classList.contains("nav-open");
  const next = wide && panel ? splitPickMap(panel) : null;
  if (next === SPLIT.el && (!next || next.classList.contains("split-map"))) { splitPlace(); return; }
  if (SPLIT.el) SPLIT.el.classList.remove("split-map");
  SPLIT.el = next;
  document.body.classList.toggle("split-on", !!next);
  if (next) { next.classList.add("split-map"); splitPlace(); }
  SPLIT.busy = true;
  setTimeout(() => {
    window.dispatchEvent(new Event("resize")); SPLIT.busy = false;
    if (next && next.id === "tagoMap") setTimeout(tagoFit, 80);
  }, 30);
}
// 정류장·버스를 눌러 지도를 옮긴 뒤에는 자동으로 전체 노선으로 되돌리지 않아요
(() => {
  const f0 = tagoFocusStop, b0 = tagoFocusBus;
  tagoFocusStop = function () { const r = f0.apply(this, arguments); tagoMapState.userView = true; return r; };
  tagoFocusBus = function () { const r = b0.apply(this, arguments); tagoMapState.userView = true; return r; };
})();

// 🚌 버스·정류장 검색에서 번호를 고르면 그 자리에서 왼쪽 노선(방면 탭)·오른쪽 지도로 보여 줘요 (네이버 지도처럼)
const TAGO_HOME = { parent: null, next: null };
function tagoMoveTo(box) {
  const r = document.getElementById("tagoResult");
  if (!r || !box || r.parentElement === box) return r;
  if (!TAGO_HOME.parent) { TAGO_HOME.parent = r.parentElement; TAGO_HOME.next = r.nextSibling; }
  box.innerHTML = "";
  box.appendChild(r);
  return r;
}
function tagoMoveHome() {
  const r = document.getElementById("tagoResult");
  if (!r || !TAGO_HOME.parent || r.parentElement === TAGO_HOME.parent) return;
  clearInterval(tagoMapState.timer);
  if (tagoMapState.map) { try { tagoMapState.map.remove(); } catch {} tagoMapState.map = null; }
  r.innerHTML = "";
  TAGO_HOME.parent.insertBefore(r, TAGO_HOME.next && TAGO_HOME.next.parentElement === TAGO_HOME.parent ? TAGO_HOME.next : null);
}
async function easyOpenLine(lid, silent) {
  lid = String(lid);
  const line = state.lines.find(l => String(l.LINE_ID) === lid);
  if (!line) return;
  if (silent && easyState.view === "line" && easyState.id === lid) { tagoRefreshBuses(); return; }
  stopEasyTimer();
  easyState.view = "line"; easyState.id = lid;
  const mb = $("easyMapBtn"); if (mb) mb.style.display = "none";
  easyShowDetail();
  const box = $("easyDetail");
  tagoMoveTo(box);
  const saved = state.lines;
  state.lines = [line, ...saved.filter(l => l !== line)];
  try { await tagoBisFallback(line.LINE_NAME); } finally { state.lines = saved; }
}
(() => {
  const st = document.createElement("style");
  st.textContent = `#easyDetail #tagoResult{margin-top:0 !important;}
  #easyDetail #tagoResult > details{display:none;}`;
  document.head.appendChild(st);
  const s0 = easyOpenStop, b0 = easyBack, r0 = easyRefresh;
  easyOpenStop = function () {
    if (easyState.view === "line") { clearInterval(tagoMapState.timer); tagoMoveHome(); }
    const mb = $("easyMapBtn"); if (mb) mb.style.display = "";
    return s0.apply(this, arguments);
  };
  easyBack = function () {
    if (easyState.view === "line") { clearInterval(tagoMapState.timer); tagoMoveHome(); easyState.view = ""; }
    return b0.apply(this, arguments);
  };
  easyRefresh = function (silent) {
    if (easyState.view === "line") { tagoRefreshBuses(); return; }
    return r0.apply(this, arguments);
  };
  // 「버스 위치」 탭으로 가면 노선 화면을 원래 자리로 돌려놓아요
  document.addEventListener("click", e => {
    const t = e.target.closest && e.target.closest('[data-tab="tab-tago"]');
    if (t) { tagoMoveHome(); if (easyState.view === "line") easyState.view = ""; }
  }, true);
  // 노선 자세히 > 지도에서 보기도 같은 화면으로
  openCurrentLineOnMap = function () {
    if (!state.currentLine) return;
    showTab("tab-easy");
    easyOpenLine(state.currentLine.LINE_ID);
  };
})();
// 실시간 버스 새로고침: 노선 화면이 보이는 곳(버스 위치 탭 또는 검색 화면)이면 갱신
async function tagoRefreshBuses() {
  const line = tagoMapState.line;
  const res = document.getElementById("tagoResult");
  if (!line || !document.getElementById("tagoStopList") || !res) return;
  const panel = res.closest(".tab-panel");
  if ((panel && panel.classList.contains("hidden")) || res.closest(".hidden")) return;
  try {
    const buses = bisList(await callBis("busLocationInfo", { LINE_ID: line.LINE_ID }), "BUSLOCATION_LIST").sort((a, b) => Number(a.SEQ) - Number(b.SEQ));
    if (tagoMapState.line !== line) return;
    tagoMapState.last = buses;
    if (tagoMapState.map) tagoDrawBuses(buses);
    tagoRenderList();
    const c = document.getElementById("tagoCount"), t = document.getElementById("tagoTime");
    if (c) c.innerHTML = buses.length ? `지금 <strong>${buses.length}대</strong>가 운행 중이에요.` : "지금 운행 중인 버스가 없어요.";
    if (t) t.textContent = ` · ${new Date().toLocaleTimeString("ko-KR")} 기준 (광주 BIS)`;
  } catch {}
}

// 🚌 노선 경로 정확도 개선: 버스 전용 경로 계산(Valhalla, 버스 기준)으로 정류장 순서를 따라 도로에 맞춰 그려요
//    - 정류장이 옆 고가·순환도로에 잘못 붙어 크게 돌아가던 구간을 없애요
//    - 이상한 구간(정류장 사이 거리에 비해 너무 멀리 도는 곳)은 그 구간만 다시 계산해요
const TAGO_ROAD2 = new Map();
const TAGO_ROAD_LS = "gjbis_road_v3";
const VH_URL = "https://valhalla1.openstreetmap.de";
function tagoHv(p, q) { const R = 6371000, r = Math.PI / 180, x = (q[1] - p[1]) * r * Math.cos((p[0] + q[0]) / 2 * r), y = (q[0] - p[0]) * r; return Math.hypot(x, y) * R; }
function vhDecode(s) { let i = 0, la = 0, lo = 0; const o = []; while (i < s.length) { let b, sh = 0, r = 0; do { b = s.charCodeAt(i++) - 63; r |= (b & 31) << sh; sh += 5; } while (b >= 32); la += r & 1 ? ~(r >> 1) : r >> 1; sh = 0; r = 0; do { b = s.charCodeAt(i++) - 63; r |= (b & 31) << sh; sh += 5; } while (b >= 32); lo += r & 1 ? ~(r >> 1) : r >> 1; o.push([la / 1e6, lo / 1e6]); } return o; }
let vhLast = 0;
async function vhPost(path, body) {
  // 공개 서버에 부담을 주지 않게 요청 사이 간격을 둬요
  const wait = Math.max(0, vhLast + 700 - Date.now()); vhLast = Date.now() + wait;
  if (wait) await new Promise(r => setTimeout(r, wait));
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 25000);
  try {
    const r = await fetch(`${VH_URL}/${path}`, { method: "POST", body: JSON.stringify(body), signal: ctl.signal });
    const j = await r.json();
    if (!j.trip) throw new Error((j && j.error) || "경로 없음");
    return j.trip;
  } finally { clearTimeout(t); }
}
async function vhTrace(pts) {
  const trip = await vhPost("trace_route", { shape: pts.map(p => ({ lat: p[0], lon: p[1] })), costing: "bus", shape_match: "map_snap", directions_type: "none",
    trace_options: { search_radius: 35, breakage_distance: 3000 } });
  const g = [];
  trip.legs.forEach(l => vhDecode(l.shape).forEach(p => { const z = g[g.length - 1]; if (!z || z[0] !== p[0] || z[1] !== p[1]) g.push(p); }));
  const locs = trip.locations || [];
  const end = locs.length ? Math.max(...locs.map(x => Number(x.original_index) || 0)) : pts.length - 1;
  return { g, end };
}
async function vhRoute(p, q) {
  const trip = await vhPost("route", { locations: [{ lat: p[0], lon: p[1], radius: 30 }, { lat: q[0], lon: q[1], radius: 30 }], costing: "bus", directions_type: "none" });
  return { d: trip.summary.length * 1000, g: vhDecode(trip.legs[0].shape) };
}
// 경로 위에서 각 정류장과 가장 가까운 지점(앞으로만 찾음)
function tagoStopIdx(stops, g) {
  let j = 0; const idx = [], off = [];
  stops.forEach(p => {
    let best = 1e12, bi = j;
    for (let i = j; i < g.length; i++) { const d = tagoHv(p, g[i]); if (d < best) { best = d; bi = i; } if (d > best + 4000) break; }
    idx.push(bi); off.push(best); j = bi;
  });
  return { idx, off };
}
function tagoRoadLoad() { try { return JSON.parse(localStorage.getItem(TAGO_ROAD_LS) || "{}"); } catch { return {}; } }
function tagoRoadSave(key, path) {
  try {
    const all = tagoRoadLoad();
    all[key] = { t: Date.now(), p: path.map(([a, b]) => [+a.toFixed(5), +b.toFixed(5)]) };
    Object.keys(all).sort((a, b) => all[b].t - all[a].t).slice(20).forEach(k => delete all[k]);
    localStorage.setItem(TAGO_ROAD_LS, JSON.stringify(all));
  } catch {}
}
async function tagoRoadPath(lid, a, b, pts) {
  const ok = pts.slice(a, b + 1).filter(Boolean);
  if (ok.length < 2) return ok;
  const key = `${lid}:${a}:${b}:${ok.length}:${ok[0].join(",")}:${ok[ok.length - 1].join(",")}`;
  if (TAGO_ROAD2.has(key)) return TAGO_ROAD2.get(key);
  const cached = tagoRoadLoad()[key];
  if (cached && Date.now() - cached.t < 14 * 864e5 && cached.p && cached.p.length > 1) { const pr = Promise.resolve(cached.p); TAGO_ROAD2.set(key, pr); return pr; }
  const p = (async () => {
    // 1) 정류장 순서대로 도로에 맞추기 (중간에 끊기면 끊긴 곳부터 이어서)
    let g = [], start = 0, guard = 0;
    while (start < ok.length - 1 && guard++ < 12) {
      let r = null;
      try { r = await vhTrace(ok.slice(start)); } catch {}
      if (r && r.g.length > 1 && r.end > 0) {
        g.push(...(g.length ? r.g.slice(1) : r.g));
        start += r.end;
      } else {
        let leg; try { leg = await vhRoute(ok[start], ok[start + 1]); } catch { leg = { g: [ok[start], ok[start + 1]] }; }
        g.push(...(g.length ? leg.g.slice(1) : leg.g));
        start += 1;
      }
    }
    // 2) 구간 점검: 정류장에서 너무 멀거나(60m+) 정류장 사이를 크게 돌아가면 그 구간만 다시 계산
    const { idx, off } = tagoStopIdx(ok, g);
    const cum = [0]; for (let i = 1; i < g.length; i++) cum.push(cum[i - 1] + tagoHv(g[i - 1], g[i]));
    const out = [];
    const push = arr => arr.forEach(pt => { const z = out[out.length - 1]; if (!z || z[0] !== pt[0] || z[1] !== pt[1]) out.push(pt); });
    for (let k = 0; k < ok.length - 1; k++) {
      const s = tagoHv(ok[k], ok[k + 1]);
      const d = cum[idx[k + 1]] - cum[idx[k]];
      const bad = off[k] > 60 || off[k + 1] > 60 || idx[k + 1] < idx[k] || d > Math.max(1.6 * s, s + 300);
      if (!bad) { push(g.slice(idx[k], idx[k + 1] + 1)); continue; }
      let alt = null;
      try { alt = await vhRoute(ok[k], ok[k + 1]); } catch {}
      if (alt && alt.g.length > 1 && (alt.d < Math.max(d, 1) || off[k] > 60 || off[k + 1] > 60) && alt.d < Math.max(3 * s, s + 1500)) push(alt.g);
      else if (off[k] <= 60 && off[k + 1] <= 60 && d < Math.max(3 * s, s + 1500)) push(g.slice(idx[k], idx[k + 1] + 1));
      else push([ok[k], ok[k + 1]]);
    }
    if (out.length > 1) tagoRoadSave(key, out);
    return out;
  })();
  TAGO_ROAD2.set(key, p);
  p.catch(() => TAGO_ROAD2.delete(key));
  return p;
}
// 「양방향 함께」 탭은 없애요 (방면별로만 보기)
(() => {
  const st = document.createElement("style");
  st.textContent = `#tagoDirTabs [data-d="all"]{display:none !important;}`;
  document.head.appendChild(st);
  const s0 = tagoSetDir;
  tagoSetDir = function (d) { return s0.call(this, d === "all" ? 0 : d); };
})();
// 🚌 광주 버스정보시스템(BIS) 공식 노선 경로를 우선 사용해요 (lineshape.json: BIS 노선 링크 좌표를 줄여 담은 파일)
let LSHAPE = null;
function lshapeLoad() {
  if (!LSHAPE) LSHAPE = fetch(`lineshape.json?t=${Math.floor(Date.now() / 864e5)}`).then(r => r.ok ? r.json() : null).catch(() => null);
  return LSHAPE;
}
function lshapeDecode(s) { let i = 0, la = 0, lo = 0; const o = []; while (i < s.length) { let b, sh = 0, r = 0; do { b = s.charCodeAt(i++) - 63; r |= (b & 31) << sh; sh += 5; } while (b >= 32); la += r & 1 ? ~(r >> 1) : r >> 1; sh = 0; r = 0; do { b = s.charCodeAt(i++) - 63; r |= (b & 31) << sh; sh += 5; } while (b >= 32); lo += r & 1 ? ~(r >> 1) : r >> 1; o.push([la / 1e5, lo / 1e5]); } return o; }
// 정류장마다 경로 위 가장 가까운 지점(선분 위 투영점)을 앞으로만 찾아요
function lshapeLocate(stops, g) {
  const cs = Math.cos(35.15 * Math.PI / 180), M = 111320;
  const P = g.map(p => [p[1] * M * cs, p[0] * M]);
  let j = 0; const res = [];
  stops.forEach(s => {
    if (!s) { res.push(null); return; }
    const x = s[1] * M * cs, y = s[0] * M;
    let best = 1e12, bi = j, bt = 0;
    for (let i = j; i < P.length - 1; i++) {
      const [x1, y1] = P[i], [x2, y2] = P[i + 1], dx = x2 - x1, dy = y2 - y1, L = dx * dx + dy * dy;
      let t = L ? ((x - x1) * dx + (y - y1) * dy) / L : 0; t = Math.max(0, Math.min(1, t));
      const d = Math.hypot(x - (x1 + t * dx), y - (y1 + t * dy));
      if (d < best) { best = d; bi = i; bt = t; }
      if (d > best + 5000) break;
    }
    j = bi;
    res.push({ i: bi, t: bt, d: best, p: [g[bi][0] + (g[bi + 1][0] - g[bi][0]) * bt, g[bi][1] + (g[bi + 1][1] - g[bi][1]) * bt] });
  });
  return res;
}
const LSHAPE_LOC = new Map();
async function lshapePath(lid, a, b, pts) {
  const db = await lshapeLoad();
  const enc = db && db.s && db.s[String(lid)];
  if (!enc) return null;
  const key = `${lid}:${pts.length}:${pts[0] && pts[0].join(",")}`;
  let st = LSHAPE_LOC.get(key);
  if (!st) {
    const g = lshapeDecode(enc);
    if (g.length < 2) return null;
    const loc = lshapeLocate(pts, g);
    const valid = loc.filter(Boolean);
    const far = valid.filter(x => x.d > 80).length;
    // 정류장 대부분이 경로 가까이에 있어야 믿고 써요 (노선이 바뀐 경우 대비)
    st = { g, loc, ok: valid.length > 1 && far <= Math.max(2, valid.length * 0.08) };
    LSHAPE_LOC.set(key, st);
  }
  if (!st.ok) return null;
  const A = st.loc[a], B = st.loc[b];
  if (!A || !B || B.i < A.i || (B.i === A.i && B.t < A.t)) return null;
  const out = [A.p];
  for (let i = A.i + 1; i <= B.i; i++) out.push(st.g[i]);
  out.push(B.p);
  return out;
}
(() => {
  const _vh = tagoRoadPath;
  tagoRoadPath = async function (lid, a, b, pts) {
    try { const s = await lshapePath(lid, a, b, pts); if (s && s.length > 1) return s; } catch {}
    return _vh(lid, a, b, pts);
  };
})();

// 🗺 버스 노선 지도: 카카오맵 바탕으로 그려요 (광주 버스정보시스템과 같은 지도). 카카오맵을 못 불러오면 기존 지도로 그려요.
const KAKAO_JS_KEY = "4ca6edec85355beddca233c3bd2104c1"; // 등록 도메인(dbadmin78-ux.github.io)에서만 동작하는 공개용 JavaScript 키
let KAKAO_READY = null;
function kakaoReady() {
  if (window.kakao && window.kakao.maps && window.kakao.maps.LatLng) return Promise.resolve(true);
  if (KAKAO_READY) return KAKAO_READY;
  KAKAO_READY = new Promise(res => {
    const s = document.createElement("script");
    s.src = `https://dapi.kakao.com/v2/maps/sdk.js?appkey=${KAKAO_JS_KEY}&autoload=false`;
    const to = setTimeout(() => res(false), 10000);
    s.onload = () => { try { kakao.maps.load(() => { clearTimeout(to); res(true); }); } catch { clearTimeout(to); res(false); } };
    s.onerror = () => { clearTimeout(to); res(false); };
    document.head.appendChild(s);
  }).then(ok => { if (!ok) KAKAO_READY = null; return ok; });
  return KAKAO_READY;
}
(() => {
  const st = document.createElement("style");
  st.textContent = `
  #tagoMap.kmap{background:#f2f2f2;}
  .km-stop{width:12px;height:12px;border-radius:50%;background:#fff;border:3px solid var(--c,#1f6feb);box-shadow:0 1px 3px rgba(0,0,0,.35);cursor:pointer;box-sizing:border-box;}
  .km-stop.key{width:auto;height:auto;border-radius:12px;border-width:0;background:#111827;color:#fff;font:800 12px/1 sans-serif;padding:5px 8px;white-space:nowrap;}
  .km-arrow{width:14px;height:14px;display:flex;align-items:center;justify-content:center;color:#fff;font:900 10px/1 sans-serif;pointer-events:none;}
  .km-bus{width:34px;height:34px;border-radius:50%;border:3px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,.45);display:flex;align-items:center;justify-content:center;font-size:17px;cursor:pointer;box-sizing:border-box;}
  .km-pop{position:relative;background:#fff;border-radius:12px;box-shadow:0 4px 16px rgba(0,0,0,.25);padding:12px 34px 12px 14px;font-size:13.5px;color:#191f28;max-width:280px;margin-bottom:14px;}
  .km-pop:after{content:"";position:absolute;left:50%;bottom:-8px;margin-left:-8px;border:8px solid transparent;border-bottom:0;border-top-color:#fff;}
  .km-pop .x{position:absolute;right:6px;top:4px;width:28px;height:28px;border:0;background:none;font-size:18px;cursor:pointer;color:#5d6876;}
  .km-tip{background:#fff;border:1px solid #d1d6db;border-radius:6px;padding:3px 7px;font-size:12px;font-weight:700;color:#191f28;white-space:nowrap;margin-bottom:18px;box-shadow:0 1px 3px rgba(0,0,0,.15);pointer-events:none;}
  `;
  document.head.appendChild(st);
})();
const kLL = p => new kakao.maps.LatLng(p[0], p[1]);
// 다른 코드가 쓰는 지도 기능(크기 맞추기·전체 보기·이동·닫기)을 카카오맵으로 이어 줘요
function kWrap(k, el) {
  return {
    kakao: k, el,
    invalidateSize() { try { k.relayout(); } catch {} },
    fitBounds(pts) {
      const b = new kakao.maps.LatLngBounds(); let n = 0;
      (pts || []).forEach(p => { if (p) { b.extend(kLL(p)); n++; } });
      if (n) { try { k.relayout(); } catch {} k.setBounds(b, 40, 40, 40, 40); }
    },
    setView(p, z) { k.setLevel(Math.max(1, Math.min(14, 20 - (z || 16)))); k.setCenter(kLL(p)); },
    getZoom() { return 20 - k.getLevel(); },
    closePopup() { kPopClose(); },
    remove() { kPopClose(); el.innerHTML = ""; el.classList.remove("kmap"); el.removeAttribute("style-k"); }
  };
}
let KPOP = null;
function kPopClose() { if (KPOP) { try { KPOP.setMap(null); } catch {} KPOP = null; } }
function kPopOpen(k, p, html) {
  kPopClose();
  const box = document.createElement("div");
  box.className = "km-pop";
  box.innerHTML = html + `<button type="button" class="x" aria-label="닫기">✕</button>`;
  box.querySelector(".x").onclick = e => { e.stopPropagation(); kPopClose(); };
  ["mousedown", "touchstart", "click", "dblclick"].forEach(ev => box.addEventListener(ev, e => e.stopPropagation()));
  KPOP = new kakao.maps.CustomOverlay({ position: kLL(p), content: box, yAnchor: 1, zIndex: 50, clickable: true });
  KPOP.setMap(k);
  return box;
}
function kArrows(k, path, color, every) {
  const out = [];
  const R = 6371000, rad = Math.PI / 180;
  const dist = (p, q) => { const x = (q[1] - p[1]) * rad * Math.cos((p[0] + q[0]) / 2 * rad), y = (q[0] - p[0]) * rad; return Math.sqrt(x * x + y * y) * R; };
  let acc = every / 2;
  for (let i = 1; i < path.length; i++) {
    const p = path[i - 1], q = path[i], d = dist(p, q);
    if (d <= 0) continue;
    let left = d;
    while (acc <= left) {
      const f = 1 - (left - acc) / d;
      const pos = [p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f];
      const div = document.createElement("div");
      div.className = "km-arrow";
      div.style.transform = `rotate(${tagoBearing(p, q) - 90}deg)`;
      div.style.textShadow = `0 0 2px ${color}`;
      div.textContent = "➤";
      const o = new kakao.maps.CustomOverlay({ position: kLL(pos), content: div, zIndex: 3 });
      o.setMap(k); out.push(o);
      left -= acc; acc = every;
    }
    acc -= left;
  }
  return out;
}
const _tagoDrawRouteL = tagoDrawRoute, _tagoDrawBusesL = tagoDrawBuses, _tagoFocusStopL = tagoFocusStop, _tagoFocusBusL = tagoFocusBus;
tagoDrawRoute = function (line, stops) {
  const el = document.getElementById("tagoMap");
  if (!el) return;
  if (tagoMapState.map) { try { tagoMapState.map.remove(); } catch {} tagoMapState.map = null; }
  tagoMapState.line = line; tagoMapState.stops = stops;
  const token = tagoMapState.drawToken = (tagoMapState.drawToken || 0) + 1;
  kakaoReady().then(ok => {
    if (token !== tagoMapState.drawToken || !document.getElementById("tagoMap")) return;
    if (!ok) { _tagoDrawRouteL(line, stops); _tagoDrawBusesL(tagoMapState.last || []); return; }
    tagoDrawRouteK(line, stops);
    tagoDrawBuses(tagoMapState.last || []);
  });
};
function tagoDrawRouteK(line, stops) {
  const el = document.getElementById("tagoMap");
  el.innerHTML = ""; el.classList.add("kmap");
  const k = new kakao.maps.Map(el, { center: new kakao.maps.LatLng(35.1595, 126.8526), level: 8 });
  k.addControl(new kakao.maps.MapTypeControl(), kakao.maps.ControlPosition.TOPRIGHT);
  k.addControl(new kakao.maps.ZoomControl(), kakao.maps.ControlPosition.RIGHT);
  kakao.maps.event.addListener(k, "click", () => kPopClose());
  const m = kWrap(k, el);
  tagoMapState.map = m; tagoMapState.busLayer = true; tagoMapState.kBus = []; tagoMapState.buses = [];
  const pts = stops.map(s => stopLatLng(s));
  const turn = tagoSplit(stops);
  const parts = turn < stops.length - 1 ? [[0, turn], [turn, stops.length - 1]] : [[0, stops.length - 1]];
  const sel = tagoMapState.dir === "all" ? 0 : tagoMapState.dir;
  const all = [], jobs = [];
  const lid = String(line && line.LINE_ID);
  let routeObjs = [];
  const draw = (path, d, road) => {
    const c = TAGO_DIR_COLOR[d], ll = path.map(kLL);
    const a = new kakao.maps.Polyline({ path: ll, strokeWeight: road ? 11 : 9, strokeColor: "#ffffff", strokeOpacity: 0.95, strokeStyle: "solid" });
    const b = new kakao.maps.Polyline({ path: ll, strokeWeight: road ? 7 : 5, strokeColor: c, strokeOpacity: road ? 0.95 : 0.55, strokeStyle: road ? "solid" : "shortdash" });
    a.setMap(k); b.setMap(k); routeObjs.push(a, b);
    if (road) routeObjs.push(...kArrows(k, path, c, 350));
  };
  parts.forEach(([a, b], d) => {
    if (sel !== d && parts.length > 1) return;
    const path = pts.slice(a, b + 1).filter(Boolean);
    if (path.length < 2) return;
    all.push(...path); jobs.push({ a, b, d, path });
  });
  jobs.forEach(j => draw(j.path, j.d, false));
  Promise.all(jobs.map(j => tagoRoadPath(lid, j.a, j.b, pts).then(g => ({ j, g })).catch(() => ({ j, g: null })))).then(res => {
    if (tagoMapState.map !== m) return;
    if (!res.some(r => r.g && r.g.length > 1)) return;
    routeObjs.forEach(o => o.setMap(null)); routeObjs = [];
    res.forEach(({ j, g }) => draw(g && g.length > 1 ? g : j.path, j.d, !!(g && g.length > 1)));
  });
  // 정류장: 작은 동그라미(기점·회차·종점은 이름표), 마우스를 올리면 이름, 누르면 도착 정보
  let tip = null;
  stops.forEach((s, k2) => {
    const p = pts[k2];
    if (!p) return;
    if (parts.length > 1 && (sel === 0 ? k2 > turn : k2 < turn)) return;
    const key = k2 === 0 || k2 === turn || k2 === stops.length - 1;
    const c = k2 <= turn ? TAGO_DIR_COLOR[0] : TAGO_DIR_COLOR[1];
    const div = document.createElement("div");
    div.className = "km-stop" + (key ? " key" : "");
    div.style.setProperty("--c", c);
    const tag = k2 === 0 ? "기점" : k2 === turn && turn < stops.length - 1 ? (sel === 0 ? "종점" : "기점") : k2 === stops.length - 1 ? "종점" : "";
    if (key) div.textContent = `${tag} · ${s.BUSSTOP_NAME}`;
    div.title = `${k2 + 1}. ${s.BUSSTOP_NAME}${s.ARS_ID ? ` (${s.ARS_ID})` : ""}`;
    div.onmouseenter = () => { if (key) return; if (tip) tip.setMap(null); const t = document.createElement("div"); t.className = "km-tip"; t.textContent = s.BUSSTOP_NAME; tip = new kakao.maps.CustomOverlay({ position: kLL(p), content: t, yAnchor: 1, zIndex: 40 }); tip.setMap(k); };
    div.onmouseleave = () => { if (tip) { tip.setMap(null); tip = null; } };
    div.onclick = e => { e.stopPropagation(); tagoKStopPopup(k2); };
    new kakao.maps.CustomOverlay({ position: kLL(p), content: div, zIndex: key ? 20 : 10, clickable: true }).setMap(k);
  });
  tagoMapState.bounds = all; tagoMapState.userView = false;
  if (all.length) m.fitBounds(all);
  setTimeout(tagoFit, 150);
  setTimeout(tagoFit, 700);
}
function tagoKStopPopup(k2) {
  const m = tagoMapState.map, s = tagoMapState.stops[k2];
  if (!m || !m.kakao || !s) return;
  const p = stopLatLng(s);
  kPopOpen(m.kakao, p, stopPopupHtml(state.stationById.get(String(s.BUSSTOP_ID)) || s));
  fillPopupArrivals(s.BUSSTOP_ID);
}
tagoDrawBuses = function (buses) {
  const m = tagoMapState.map;
  if (!m || !m.kakao) return _tagoDrawBusesL(buses);
  (tagoMapState.kBus || []).forEach(o => o.setMap(null));
  tagoMapState.kBus = []; tagoMapState.buses = [];
  const stops = tagoMapState.stops, turn = tagoSplit(stops);
  const bySeq = new Map(stops.map((s, k) => [String(s.SEQ), k]));
  const sel = tagoMapState.dir === "all" ? 0 : tagoMapState.dir;
  buses.forEach((b, i) => {
    let k = bySeq.get(String(b.SEQ));
    if (k === undefined) k = stops.findIndex(s => String(s.BUSSTOP_ID) === String(b.CURR_STOP_ID));
    const s = stops[k] || state.stationById.get(String(b.CURR_STOP_ID));
    let ll = stopLatLng(s || { BUSSTOP_ID: b.CURR_STOP_ID });
    if (!ll) return;
    const nx = k >= 0 ? stopLatLng(stops[k + 1]) : null;
    if (nx) ll = [ll[0] + (nx[0] - ll[0]) * 0.3, ll[1] + (nx[1] - ll[1]) * 0.3];
    const d = k >= 0 && k >= turn && turn < stops.length - 1 ? 1 : 0;
    if (turn < stops.length - 1 && sel !== d) return;
    const next = k >= 0 && stops[k + 1] ? stops[k + 1].BUSSTOP_NAME : "";
    const end = d ? stops[stops.length - 1].BUSSTOP_NAME : stops[turn].BUSSTOP_NAME;
    const html = `<strong>🚌 ${esc(tagoMapState.line.LINE_NAME)}번 ${esc(b.CARNO || "")}</strong><br>
        지금: <b>${esc(s ? s.BUSSTOP_NAME : "-")}</b> 지나는 중${next ? `<br>다음: ${esc(next)}` : ""}<br>
        <span class="muted">${esc(end)} 방면${String(b.LOW_BUS) === "1" ? " · ♿ 저상버스" : ""}</span>`;
    const div = document.createElement("div");
    div.className = "km-bus"; div.style.background = TAGO_DIR_COLOR[d]; div.textContent = "🚌";
    div.title = `${tagoMapState.line.LINE_NAME}번 ${b.CARNO || ""}`;
    const open = () => kPopOpen(m.kakao, ll, html);
    div.onclick = e => { e.stopPropagation(); open(); };
    const o = new kakao.maps.CustomOverlay({ position: kLL(ll), content: div, zIndex: 30, clickable: true });
    o.setMap(m.kakao);
    tagoMapState.kBus.push(o);
    tagoMapState.buses[i] = { ll, open };
  });
};
tagoFocusStop = function (k) {
  tagoToggleMap(true);
  const go = () => {
    const m = tagoMapState.map;
    if (!m || !m.kakao) return _tagoFocusStopL(k);
    const ll = stopLatLng(tagoMapState.stops[k]);
    if (!ll) return;
    m.setView(ll, 17); tagoKStopPopup(k);
  };
  setTimeout(go, 400);
  const w = document.getElementById("tagoMapWrap"); if (w && !document.body.classList.contains("split-on")) w.scrollIntoView({ behavior: "smooth", block: "start" });
  tagoMapState.userView = true;
};
tagoFocusBus = function (i) {
  tagoToggleMap(true);
  setTimeout(() => {
    const m = tagoMapState.map, b = tagoMapState.buses && tagoMapState.buses[i];
    if (!m || !b) return;
    if (!m.kakao) return _tagoFocusBusL(i);
    m.setView(b.ll, 16); b.open();
  }, 400);
  tagoMapState.userView = true;
};
// 넓은 화면 배치: 카카오맵 지도도 오른쪽 고정 지도로 인식하게
(() => {
  const p0 = splitPickMap;
  splitPickMap = function (panel) {
    const r = p0(panel);
    if (r) return r;
    const t = panel.querySelector("#tagoMap.kmap");
    return t && !t.closest(".hidden") && (t.classList.contains("split-map") || t.offsetParent !== null) ? t : null;
  };
  const st = document.createElement("style");
  st.textContent = `#tagoMap.kmap.split-map{position:fixed !important;top:var(--split-top,0px) !important;left:440px !important;right:0 !important;bottom:0 !important;width:auto !important;height:auto !important;margin:0 !important;border-radius:0 !important;border:0 !important;border-left:1px solid #e5e8eb !important;z-index:20;}`;
  document.head.appendChild(st);
})();

// 🗺 버스 노선 지도: 다시 브이월드(기존 지도)로 그려요. 노선 선은 광주 BIS 공식 경로를 기준으로 해요.
tagoDrawRoute = _tagoDrawRouteL; tagoDrawBuses = _tagoDrawBusesL; tagoFocusStop = _tagoFocusStopL; tagoFocusBus = _tagoFocusBusL;
// 정류장 → 공식 경로 위 위치 (멀리 떨어진 정류장 때문에 찾는 위치가 앞으로 건너뛰지 않게)
function lshapeLocate2(stops, g) {
  const cs = Math.cos(35.15 * Math.PI / 180), M = 111320;
  const P = g.map(p => [p[1] * M * cs, p[0] * M]);
  let j = 0; const res = [];
  stops.forEach(s => {
    if (!s) { res.push(null); return; }
    const x = s[1] * M * cs, y = s[0] * M;
    let best = 1e12, bi = j, bt = 0;
    for (let i = j; i < P.length - 1; i++) {
      const [x1, y1] = P[i], [x2, y2] = P[i + 1], dx = x2 - x1, dy = y2 - y1, L = dx * dx + dy * dy;
      let t = L ? ((x - x1) * dx + (y - y1) * dy) / L : 0; t = Math.max(0, Math.min(1, t));
      const d = Math.hypot(x - (x1 + t * dx), y - (y1 + t * dy));
      if (d < best) { best = d; bi = i; bt = t; }
      if (d > best + 3000) break;
    }
    if (best <= 40) j = bi;
    res.push({ i: bi, t: bt, d: best, p: [g[bi][0] + (g[bi + 1][0] - g[bi][0]) * bt, g[bi][1] + (g[bi + 1][1] - g[bi][1]) * bt] });
  });
  return res;
}
function tagoPathCheck(path, stops) {
  const cs = Math.cos(35.15 * Math.PI / 180), M = 111320;
  const P = path.map(p => [p[1] * M * cs, p[0] * M]);
  let worst = 0, far = 0, j = 0;
  stops.forEach(s => {
    if (!s) return;
    const x = s[1] * M * cs, y = s[0] * M;
    let best = 1e12, bi = j;
    for (let i = j; i < P.length - 1; i++) {
      const [x1, y1] = P[i], [x2, y2] = P[i + 1], dx = x2 - x1, dy = y2 - y1, L = dx * dx + dy * dy;
      let t = L ? ((x - x1) * dx + (y - y1) * dy) / L : 0; t = Math.max(0, Math.min(1, t));
      const d = Math.hypot(x - (x1 + t * dx), y - (y1 + t * dy));
      if (d < best) { best = d; bi = i; }
      if (d > best + 3000) break;
    }
    if (best <= 40) j = bi;
    worst = Math.max(worst, best); if (best > 40) far++;
  });
  return { worst: Math.round(worst), far, n: stops.filter(Boolean).length };
}
// 공식 경로 + 빈 구간만 버스 기준 도로 계산으로 채우기
const LSH_HYB = new Map();
async function lshapeHybrid(lid, a, b, pts) {
  const db = await lshapeLoad();
  const enc = db && db.s && db.s[String(lid)];
  const seg = pts.slice(a, b + 1);
  if (!enc || seg.filter(Boolean).length < 2) return null;
  const key = `h1:${lid}:${a}:${b}:${seg.length}:${seg[0] && seg[0].join(",")}`;
  if (LSH_HYB.has(key)) return LSH_HYB.get(key);
  const cached = tagoRoadLoad()[key];
  if (cached && Date.now() - cached.t < 14 * 864e5 && cached.p && cached.p.length > 1) { const v = { path: cached.p, calc: cached.c || 0, legs: cached.l || 0 }; LSH_HYB.set(key, Promise.resolve(v)); return v; }
  const pr = (async () => {
    const g = lshapeDecode(enc);
    const ok = seg.map(p => p || null);
    const loc = lshapeLocate2(ok, g);
    const vl = loc.filter(Boolean); if (vl.filter(x => x.d > 40).length > vl.length * 0.5) return null; // 노선이 크게 바뀐 경우엔 전체 계산
    const out = []; let calc = 0, legs = 0;
    const push = arr => arr.forEach(pt => { const z = out[out.length - 1]; if (!z || Math.abs(z[0] - pt[0]) > 1e-7 || Math.abs(z[1] - pt[1]) > 1e-7) out.push(pt); });
    let prev = -1;
    for (let k = 0; k < ok.length; k++) {
      if (!ok[k]) continue;
      if (prev < 0) { prev = k; continue; }
      legs++;
      const A = loc[prev], B = loc[k];
      const good = A.d <= 40 && B.d <= 40 && (B.i > A.i || (B.i === A.i && B.t >= A.t));
      if (good) {
        const part = [A.p]; for (let i = A.i + 1; i <= B.i; i++) part.push(g[i]); part.push(B.p);
        // 공식 경로로 이었는데 정류장 사이 거리보다 지나치게 길면(다른 구간으로 건너뜀) 계산으로 대체
        let len = 0; for (let i = 1; i < part.length; i++) len += tagoHv(part[i - 1], part[i]);
        const s = tagoHv(ok[prev], ok[k]);
        if (len <= Math.max(3 * s, s + 1500)) { push(part); prev = k; continue; }
      }
      calc++;
      let alt = null;
      try { alt = await vhRoute(ok[prev], ok[k]); } catch {}
      push(alt && alt.g.length > 1 ? alt.g : [ok[prev], ok[k]]);
      prev = k;
    }
    const v = { path: out, calc, legs };
    if (out.length > 1) {
      try {
        const all = tagoRoadLoad();
        all[key] = { t: Date.now(), p: out.map(([x, y]) => [+x.toFixed(5), +y.toFixed(5)]), c: calc, l: legs };
        Object.keys(all).sort((p, q) => all[q].t - all[p].t).slice(20).forEach(z => delete all[z]);
        localStorage.setItem(TAGO_ROAD_LS, JSON.stringify(all));
      } catch {}
    }
    return v;
  })();
  LSH_HYB.set(key, pr);
  pr.catch(() => LSH_HYB.delete(key));
  return pr;
}
// 노선 경로 출처와 검증 결과를 노선 정보 아래에 표시
(() => {
  const r0 = tagoRoadPath;
  tagoRoadPath = async function (lid, a, b, pts) {
    let src = "official", res = null, calc = 0, legs = 0;
    try { const h = await lshapeHybrid(lid, a, b, pts); if (h && h.path.length > 1) { res = h.path; calc = h.calc; legs = h.legs; } } catch {}
    if (!res) { src = "calc"; res = await r0(lid, a, b, pts); }
    const chk = res && res.length > 1 ? tagoPathCheck(res, pts.slice(a, b + 1)) : null;
    tagoMapState.pathInfo = { src, chk, calc, legs };
    const el = document.getElementById("tagoPathSrc") || (() => {
      const live = document.querySelector("#tagoResult .tg-live"); if (!live) return null;
      const s = document.createElement("div"); s.id = "tagoPathSrc";
      s.style.cssText = "font-size:12px;color:#5d6876;padding:6px 2px 0;line-height:1.5;";
      live.insertAdjacentElement("afterend", s); return s;
    })();
    if (el && chk) {
      const okAll = chk.far === 0;
      const head = src === "official"
        ? (calc ? `<b style="color:#0a7d45;">광주 BIS 공식 경로</b> <span>(빈 ${calc}구간은 도로 계산으로 이음)</span>` : `<b style="color:#0a7d45;">광주 BIS 공식 경로</b>`)
        : `<b style="color:#b45309;">도로 기준 계산 경로(참고용)</b>`;
      el.innerHTML = `🛣 노선 경로: ${head} · ${okAll ? `정류장 ${chk.n}곳 모두 선 위 (최대 ${chk.worst}m) ✓` : `<span style="color:#b45309;">정류장 ${chk.n}곳 중 ${chk.far}곳이 선에서 40m 이상 떨어짐</span>`}`;
    }
    return res;
  };
})();

// 🚌 노선 지도: 양방향 노선을 모두 그리고, 왼쪽에서 고른 방면만 선명한 색으로 강조해요 (다른 방면은 흐린 회색)
const TAGO_DIM = "#9aa4b2";
function tagoPathInfoHtml(info) {
  if (!info || !info.chk) return "";
  const { src, chk, calc } = info, okAll = chk.far === 0;
  const head = src === "official"
    ? (calc ? `<b style="color:#0a7d45;">광주 BIS 공식 경로</b> <span>(빈 ${calc}구간은 도로 계산으로 이음)</span>` : `<b style="color:#0a7d45;">광주 BIS 공식 경로</b>`)
    : `<b style="color:#b45309;">도로 기준 계산 경로(참고용)</b>`;
  return `🛣 노선 경로: ${head} · ${okAll ? `정류장 ${chk.n}곳 모두 선 위 (최대 ${chk.worst}m) ✓` : `<span style="color:#b45309;">정류장 ${chk.n}곳 중 ${chk.far}곳이 선에서 40m 이상 떨어짐</span>`}`;
}
function tagoShowPathInfo() {
  const el = document.getElementById("tagoPathSrc");
  const d = tagoMapState.dir === "all" ? 0 : tagoMapState.dir;
  const info = (tagoMapState.dirInfo || [])[d];
  if (el && info) el.innerHTML = tagoPathInfoHtml(info);
}
// 고른 방면 강조, 나머지 흐리게
function tagoApplyDir() {
  const L2 = tagoMapState.dirLayers, m = tagoMapState.map;
  if (!L2 || !m) return;
  const sel = tagoMapState.dir === "all" ? 0 : tagoMapState.dir;
  L2.forEach((g, d) => {
    if (!g) return;
    const on = d === sel || L2.length === 1;
    g.casing.setStyle({ opacity: on ? 0.95 : 0, weight: on ? 12 : 0 });
    g.line.setStyle({ color: on ? TAGO_DIR_COLOR[d] : TAGO_DIM, weight: on ? 7 : 5, opacity: on ? 1 : 0.55, dashArray: g.road ? null : "6 8" });
    if (on) { if (!m.hasLayer(g.arrows)) g.arrows.addTo(m); if (!m.hasLayer(g.stops)) g.stops.addTo(m); }
    else { if (m.hasLayer(g.arrows)) m.removeLayer(g.arrows); if (m.hasLayer(g.stops)) m.removeLayer(g.stops); }
  });
  const g = L2[sel];
  if (g) { g.casing.bringToFront(); g.line.bringToFront(); }
  tagoShowPathInfo();
}
tagoDrawRoute = function (line, stops) {
  const el = document.getElementById("tagoMap");
  if (!el || !window.L) return;
  if (tagoMapState.map) { try { tagoMapState.map.remove(); } catch {} tagoMapState.map = null; }
  el.classList.remove("kmap");
  const m = L.map(el).setView([35.1595, 126.8526], 12);
  addBaseLayers(m);
  L.control.scale({ imperial: false, position: "bottomleft" }).addTo(m);
  tagoMapState.map = m; tagoMapState.line = line; tagoMapState.stops = stops;
  addLocateButton(m, "tago");
  const pts = stops.map(s => stopLatLng(s));
  const turn = tagoSplit(stops);
  const parts = turn < stops.length - 1 ? [[0, turn], [turn, stops.length - 1]] : [[0, stops.length - 1]];
  const lid = String(line && line.LINE_ID);
  const all = [];
  tagoMapState.dirInfo = [];
  tagoMapState.dirLayers = parts.map(([a, b], d) => {
    const path = pts.slice(a, b + 1).filter(Boolean);
    if (path.length < 2) return null;
    all.push(...path);
    const g = {
      road: false,
      casing: L.polyline(path, { color: "#fff", weight: 12, opacity: 0.95, lineJoin: "round", interactive: false }).addTo(m),
      line: L.polyline(path, { color: TAGO_DIR_COLOR[d], weight: 7, opacity: 1, lineJoin: "round", dashArray: "6 8" }).addTo(m),
      arrows: L.layerGroup(),
      stops: L.layerGroup()
    };
    // 선을 누르면 그 방면으로 바꿔요
    g.line.bindTooltip(`${esc(stops[b].BUSSTOP_NAME)} 방면`, { sticky: true });
    g.line.on("click", () => { if ((tagoMapState.dir === "all" ? 0 : tagoMapState.dir) !== d && parts.length > 1) tagoSetDir(d); });
    // 정류장 표시
    for (let k = a; k <= b; k++) {
      const s = stops[k], p = pts[k];
      if (!p) continue;
      const key = k === a || k === b;
      const mk = L.marker(p, { icon: busSignIcon(key ? "#111827" : TAGO_DIR_COLOR[d], key), zIndexOffset: key ? 300 : 0 }).addTo(g.stops);
      const tag = k === 0 ? " (기점)" : k === b ? " (종점)" : k === a ? " (기점)" : "";
      mk.bindTooltip(`${k + 1}. ${esc(s.BUSSTOP_NAME)}${tag}`, { direction: "top", offset: [0, -14] });
      mk.bindPopup(() => stopPopupHtml(state.stationById.get(String(s.BUSSTOP_ID)) || s));
      mk.on("popupopen", () => fillPopupArrivals(s.BUSSTOP_ID));
    }
    return g;
  });
  tagoMapState.busLayer = L.layerGroup().addTo(m);
  tagoMapState.bounds = all; tagoMapState.userView = false;
  tagoApplyDir();
  if (all.length) m.fitBounds(all, { padding: [30, 30] });
  setTimeout(tagoFit, 120);
  setTimeout(tagoFit, 700);
  // 실제 도로 경로(공식 경로)로 바꿔 그리기: 방면별로 차례대로
  (async () => {
    for (let d = 0; d < parts.length; d++) {
      const g = tagoMapState.dirLayers[d];
      if (!g) continue;
      const [a, b] = parts[d];
      let path = null;
      try { path = await tagoRoadPath(lid, a, b, pts); } catch {}
      if (tagoMapState.map !== m) return;
      tagoMapState.dirInfo[d] = tagoMapState.pathInfo;
      if (path && path.length > 1) {
        g.road = true;
        g.casing.setLatLngs(path); g.line.setLatLngs(path);
        g.arrows.clearLayers(); tagoArrows(g.arrows, path, TAGO_DIR_COLOR[d], 450);
      }
      tagoApplyDir();
    }
  })();
};
// 방면 탭: 지도를 다시 만들지 않고 강조만 바꿔요
tagoSetDir = function (d) {
  tagoMapState.dir = d === "all" ? 0 : d;
  tagoMarkDirTabs();
  if (tagoMapState.map && tagoMapState.dirLayers) { tagoApplyDir(); tagoDrawBuses(tagoMapState.last || []); }
  else if (tagoMapState.line && tagoMapOpen()) { tagoDrawRoute(tagoMapState.line, tagoMapState.stops); tagoDrawBuses(tagoMapState.last || []); }
  tagoRenderList();
};

// ⚡ 속도: 버스 노선 공식 경로 데이터는 첫 화면이 뜬 뒤 한가할 때 미리 받아 둬요 (노선을 열 때 바로 그려지게)
(() => {
  const go = () => { try { lshapeLoad(); } catch {} };
  const idle = window.requestIdleCallback || (f => setTimeout(f, 1));
  setTimeout(() => idle(go, { timeout: 5000 }), 4000);
})();

// 🚌 노선 선 안에 흰 점선을 넣어 선명하게 (고른 방면만)
(() => {
  const a0 = tagoApplyDir;
  tagoApplyDir = function () {
    a0.apply(this, arguments);
    const L2 = tagoMapState.dirLayers, m = tagoMapState.map;
    if (!L2 || !m) return;
    const sel = tagoMapState.dir === "all" ? 0 : tagoMapState.dir;
    L2.forEach((g, d) => {
      if (!g) return;
      const on = d === sel || L2.length === 1;
      if (!g.inner) g.inner = L.polyline(g.line.getLatLngs(), { color: "#ffffff", weight: 2.5, opacity: 0.95, dashArray: "8 9", lineCap: "round", interactive: false });
      else g.inner.setLatLngs(g.line.getLatLngs());
      if (on && g.road) { if (!m.hasLayer(g.inner)) g.inner.addTo(m); g.inner.bringToFront(); }
      else if (m.hasLayer(g.inner)) m.removeLayer(g.inner);
    });
  };
})();

// 🔄 실시간 버스 위치 갱신: 화면 전체를 다시 그리지 않고, 지도 위 버스와 왼쪽 목록의 버스 표시만 바꿔요
//    (스크롤 위치·열어 둔 도착 정보·지도 위치·열린 버스 말풍선이 그대로 유지돼요)
function tagoBusAt() {
  const stops = tagoMapState.stops || [], buses = tagoMapState.last || [], busAt = new Map();
  buses.forEach(b => {
    let k = stops.findIndex(s => String(s.SEQ) === String(b.SEQ));
    if (k < 0) k = stops.findIndex(s => String(s.BUSSTOP_ID) === String(b.CURR_STOP_ID));
    if (k < 0) return;
    if (!busAt.has(k)) busAt.set(k, []);
    busAt.get(k).push(b);
  });
  return busAt;
}
function tagoPatchList() {
  const box = document.getElementById("tagoStopList");
  const stops = tagoMapState.stops || [];
  if (!box || !stops.length || !box.querySelector(".tg-stop")) return false;
  const busAt = tagoBusAt();
  const turn = tagoSplit(stops), hasTurn = turn < stops.length - 1;
  box.querySelectorAll(".tg-stop").forEach(row => {
    const k = Number(row.dataset.k);
    const bs = busAt.get(k) || [];
    const node = row.querySelector(".tg-node");
    const key = bs.map(x => x.CARNO).join("|");
    if (row.dataset.bus === key) return; // 바뀐 게 없으면 그대로
    row.dataset.bus = key;
    if (node) { node.classList.toggle("bus", bs.length > 0); node.textContent = bs.length ? "🚌" : ""; }
    row.querySelectorAll(".tg-bus").forEach(e => e.remove());
    const arr = row.querySelector(".tg-arr");
    bs.forEach(x => {
      const d = document.createElement("div");
      d.className = "tg-bus tg-bus-new";
      d.textContent = `🚌 지금 여기 · ${x.CARNO || "운행 버스"}${String(x.LOW_BUS) === "1" ? " ♿" : ""}`;
      if (arr) arr.parentNode.insertBefore(d, arr); else row.appendChild(d);
    });
  });
  // 방면 제목의 '버스 N대' 숫자만 고치기
  const groups = hasTurn ? [[0, 0, turn], [1, turn, stops.length - 1]] : [[0, 0, stops.length - 1]];
  box.querySelectorAll(":scope > div:not(.tg-stop) .muted").forEach(span => {
    const m = /^(\d+)개 정류장/.exec(span.textContent);
    if (!m) return;
    const titleDiv = span.parentElement;
    const d = titleDiv.style.color && groups.length > 1 && titleDiv.textContent.trim().startsWith("②") ? 1 : 0;
    const [, a, b] = groups[d] || groups[0];
    const cnt = [...busAt.entries()].filter(([k]) => k >= a && k <= b && !(hasTurn && k === turn && d === 1)).reduce((n, [, v]) => n + v.length, 0);
    span.textContent = `${m[1]}개 정류장 · 버스 ${cnt}대`;
  });
  // 열어 둔 정류장 도착 정보는 그 자리에서 다시 불러오기
  [...(tagoMapState.open || [])].forEach(k => { if (box.querySelector(`[data-arr="${k}"]`)) tagoLoadArr(k); });
  return true;
}
(() => {
  const st = document.createElement("style");
  st.textContent = `@keyframes tgBusIn{from{background:#ffd43b;}to{background:#d6303f;}}
  #tagoStopList .tg-bus-new{animation:tgBusIn 1.2s ease-out;}
  #tagoPulse{display:inline-block;width:8px;height:8px;border-radius:50%;background:#0a7d45;margin-right:6px;vertical-align:middle;opacity:.35;transition:opacity .3s;}
  #tagoPulse.on{opacity:1;}`;
  document.head.appendChild(st);
  // 왼쪽 목록: 자동 갱신 때는 버스 표시만 고치기
  const r0 = tagoRenderList;
  tagoRenderList = function () {
    if (tagoMapState.soft && tagoPatchList()) return;
    r0.apply(this, arguments);
    const box = document.getElementById("tagoStopList");
    if (box) { const busAt = tagoBusAt(); box.querySelectorAll(".tg-stop").forEach(row => { row.dataset.bus = (busAt.get(Number(row.dataset.k)) || []).map(x => x.CARNO).join("|"); }); }
  };
  // 지도: 버스 아이콘만 다시 놓고, 보고 있던 버스 말풍선은 다시 열어 주기
  const d0 = tagoDrawBuses;
  tagoDrawBuses = function (buses) {
    const m = tagoMapState.map;
    let openCar = null;
    if (m && m.eachLayer) (tagoMapState.buses || []).forEach(mk => { if (mk && mk.isPopupOpen && mk.isPopupOpen()) openCar = mk._car; });
    const r = d0.apply(this, arguments);
    (buses || []).forEach((b, i) => { const mk = (tagoMapState.buses || [])[i]; if (mk) mk._car = b.CARNO; });
    if (openCar) { const mk = (tagoMapState.buses || []).find(x => x && x._car === openCar); if (mk && mk.openPopup) { const pan = mk.options.autoPan; mk.openPopup(); } }
    return r;
  };
  // 자동 갱신: 표시만 바꾸는 모드로 실행 + 갱신 표시 점
  const f0 = tagoRefreshBuses;
  tagoRefreshBuses = async function () {
    tagoMapState.soft = true;
    try { await f0.apply(this, arguments); }
    finally {
      tagoMapState.soft = false;
      const t = document.getElementById("tagoTime");
      if (t) {
        let p = document.getElementById("tagoPulse");
        if (!p) { p = document.createElement("span"); p.id = "tagoPulse"; p.title = "실시간 갱신"; t.parentNode.insertBefore(p, t.parentNode.firstChild); }
        p.classList.add("on"); setTimeout(() => p.classList.remove("on"), 900);
      }
    }
  };
})();

// ➤ 노선 방향 화살표: 흰 글자 대신 눈에 잘 띄는 동그란 화살표 표시 (노선 색 테두리 + 굵은 화살표)
tagoArrows = function (lay, path, color, every) {
  const R = 6371000, rad = Math.PI / 180;
  const dist = (p, q) => { const x = (q[1] - p[1]) * rad * Math.cos((p[0] + q[0]) / 2 * rad), y = (q[0] - p[0]) * rad; return Math.sqrt(x * x + y * y) * R; };
  let acc = every / 2;
  for (let i = 1; i < path.length; i++) {
    const p = path[i - 1], q = path[i], d = dist(p, q);
    if (d <= 0) continue;
    let left = d;
    while (acc <= left) {
      const f = 1 - (left - acc) / d;
      const pos = [p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f];
      const deg = tagoBearing(p, q);
      L.marker(pos, { interactive: false, keyboard: false, zIndexOffset: 250, icon: L.divIcon({ className: "", iconSize: [22, 22], iconAnchor: [11, 11],
        html: `<div style="width:22px;height:22px;border-radius:50%;background:#fff;border:2.5px solid ${color};box-shadow:0 1px 4px rgba(0,0,0,.4);box-sizing:border-box;display:flex;align-items:center;justify-content:center;transform:rotate(${deg}deg);">
          <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M6 1 L11 9 L6 7 L1 9 Z" fill="${color}" stroke="${color}" stroke-width="1" stroke-linejoin="round"/></svg></div>` }) }).addTo(lay);
      left -= acc; acc = every;
    }
    acc -= left;
  }
};

// ➤ 방향 화살표를 정류장마다 표시: 각 정류장 표지판 바로 위에 '진행 방향 화살표'를 띄워요
tagoArrows = function (lay, path, color, every) {
  const d = TAGO_DIR_COLOR.indexOf(color);
  const stops = tagoMapState.stops || [];
  if (d < 0 || !stops.length || !path || path.length < 2) return;
  const turn = tagoSplit(stops);
  const [a, b] = turn < stops.length - 1 ? (d === 0 ? [0, turn] : [turn, stops.length - 1]) : [0, stops.length - 1];
  const cs = Math.cos(35.15 * Math.PI / 180), M = 111320;
  const P = path.map(p => [p[1] * M * cs, p[0] * M]);
  let j = 0;
  for (let k = a; k <= b; k++) {
    const s = stops[k], p = stopLatLng(s);
    if (!p) continue;
    const x = p[1] * M * cs, y = p[0] * M;
    let best = 1e12, bi = j;
    for (let i = j; i < P.length - 1; i++) {
      const [x1, y1] = P[i], [x2, y2] = P[i + 1], dx = x2 - x1, dy = y2 - y1, L2 = dx * dx + dy * dy;
      let t = L2 ? ((x - x1) * dx + (y - y1) * dy) / L2 : 0; t = Math.max(0, Math.min(1, t));
      const dd = Math.hypot(x - (x1 + t * dx), y - (y1 + t * dy));
      if (dd < best) { best = dd; bi = i; }
      if (dd > best + 3000) break;
    }
    if (best <= 60) j = bi;
    // 진행 방향: 정류장 근처 경로의 앞뒤 점으로 계산
    let i0 = bi, i1 = Math.min(P.length - 1, bi + 1);
    while (i1 < P.length - 1 && Math.hypot(P[i1][0] - P[i0][0], P[i1][1] - P[i0][1]) < 25) i1++;
    const deg = tagoBearing(path[i0], path[i1]);
    const key = k === a || k === b;
    const mk = L.marker(p, { zIndexOffset: 500, interactive: false, keyboard: false, icon: L.divIcon({ className: "", iconSize: [22, 22], iconAnchor: [11, key ? 52 : 40],
      html: `<div style="width:22px;height:22px;border-radius:50%;background:#fff;border:2.5px solid ${color};box-shadow:0 1px 4px rgba(0,0,0,.4);box-sizing:border-box;display:flex;align-items:center;justify-content:center;transform:rotate(${deg}deg);">
        <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M6 1 L11 9 L6 7 L1 9 Z" fill="${color}" stroke="${color}" stroke-width="1" stroke-linejoin="round"/></svg></div>` }) }).addTo(lay);
  }
};

// 🚌 버스 아이콘을 노선 선 위에 딱 붙여 표시 (정류장 사이 직선이 아니라 실제 노선 경로를 따라 위치 계산)
function tagoSnapBuses() {
  const m = tagoMapState.map, L2 = tagoMapState.dirLayers, stops = tagoMapState.stops || [], buses = tagoMapState.last || [];
  if (!m || !L2 || !stops.length) return;
  const turn = tagoSplit(stops), hasTurn = turn < stops.length - 1;
  const cs = Math.cos(35.15 * Math.PI / 180), M = 111320;
  const cache = {};
  const prep = d => {
    if (cache[d]) return cache[d];
    const g = L2[d]; if (!g || !g.road) return null;
    const path = g.line.getLatLngs().map(p => [p.lat, p.lng]);
    const P = path.map(p => [p[1] * M * cs, p[0] * M]);
    const cum = [0]; for (let i = 1; i < P.length; i++) cum.push(cum[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
    return (cache[d] = { path, P, cum });
  };
  const proj = (c, p, from) => {
    const x = p[1] * M * cs, y = p[0] * M;
    let best = 1e12, at = 0;
    for (let i = from || 0; i < c.P.length - 1; i++) {
      const [x1, y1] = c.P[i], [x2, y2] = c.P[i + 1], dx = x2 - x1, dy = y2 - y1, LL = dx * dx + dy * dy;
      let t = LL ? ((x - x1) * dx + (y - y1) * dy) / LL : 0; t = Math.max(0, Math.min(1, t));
      const dd = Math.hypot(x - (x1 + t * dx), y - (y1 + t * dy));
      if (dd < best) { best = dd; at = c.cum[i] + t * Math.sqrt(LL); }
      if (dd > best + 3000) break;
    }
    return { at, d: best };
  };
  const pointAt = (c, s) => {
    let i = 1; while (i < c.cum.length - 1 && c.cum[i] < s) i++;
    const s0 = c.cum[i - 1], s1 = c.cum[i], t = s1 > s0 ? (s - s0) / (s1 - s0) : 0;
    return [c.path[i - 1][0] + (c.path[i][0] - c.path[i - 1][0]) * t, c.path[i - 1][1] + (c.path[i][1] - c.path[i - 1][1]) * t];
  };
  const bySeq = new Map(stops.map((s, k) => [String(s.SEQ), k]));
  buses.forEach((b, i) => {
    const mk = (tagoMapState.buses || [])[i];
    if (!mk || !mk.setLatLng) return;
    let k = bySeq.get(String(b.SEQ));
    if (k === undefined) k = stops.findIndex(s => String(s.BUSSTOP_ID) === String(b.CURR_STOP_ID));
    if (k < 0) return;
    const d = hasTurn && k >= turn ? 1 : 0;
    const c = prep(d); if (!c) return;
    const p0 = stopLatLng(stops[k]); if (!p0) return;
    const A = proj(c, p0);
    if (A.d > 80) return;
    const n = stops[k + 1] && (d === 0 ? k + 1 <= turn : true) ? stopLatLng(stops[k + 1]) : null;
    let s = A.at;
    if (n) { const B = proj(c, n); if (B.d <= 80 && B.at > A.at) s = A.at + (B.at - A.at) * 0.3; }
    mk.setLatLng(pointAt(c, s));
  });
}
(() => {
  // 버스 아이콘은 노선 선 바로 위, 가장 앞에
  const st = document.createElement("style");
  st.textContent = `#tagoMap .leaflet-marker-pane .tago-bus-mk{z-index:2000 !important;}`;
  document.head.appendChild(st);
  const d0 = tagoDrawBuses;
  tagoDrawBuses = function () { const r = d0.apply(this, arguments); try { tagoSnapBuses(); } catch {} return r; };
  const a0 = tagoApplyDir;
  tagoApplyDir = function () { const r = a0.apply(this, arguments); try { tagoSnapBuses(); } catch {} return r; };
})();

// 🔄 노선 화면의 「새로고침」: 노선을 다시 검색하지 않고 버스 위치만 갱신해요 (검색한 노선이 사라지지 않게)
document.addEventListener("click", e => {
  const btn = e.target.closest && e.target.closest('#tagoResult button[onclick^="tagoFindRoute"]');
  if (!btn || !tagoMapState.line || !document.getElementById("tagoStopList")) return;
  e.preventDefault(); e.stopImmediatePropagation();
  btn.disabled = true;
  Promise.resolve(tagoRefreshBuses()).finally(() => { btn.disabled = false; });
}, true);

// 🚌 버스 위치 보정: busLocationInfo의 SEQ는 정류장 순번이 아니에요 (링크 순번이라 정류장보다 몇 칸 앞서 보였음)
//    → 현재 정류장 ID(CURR_STOP_ID)로 노선 정류장 순서를 찾아 SEQ를 정류장 순번으로 바꿔 둬요. (도착 정보 '곧 도착'과 지도 위치가 일치)
function busFixSeq(list, stops) {
  if (!Array.isArray(list) || !Array.isArray(stops) || !stops.length) return;
  list.forEach(b => {
    if (b.__fixed) return;
    const raw = b.SEQ;
    const est = stops.findIndex(s => String(s.SEQ) === String(raw));
    const cand = [];
    stops.forEach((s, i) => { if (String(s.BUSSTOP_ID) === String(b.CURR_STOP_ID)) cand.push(i); });
    let k = -1;
    if (cand.length === 1) k = cand[0];
    else if (cand.length > 1) {
      const ref = est >= 0 ? est : Number(raw) || 0;
      const below = cand.filter(i => i <= ref + 2);
      k = below.length ? below[below.length - 1] : cand.reduce((a, c) => Math.abs(c - ref) < Math.abs(a - ref) ? c : a, cand[0]);
    }
    if (k >= 0) { b.RAW_SEQ = raw; b.SEQ = stops[k].SEQ; }
    b.__fixed = true;
  });
}
(() => {
  const c0 = callBis;
  callBis = async function (op, params) {
    const r = await c0.apply(this, arguments);
    if (op === "busLocationInfo" && params && params.LINE_ID != null) {
      try {
        const stops = await getLineStops(String(params.LINE_ID));
        busFixSeq(bisList(r, "BUSLOCATION_LIST"), stops);
      } catch {}
    }
    return r;
  };
})();

// 🚌 정류장 사이 버스 위치를 '남은 시간'으로 계산: 다음 정류장 도착 예정(분)으로 구간 진행률(%)을 구해 노선 선 위에 표시
//    (다음 정류장에 곧 도착하면 그 정류장 바로 앞, 막 출발했으면 지난 정류장 바로 뒤)
const BUS_SPEED_MPS = 4.2; // 시내버스 평균 진행 속도(정차 포함) 약 15km/h
function tagoSegLen(k) {
  // 노선 경로를 따라 정류장 k → k+1 사이 거리(m)
  const stops = tagoMapState.stops || [], turn = tagoSplit(stops), hasTurn = turn < stops.length - 1;
  const d = hasTurn && k >= turn ? 1 : 0;
  const g = (tagoMapState.dirLayers || [])[d];
  const a = stopLatLng(stops[k]), b = stopLatLng(stops[k + 1]);
  if (!a || !b) return 0;
  if (!g || !g.road) return tagoHv(a, b);
  const path = g.line.getLatLngs().map(p => [p.lat, p.lng]);
  const cs = Math.cos(35.15 * Math.PI / 180), M = 111320;
  const P = path.map(p => [p[1] * M * cs, p[0] * M]);
  const cum = [0]; for (let i = 1; i < P.length; i++) cum.push(cum[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
  const at = p => { const x = p[1] * M * cs, y = p[0] * M; let best = 1e12, s = 0; for (let i = 0; i < P.length - 1; i++) { const [x1, y1] = P[i], [x2, y2] = P[i + 1], dx = x2 - x1, dy = y2 - y1, LL = dx * dx + dy * dy; let t = LL ? ((x - x1) * dx + (y - y1) * dy) / LL : 0; t = Math.max(0, Math.min(1, t)); const dd = Math.hypot(x - (x1 + t * dx), y - (y1 + t * dy)); if (dd < best) { best = dd; s = cum[i] + t * Math.sqrt(LL); } } return s; };
  const L1 = at(b) - at(a);
  return L1 > 0 ? L1 : tagoHv(a, b);
}
async function tagoFetchProgress(list) {
  const stops = tagoMapState.stops || [];
  if (!list || !list.length || !stops.length || list.__prog) return;
  list.__prog = true;
  const turn = tagoSplit(stops);
  const bySeq = new Map(stops.map((s, k) => [String(s.SEQ), k]));
  const need = new Map(); // 다음 정류장 ID → 버스들
  list.forEach(b => {
    const k = bySeq.get(String(b.SEQ));
    if (k === undefined || !stops[k + 1]) return;
    b.__k = k;
    const nid = String(stops[k + 1].BUSSTOP_ID);
    if (!need.has(nid)) need.set(nid, []);
    need.get(nid).push(b);
  });
  const ids = [...need.keys()];
  for (let i = 0; i < ids.length; i += 4) {
    await Promise.all(ids.slice(i, i + 4).map(async nid => {
      try {
        const arr = bisList(await callBis("arriveInfo", { BUSSTOP_ID: nid }), "ARRIVE_LIST");
        need.get(nid).forEach(b => {
          const a = arr.find(x => String(x.BUS_ID) === String(b.BUS_ID)) || arr.find(x => String(x.LINE_ID) === String(b.LINE_ID) && Number(x.REMAIN_STOP) === 1);
          if (!a) return;
          const min = Number(a.REMAIN_MIN);
          const D = tagoSegLen(b.__k);
          // 구간 예상 소요(분) = 거리 ÷ 평균 속도 + 정차 30초, 진행률 = 1 − 남은 분 ÷ 구간 소요
          const segMin = D / (BUS_SPEED_MPS * 60) + 0.5;
          let pct = min <= 0 ? 0.9 : 1 - min / segMin;
          pct = Math.max(0.08, Math.min(0.9, pct));
          b.__pct = pct; b.__eta = min; b.__soon = min <= 1;
        });
      } catch {}
    }));
    if (tagoMapState.last !== list) return;
  }
  if (tagoMapState.last === list) { try { tagoSnapBuses(); } catch {} tagoBusPopups(); }
}
// 버스 말풍선에 '다음 정류장까지' 정보 추가
function tagoBusPopups() {
  const stops = tagoMapState.stops || [];
  (tagoMapState.last || []).forEach((b, i) => {
    const mk = (tagoMapState.buses || [])[i];
    if (!mk || !mk.getPopup || b.__pct == null) return;
    const p = mk.getPopup(); if (!p) return;
    const base = String(p.getContent()).replace(/<div class="bus-prog"[\s\S]*$/, "");
    const nx = stops[b.__k + 1];
    p.setContent(base + `<div class="bus-prog" style="margin-top:6px;font-size:12.5px;">➡ ${esc(nx ? nx.BUSSTOP_NAME : "")}까지 ${b.__soon ? "<b style='color:#d6303f'>곧 도착</b>" : `약 <b>${b.__eta}분</b>`} · 구간 ${Math.round(b.__pct * 100)}% 지점</div>`);
  });
}
// 위치 계산: 진행률(%)이 있으면 그 지점에, 없으면 지난 정류장 바로 뒤에
tagoSnapBuses = (function () {
  return function () {
    const m = tagoMapState.map, L2 = tagoMapState.dirLayers, stops = tagoMapState.stops || [], buses = tagoMapState.last || [];
    if (!m || !L2 || !stops.length) return;
    const turn = tagoSplit(stops), hasTurn = turn < stops.length - 1;
    const cs = Math.cos(35.15 * Math.PI / 180), M = 111320;
    const cache = {};
    const prep = d => {
      if (cache[d]) return cache[d];
      const g = L2[d]; if (!g || !g.road) return null;
      const path = g.line.getLatLngs().map(p => [p.lat, p.lng]);
      const P = path.map(p => [p[1] * M * cs, p[0] * M]);
      const cum = [0]; for (let i = 1; i < P.length; i++) cum.push(cum[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
      return (cache[d] = { path, P, cum });
    };
    const proj = (c, p) => {
      const x = p[1] * M * cs, y = p[0] * M;
      let best = 1e12, at = 0;
      for (let i = 0; i < c.P.length - 1; i++) {
        const [x1, y1] = c.P[i], [x2, y2] = c.P[i + 1], dx = x2 - x1, dy = y2 - y1, LL = dx * dx + dy * dy;
        let t = LL ? ((x - x1) * dx + (y - y1) * dy) / LL : 0; t = Math.max(0, Math.min(1, t));
        const dd = Math.hypot(x - (x1 + t * dx), y - (y1 + t * dy));
        if (dd < best) { best = dd; at = c.cum[i] + t * Math.sqrt(LL); }
      }
      return { at, d: best };
    };
    const pointAt = (c, s) => {
      let i = 1; while (i < c.cum.length - 1 && c.cum[i] < s) i++;
      const s0 = c.cum[i - 1], s1 = c.cum[i], t = s1 > s0 ? (s - s0) / (s1 - s0) : 0;
      return [c.path[i - 1][0] + (c.path[i][0] - c.path[i - 1][0]) * t, c.path[i - 1][1] + (c.path[i][1] - c.path[i - 1][1]) * t];
    };
    const bySeq = new Map(stops.map((s, k) => [String(s.SEQ), k]));
    buses.forEach((b, i) => {
      const mk = (tagoMapState.buses || [])[i];
      if (!mk || !mk.setLatLng) return;
      let k = bySeq.get(String(b.SEQ));
      if (k === undefined) k = stops.findIndex(s => String(s.BUSSTOP_ID) === String(b.CURR_STOP_ID));
      if (k < 0) return;
      const d = hasTurn && k >= turn ? 1 : 0;
      const a = stopLatLng(stops[k]);
      const n = stops[k + 1] && (d === 0 ? k + 1 <= turn : true) ? stopLatLng(stops[k + 1]) : null;
      const pct = b.__pct != null ? b.__pct : 0.1;
      const c = prep(d);
      if (c && a) {
        const A = proj(c, a);
        if (A.d <= 80) {
          let s = A.at;
          if (n) { const B = proj(c, n); if (B.d <= 80 && B.at > A.at) s = A.at + (B.at - A.at) * pct; }
          mk.setLatLng(pointAt(c, s)); return;
        }
      }
      if (a && n) mk.setLatLng([a[0] + (n[0] - a[0]) * pct, a[1] + (n[1] - a[1]) * pct]);
    });
  };
})();
(() => {
  const d0 = tagoDrawBuses;
  tagoDrawBuses = function (buses) {
    const r = d0.apply(this, arguments);
    const list = tagoMapState.last;
    if (list && !list.__prog) tagoFetchProgress(list);
    else tagoBusPopups();
    return r;
  };
})();

// 📡 실제 GPS 버스 위치: 국토부 TAGO 버스위치정보(노선ID = KJB + 광주 노선ID)에서 차량별 GPS 좌표를 받아
//    지도에는 실제 GPS 위치(노선 선 위로 맞춤)로, 목록에는 GPS 기준 현재 정류장으로 표시해요. (네이버·카카오와 같은 방식)
async function tagoGpsFetch(lineId) {
  try {
    const items = await callTago("/1613000/BusLcInfoInqireService", "getRouteAcctoBusLcList", { cityCode: "24", routeId: "KJB" + lineId, numOfRows: 100, pageNo: 1 });
    return Array.isArray(items) ? items : [];
  } catch { return []; }
}
(() => {
  const c0 = callBis;
  callBis = async function (op, params) {
    if (op !== "busLocationInfo" || !params || params.LINE_ID == null) return c0.apply(this, arguments);
    const [r, gps] = await Promise.all([c0.apply(this, arguments), tagoGpsFetch(String(params.LINE_ID))]);
    try {
      const stops = await getLineStops(String(params.LINE_ID));
      const byCar = new Map(gps.map(g => [String(g.vehicleno), g]));
      bisList(r, "BUSLOCATION_LIST").forEach(b => {
        const g = byCar.get(String(b.CARNO));
        if (!g || !Number(g.gpslati) || !Number(g.gpslong)) return;
        b.__gps = [Number(g.gpslati), Number(g.gpslong)];
        // GPS 기준 현재 정류장(nodeord)이 정류장 ID와 맞으면 그걸로 (BIS보다 더 최신)
        const k = Number(g.nodeord) - 1;
        const nid = String(g.nodeid || "").replace(/^KJB/, "");
        const cur = stops.findIndex(s => String(s.SEQ) === String(b.SEQ));
        if (stops[k] && String(stops[k].BUSSTOP_ID) === nid && (cur < 0 || Math.abs(k - cur) <= 4)) b.SEQ = stops[k].SEQ;
      });
    } catch {}
    return r;
  };
})();
// 위치 표시: GPS가 있으면 GPS를 노선 선 위로 맞춰서, 없으면 기존 방식(남은 시간 진행률)으로
(() => {
  const s0 = tagoSnapBuses;
  tagoSnapBuses = function () {
    s0.apply(this, arguments);
    const L2 = tagoMapState.dirLayers, stops = tagoMapState.stops || [], buses = tagoMapState.last || [];
    if (!L2 || !stops.length) return;
    const turn = tagoSplit(stops), hasTurn = turn < stops.length - 1;
    const cs = Math.cos(35.15 * Math.PI / 180), M = 111320;
    const bySeq = new Map(stops.map((s, k) => [String(s.SEQ), k]));
    buses.forEach((b, i) => {
      const mk = (tagoMapState.buses || [])[i];
      if (!mk || !mk.setLatLng || !b.__gps) return;
      const k = bySeq.get(String(b.SEQ));
      const d = hasTurn && k >= turn ? 1 : 0;
      const g = L2[d];
      let best = null;
      if (g) {
        const path = g.line.getLatLngs();
        const x = b.__gps[1] * M * cs, y = b.__gps[0] * M;
        let bd = 1e12;
        for (let j = 0; j < path.length - 1; j++) {
          const x1 = path[j].lng * M * cs, y1 = path[j].lat * M, x2 = path[j + 1].lng * M * cs, y2 = path[j + 1].lat * M;
          const dx = x2 - x1, dy = y2 - y1, LL = dx * dx + dy * dy;
          let t = LL ? ((x - x1) * dx + (y - y1) * dy) / LL : 0; t = Math.max(0, Math.min(1, t));
          const dd = Math.hypot(x - (x1 + t * dx), y - (y1 + t * dy));
          if (dd < bd) { bd = dd; best = [path[j].lat + (path[j + 1].lat - path[j].lat) * t, path[j].lng + (path[j + 1].lng - path[j].lng) * t]; }
        }
        if (bd > 120) best = null;
      }
      mk.setLatLng(best || b.__gps);
      b.__onGps = true;
    });
  };
})();
// 말풍선: GPS 위치 표시 문구
(() => {
  const p0 = tagoBusPopups;
  tagoBusPopups = function () {
    p0.apply(this, arguments);
    (tagoMapState.last || []).forEach((b, i) => {
      const mk = (tagoMapState.buses || [])[i];
      if (!mk || !mk.getPopup || !b.__gps) return;
      const p = mk.getPopup(); if (!p) return;
      const c = String(p.getContent()).replace(/ · 구간 \d+% 지점/, "");
      p.setContent(c.includes("bus-gps") ? c : c + `<div class="bus-gps" style="margin-top:4px;font-size:12px;color:#0a7d45;">📡 실시간 GPS 위치</div>`);
    });
  };
})();
// 왼쪽 정류장을 누르면 지도도 그 정류장으로 확대해서 이동
(() => {
  const a0 = tagoStopArr;
  tagoStopArr = function (k) {
    const r = a0.apply(this, arguments);
    try {
      const m = tagoMapState.map, s = (tagoMapState.stops || [])[k], p = s && stopLatLng(s);
      if (m && p && m.setView) {
        tagoMapState.userView = true;
        m.setView(p, Math.max(m.getZoom ? m.getZoom() : 17, 17), { animate: true });
        // 그 정류장 표지판 말풍선(도착 정보)도 열기
        const g = (tagoMapState.dirLayers || []).find(x => x && m.hasLayer(x.stops));
        if (g) g.stops.eachLayer(mk => { const ll = mk.getLatLng && mk.getLatLng(); if (ll && Math.abs(ll.lat - p[0]) < 1e-7 && Math.abs(ll.lng - p[1]) < 1e-7 && mk.openPopup) mk.openPopup(); });
      }
    } catch {}
    return r;
  };
})();
// 넓은 화면: 왼쪽은 정류장 목록 부분에만 스크롤바가 생기게
//  (노선 카드를 화면 위쪽에 맞추고, 정류장 목록 높이를 남은 화면 높이로 고정)
function tagoFitListHeight(first) {
  const list = document.getElementById("tagoStopList");
  if (!list) return;
  if (!document.body.classList.contains("split-on")) { list.style.maxHeight = ""; list.style.overflowY = ""; return; }
  const card = list.closest(".card") || document.getElementById("tagoResult") || list;
  const offset = list.getBoundingClientRect().top - card.getBoundingClientRect().top;
  const after = Math.min(140, Math.max(0, card.getBoundingClientRect().bottom - list.getBoundingClientRect().bottom));
  const h = Math.max(260, window.innerHeight - offset - after - 20);
  list.style.maxHeight = h + "px";
  list.style.overflowY = "auto";
  list.style.overscrollBehavior = "contain";
  if (first) {
    const y = card.getBoundingClientRect().top + window.scrollY - 8;
    if (Math.abs(window.scrollY - y) > 4) window.scrollTo({ top: y, behavior: "smooth" });
  }
}
(() => {
  const st = document.createElement("style");
  st.textContent = `body.split-on #tagoStopList{scrollbar-width:thin;border-top:1px solid #eef0f2;border-bottom:1px solid #eef0f2;padding-right:4px;}`;
  document.head.appendChild(st);
  const r0 = tagoRenderList;
  tagoRenderList = function () {
    const r = r0.apply(this, arguments);
    const line = tagoMapState.line, first = line && tagoMapState.__fitLine !== line.LINE_ID;
    if (first) tagoMapState.__fitLine = line.LINE_ID;
    setTimeout(() => tagoFitListHeight(first), 0);
    return r;
  };
  window.addEventListener("resize", () => setTimeout(tagoFitListHeight, 50));
  setInterval(() => { if (document.getElementById("tagoStopList")) tagoFitListHeight(); }, 2000);
})();

// 🏷 노선 지도: 정류장 번호(ARS)와 정류장 이름을 마우스를 올리지 않아도 항상 표시 (고른 방면 정류장)
//    지도를 많이 축소하면(14 미만) 글씨가 겹치지 않도록 기점·종점만 표시해요.
(() => {
  const st = document.createElement("style");
  st.textContent = `
.leaflet-tooltip.tg-stoplbl{background:rgba(255,255,255,.96);border:1px solid #c9d1db;border-radius:6px;padding:1px 6px;box-shadow:0 1px 3px rgba(0,0,0,.18);font-size:12px;line-height:1.35;color:#111827;font-weight:700;white-space:nowrap;pointer-events:none;}
.leaflet-tooltip.tg-stoplbl:before{display:none;}
.leaflet-tooltip.tg-stoplbl .ars{color:#0b5cad;font-weight:800;margin-right:4px;}
.leaflet-tooltip.tg-stoplbl.key{background:#111827;color:#fff;border-color:#111827;}
.leaflet-tooltip.tg-stoplbl.key .ars{color:#9cd2ff;}
.tg-lbl-lo .leaflet-tooltip.tg-stoplbl:not(.key){display:none;}`;
  document.head.appendChild(st);
  function labelAll() {
    const m = tagoMapState.map, L2 = tagoMapState.dirLayers, stops = tagoMapState.stops || [];
    if (!m || !L2 || !stops.length || !m.getContainer) return;
    const turn = tagoSplit(stops), hasTurn = turn < stops.length - 1;
    const parts = hasTurn ? [[0, turn], [turn, stops.length - 1]] : [[0, stops.length - 1]];
    L2.forEach((g, d) => {
      if (!g || g.__lbl || !parts[d]) return;
      const [a, b] = parts[d];
      const byPos = new Map();
      for (let k = a; k <= b; k++) { const p = stopLatLng(stops[k]); if (p) byPos.set(p[0].toFixed(6) + "," + p[1].toFixed(6), k); }
      g.stops.eachLayer(mk => {
        if (!mk.getLatLng) return;
        const ll = mk.getLatLng(), k = byPos.get(ll.lat.toFixed(6) + "," + ll.lng.toFixed(6));
        if (k === undefined) return;
        const s = stops[k], key = k === a || k === b;
        const tag = k === 0 || k === a ? " (기점)" : k === b ? " (종점)" : "";
        mk.unbindTooltip();
        mk.bindTooltip(`${s.ARS_ID ? `<span class="ars">${esc(s.ARS_ID)}</span>` : ""}${esc(s.BUSSTOP_NAME)}${tag}`,
          { permanent: true, direction: "right", offset: [6, key ? -20 : -14], className: "tg-stoplbl" + (key ? " key" : ""), interactive: false });
      });
      g.__lbl = true;
    });
    const zoomCls = () => m.getContainer().classList.toggle("tg-lbl-lo", m.getZoom() < 14);
    if (!m.__lblZoom) { m.__lblZoom = true; m.on("zoomend", zoomCls); }
    zoomCls();
  }
  const a0 = tagoApplyDir;
  tagoApplyDir = function () { const r = a0.apply(this, arguments); try { labelAll(); } catch {} return r; };
})();

// 정류장 목록 높이 다시 맞춤(넓은 화면에서 목록 칸을 더 크게, 노선을 처음 열 때 노선 카드를 화면 위로)
function tagoFitListHeight(first) {
  const list = document.getElementById("tagoStopList");
  if (!list) return;
  if (!document.body.classList.contains("split-on")) { list.style.maxHeight = ""; list.style.overflowY = ""; return; }
  const card = list.closest(".card") || document.getElementById("tagoResult") || list;
  const offset = list.getBoundingClientRect().top - card.getBoundingClientRect().top;
  const after = Math.min(50, Math.max(0, card.getBoundingClientRect().bottom - list.getBoundingClientRect().bottom));
  const h = Math.max(260, window.innerHeight - offset - after - 20);
  list.style.maxHeight = h + "px";
  list.style.overflowY = "auto";
  list.style.overscrollBehavior = "contain";
  if (first) {
    const y = card.getBoundingClientRect().top + window.scrollY - 8;
    if (Math.abs(window.scrollY - y) > 4) window.scrollTo({ top: y, behavior: "smooth" });
  }
}
(() => {
  const r0 = tagoRenderList;
  tagoRenderList = function () {
    const r = r0.apply(this, arguments);
    const line = tagoMapState.line;
    if (line && document.body.classList.contains("split-on") && tagoMapState.__fitLine2 !== line.LINE_ID) { tagoMapState.__fitLine2 = line.LINE_ID; setTimeout(() => tagoFitListHeight(true), 300); }
    return r;
  };
})();

// 🔄 노선 화면: '새로고침' 버튼을 방면 선택(출발 방면 탭) 바로 위로 옮김
function tagoMoveRefreshBtn() {
  const res = document.getElementById("tagoResult");
  if (!res) return;
  const btn = res.querySelector('button[onclick^="tagoFindRoute"]');
  if (!btn || btn.closest("#tagoRefBar")) return;
  const tabs = document.getElementById("tagoDirTabs");
  const anchor = tabs || (document.getElementById("tagoStopList") || {}).previousElementSibling;
  if (!anchor || !anchor.parentNode) return;
  const bar = document.createElement("div");
  bar.id = "tagoRefBar";
  bar.style.cssText = "display:flex;justify-content:flex-end;align-items:center;gap:8px;margin:10px 0 0;";
  btn.classList.add("secondary");
  btn.style.cssText = "min-height:36px;padding:6px 14px;font-weight:700;";
  bar.appendChild(btn);
  anchor.parentNode.insertBefore(bar, anchor);
  // 남은 줄(지도로 보기)이 비면 여백만 남지 않게
  const row = res.querySelector("#tagoMapBtn") && res.querySelector("#tagoMapBtn").parentNode;
  if (row && row.children.length === 0) row.remove();
}
(() => {
  const st = document.createElement("style");
  st.textContent = `#tagoRefBar + #tagoDirTabs{margin-top:6px !important;}`;
  document.head.appendChild(st);
  const r0 = tagoRenderList;
  tagoRenderList = function () { const r = r0.apply(this, arguments); try { tagoMoveRefreshBtn(); } catch {} return r; };
})();

// 🚏 정류장 정보: 네이버 지도 스타일(정류장 이름 · 번호 · 방면 / 실시간 버스정보 / 노선 종류 배지 · 번호 · 방향 · 도착시간)
const NV_KIND_NAME = { "1": "급행", "2": "간선", "3": "지선", "4": "마을", "5": "공항" };
const NV_KIND_BG = { "1": "#e5484d", "2": "#5b6cf0", "3": "#3aa23a", "4": "#e8892b", "5": "#7c3aed" };
(() => {
  const st = document.createElement("style");
  st.textContent = `
.nvs{width:290px;max-width:100%;font-size:14px;color:#111;}
.nvs-h{padding:2px 2px 10px;}
.nvs-name{font-size:19px;font-weight:800;letter-spacing:-.3px;line-height:1.3;}
.nvs-sub{font-size:12.5px;color:#777;margin-top:3px;}
.nvs-bar{display:flex;align-items:center;justify-content:space-between;background:#f5f6f8;border-top:1px solid #e6e8eb;border-bottom:1px solid #e6e8eb;padding:7px 10px;margin:0 -2px;font-size:12.5px;color:#333;font-weight:600;}
.nvs-bar .t{color:#888;font-weight:400;display:flex;align-items:center;gap:6px;}
.nvs-ref{border:none;background:none;cursor:pointer;font-size:16px;line-height:1;padding:2px;color:#444;}
.nvs-ref:hover{color:#1f6feb;}
.nvs-list{max-height:300px;overflow-y:auto;margin:0 -2px;overscroll-behavior:contain;}
.nvs-row{display:flex;align-items:center;gap:8px;padding:10px 10px;border-bottom:1px solid #eef0f2;}
.nvs-row.me{background:#eef5ff;}
.nvs-l{flex:1;min-width:0;}
.nvs-top{display:flex;align-items:center;gap:6px;}
.nvs-kind{display:inline-block;font-size:10.5px;font-weight:700;color:#fff;border-radius:3px;padding:1px 5px;line-height:1.5;flex:none;}
.nvs-no{font-size:16px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
.nvs-dir{font-size:12.5px;color:#777;margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
.nvs-r{text-align:right;flex:none;font-size:13px;line-height:1.45;}
.nvs-min{color:#e03131;font-weight:700;}
.nvs-min.soon{color:#e03131;}
.nvs-st{color:#999;font-size:11.5px;margin-left:3px;}
.nvs-none{color:#666;}
.nvs-empty{padding:16px 10px;color:#888;font-size:13px;}
.nvs-foot{padding:8px 10px 0;font-size:12.5px;}
.tg-arr .nvs{width:auto;}
.tg-arr .nvs-list{max-height:none;}`;
  document.head.appendChild(st);
})();
function nvsKind(a) {
  let k = a.LINE_KIND;
  if (k == null || k === "") { const l = (state.lines || []).find(x => String(x.LINE_ID) === String(a.LINE_ID) || x.LINE_NAME === a.LINE_NAME); k = l && l.LINE_KIND; }
  return String(k || "2");
}
function nvsArrText(a) {
  if (!a) return `<span class="nvs-none">정보없음</span>`;
  const soon = String(a.ARRIVE_FLAG) === "1" || Number(a.REMAIN_MIN) <= 1;
  return `<span class="nvs-min${soon ? " soon" : ""}">${soon ? "곧 도착" : `${esc(a.REMAIN_MIN)}분`}</span><span class="nvs-st">${esc(a.REMAIN_STOP)}정거장 전</span>`;
}
// 같은 노선·같은 방향은 한 줄로 묶고, 첫 번째/두 번째 버스 도착을 보여줘요
function nvsRowsHtml(list, curLine) {
  const groups = new Map();
  list.slice().sort((a, b) => Number(a.REMAIN_MIN) - Number(b.REMAIN_MIN)).forEach(a => {
    const key = (a.LINE_ID || a.LINE_NAME) + "|" + (a.DIR_END || "");
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(a);
  });
  const rows = [...groups.values()];
  const isMe = a => curLine && (String(a.LINE_ID) === String(curLine.LINE_ID) || String(a.LINE_NAME).replace(/\s/g, "") === String(curLine.LINE_NAME).replace(/\s/g, ""));
  rows.sort((x, y) => (isMe(y[0]) - isMe(x[0])) || (Number(x[0].REMAIN_MIN) - Number(y[0].REMAIN_MIN)));
  if (!rows.length) return `<div class="nvs-empty">지금 이 정류장으로 오는 버스 정보가 없어요.<br>(운행 시간이 아니거나 정보 없음)</div>`;
  return rows.map(g => {
    const a = g[0], k = nvsKind(a);
    return `<div class="nvs-row${isMe(a) ? " me" : ""}">
      <div class="nvs-l">
        <div class="nvs-top"><span class="nvs-kind" style="background:${NV_KIND_BG[k] || "#5b6cf0"};">${NV_KIND_NAME[k] || "시내"}</span><span class="nvs-no">${esc(a.LINE_NAME)}</span>${String(a.LOW_BUS) === "1" ? `<span title="저상버스" style="font-size:12px;">♿</span>` : ""}</div>
        <div class="nvs-dir">${a.DIR_END ? `${esc(a.DIR_END)} 방향` : "&nbsp;"}</div>
      </div>
      <div class="nvs-r"><div>${nvsArrText(g[0])}</div><div>${nvsArrText(g[1])}</div></div>
    </div>`;
  }).join("");
}
function nvsNow() {
  const d = new Date(), p = n => String(n).padStart(2, "0");
  return `${p(d.getMonth() + 1)}/${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}
// 지도 정류장 말풍선
stopPopupHtml = function (s) {
  s = s || {};
  if (s.BUSSTOP_ID != null) setTimeout(() => fillPopupArrivals(s.BUSSTOP_ID), 30);
  const st = state.stationById.get(String(s.BUSSTOP_ID)) || s;
  const ars = st.ARS_ID || s.ARS_ID, nx = st.NEXT_BUSSTOP || s.NEXT_BUSSTOP;
  return `<div class="nvs">
    <div class="nvs-h"><div class="nvs-name">${esc(st.BUSSTOP_NAME || s.BUSSTOP_NAME || "")}</div>
      <div class="nvs-sub">${ars ? esc(ars) : "번호 없음"}${nx ? ` <span style="color:#ccc;">|</span> ${esc(nx)} 방면` : ""}</div></div>
    <div class="nvs-bar"><span>실시간 버스정보</span><span class="t"><span data-nvs-time>${nvsNow()}</span><button type="button" class="nvs-ref" title="새로고침" onclick="event.stopPropagation();fillPopupArrivals('${esc(String(s.BUSSTOP_ID))}',true)">⟳</button></span></div>
    <div class="nvs-list" data-popup-arrive="${esc(s.BUSSTOP_ID)}"><div class="nvs-empty">도착 정보 불러오는 중...</div></div>
  </div>`;
};
const NVS_ARR = new Map(); // 같은 정류장 도착정보를 짧은 시간에 두 번 부르지 않도록
function nvsArrivals(stopId, force) {
  const c = NVS_ARR.get(stopId);
  if (!force && c && Date.now() - c.t < 4000) return c.p;
  const p = (async () => state.usingMock ? MOCK.arrivals : bisList(await callBis("arriveInfo", { BUSSTOP_ID: stopId }), "ARRIVE_LIST"))();
  NVS_ARR.set(stopId, { t: Date.now(), p });
  p.catch(() => NVS_ARR.delete(stopId));
  return p;
}
fillPopupArrivals = async function (stopId, force) {
  stopId = String(stopId);
  const sel = `[data-popup-arrive="${CSS.escape(stopId)}"]`;
  if (!document.querySelector(sel)) return;
  let html;
  try {
    const list = await nvsArrivals(stopId, force);
    const cur = tagoMapState && tagoMapState.line && document.getElementById("tagoStopList") ? tagoMapState.line : null;
    const inMain = [...document.querySelectorAll(sel)].some(b => b.closest("#map, #nearbyStops"));
    html = nvsRowsHtml(list, cur) + (inMain ? `<div class="nvs-foot"><a href="#" data-jump-stop="${esc(stopId)}">전체 도착정보 보기 →</a></div>` : "");
  } catch (err) {
    html = `<div class="nvs-empty" style="color:#d6303f;">${esc(err.message || "도착 정보를 불러오지 못했어요")}</div>`;
  }
  // 기다리는 동안 말풍선이 다시 그려졌을 수 있으니 지금 있는 칸을 다시 찾아서 채움
  document.querySelectorAll(sel).forEach(b => {
    b.innerHTML = html;
    const t = b.parentNode && b.parentNode.querySelector("[data-nvs-time]");
    if (t) t.textContent = nvsNow();
  });
  nvsPanPopup();
};
// 말풍선 내용이 채워진 뒤 말풍선이 지도 밖으로 잘리지 않게 지도를 살짝 옮김
function nvsPanPopup() {
  [tagoMapState && tagoMapState.map, typeof mapState !== "undefined" && mapState.map].forEach(m => {
    const p = m && m._popup;
    if (!p || !p.isOpen || !p.isOpen()) return;
    setTimeout(() => { try { p._updateLayout(); p._updatePosition(); p._adjustPan(); } catch {} }, 60);
  });
}
(() => {
  // 정류장 목록에서 누를 때: 지도 이동이 끝난 뒤 한 번 더 맞춤
  const a0 = tagoStopArr;
  tagoStopArr = function () { const r = a0.apply(this, arguments); setTimeout(nvsPanPopup, 500); return r; };
  // '검색 결과로' 옆 새로고침 버튼 숨김
  const st = document.createElement("style");
  st.textContent = `#easyDetailCard button[onclick="easyRefresh()"]{display:none !important;}`;
  document.head.appendChild(st);
})();
// 왼쪽 노선 목록에서 정류장을 눌렀을 때 펼쳐지는 도착 정보도 같은 모양으로
tagoLoadArr = async function (k) {
  const s = tagoMapState.stops[k], line = tagoMapState.line;
  const boxes = [...document.querySelectorAll(`#tagoStopList [data-arr="${k}"]`)];
  if (!s || !boxes.length) return;
  boxes.forEach(b => { b.closest(".tg-stop").querySelector(".tg-more").textContent = "닫기 ▴"; if (!b.innerHTML) b.innerHTML = `<span class="muted" style="font-size:13px;">도착 정보 확인 중...</span>`; });
  let html;
  try {
    const list = state.usingMock ? MOCK.arrivals : bisList(await callBis("arriveInfo", { BUSSTOP_ID: s.BUSSTOP_ID }), "ARRIVE_LIST");
    html = `<div class="nvs" onclick="event.stopPropagation()" style="margin-top:6px;border:1px solid #e6e8eb;border-radius:10px;overflow:hidden;background:#fff;">
      <div class="nvs-bar" style="margin:0;border-top:none;"><span>실시간 버스정보</span><span class="t">${nvsNow()}<button type="button" class="nvs-ref" title="새로고침" onclick="event.stopPropagation();tagoLoadArr(${k})">⟳</button></span></div>
      <div class="nvs-list" style="margin:0;">${nvsRowsHtml(list, line)}</div>
    </div>`;
  } catch (e) {
    html = `<span class="error" style="font-size:13px;">도착 정보를 불러오지 못했어요. ${esc(e.message || "")}</span>`;
  }
  if (tagoMapState.open && tagoMapState.open.has(k)) boxes.forEach(b => { if (b.isConnected) b.innerHTML = html; });
};

// 🚌 지도 버스 아이콘 말풍선: 정류장 말풍선과 같은 깔끔한 모양으로
(() => {
  const st = document.createElement("style");
  st.textContent = `
.nvb{width:260px;max-width:100%;font-size:14px;color:#111;}
.nvb-h{display:flex;align-items:center;gap:8px;padding:2px 2px 8px;}
.nvb-ic{width:34px;height:34px;border-radius:50%;display:flex;align-items:center;justify-content:center;color:#fff;font-size:18px;flex:none;}
.nvb-no{font-size:19px;font-weight:800;letter-spacing:-.3px;line-height:1.2;}
.nvb-car{font-size:12.5px;color:#777;margin-top:2px;}
.nvb-rows{margin:0 -2px;}
.nvb-row{display:flex;justify-content:space-between;align-items:center;gap:10px;padding:8px 10px;border-bottom:1px solid #eef0f2;font-size:13.5px;}
.nvb-row .k{color:#888;flex:none;font-size:12.5px;}
.nvb-row .v{font-weight:700;text-align:right;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
.nvb-red{color:#e03131;}
.nvb-src{padding:7px 10px 0;font-size:12px;color:#0a7d45;}
.nvb-src.est{color:#999;}`;
  document.head.appendChild(st);
})();
tagoBusPopups = function () {
  const stops = tagoMapState.stops || [], line = tagoMapState.line;
  if (!line || !stops.length) return;
  const turn = tagoSplit(stops), hasTurn = turn < stops.length - 1;
  const bySeq = new Map(stops.map((s, k) => [String(s.SEQ), k]));
  const kind = String(line.LINE_KIND || "2");
  (tagoMapState.last || []).forEach((b, i) => {
    const mk = (tagoMapState.buses || [])[i];
    if (!mk || !mk.getPopup || !mk.getPopup()) return;
    let k = bySeq.get(String(b.SEQ));
    if (k === undefined) k = stops.findIndex(s => String(s.BUSSTOP_ID) === String(b.CURR_STOP_ID));
    const d = hasTurn && k >= turn ? 1 : 0;
    const cur = stops[k], nx = k >= 0 && (d === 1 || k + 1 <= turn) ? stops[k + 1] : null;
    const end = d ? stops[stops.length - 1] : stops[turn];
    const color = (typeof TAGO_DIR_COLOR !== "undefined" && TAGO_DIR_COLOR[d]) || NV_KIND_BG[kind] || "#1f6feb";
    const eta = b.__soon ? `<span class="nvb-red">곧 도착</span>` : b.__eta != null ? `<span class="nvb-red">약 ${esc(b.__eta)}분</span>` : "";
    mk.getPopup().setContent(`<div class="nvb">
      <div class="nvb-h"><span class="nvb-ic" style="background:${color};">🚌</span>
        <div style="min-width:0;"><div class="nvb-no"><span class="nvs-kind" style="background:${NV_KIND_BG[kind] || "#5b6cf0"};vertical-align:3px;margin-right:5px;">${NV_KIND_NAME[kind] || "시내"}</span>${esc(line.LINE_NAME)}</div>
        <div class="nvb-car">${esc(b.CARNO || "운행 버스")}${String(b.LOW_BUS) === "1" ? " · ♿ 저상버스" : ""}</div></div></div>
      <div class="nvs-bar"><span>실시간 버스 위치</span><span class="t">${nvsNow()}</span></div>
      <div class="nvb-rows">
        <div class="nvb-row"><span class="k">방면</span><span class="v">${esc(end ? end.BUSSTOP_NAME : "-")} 방면</span></div>
        <div class="nvb-row"><span class="k">지난 정류장</span><span class="v">${esc(cur ? cur.BUSSTOP_NAME : "-")}</span></div>
        ${nx ? `<div class="nvb-row"><span class="k">다음 정류장</span><span class="v">${esc(nx.BUSSTOP_NAME)}${eta ? ` · ${eta}` : ""}</span></div>` : `<div class="nvb-row"><span class="k">다음 정류장</span><span class="v">종점 도착</span></div>`}
      </div>
      <div class="nvb-src${b.__gps ? "" : " est"}">${b.__gps ? "📡 실시간 GPS 위치" : "예상 위치 (GPS 정보 없음)"}</div>
    </div>`);
  });
};
(() => {
  // 버스를 다시 그린 뒤에도 바로 새 말풍선 모양이 되도록
  const d0 = tagoDrawBuses;
  tagoDrawBuses = function () { const r = d0.apply(this, arguments); try { tagoBusPopups(); } catch {} return r; };
})();

// 🚌 왼쪽 노선 목록: 정류장을 지난 버스는 정류장 동그라미가 아니라 다음 정류장 쪽 선 위에 표시
(() => {
  const st = document.createElement("style");
  st.textContent = `
#tagoStopList .tg-stop{overflow:visible;}
#tagoStopList .tg-segbus{position:absolute;left:10px;width:28px;height:28px;border-radius:50%;background:#d6303f;border:2px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,.35);
  display:flex;align-items:center;justify-content:center;font-size:14px;transform:translateY(-50%);z-index:3;pointer-events:none;transition:top .6s ease;}`;
  document.head.appendChild(st);
})();
function tagoListBusOnSeg() {
  const box = document.getElementById("tagoStopList");
  const stops = tagoMapState.stops || [];
  if (!box || !stops.length) return;
  const busAt = tagoBusAt();
  const turn = tagoSplit(stops), hasTurn = turn < stops.length - 1;
  box.querySelectorAll(".tg-stop").forEach(row => {
    const k = Number(row.dataset.k);
    const bs = busAt.get(k) || [];
    const node = row.querySelector(".tg-node");
    const isEnd = row.classList.contains("last") || k === stops.length - 1 || (hasTurn && k === turn && !row.classList.contains("first"));
    let seg = row.querySelector(".tg-segbus");
    if (!bs.length || isEnd) { if (seg) seg.remove(); return; }
    // 정류장 동그라미는 원래 모양으로, 버스는 선 위(지난 정류장과 다음 정류장 사이)에
    if (node) { node.classList.remove("bus"); node.textContent = ""; }
    const p = bs[0].__pct != null ? bs[0].__pct : 0.3;
    const pct = Math.max(0.3, Math.min(0.8, p));
    if (!seg) { seg = document.createElement("span"); seg.className = "tg-segbus"; seg.textContent = "🚌"; row.appendChild(seg); }
    seg.style.top = `calc(50% + ${Math.round(pct * 100)}%)`;
    row.querySelectorAll(".tg-bus").forEach((e, i) => {
      const x = bs[i];
      if (x) e.textContent = `🚌 이 정류장 지남 · ${x.CARNO || "운행 버스"}${String(x.LOW_BUS) === "1" ? " ♿" : ""}`;
    });
  });
}
(() => {
  const r0 = tagoRenderList;
  tagoRenderList = function () { const r = r0.apply(this, arguments); try { tagoListBusOnSeg(); } catch {} return r; };
  const p0 = tagoBusPopups;
  tagoBusPopups = function () { const r = p0.apply(this, arguments); try { tagoListBusOnSeg(); } catch {} return r; };
})();

// 🎨 노선 방면 탭: 고른 탭은 탭 전체를 그 방면 색으로 채움 (① 파랑 · ② 주황)
(() => {
  const st = document.createElement("style");
  st.textContent = `
#tagoDirTabs .nv-tab{background:#f1f3f5 !important;color:#495057 !important;border:1.5px solid #dee2e6 !important;border-bottom-width:1.5px !important;transition:background .2s,color .2s,box-shadow .2s;}
#tagoDirTabs .nv-tab[data-d="0"]{--tc:${TAGO_DIR_COLOR[0]};}
#tagoDirTabs .nv-tab[data-d="1"]{--tc:${TAGO_DIR_COLOR[1]};}
#tagoDirTabs .nv-tab:hover{border-color:var(--tc,#1f6feb) !important;color:var(--tc,#1f6feb) !important;}
#tagoDirTabs .nv-tab.on{background:var(--tc,#1f6feb) !important;color:#fff !important;border-color:var(--tc,#1f6feb) !important;box-shadow:0 2px 6px rgba(0,0,0,.18);}
#tagoDirTabs .nv-tab.on .muted{color:rgba(255,255,255,.85) !important;}`;
  document.head.appendChild(st);
})();

// 🚌 ① 왼쪽 노선 목록: 버스 아이콘과 차량 정보 글자를 한 덩어리로 묶어 같이 움직이게
//    ② 지도: 버스를 누르지 않아도 차량번호를 항상 표시
(() => {
  const st = document.createElement("style");
  st.textContent = `
#tagoStopList .tg-segbus{width:auto !important;height:auto !important;border-radius:16px !important;padding:0 !important;background:none !important;border:none !important;box-shadow:none !important;gap:6px;justify-content:flex-start !important;white-space:nowrap;}
#tagoStopList .tg-segbus .ic{width:28px;height:28px;border-radius:50%;background:#d6303f;border:2px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,.35);display:flex;align-items:center;justify-content:center;font-size:14px;flex:none;box-sizing:border-box;}
#tagoStopList .tg-segbus .lb{font-size:12px;font-weight:800;color:#fff;background:#d6303f;border-radius:6px;padding:2px 8px;box-shadow:0 1px 3px rgba(0,0,0,.25);line-height:1.5;}
#tagoStopList .tg-stop.has-seg .tg-bus{display:none !important;}
.leaflet-tooltip.tg-carlbl{background:#d6303f;color:#fff;border:2px solid #fff;border-radius:8px;padding:1px 7px;font-size:12px;font-weight:800;box-shadow:0 1px 4px rgba(0,0,0,.35);white-space:nowrap;pointer-events:none;}
.leaflet-tooltip.tg-carlbl:before{display:none;}`;
  document.head.appendChild(st);
})();
const tagoCarShort = c => String(c || "").replace(/^(광주|전남)\s*/, "") || "운행 버스";
tagoListBusOnSeg = function () {
  const box = document.getElementById("tagoStopList");
  const stops = tagoMapState.stops || [];
  if (!box || !stops.length) return;
  const busAt = tagoBusAt();
  const turn = tagoSplit(stops), hasTurn = turn < stops.length - 1;
  box.querySelectorAll(".tg-stop").forEach(row => {
    const k = Number(row.dataset.k);
    const bs = busAt.get(k) || [];
    const node = row.querySelector(".tg-node");
    const isEnd = row.classList.contains("last") || k === stops.length - 1 || (hasTurn && k === turn && !row.classList.contains("first"));
    let seg = row.querySelector(".tg-segbus");
    if (!bs.length || isEnd) { if (seg) seg.remove(); row.classList.remove("has-seg"); return; }
    if (node) { node.classList.remove("bus"); node.textContent = ""; }
    const p = bs[0].__pct != null ? bs[0].__pct : 0.3;
    const pct = Math.max(0.3, Math.min(0.7, p));
    const label = `${tagoCarShort(bs[0].CARNO)}${String(bs[0].LOW_BUS) === "1" ? " ♿" : ""}${bs.length > 1 ? ` 외 ${bs.length - 1}대` : ""}`;
    if (!seg) { seg = document.createElement("span"); seg.className = "tg-segbus"; row.appendChild(seg); }
    if (seg.dataset.lb !== label) { seg.dataset.lb = label; seg.innerHTML = `<span class="ic">🚌</span><span class="lb">${esc(label)}</span>`; }
    seg.title = bs.map(x => x.CARNO).join(", ") + " · 이 정류장 지남";
    seg.style.top = `calc(50% + ${Math.round(pct * 100)}%)`;
    row.classList.add("has-seg");
  });
};
// 지도 버스 아이콘 옆에 차량번호 항상 표시
function tagoBusLabels() {
  (tagoMapState.last || []).forEach((b, i) => {
    const mk = (tagoMapState.buses || [])[i];
    if (!mk || !mk.bindTooltip) return;
    const txt = tagoCarShort(b.CARNO);
    const tt = mk.getTooltip && mk.getTooltip();
    if (tt && tt.options && tt.options.className === "tg-carlbl") { if (tt.getContent() !== txt) mk.setTooltipContent(txt); return; }
    if (tt) mk.unbindTooltip();
    mk.bindTooltip(txt, { permanent: true, direction: "top", offset: [0, -16], className: "tg-carlbl", interactive: false });
  });
}
(() => {
  const d0 = tagoDrawBuses;
  tagoDrawBuses = function () { const r = d0.apply(this, arguments); try { tagoBusLabels(); } catch {} return r; };
})();

// 🚌 왼쪽 노선 목록 버스 표시를 네이버처럼: 선 왼쪽에 차량번호 뒤 4자리 말풍선 + 선 위에 버스 아이콘 (함께 이동)
(() => {
  const st = document.createElement("style");
  st.textContent = `
#tagoStopList .tg-stop{padding-left:92px !important;}
#tagoStopList .tg-stop::before{left:66px !important;}
#tagoStopList .tg-node{left:57px !important;}
#tagoStopList .tg-node.bus{left:54px !important;}
#tagoStopList .tg-segbus{left:55px !important;width:26px !important;height:26px !important;display:block !important;}
#tagoStopList .tg-segbus .ic{position:absolute;left:0;top:0;width:26px;height:26px;border-radius:7px;background:var(--lc,#1f6feb);border:2px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,.3);display:flex;align-items:center;justify-content:center;box-sizing:border-box;}
#tagoStopList .tg-segbus .ic svg{width:15px;height:15px;display:block;}
#tagoStopList .tg-segbus .cnt{position:absolute;right:-7px;top:-7px;min-width:15px;height:15px;border-radius:8px;background:#d6303f;color:#fff;font-size:10px;font-weight:800;line-height:15px;text-align:center;padding:0 3px;border:1.5px solid #fff;box-sizing:content-box;}
#tagoStopList .tg-segbus .lb{position:absolute;right:calc(100% + 7px);top:50%;transform:translateY(-50%);background:#fff;color:#333d4b;border:1px solid #c9d1db;border-radius:6px;padding:1px 5px;font-size:12px;font-weight:600;line-height:1.45;box-shadow:0 1px 2px rgba(0,0,0,.08);white-space:nowrap;}
#tagoStopList .tg-segbus .lb::after{content:"";position:absolute;right:-5px;top:50%;width:7px;height:7px;background:#fff;border-right:1px solid #c9d1db;border-top:1px solid #c9d1db;transform:translateY(-50%) rotate(45deg);}`;
  document.head.appendChild(st);
})();
const TG_BUS_SVG = `<svg viewBox="0 0 24 24" fill="#fff" aria-hidden="true"><path d="M4 16c0 .88.39 1.67 1 2.22V20a1 1 0 0 0 1 1h1a1 1 0 0 0 1-1v-1h8v1a1 1 0 0 0 1 1h1a1 1 0 0 0 1-1v-1.78c.61-.55 1-1.34 1-2.22V6c0-3.5-3.58-4-8-4s-8 .5-8 4v10zm3.5 1a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3zm9 0a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3zM18 11H6V6h12v5z"/></svg>`;
tagoListBusOnSeg = function () {
  const box = document.getElementById("tagoStopList");
  const stops = tagoMapState.stops || [];
  if (!box || !stops.length) return;
  const busAt = tagoBusAt();
  const turn = tagoSplit(stops), hasTurn = turn < stops.length - 1;
  box.querySelectorAll(".tg-stop").forEach(row => {
    const k = Number(row.dataset.k);
    const bs = busAt.get(k) || [];
    const node = row.querySelector(".tg-node");
    const isEnd = row.classList.contains("last") || k === stops.length - 1 || (hasTurn && k === turn && !row.classList.contains("first"));
    let seg = row.querySelector(".tg-segbus");
    if (!bs.length || isEnd) { if (seg) seg.remove(); row.classList.remove("has-seg"); return; }
    if (node) { node.classList.remove("bus"); node.textContent = ""; }
    const p = bs[0].__pct != null ? bs[0].__pct : 0.3;
    const pct = Math.max(0.3, Math.min(0.7, p));
    const no4 = String(bs[0].CARNO || "").replace(/\D/g, "").slice(-4) || "운행";
    const key = no4 + "|" + bs.length;
    if (!seg) { seg = document.createElement("span"); seg.className = "tg-segbus"; row.appendChild(seg); }
    if (seg.dataset.lb !== key) {
      seg.dataset.lb = key;
      seg.innerHTML = `<span class="lb">${esc(no4)}</span><span class="ic">${TG_BUS_SVG}</span>${bs.length > 1 ? `<span class="cnt">${bs.length}</span>` : ""}`;
    }
    seg.title = bs.map(x => `${x.CARNO}${String(x.LOW_BUS) === "1" ? " (저상)" : ""}`).join(", ") + " · 이 정류장 지남";
    seg.style.top = `calc(50% + ${Math.round(pct * 100)}%)`;
    row.classList.add("has-seg");
  });
};
setTimeout(() => { try { tagoListBusOnSeg(); } catch {} }, 0);

// ✅ 정류장 도착정보 정확도 보정 (광주 BIS 도착정보 검증 결과 반영)
//  - BIS는 노선마다 '가장 먼저 오는 버스 1대'만 알려줘서 두 번째 칸이 늘 '정보없음'이었음 → 표시하지 않음
//  - 남은 시간·남은 정류장 수는 BIS 값을 그대로 사용 (노선 정류장 순서로 대조해 일치 확인)
//  - 'OO 방향'은 노선 종점 대신 이 정류장 다음 정류장(네이버와 같은 방식)으로 계산
//  - 노선 종류: 농어촌(6)·광역(8) 배지 추가
NV_KIND_NAME["6"] = "농어촌"; NV_KIND_BG["6"] = "#e8892b";
NV_KIND_NAME["8"] = "광역"; NV_KIND_BG["8"] = "#d6336c";
function nvsNextDir(a, stopId) {
  const st = state.lineStationsCache && state.lineStationsCache[String(a.LINE_ID)];
  if (!st || !st.length || stopId == null) return "";
  const js = [], cs = [];
  st.forEach((x, i) => { if (String(x.BUSSTOP_ID) === String(stopId)) js.push(i); if (String(x.BUSSTOP_ID) === String(a.CURR_STOP_ID)) cs.push(i); });
  if (!js.length) return "";
  let j = js[0];
  if (js.length > 1) {
    // 같은 정류장을 두 번 지나는 노선: 지금 버스 위치에서 남은 정류장 수가 맞는 쪽
    const R = Number(a.REMAIN_STOP);
    let best = 1e9;
    js.forEach(jj => cs.forEach(c => { const d = jj - c; if (d >= 0 && Math.abs(d - R) < best) { best = Math.abs(d - R); j = jj; } }));
  }
  const nx = st[j + 1];
  return nx && String(nx.BUSSTOP_ID) !== String(stopId) ? nx.BUSSTOP_NAME : "";
}
nvsArrText = function (a) {
  if (!a) return "";
  const min = Number(a.REMAIN_MIN), stp = Number(a.REMAIN_STOP);
  const soon = stp <= 0 || min <= 1 || (String(a.ARRIVE_FLAG) === "1" && min <= 2);
  const stTxt = stp <= 0 ? "도착" : `${stp}정거장 전`;
  return `<span class="nvs-min${soon ? " soon" : ""}">${soon ? "곧 도착" : `${min}분`}</span><span class="nvs-st">${stTxt}</span>`;
};
nvsRowsHtml = function (list, curLine, stopId) {
  const groups = new Map();
  list.slice().sort((a, b) => Number(a.REMAIN_MIN) - Number(b.REMAIN_MIN)).forEach(a => {
    const key = String(a.LINE_ID || a.LINE_NAME);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(a);
  });
  const rows = [...groups.values()];
  const isMe = a => !!curLine && (String(a.LINE_ID) === String(curLine.LINE_ID) || String(a.LINE_NAME).replace(/\s/g, "") === String(curLine.LINE_NAME).replace(/\s/g, ""));
  rows.sort((x, y) => (isMe(y[0]) - isMe(x[0])) || (Number(x[0].REMAIN_MIN) - Number(y[0].REMAIN_MIN)));
  if (!rows.length) return `<div class="nvs-empty">지금 이 정류장으로 오는 버스가 없어요.<br>(운행 시간이 아니거나 정보 없음)</div>`;
  return rows.map(g => {
    const a = g[0], k = nvsKind(a);
    const nx = nvsNextDir(a, stopId);
    const dir = nx ? `${esc(nx)} 방향` : a.DIR_END ? `${esc(a.DIR_END)} 방면` : "&nbsp;";
    return `<div class="nvs-row${isMe(a) ? " me" : ""}" title="지금 ${esc(a.BUSSTOP_NAME || "")} 부근">
      <div class="nvs-l">
        <div class="nvs-top"><span class="nvs-kind" style="background:${NV_KIND_BG[k] || "#5b6cf0"};">${NV_KIND_NAME[k] || "시내"}</span><span class="nvs-no">${esc(a.LINE_NAME)}</span>${String(a.LOW_BUS) === "1" ? `<span title="저상버스" style="font-size:12px;">♿</span>` : ""}</div>
        <div class="nvs-dir">${dir}</div>
      </div>
      <div class="nvs-r"><div>${nvsArrText(g[0])}</div>${g[1] ? `<div>${nvsArrText(g[1])}</div>` : ""}<div class="nvs-at">${esc(a.BUSSTOP_NAME || "")}</div></div>
    </div>`;
  }).join("");
};
(() => {
  const st = document.createElement("style");
  st.textContent = `.nvs-at{font-size:11px;color:#aaa;max-width:110px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;margin-left:auto;}`;
  document.head.appendChild(st);
})();
// 정류장 번호(stopId)를 넘겨서 '다음 정류장 방향'을 계산하도록
fillPopupArrivals = async function (stopId, force) {
  stopId = String(stopId);
  const sel = `[data-popup-arrive="${CSS.escape(stopId)}"]`;
  if (!document.querySelector(sel)) return;
  let html;
  try {
    const list = await nvsArrivals(stopId, force);
    const cur = tagoMapState && tagoMapState.line && document.getElementById("tagoStopList") ? tagoMapState.line : null;
    const inMain = [...document.querySelectorAll(sel)].some(b => b.closest("#map, #nearbyStops"));
    html = nvsRowsHtml(list, cur, stopId) + (inMain ? `<div class="nvs-foot"><a href="#" data-jump-stop="${esc(stopId)}">전체 도착정보 보기 →</a></div>` : "");
  } catch (err) {
    html = `<div class="nvs-empty" style="color:#d6303f;">${esc(err.message || "도착 정보를 불러오지 못했어요")}</div>`;
  }
  document.querySelectorAll(sel).forEach(b => {
    b.innerHTML = html;
    const t = b.parentNode && b.parentNode.querySelector("[data-nvs-time]");
    if (t) t.textContent = nvsNow();
  });
  nvsPanPopup();
};
tagoLoadArr = async function (k) {
  const s = tagoMapState.stops[k], line = tagoMapState.line;
  const boxes = [...document.querySelectorAll(`#tagoStopList [data-arr="${k}"]`)];
  if (!s || !boxes.length) return;
  boxes.forEach(b => { b.closest(".tg-stop").querySelector(".tg-more").textContent = "닫기 ▴"; if (!b.innerHTML) b.innerHTML = `<span class="muted" style="font-size:13px;">도착 정보 확인 중...</span>`; });
  let html;
  try {
    const list = await nvsArrivals(String(s.BUSSTOP_ID));
    html = `<div class="nvs" onclick="event.stopPropagation()" style="margin-top:6px;border:1px solid #e6e8eb;border-radius:10px;overflow:hidden;background:#fff;">
      <div class="nvs-bar" style="margin:0;border-top:none;"><span>실시간 버스정보</span><span class="t">${nvsNow()}<button type="button" class="nvs-ref" title="새로고침" onclick="event.stopPropagation();NVS_ARR.delete('${esc(String(s.BUSSTOP_ID))}');tagoLoadArr(${k})">⟳</button></span></div>
      <div class="nvs-list" style="margin:0;">${nvsRowsHtml(list, line, s.BUSSTOP_ID)}</div>
    </div>`;
  } catch (e) {
    html = `<span class="error" style="font-size:13px;">도착 정보를 불러오지 못했어요. ${esc(e.message || "")}</span>`;
  }
  if (tagoMapState.open && tagoMapState.open.has(k)) boxes.forEach(b => { if (b.isConnected) b.innerHTML = html; });
};

// 🚌 왼쪽 목록 버스 표시 모양을 네이버와 더 비슷하게 (파란 사각 아이콘 + 번호 말풍선)
(() => {
  const st = document.createElement("style");
  st.textContent = `
#tagoStopList .tg-segbus{left:54px !important;width:28px !important;height:28px !important;}
#tagoStopList .tg-segbus .ic{width:28px !important;height:28px !important;border-radius:6px !important;border:none !important;box-shadow:0 1px 3px rgba(0,0,0,.25) !important;}
#tagoStopList .tg-segbus .ic svg{width:17px !important;height:17px !important;}
#tagoStopList .tg-segbus .lb{right:calc(100% + 6px) !important;font-size:12.5px !important;font-weight:500 !important;color:#333 !important;border-color:#bfc5cc !important;border-radius:5px !important;padding:1px 6px !important;box-shadow:none !important;}`;
  document.head.appendChild(st);
})();

// 🧭 길찾기(대중교통) 지도 경로를 실제 길 모양으로 + 빠르게
//  - 버스 구간: 정류장끼리 직선으로 잇던 것을 광주 BIS 공식 노선 경로(lineshape.json)를 따라 그림
//    (정류장마다 경로 위 위치를 찾아 40m 안에 있을 때만 사용, 아니면 그 구간만 직선)
//  - 걷는 구간: 먼저 점선으로 보여 주고, 바로 뒤이어 보행자 도로 경로로 바꿔 그림
//  - 길찾기 화면을 열면 노선 정보·환승망을 미리 준비해 첫 검색도 빠르게
const PLAN_SHP = new Map();
async function planLineShape(lid, raw) {
  const key = String(lid);
  if (PLAN_SHP.has(key)) return PLAN_SHP.get(key);
  const db = await lshapeLoad();
  const enc = db && db.s && db.s[key];
  if (!enc) { PLAN_SHP.set(key, null); return null; }
  const g = lshapeDecode(enc);
  const loc = lshapeLocate2(raw.map(s => stopLatLng(s) || null), g);
  const v = g.length > 1 ? { g, loc } : null;
  PLAN_SHP.set(key, v);
  return v;
}
async function planBusPath(l) {
  const raw = l.ln && l.ln.raw, a = l.from, b = l.to;
  const fallback = () => (l.stops || []).map(s => stopLatLng(s)).filter(Boolean);
  if (!raw || a == null || b == null || b <= a || isSub(l.ln)) return { path: fallback(), ok: 0, n: 0 };
  let sh = null;
  try { sh = await planLineShape(l.ln.line.LINE_ID, raw); } catch {}
  if (!sh) return { path: fallback(), ok: 0, n: b - a };
  const { g, loc } = sh, out = [];
  const push = arr => arr.forEach(pt => { const z = out[out.length - 1]; if (!z || Math.abs(z[0] - pt[0]) > 1e-7 || Math.abs(z[1] - pt[1]) > 1e-7) out.push(pt); });
  let ok = 0, n = 0;
  for (let k = a; k < b; k++) {
    const p = stopLatLng(raw[k]), q = stopLatLng(raw[k + 1]);
    if (!p || !q) continue;
    n++;
    const A = loc[k], B = loc[k + 1];
    if (A && B && A.d <= 40 && B.d <= 40 && (B.i > A.i || (B.i === A.i && B.t >= A.t))) {
      const part = [A.p]; for (let i = A.i + 1; i <= B.i; i++) part.push(g[i]); part.push(B.p);
      let len = 0; for (let i = 1; i < part.length; i++) len += tagoHv(part[i - 1], part[i]);
      const s = tagoHv(p, q);
      if (len <= Math.max(3 * s, s + 1500)) { push(part); ok++; continue; }
    }
    push([p, q]);
  }
  return { path: out.length > 1 ? out : fallback(), ok, n };
}
// 걷는 길(보행자 경로) — 공개 경로 서버, 결과는 기억해 둬요
const PLAN_WALK = new Map();
function planWalkPath(p, q) {
  const key = [p, q].map(x => x[0].toFixed(5) + "," + x[1].toFixed(5)).join("|");
  if (PLAN_WALK.has(key)) return PLAN_WALK.get(key);
  const pr = (async () => {
    if (tagoHv(p, q) < 40) return null;
    const trip = await vhPost("route", { locations: [{ lat: p[0], lon: p[1] }, { lat: q[0], lon: q[1] }], costing: "pedestrian", directions_type: "none" });
    const g = vhDecode(trip.legs[0].shape);
    const len = trip.summary.length * 1000;
    // 돌아가는 길이 지나치게 길면(지도 오류 등) 쓰지 않음
    if (g.length < 2 || len > Math.max(4 * tagoHv(p, q), 800)) return null;
    return [p, ...g, q];
  })();
  PLAN_WALK.set(key, pr);
  pr.catch(() => PLAN_WALK.delete(key));
  return pr;
}
planShowOnMap = async function (i) {
  const j = planState.results[i];
  if (!j || !planEnsureMap()) return;
  const tok = planState.__drawTok = (planState.__drawTok || 0) + 1;
  const lay = planState.layer;
  const pts = [];
  let S = [planState.start.lat, planState.start.lng], E = [planState.end.lat, planState.end.lng];
  const ll = s => stopLatLng(s);
  // 버스 구간 경로를 먼저 계산 (공식 경로 파일은 미리 받아 둬서 바로 끝나요)
  const legs = j.legs || [];
  const busPaths = await Promise.all(legs.map(l => l.type === "bus" ? planBusPath(l) : null));
  if (tok !== planState.__drawTok) return;
  lay.clearLayers();
  if (j.hub) {
    const H = [j.hub.lat, j.hub.lng];
    if (j.hubSide === "end") E = H; else S = H;
    L.marker(H, { icon: L.divIcon({ className: "", html: `<div style="background:#7c3aed;color:#fff;padding:2px 6px;border-radius:8px;font-size:12px;font-weight:700;white-space:nowrap;">🚉 ${esc(j.hub.name)}</div>`, iconAnchor: [0, 22] }) }).addTo(lay);
  }
  const walks = [];
  const walkLine = (a, b) => {
    if (!a || !b) return;
    const pl = L.polyline([a, b], { color: "#5f6b7a", weight: 5, dashArray: "1 9", lineCap: "round", opacity: 0.95 }).addTo(lay);
    walks.push({ pl, a, b }); pts.push(a, b);
  };
  if (j.walkOnly) walkLine(S, E);
  if (j.taxiOnly) { L.polyline([S, E], { color: "#f59e0b", weight: 4, dashArray: "2 8" }).addTo(lay); pts.push(S, E); }
  const colors = ["#2563eb", "#f97316", "#9333ea"];
  let bi = 0, chk = { ok: 0, n: 0 };
  legs.forEach((l, li) => {
    if (l.type === "access") walkLine(S, ll(l.stop));
    else if (l.type === "egress") walkLine(ll(l.stop), E);
    else if (l.type === "xfer") walkLine(ll(l.from), ll(l.to));
    else if (l.type === "bus") {
      const sub = isSub(l.ln), c = typeof planLineColor === "function" ? planLineColor(l.ln) : (sub ? "#16a34a" : colors[bi++ % colors.length]), nm = lineName(l.ln);
      const bp = busPaths[li] || { path: l.stops.map(ll).filter(Boolean), ok: 0, n: 0 };
      chk.ok += bp.ok; chk.n += bp.n;
      const path = bp.path;
      L.polyline(path, { color: "#fff", weight: sub ? 12 : 10, opacity: 0.95 }).addTo(lay);
      L.polyline(path, { color: c, weight: sub ? 8 : 6, opacity: 0.95 }).addTo(lay).bindTooltip(nm, { sticky: true });
      const sp = l.stops.map(ll).filter(Boolean);
      sp.forEach((p, x) => { if (x > 0 && x < sp.length - 1) L.circleMarker(p, { radius: 3, color: c, fillColor: "#fff", fillOpacity: 1, weight: 2 }).addTo(lay); });
      const a = sp[0], b = sp[sp.length - 1];
      if (a && !sub && typeof busSignIcon === "function") L.marker(a, { icon: busSignIcon(c, true), zIndexOffset: 300 }).addTo(lay);
      if (b && !sub && typeof busSignIcon === "function") L.marker(b, { icon: busSignIcon("#374151", false), zIndexOffset: 300 }).addTo(lay);
      if (a) L.marker(a, { icon: L.divIcon({ className: "", html: `<div style="background:${c};color:#fff;padding:2px 6px;border-radius:8px;font-size:12px;font-weight:700;white-space:nowrap;">${sub ? "🚇" : "🚏"} ${esc(nm)} 타기</div>`, iconAnchor: [-14, 36] }) }).addTo(lay).bindPopup(`<strong>${esc(l.stops[0].BUSSTOP_NAME)}</strong><br>${esc(nm)} 타는 곳`);
      if (b) L.marker(b, { icon: L.divIcon({ className: "", html: `<div style="background:#111827;color:#fff;padding:2px 6px;border-radius:8px;font-size:12px;white-space:nowrap;">🔔 내리기</div>`, iconAnchor: [-10, 30] }) }).addTo(lay).bindPopup(`<strong>${esc(l.stops[l.stops.length - 1].BUSSTOP_NAME)}</strong><br>${esc(nm)} 내리는 곳`);
      pts.push(...path);
    }
  });
  planState.pathCheck = chk;
  if (pts.length) planState.map.fitBounds(pts, { padding: [30, 30] });
  document.querySelectorAll("[data-plan-card]").forEach(c => { const on = c.dataset.planCard === String(i); if (c.classList.contains("nv-card")) c.classList.toggle("sel", on); else c.style.boxShadow = on ? "0 0 0 2px var(--primary)" : ""; });
  if (planState.scrollOnShow) $("planMap").scrollIntoView({ behavior: "smooth", block: "center" });
  planState.scrollOnShow = true;
  // 걷는 구간은 뒤이어 실제 보행 경로로 바꿔요 (다른 경로를 누르면 중단)
  for (const w of walks) {
    if (tok !== planState.__drawTok) return;
    try { const g = await planWalkPath(w.a, w.b); if (g && tok === planState.__drawTok) w.pl.setLatLngs(g); } catch {}
  }
};
// 길찾기 화면을 열면 미리 준비 (첫 검색 2~3초 → 바로)
function planWarmUp() {
  if (planState.__warm) return; planState.__warm = true;
  setTimeout(async () => {
    try { lshapeLoad(); await ensureAllLineStopsLoaded(); if (!planState.net || !planState.net.lines.some(isSub)) planState.net = planBuildNetwork(); } catch { planState.__warm = false; }
  }, 300);
}
(() => {
  const s0 = showTab;
  showTab = function (id) { const r = s0.apply(this, arguments); if (id === "tab-shortest" || id === "tab-map") planWarmUp(); return r; };
  document.addEventListener("focusin", e => { if (e.target && e.target.closest && e.target.closest("#tab-shortest")) planWarmUp(); });
})();

// 🚗 자동차 경로: 도착지를 '오른편(차가 다니는 쪽)'에 대도록 계산
//  - 우리나라는 오른쪽 통행이라 목적지가 길 건너(왼편)에 있으면 중앙선을 넘는 좌회전·불법 유턴이 필요해져요
//  - OSRM 'approaches=curb' 로 목적지 쪽 차로에 도착하는 길만 고르고(카카오내비와 같은 방식), 안 되면 기존 방식으로
//  - 일방통행·회전 금지·차량 통행 불가 도로는 OpenStreetMap 도로 자료 기준으로 계산에서 빠져요
roadFetch = async function (mode, s, e) {
  const key = `${mode}:${s.lat.toFixed(5)},${s.lng.toFixed(5)}:${e.lat.toFixed(5)},${e.lng.toFixed(5)}`;
  if (roadCache.has(key)) return roadCache.get(key);
  const get = async extra => {
    const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 12000);
    try {
      const r = await fetch(`https://routing.openstreetmap.de/${ROAD_MODES[mode].p}/route/v1/driving/${s.lng},${s.lat};${e.lng},${e.lat}?overview=full&geometries=geojson&steps=true&alternatives=true${extra}`, { signal: ctl.signal });
      const j = await r.json();
      if (j.code !== "Ok" || !j.routes || !j.routes.length) throw new Error(j.message || "경로 없음");
      return j.routes;
    } finally { clearTimeout(t); }
  };
  const p = (async () => {
    if (mode === "car") { try { return await get("&approaches=unrestricted;curb"); } catch {} }
    return get("");
  })();
  roadCache.set(key, p);
  p.catch(() => roadCache.delete(key));
  return p;
};

// 🚗 자동차·자전거 경로: 선 안에 흰 점선을 넣어 가는 길이 잘 보이게 (도보는 원래 점선)
(() => {
  const r0 = roadShowOnMap;
  roadShowOnMap = function (i) {
    const out = r0.apply(this, arguments);
    try {
      const r = planState.roadRoutes && planState.roadRoutes[i];
      if (r && planState.mode !== "foot" && planState.layer) {
        const ll = r.geometry.coordinates.map(([x, y]) => [y, x]);
        L.polyline(ll, { color: "#fff", weight: 2.5, opacity: 0.95, dashArray: "8 9", lineCap: "butt", interactive: false }).addTo(planState.layer);
      }
    } catch {}
    return out;
  };
})();

// 🧭 길찾기 경로 선 모양 통일: 대중교통·자동차·도보·자전거 모두 '흰 테두리 + 색 선 + 안쪽 흰 점선'
//  (대중교통은 버스·지하철·걷는 구간 모두 같은 모양, 걷는 구간은 회색)
planShowOnMap = async function (i) {
  const j = planState.results[i];
  if (!j || !planEnsureMap()) return;
  const tok = planState.__drawTok = (planState.__drawTok || 0) + 1;
  const lay = planState.layer;
  const pts = [];
  let S = [planState.start.lat, planState.start.lng], E = [planState.end.lat, planState.end.lng];
  const ll = s => stopLatLng(s);
  // 버스 구간 경로를 먼저 계산 (공식 경로 파일은 미리 받아 둬서 바로 끝나요)
  const legs = j.legs || [];
  const busPaths = await Promise.all(legs.map(l => l.type === "bus" ? planBusPath(l) : null));
  if (tok !== planState.__drawTok) return;
  lay.clearLayers();
  if (j.hub) {
    const H = [j.hub.lat, j.hub.lng];
    if (j.hubSide === "end") E = H; else S = H;
    L.marker(H, { icon: L.divIcon({ className: "", html: `<div style="background:#7c3aed;color:#fff;padding:2px 6px;border-radius:8px;font-size:12px;font-weight:700;white-space:nowrap;">🚉 ${esc(j.hub.name)}</div>`, iconAnchor: [0, 22] }) }).addTo(lay);
  }
  const walks = [];
  const walkLine = (a, b) => {
    if (!a || !b) return;
    const cs = L.polyline([a, b], { color: "#fff", weight: 9, opacity: 0.9 }).addTo(lay);
    const pl = L.polyline([a, b], { color: "#6b7280", weight: 6, opacity: 0.95, lineCap: "round" }).addTo(lay);
    const dl = L.polyline([a, b], { color: "#fff", weight: 2.5, opacity: 0.95, dashArray: "8 9", lineCap: "butt", interactive: false }).addTo(lay);
    walks.push({ pl, cs, dl, a, b }); pts.push(a, b);
  };
  if (j.walkOnly) walkLine(S, E);
  if (j.taxiOnly) { L.polyline([S, E], { color: "#f59e0b", weight: 6, opacity: 0.95 }).addTo(lay); L.polyline([S, E], { color: "#fff", weight: 2.5, dashArray: "8 9", interactive: false }).addTo(lay); pts.push(S, E); }
  const colors = ["#2563eb", "#f97316", "#9333ea"];
  let bi = 0, chk = { ok: 0, n: 0 };
  legs.forEach((l, li) => {
    if (l.type === "access") walkLine(S, ll(l.stop));
    else if (l.type === "egress") walkLine(ll(l.stop), E);
    else if (l.type === "xfer") walkLine(ll(l.from), ll(l.to));
    else if (l.type === "bus") {
      const sub = isSub(l.ln), c = typeof planLineColor === "function" ? planLineColor(l.ln) : (sub ? "#16a34a" : colors[bi++ % colors.length]), nm = lineName(l.ln);
      const bp = busPaths[li] || { path: l.stops.map(ll).filter(Boolean), ok: 0, n: 0 };
      chk.ok += bp.ok; chk.n += bp.n;
      const path = bp.path;
      L.polyline(path, { color: "#fff", weight: sub ? 12 : 10, opacity: 0.95 }).addTo(lay);
      L.polyline(path, { color: c, weight: sub ? 8 : 6, opacity: 0.95 }).addTo(lay).bindTooltip(nm, { sticky: true });
      L.polyline(path, { color: "#fff", weight: 2.5, opacity: 0.95, dashArray: "8 9", lineCap: "butt", interactive: false }).addTo(lay);
      const sp = l.stops.map(ll).filter(Boolean);
      sp.forEach((p, x) => { if (x > 0 && x < sp.length - 1) L.circleMarker(p, { radius: 3, color: c, fillColor: "#fff", fillOpacity: 1, weight: 2 }).addTo(lay); });
      const a = sp[0], b = sp[sp.length - 1];
      if (a && !sub && typeof busSignIcon === "function") L.marker(a, { icon: busSignIcon(c, true), zIndexOffset: 300 }).addTo(lay);
      if (b && !sub && typeof busSignIcon === "function") L.marker(b, { icon: busSignIcon("#374151", false), zIndexOffset: 300 }).addTo(lay);
      if (a) L.marker(a, { icon: L.divIcon({ className: "", html: `<div style="background:${c};color:#fff;padding:2px 6px;border-radius:8px;font-size:12px;font-weight:700;white-space:nowrap;">${sub ? "🚇" : "🚏"} ${esc(nm)} 타기</div>`, iconAnchor: [-14, 36] }) }).addTo(lay).bindPopup(`<strong>${esc(l.stops[0].BUSSTOP_NAME)}</strong><br>${esc(nm)} 타는 곳`);
      if (b) L.marker(b, { icon: L.divIcon({ className: "", html: `<div style="background:#111827;color:#fff;padding:2px 6px;border-radius:8px;font-size:12px;white-space:nowrap;">🔔 내리기</div>`, iconAnchor: [-10, 30] }) }).addTo(lay).bindPopup(`<strong>${esc(l.stops[l.stops.length - 1].BUSSTOP_NAME)}</strong><br>${esc(nm)} 내리는 곳`);
      pts.push(...path);
    }
  });
  planState.pathCheck = chk;
  if (pts.length) planState.map.fitBounds(pts, { padding: [30, 30] });
  document.querySelectorAll("[data-plan-card]").forEach(c => { const on = c.dataset.planCard === String(i); if (c.classList.contains("nv-card")) c.classList.toggle("sel", on); else c.style.boxShadow = on ? "0 0 0 2px var(--primary)" : ""; });
  if (planState.scrollOnShow) $("planMap").scrollIntoView({ behavior: "smooth", block: "center" });
  planState.scrollOnShow = true;
  // 걷는 구간은 뒤이어 실제 보행 경로로 바꿔요 (다른 경로를 누르면 중단)
  for (const w of walks) {
    if (tok !== planState.__drawTok) return;
    try { const g = await planWalkPath(w.a, w.b); if (g && tok === planState.__drawTok) { w.pl.setLatLngs(g); w.cs.setLatLngs(g); w.dl.setLatLngs(g); } } catch {}
  }
};
roadShowOnMap = function (i) {
  const r = planState.roadRoutes && planState.roadRoutes[i];
  if (!r || !planEnsureMap()) return;
  const lay = planState.layer; lay.clearLayers();
  const M = ROAD_MODES[planState.mode];
  const ll = r.geometry.coordinates.map(([x, y]) => [y, x]);
  L.polyline(ll, { color: "#fff", weight: 10, opacity: 0.9 }).addTo(lay);
  L.polyline(ll, { color: M.c, weight: 6, opacity: 0.95, lineCap: "round" }).addTo(lay);
  L.polyline(ll, { color: "#fff", weight: 2.5, opacity: 0.95, dashArray: "8 9", lineCap: "butt", interactive: false }).addTo(lay);
  planState.map.fitBounds(L.latLngBounds(ll), { padding: [30, 30] });
  document.querySelectorAll("#roadResult [data-road]").forEach(c => c.style.outline = Number(c.dataset.road) === i ? "2px solid #1d4ed8" : "none");
};

// 🚶 대중교통 길찾기: 걷는 거리를 최대한 줄인 경로를 우선
//  - 걷기를 많이 싫어하는 조건(걷기 1분 = 8~12분 무게)으로도 경로를 더 찾아 후보에 넣고
//  - 「추천순」 정렬에서 걷는 거리의 무게를 크게 올림 (40m 더 걸을 때마다 1분 늦는 것과 같게)
localRoutes = function (from, to) {
  const net = planState.net;
  for (const R of ACCESS_STEPS) {
    planState.accessM = R;
    const cands = [];
    cands.push(...planRaptor(net, from, to, 1.0, 2, 4));
    cands.push(...planRaptor(net, from, to, 4.0, 3, 4));
    cands.push(...planRaptor(net, from, to, 8.0, 3, 4));
    cands.push(...planRaptor(net, from, to, 12.0, 4, 4));
    cands.push(...planRaptor(net, from, to, 1.5, 12, 3));
    if (cands.length) {
      const f0 = [...cands].sort((a, b) => a.total - b.total)[0];
      const fb = f0.legs.find(l => l.type === "bus");
      if (fb) cands.push(...planRaptor(net, from, to, 1.0, 2, 4, new Set([String(fb.ln.line.LINE_ID)])));
      const w0 = [...cands].sort((a, b) => a.walk - b.walk)[0];
      const wb = w0 && w0.legs.find(l => l.type === "bus");
      if (wb && wb !== fb) cands.push(...planRaptor(net, from, to, 8.0, 3, 4, new Set([String(wb.ln.line.LINE_ID)])));
      const uniq = new Map();
      cands.forEach(j => { if (!uniq.has(j.sig) || uniq.get(j.sig).total > j.total) uniq.set(j.sig, j); });
      planState.accessM = null;
      return { list: [...uniq.values()], accessM: R };
    }
  }
  planState.accessM = null;
  return { list: [], accessM: null };
};
(() => {
  const s0 = nvSorted;
  const score = j => j.total + j.transfers * 4 + j.walk / 40;
  nvSorted = function (kind) {
    if (kind !== "best") return s0.apply(this, arguments);
    const all = planState.allResults || planState.results || [];
    return all.filter(j => !j.walkOnly && !j.taxiOnly).sort((a, b) => score(a) - score(b));
  };
})();

// 🚶 걷는 구간은 점선(동글동글한 점)으로 — 대중교통의 도보 구간과 도보 길찾기 모두
// ⏱ 버스 걸리는 시간 계산을 실제 광주 BIS 도착 예측값에 맞춰 보정
//    (정류장 92곳 실측 비교: 예전 계산은 평균 1.2분 짧게 나왔음 → 보정 후 평균 오차 2.9분 → 2.5분, 치우침 -0.4분)
//    한 정류장 구간 = 도로 거리(직선의 1.12배) × 0.465분/km + 1.56분(정차·신호 포함)
planShowOnMap = async function (i) {
  const j = planState.results[i];
  if (!j || !planEnsureMap()) return;
  const tok = planState.__drawTok = (planState.__drawTok || 0) + 1;
  const lay = planState.layer;
  const pts = [];
  let S = [planState.start.lat, planState.start.lng], E = [planState.end.lat, planState.end.lng];
  const ll = s => stopLatLng(s);
  // 버스 구간 경로를 먼저 계산 (공식 경로 파일은 미리 받아 둬서 바로 끝나요)
  const legs = j.legs || [];
  const busPaths = await Promise.all(legs.map(l => l.type === "bus" ? planBusPath(l) : null));
  if (tok !== planState.__drawTok) return;
  lay.clearLayers();
  if (j.hub) {
    const H = [j.hub.lat, j.hub.lng];
    if (j.hubSide === "end") E = H; else S = H;
    L.marker(H, { icon: L.divIcon({ className: "", html: `<div style="background:#7c3aed;color:#fff;padding:2px 6px;border-radius:8px;font-size:12px;font-weight:700;white-space:nowrap;">🚉 ${esc(j.hub.name)}</div>`, iconAnchor: [0, 22] }) }).addTo(lay);
  }
  const walks = [];
  const walkLine = (a, b) => {
    if (!a || !b) return;
    const pl = L.polyline([a, b], { color: "#4b5563", weight: 6, opacity: 0.95, dashArray: "1 10", lineCap: "round" }).addTo(lay);
    walks.push({ pl, a, b }); pts.push(a, b);
  };
  if (j.walkOnly) walkLine(S, E);
  if (j.taxiOnly) { L.polyline([S, E], { color: "#f59e0b", weight: 6, opacity: 0.95 }).addTo(lay); L.polyline([S, E], { color: "#fff", weight: 2.5, dashArray: "8 9", interactive: false }).addTo(lay); pts.push(S, E); }
  const colors = ["#2563eb", "#f97316", "#9333ea"];
  let bi = 0, chk = { ok: 0, n: 0 };
  legs.forEach((l, li) => {
    if (l.type === "access") walkLine(S, ll(l.stop));
    else if (l.type === "egress") walkLine(ll(l.stop), E);
    else if (l.type === "xfer") walkLine(ll(l.from), ll(l.to));
    else if (l.type === "bus") {
      const sub = isSub(l.ln), c = typeof planLineColor === "function" ? planLineColor(l.ln) : (sub ? "#16a34a" : colors[bi++ % colors.length]), nm = lineName(l.ln);
      const bp = busPaths[li] || { path: l.stops.map(ll).filter(Boolean), ok: 0, n: 0 };
      chk.ok += bp.ok; chk.n += bp.n;
      const path = bp.path;
      L.polyline(path, { color: "#fff", weight: sub ? 12 : 10, opacity: 0.95 }).addTo(lay);
      L.polyline(path, { color: c, weight: sub ? 8 : 6, opacity: 0.95 }).addTo(lay).bindTooltip(nm, { sticky: true });
      L.polyline(path, { color: "#fff", weight: 2.5, opacity: 0.95, dashArray: "8 9", lineCap: "butt", interactive: false }).addTo(lay);
      const sp = l.stops.map(ll).filter(Boolean);
      sp.forEach((p, x) => { if (x > 0 && x < sp.length - 1) L.circleMarker(p, { radius: 3, color: c, fillColor: "#fff", fillOpacity: 1, weight: 2 }).addTo(lay); });
      const a = sp[0], b = sp[sp.length - 1];
      if (a && !sub && typeof busSignIcon === "function") L.marker(a, { icon: busSignIcon(c, true), zIndexOffset: 300 }).addTo(lay);
      if (b && !sub && typeof busSignIcon === "function") L.marker(b, { icon: busSignIcon("#374151", false), zIndexOffset: 300 }).addTo(lay);
      if (a) L.marker(a, { icon: L.divIcon({ className: "", html: `<div style="background:${c};color:#fff;padding:2px 6px;border-radius:8px;font-size:12px;font-weight:700;white-space:nowrap;">${sub ? "🚇" : "🚏"} ${esc(nm)} 타기</div>`, iconAnchor: [-14, 36] }) }).addTo(lay).bindPopup(`<strong>${esc(l.stops[0].BUSSTOP_NAME)}</strong><br>${esc(nm)} 타는 곳`);
      if (b) L.marker(b, { icon: L.divIcon({ className: "", html: `<div style="background:#111827;color:#fff;padding:2px 6px;border-radius:8px;font-size:12px;white-space:nowrap;">🔔 내리기</div>`, iconAnchor: [-10, 30] }) }).addTo(lay).bindPopup(`<strong>${esc(l.stops[l.stops.length - 1].BUSSTOP_NAME)}</strong><br>${esc(nm)} 내리는 곳`);
      pts.push(...path);
    }
  });
  planState.pathCheck = chk;
  if (pts.length) planState.map.fitBounds(pts, { padding: [30, 30] });
  document.querySelectorAll("[data-plan-card]").forEach(c => { const on = c.dataset.planCard === String(i); if (c.classList.contains("nv-card")) c.classList.toggle("sel", on); else c.style.boxShadow = on ? "0 0 0 2px var(--primary)" : ""; });
  if (planState.scrollOnShow) $("planMap").scrollIntoView({ behavior: "smooth", block: "center" });
  planState.scrollOnShow = true;
  // 걷는 구간은 뒤이어 실제 보행 경로로 바꿔요 (다른 경로를 누르면 중단)
  for (const w of walks) {
    if (tok !== planState.__drawTok) return;
    try { const g = await planWalkPath(w.a, w.b); if (g && tok === planState.__drawTok) w.pl.setLatLngs(g); } catch {}
  }
};
roadShowOnMap = function (i) {
  const r = planState.roadRoutes && planState.roadRoutes[i];
  if (!r || !planEnsureMap()) return;
  const lay = planState.layer; lay.clearLayers();
  const M = ROAD_MODES[planState.mode];
  const ll = r.geometry.coordinates.map(([x, y]) => [y, x]);
  if (planState.mode === "foot") {
    L.polyline(ll, { color: M.c, weight: 7, opacity: 0.95, dashArray: "1 11", lineCap: "round" }).addTo(lay);
  } else {
    L.polyline(ll, { color: "#fff", weight: 10, opacity: 0.9 }).addTo(lay);
    L.polyline(ll, { color: M.c, weight: 6, opacity: 0.95, lineCap: "round" }).addTo(lay);
    L.polyline(ll, { color: "#fff", weight: 2.5, opacity: 0.95, dashArray: "8 9", lineCap: "butt", interactive: false }).addTo(lay);
  }
  planState.map.fitBounds(L.latLngBounds(ll), { padding: [30, 30] });
  document.querySelectorAll("#roadResult [data-road]").forEach(c => c.style.outline = Number(c.dataset.road) === i ? "2px solid #1d4ed8" : "none");
};
(() => {
  const b0 = planBuildNetwork;
  planBuildNetwork = function () {
    const net = b0.apply(this, arguments);
    try {
      net.lines.forEach(ln => {
        if (isSub(ln)) return;
        const cum = [0];
        for (let k = 1; k < ln.seq.length; k++) {
          const d = distM(net.stops[ln.seq[k - 1]], net.stops[ln.seq[k]]) * 1.123 / 1000;
          cum.push(cum[k - 1] + Math.max(0.8, 0.465 * d + 1.561));
        }
        ln.cum = cum;
      });
    } catch {}
    return net;
  };
  if (planState.net) planState.net = null;
})();

// 🚏 길찾기(대중교통) 지도: 경로 위 정류장을 누르면 오는 버스 번호·도착 시간(대기 시간)을 실시간으로 보여 줌
//    이번 경로에서 탈 버스는 맨 위에 파란 바탕 + 「탈 버스」로 표시
// 📌 출발지·도착지 고정: 한 번 정하면 지도를 눌러도 바뀌지 않음 → 「🟢 출발지 찍기」·「🔴 도착지 찍기」를 누른 뒤에만 바꿀 수 있음
planShowOnMap = async function (i) {
  const j = planState.results[i];
  if (!j || !planEnsureMap()) return;
  const tok = planState.__drawTok = (planState.__drawTok || 0) + 1;
  const lay = planState.layer;
  const pts = [];
  let S = [planState.start.lat, planState.start.lng], E = [planState.end.lat, planState.end.lng];
  const ll = s => stopLatLng(s);
  // 버스 구간 경로를 먼저 계산 (공식 경로 파일은 미리 받아 둬서 바로 끝나요)
  const legs = j.legs || [];
  const busPaths = await Promise.all(legs.map(l => l.type === "bus" ? planBusPath(l) : null));
  if (tok !== planState.__drawTok) return;
  lay.clearLayers();
  if (j.hub) {
    const H = [j.hub.lat, j.hub.lng];
    if (j.hubSide === "end") E = H; else S = H;
    L.marker(H, { icon: L.divIcon({ className: "", html: `<div style="background:#7c3aed;color:#fff;padding:2px 6px;border-radius:8px;font-size:12px;font-weight:700;white-space:nowrap;">🚉 ${esc(j.hub.name)}</div>`, iconAnchor: [0, 22] }) }).addTo(lay);
  }
  const walks = [];
  const walkLine = (a, b) => {
    if (!a || !b) return;
    const pl = L.polyline([a, b], { color: "#4b5563", weight: 6, opacity: 0.95, dashArray: "1 10", lineCap: "round" }).addTo(lay);
    walks.push({ pl, a, b }); pts.push(a, b);
  };
  if (j.walkOnly) walkLine(S, E);
  if (j.taxiOnly) { L.polyline([S, E], { color: "#f59e0b", weight: 6, opacity: 0.95 }).addTo(lay); L.polyline([S, E], { color: "#fff", weight: 2.5, dashArray: "8 9", interactive: false }).addTo(lay); pts.push(S, E); }
  const colors = ["#2563eb", "#f97316", "#9333ea"];
  let bi = 0, chk = { ok: 0, n: 0 };
  legs.forEach((l, li) => {
    if (l.type === "access") walkLine(S, ll(l.stop));
    else if (l.type === "egress") walkLine(ll(l.stop), E);
    else if (l.type === "xfer") walkLine(ll(l.from), ll(l.to));
    else if (l.type === "bus") {
      const sub = isSub(l.ln), c = typeof planLineColor === "function" ? planLineColor(l.ln) : (sub ? "#16a34a" : colors[bi++ % colors.length]), nm = lineName(l.ln);
      const bp = busPaths[li] || { path: l.stops.map(ll).filter(Boolean), ok: 0, n: 0 };
      chk.ok += bp.ok; chk.n += bp.n;
      const path = bp.path;
      L.polyline(path, { color: "#fff", weight: sub ? 12 : 10, opacity: 0.95 }).addTo(lay);
      L.polyline(path, { color: c, weight: sub ? 8 : 6, opacity: 0.95 }).addTo(lay).bindTooltip(nm, { sticky: true });
      L.polyline(path, { color: "#fff", weight: 2.5, opacity: 0.95, dashArray: "8 9", lineCap: "butt", interactive: false }).addTo(lay);
      const sv = l.stops.filter(st => stopLatLng(st));
      const sp = sv.map(st => stopLatLng(st));
      // 정류장을 누르면: 이 정류장에 오는 버스 번호·도착 시간(실시간), 이번 경로에서 탈 버스는 맨 위에 표시
      const bindStop = (mk, st, role) => {
        if (sub) { mk.bindPopup(`<strong>${esc(st.BUSSTOP_NAME)}</strong><br>${esc(nm)} ${role === "board" ? "타는 곳" : role === "alight" ? "내리는 곳" : "지나는 역"}<br><span class="muted">배차 약 8분 (실시간 정보 없음)</span>`); return mk; }
        mk.bindPopup(() => stopPopupHtml(st), { minWidth: 290, maxWidth: 320, autoPanPadding: [20, 20] });
        mk.on("popupopen", () => { planState.__popLine = l.ln.line; const m = document.getElementById("planMap"); if (m) m.dataset.role = role; });
        mk.on("popupclose", () => { planState.__popLine = null; });
        return mk;
      };
      sp.forEach((p, x) => { if (x > 0 && x < sp.length - 1) bindStop(L.circleMarker(p, { radius: 5, color: c, fillColor: "#fff", fillOpacity: 1, weight: 2.5 }).addTo(lay), sv[x], "mid"); });
      const a = sp[0], b = sp[sp.length - 1];
      if (a && !sub && typeof busSignIcon === "function") bindStop(L.marker(a, { icon: busSignIcon(c, true), zIndexOffset: 300 }).addTo(lay), sv[0], "board");
      if (b && !sub && typeof busSignIcon === "function") bindStop(L.marker(b, { icon: busSignIcon("#374151", false), zIndexOffset: 300 }).addTo(lay), sv[sv.length - 1], "alight");
      if (a) bindStop(L.marker(a, { icon: L.divIcon({ className: "", html: `<div style="background:${c};color:#fff;padding:2px 6px;border-radius:8px;font-size:12px;font-weight:700;white-space:nowrap;cursor:pointer;">${sub ? "🚇" : "🚏"} ${esc(nm)} 타기</div>`, iconAnchor: [-14, 36] }) }).addTo(lay), sv[0], "board");
      if (b) bindStop(L.marker(b, { icon: L.divIcon({ className: "", html: `<div style="background:#111827;color:#fff;padding:2px 6px;border-radius:8px;font-size:12px;white-space:nowrap;cursor:pointer;">🔔 내리기</div>`, iconAnchor: [-10, 30] }) }).addTo(lay), sv[sv.length - 1], "alight");
      pts.push(...path);
    }
  });
  planState.pathCheck = chk;
  if (pts.length) planState.map.fitBounds(pts, { padding: [30, 30] });
  document.querySelectorAll("[data-plan-card]").forEach(c => { const on = c.dataset.planCard === String(i); if (c.classList.contains("nv-card")) c.classList.toggle("sel", on); else c.style.boxShadow = on ? "0 0 0 2px var(--primary)" : ""; });
  if (planState.scrollOnShow) $("planMap").scrollIntoView({ behavior: "smooth", block: "center" });
  planState.scrollOnShow = true;
  // 걷는 구간은 뒤이어 실제 보행 경로로 바꿔요 (다른 경로를 누르면 중단)
  for (const w of walks) {
    if (tok !== planState.__drawTok) return;
    try { const g = await planWalkPath(w.a, w.b); if (g && tok === planState.__drawTok) w.pl.setLatLngs(g); } catch {}
  }
};
(() => {
  const st = document.createElement("style");
  st.textContent = `
#planMap[data-role="board"] .nvs-row.me .nvs-no::after{content:" 탈 버스";font-size:11px;font-weight:800;color:#fff;background:#1f6feb;border-radius:4px;padding:1px 5px;margin-left:6px;vertical-align:2px;}
#planMap[data-role="mid"] .nvs-row.me .nvs-no::after{content:" 타고 가는 버스";font-size:11px;font-weight:800;color:#1f6feb;margin-left:4px;}
#planMap[data-role="alight"] .nvs-row.me .nvs-no::after{content:" 내릴 버스";font-size:11px;font-weight:800;color:#111827;margin-left:4px;}
.plan-lock-toast{position:absolute;left:50%;top:12px;transform:translateX(-50%);z-index:1000;background:rgba(17,24,39,.92);color:#fff;font-size:13px;font-weight:600;padding:8px 14px;border-radius:10px;box-shadow:0 2px 8px rgba(0,0,0,.25);pointer-events:none;white-space:nowrap;max-width:92%;overflow:hidden;text-overflow:ellipsis;}
#planPickStart.armed,#planPickEnd.armed{box-shadow:0 0 0 3px rgba(31,111,235,.35);}`;
  document.head.appendChild(st);
  const r0 = nvsRowsHtml;
  nvsRowsHtml = function (list, cur, stopId) {
    if (planState.__popLine && stopId != null && document.querySelector(`#planMap .leaflet-popup [data-popup-arrive="${CSS.escape(String(stopId))}"]`)) cur = planState.__popLine;
    return r0.call(this, list, cur, stopId);
  };
  // ----- 출발지·도착지 고정 -----
  planState.armed = null;
  const toast = msg => {
    const box = document.getElementById("planMap"); if (!box) return;
    let t = box.querySelector(".plan-lock-toast");
    if (!t) { t = document.createElement("div"); t.className = "plan-lock-toast"; box.appendChild(t); }
    t.textContent = msg; t.style.display = "";
    clearTimeout(t._h); t._h = setTimeout(() => { t.style.display = "none"; }, 2600);
  };
  const markBtns = () => {
    const a = document.getElementById("planPickStart"), b = document.getElementById("planPickEnd");
    if (a) a.classList.toggle("armed", planState.armed === "start");
    if (b) b.classList.toggle("armed", planState.armed === "end");
  };
  // 버튼을 직접 눌렀을 때만 '바꾸기' 상태가 됨
  document.addEventListener("click", e => {
    const b = e.target.closest && e.target.closest("#planPickStart, #planPickEnd");
    if (!b) return;
    planState.armed = b.id === "planPickStart" ? "start" : "end";
    setTimeout(() => { markBtns(); toast(planState.armed === "start" ? "지도에서 새 출발지를 눌러 주세요" : "지도에서 새 도착지를 눌러 주세요"); }, 0);
  }, true);
  const e0 = planEnsureMap;
  planEnsureMap = function () {
    const ok = e0.apply(this, arguments);
    const m = planState.map;
    if (ok && m && !m.__lockHook) { m.__lockHook = true; m.on("preclick", () => { planState.__mapClickAt = Date.now(); }); }
    return ok;
  };
  const p0 = planSetPoint;
  planSetPoint = function (which, p, label) {
    const fromMap = !label && planState.__mapClickAt && Date.now() - planState.__mapClickAt < 80;
    if (fromMap) {
      planState.__mapClickAt = 0;
      if (planState.armed) which = planState.armed;
      else if (planState.start && planState.end) {
        toast("📌 출발·도착이 고정돼 있어요. 바꾸려면 「🟢 출발지 찍기」·「🔴 도착지 찍기」를 먼저 누르세요");
        return;
      } else if (planState[which]) which = planState.start ? "end" : "start";
      planState.armed = null; markBtns();
    }
    return p0.call(this, which, p, label);
  };
})();

// 🚲🚶 도보·자전거 길찾기 옵션
//  - 자전거: 자전거도로 우선 / 최단거리 / 편안한 길(오르막·차도·험한 길 피함)
//  - 도보: 큰길 우선(골목·샛길 피함, 밝은 길) / 최단거리 / 편안한 길(계단·오르막 피함)
//  - 공개 경로 계산(Valhalla, OpenStreetMap)으로 옵션별 경로를 계산, 안 되면 기존 방식으로
const ROAD_OPTS = {
  bike: [
    ["bikeway", "🚲 자전거도로 우선", { bicycle: { bicycle_type: "Hybrid", use_roads: 0.05, cycling_speed: 15, avoid_bad_surfaces: 0.5 } }],
    ["short", "📏 최단거리", { bicycle: { shortest: true, cycling_speed: 15 } }],
    ["comfy", "😌 편안한 길", { bicycle: { bicycle_type: "City", use_roads: 0.1, use_hills: 0, avoid_bad_surfaces: 0.9, cycling_speed: 13 } }]
  ],
  foot: [
    ["main", "🛣 큰길 우선", { pedestrian: { walkway_factor: 1.3, sidewalk_factor: 0.7, alley_factor: 4, driveway_factor: 4, use_lit: 1, step_penalty: 30 } }],
    ["short", "📏 최단거리", { pedestrian: { shortest: true } }],
    ["comfy", "😌 편안한 길", { pedestrian: { use_hills: 0, step_penalty: 120, walkway_factor: 0.8, alley_factor: 2, max_hiking_difficulty: 1, use_lit: 0.5 } }]
  ]
};
planState.roadOpt = planState.roadOpt || { bike: "bikeway", foot: "main" };
const VH_TYPE = { 1: ["depart"], 2: ["depart"], 3: ["depart"], 4: ["arrive"], 5: ["arrive"], 6: ["arrive"], 7: ["continue", "straight"], 8: ["continue", "straight"],
  9: ["turn", "slight right"], 10: ["turn", "right"], 11: ["turn", "sharp right"], 12: ["turn", "uturn"], 13: ["turn", "uturn"], 14: ["turn", "sharp left"], 15: ["turn", "left"], 16: ["turn", "slight left"],
  17: ["continue", "straight"], 18: ["turn", "slight right"], 19: ["turn", "slight left"], 20: ["turn", "slight right"], 21: ["turn", "slight left"], 22: ["continue", "straight"], 23: ["turn", "slight right"], 24: ["turn", "slight left"], 25: ["continue", "straight"],
  26: ["roundabout", "straight"], 27: ["continue", "straight"] };
function vhToOsrm(trip) {
  const leg = trip.legs[0], g = vhDecode(leg.shape);
  const steps = (leg.maneuvers || []).map(m => {
    const t = VH_TYPE[m.type] || ["continue", "straight"], p = g[Math.min(m.begin_shape_index || 0, g.length - 1)];
    return { maneuver: { type: t[0], modifier: t[1], location: [p[1], p[0]], exit: m.roundabout_exit_count }, name: (m.street_names || [])[0] || "", distance: m.length * 1000, duration: m.time };
  });
  return { distance: trip.summary.length * 1000, duration: trip.summary.time, geometry: { type: "LineString", coordinates: g.map(([a, b]) => [b, a]) }, legs: [{ steps }] };
}
async function vhRoadRoutes(mode, s, e, opt) {
  const o = (ROAD_OPTS[mode] || []).find(x => x[0] === opt);
  if (!o) throw new Error("옵션 없음");
  const costing = mode === "bike" ? "bicycle" : "pedestrian";
  const body = { locations: [{ lat: s.lat, lon: s.lng }, { lat: e.lat, lon: e.lng }], costing, costing_options: o[2], directions_options: { language: "ko-KR" }, alternates: 1 };
  const wait = Math.max(0, vhLast + 700 - Date.now()); vhLast = Date.now() + wait;
  if (wait) await new Promise(r => setTimeout(r, wait));
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 15000);
  try {
    const j = await (await fetch(`${VH_URL}/route`, { method: "POST", body: JSON.stringify(body), signal: ctl.signal })).json();
    if (!j.trip) throw new Error((j && j.error) || "경로 없음");
    return [j.trip, ...(j.alternates || []).map(a => a.trip)].filter(Boolean).map(vhToOsrm);
  } finally { clearTimeout(t); }
}
(() => {
  const f0 = roadFetch;
  roadFetch = function (mode, s, e) {
    if (mode !== "foot" && mode !== "bike") return f0.apply(this, arguments);
    const opt = planState.roadOpt[mode];
    const key = `${mode}:${opt}:${s.lat.toFixed(5)},${s.lng.toFixed(5)}:${e.lat.toFixed(5)},${e.lng.toFixed(5)}`;
    if (roadCache.has(key)) return roadCache.get(key);
    const p = vhRoadRoutes(mode, s, e, opt).catch(() => f0(mode, s, e));
    roadCache.set(key, p);
    p.catch(() => roadCache.delete(key));
    return p;
  };
  const st = document.createElement("style");
  st.textContent = `.road-opts{display:flex;gap:6px;margin:0 0 10px;flex-wrap:wrap;}
.road-opts button{flex:1;min-width:92px;border:1.5px solid var(--border,#dee2e6);background:#fff;color:#111827;border-radius:18px;padding:7px 8px;font-size:13.5px;font-weight:700;cursor:pointer;}
.road-opts button.on{background:#1d4ed8;border-color:#1d4ed8;color:#fff;}`;
  document.head.appendChild(st);
  const r0 = roadRender;
  roadRender = function (mode, routes) {
    const out = r0.apply(this, arguments);
    const opts = ROAD_OPTS[mode];
    const box = document.getElementById("roadResult");
    if (opts && box) {
      const cur = planState.roadOpt[mode];
      const bar = document.createElement("div");
      bar.className = "road-opts";
      bar.innerHTML = opts.map(([k, nm]) => `<button type="button" data-opt="${k}" class="${k === cur ? "on" : ""}">${nm}</button>`).join("");
      bar.querySelectorAll("[data-opt]").forEach(b => b.onclick = () => { planState.roadOpt[mode] = b.dataset.opt; findShortestRoute(); });
      const head = box.querySelector(".nv-head");
      if (head) head.insertAdjacentElement("afterend", bar); else box.prepend(bar);
      const nm = (opts.find(o => o[0] === cur) || [])[1];
      const tag = box.querySelector('.nv-card[data-road="0"] .nv-tags span');
      if (tag && nm) tag.textContent = nm.replace(/^\S+\s/, "");
    }
    return out;
  };
})();
// 🕘 최근 길찾기: 처음엔 목록을 숨기고 「최근 길찾기 보기」를 누르면 열림, 「닫기」로 다시 숨김
(() => {
  planState.histOpen = false;
  const h0 = planHistoryRender;
  planHistoryRender = function () {
    const out = h0.apply(this, arguments);
    const box = document.getElementById("planHistory");
    if (!box || !box.innerHTML.trim()) return out;
    const n = planHistLoad().length;
    if (!planState.histOpen) {
      box.innerHTML = `<button type="button" class="btn secondary small" style="margin:10px 0 4px;" onclick="planState.histOpen=true;planHistoryRender()">🕘 최근 길찾기 보기 <span class="muted" style="font-weight:400;">(${n}개)</span></button>`;
    } else {
      const btns = box.querySelector("span[style*='display:flex; gap:6px']");
      if (btns && !btns.querySelector(".ph-close")) btns.insertAdjacentHTML("beforeend", `<button type="button" class="btn secondary small ph-close" onclick="planState.histOpen=false;planHistoryRender()">닫기 ✕</button>`);
    }
    return out;
  };
  try { planHistoryRender(); } catch {}
})();

// ⏱ 대중교통 결과: 총 걸리는 시간이 짧은 경로부터 (같으면 덜 걷는 경로, 덜 갈아타는 경로 순)
(() => {
  const s0 = nvSorted;
  nvSorted = function (kind) {
    if (kind !== "best") return s0.apply(this, arguments);
    const all = planState.allResults || planState.results || [];
    return all.filter(j => !j.walkOnly && !j.taxiOnly)
      .sort((a, b) => Math.round(a.total) - Math.round(b.total) || a.walk - b.walk || a.transfers - b.transfers);
  };
})();
// 🕘 최근 길찾기 닫기 버튼 이름: 「최근 길찾기 안 보기」
(() => {
  const h1 = planHistoryRender;
  planHistoryRender = function () {
    const out = h1.apply(this, arguments);
    const b = document.querySelector("#planHistory .ph-close");
    if (b) b.textContent = "🕘 최근 길찾기 안 보기";
    return out;
  };
})();

// 🚶🚲 도보·자전거 3가지 코스를 미리 모두 계산하고, 서로 다른 길이 되도록 검증해서 나눠 줌
//  - 코스마다 경로 계산(+다른 길 후보 2개)을 받아, 겹치는 비율이 80% 넘으면 같은 길로 보고 다른 후보로 바꿈
//  - 최단거리 코스는 모든 후보 중 가장 짧은 길, 나머지는 각 조건에 맞는 후보 중 앞 코스와 다른 길
//  - 정말 길이 하나뿐인 짧은 구간은 「같은 길」이라고 알려 줌
//  - 지도에는 고른 코스를 진하게, 다른 코스는 옅은 회색으로 함께 보여 줌
function roadOverlap(a, b) {
  // a 경로 위 점들 중 b 경로 25m 안에 있는 비율
  const G = 0.00025, cell = (la, lo) => `${Math.round(la / G)}:${Math.round(lo / G)}`;
  const set = new Set();
  const dens = (coords, f) => { for (let i = 0; i < coords.length - 1; i++) { const [x1, y1] = coords[i], [x2, y2] = coords[i + 1]; const n = Math.max(1, Math.ceil(Math.hypot(x2 - x1, y2 - y1) / 0.00012)); for (let k = 0; k <= n; k++) f(y1 + (y2 - y1) * k / n, x1 + (x2 - x1) * k / n); } };
  dens(b.geometry.coordinates, (la, lo) => { const r = Math.round(la / G), c = Math.round(lo / G); for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) set.add(`${r + dr}:${c + dc}`); });
  let tot = 0, hit = 0;
  dens(a.geometry.coordinates, (la, lo) => { tot++; if (set.has(cell(la, lo))) hit++; });
  return tot ? hit / tot : 1;
}
async function vhRoadList(mode, s, e, opt) {
  const o = (ROAD_OPTS[mode] || []).find(x => x[0] === opt);
  const costing = mode === "bike" ? "bicycle" : "pedestrian";
  const body = { locations: [{ lat: s.lat, lon: s.lng }, { lat: e.lat, lon: e.lng }], costing, costing_options: o[2], directions_options: { language: "ko-KR" }, alternates: 2 };
  const wait = Math.max(0, vhLast + 700 - Date.now()); vhLast = Date.now() + wait;
  if (wait) await new Promise(r => setTimeout(r, wait));
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 15000);
  try {
    const j = await (await fetch(`${VH_URL}/route`, { method: "POST", body: JSON.stringify(body), signal: ctl.signal })).json();
    if (!j.trip) throw new Error((j && j.error) || "경로 없음");
    return [j.trip, ...(j.alternates || []).map(a => a.trip)].filter(Boolean).map(vhToOsrm).map(r => (r.__opt = opt, r));
  } finally { clearTimeout(t); }
}
const ROAD_COURSES = new Map();
function roadCourses(mode, s, e) {
  const key = `${mode}:${s.lat.toFixed(5)},${s.lng.toFixed(5)}:${e.lat.toFixed(5)},${e.lng.toFixed(5)}`;
  if (ROAD_COURSES.has(key)) return ROAD_COURSES.get(key);
  const p = (async () => {
    const opts = ROAD_OPTS[mode].map(o => o[0]);
    const lists = {};
    for (const o of opts) { try { lists[o] = await vhRoadList(mode, s, e, o); } catch { lists[o] = []; } }
    const pool = opts.flatMap(o => lists[o]);
    if (!pool.length) throw new Error("경로 없음");
    const out = {}, picked = [];
    const differs = r => picked.every(p => roadOverlap(r, p) < 0.8 && roadOverlap(p, r) < 0.8);
    // 1) 최단거리: 모든 후보 중 가장 짧은 길
    const shortest = [...pool].sort((a, b) => a.distance - b.distance)[0];
    out.short = { route: shortest, same: null }; picked.push(shortest);
    // 2) 나머지 코스: 자기 조건 후보 → (없으면) 다른 후보 중 앞 코스와 다른 길
    opts.filter(o => o !== "short").forEach(o => {
      let r = lists[o].find(differs);
      if (!r) r = pool.filter(x => !picked.includes(x)).sort((a, b) => a.distance - b.distance).find(differs);
      if (r) { out[o] = { route: r, same: null }; picked.push(r); }
      else {
        const base = lists[o][0] || shortest;
        const sameAs = opts.find(q => out[q] && roadOverlap(base, out[q].route) >= 0.8);
        out[o] = { route: base, same: sameAs || "short" };
      }
    });
    return out;
  })();
  ROAD_COURSES.set(key, p);
  p.catch(() => ROAD_COURSES.delete(key));
  return p;
}
(() => {
  const f1 = roadFetch;
  roadFetch = async function (mode, s, e) {
    if (mode !== "foot" && mode !== "bike") return f1.apply(this, arguments);
    let cs;
    try { cs = await roadCourses(mode, s, e); } catch { return f1.apply(this, arguments); }
    const sel = planState.roadOpt[mode];
    const order = [sel, ...ROAD_OPTS[mode].map(o => o[0]).filter(o => o !== sel)];
    planState.roadCourse = { mode, cs, order };
    // 고른 코스를 맨 앞에, 다른 코스는 같은 길이 아니면 뒤에 붙여요
    const seen = [];
    return order.map(o => cs[o] && Object.assign(cs[o].route, { __course: o, __same: cs[o].same }))
      .filter(r => r && (seen.includes(r) ? false : (seen.push(r), true)));
  };
  const r1 = roadRender;
  roadRender = function (mode, routes) {
    const out = r1.apply(this, arguments);
    const opts = ROAD_OPTS[mode], box = document.getElementById("roadResult");
    if (!opts || !box) return out;
    const nameOf = k => ((opts.find(o => o[0] === k) || [])[1] || "").replace(/^\S+\s/, "");
    // 카드 이름표: 코스 이름
    routes.slice(0, 3).forEach((r, i) => { const t = box.querySelector(`.nv-card[data-road="${i}"] .nv-tags span`); if (t && r.__course) t.textContent = nameOf(r.__course); });
    // 코스 버튼에 거리·시간 표시
    const rc = planState.roadCourse;
    if (rc && rc.mode === mode) {
      box.querySelectorAll(".road-opts [data-opt]").forEach(b => {
        const c = rc.cs[b.dataset.opt]; if (!c) return;
        const min = Math.round(c.route.duration / 60);
        b.innerHTML = `${(opts.find(o => o[0] === b.dataset.opt) || [])[1]}<div style="font-size:11.5px;font-weight:600;opacity:.85;">${(c.route.distance / 1000).toFixed(1)}km · ${min}분</div>`;
      });
      const cur = rc.cs[planState.roadOpt[mode]];
      if (cur && cur.same) {
        const note = document.createElement("div");
        note.className = "status-note";
        note.style.cssText = "margin:0 0 10px;font-size:13px;";
        note.textContent = `이 구간은 갈 수 있는 길이 하나뿐이라 「${nameOf(planState.roadOpt[mode])}」 코스가 「${nameOf(cur.same)}」 코스와 같은 길이에요.`;
        const bar = box.querySelector(".road-opts"); if (bar) bar.insertAdjacentElement("afterend", note);
      }
    }
    return out;
  };
  const m1 = roadShowOnMap;
  roadShowOnMap = function (i) {
    const out = m1.apply(this, arguments);
    try {
      const rs = planState.roadRoutes || [], lay = planState.layer;
      if ((planState.mode === "foot" || planState.mode === "bike") && lay) {
        rs.forEach((r, k) => {
          if (k === i || !r || r === rs[i]) return;
          const ll = r.geometry.coordinates.map(([x, y]) => [y, x]);
          const pl = L.polyline(ll, { color: "#9aa4b2", weight: 5, opacity: 0.55, dashArray: planState.mode === "foot" ? "1 9" : null, lineCap: "round" }).addTo(lay);
          pl.bindTooltip(`다른 코스: ${((ROAD_OPTS[planState.mode].find(o => o[0] === r.__course) || [])[1]) || ""}`, { sticky: true });
          pl.on("click", () => roadShowOnMap(k));
          pl.bringToBack();
        });
      }
    } catch {}
    return out;
  };
})();

// 🚗 자동차 길찾기: 「큰길 우선」·「최단거리」 2가지 코스 (서로 다른 길인지 검증)
//  - 큰길 우선: 좌·우회전과 골목·주택가 도로를 피하는 계산 + 기존 빠른 길(OSRM) 후보
//  - 최단거리: 거리가 가장 짧은 길
//  - 두 코스 모두 목적지를 오른편(차가 다니는 쪽)에 대도록 계산, 일방통행·회전 금지는 지도 자료 기준으로 지킴
ROAD_OPTS.car = [
  ["main", "🛣 큰길 우선", { auto: { use_living_streets: 0, maneuver_penalty: 25, service_penalty: 300, service_factor: 3, use_distance: 0, use_highways: 1 } }],
  ["short", "📏 최단거리", { auto: { shortest: true, use_living_streets: 0.3 } }]
];
planState.roadOpt.car = planState.roadOpt.car || "main";
VH_TYPE[5] = ["arrive", "right"]; VH_TYPE[6] = ["arrive", "left"]; VH_TYPE[2] = ["depart", "right"]; VH_TYPE[3] = ["depart", "left"];
(() => {
  const carBase = roadFetch; // 기존 자동차 경로(OSRM, 오른편 도착)
  async function vhCarList(s, e, opt) {
    const o = ROAD_OPTS.car.find(x => x[0] === opt);
    const body = { locations: [{ lat: s.lat, lon: s.lng }, { lat: e.lat, lon: e.lng, preferred_side: "same" }], costing: "auto", costing_options: o[2], directions_options: { language: "ko-KR" }, alternates: 2 };
    const wait = Math.max(0, vhLast + 700 - Date.now()); vhLast = Date.now() + wait;
    if (wait) await new Promise(r => setTimeout(r, wait));
    const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 15000);
    try {
      const j = await (await fetch(`${VH_URL}/route`, { method: "POST", body: JSON.stringify(body), signal: ctl.signal })).json();
      if (!j.trip) throw new Error((j && j.error) || "경로 없음");
      return [j.trip, ...(j.alternates || []).map(a => a.trip)].filter(Boolean).map(vhToOsrm);
    } finally { clearTimeout(t); }
  }
  const CAR_COURSES = new Map();
  function carCourses(s, e) {
    const key = `${s.lat.toFixed(5)},${s.lng.toFixed(5)}:${e.lat.toFixed(5)},${e.lng.toFixed(5)}`;
    if (CAR_COURSES.has(key)) return CAR_COURSES.get(key);
    const p = (async () => {
      let osrm = [];
      try { osrm = await carBase("car", s, e); } catch {}
      let main = [], short = [];
      try { main = await vhCarList(s, e, "main"); } catch {}
      try { short = await vhCarList(s, e, "short"); } catch {}
      const pool = [...osrm, ...main, ...short];
      if (!pool.length) throw new Error("경로 없음");
      // 최단거리: 모든 후보 중 가장 짧은 길
      const sh = [...pool].sort((a, b) => a.distance - b.distance)[0];
      // 큰길 우선: 빠른 길 후보(OSRM 1순위 → 큰길 계산) 중 최단거리 코스와 다른 길
      const differs = r => roadOverlap(r, sh) < 0.8 && roadOverlap(sh, r) < 0.8;
      // 너무 멀리 돌아가는 길(최단거리의 1.5배 + 1km 초과)은 큰길 코스로 쓰지 않음
      const nearOk = r => r.distance <= Math.max(sh.distance * 1.5, sh.distance + 1000);
      const mainCands = [osrm[0], ...main, ...osrm.slice(1)].filter(Boolean).filter(nearOk);
      let m = mainCands.find(differs) || pool.filter(r => r !== sh && nearOk(r)).sort((a, b) => a.duration - b.duration).find(differs);
      const out = { short: { route: sh, same: null } };
      out.main = m ? { route: m, same: null } : { route: mainCands[0] || sh, same: "short" };
      return out;
    })();
    CAR_COURSES.set(key, p);
    p.catch(() => CAR_COURSES.delete(key));
    return p;
  }
  roadFetch = async function (mode, s, e) {
    if (mode !== "car") return carBase.apply(this, arguments);
    let cs;
    try { cs = await carCourses(s, e); } catch { return carBase.apply(this, arguments); }
    const sel = planState.roadOpt.car || "main";
    const order = [sel, sel === "main" ? "short" : "main"];
    planState.roadCourse = { mode: "car", cs, order };
    const seen = [];
    return order.map(o => cs[o] && Object.assign(cs[o].route, { __course: o, __same: cs[o].same }))
      .filter(r => r && (seen.includes(r) ? false : (seen.push(r), true)));
  };
  // 지도: 다른 코스는 옅은 회색으로 함께 (자동차도)
  const m2 = roadShowOnMap;
  roadShowOnMap = function (i) {
    const out = m2.apply(this, arguments);
    try {
      const rs = planState.roadRoutes || [], lay = planState.layer;
      if (planState.mode === "car" && lay) {
        rs.forEach((r, k) => {
          if (k === i || !r || r === rs[i]) return;
          const ll = r.geometry.coordinates.map(([x, y]) => [y, x]);
          const pl = L.polyline(ll, { color: "#9aa4b2", weight: 5, opacity: 0.55, lineCap: "round" }).addTo(lay);
          pl.bindTooltip(`다른 코스: ${((ROAD_OPTS.car.find(o => o[0] === r.__course) || [])[1]) || ""}`, { sticky: true });
          pl.on("click", () => roadShowOnMap(k));
          pl.bringToBack();
        });
      }
    } catch {}
    return out;
  };
})();
(() => {
  const r2 = roadRender;
  roadRender = function (mode, routes) {
    const out = r2.apply(this, arguments);
    const rc = planState.roadCourse;
    if (mode === "car" && rc && rc.mode === "car") {
      document.querySelectorAll("#roadResult .road-opts [data-opt]").forEach(b => {
        const c = rc.cs[b.dataset.opt]; if (!c) return;
        const min = Math.round(c.route.duration / 60 * 1.15) + 2;
        const sub = b.querySelector("div"); if (sub) sub.textContent = `${(c.route.distance / 1000).toFixed(1)}km · ${min}분`;
      });
    }
    return out;
  };
})();

// 🚦 자동차: 「덜 막히는 길」 코스 — 국가교통정보센터 실시간 도로 속도로 후보 경로들을 검증해서 가장 덜 막히는 길을 골라요
//  - 후보: 빠른 길(OSRM, 다른 길 2개 포함) + 큰길 우선·최단거리·기본 계산 경로(각 다른 길 포함)
//  - 각 후보를 50m씩 나눠 같은 방향의 실시간 도로 구간 속도와 맞춰 보고, 실제 걸릴 시간과 원활·서행·정체 비율을 계산
//  - 실시간 시간이 가장 짧고 정체가 적은 길을 「덜 막히는 길」로, 모든 코스 버튼에 실시간 예상 시간·혼잡 막대를 표시
ROAD_OPTS.car.push(["free", "🚦 덜 막히는 길", { auto: {} }]);
const TRF_CACHE = { at: 0, key: "", spd: null };
async function trfLoad(bounds) {
  const b = bounds.pad(0.05);
  const key = [b.getWest(), b.getSouth(), b.getEast(), b.getNorth()].map(v => v.toFixed(3)).join(",");
  if (TRF_CACHE.key === key && Date.now() - TRF_CACHE.at < 4 * 60000) return TRF_CACHE.spd;
  const k = await itsKey();
  const u = `https://openapi.its.go.kr:9443/trafficInfo?apiKey=${k}&type=all&drcType=all&minX=${b.getWest().toFixed(5)}&maxX=${b.getEast().toFixed(5)}&minY=${b.getSouth().toFixed(5)}&maxY=${b.getNorth().toFixed(5)}&getType=json`;
  const ctl = new AbortController(), tm = setTimeout(() => ctl.abort(), 15000);
  const ue = `https://openapi.its.go.kr:9443/eventInfo?apiKey=${k}&type=all&eventType=all&minX=${b.getWest().toFixed(5)}&maxX=${b.getEast().toFixed(5)}&minY=${b.getSouth().toFixed(5)}&maxY=${b.getNorth().toFixed(5)}&getType=json`;
  const [j, je] = await Promise.all([fetch(u, { signal: ctl.signal }).then(r => r.json()).finally(() => clearTimeout(tm)), fetch(ue).then(r => r.json()).catch(() => null), trLoadGeo(b)]);
  // 돌발상황(사고·공사·통제 등): 링크 번호와 위치
  const ev = new Map(), evPts = [];
  ((je && je.body && je.body.items) || []).forEach(x => {
    const t = `${x.eventType || ""} ${x.eventDetailType || ""}`;
    if (!/사고|공사|통제|낙하물|고장|재해|행사|집회/.test(t)) return;
    const p = [+x.coordY, +x.coordX]; if (!p[0] || !p[1]) return;
    const e = { id: String(x.linkId || ""), p, type: x.eventType || "돌발", msg: String(x.message || "").replace(/<[^>]*>/g, "").replace(/^::/, "").slice(0, 80), road: x.roadName || "" };
    if (e.id) ev.set(e.id, e); evPts.push(e);
  });
  const spd = new Map();
  ((j.body && j.body.items) || []).forEach(x => { const sp = +x.speed; if (sp >= 0) spd.set(String(x.linkId), sp); });
  // 링크 선분 격자 색인 (방향 포함)
  const G = 0.002, grid = new Map(), cs = Math.cos(35.15 * Math.PI / 180);
  trLinkGeo.forEach((g, id) => {
    if (!spd.has(id)) return;
    g.lines.forEach(ln => {
      for (let i = 0; i < ln.length - 1; i++) {
        const a = ln[i], c = ln[i + 1];
        const seg = { id, a, c, brg: Math.atan2((c[1] - a[1]) * cs, c[0] - a[0]) };
        const cells = new Set();
        for (let y = Math.floor(Math.min(a[0], c[0]) / G); y <= Math.floor(Math.max(a[0], c[0]) / G); y++)
          for (let x = Math.floor(Math.min(a[1], c[1]) / G); x <= Math.floor(Math.max(a[1], c[1]) / G); x++) cells.add(`${y}:${x}`);
        cells.forEach(cc => { if (!grid.has(cc)) grid.set(cc, []); grid.get(cc).push(seg); });
      }
    });
  });
  TRF_CACHE.at = Date.now(); TRF_CACHE.key = key; TRF_CACHE.spd = { spd, grid, G, cs, n: spd.size, ev, evPts };
  return TRF_CACHE.spd;
}
// 경로의 실시간 예상 시간(초)과 원활·서행·정체 거리
function trfScore(route, T) {
  const ll = route.geometry.coordinates.map(([x, y]) => [y, x]);
  const M = 111320, cs = T.cs;
  let sec = 0, matched = 0, total = 0; const lv = [0, 0, 0], jam = [], evHit = new Set();
  for (let i = 0; i < ll.length - 1; i++) {
    const p = ll[i], q = ll[i + 1];
    const L0 = Math.hypot((q[0] - p[0]) * M, (q[1] - p[1]) * M * cs); if (L0 < 0.5) continue;
    const brg = Math.atan2((q[1] - p[1]) * cs, q[0] - p[0]);
    const n = Math.max(1, Math.ceil(L0 / 50));
    for (let k = 0; k < n; k++) {
      const t = (k + 0.5) / n, y = p[0] + (q[0] - p[0]) * t, x = p[1] + (q[1] - p[1]) * t, len = L0 / n;
      total += len;
      let best = null, bd = 22;
      const cy = Math.floor(y / T.G), cx = Math.floor(x / T.G);
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) (T.grid.get(`${cy + dy}:${cx + dx}`) || []).forEach(s => {
        let db = Math.abs(s.brg - brg); if (db > Math.PI) db = 2 * Math.PI - db;
        if (db > 0.7) return; // 같은 방향(약 40° 이내)만
        const ax = s.a[1] * M * cs, ay = s.a[0] * M, bx = s.c[1] * M * cs, by = s.c[0] * M, px = x * M * cs, py = y * M;
        const vx = bx - ax, vy = by - ay, LL = vx * vx + vy * vy;
        let u = LL ? ((px - ax) * vx + (py - ay) * vy) / LL : 0; u = Math.max(0, Math.min(1, u));
        const d = Math.hypot(px - (ax + u * vx), py - (ay + u * vy));
        if (d < bd) { bd = d; best = s; }
      });
      if (best) {
        const sp = Math.max(4, T.spd.get(best.id)), g = trLinkGeo.get(best.id);
        sec += len / (sp / 3.6); matched += len; const l2 = trLevel(sp, g ? g.max : 0); lv[l2] += len;
        if (l2 === 2) jam.push([y, x]);
        if (T.ev && T.ev.has(best.id)) evHit.add(best.id);
      } else sec += len / (25 / 3.6); // 실시간 정보 없는 골목·작은 길: 시속 25km
      // 링크 번호가 없는 돌발상황은 위치로(40m 안)
      if (T.evPts) T.evPts.forEach(e => { if (!evHit.has(e.id || e.p.join()) && Math.abs(e.p[0] - y) < 0.0004 && Math.abs(e.p[1] - x) < 0.0005) evHit.add(e.id || e.p.join()); });
    }
  }
  return { sec: sec + 60, total, matched, lv, jam, ev: evHit.size };
}
(() => {
  const f9 = roadFetch;
  const osrmAlts = async (s, e) => {
    const r = await fetch(`https://routing.openstreetmap.de/routed-car/route/v1/driving/${s.lng},${s.lat};${e.lng},${e.lat}?overview=full&geometries=geojson&steps=true&alternatives=3&approaches=unrestricted;curb`);
    const j = await r.json(); return j.code === "Ok" ? j.routes : [];
  };
  const FREE = new Map();
  roadFetch = async function (mode, s, e) {
    if (mode !== "car") return f9.apply(this, arguments);
    const wantFree = planState.roadOpt.car === "free";
    // 실시간 교통·다른 길 후보는 코스 계산과 동시에 미리 받아요 (속도)
    const key0 = `${s.lat.toFixed(5)},${s.lng.toFixed(5)}:${e.lat.toFixed(5)},${e.lng.toFixed(5)}`;
    const fresh = FREE.get(key0) && Date.now() - FREE.get(key0).at <= 4 * 60000;
    const trfP = fresh ? null : trfLoad(L.latLngBounds([[s.lat, s.lng], [e.lat, e.lng]]).pad(0.4)).catch(() => null);
    const oaP = fresh ? null : osrmAlts(s, e).catch(() => []);
    if (wantFree) planState.roadOpt.car = "main";
    const base = await f9.call(this, mode, s, e); // [큰길, 최단] (코스 계산·검증은 앞 단계)
    if (wantFree) planState.roadOpt.car = "free";
    // 다른 이동수단 계산이 동시에 끝나도 섞이지 않게, 이 결과에서 코스를 다시 모아요
    const cs = {};
    base.forEach(r => { if (r.__course && !cs[r.__course]) cs[r.__course] = { route: r, same: r.__same || null }; });
    const rc = { mode: "car", cs, order: [] };
    const key = `${s.lat.toFixed(5)},${s.lng.toFixed(5)}:${e.lat.toFixed(5)},${e.lng.toFixed(5)}`;
    try {
      let fr = FREE.get(key);
      if (!fr || Date.now() - fr.at > 4 * 60000) {
        const oa = (oaP ? await oaP : await osrmAlts(s, e).catch(() => [])) || [];
        const pool = [...base, ...oa].filter(Boolean);
        const bb = L.latLngBounds(pool.flatMap(r => r.geometry.coordinates.map(([x, y]) => [y, x])));
        const T = (trfP && await trfP) || await trfLoad(bb);
        if (!T || !T.n) throw new Error("실시간 교통 정보 없음");
        const sh = (rc.cs.short || rc.cs.main).route;
        pool.forEach(r => { r.__trf = trfScore(r, T); });
        // 정체·사고 구간을 막아 둔 상태로 한 번 더 계산 → 막히는 곳을 돌아가는 길 후보
        const near = (p, q) => Math.abs(p[0] - q.lat) < 0.0015 && Math.abs(p[1] - q.lng) < 0.0018;
        // 정체 구간은 이어진 덩어리마다 가운데 한 곳만 막아요 (계산 서버 제한: 다각형 꼭짓점 100개·둘레 10km)
        const spots = new Map();
        (T.evPts || []).forEach(ev => { if (!near(ev.p, s) && !near(ev.p, e) && bb.pad(0.1).contains(ev.p)) spots.set(ev.p.join(), ev.p); });
        pool.slice(0, 4).forEach(r => {
          let cl = [];
          const flush = () => { if (cl.length) { const p = cl[Math.floor(cl.length / 2)]; const k2 = `${Math.round(p[0] / 0.002)}:${Math.round(p[1] / 0.002)}`; if (!spots.has(k2) && !near(p, s) && !near(p, e)) spots.set(k2, p); } cl = []; };
          r.__trf.jam.forEach(p => { const q = cl[cl.length - 1]; if (q && (Math.abs(q[0] - p[0]) > 0.0009 || Math.abs(q[1] - p[1]) > 0.0011)) flush(); cl.push(p); });
          flush();
        });
        const polys = [...spots.values()].slice(0, 19).map(([la, lo]) => { const d = 0.0003, dl = 0.00036; return [[lo - dl, la - d], [lo + dl, la - d], [lo + dl, la + d], [lo - dl, la + d], [lo - dl, la - d]]; });
        let avoid = [];
        if (polys.length) {
          try {
            const body = { locations: [{ lat: s.lat, lon: s.lng }, { lat: e.lat, lon: e.lng, preferred_side: "same" }], costing: "auto", exclude_polygons: polys, directions_options: { language: "ko-KR" }, alternates: 1 };
            const wait = Math.max(0, vhLast + 700 - Date.now()); vhLast = Date.now() + wait;
            if (wait) await new Promise(r => setTimeout(r, wait));
            const j = await (await fetch(`${VH_URL}/route`, { method: "POST", body: JSON.stringify(body) })).json();
            if (j.trip) avoid = [j.trip, ...(j.alternates || []).map(a => a.trip)].filter(Boolean).map(vhToOsrm);
          } catch {}
          avoid.forEach(r => { r.__trf = trfScore(r, T); r.__avoid = true; });
        }
        const all = [...pool, ...avoid];
        // 덜 막히는 정도 점수: 실시간 걸리는 시간 + 정체 1km당 3분 + 서행 1km당 40초 + 사고·공사 1곳당 5분
        const score = r => r.__trf.sec + r.__trf.lv[2] * 0.18 + r.__trf.lv[1] * 0.04 + r.__trf.ev * 300;
        const nearOk = r => r.distance <= Math.max(sh.distance * 1.6, sh.distance + 2000);
        const best = all.filter(nearOk).sort((a, b) => score(a) - score(b))[0];
        const worst = [...base].sort((a, b) => score(b) - score(a))[0];
        fr = { at: Date.now(), best, base, spots: spots.size, cmp: worst && worst !== best ? { jam: worst.__trf.lv[2], ev: worst.__trf.ev } : null };
        FREE.set(key, fr);
      }
      const same = ["main", "short"].find(o => rc.cs[o] && (rc.cs[o].route === fr.best || (roadOverlap(rc.cs[o].route, fr.best) >= 0.85 && roadOverlap(fr.best, rc.cs[o].route) >= 0.85)));
      rc.cs.free = { route: fr.best, same: same || null, cmp: fr.cmp, spots: fr.spots };
      ["main", "short"].forEach(o => { if (rc.cs[o] && !rc.cs[o].route.__trf && TRF_CACHE.spd) rc.cs[o].route.__trf = trfScore(rc.cs[o].route, TRF_CACHE.spd); });
      planState.trfAt = TRF_CACHE.at;
    } catch (err) { rc.cs.free = null; planState.trfErr = err.message || "실시간 교통 정보 없음"; }
    const sel = planState.roadOpt.car;
    const order = [sel, ...["main", "short", "free"].filter(o => o !== sel)];
    rc.order = order;
    const seen = [];
    order.forEach(o => { const c = rc.cs[o]; if (!c || seen.includes(c.route)) return; c.route.__course = o; seen.push(c.route); });
    seen.__rc = rc; planState.roadCourse = rc;
    return seen;
  };
  const st = document.createElement("style");
  st.textContent = `.trf-bar{display:flex;height:6px;border-radius:3px;overflow:hidden;margin-top:4px;background:#e9ecef;}
.trf-bar i{display:block;height:100%;}
.trf-note{font-size:12px;color:#5d6876;margin:-4px 0 10px;line-height:1.5;}`;
  document.head.appendChild(st);
  const rtMin = r => r.__trf ? Math.round(r.__trf.sec / 60) : Math.round(r.duration / 60 * 1.15) + 2;
  const bar = r => {
    if (!r.__trf) return "";
    const [a, b, c] = r.__trf.lv, u = Math.max(1, r.__trf.total - a - b - c), t = a + b + c + u;
    return `<div class="trf-bar" title="원활·서행·정체·정보 없음"><i style="width:${a / t * 100}%;background:#12b886"></i><i style="width:${b / t * 100}%;background:#fd7e14"></i><i style="width:${c / t * 100}%;background:#e03131"></i><i style="width:${u / t * 100}%;background:#ced4da"></i></div>`;
  };
  const r9 = roadRender;
  roadRender = function (mode, routes) {
    if (routes && routes.__rc) planState.roadCourse = routes.__rc;
    const out = r9.apply(this, arguments);
    if (mode !== "car") return out;
    const rc = routes.__rc || planState.roadCourse, box = document.getElementById("roadResult");
    if (!rc || !box) return out;
    const nm = k => ((ROAD_OPTS.car.find(o => o[0] === k) || [])[1] || "").replace(/^\S+\s/, "");
    box.querySelectorAll(".road-opts [data-opt]").forEach(b => {
      const c = rc.cs[b.dataset.opt];
      if (!c) { if (b.dataset.opt === "free") { b.disabled = true; b.title = planState.trfErr || ""; b.innerHTML = `🚦 덜 막히는 길<div style="font-size:11.5px;font-weight:600;opacity:.85;">실시간 정보 없음</div>`; } return; }
      b.innerHTML = `${(ROAD_OPTS.car.find(o => o[0] === b.dataset.opt) || [])[1]}<div style="font-size:11.5px;font-weight:600;opacity:.85;">${(c.route.distance / 1000).toFixed(1)}km · ${c.route.__trf ? "실시간 " : ""}${rtMin(c.route)}분</div>${bar(c.route)}`;
    });
    // 카드 시간도 실시간 교통 기준으로
    routes.slice(0, 3).forEach((r, i) => {
      const card = box.querySelector(`.nv-card[data-road="${i}"]`); if (!card || !r.__trf) return;
      const min = rtMin(r), arr = new Date(Date.now() + min * 60000);
      const mEl = card.querySelector(".nv-min"); if (mEl) mEl.innerHTML = `${Math.floor(min / 60) ? `${Math.floor(min / 60)}<small>시간</small> ` : ""}${min % 60}<small>분</small>`;
      const aEl = card.querySelector(".nv-arr"); if (aEl) aEl.textContent = `${hhmm(arr)} 도착`;
      const sub = card.querySelector(".nv-sub"); if (sub && !sub.dataset.trf) { sub.dataset.trf = 1; const [g, y, rr] = r.__trf.lv; sub.insertAdjacentHTML("beforeend", `<br>🚦 실시간 교통: 원활 ${(g / 1000).toFixed(1)}km · 서행 ${(y / 1000).toFixed(1)}km · 정체 ${(rr / 1000).toFixed(1)}km${r.__trf.ev ? ` · <b style="color:#e03131">⚠ 사고·공사 ${r.__trf.ev}곳 지남</b>` : ""}${bar(r)}`); }
      const t = card.querySelector(".nv-tags span"); if (t && r.__course) t.textContent = nm(r.__course);
    });
    const cur = planState.roadOpt.car, fr = rc.cs.free;
    const optBar = box.querySelector(".road-opts");
    if (optBar && !box.querySelector(".trf-note")) {
      const at = planState.trfAt ? new Date(planState.trfAt) : null;
      const msg = !fr ? `🚦 실시간 교통 정보를 불러오지 못해 「덜 막히는 길」을 계산하지 못했어요.`
        : fr.same ? `🚦 지금은 「${nm(fr.same)}」 코스가 가장 덜 막히는 길이에요${at ? ` (${hhmm(at)} 국가교통정보센터 실시간 속도 기준)` : ""}.`
        : `🚦 「덜 막히는 길」은 정체 구간·사고·공사 지점을 피해서 찾은 길이에요${fr.cmp ? ` (정체 ${(fr.cmp.jam / 1000).toFixed(1)}km → ${(fr.route.__trf.lv[2] / 1000).toFixed(1)}km${fr.cmp.ev ? `, 사고·공사 ${fr.cmp.ev}곳 → ${fr.route.__trf.ev}곳` : ""})` : ""}.`;
      const legend = ` 시간은 국가교통정보센터 실시간 도로 속도${at ? `(${hhmm(at)})` : ""}로 계산했어요. 막대: <b style="color:#12b886">원활</b>·<b style="color:#fd7e14">서행</b>·<b style="color:#e03131">정체</b>·<span style="color:#adb5bd">정보 없음</span>`;
      optBar.insertAdjacentHTML("afterend", `<div class="trf-note">${msg}${fr ? legend : ""}</div>`);
    }
    return out;
  };
})();

// 도보·자전거 결과도 화면에 그릴 때 자기 코스 정보를 쓰도록 (동시에 계산할 때 섞임 방지)
//  + 지금 보고 있는 이동수단의 경로 계산을 먼저 (다른 수단의 미리 계산은 잠시 뒤로)
(() => {
  const ff = roadFetch;
  roadFetch = async function (mode, s, e) {
    const r = await ff.apply(this, arguments);
    if ((mode === "foot" || mode === "bike") && Array.isArray(r) && !r.__rc && planState.roadCourse && planState.roadCourse.mode === mode) r.__rc = planState.roadCourse;
    return r;
  };
  const rr = roadRender;
  roadRender = function (mode, routes) { if (routes && routes.__rc) planState.roadCourse = routes.__rc; return rr.apply(this, arguments); };
  const v0 = vhRoadList;
  vhRoadList = async function (mode) { if (planState.mode !== mode) await new Promise(r => setTimeout(r, 5000)); return v0.apply(this, arguments); };
})();

// 지도: 자동차 경로를 볼 때 근처 사고·공사(돌발상황) 지점을 ⚠ 로 표시
(() => {
  const mm = roadShowOnMap;
  roadShowOnMap = function (i) {
    const out = mm.apply(this, arguments);
    try {
      const T = TRF_CACHE.spd, lay = planState.layer, r = (planState.roadRoutes || [])[i];
      if (planState.mode === "car" && T && T.evPts && lay && r) {
        const bb = L.latLngBounds(r.geometry.coordinates.map(([x, y]) => [y, x])).pad(0.15);
        T.evPts.filter(e => bb.contains(e.p)).forEach(e => {
          L.marker(e.p, { icon: L.divIcon({ className: "", iconSize: [26, 26], iconAnchor: [13, 13], html: `<div style="width:26px;height:26px;border-radius:50%;background:#e03131;border:2px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,.4);display:flex;align-items:center;justify-content:center;color:#fff;font-size:14px;">⚠</div>` }), zIndexOffset: 500 })
            .bindTooltip(`<b>${esc(e.type)}</b> ${esc(e.road)}<br>${esc(e.msg)}`, { direction: "top" }).addTo(lay);
        });
      }
    } catch {}
    return out;
  };
})();

// 🚲 자전거: 자동차 전용도로·고속도로를 지나지 않는 길만 / 🚗 자동차: 고속도로·유료도로 이용 여부 표시
//  - mroad.json: 광주·전남 일대 고속도로(나들목 포함)·자동차 전용도로(무진대로·빛고을대로·2순환로 등)·유료 구간 선 자료 (OpenStreetMap)
//  - 자전거 후보 경로마다 20m 간격으로 이 선들과 겹치는지(6m 안, 같은 방향) 검증해서, 80m 넘게 겹치면 그 길은 빼고 그 구간을 막아 다시 계산
//  - 자동차 경로는 고속도로·유료 구간·자동차 전용도로를 몇 km 지나는지 계산해서 코스 버튼과 카드에 표시
let MROAD = null;
function mroadDec(s) {
  const out = []; let i = 0, la = 0, lo = 0;
  while (i < s.length) {
    for (const k of [0, 1]) {
      let b, sh = 0, r = 0;
      do { b = s.charCodeAt(i++) - 63; r |= (b & 31) << sh; sh += 5; } while (b >= 32);
      const d = r & 1 ? ~(r >> 1) : r >> 1;
      if (k) lo += d; else la += d;
    }
    out.push([la / 1e5, lo / 1e5]);
  }
  return out;
}
function mroadLoad() {
  if (!MROAD) {
    MROAD = fetch("mroad.json?v=1").then(r => { if (!r.ok) throw new Error("mroad"); return r.json(); }).then(j => {
      const G = 0.002, cs = Math.cos(35.15 * Math.PI / 180), grid = new Map();
      const ways = j.w.map(([ni, k, enc]) => ({ n: j.n[ni] || "", k, g: mroadDec(enc) }));
      ways.forEach((w, wi) => {
        for (let i = 0; i < w.g.length - 1; i++) {
          const a = w.g[i], c = w.g[i + 1], seg = { wi, a, c, brg: Math.atan2((c[1] - a[1]) * cs, c[0] - a[0]) };
          for (let y = Math.floor(Math.min(a[0], c[0]) / G); y <= Math.floor(Math.max(a[0], c[0]) / G); y++)
            for (let x = Math.floor(Math.min(a[1], c[1]) / G); x <= Math.floor(Math.max(a[1], c[1]) / G); x++) {
              const key = `${y}:${x}`; if (!grid.has(key)) grid.set(key, []); grid.get(key).push(seg);
            }
        }
      });
      return { ways, grid, G, cs };
    }).catch(e => { MROAD = null; throw e; });
  }
  return MROAD;
}
// 경로가 고속도로·자동차 전용도로 선을 따라 달리는 구간(이어진 덩어리)들
function mroadRuns(route, D) {
  if (route.__mrRuns) return route.__mrRuns;
  const ll = route.geometry.coordinates.map(([x, y]) => [y, x]), M = 111320, cs = D.cs;
  const runs = []; let cur = null, gap = 0;
  const close = () => { if (cur) runs.push(cur); cur = null; gap = 0; };
  for (let i = 0; i < ll.length - 1; i++) {
    const p = ll[i], q = ll[i + 1];
    const L0 = Math.hypot((q[0] - p[0]) * M, (q[1] - p[1]) * M * cs); if (L0 < 0.5) continue;
    const brg = Math.atan2((q[1] - p[1]) * cs, q[0] - p[0]), n = Math.max(1, Math.ceil(L0 / 20));
    for (let k = 0; k < n; k++) {
      const t = (k + 0.5) / n, y = p[0] + (q[0] - p[0]) * t, x = p[1] + (q[1] - p[1]) * t, len = L0 / n;
      let best = null, bd = 6;
      const cy = Math.floor(y / D.G), cx = Math.floor(x / D.G);
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) (D.grid.get(`${cy + dy}:${cx + dx}`) || []).forEach(s => {
        let db = Math.abs(s.brg - brg) % (2 * Math.PI); if (db > Math.PI) db = 2 * Math.PI - db;
        if (db > 0.45 && Math.PI - db > 0.45) return; // 같은 방향(양쪽)만, 위·아래로 교차하는 길은 제외
        const ax = s.a[1] * M * cs, ay = s.a[0] * M, bx = s.c[1] * M * cs, by = s.c[0] * M, px = x * M * cs, py = y * M;
        const vx = bx - ax, vy = by - ay, LL = vx * vx + vy * vy;
        let u = LL ? ((px - ax) * vx + (py - ay) * vy) / LL : 0; u = Math.max(0, Math.min(1, u));
        const d = Math.hypot(px - (ax + u * vx), py - (ay + u * vy));
        if (d < bd) { bd = d; best = s; }
      });
      if (best) {
        const w = D.ways[best.wi];
        if (!cur) cur = { len: 0, k: 0, names: {}, pts: [] };
        cur.len += len; cur.k |= w.k; cur.pts.push([y, x]);
        const nm = w.n || (w.k & 1 ? "고속도로 나들목" : "자동차 전용도로");
        if (!cur.names[nm]) cur.names[nm] = { len: 0, k: 0, hw: 0, toll: 0 };
        const o = cur.names[nm]; o.len += len; o.k |= w.k; gap = 0;
        if (w.k & 1) o.hw += len; if (w.k & 4) o.toll += len; // 구간마다 따로 (같은 도로라도 유료·무료 구간이 섞여 있어요)
      } else if (cur && ++gap > 2) close();
    }
  }
  close();
  route.__mrRuns = runs;
  return runs;
}
const mroadBad = (r, D) => mroadRuns(r, D).filter(x => x.len >= 80);

// 🚲 자전거 후보 검증: 자동차 전용도로·고속도로를 지나는 길은 빼고, 그 구간을 막아 다시 계산
(() => {
  const v1 = vhRoadList;
  vhRoadList = async function (mode, s, e, opt) {
    const rs = await v1.apply(this, arguments);
    if (mode !== "bike") return rs;
    let D; try { D = await mroadLoad(); } catch { return rs; }
    const ok = rs.filter(r => !mroadBad(r, D).length);
    ok.forEach(r => { r.__mrOk = true; });
    if (ok.length === rs.length) return rs;
    const pts = rs.flatMap(r => mroadBad(r, D)).flatMap(run => run.pts.filter((_, i) => i % 5 === 2));
    const polys = pts.slice(0, 18).map(([la, lo]) => { const d = 0.00025, dl = 0.0003; return [[lo - dl, la - d], [lo + dl, la - d], [lo + dl, la + d], [lo - dl, la + d], [lo - dl, la - d]]; });
    let re = [];
    try {
      const o = ROAD_OPTS.bike.find(x => x[0] === opt);
      const body = { locations: [{ lat: s.lat, lon: s.lng }, { lat: e.lat, lon: e.lng }], costing: "bicycle", costing_options: o ? o[2] : {}, exclude_polygons: polys, directions_options: { language: "ko-KR" }, alternates: 1 };
      const wait = Math.max(0, vhLast + 700 - Date.now()); vhLast = Date.now() + wait;
      if (wait) await new Promise(r => setTimeout(r, wait));
      const j = await (await fetch(`${VH_URL}/route`, { method: "POST", body: JSON.stringify(body) })).json();
      if (j.trip) re = [j.trip, ...(j.alternates || []).map(a => a.trip)].filter(Boolean).map(vhToOsrm).filter(r => !mroadBad(r, D).length);
    } catch {}
    re.forEach(r => { r.__opt = opt; r.__mrOk = true; r.__mrFixed = true; });
    const all = [...ok, ...re];
    if (!all.length) throw new Error("자동차 전용도로를 피하는 자전거 길 없음");
    return all;
  };
})();

// 🚗 자동차 경로: 고속도로·유료도로·자동차 전용도로 이용 정보
function mroadCarInfo(r, D) {
  if (r.__mrInfo) return r.__mrInfo;
  const hw = {}, toll = {}, mr = {};
  mroadRuns(r, D).filter(x => x.len >= 100).forEach(run => Object.entries(run.names).forEach(([nm, v]) => {
    if (v.hw >= 50) hw[nm] = (hw[nm] || 0) + v.hw;
    if (v.len - v.hw >= 100) mr[nm] = (mr[nm] || 0) + v.len - v.hw;
    if (v.toll >= 100) toll[nm] = (toll[nm] || 0) + v.toll;
  }));
  // 길찾기 서버가 알려 주는 유료·고속도로 표시도 함께 반영
  ((r.legs && r.legs[0] && r.legs[0].steps) || []).forEach(st => {
    const cls = st.__cls || (st.intersections || []).flatMap(i => i.classes || []);
    const nm = st.name || "이름 없는 구간";
    if (cls.includes("toll") && st.distance > 100 && !toll[nm]) toll[nm] = st.distance;
    if (cls.includes("motorway") && st.distance > 300 && !hw[nm] && /고속/.test(nm)) hw[nm] = st.distance;
  });
  const sum = o => Object.values(o).reduce((a, b) => a + b, 0);
  r.__mrInfo = { hw, toll, mr, hwM: sum(hw), tollM: sum(toll), mrM: sum(mr) };
  return r.__mrInfo;
}
(() => {
  const vo = vhToOsrm;
  vhToOsrm = function (trip) {
    const r = vo.apply(this, arguments);
    try { const ms = trip.legs[0].maneuvers || []; r.legs[0].steps.forEach((st, i) => { const m = ms[i] || {}; st.__cls = [m.toll ? "toll" : "", m.highway ? "motorway" : ""].filter(Boolean); }); } catch {}
    return r;
  };
  const rf = roadFetch;
  roadFetch = async function (mode, s, e) {
    const ld = mroadLoad().catch(() => null);
    const rs = await rf.apply(this, arguments);
    const D = await ld;
    if (!D || !Array.isArray(rs)) return rs;
    if (mode === "bike") {
      // 마지막으로 한 번 더 검증 (다른 계산 경로로 온 결과 포함)
      const good = rs.filter(r => !mroadBad(r, D).length);
      rs.forEach(r => { r.__mrOk = !mroadBad(r, D).length; });
      if (good.length && good.length < rs.length) { const out = good; out.__rc = rs.__rc; return out; }
    }
    if (mode === "car") rs.forEach(r => mroadCarInfo(r, D));
    return rs;
  };
  const st = document.createElement("style");
  st.textContent = `.rd-chips{display:flex;gap:3px;flex-wrap:wrap;justify-content:center;margin-top:3px;}
.rd-chips span{font-size:10.5px;font-weight:800;padding:1px 6px;border-radius:8px;line-height:1.5;}
.rd-free{background:#e6f9ee;color:#08883f;} .rd-toll{background:#fff4e6;color:#d9480f;} .rd-hw{background:#e7f0ff;color:#1b64da;}
.rd-line{display:block;margin-top:3px;}`;
  document.head.appendChild(st);
  const km = m => `${(m / 1000).toFixed(1)}km`;
  const list = o => Object.entries(o).sort((a, b) => b[1] - a[1]).map(([n, v]) => `${esc(n)} ${km(v)}`).join(", ");
  const rr = roadRender;
  roadRender = function (mode, routes) {
    const out = rr.apply(this, arguments);
    const box = document.getElementById("roadResult");
    if (!box || !Array.isArray(routes)) return out;
    if (mode === "car") {
      const rc = routes.__rc || planState.roadCourse;
      box.querySelectorAll(".road-opts [data-opt]").forEach(b => {
        const c = rc && rc.cs && rc.cs[b.dataset.opt], inf = c && c.route.__mrInfo;
        if (!inf || b.querySelector(".rd-chips")) return;
        b.insertAdjacentHTML("beforeend", `<div class="rd-chips">${inf.tollM ? `<span class="rd-toll">💰 유료</span>` : `<span class="rd-free">🆓 무료</span>`}${inf.hwM ? `<span class="rd-hw">🛣 고속도로</span>` : ""}</div>`);
      });
      routes.slice(0, 3).forEach((r, i) => {
        const sub = box.querySelector(`.nv-card[data-road="${i}"] .nv-sub`), inf = r.__mrInfo;
        if (!sub || !inf || sub.dataset.mr) return; sub.dataset.mr = 1;
        const tollTxt = inf.tollM ? `<b style="color:#d9480f">💰 유료도로 이용</b> (${list(inf.toll)}) · 통행료가 나와요` : `<b style="color:#08883f">🆓 무료 도로만 이용</b>`;
        const hwTxt = inf.hwM ? `<b style="color:#1b64da">🛣 고속도로 이용</b> (${list(inf.hw)})` : `🛣 고속도로 이용 안 함`;
        const mrTxt = inf.mrM ? ` · 🚗 자동차 전용도로 ${list(inf.mr)}` : "";
        sub.insertAdjacentHTML("beforeend", `<span class="rd-line">${tollTxt}</span><span class="rd-line">${hwTxt}${mrTxt}</span>`);
      });
    }
    if (mode === "bike") {
      routes.slice(0, 3).forEach((r, i) => {
        const sub = box.querySelector(`.nv-card[data-road="${i}"] .nv-sub`);
        if (!sub || sub.dataset.mr || r.__mrOk === undefined) return; sub.dataset.mr = 1;
        sub.insertAdjacentHTML("beforeend", r.__mrOk
          ? `<span class="rd-line" style="color:#08883f;font-weight:700;">✅ 자동차 전용도로·고속도로를 지나지 않는 길이에요${r.__mrFixed ? " (전용도로 구간을 피해서 다시 찾은 길)" : ""}</span>`
          : `<span class="rd-line" style="color:#e03131;font-weight:700;">⚠ 자동차 전용도로 구간이 있을 수 있어요. 다른 코스를 이용해 주세요.</span>`);
      });
    }
    return out;
  };
})();

// 📹 지도 검색: 지도에서 보고 있는 지역의 도로 CCTV 실시간 영상 (국가교통정보센터 · 국도/고속도로)
//  - 「📹 CCTV」를 켜면 지금 보이는 지도 범위의 CCTV를 불러와 지도에 표시하고, 지도를 옮기거나 장소를 검색하면 그 지역으로 다시 불러와요
//  - CCTV 이름으로 거르기 (예: 너릿재, 호남선, 산월) · 아이콘이나 목록을 누르면 실시간 영상 재생
const CCTV = { on: false, layer: null, list: [], seq: 0, cache: new Map(), hls: null, q: "" };
function cctvHlsLoad() {
  if (window.Hls) return Promise.resolve(window.Hls);
  if (!cctvHlsLoad.p) cctvHlsLoad.p = new Promise((ok, no) => {
    const s = document.createElement("script");
    s.src = "https://cdn.jsdelivr.net/npm/hls.js@1.5.17/dist/hls.min.js";
    s.onload = () => ok(window.Hls); s.onerror = () => { cctvHlsLoad.p = null; no(new Error("hls")); };
    document.head.appendChild(s);
  });
  return cctvHlsLoad.p;
}
async function cctvItsFetch(b) { // 국도·고속도로 CCTV: 범위 하나를 요청 두 번(국도/고속도로)으로 받아요 · 하나라도 실패하면 list.bad = true
  const k = await itsKey();
  const box = [b.getWest(), b.getEast(), b.getSouth(), b.getNorth()].map(v => v.toFixed(3));
  let bad = false;
  const one = async type => {
    const ac = new AbortController(), t = setTimeout(() => ac.abort(), 8000);
    try {
      const u = `https://openapi.its.go.kr:9443/cctvInfo?apiKey=${k}&type=${type}&cctvType=4&minX=${box[0]}&maxX=${box[1]}&minY=${box[2]}&maxY=${box[3]}&getType=json`;
      const r = await fetch(u, { signal: ac.signal }); if (!r.ok) throw new Error("its " + r.status);
      const j = await r.json();
      if (!j.response) throw new Error("its");
      const d = j.response.data || [];
      return (Array.isArray(d) ? d : [d]).filter(x => x && x.cctvurl && +x.coordy && +x.coordx).map(x => ({
        type, name: String(x.cctvname || "CCTV").trim(), lat: +x.coordy, lng: +x.coordx, url: x.cctvurl, at: Date.now()
      }));
    } catch { bad = true; return []; } finally { clearTimeout(t); }
  };
  const list = (await Promise.all([one("its"), one("ex")])).flat();
  list.bad = bad;
  return list;
}
const cctvTypeName = t => t === "ex" ? "고속도로" : "국도·일반도로";
function cctvIcon(c) {
  const bg = c.type === "ex" ? "#2b8a3e" : "#1b64da";
  return L.divIcon({ className: "", iconSize: [26, 26], iconAnchor: [13, 13], popupAnchor: [0, -12],
    html: `<div style="width:26px;height:26px;border-radius:8px;background:${bg};border:2px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,.4);display:flex;align-items:center;justify-content:center;font-size:14px;">📹</div>` });
}
function cctvStop() {
  try { if (CCTV.hls) CCTV.hls.destroy(); } catch {}
  CCTV.hls = null;
  document.querySelectorAll("video.cctv-vid").forEach(v => { try { v.pause(); v.removeAttribute("src"); v.load(); } catch {} });
}
async function cctvPlay(c, vid, msg) {
  cctvStop();
  // 영상 주소는 2시간만 쓸 수 있어서, 1시간이 지났으면 새로 받아요
  if (Date.now() - c.at > 60 * 60000) {
    try {
      const m = window.srchState.map, fresh = await cctvFetch(L.latLngBounds([c.lat - 0.002, c.lng - 0.002], [c.lat + 0.002, c.lng + 0.002]));
      const f = fresh.find(x => x.name === c.name); if (f) { c.url = f.url; c.at = f.at; }
    } catch {}
  }
  const fail = t => { if (msg) { msg.textContent = t; msg.style.display = "block"; } };
  vid.addEventListener("playing", () => { if (msg) msg.style.display = "none"; }, { once: true });
  if (vid.canPlayType("application/vnd.apple.mpegurl")) { vid.src = c.url; vid.play().catch(() => {}); return; }
  try {
    const Hls = await cctvHlsLoad();
    if (!Hls.isSupported()) return fail("이 브라우저에서는 영상을 재생할 수 없어요.");
    const h = new Hls({ liveSyncDurationCount: 2, maxBufferLength: 10 });
    CCTV.hls = h;
    h.on(Hls.Events.ERROR, (_, d) => { if (d && d.fatal) fail("영상을 불러오지 못했어요. 잠시 후 🔄 다시 보기를 눌러 주세요. (점검 중인 CCTV일 수 있어요)"); });
    h.loadSource(c.url); h.attachMedia(vid);
    vid.play().catch(() => {});
  } catch { fail("영상 재생 도구를 불러오지 못했어요."); }
}
function cctvPopupHtml(c, i) {
  return `<div class="cctv-pop" style="width:min(340px,76vw);">
    <div style="font-weight:800;font-size:14px;margin-bottom:2px;">📹 ${esc(c.name)}</div>
    <div class="muted" style="font-size:12px;margin-bottom:6px;">${cctvTypeName(c.type)} CCTV · 실시간 영상 (국가교통정보센터)</div>
    <div style="position:relative;background:#000;border-radius:8px;overflow:hidden;aspect-ratio:3/2;">
      <video class="cctv-vid" data-i="${i}" muted playsinline autoplay controls style="width:100%;height:100%;display:block;object-fit:contain;"></video>
      <div class="cctv-msg" style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center;color:#fff;font-size:13px;text-align:center;padding:10px;">영상 불러오는 중…</div>
    </div>
    <div style="display:flex;gap:6px;margin-top:6px;">
      <button class="btn secondary cctv-re" data-i="${i}" style="flex:1;padding:6px;font-size:13px;">🔄 다시 보기</button>
      <button class="btn secondary cctv-big" data-i="${i}" style="flex:1;padding:6px;font-size:13px;">⛶ 크게 보기</button>
    </div></div>`;
}
function cctvOpen(i) {
  const c = CCTV.list[i], m = window.srchState.map; if (!c || !m || !c.mk) return;
  if (!m.getBounds().contains(c.mk.getLatLng())) m.setView(c.mk.getLatLng(), Math.max(m.getZoom(), 14));
  c.mk.openPopup();
}
function cctvRenderList() {
  const box = document.getElementById("cctvList"); if (!box) return;
  if (!CCTV.on) { box.innerHTML = ""; return; }
  const q = CCTV.q.trim().toLowerCase();
  const rows = CCTV.list.map((c, i) => ({ c, i })).filter(({ c }) => !q || c.name.toLowerCase().includes(q));
  CCTV.list.forEach(c => { if (c.mk) c.mk.setOpacity(!q || c.name.toLowerCase().includes(q) ? 1 : 0.15); });
  const st = document.getElementById("cctvStat");
  if (st) st.textContent = CCTV.loading ? "CCTV 찾는 중…" : CCTV.err ? CCTV.err : `이 지역 CCTV ${CCTV.list.length}곳${q ? ` · 「${CCTV.q}」 ${rows.length}곳` : ""}`;
  box.innerHTML = rows.length ? rows.slice(0, 60).map(({ c, i }) => `<button class="cctv-row" data-i="${i}"><span class="cctv-dot" style="background:${c.type === "ex" ? "#2b8a3e" : "#1b64da"}"></span>${esc(c.name)}<small>${cctvTypeName(c.type)}</small></button>`).join("")
    : (CCTV.loading || CCTV.err ? "" : `<div class="muted" style="font-size:13px;padding:6px 2px;">${q ? "이름이 맞는 CCTV가 없어요." : "이 지역에는 국가교통정보센터 CCTV가 없어요. 지도를 옮기거나 축소해 보세요."}</div>`);
}
async function cctvRefresh() {
  const m = window.srchState.map; if (!CCTV.on || !m) return;
  const my = ++CCTV.seq;
  CCTV.loading = true; CCTV.err = ""; cctvRenderList();
  const show = list => { if (my !== CCTV.seq || !CCTV.on) return; cctvSync(m, CCTV, list); cctvRenderList(); };
  let list = null;
  try { list = await cctvFetch(cctvArea(m), show); }
  catch { CCTV.err = "CCTV 정보를 불러오지 못했어요. (로그인 후 사용할 수 있어요)"; }
  if (my !== CCTV.seq) return;
  CCTV.loading = false;
  if (list) show(list); else cctvRenderList();
}
(() => {
  const st = document.createElement("style");
  st.textContent = `.cctv-bar{display:flex;gap:6px;align-items:center;flex-wrap:wrap;margin-top:10px;}
.cctv-bar .cctv-tog{padding:7px 12px;font-size:14px;}
.cctv-bar .cctv-tog.on{background:#1b64da;color:#fff;border-color:#1b64da;}
.cctv-bar input{flex:1;min-width:140px;padding:7px 10px;font-size:14px;}
#cctvStat{font-size:13px;color:#5d6876;width:100%;}
#cctvList{display:flex;flex-wrap:wrap;gap:6px;margin-top:6px;max-height:150px;overflow:auto;}
.cctv-row{display:flex;align-items:center;gap:6px;border:1px solid var(--border);background:#fff;border-radius:16px;padding:4px 10px;font-size:13px;cursor:pointer;color:inherit;}
.cctv-row small{color:#868e96;font-size:11px;}
.cctv-dot{width:9px;height:9px;border-radius:50%;display:inline-block;}
`;
  document.head.appendChild(st);
  const mapEl = document.getElementById("srchMap"); if (!mapEl) return;
  mapEl.insertAdjacentHTML("beforebegin", `<div class="cctv-bar">
    <button type="button" class="btn secondary cctv-tog" id="cctvTog">📹 CCTV 보기</button>
    <input type="search" id="cctvQ" placeholder="CCTV 이름으로 찾기 (예: 너릿재, 호남선)" style="display:none;" autocomplete="off">
    <div id="cctvStat" style="display:none;"></div>
  </div><div id="cctvList"></div>`);
  const tog = document.getElementById("cctvTog"), qi = document.getElementById("cctvQ"), stat = document.getElementById("cctvStat");
  let moveT = null;
  const onMove = () => { clearTimeout(moveT); moveT = setTimeout(cctvRefresh, 300); };
  tog.addEventListener("click", () => {
    if (!srchEnsureMap()) return;
    const m = window.srchState.map;
    CCTV.on = !CCTV.on;
    tog.classList.toggle("on", CCTV.on);
    tog.textContent = CCTV.on ? "📹 CCTV 끄기" : "📹 CCTV 보기";
    qi.style.display = stat.style.display = CCTV.on ? "" : "none";
    if (CCTV.on) {
      if (!CCTV.layer) CCTV.layer = L.layerGroup();
      CCTV.layer.addTo(m);
      m.on("moveend", onMove);
      cctvRefresh();
    } else {
      cctvStop(); m.closePopup();
      m.off("moveend", onMove);
      if (CCTV.layer) { CCTV.layer.clearLayers(); m.removeLayer(CCTV.layer); }
      CCTV.list = []; CCTV.q = ""; qi.value = "";
      cctvRenderList();
    }
  });
  qi.addEventListener("input", () => { CCTV.q = qi.value; cctvRenderList(); });
  document.getElementById("cctvList").addEventListener("click", e => { const b = e.target.closest(".cctv-row"); if (b) cctvOpen(+b.dataset.i); });
  mapEl.addEventListener("click", e => {
    const re = e.target.closest(".cctv-re"), big = e.target.closest(".cctv-big");
    if (!re && !big) return;
    e.stopPropagation();
    const pop = e.target.closest(".cctv-pop"), vid = pop && pop.querySelector("video.cctv-vid");
    const c = CCTV.list.find(x => x.mk && x.mk.isPopupOpen()); if (!c || !vid) return;
    if (re) { const msg = pop.querySelector(".cctv-msg"); msg.textContent = "영상 불러오는 중…"; msg.style.display = "flex"; cctvPlay(c, vid, msg); return; }
    cctvFull(c, pop); // 전체화면
  }, true);
})();

// 📍 지도 검색 CCTV: 광주 시내 등 지자체 CCTV 설치 위치 (행정안전부 CCTV정보 조회서비스)
//  - 실시간 영상이 공개되지 않는 시내 CCTV(교통단속·생활방범·어린이보호 등)의 설치 위치·목적·촬영 방면·관리 기관을 지도에 표시
//  - 지도를 어느 정도 확대했을 때(동네 단위) 보이는 범위만 불러와요 · 목적별로 켜고 끌 수 있어요
const CCTV_PURP = { "교통단속": "#f08c00", "생활방범": "#7048e8", "어린이보호": "#f59f00", "교통정보수집": "#1098ad", "재난재해": "#e03131", "시설물관리": "#495057", "쓰레기단속": "#2f9e44" };
const cctvPurpColor = p => CCTV_PURP[p] || "#868e96";
Object.assign(CCTV, { loc: [], locLayer: null, locCache: new Map(), locSeq: 0, locNote: "", purpOff: new Set() });
async function cctvLocFetch(b) {
  const k = getEncodedServiceKey(); if (!k) throw new Error("key");
  const box = [b.getSouth(), b.getNorth(), b.getWest(), b.getEast()].map(v => v.toFixed(4));
  const key = box.join(",");
  const hit = CCTV.locCache.get(key);
  if (hit && Date.now() - hit.at < 60 * 60000) return hit;
  const E = encodeURIComponent;
  const q = `&${E("cond[WGS84_LAT::GTE]")}=${box[0]}&${E("cond[WGS84_LAT::LTE]")}=${box[1]}&${E("cond[WGS84_LOT::GTE]")}=${box[2]}&${E("cond[WGS84_LOT::LTE]")}=${box[3]}`;
  const j = await (await fetch(`https://apis.data.go.kr/1741000/cctv_info/info?serviceKey=${k}&pageNo=1&numOfRows=1000&returnType=json${q}`)).json();
  const body = j && j.response && j.response.body;
  if (!body) throw new Error("응답 없음");
  const items = (body.items && body.items.item) || [];
  // 같은 자리 여러 건은 하나로 묶어요
  const g = new Map();
  (Array.isArray(items) ? items : [items]).forEach(x => {
    const lat = +x.WGS84_LAT, lng = +x.WGS84_LOT; if (!lat || !lng) return;
    const id = `${lat.toFixed(5)},${lng.toFixed(5)}`;
    if (!g.has(id)) g.set(id, { lat, lng, recs: [] });
    g.get(id).recs.push({
      purp: x.INSTL_PRPS_SE_NM || "기타", addr: x.LCTN_ROAD_NM_ADDR || x.LCTN_LOTNO_ADDR || "", cams: +x.CAM_CNTOM || 0, px: x.CAM_PIXEL_CNT || "",
      angle: x.SHT_ANGLE_INFO || "", inst: x.MNG_INST_NM || "", tel: x.MNG_INST_TELNO || "", keep: x.KPNG_DAY_CNT || "", ym: x.INSTL_YM || ""
    });
  });
  const res = { at: Date.now(), list: [...g.values()], total: +body.totalCount || 0 };
  CCTV.locCache.set(key, res);
  return res;
}
function cctvLocPopup(p) {
  const rows = p.recs.map(r => `<div style="border-top:1px solid #eee;padding-top:5px;margin-top:5px;">
    <b style="color:${cctvPurpColor(r.purp)}">● ${esc(r.purp)}</b>${r.cams ? ` · 카메라 ${r.cams}대` : ""}${r.px ? ` · ${esc(r.px)}만 화소` : ""}
    ${r.angle ? `<br>📐 촬영 방면: ${esc(r.angle)}` : ""}
    <br>🏢 ${esc(r.inst)}${r.tel ? ` · <a href="tel:${esc(r.tel)}">${esc(r.tel)}</a>` : ""}${r.keep ? `<br>🗂 영상 보관 ${esc(r.keep)}일` : ""}${r.ym ? ` · 설치 ${esc(r.ym)}` : ""}</div>`).join("");
  return `<div style="min-width:220px;max-width:280px;font-size:13px;line-height:1.5;">
    <div style="font-weight:800;font-size:14px;">📍 CCTV 설치 위치${p.recs.length > 1 ? ` (${p.recs.length}건)` : ""}</div>
    <div>${esc(p.recs[0].addr)}</div>${rows}
    <div class="muted" style="font-size:11.5px;margin-top:6px;">실시간 영상은 공개되지 않는 CCTV예요 · 출처: 행정안전부 CCTV정보</div></div>`;
}
function cctvLocDraw() {
  if (!CCTV.locLayer) return;
  const q = CCTV.q.trim().toLowerCase(), sig = `${CCTV.on}|${q}|${[...CCTV.purpOff].join(",")}`;
  if (CCTV.locDrawn === CCTV.loc && CCTV.locSig === sig && (!CCTV.loc.length || CCTV.locLayer.getLayers().length)) return; // 바뀐 게 없으면 그대로
  CCTV.locDrawn = CCTV.loc; CCTV.locSig = sig;
  CCTV.locLayer.clearLayers();
  if (!CCTV.on) return;
  CCTV.loc.forEach(p => {
    const vis = p.recs.filter(r => !CCTV.purpOff.has(r.purp));
    if (!vis.length) return;
    if (q && !p.recs.some(r => (r.addr + r.purp + r.inst).toLowerCase().includes(q))) return;
    L.circleMarker([p.lat, p.lng], { radius: p.recs.length > 1 ? 7 : 5.5, color: "#fff", weight: 1.5, fillColor: cctvPurpColor(vis[0].purp), fillOpacity: 0.95 })
      .bindTooltip(`${esc(vis.map(r => r.purp).filter((v, i, a) => a.indexOf(v) === i).join("·"))} CCTV`, { direction: "top" })
      .bindPopup(() => cctvLocPopup(p), { maxWidth: 300 }).addTo(CCTV.locLayer);
  });
}
function cctvPurpBar() {
  const box = document.getElementById("cctvPurp"); if (!box) return;
  if (!CCTV.on || !CCTV.loc.length) { box.innerHTML = ""; return; }
  const cnt = {};
  CCTV.loc.forEach(p => p.recs.forEach(r => { cnt[r.purp] = (cnt[r.purp] || 0) + 1; }));
  box.innerHTML = `<span class="muted" style="font-size:12px;">📍 설치 위치:</span>` + Object.entries(cnt).sort((a, b) => b[1] - a[1]).map(([p, n]) =>
    `<button type="button" class="cctv-purp${CCTV.purpOff.has(p) ? " off" : ""}" data-p="${esc(p)}"><span class="cctv-dot" style="background:${cctvPurpColor(p)}"></span>${esc(p)} ${n}</button>`).join("");
}
async function cctvLocRefresh() {
  const m = window.srchState.map;
  if (!CCTV.locLayer && m) CCTV.locLayer = L.layerGroup();
  if (!CCTV.on || !m) { if (CCTV.locLayer) { CCTV.locLayer.clearLayers(); if (m) m.removeLayer(CCTV.locLayer); } CCTV.loc = []; CCTV.locNote = ""; cctvPurpBar(); return; }
  CCTV.locLayer.addTo(m);
  const my = ++CCTV.locSeq;
  if (m.getZoom() < 14) { CCTV.loc = []; CCTV.locNote = "지도를 동네 단위로 더 확대하면 시내 CCTV 설치 위치(교통단속·방범 등)도 보여요"; cctvLocDraw(); cctvPurpBar(); cctvRenderList(); return; }
  CCTV.locNote = "시내 CCTV 설치 위치 불러오는 중…"; cctvRenderList();
  let r = null;
  try { r = await cctvLocFetch(m.getBounds()); } catch { r = null; }
  if (my !== CCTV.locSeq) return;
  if (!r) { CCTV.loc = []; CCTV.locNote = "시내 CCTV 설치 위치를 불러오지 못했어요 (로그인 후 사용할 수 있어요)"; }
  else {
    CCTV.loc = r.list;
    const n = r.list.reduce((a, p) => a + p.recs.length, 0);
    CCTV.locNote = `📍 설치 위치 ${n}건${r.total > n ? ` (이 범위 ${r.total}건 중 일부 · 더 확대해 보세요)` : ""} · 행정안전부`;
  }
  cctvLocDraw(); cctvPurpBar(); cctvRenderList();
}
(() => {
  const st = document.createElement("style");
  st.textContent = `#cctvPurp{display:flex;flex-wrap:wrap;gap:5px;align-items:center;margin-top:6px;}
.cctv-purp{display:flex;align-items:center;gap:5px;border:1px solid var(--border);background:#fff;border-radius:14px;padding:3px 9px;font-size:12.5px;cursor:pointer;color:inherit;}
.cctv-purp.off{opacity:.4;text-decoration:line-through;}`;
  document.head.appendChild(st);
  const list = document.getElementById("cctvList");
  if (list) list.insertAdjacentHTML("beforebegin", `<div id="cctvPurp"></div>`);
  const pb = document.getElementById("cctvPurp");
  if (pb) pb.addEventListener("click", e => { const b = e.target.closest(".cctv-purp"); if (!b) return; const p = b.dataset.p; CCTV.purpOff.has(p) ? CCTV.purpOff.delete(p) : CCTV.purpOff.add(p); cctvLocDraw(); cctvPurpBar(); });
  const r0 = cctvRefresh;
  cctvRefresh = async function () { const out = r0.apply(this, arguments); cctvLocRefresh(); return out; };
  const l0 = cctvRenderList;
  cctvRenderList = function () {
    const out = l0.apply(this, arguments);
    if (!CCTV.on) { if (CCTV.locLayer) CCTV.locLayer.clearLayers(); CCTV.loc = []; CCTV.locNote = ""; cctvPurpBar(); return out; }
    const st2 = document.getElementById("cctvStat");
    if (st2 && !CCTV.loading) {
      st2.textContent = st2.textContent.replace(/^이 지역 CCTV (\d+)곳/, "📹 실시간 영상 CCTV $1곳") + (CCTV.locNote ? ` · ${CCTV.locNote}` : "");
    }
    const box = document.getElementById("cctvList");
    if (box && !CCTV.list.length && CCTV.loc.length) box.innerHTML = "";
    cctvLocDraw();
    return out;
  };
  const qi = document.getElementById("cctvQ");
  if (qi) qi.placeholder = "CCTV 이름·주소로 찾기 (예: 너릿재, 쌍촌동)";
})();

// 🗺 바탕 지도 자동 전환: 정밀 지도(브이월드) 서버가 응답하지 않으면 지도 칸이 비어 보이지 않게 기본 지도로 바꿔요
//  - 브이월드 바탕 타일이 계속 실패하고(10초 안 6장 이상) 그동안 한 장도 안 열리면 「🗺 기본 지도」로 전환 (저장하지 않아 다음에 열면 다시 정밀 지도)
function vwGuard(m) {
  if (!m || m.__vwGuard || !m._baseTiles) return;
  m.__vwGuard = true;
  const t = m._baseTiles, fb = t["🗺 기본 지도"];
  if (!fb) return;
  let errs = [], loads = [], switched = false;
  const now = () => Date.now();
  const check = () => {
    const n = now(); errs = errs.filter(x => n - x < 10000); loads = loads.filter(x => n - x < 10000);
    if (switched || errs.length < 6 || loads.length) return;
    if (m.__kk || (window.GJ_KAKAO && window.kakao)) { errs = []; return; } // 카카오 지도일 땐 무시
    const cur = Object.entries(t).find(([nm, l]) => nm !== "🗺 기본 지도" && m.hasLayer(l));
    if (!cur) return;
    switched = true;
    m.removeLayer(cur[1]); fb.addTo(m);
    const box = L.control({ position: "topleft" });
    box.onAdd = () => {
      const d = L.DomUtil.create("div");
      d.style.cssText = "background:#fff7ed;border:1px solid #f97316;border-radius:8px;padding:6px 8px;font-size:12px;max-width:230px;line-height:1.4;box-shadow:0 1px 4px rgba(0,0,0,.2);";
      d.className = "gj-vw-warn"; d.innerHTML = `정밀 지도(브이월드) 서버가 지금 응답하지 않아 <b>기본 지도</b>로 바꿨어요. 오른쪽 위 지도 버튼에서 다시 고를 수 있어요. <a href="#" style="margin-left:4px;">닫기</a>`;
      L.DomEvent.on(d.querySelector("a"), "click", e => { L.DomEvent.stop(e); m.removeControl(box); });
      return d;
    };
    box.addTo(m);
    setTimeout(() => { try { m.removeControl(box); } catch {} }, 15000);
  };
  Object.entries(t).forEach(([nm, l]) => {
    if (nm === "🗺 기본 지도") return;
    const on = lay => lay.eachLayer ? lay.eachLayer(on) : lay.on && (lay.on("tileerror", () => { errs.push(now()); check(); }), lay.on("tileload", () => loads.push(now())));
    on(l);
  });
  m.on("baselayerchange", e => { if (e.name !== "🗺 기본 지도") { switched = false; errs = []; loads = []; } });
}
(() => {
  const ab = addBaseLayers;
  addBaseLayers = function (m) { const out = ab.apply(this, arguments); try { vwGuard(m); } catch {} return out; };
  const sweep = () => { try { [typeof mapState !== "undefined" && mapState, typeof planState !== "undefined" && planState, window.srchState].forEach(s => { if (s && s.map) vwGuard(s.map); }); } catch {} };
  sweep(); setTimeout(sweep, 2000);
})();

// 📍 지도 「내 위치」 실시간 따라가기: 누르면 움직일 때마다 내 위치가 지도에서 따라 움직이고, 바라보는·가는 방향을 부채꼴로 표시
//  - 방향: 이동 중에는 GPS 진행 방향(또는 지난 위치와 비교한 방향), 멈춰 있으면 휴대폰 나침반
//  - 지도를 손으로 옮기면 따라가기만 잠시 멈추고(버튼 테두리), 버튼을 다시 누르면 내 위치로 돌아와 따라가요 · 따라가는 중에 누르면 끄기
(() => {
  const st = document.createElement("style");
  st.textContent = `.me-wrap{position:relative;width:60px;height:60px;}
.me-cone{position:absolute;inset:0;transition:transform .35s ease-out;transform-origin:50% 50%;}
.me-dot{position:absolute;left:19px;top:19px;width:22px;height:22px;border-radius:50%;background:#1f6feb;border:4px solid #fff;box-shadow:0 0 0 2px rgba(31,111,235,.35),0 1px 4px rgba(0,0,0,.4);box-sizing:border-box;}
.me-dot.live::after{content:"";position:absolute;inset:-10px;border-radius:50%;border:2px solid rgba(31,111,235,.5);animation:mePulse 1.8s ease-out infinite;}
@keyframes mePulse{from{transform:scale(.6);opacity:1}to{transform:scale(1.5);opacity:0}}
.me-btn.track{background:#1f6feb !important;color:#fff;}
.me-btn.pause{box-shadow:0 0 0 3px #1f6feb,0 1px 4px rgba(0,0,0,.35) !important;}
.me-info{background:rgba(255,255,255,.95);border-radius:14px;padding:4px 10px;font-size:12px;font-weight:700;box-shadow:0 1px 4px rgba(0,0,0,.3);margin-bottom:4px !important;white-space:nowrap;}`;
  document.head.appendChild(st);
})();
function meBearing(a, b) {
  const r = Math.PI / 180, y = Math.sin((b[1] - a[1]) * r) * Math.cos(b[0] * r);
  const x = Math.cos(a[0] * r) * Math.sin(b[0] * r) - Math.sin(a[0] * r) * Math.cos(b[0] * r) * Math.cos((b[1] - a[1]) * r);
  return (Math.atan2(y, x) / r + 360) % 360;
}
function addLocateButton(m, kind) {
  const ME_CONE = `<svg class="me-cone" viewBox="0 0 60 60" width="60" height="60"><defs><radialGradient id="meg" cx="50%" cy="100%" r="100%"><stop offset="0" stop-color="#1f6feb" stop-opacity=".55"/><stop offset="1" stop-color="#1f6feb" stop-opacity="0"/></radialGradient></defs><path d="M30 30 L16 3 A30 30 0 0 1 44 3 Z" fill="url(#meg)"/><path d="M30 6 L35 15 L30 13 L25 15 Z" fill="#1f6feb"/></svg>`;
  const st = { mk: null, acc: null, watch: null, follow: false, ll: null, prev: null, head: null, gpsHead: null, comp: null, anim: null, info: null, speed: 0, first: true };
  let btn = null;
  const setBtn = () => {
    if (!btn) return;
    btn.classList.toggle("track", !!st.watch && st.follow);
    btn.classList.toggle("pause", !!st.watch && !st.follow);
    btn.title = !st.watch ? "내 위치 실시간 따라가기" : st.follow ? "따라가기 끄기" : "내 위치로 돌아가서 따라가기";
  };
  const infoCtl = L.control({ position: "bottomright" });
  infoCtl.onAdd = () => { const d = L.DomUtil.create("div", "me-info"); d.style.display = "none"; st.info = d; return d; };
  const showInfo = () => {
    if (!st.info) return;
    if (!st.watch) { st.info.style.display = "none"; return; }
    const kmh = st.speed * 3.6;
    const dir = st.head == null ? "" : ` · ${["북", "북동", "동", "남동", "남", "남서", "서", "북서"][Math.round(st.head / 45) % 8]}쪽`;
    st.info.style.display = "";
    st.info.textContent = `🧭 실시간 위치${st.follow ? " 따라가는 중" : ""}${kmh >= 2 ? ` · 시속 ${Math.round(kmh)}km` : " · 멈춤"}${dir}`;
  };
  const setHead = () => {
    // 이동 중이면 진행 방향, 멈춰 있으면 나침반
    const moving = st.speed >= 1;
    const h = moving && st.gpsHead != null ? st.gpsHead : st.comp != null ? st.comp : st.gpsHead;
    st.head = h;
    const el = st.mk && st.mk.getElement(), cone = el && el.querySelector(".me-cone");
    if (cone) {
      cone.style.display = h == null ? "none" : "";
      if (h != null) {
        // 한 바퀴 넘어갈 때 반대로 도는 것 방지
        const cur = +(cone.dataset.r || h); let d = ((h - (cur % 360)) + 540) % 360 - 180; const nr = cur + d;
        cone.dataset.r = nr; cone.style.transform = `rotate(${nr}deg)`;
      }
    }
    showInfo();
  };
  const popupHtml = () => kind === "plan"
    ? `<strong>📍 내 위치</strong><br><span class="muted">정확도 약 ${Math.round(st.accM || 0)}m</span><br>
      <button type="button" class="btn small" data-me="start" style="margin-top:4px;">🟢 출발지로</button>
      <button type="button" class="btn secondary small" data-me="end" style="margin-top:4px;">🔴 도착지로</button>`
    : `<strong>📍 내 위치</strong><br><span class="muted">정확도 약 ${Math.round(st.accM || 0)}m</span>`;
  const moveTo = (ll) => {
    // 부드럽게 이동 (0.8초)
    const from = st.mk.getLatLng(), t0 = performance.now(), D = 800;
    cancelAnimationFrame(st.anim);
    const step = now => {
      const k = Math.min(1, (now - t0) / D), e = 1 - Math.pow(1 - k, 3);
      const p = [from.lat + (ll[0] - from.lat) * e, from.lng + (ll[1] - from.lng) * e];
      st.mk.setLatLng(p); st.acc.setLatLng(p);
      if (st.follow) m.panTo(p, { animate: false });
      if (k < 1) st.anim = requestAnimationFrame(step);
    };
    st.anim = requestAnimationFrame(step);
    // 화면이 잠시 가려져 애니메이션이 멈춰도 마지막 위치에는 꼭 놓이게
    clearTimeout(st.fin);
    st.fin = setTimeout(() => { if (st.mk && st.mk.getLatLng().distanceTo(ll) > 0.5) { cancelAnimationFrame(st.anim); st.mk.setLatLng(ll); st.acc.setLatLng(ll); if (st.follow) m.panTo(ll, { animate: false }); } }, D + 150);
  };
  const onPos = pos => {
    const ll = [pos.coords.latitude, pos.coords.longitude], acc = Math.min(pos.coords.accuracy || 30, 300);
    st.accM = acc;
    st.speed = pos.coords.speed != null && !isNaN(pos.coords.speed) ? pos.coords.speed : st.speed;
    if (pos.coords.heading != null && !isNaN(pos.coords.heading) && st.speed >= 1) st.gpsHead = pos.coords.heading;
    else if (st.prev && m.distance(st.prev, ll) > Math.max(6, acc * 0.5)) {
      st.gpsHead = meBearing(st.prev, ll);
      if (pos.coords.speed == null) { const dt = (pos.timestamp - st.prevT) / 1000; if (dt > 0) st.speed = m.distance(st.prev, ll) / dt; }
    }
    if (!st.prev || m.distance(st.prev, ll) > Math.max(6, acc * 0.5)) { st.prev = ll; st.prevT = pos.timestamp; }
    st.ll = ll;
    if (!st.mk) {
      st.acc = L.circle(ll, { radius: acc, color: "#1f6feb", weight: 1, fillColor: "#1f6feb", fillOpacity: 0.12, interactive: false }).addTo(m);
      st.mk = L.marker(ll, { zIndexOffset: 2000, icon: L.divIcon({ className: "", iconSize: [60, 60], iconAnchor: [30, 30], popupAnchor: [0, -14],
        html: `<div class="me-wrap">${ME_CONE}<div class="me-dot live"></div></div>` }) }).addTo(m);
      st.mk.bindPopup(popupHtml);
      st.mk.on("popupopen", ev => ev.popup.getElement().querySelectorAll("[data-me]").forEach(b => b.onclick = () => {
        planSetPoint(b.dataset.me, { lat: st.ll[0], lng: st.ll[1] }, "내 위치"); m.closePopup();
      }));
    } else { st.acc.setRadius(acc); moveTo(ll); }
    if (st.first) { st.first = false; m.setView(ll, Math.max(m.getZoom(), 17)); }
    setHead();
  };
  const onErr = err => {
    if (err.code === 1) { stop(); alert("위치 권한이 꺼져 있어요. 주소창 왼쪽 자물쇠(🔒) → 위치 → 허용으로 바꿔 주세요."); }
    else if (!st.mk) { stop(); alert("현재 위치를 가져오지 못했어요. 잠시 후 다시 눌러 주세요."); }
  };
  // 나침반 (멈춰 있을 때 바라보는 방향)
  const onOri = e => {
    let h = null;
    if (e.webkitCompassHeading != null) h = e.webkitCompassHeading;
    else if (e.absolute && e.alpha != null) h = 360 - e.alpha;
    if (h == null) return;
    const so = (screen.orientation && screen.orientation.angle) || window.orientation || 0;
    h = (h + so + 360) % 360;
    // 부드럽게
    if (st.comp == null) st.comp = h; else { const d = ((h - st.comp) + 540) % 360 - 180; st.comp = (st.comp + d * 0.25 + 360) % 360; }
    if (!st.oriT || performance.now() - st.oriT > 250) { st.oriT = performance.now(); setHead(); }
  };
  const oriEvt = "ondeviceorientationabsolute" in window ? "deviceorientationabsolute" : "deviceorientation";
  const start = () => {
    if (!navigator.geolocation) { alert("이 브라우저는 위치 기능을 지원하지 않아요."); return; }
    st.first = true; st.follow = true;
    try {
      const D = window.DeviceOrientationEvent;
      if (D && typeof D.requestPermission === "function") D.requestPermission().then(r => { if (r === "granted") window.addEventListener(oriEvt, onOri); }).catch(() => {});
      else window.addEventListener(oriEvt, onOri);
    } catch {}
    st.watch = navigator.geolocation.watchPosition(onPos, onErr, { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 });
    setBtn(); showInfo();
  };
  const stop = () => {
    if (st.watch != null) navigator.geolocation.clearWatch(st.watch);
    st.watch = null; st.follow = false; cancelAnimationFrame(st.anim);
    window.removeEventListener(oriEvt, onOri); st.comp = null;
    const dot = st.mk && st.mk.getElement() && st.mk.getElement().querySelector(".me-dot"); if (dot) dot.classList.remove("live");
    setBtn(); showInfo();
  };
  const ctl = L.control({ position: "bottomright" });
  ctl.onAdd = () => {
    const d = L.DomUtil.create("button", "me-btn");
    btn = d;
    d.type = "button"; d.innerHTML = "📍"; d.title = "내 위치 실시간 따라가기";
    d.style.cssText = "width:44px;height:44px;border-radius:50%;border:none;background:#fff;box-shadow:0 1px 4px rgba(0,0,0,.35);font-size:20px;cursor:pointer;";
    L.DomEvent.on(d, "click", e => {
      L.DomEvent.stop(e);
      if (!st.watch) {
        // 다시 켤 때는 남아 있는 표시를 지우고 새로 시작
        if (st.mk) { m.removeLayer(st.mk); m.removeLayer(st.acc); st.mk = st.acc = null; st.prev = null; }
        start();
      } else if (!st.follow) {
        st.follow = true; if (st.ll) m.setView(st.ll, Math.max(m.getZoom(), 16)); setBtn(); showInfo();
      } else stop();
    });
    return d;
  };
  ctl.addTo(m);
  infoCtl.addTo(m); // 버튼 위에 상태 표시
  // 손으로 지도를 옮기면 따라가기만 잠시 멈춤
  m.on("dragstart", () => { if (st.watch && st.follow) { st.follow = false; setBtn(); showInfo(); } });
  m.__meLoc = st;
}

// 🚌 길찾기 대중교통: 지나는 정류장(역) 목록을 가로 나열 → 세로로 한 줄에 하나씩 (노선 색 선 + 점, 승차·하차 표시)
(() => {
  const st = document.createElement("style");
  st.textContent = `.nv-stops.v{display:block;line-height:1.4;margin-top:6px;padding-left:2px;}
.nv-stops.v .sv{position:relative;padding:3px 0 3px 18px;font-size:13px;color:var(--muted,#5d6876);}
.nv-stops.v .sv::before{content:"";position:absolute;left:5px;top:0;bottom:0;width:3px;background:var(--lc,#1f6feb);}
.nv-stops.v .sv:first-child::before{top:50%;} .nv-stops.v .sv:last-child::before{bottom:50%;}
.nv-stops.v .sv::after{content:"";position:absolute;left:2px;top:50%;width:9px;height:9px;margin-top:-4.5px;border-radius:50%;background:#fff;border:2px solid var(--lc,#1f6feb);box-sizing:border-box;}
.nv-stops.v .sv.end{color:var(--text,#111);font-weight:800;}
.nv-stops.v .sv.end::after{background:var(--lc,#1f6feb);width:11px;height:11px;margin-top:-5.5px;left:1px;}
.nv-stops.v .sv small{font-weight:700;margin-left:6px;font-size:11px;color:var(--lc,#1f6feb);}
.nv-stops.v .sv i{font-style:normal;color:#adb5bd;font-size:11px;margin-right:6px;display:inline-block;min-width:16px;}`;
  document.head.appendChild(st);
})();
function nvStopsVertical(root) {
  (root || document).querySelectorAll(".nv-stops:not(.v)").forEach(box => {
    const parts = box.innerHTML.split(" · ").map(s => s.trim()).filter(Boolean);
    if (parts.length < 2) return;
    const row = box.closest(".nv-row"), dot = row && row.querySelector(".nv-dot");
    const lc = (dot && dot.style.borderColor) || "#1f6feb";
    box.classList.add("v");
    box.style.setProperty("--lc", lc);
    const n = parts.length;
    box.innerHTML = parts.map((p, i) => {
      const end = i === 0 || i === n - 1;
      const tmp = document.createElement("div"); tmp.innerHTML = p; const name = tmp.textContent.trim();
      return `<div class="sv${end ? " end" : ""}">${end ? "" : `<i>${i}</i>`}${esc(name)}${i === 0 ? "<small>승차</small>" : i === n - 1 ? "<small>하차</small>" : ""}</div>`;
    }).join("");
  });
}
(() => {
  const r0 = nvRender;
  nvRender = function () { const out = r0.apply(this, arguments); try { nvStopsVertical(); } catch {} return out; };
  // 다른 경로로 카드가 다시 그려져도 세로로 (안전망)
  const res = document.getElementById("tab-shortest");
  if (res && window.MutationObserver) {
    let t = null;
    new MutationObserver(() => { clearTimeout(t); t = setTimeout(() => { try { nvStopsVertical(res); } catch {} }, 30); }).observe(res, { childList: true, subtree: true });
  }
  nvStopsVertical();
})();

// 🍽 「맛집」 메뉴 빼기 (탭 버튼·작은 메뉴·화면 모두 제거, 마지막으로 보던 화면이 맛집이었으면 처음 화면으로)
(() => {
  const g = MAIN_NAV.find(x => x.k === "map");
  if (g) { const i = g.subs.findIndex(s => s[0] === "tab-food"); if (i >= 0) g.subs.splice(i, 1); }
  document.querySelectorAll('[data-tab="tab-food"]').forEach(b => b.remove());
  const sec = document.getElementById("tab-food");
  const wasOpen = sec && !sec.classList.contains("hidden");
  if (sec) sec.remove();
  let last = ""; try { last = localStorage.getItem("gjbis_nav_tab") || ""; } catch {}
  if (last === "tab-food") { try { localStorage.removeItem("gjbis_nav_tab"); } catch {} }
  if (wasOpen || last === "tab-food") setTimeout(() => { const t = document.querySelector('.tab-btn[data-tab="tab-easy"]'); if (t) t.click(); }, 0);
})();

// ⛶ 「전체화면」: 휴대폰에서 길찾기·지도·내 위치 등의 지도가 화면 전체를 다 채우도록
//  (휴대폰용 지도 높이·좌우 여백 규칙이 전체화면 규칙보다 우선 적용돼서 화면 일부만 덮던 문제)
(() => {
  const ids = ["map", "planMap", "srchMap", "tagoMap", "nearMap", "xferMap", "medMap", "gasMap", "citsMap"];
  const sel = ids.map(i => `#${i}.map-full`).join(",");
  const st = document.createElement("style");
  st.textContent = `${sel}{position:fixed !important;inset:0 !important;left:0 !important;top:0 !important;width:100vw !important;height:100vh !important;height:100dvh !important;min-height:0 !important;max-height:none !important;margin:0 !important;border:0 !important;border-radius:0 !important;z-index:9998 !important;}`;
  document.head.appendChild(st);
})();

// 🌙 공공심야약국 (전남광주통합특별시 남구 · 공공데이터포털): 지도의 「약국」 표시에서 심야약국을 🌙로 구분하고 오늘 심야 운영시간·지금 영업 여부를 보여 줘요
const NIGHT_PH = { at: 0, list: null, p: null };
async function nightPharmLoad() {
  if (NIGHT_PH.list && Date.now() - NIGHT_PH.at < 6 * 3600e3) return NIGHT_PH.list;
  if (NIGHT_PH.p) return NIGHT_PH.p;
  const k = getEncodedServiceKey(); if (!k) return [];
  NIGHT_PH.p = (async () => {
    try {
      const j = await (await fetch(`https://api.odcloud.kr/api/15143001/v1/uddi:327f7b52-2556-4b80-a52d-9994295d98dd?page=1&perPage=200&returnType=JSON&serviceKey=${k}`)).json();
      NIGHT_PH.list = (j.data || []).map(x => ({
        name: String(x["약국명"] || "").trim(), addr: x["소재지도로명주소"] || "", tel: String(x["전화번호"] || "").trim(), days: x["운영요일"] || "",
        wk: [x["평일운영시작시간"], x["평일운영종료시간"]], we: [x["주말운영시작시간"], x["주말운영종료시간"]], hol: [x["공휴일운영시작시간"], x["공휴일운영종료시간"]]
      })).filter(x => x.name);
      NIGHT_PH.at = Date.now();
      return NIGHT_PH.list;
    } catch { return []; } finally { NIGHT_PH.p = null; }
  })();
  return NIGHT_PH.p;
}
// 오늘(주말·평일) 운영시간과 지금 영업 중인지 (자정 넘어 끝나는 시간 포함)
function nightPharmToday(n) {
  const now = new Date(), dow = now.getDay(), names = "일월화수목금토";
  const hm = s => { const m = /^(\d{1,2}):(\d{2})/.exec(s || ""); return m ? +m[1] * 60 + +m[2] : null; };
  const pick = d => (d === 0 || d === 6) ? n.we : n.wk;
  const runs = d => !n.days || n.days.includes(names[d]);
  const cur = now.getHours() * 60 + now.getMinutes();
  const [s, e] = pick(dow).map(hm);
  let open = null;
  if (s != null && e != null && runs(dow)) {
    if (e > s) open = cur >= s && cur < e;
    else open = cur >= s || cur < e;          // 예: 09:00~01:00
  }
  // 어제 시작해서 새벽까지 여는 시간
  const yd = (dow + 6) % 7, [ys, ye] = pick(yd).map(hm);
  if (!open && ys != null && ye != null && ye <= ys && runs(yd) && cur < ye) open = true;
  const [S, E] = pick(dow);
  return { open, plain: runs(dow) && S ? `오늘 ${S}~${E}` : "오늘 휴무", s: S, e: E };
}
const nightNorm = s => String(s || "").replace(/\s|\(.*?\)/g, "");
function nightPharmMark(p, n) {
  const t = nightPharmToday(n);
  p.night = true;
  p.ic = "🌙";
  p.cat = "🌙 공공심야약국";
  p.t = { ...(p.t || {}), phone: p.t && p.t.phone || n.tel, "addr:full": (p.t && p.t["addr:full"]) || n.addr, opening_hours: `${t.plain} (공공심야약국${t.open === true ? " · 지금 영업 중" : t.open === false ? " · 지금 영업 종료" : ""})` };
  p.med = { ...(p.med || {}), open: t.open, plain: `${t.plain} · 🌙 밤늦게 여는 공공심야약국`, hours: p.t.opening_hours };
  return p;
}
(() => {
  const f0 = nmcPoiFetch;
  nmcPoiFetch = async function (kind) {
    const out = await f0.apply(this, arguments);
    if (kind !== "pharm" || !Array.isArray(out)) return out;
    let nl = [];
    try { nl = await nightPharmLoad(); } catch {}
    if (!nl.length) return out;
    nl.forEach(n => {
      const telN = n.tel.replace(/\D/g, "");
      const p = out.find(x => nightNorm(x.name) === nightNorm(n.name) || (telN && String((x.t && x.t.phone) || "").replace(/\D/g, "") === telN));
      if (p) nightPharmMark(p, n);
    });
    // 심야약국을 목록 위쪽으로
    return out.sort((a, b) => (b.night ? 1 : 0) - (a.night ? 1 : 0));
  };
  const st = document.createElement("style");
  st.textContent = `[data-poiid] strong:first-child{word-break:keep-all;}`;
  document.head.appendChild(st);
})();

// 🏪 주변 편의시설 상세 보기: 「🛍 기타 가게」·「📍 기타」 분류 빼기 (지도·목록·「전체」에서도 표시하지 않아요)
(() => {
  delete POI_GROUPS.shop; delete POI_GROUPS.etc;
  const NO = new Set(["shop", "etc"]);
  const f0 = poiFetchCell;
  poiFetchCell = async function () {
    const r = await f0.apply(this, arguments);
    return Array.isArray(r) ? r.filter(p => !NO.has(p.grp)) : r;
  };
  try { if (typeof poiCache !== "undefined") poiCache.forEach((v, k) => { if (Array.isArray(v)) poiCache.set(k, v.filter(p => !NO.has(p.grp))); }); } catch {}
})();

// 📍 지도·내 위치: 휴대폰에서 처음부터 지도를 더 크게, 지도 아래에 「↕ 지도 크게 보기」 버튼
(() => {
  const st = document.createElement("style");
  st.textContent = `@media (max-width:640px){
    #tab-map #map:not([data-big="1"]):not(.map-full){height:min(74vh,640px) !important;}
    #tab-map #map[data-big="1"]:not(.map-full){height:calc(100vh - 56px) !important;height:calc(100dvh - 56px) !important;}
  }
  #mapBigBtn{width:100%;margin-top:8px;min-height:44px;font-size:15px;font-weight:700;}
  body.split-on #mapBigBtn{display:none;}`;
  document.head.appendChild(st);
  const map = document.getElementById("map"); if (!map) return;
  map.insertAdjacentHTML("afterend", `<button type="button" class="btn secondary" id="mapBigBtn">↕ 지도 크게 보기</button>`);
  const btn = document.getElementById("mapBigBtn");
  const paint = () => { btn.textContent = map.dataset.big === "1" ? "↕ 지도 작게 보기" : "↕ 지도 크게 보기"; };
  btn.addEventListener("click", () => {
    if (!mapState.map && typeof ensureMap === "function") ensureMap();
    const tb = [...map.querySelectorAll(".mt-btn")].find(b => b.title === "지도 크게/작게");
    if (tb) tb.click();
    setTimeout(() => { paint(); if (mapState.map) mapState.map.invalidateSize(); }, 120);
  });
  new MutationObserver(paint).observe(map, { attributes: true, attributeFilter: ["data-big"] });
})();

// 「실시간 연동 성공: 노선 ○개, 정류소 ○개 로드됨」 안내는 보이지 않게 (오류·주의 안내는 그대로 보여요)
//  - 로그인된 상태에서 그 칸에 보일 것이 없으면 빈 흰 상자도 숨겨요
(() => {
  const sb = document.getElementById("statusBox"); if (!sb) return;
  const card = sb.closest(".card");
  const upd = () => {
    const ok = /^실시간 연동 성공/.test((sb.textContent || "").trim());
    sb.style.display = ok ? "none" : "";
    if (card) {
      const vis = [...card.children].some(c => getComputedStyle(c).display !== "none");
      card.style.display = vis ? "" : "none";
    }
  };
  const s0 = setStatus;
  setStatus = function () { const out = s0.apply(this, arguments); try { upd(); } catch {} return out; };
  if (card) new MutationObserver(() => { clearTimeout(upd.t); upd.t = setTimeout(upd, 30); }).observe(card, { subtree: true, attributes: true, attributeFilter: ["class", "hidden"], childList: true, characterData: true });
  upd();
})();

// 🗺 PC와 휴대폰에서 같은 지도: 바탕 지도를 「🗺 정밀 지도(브이월드)」로 맞춰요
//  - 예전에 저장된 「기본 지도(오픈스트리트맵)」 선택은 한 번 정밀 지도로 되돌림 (그 뒤 직접 고르면 그대로 기억)
//  - 정밀 지도 서버가 잠깐 응답하지 않아 기본 지도로 바뀌었으면, 1분마다 확인해서 다시 정밀 지도로 돌아와요
(() => {
  const FB = "🗺 기본 지도", VW = "🗺 정밀 지도";
  try {
    if (!localStorage.getItem("gjbis_basemap_mig1")) {
      if (localStorage.getItem("gjbis_basemap2") !== VW) localStorage.setItem("gjbis_basemap2", VW);
      localStorage.setItem("gjbis_basemap_mig1", "1");
    }
  } catch {}
  const maps = new Set();
  const toVW = m => {
    const t = m._baseTiles; if (!t || !t[VW] || m.hasLayer(t[VW])) return;
    Object.entries(t).forEach(([nm, l]) => { if (m.hasLayer(l)) m.removeLayer(l); });
    t[VW].addTo(m);
  };
  const hook = m => {
    if (!m || maps.has(m) || !m._baseTiles) return;
    maps.add(m);
    m.on("baselayerchange", e => { m.__userBase = e.name; });
    let saved = ""; try { saved = localStorage.getItem("gjbis_basemap2") || ""; } catch {}
    if (saved === VW || !saved) toVW(m);
  };
  const ab = addBaseLayers;
  addBaseLayers = function (m) { const out = ab.apply(this, arguments); try { hook(m); } catch {} return out; };
  const sweep = () => { try { [typeof mapState !== "undefined" && mapState, typeof planState !== "undefined" && planState, window.srchState].forEach(s => { if (s && s.map) hook(s.map); }); } catch {} };
  sweep(); setTimeout(sweep, 2000);
  // 자동으로 기본 지도로 바뀐 지도는 정밀 지도 서버가 살아나면 되돌리기
  setInterval(() => {
    const need = [...maps].filter(m => m._baseTiles && m._baseTiles[FB] && m.hasLayer(m._baseTiles[FB]) && m.__userBase !== FB);
    if (!need.length || document.hidden) return;
    const img = new Image();
    img.onload = () => need.forEach(m => { try { toVW(m); m.__vwGuard && (m.__vwBack = Date.now()); } catch {} });
    img.src = `https://api.vworld.kr/req/wmts/1.0.0/${vworldKey()}/Base/12/1620/3492.png?t=${Date.now()}`;
  }, 60000);
})();

// 🏷 네이버 지도처럼: 지도를 동네 크기 이상(17단계)으로 확대하면 주변 가게·식당·카페 이름이 지도 위에 바로 보여요
//  - 「주변 편의시설 상세 보기」를 켜지 않아도 표시, 켜면 그 표시로 바뀌어요 · 이름이 겹치는 곳은 하나만 · 누르면 가게 정보
(() => {
  const st = document.createElement("style");
  st.textContent = `.poi-lbl{display:flex;align-items:center;gap:2px;white-space:nowrap;font-size:11.5px;font-weight:700;color:#2b3440;line-height:16px;letter-spacing:-.3px;
    text-shadow:0 0 2px #fff,0 0 2px #fff,0 0 3px #fff,0 0 4px #fff;cursor:pointer;}
  .poi-lbl i{font-style:normal;font-size:12.5px;filter:saturate(1.1);}
  .poi-lbl:hover{color:#1b64da;}`;
  document.head.appendChild(st);
})();
function poiAutoLabels(m, ctl) {
  if (!m || !ctl || m.__poiLbl) return;
  const lay = L.layerGroup().addTo(m);
  m.__poiLbl = lay;
  let seq = 0, tmr = null;
  const run = async () => {
    const my = ++seq;
    if (ctl.on || m.getZoom() < 17 || !m.getContainer().offsetParent && !m.getContainer().classList.contains("split-map")) { lay.clearLayers(); return; }
    const b = m.getBounds(), keys = new Set();
    for (let y = Math.floor(b.getSouth() / POI_CELL); y <= Math.floor(b.getNorth() / POI_CELL); y++)
      for (let x = Math.floor(b.getWest() / POI_CELL); x <= Math.floor(b.getEast() / POI_CELL); x++) keys.add(`${y}:${x}`);
    if (keys.size > 6) { lay.clearLayers(); return; }
    const parts = await Promise.all([...keys].map(async k => {
      const c = poiCache.get(k); if (c instanceof Array) return c;
      try { const v = await poiFetchCell(k); if (v) poiCache.set(k, v); return v || []; } catch { return []; }
    }));
    if (my !== seq) return;
    lay.clearLayers();
    if (ctl.on) return;
    const z = m.getZoom(), lim = z >= 19 ? 220 : z >= 18 ? 140 : 80, c = m.getCenter();
    const seen = new Set();
    const all = parts.flat().filter(p => p && p.name && b.contains([p.lat, p.lng]) && !seen.has(p.id) && seen.add(p.id))
      .sort((x, y) => ((x.lat - c.lat) ** 2 + (x.lng - c.lng) ** 2) - ((y.lat - c.lat) ** 2 + (y.lng - c.lng) ** 2));
    const boxes = []; let n = 0;
    for (const p of all) {
      if (n >= lim) break;
      const name = p.name.length > 14 ? p.name.slice(0, 13) + "…" : p.name;
      const pt = m.latLngToContainerPoint([p.lat, p.lng]);
      const w = 16 + name.length * 11, r = [pt.x - 8, pt.y - 9, pt.x - 8 + w, pt.y + 9];
      if (boxes.some(q => !(r[2] < q[0] || r[0] > q[2] || r[3] < q[1] || r[1] > q[3]))) continue;
      boxes.push(r); n++;
      L.marker([p.lat, p.lng], { zIndexOffset: -1000, keyboard: false,
        icon: L.divIcon({ className: "", iconSize: [w, 16], iconAnchor: [8, 8], html: `<div class="poi-lbl"><i>${p.ic || "•"}</i>${esc(name)}</div>` }) })
        .bindPopup(() => poiPopup(p)).addTo(lay);
    }
  };
  const later = () => { clearTimeout(tmr); tmr = setTimeout(run, 450); };
  m.on("moveend zoomend", later);
  // 편의시설 분류를 켜고 끄면 바로 바꾸기
  m.getContainer().addEventListener("click", e => { if (e.target.closest && e.target.closest("[data-barg]")) setTimeout(run, 80); });
  setTimeout(run, 600);
}
(() => {
  const a0 = attachPoi;
  attachPoi = function (m) { const ctl = a0.apply(this, arguments); try { poiAutoLabels(m, ctl); } catch {} return ctl; };
  [typeof mapState !== "undefined" && mapState, typeof planState !== "undefined" && planState, window.srchState].forEach(s => { try { if (s && s.map && s.poi) poiAutoLabels(s.map, s.poi); } catch {} });
  // 탭을 바꿔 지도가 보이게 되면 다시 그리기
  document.addEventListener("click", e => { if (e.target.closest && e.target.closest("[data-tab]")) setTimeout(() => [typeof mapState !== "undefined" && mapState, typeof planState !== "undefined" && planState, window.srchState].forEach(s => { if (s && s.map && s.map.__poiLbl) s.map.fire("moveend"); }), 700); });
})();

// 📍 장소 이름 정확하게: 브이월드 자료에 같은 곳이 「농성공단」·「농성공단어린이공원」처럼 이름이 잘린 채로 한 번 더 들어 있는 경우,
//    잘린 이름은 빼고 전체 이름만 보여 줘요 (장소 검색 결과 · 지도 위 가게·장소 이름)
function vwDedupeNames(list) {
  if (!Array.isArray(list) || list.length < 2) return list;
  const norm = s => String(s || "").replace(/\s/g, "");
  const near = (a, b) => (a.addr && b.addr && norm(a.addr) === norm(b.addr)) || (Math.abs(a.lat - b.lat) < 0.0004 && Math.abs(a.lng - b.lng) < 0.0005);
  const drop = new Set();
  list.forEach((a, i) => {
    const na = norm(a.name); if (!na) return;
    list.forEach((b, j) => {
      if (i === j || drop.has(j)) return;
      const nb = norm(b.name);
      if (((nb.length > na.length && nb.startsWith(na)) || (nb === na && j < i)) && near(a, b)) drop.add(i);
    });
  });
  return drop.size ? list.filter((_, i) => !drop.has(i)) : list;
}
(() => {
  const s0 = vwSearch;
  vwSearch = async function () { return vwDedupeNames(await s0.apply(this, arguments)); };
  const p0 = vwPoiCell;
  vwPoiCell = async function () { const r = await p0.apply(this, arguments); return Array.isArray(r) ? vwDedupeNames(r.map(x => ({ ...x, addr: x.addr || (x.t && x.t["addr:full"]) || "" }))) : r; };
})();

// 📱 휴대폰: 모든 지도를 휴대폰 화면에 맞는 크기로 (화면 높이에서 위쪽 메뉴만큼 뺀 높이, 좌우는 화면 끝까지)
//  - 「크게」를 누르면 화면 거의 전체, 「전체화면」은 화면 전체
(() => {
  const ids = ["map", "planMap", "srchMap", "citsMap", "tagoMap", "nearMap", "xferMap", "medMap", "gasMap"];
  const H = "clamp(360px, calc(100vh - 150px), 760px)", HD = "clamp(360px, calc(100dvh - 150px), 760px)";
  const norm = ids.map(i => `html body #${i}:not([data-big="1"]):not(.map-full)`).concat(["#tab-map #map:not([data-big=\"1\"]):not(.map-full)"]).join(",");
  const big = ids.map(i => `html body #${i}[data-big="1"]:not(.map-full)`).concat(["#tab-map #map[data-big=\"1\"]:not(.map-full)"]).join(",");
  const edge = ids.map(i => `html body #${i}:not(.map-full)`).join(",");
  const st = document.createElement("style");
  st.textContent = `@media (max-width:640px){
    ${norm}{height:${H} !important;height:${HD} !important;min-height:360px !important;}
    ${big}{height:calc(100vh - 56px) !important;height:calc(100dvh - 56px) !important;}
    ${edge}{margin-left:-28px !important;margin-right:-28px !important;width:calc(100% + 56px) !important;border-radius:0 !important;border-left:0 !important;border-right:0 !important;}
  }`;
  document.head.appendChild(st);
  // 크기가 바뀐 지도는 다시 맞추기 (화면 회전·주소창 접힘 포함)
  let t = null;
  const fit = () => { clearTimeout(t); t = setTimeout(() => {
    [typeof mapState !== "undefined" && mapState, typeof planState !== "undefined" && planState, window.srchState].forEach(s => { try { if (s && s.map) s.map.invalidateSize(); } catch {} });
  }, 200); };
  window.addEventListener("resize", fit);
  window.addEventListener("orientationchange", fit);
  fit();
})();

// 🏷 가게 이름 표시를 네이버 지도처럼: 검은 글씨 대신 분류 색 글씨 + 작은 색 동그라미 아이콘, 확대 정도에 따라 보이는 개수 조절
//  - 17단계: 가까운 25곳 · 18단계: 60곳 · 19단계 이상: 140곳 (겹치는 이름은 하나만), 16단계 이하는 숨김
(() => {
  const st = document.createElement("style");
  st.textContent = `.nv-lbl{display:flex;align-items:center;gap:3px;white-space:nowrap;font-size:11px;font-weight:600;line-height:16px;letter-spacing:-.4px;cursor:pointer;
    text-shadow:-1px -1px 0 #fff,1px -1px 0 #fff,-1px 1px 0 #fff,1px 1px 0 #fff,0 0 3px #fff;}
  .nv-lbl .d{flex:none;width:16px;height:16px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:9px;line-height:1;box-shadow:0 0 0 1.5px #fff,0 1px 2px rgba(0,0,0,.25);text-shadow:none;}
  .nv-lbl:hover span.t{text-decoration:underline;}`;
  document.head.appendChild(st);
})();
const NV_LBL_COLOR = { food: "#e8590c", cafe: "#9c6b3c", conv: "#1c7ed6", mart: "#7048e8", gas: "#495057", hotel: "#0c8599", motel: "#c2255c", hair: "#ae3ec9", bank: "#1971c2", pharm: "#2f9e44", hosp: "#e03131", er: "#e03131", cinema: "#0b7285", park: "#1864ab", bar: "#d9480f" };
function poiAutoLabels(m, ctl) {
  if (!m || !ctl || m.__poiLbl) return;
  const lay = L.layerGroup().addTo(m);
  m.__poiLbl = lay;
  let seq = 0, tmr = null;
  const run = async () => {
    const my = ++seq;
    if (ctl.on || m.getZoom() < 17 || !m.getContainer().offsetParent && !m.getContainer().classList.contains("split-map") && !m.getContainer().classList.contains("map-full")) { lay.clearLayers(); return; }
    const b = m.getBounds(), keys = new Set();
    for (let y = Math.floor(b.getSouth() / POI_CELL); y <= Math.floor(b.getNorth() / POI_CELL); y++)
      for (let x = Math.floor(b.getWest() / POI_CELL); x <= Math.floor(b.getEast() / POI_CELL); x++) keys.add(`${y}:${x}`);
    if (keys.size > 6) { lay.clearLayers(); return; }
    const parts = await Promise.all([...keys].map(async k => {
      const c = poiCache.get(k); if (c instanceof Array) return c;
      try { const v = await poiFetchCell(k); if (v) poiCache.set(k, v); return v || []; } catch { return []; }
    }));
    if (my !== seq) return;
    lay.clearLayers();
    if (ctl.on || m.getZoom() < 17) return;
    const z = m.getZoom(), lim = z >= 19 ? 140 : z >= 18 ? 60 : 25, c = m.getCenter();
    const gap = z >= 19 ? 2 : z >= 18 ? 6 : 12;   // 덜 확대했을 때는 이름 사이를 더 띄워서 덜 빽빽하게
    const seen = new Set();
    const all = parts.flat().filter(p => p && p.name && b.contains([p.lat, p.lng]) && !seen.has(p.id) && seen.add(p.id))
      .sort((x, y) => ((x.lat - c.lat) ** 2 + (x.lng - c.lng) ** 2) - ((y.lat - c.lat) ** 2 + (y.lng - c.lng) ** 2));
    const boxes = []; let n = 0;
    for (const p of all) {
      if (n >= lim) break;
      const name = p.name.length > 12 ? p.name.slice(0, 11) + "…" : p.name;
      const pt = m.latLngToContainerPoint([p.lat, p.lng]);
      const w = 20 + name.length * 10.5, r = [pt.x - 8 - gap, pt.y - 9 - gap, pt.x - 8 + w + gap, pt.y + 9 + gap];
      if (boxes.some(q => !(r[2] < q[0] || r[0] > q[2] || r[3] < q[1] || r[1] > q[3]))) continue;
      boxes.push(r); n++;
      const col = NV_LBL_COLOR[p.grp] || "#5c6670";
      L.marker([p.lat, p.lng], { zIndexOffset: -1000, keyboard: false,
        icon: L.divIcon({ className: "", iconSize: [w, 16], iconAnchor: [8, 8],
          html: `<div class="nv-lbl" style="color:${col}"><span class="d" style="background:${col}">${p.ic || "•"}</span><span class="t">${esc(name)}</span></div>` }) })
        .bindPopup(() => poiPopup(p)).addTo(lay);
    }
  };
  const later = () => { clearTimeout(tmr); tmr = setTimeout(run, 400); };
  m.on("moveend zoomend", later);
  m.on("zoomstart", () => lay.clearLayers());
  m.getContainer().addEventListener("click", e => { if (e.target.closest && e.target.closest("[data-barg]")) setTimeout(run, 80); });
  setTimeout(run, 600);
}

// 🧭 길찾기 입력: 네이버 지도처럼 「↺ 다시입력 · ＋ 경유지 · 🔍 길찾기」 버튼을 입력칸 아래 한 줄에, 경유지(최대 3곳)를 넣어서 경로 찾기
//  - 경유지는 이름·주소로 찾기(입력하면 아래에 후보) · ✕로 빼기 · ⇅ 바꾸기는 경유지 순서도 거꾸로
//  - 자동차·도보·자전거: 구간마다 경로를 찾아 이어서 한 경로로(총 거리·시간, 구간별 거리·시간) · 대중교통: 구간마다 가장 좋은 경로
planState.via = planState.via || [];
(() => {
  const st = document.createElement("style");
  st.textContent = `
  .plan-od2{grid-template-columns:1fr 44px !important;position:relative;}
  .plan-od2 > div.plan-go{display:none !important;}
  .plan-od2 > div.plan-via{grid-column:1;display:flex;align-items:center;gap:8px;min-height:50px;border-bottom:1px solid var(--border);position:relative;}
  .plan-od2 > div.plan-via input{flex:1;min-width:0;border:none !important;box-shadow:none !important;outline:none;font-size:16px;padding:10px 4px;background:transparent;}
  .plan-od2 > div.plan-via .lbl{margin:0;font-size:14px;font-weight:800;white-space:nowrap;color:#e8590c;}
  .plan-od2 > div.plan-via .vx{flex:none;width:30px;height:30px;border-radius:50%;border:none;background:#f1f3f5;color:#495057;font-size:15px;cursor:pointer;}
  .plan-od2 .plan-swap{position:absolute;right:8px;top:50%;transform:translateY(-50%);}
  .via-dd{position:absolute;left:0;right:0;top:100%;z-index:2100;background:#fff;border:1px solid var(--border);border-radius:10px;box-shadow:0 6px 18px rgba(0,0,0,.15);max-height:260px;overflow:auto;}
  .via-dd button{display:block;width:100%;text-align:left;border:none;background:#fff;padding:9px 12px;font-size:14px;cursor:pointer;border-bottom:1px solid #f1f3f5;}
  .via-dd button small{display:block;color:#868e96;font-size:12px;}
  .plan-acts{display:flex;gap:8px;margin-top:8px;}
  .plan-acts button{min-height:46px;border-radius:12px;font-size:15px;font-weight:800;cursor:pointer;border:1px solid var(--border);background:#fff;color:#333d4b;padding:0 14px;white-space:nowrap;}
  .plan-acts .pa-go{flex:1;background:#03c75a;border-color:#03c75a;color:#fff;font-size:16px;}
  .plan-acts .pa-via:disabled{opacity:.4;cursor:default;}
  .via-card .via-legs{margin-top:8px;font-size:13px;line-height:1.7;}
  .via-card .via-legs b{color:#111827;}
  .via-leg-h{font-size:14px;font-weight:800;margin:14px 2px 6px;color:#333d4b;}
  .via-mk{width:26px;height:26px;border-radius:50%;background:#f08c00;color:#fff;font-weight:800;font-size:13px;display:flex;align-items:center;justify-content:center;border:2px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,.4);}
  /* 지도 위: 왼쪽 도구(전체화면 등)와 「주변 편의시설 상세 보기」 사이 띄우기 */
  .leaflet-container .poi-bar{left:76px !important;}
  `;
  document.head.appendChild(st);
})();
function viaValid() { return (planState.via || []).filter(v => v && v.lat && v.lng); }
function viaRender() {
  const g = document.querySelector(".plan-od2"); if (!g) return;
  g.querySelectorAll(".plan-via").forEach(x => x.remove());
  const endRow = document.getElementById("planEndText") && document.getElementById("planEndText").closest(".plan-od2 > div");
  (planState.via || []).forEach((v, i) => {
    const d = document.createElement("div");
    d.className = "plan-via";
    d.innerHTML = `<span class="lbl">🟠 경유${planState.via.length > 1 ? i + 1 : ""}</span><input type="text" placeholder="경유지 입력 (예: 상무지구)" autocomplete="off" value="${esc((v && v.name) || "")}"><button type="button" class="vx" title="경유지 빼기">✕</button>`;
    const inp = d.querySelector("input");
    let tmr = null, dd = null;
    const close = () => { if (dd) { dd.remove(); dd = null; } };
    const pick = x => { planState.via[i] = { lat: x.lat, lng: x.lng, name: x.name }; inp.value = x.name; close(); viaMarks(); };
    inp.addEventListener("input", () => {
      planState.via[i] = { name: inp.value.trim() }; // 이름이 바뀌면 다시 찾아야 해요
      clearTimeout(tmr);
      tmr = setTimeout(async () => {
        const q = inp.value.trim(); if (q.length < 2) { close(); return; }
        let list = [];
        try { list = (await vwSearch(q, { lat: 35.1595, lng: 126.8526 })).slice(0, 6); } catch {}
        if (inp.value.trim() !== q) return;
        close();
        if (!list.length) return;
        dd = document.createElement("div"); dd.className = "via-dd";
        dd.innerHTML = list.map((x, k) => `<button type="button" data-k="${k}">${esc(x.name)}<small>${esc(x.addr || x.cat || "")}</small></button>`).join("");
        dd.addEventListener("mousedown", e => e.preventDefault());
        dd.addEventListener("click", e => { const b = e.target.closest("[data-k]"); if (b) pick(list[+b.dataset.k]); });
        d.appendChild(dd);
      }, 300);
    });
    inp.addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); const b = dd && dd.querySelector("[data-k]"); if (b) b.click(); } });
    inp.addEventListener("blur", () => setTimeout(close, 200));
    d.querySelector(".vx").onclick = () => { planState.via.splice(i, 1); viaRender(); viaMarks(); };
    if (endRow) g.insertBefore(d, endRow); else g.appendChild(d);
  });
  // 줄 구분선: 마지막 줄(도착)만 선 없음
  const vb = document.querySelector(".plan-acts .pa-via"); if (vb) vb.disabled = (planState.via || []).length >= 3;
}
function viaMarks() {
  if (!planState.map) return;
  if (!planState.viaLayer) planState.viaLayer = L.layerGroup().addTo(planState.map);
  planState.viaLayer.clearLayers();
  viaValid().forEach((v, i) => L.marker([v.lat, v.lng], { zIndexOffset: 900, icon: L.divIcon({ className: "", iconSize: [26, 26], iconAnchor: [13, 13], html: `<div class="via-mk">${viaValid().length > 1 ? i + 1 : "경"}</div>` }) })
    .bindTooltip(`경유${viaValid().length > 1 ? i + 1 : ""}: ${esc(v.name || "")}`, { direction: "top", offset: [0, -12] }).addTo(planState.viaLayer));
}
async function viaResolve() {
  for (let i = 0; i < (planState.via || []).length; i++) {
    const v = planState.via[i];
    if (!v || (v.lat && v.lng) || !v.name) continue;
    try { const x = (await vwSearch(v.name, { lat: 35.1595, lng: 126.8526 }))[0]; if (x) planState.via[i] = { lat: x.lat, lng: x.lng, name: x.name }; } catch {}
  }
  planState.via = (planState.via || []).filter(v => v && (v.lat || v.name));
  viaRender(); viaMarks();
}
// 경유지를 넣었을 때의 경로 찾기
async function viaFind() {
  const vias = viaValid();
  const pts = [planState.start, ...vias, planState.end];
  const names = ["출발", ...vias.map((v, i) => `경유${vias.length > 1 ? i + 1 : ""}`), "도착"];
  const mode = planState.mode || "transit";
  const res = document.getElementById("shortestResult"), road = document.getElementById("roadResult");
  const legTitle = k => `${["①", "②", "③", "④"][k]} ${names[k]}(${esc(pts[k].name || "")}) → ${names[k + 1]}(${esc(pts[k + 1].name || "")})`;
  if (mode !== "transit") {
    res.style.display = "none";
    road.innerHTML = `<p class="muted">${ROAD_MODES[mode].ic} 경유지 ${vias.length}곳을 지나는 ${ROAD_MODES[mode].nm} 경로를 찾는 중이에요...</p>`;
    try {
      const legs = [];
      for (let k = 0; k < pts.length - 1; k++) { const rs = await roadFetch(mode, pts[k], pts[k + 1]); legs.push(rs[0]); }
      const coords = [], steps = [];
      legs.forEach((r, k) => { const c = r.geometry.coordinates; coords.push(...(k ? c.slice(1) : c)); ((r.legs && r.legs[0] && r.legs[0].steps) || []).forEach(s => steps.push(s)); });
      const dist = legs.reduce((a, r) => a + r.distance, 0);
      const minOf = r => mode === "car" ? Math.round(r.duration / 60 * 1.15) + 2 : Math.round(r.duration / 60);
      const tot = legs.reduce((a, r) => a + minOf(r), 0);
      const all = { geometry: { type: "LineString", coordinates: coords }, distance: dist, duration: legs.reduce((a, r) => a + r.duration, 0), legs: [{ steps }] };
      planState.roadRoutes = [all]; planState.roadCourse = null;
      const arr = new Date(Date.now() + tot * 60000);
      road.innerHTML = `<div class="nv-card sel via-card" data-road="0">
        <div class="nv-top"><div class="nv-min">${Math.floor(tot / 60) ? `${Math.floor(tot / 60)}<small>시간</small> ` : ""}${tot % 60}<small>분</small></div>
        <div class="nv-arr">${hhmm(arr)} 도착</div><div class="nv-tags"><span>경유 ${vias.length}곳</span></div></div>
        <div class="nv-sub">${ROAD_MODES[mode].ic} ${ROAD_MODES[mode].nm} · 총 <b>${(dist / 1000).toFixed(1)}km</b></div>
        <div class="via-legs">${legs.map((r, k) => `${legTitle(k)} · <b>${(r.distance / 1000).toFixed(1)}km · ${minOf(r)}분</b>`).join("<br>")}</div></div>`;
      roadShowOnMap(0); viaMarks();
    } catch (err) { road.innerHTML = `<div class="status-note err">경유지를 지나는 경로를 찾지 못했어요. 잠시 후 다시 해 보세요. (${esc(err.message || "")})</div>`; }
    return;
  }
  // 대중교통: 구간마다 가장 좋은 경로
  road.innerHTML = ""; res.style.display = "";
  const s0 = planState.start, e0 = planState.end, hs = typeof planHistorySave === "function" ? planHistorySave : null;
  const legs = [];
  try {
    if (hs) planHistorySave = () => {};
    for (let k = 0; k < pts.length - 1; k++) {
      planState.start = pts[k]; planState.end = pts[k + 1];
      res.innerHTML = `<p class="muted">${legTitle(k)} 구간 경로를 찾는 중이에요...</p>`;
      await findShortestRouteTransit();
      const rs = planState.results || [];
      const i = Math.max(0, rs.findIndex(j => !j.walkOnly && !j.taxiOnly && !j.offHours));
      const card = res.querySelector(`.nv-card[data-plan-card="${i}"]`);
      legs.push({ j: rs[i], html: card ? card.outerHTML : res.innerHTML });
    }
  } finally { planState.start = s0; planState.end = e0; if (hs) planHistorySave = hs; }
  const tot = legs.reduce((a, l) => a + ((l.j && l.j.total) || 0), 0);
  planState.viaLegs = legs;
  res.innerHTML = `<div class="nv-card via-card" style="cursor:default;"><div class="nv-top"><div class="nv-min">${Math.floor(tot / 60) ? `${Math.floor(tot / 60)}<small>시간</small> ` : ""}${tot % 60}<small>분</small></div>
      <div class="nv-arr">${hhmm(new Date(Date.now() + tot * 60000))} 도착 (예상)</div><div class="nv-tags"><span>경유 ${vias.length}곳</span></div></div>
      <div class="nv-sub">구간마다 가장 좋은 대중교통 경로를 이었어요 · 경유지에서 머무는 시간은 빼고 계산 · 아래 구간을 누르면 지도에 보여요</div></div>`
    + legs.map((l, k) => `<div class="via-leg-h">${legTitle(k)}</div><div data-via-leg="${k}">${l.html.replace(/onclick="[^"]*"/g, "")}</div>`).join("");
  res.querySelectorAll("[data-via-leg]").forEach(d => d.addEventListener("click", e => {
    if (e.target.closest("button,a,summary,details")) return;
    const l = planState.viaLegs[+d.dataset.viaLeg]; if (!l || !l.j) return;
    planState.results = [l.j]; planShowOnMap(0); viaMarks();
    res.querySelectorAll("[data-via-leg] .nv-card").forEach(c => c.classList.toggle("sel", c.closest("[data-via-leg]") === d));
  }));
  const first = res.querySelector('[data-via-leg="0"]'); if (first) first.dispatchEvent(new MouseEvent("click", { bubbles: true }));
}
(() => {
  // 아래 버튼 줄
  const mk = () => {
    const g = document.querySelector(".plan-od2");
    if (!g || document.querySelector(".plan-acts")) return !!g;
    g.insertAdjacentHTML("afterend", `<div class="plan-acts">
      <button type="button" class="pa-reset">↺ 다시입력</button>
      <button type="button" class="pa-via">＋ 경유지</button>
      <button type="button" class="pa-go">🔍 길찾기</button></div>`);
    const a = document.querySelector(".plan-acts");
    a.querySelector(".pa-reset").onclick = () => {
      planState.via = []; viaRender(); viaMarks();
      if (typeof planReset === "function") planReset();
      ["planStartText", "planEndText"].forEach(id => { const x = document.getElementById(id); if (x) x.value = ""; });
    };
    a.querySelector(".pa-via").onclick = () => {
      if ((planState.via || []).length >= 3) return;
      planState.via.push(null); viaRender();
      const ins = document.querySelectorAll(".plan-via input"); if (ins.length) ins[ins.length - 1].focus();
    };
    a.querySelector(".pa-go").onclick = () => planGoBtn();
    viaRender();
    return true;
  };
  if (!mk()) { setTimeout(mk, 500); setTimeout(mk, 2000); }
  const f0 = findShortestRoute;
  findShortestRoute = async function () {
    if (planState.start && planState.end && viaValid().length) return viaFind();
    if (planState.viaLayer) planState.viaLayer.clearLayers();
    return f0.apply(this, arguments);
  };
  const g0 = planGoBtn;
  planGoBtn = async function () { await viaResolve(); return g0.apply(this, arguments); };
  if (typeof planSwap === "function") {
    const w0 = planSwap;
    planSwap = function () { planState.via = (planState.via || []).slice().reverse(); viaRender(); viaMarks(); return w0.apply(this, arguments); };
  }
  if (typeof planReset === "function") {
    const r0 = planReset;
    planReset = function () { planState.via = []; viaRender(); viaMarks(); return r0.apply(this, arguments); };
  }
})();

// 🧭 경유지 대중교통: 총 소요시간을 분 단위로 반올림해서 표시
(() => {
  const v0 = viaFind;
  viaFind = async function () {
    const out = await v0.apply(this, arguments);
    try {
      if ((planState.mode || "transit") === "transit" && planState.viaLegs) {
        const tot = Math.round(planState.viaLegs.reduce((a, l) => a + ((l.j && l.j.total) || 0), 0));
        const el = document.querySelector("#shortestResult .via-card .nv-min");
        if (el) el.innerHTML = `${Math.floor(tot / 60) ? `${Math.floor(tot / 60)}<small>시간</small> ` : ""}${tot % 60}<small>분</small>`;
        const ar = document.querySelector("#shortestResult .via-card .nv-arr");
        if (ar) ar.textContent = `${hhmm(new Date(Date.now() + tot * 60000))} 도착 (예상)`;
      }
    } catch {}
    return out;
  };
})();

// 📹 CCTV 보기를 네이버 지도처럼
//  - 지도 왼쪽 도구에 「CCTV」 버튼 (지도 위 칸·목록 대신) · 누르면 켜지고 한 번 더 누르면 꺼져요
//  - 지도 위 파란 카메라 아이콘(고속도로는 초록) · 누르면 이름 + LIVE 표시가 있는 실시간 영상 카드
//  - 켤 때·지도를 옮길 때 지도 위쪽에 「CCTV ○곳」 안내가 잠깐 떠요
function cctvIcon(c) {
  const bg = c.type === "ex" ? "#2f9e44" : "#3b5bdb";
  return L.divIcon({ className: "", iconSize: [28, 28], iconAnchor: [14, 14], popupAnchor: [0, -14],
    html: `<div class="nv-cctv" style="background:${bg}"><svg viewBox="0 0 24 24" width="15" height="15" fill="#fff"><path d="M4 7h10a2 2 0 0 1 2 2v1.6l3.6-2.4A.9.9 0 0 1 21 9v6a.9.9 0 0 1-1.4.8L16 13.4V15a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2z"/></svg></div>` });
}
function cctvPopupHtml(c, i) {
  return `<div class="cctv-pop nv-cpop">
    <div class="nv-cpop-h"><b>${esc(c.name)}</b><span>${c.type === "ex" ? "고속도로" : "국도·일반도로"}</span></div>
    <div class="nv-cpop-v">
      <video class="cctv-vid" data-i="${i}" muted playsinline autoplay></video>
      <span class="nv-live">● LIVE</span>
      <div class="cctv-msg">영상 불러오는 중…</div>
      <div class="nv-cpop-btns"><button type="button" class="cctv-re" data-i="${i}" title="다시 보기">↻</button><button type="button" class="cctv-big" data-i="${i}" title="크게 보기">⛶</button></div>
    </div>
    <div class="nv-cpop-f">제공: 국가교통정보센터 · 실시간 영상</div></div>`;
}
(() => {
  const st = document.createElement("style");
  st.textContent = `
  .cctv-bar,#cctvList,#cctvPurp{display:none !important;}
  .nv-cctv{width:28px;height:28px;border-radius:50%;display:flex;align-items:center;justify-content:center;border:2px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,.35);box-sizing:border-box;}
  .leaflet-popup-content:has(.nv-cpop){margin:0 !important;width:auto !important;}
  .leaflet-popup-content-wrapper:has(.nv-cpop){padding:0;border-radius:12px;overflow:hidden;}
  .nv-cpop{width:min(320px,78vw);font-family:inherit;}
  .nv-cpop-h{display:flex;align-items:baseline;gap:6px;padding:10px 34px 8px 12px;}
  .nv-cpop-h b{font-size:14px;font-weight:800;color:#111827;word-break:keep-all;}
  .nv-cpop-h span{font-size:11.5px;color:#868e96;white-space:nowrap;}
  .nv-cpop-v{position:relative;background:#000;aspect-ratio:16/10;}
  .nv-cpop-v video{width:100%;height:100%;display:block;object-fit:cover;}
  .nv-cpop-v .nv-live{position:absolute;left:8px;top:8px;background:#e03131;color:#fff;font-size:11px;font-weight:800;padding:2px 7px;border-radius:4px;letter-spacing:.3px;}
  .nv-cpop-v .cctv-msg{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;color:#fff;font-size:13px;text-align:center;padding:10px;background:rgba(0,0,0,.35);}
  .nv-cpop-btns{position:absolute;right:6px;bottom:6px;display:flex;gap:4px;}
  .nv-cpop-btns button{width:30px;height:30px;border-radius:8px;border:none;background:rgba(0,0,0,.55);color:#fff;font-size:15px;cursor:pointer;}
  .nv-cpop-f{font-size:11px;color:#868e96;padding:7px 12px 9px;}
  .cctv-toast{position:absolute;left:50%;top:58px;transform:translateX(-50%);z-index:850;background:rgba(33,37,41,.88);color:#fff;font-size:12.5px;font-weight:700;padding:6px 12px;border-radius:16px;white-space:nowrap;pointer-events:none;transition:opacity .3s;max-width:90%;overflow:hidden;text-overflow:ellipsis;}
  `;
  document.head.appendChild(st);
  const cam = '<path d="M3.5 8h10a2 2 0 0 1 2 2v1.2l4-2.4v6.4l-4-2.4V14a2 2 0 0 1-2 2h-10a2 2 0 0 1-2-2v-4a2 2 0 0 1 2-2z"/>';
  const add = () => {
    const m = window.srchState && srchState.map; if (!m) return false;
    const c = m.getContainer(), bar = c.querySelector(".mt-bar"), tog = document.getElementById("cctvTog");
    if (!bar || !tog || bar.querySelector(".mt-cctv")) return !!(bar && tog);
    const b = document.createElement("button");
    b.type = "button"; b.className = "mt-btn mt-cctv"; b.title = "CCTV 보기/끄기 (국가교통정보센터 실시간 영상)";
    b.innerHTML = `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${cam}</svg><span>CCTV</span>`;
    L.DomEvent.on(b, "click", e => { L.DomEvent.stop(e); tog.click(); b.classList.toggle("on", !!CCTV.on); toast(); });
    const tr = [...bar.children].find(x => /교통/.test(x.textContent));
    if (tr && tr.nextSibling) bar.insertBefore(b, tr.nextSibling); else bar.appendChild(b);
    // 안내 띄우기
    let tt = null, box = null;
    const toast = () => {
      if (!box) { box = document.createElement("div"); box.className = "cctv-toast"; c.appendChild(box); }
      if (!CCTV.on) { box.style.opacity = 0; return; }
      const s = document.getElementById("cctvStat");
      const raw = (s && s.textContent) || "CCTV 찾는 중…";
      const cnt = /CCTV (\d+)곳/.exec(raw), loc = /설치 위치 (\d+)건/.exec(raw);
      box.textContent = /찾는 중/.test(raw) && !cnt ? "📹 CCTV 찾는 중…" : `📹 CCTV ${cnt ? cnt[1] : 0}곳${loc ? ` · 📍 설치 위치 ${loc[1]}곳` : /더 확대/.test(raw) ? " · 확대하면 시내 CCTV 위치도 보여요" : ""}`;
      box.style.opacity = 1; clearTimeout(tt); tt = setTimeout(() => { if (box) box.style.opacity = 0; }, 3500);
    };
    const s = document.getElementById("cctvStat");
    if (s) new MutationObserver(() => { if (CCTV.on) toast(); }).observe(s, { childList: true, characterData: true, subtree: true });
    return true;
  };
  if (!add()) {
    const t = setInterval(() => { if (add()) clearInterval(t); }, 1000);
  }
})();

// 📹 광주 시내 교차로 CCTV 실시간 영상 (경찰청 도시교통정보센터 UTIC 개방데이터 · 광주교통정보센터 영상)
//  - CCTV 위치·채널 목록은 UTIC 개방데이터(인증키로 받은 자료)에서 미리 받아 넣었어요 (영상 주소에는 인증키가 들어가지 않아요)
//  - 지도 검색 「CCTV」를 켜면 고속도로·국도 CCTV와 함께 보라색 카메라로 표시 · UTIC 정책에 따라 한 번에 60초씩 재생
const GJ_CCTV = [["0032", "각화문흥지구입구", 35.189613, 126.934009, 6, "2124"], ["0002", "각화사거리", 35.18052, 126.937313, 5, "1039"], ["0106", "계림오거리", 35.154678, 126.920793, 6, "2024"], ["0040", "계수사거리", 35.163001, 126.856366, 5, "1067"], ["0050", "광산IC사거리", 35.218538, 126.825196, 5, "1040"], ["0059", "광주공항사거리", 35.143939, 126.81188, 5, "1045"], ["0003", "광주역", 35.16444, 126.908765, 5, "1034"], ["0037", "광주청입구", 35.162464, 126.801449, 5, "1072"], ["0102", "광천사거리", 35.16157, 126.883534, 5, "1042"], ["0035", "광천오거리", 35.161071, 126.887503, 4, "1022"], ["0009", "금남로4가역", 35.150271, 126.915316, 5, "1038"], ["0010", "금남로5가역", 35.153687, 126.909682, 6, "2013"], ["0085", "금호동CBS사거리", 35.138115, 126.858892, 4, "2121"], ["0064", "금호삼거리", 35.132157, 126.848939, 4, "1101"], ["0022", "남광주사거리", 35.139421, 126.922671, 5, "1030"], ["0018", "내남동입구", 35.093497, 126.9408, 4, "1003"], ["0054", "농성광장", 35.153278, 126.883799, 5, "1036"], ["0067", "대성여고삼거리", 35.118887, 126.899282, 5, "1050"], ["0024", "대성초교사거리", 35.143966, 126.903394, 5, "1043"], ["0101", "대인광장", 35.155379, 126.912276, 5, "1049"], ["0122", "대촌교차로", 35.079706, 126.831597, 4, "1025"], ["0029", "도동고개삼거리", 35.202692, 126.935081, 4, "2111"], ["0004", "돌고개사거리", 35.151585, 126.895846, 4, "1112"], ["0099", "동구청오거리", 35.145645, 126.921682, 4, "2113"], ["0045", "동림IC", 35.1881, 126.862893, 5, "1076"], ["0103", "동운고가", 35.170909, 126.884311, 5, "1035"], ["0096", "두암IC", 35.16166, 126.939295, 4, "1021"], ["0033", "말바우사거리", 35.170768, 126.922457, 4, "1020"], ["0025", "매일유업사거리", 35.152323, 126.780457, 5, "1078"], ["0093", "목련사거리", 35.171836, 126.817107, 4, "1008"], ["0086", "무각사삼거리", 35.152591, 126.854941, 4, "2118"], ["0034", "무등경기장사거리", 35.169093, 126.89048, 4, "2110"], ["0039", "무진대로(유덕교~유덕IC)", 35.16165, 126.83689, 4, "2119"], ["0001", "문화사거리", 35.181481, 126.930945, 5, "1047"], ["0119", "문흥지구입구사거리", 35.189827, 126.92891, 4, "1017"], ["0011", "미래로21병원", 35.140889, 126.885903, 4, "1102"], ["0008", "민주광장", 35.147304, 126.919517, 4, "1113"], ["0065", "백운광장", 35.133049, 126.901536, 5, "1029"], ["0028", "본덕교차로", 35.083481, 126.770053, 4, "2108"], ["0117", "본촌산단사거리", 35.19791, 126.876241, 4, "1014"], ["0082", "북구청사거리", 35.173758, 126.912613, 5, "1048"], ["0073", "북부경찰서사거리", 35.1872, 126.898109, 4, "2116"], ["0069", "빛고을CC사거리", 35.1017, 126.901102, 4, "2115"], ["0110", "산수오거리", 35.154486, 126.931527, 5, "1031"], ["0043", "산월IC", 35.202292, 126.839512, 5, "1065"], ["0107", "산장입구사거리", 35.161064, 126.920765, 6, "2025"], ["0058", "상록공원교차로", 35.15348, 126.887919, 6, "2055"], ["0038", "상무교차로", 35.161285, 126.81971, 5, "1077"], ["0056", "상무마륵역삼거리", 35.143101, 126.841211, 4, "1027"], ["0057", "상무역사거리", 35.146537, 126.848664, 4, "1023"], ["0098", "서광주역교차로", 35.126592, 126.848038, 4, "2120"], ["0071", "서방사거리", 35.164592, 126.919368, 5, "1032"], ["0055", "서창IC", 35.139805, 126.832354, 5, "1071"], ["0030", "석곡파출소", 35.210404, 126.945131, 5, "1066"], ["0017", "소태IC", 35.116567, 126.934543, 6, "2066"], ["0068", "송암고가IC", 35.106214, 126.880169, 5, "1070"], ["0075", "송정사랑병원사거리", 35.134789, 126.796886, 4, "1006"], ["0053", "송정역", 35.134543, 126.789685, 4, "1105"], ["0027", "송정유림마을", 35.101437, 126.777912, 4, "1005"], ["0089", "수완골웃교", 35.202665, 126.819245, 6, "2072"], ["0092", "수완성덕교사거리", 35.190413, 126.823796, 4, "1009"], ["0111", "신가지구입구사거리", 35.178555, 126.829475, 5, "1073"], ["0016", "신너릿재입구", 35.087495, 126.950336, 4, "2114"], ["0072", "신안교삼거리", 35.170901, 126.895925, 4, "1019"], ["0094", "신용교차로", 35.213917, 126.866658, 4, "2123"], ["0019", "신우아파트사거리", 35.140262, 126.894231, 4, "2109"], ["0060", "쌍촌역사거리", 35.151559, 126.873134, 5, "1055"], ["0005", "양동시장사거리", 35.155611, 126.902585, 5, "1037"], ["0021", "양림주공사거리", 35.134367, 126.915996, 5, "1051"], ["0087", "양산사거리", 35.211013, 126.874183, 6, "2067"], ["0090", "어린이교통공원", 35.217299, 126.853086, 4, "1012"], ["0047", "연제교차로", 35.206, 126.867, 4, "1013"], ["0013", "염주체육관사거리", 35.137399, 126.877868, 5, "1059"], ["0062", "영광통사거리", 35.141, 126.794549, 4, "1110"], ["0042", "예술고사거리", 35.181809, 126.873202, 5, "1075"], ["0116", "오선교차로", 35.20326, 126.79334, 4, "1106"], ["0084", "오치사거리", 35.187043, 126.905116, 4, "1016"], ["0046", "용두교차로", 35.224747, 126.870967, 4, "2122"], ["0074", "용봉IC", 35.184045, 126.89862, 5, "1062"], ["0041", "용산IC", 35.12211, 126.918236, 6, "2065"], ["0081", "용산교차로", 35.239132, 126.892451, 4, "1104"], ["0048", "우석교", 35.17288, 126.856755, 5, "1053"], ["0088", "운남6단지사거리", 35.179412, 126.81782, 4, "1111"], ["0036", "운수IC", 35.160122, 126.787169, 4, "1108"], ["0044", "운암사거리", 35.176411, 126.879364, 5, "1041"], ["0020", "운진각사거리", 35.14387, 126.891279, 5, "1052"], ["0061", "운천저수지사거리", 35.149733, 126.856313, 5, "1060"], ["0120", "원광대한방병원사거리", 35.130116, 126.88675, 5, "1068"], ["0012", "월드컵경기장", 35.134463, 126.871624, 5, "1063"], ["0051", "월출교차로", 35.244804, 126.881965, 4, "1018"], ["0006", "유동사거리", 35.156884, 126.905009, 6, "2012"], ["0083", "일곡교차로", 35.214617, 126.901625, 4, "1015"], ["0076", "일곡지구입구", 35.203191, 126.899914, 6, "2069"], ["0007", "임동오거리", 35.158993, 126.899513, 5, "1054"], ["0100", "장동사거리", 35.149861, 126.922164, 6, "2016"], ["0070", "전대입구사거리", 35.168717, 126.902887, 5, "1033"], ["0115", "절골", 35.168738, 126.781317, 4, "1107"], ["0108", "정부청사입구", 35.226599, 126.847906, 6, "2068"], ["0109", "조대사거리", 35.144216, 126.925566, 6, "2003"], ["0124", "주월파출소사거리", 35.133141, 126.893219, 6, "2039"], ["0105", "중앙대교사거리", 35.147393, 126.911922, 5, "1044"], ["0104", "중앙초교사거리", 35.152012, 126.917899, 6, "2023"], ["0118", "중외공원삼거리", 35.181098, 126.880946, 4, "1103"], ["0078", "지평교차로", 35.154758, 126.7276, 4, "1001"], ["0023", "천교사거리", 35.151121, 126.906667, 5, "1057"], ["0091", "첨단고가사거리", 35.212999, 126.828821, 4, "1011"], ["0114", "첨단과학기술원후문", 35.228717, 126.834958, 4, "2112"], ["0095", "첨단우리은행사거리", 35.217551, 126.841732, 4, "2117"], ["0052", "첨단은혜학교삼거리", 35.231845, 126.852623, 4, "1028"], ["0026", "평동산단4번로사거리", 35.125796, 126.775618, 4, "1004"], ["0014", "풍금사거리", 35.132178, 126.85912, 5, "1064"], ["0121", "풍암IC", 35.120749, 126.859951, 5, "1069"], ["0123", "풍암저수지", 35.125718, 126.869586, 4, "1109"], ["0049", "하남9번로입구삼거리", 35.213692, 126.818353, 5, "1061"], ["0112", "하남부영아파트사거리", 35.180273, 126.795054, 4, "1007"], ["0079", "하남산단6번로사거리", 35.202381, 126.810109, 4, "1010"], ["0080", "하남홈플러스사거리", 35.174601, 126.804978, 4, "1026"], ["0015", "학동삼거리", 35.133491, 126.928066, 5, "1056"], ["0097", "학운IC", 35.132294, 126.939259, 4, "1024"], ["0063", "한국은행사거리", 35.159106, 126.847988, 5, "1074"], ["0077", "호남대캠퍼스사거리", 35.149372, 126.768629, 4, "1002"], ["0066", "효덕IC", 35.1117, 126.896313, 5, "1046"], ["0031", "효죽", 35.172518, 126.924404, 6, "2037"], ["0113", "흑석사거리", 35.180385, 126.808558, 5, "1058"]];
const cctvGj = b => GJ_CCTV.filter(x => b.contains([x[2], x[3]])).map(x => ({
  type: "gj", id: "L31" + x[0], name: x[1], lat: x[2], lng: x[3],
  url: `https://gjtic.go.kr/cctv${x[4]}/livehttp/${x[5]}_video2/chunklist.m3u8`, at: 9e15
}));
(() => {
  const p0 = cctvPlay;
  cctvPlay = async function (c, vid, msg) {
    clearTimeout(cctvPlay.t60);
    const out = await p0.apply(this, arguments);
    if (c && c.type === "gj") cctvPlay.t60 = setTimeout(() => {
      if (!vid.isConnected) return;
      cctvStop();
      if (msg) { msg.textContent = "경찰청 UTIC 정책에 따라 영상은 한 번에 60초만 재생돼요. ↻ 다시 보기를 눌러 주세요."; msg.style.display = "flex"; }
    }, 60000);
    return out;
  };
})();
function cctvIcon(c) {
  const bg = c.type === "ex" ? "#2f9e44" : c.type === "gj" ? "#7048e8" : "#3b5bdb";
  return L.divIcon({ className: "", iconSize: [28, 28], iconAnchor: [14, 14], popupAnchor: [0, -14],
    html: `<div class="nv-cctv" style="background:${bg}"><svg viewBox="0 0 24 24" width="15" height="15" fill="#fff"><path d="M4 7h10a2 2 0 0 1 2 2v1.6l3.6-2.4A.9.9 0 0 1 21 9v6a.9.9 0 0 1-1.4.8L16 13.4V15a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2z"/></svg></div>` });
}
function cctvPopupHtml(c, i) {
  const kind = c.type === "ex" ? "고속도로" : c.type === "gj" ? "광주 시내 교차로" : "국도·일반도로";
  const src = c.type === "gj" ? "제공: 경찰청 도시교통정보센터(UTIC) · 광주교통정보센터 · 60초 재생" : "제공: 국가교통정보센터 · 실시간 영상";
  return `<div class="cctv-pop nv-cpop">
    <div class="nv-cpop-h"><b>${esc(c.name)}</b><span>${kind}</span></div>
    <div class="nv-cpop-v">
      <video class="cctv-vid" data-i="${i}" muted playsinline autoplay></video>
      <span class="nv-live">● LIVE</span>
      <div class="cctv-msg">영상 불러오는 중…</div>
    </div>
    <div class="nv-cpop-acts"><button type="button" class="cctv-re" data-i="${i}">${CCTV_IC.re}다시 보기</button><button type="button" class="cctv-big" data-i="${i}">${CCTV_IC.full}전체화면</button></div>
    <div class="nv-cpop-f">${src}</div></div>`;
}

// 🏷 정밀 지도(브이월드)는 바탕 지도에 가게 이름·아이콘이 이미 있어서, 우리가 그리는 가게 이름은 겹치지 않게 숨겨요 (기본 지도일 때만 표시)
(() => {
  const vwOn = m => m._baseTiles && Object.entries(m._baseTiles).some(([n, l]) => n !== "🗺 기본 지도" && m.hasLayer(l));
  const sync = m => {
    const lay = m && m.__poiLbl; if (!lay) return;
    if (vwOn(m)) { if (m.hasLayer(lay)) m.removeLayer(lay); }
    else if (!m.hasLayer(lay)) lay.addTo(m);
  };
  const hook = m => {
    if (!m || m.__lblSync) return; m.__lblSync = true;
    m.on("baselayerchange layeradd layerremove", e => { if (!e.layer || !e.layer._poiLblSkip) setTimeout(() => sync(m), 0); });
    sync(m);
  };
  const a0 = attachPoi;
  attachPoi = function (m) { const ctl = a0.apply(this, arguments); try { hook(m); } catch {} return ctl; };
  const sweep = () => [typeof mapState !== "undefined" && mapState, typeof planState !== "undefined" && planState, window.srchState].forEach(s => { try { if (s && s.map) hook(s.map); } catch {} });
  sweep(); setTimeout(sweep, 2000);
})();

// 🧭 경유지 최대 5곳
async function viaFind() {
  const vias = viaValid();
  const pts = [planState.start, ...vias, planState.end];
  const names = ["출발", ...vias.map((v, i) => `경유${vias.length > 1 ? i + 1 : ""}`), "도착"];
  const mode = planState.mode || "transit";
  const res = document.getElementById("shortestResult"), road = document.getElementById("roadResult");
  const legTitle = k => `${"①②③④⑤⑥⑦"[k]} ${names[k]}(${esc(pts[k].name || "")}) → ${names[k + 1]}(${esc(pts[k + 1].name || "")})`;
  if (mode !== "transit") {
    res.style.display = "none";
    road.innerHTML = `<p class="muted">${ROAD_MODES[mode].ic} 경유지 ${vias.length}곳을 지나는 ${ROAD_MODES[mode].nm} 경로를 찾는 중이에요...</p>`;
    try {
      const legs = [];
      for (let k = 0; k < pts.length - 1; k++) { const rs = await roadFetch(mode, pts[k], pts[k + 1]); legs.push(rs[0]); }
      const coords = [], steps = [];
      legs.forEach((r, k) => { const c = r.geometry.coordinates; coords.push(...(k ? c.slice(1) : c)); ((r.legs && r.legs[0] && r.legs[0].steps) || []).forEach(s => steps.push(s)); });
      const dist = legs.reduce((a, r) => a + r.distance, 0);
      const minOf = r => mode === "car" ? Math.round(r.duration / 60 * 1.15) + 2 : Math.round(r.duration / 60);
      const tot = legs.reduce((a, r) => a + minOf(r), 0);
      const all = { geometry: { type: "LineString", coordinates: coords }, distance: dist, duration: legs.reduce((a, r) => a + r.duration, 0), legs: [{ steps }] };
      planState.roadRoutes = [all]; planState.roadCourse = null;
      const arr = new Date(Date.now() + tot * 60000);
      road.innerHTML = `<div class="nv-card sel via-card" data-road="0">
        <div class="nv-top"><div class="nv-min">${Math.floor(tot / 60) ? `${Math.floor(tot / 60)}<small>시간</small> ` : ""}${tot % 60}<small>분</small></div>
        <div class="nv-arr">${hhmm(arr)} 도착</div><div class="nv-tags"><span>경유 ${vias.length}곳</span></div></div>
        <div class="nv-sub">${ROAD_MODES[mode].ic} ${ROAD_MODES[mode].nm} · 총 <b>${(dist / 1000).toFixed(1)}km</b></div>
        <div class="via-legs">${legs.map((r, k) => `${legTitle(k)} · <b>${(r.distance / 1000).toFixed(1)}km · ${minOf(r)}분</b>`).join("<br>")}</div></div>`;
      roadShowOnMap(0); viaMarks();
    } catch (err) { road.innerHTML = `<div class="status-note err">경유지를 지나는 경로를 찾지 못했어요. 잠시 후 다시 해 보세요. (${esc(err.message || "")})</div>`; }
    return;
  }
  // 대중교통: 구간마다 가장 좋은 경로
  road.innerHTML = ""; res.style.display = "";
  const s0 = planState.start, e0 = planState.end, hs = typeof planHistorySave === "function" ? planHistorySave : null;
  const legs = [];
  try {
    if (hs) planHistorySave = () => {};
    for (let k = 0; k < pts.length - 1; k++) {
      planState.start = pts[k]; planState.end = pts[k + 1];
      res.innerHTML = `<p class="muted">${legTitle(k)} 구간 경로를 찾는 중이에요...</p>`;
      await findShortestRouteTransit();
      const rs = planState.results || [];
      const i = Math.max(0, rs.findIndex(j => !j.walkOnly && !j.taxiOnly && !j.offHours));
      const card = res.querySelector(`.nv-card[data-plan-card="${i}"]`);
      legs.push({ j: rs[i], html: card ? card.outerHTML : res.innerHTML });
    }
  } finally { planState.start = s0; planState.end = e0; if (hs) planHistorySave = hs; }
  const tot = legs.reduce((a, l) => a + ((l.j && l.j.total) || 0), 0);
  planState.viaLegs = legs;
  res.innerHTML = `<div class="nv-card via-card" style="cursor:default;"><div class="nv-top"><div class="nv-min">${Math.floor(tot / 60) ? `${Math.floor(tot / 60)}<small>시간</small> ` : ""}${tot % 60}<small>분</small></div>
      <div class="nv-arr">${hhmm(new Date(Date.now() + tot * 60000))} 도착 (예상)</div><div class="nv-tags"><span>경유 ${vias.length}곳</span></div></div>
      <div class="nv-sub">구간마다 가장 좋은 대중교통 경로를 이었어요 · 경유지에서 머무는 시간은 빼고 계산 · 아래 구간을 누르면 지도에 보여요</div></div>`
    + legs.map((l, k) => `<div class="via-leg-h">${legTitle(k)}</div><div data-via-leg="${k}">${l.html.replace(/onclick="[^"]*"/g, "")}</div>`).join("");
  res.querySelectorAll("[data-via-leg]").forEach(d => d.addEventListener("click", e => {
    if (e.target.closest("button,a,summary,details")) return;
    const l = planState.viaLegs[+d.dataset.viaLeg]; if (!l || !l.j) return;
    planState.results = [l.j]; planShowOnMap(0); viaMarks();
    res.querySelectorAll("[data-via-leg] .nv-card").forEach(c => c.classList.toggle("sel", c.closest("[data-via-leg]") === d));
  }));
  const first = res.querySelector('[data-via-leg="0"]'); if (first) first.dispatchEvent(new MouseEvent("click", { bubbles: true }));
}
(() => {
  const r0 = viaRender;
  viaRender = function () { const out = r0.apply(this, arguments); const vb = document.querySelector(".plan-acts .pa-via"); if (vb) vb.disabled = (planState.via || []).length >= 5; return out; };
  const set = () => {
    const vb = document.querySelector(".plan-acts .pa-via"); if (!vb) return false;
    vb.onclick = () => {
      if ((planState.via || []).length >= 5) return;
      planState.via.push(null); viaRender();
      const ins = document.querySelectorAll(".plan-via input"); if (ins.length) ins[ins.length - 1].focus();
    };
    vb.disabled = (planState.via || []).length >= 5;
    return true;
  };
  if (!set()) { setTimeout(set, 600); setTimeout(set, 2500); }
})();

// 📹 모든 지도에 「CCTV」 버튼: 길찾기·지도·내 위치·교통·주차·환승·정류장·주유소 등 지도 왼쪽 도구에서 켜고 끄기
//  - 지도 검색과 같은 아이콘·영상 카드 (국도·고속도로: 국가교통정보센터, 광주 시내 교차로: 경찰청 UTIC)
function cctvAttach(m) {
  if (!m || m.__cctv) return;
  const c = m.getContainer();
  if (!c || c.id === "srchMap") return;            // 지도 검색은 이미 있어요
  const bar = c.querySelector(".mt-bar");
  if (!bar) return;
  const S = m.__cctv = { on: false, layer: L.layerGroup(), list: [], seq: 0, btn: null, box: null, tt: null };
  const cam = '<path d="M3.5 8h10a2 2 0 0 1 2 2v1.2l4-2.4v6.4l-4-2.4V14a2 2 0 0 1-2 2h-10a2 2 0 0 1-2-2v-4a2 2 0 0 1 2-2z"/>';
  const b = document.createElement("button");
  b.type = "button"; b.className = "mt-btn mt-cctv"; b.title = "CCTV 보기/끄기 (실시간 교통 CCTV 영상)";
  b.innerHTML = `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${cam}</svg><span>CCTV</span>`;
  const tr = [...bar.children].find(x => /교통/.test(x.textContent));
  if (tr && tr.nextSibling) bar.insertBefore(b, tr.nextSibling); else bar.appendChild(b);
  S.btn = b;
  const toast = t => {
    if (!S.box) { S.box = document.createElement("div"); S.box.className = "cctv-toast"; c.appendChild(S.box); }
    S.box.textContent = t; S.box.style.opacity = 1; clearTimeout(S.tt);
    S.tt = setTimeout(() => { if (S.box) S.box.style.opacity = 0; }, 3500);
  };
  const refresh = async () => {
    if (!S.on) return;
    const my = ++S.seq;
    const show = list => { if (my === S.seq && S.on) cctvSync(m, S, list); };
    let list = [];
    try { list = await cctvFetch(cctvArea(m), show); } catch {}
    if (my !== S.seq || !S.on) return;
    show(list);
    const vb = m.getBounds(), n = list.filter(x => vb.contains([x.lat, x.lng])).length;
    toast(n ? `📹 CCTV ${n}곳 · 아이콘을 누르면 실시간 영상` : list.bad ? "📹 CCTV 목록이 늦어지고 있어요 · 지도를 조금 움직이면 다시 불러와요" : "📹 이 지역에는 CCTV가 없어요 · 지도를 옮기거나 축소해 보세요");
  };
  let mt = null;
  const onMove = () => { clearTimeout(mt); mt = setTimeout(refresh, 300); };
  L.DomEvent.on(b, "click", e => {
    L.DomEvent.stop(e);
    S.on = !S.on; b.classList.toggle("on", S.on);
    if (S.on) { S.layer.addTo(m); m.on("moveend", onMove); toast("📹 CCTV 찾는 중…"); refresh(); }
    else { cctvStop(); m.closePopup(); m.off("moveend", onMove); S.layer.clearLayers(); m.removeLayer(S.layer); S.list = []; if (S.box) S.box.style.opacity = 0; }
  });
  // 영상 카드의 ↻ 다시 보기 · ⛶ 크게 보기
  c.addEventListener("click", e => {
    const re = e.target.closest(".cctv-re"), big = e.target.closest(".cctv-big");
    if (!re && !big) return;
    e.stopPropagation();
    const pop = e.target.closest(".cctv-pop"), vid = pop && pop.querySelector("video.cctv-vid");
    const x = S.list.find(y => y.mk && y.mk.isPopupOpen()); if (!x || !vid) return;
    if (re) { const msg = pop.querySelector(".cctv-msg"); msg.textContent = "영상 불러오는 중…"; msg.style.display = "flex"; cctvPlay(x, vid, msg); return; }
    cctvFull(x, pop); // 전체화면
  }, true);
}
(() => {
  const ab = addBaseLayers;
  addBaseLayers = function (m) { const out = ab.apply(this, arguments); setTimeout(() => { try { cctvAttach(m); } catch {} }, 0); return out; };
  const sweep = () => [typeof mapState !== "undefined" && mapState, typeof planState !== "undefined" && planState, typeof citsState !== "undefined" && citsState]
    .forEach(s => { try { if (s && s.map) cctvAttach(s.map); } catch {} });
  sweep(); setTimeout(sweep, 2000);
})();

// ⚡ CCTV 영상 빨리 뜨게: 영상 도구(hls.js)를 미리 받아 두고, 영상 서버와 미리 연결, 끊기면 바로 다시 시도
// 📱 스마트폰 화면 크기·해상도에 맞춰 지도 크기와 지도 도구 크기를 자동으로 맞춤
(() => {
  // 1) 미리 연결 (영상 서버 · 영상 도구 서버)
  ["https://gjtic.go.kr", "https://cctvsec.ktict.co.kr", "https://cdn.jsdelivr.net", "https://openapi.its.go.kr:9443"].forEach(h => {
    try { const l = document.createElement("link"); l.rel = "preconnect"; l.href = h; l.crossOrigin = ""; document.head.appendChild(l); } catch {}
  });
  // 2) 빠른 시작 설정: 늦게 오는 영상 조각은 기다리지 않고 바로 다시 요청
  const tune = Hls => {
    if (!Hls || Hls.__gjTuned) return Hls;
    const pol = (ttfb, total, n) => ({ default: { maxTimeToFirstByteMs: ttfb, maxLoadTimeMs: total,
      timeoutRetry: { maxNumRetry: n, retryDelayMs: 0, maxRetryDelayMs: 0 },
      errorRetry: { maxNumRetry: n, retryDelayMs: 250, maxRetryDelayMs: 1500 } } });
    try {
      Object.assign(Hls.DefaultConfig, {
        enableWorker: true, startFragPrefetch: true, lowLatencyMode: false, backBufferLength: 0,
        maxBufferLength: 8, maxMaxBufferLength: 16, startLevel: 0, capLevelToPlayerSize: true,
        manifestLoadPolicy: pol(3000, 6000, 3), playlistLoadPolicy: pol(3000, 6000, 3), fragLoadPolicy: pol(3500, 20000, 4)
      });
    } catch {}
    Hls.__gjTuned = true;
    return Hls;
  };
  const hl0 = cctvHlsLoad;
  cctvHlsLoad = function () { return hl0.apply(this, arguments).then(tune); };
  // 3) 영상 도구는 화면이 한가할 때 미리 받아 두기 (처음 누를 때 기다림 없애기)
  const pre = () => { try { cctvHlsLoad().catch(() => {}); } catch {} };
  if (window.requestIdleCallback) requestIdleCallback(pre, { timeout: 5000 }); else setTimeout(pre, 3000);
  document.addEventListener("pointerdown", e => { if (e.target.closest && e.target.closest(".mt-cctv,#cctvTog,.nv-cctv")) pre(); }, true);
  // 4) 영상이 끊기면 바로 한 번 더 연결 (안내 문구 대신 「다시 연결 중…」)
  const p1 = cctvPlay;
  cctvPlay = async function (c, vid, msg) {
    const out = await p1.apply(this, arguments);
    const h = CCTV.hls;
    if (h && window.Hls && !h.__gjRetry) {
      h.__gjRetry = true;
      let media = 0;
      h.on(Hls.Events.ERROR, (_, d) => {
        if (!d || !d.fatal || CCTV.hls !== h) return;
        if (d.type === (Hls.ErrorTypes && Hls.ErrorTypes.MEDIA_ERROR || "mediaError")) { if (media++ < 1) { try { h.recoverMediaError(); } catch {} } return; }
        const n = (c.__retry || 0);
        if (n < 2 && vid.isConnected) {
          c.__retry = n + 1;
          if (msg) { msg.textContent = "영상 다시 연결 중…"; msg.style.display = "flex"; }
          setTimeout(() => { if (vid.isConnected) cctvPlay(c, vid, msg); }, 300);
        }
      });
      vid.addEventListener("playing", () => { c.__retry = 0; }, { once: true });
    }
    return out;
  };
})();

(() => {
  // 📱 화면 실제 높이 (주소창 접힘·회전 반영, 키보드가 올라올 때는 그대로 유지)
  const root = document.documentElement;
  let last = 0;
  const setVh = force => {
    const h = Math.round(window.innerHeight || root.clientHeight || 700);
    const typing = document.activeElement && /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName);
    if (!force && typing && h < last) return;
    if (Math.abs(h - last) < 2) return;
    last = h; root.style.setProperty("--gjvh", h + "px");
    clearTimeout(setVh.t);
    setVh.t = setTimeout(() => (window.__gjMaps || []).forEach(m => { try { if (m.getContainer().offsetParent) m.invalidateSize(); } catch {} }), 220);
  };
  setVh(true);
  window.addEventListener("resize", () => setVh(false));
  window.addEventListener("orientationchange", () => setTimeout(() => setVh(true), 300));
  // 모든 지도 기억해 두기 (크기 바뀌면 다시 맞추기)
  window.__gjMaps = window.__gjMaps || [];
  const ab = addBaseLayers;
  addBaseLayers = function (m) { try { if (m && !window.__gjMaps.includes(m)) window.__gjMaps.push(m); } catch {} return ab.apply(this, arguments); };
  [typeof mapState !== "undefined" && mapState, typeof planState !== "undefined" && planState, window.srchState, typeof citsState !== "undefined" && citsState]
    .forEach(s => { if (s && s.map && !window.__gjMaps.includes(s.map)) window.__gjMaps.push(s.map); });

  const ids = ["map", "planMap", "srchMap", "citsMap", "tagoMap", "nearMap", "xferMap", "medMap", "gasMap"];
  const sel = (suf) => ids.map(i => `html body #${i}${suf}`).concat([`#tab-map #map${suf}`]).join(",");
  const norm = sel(':not([data-big="1"]):not(.map-full)'), big = sel('[data-big="1"]:not(.map-full)');
  const st = document.createElement("style");
  st.textContent = `
  /* 휴대폰 (세로) : 화면 높이에 맞춰 지도 크기 자동 */
  @media (max-width:640px){
    ${norm}{height:calc(var(--gjvh,100vh) - 150px) !important;min-height:320px !important;max-height:820px !important;}
    ${big}{height:calc(var(--gjvh,100vh) - 56px) !important;}
    .leaflet-container .mt-bar{width:46px;}
    .leaflet-container .mt-btn{height:46px;gap:1px;padding:4px 0 3px;}
    .leaflet-container .mt-btn svg{width:19px;height:19px;}
    .leaflet-container .mt-btn span{font-size:9.5px;letter-spacing:-.5px;}
    .leaflet-container .poi-bar{left:62px !important;}
    .nv-cpop{width:min(330px, calc(100vw - 56px)) !important;}
  }
  /* 화면이 낮은 휴대폰 (높이 640px 이하) : 지도 도구는 아이콘만 */
  @media (max-width:640px) and (max-height:640px){
    ${norm}{height:calc(var(--gjvh,100vh) - 120px) !important;}
    .leaflet-container .mt-btn{height:38px;}
    .leaflet-container .mt-btn span{display:none;}
  }
  /* 아주 작은 휴대폰 (가로 360px 이하) */
  @media (max-width:360px){
    .leaflet-container .mt-bar{width:42px;}
    .leaflet-container .poi-bar{left:56px !important;}
    .leaflet-container .poi-bar *{font-size:12px !important;}
  }
  /* 휴대폰을 가로로 눕혔을 때 : 화면 높이 거의 전체 */
  @media (max-height:520px) and (orientation:landscape){
    ${norm}{height:calc(var(--gjvh,100vh) - 16px) !important;min-height:240px !important;}
    ${big}{height:calc(var(--gjvh,100vh) - 8px) !important;}
    .leaflet-container .mt-btn{height:34px;}
    .leaflet-container .mt-btn span{display:none;}
    .leaflet-container .mt-bar{width:42px;}
  }
  /* 태블릿 */
  @media (min-width:641px) and (max-width:1024px) and (pointer:coarse){
    ${norm}{height:clamp(420px, calc(var(--gjvh,100vh) - 200px), 900px) !important;}
  }`;
  document.head.appendChild(st);
})();

// 🚀 전체 속도 개선
//  - 한 번 받은 주변 가게·편의시설, 장소 검색 결과, CCTV 목록은 휴대폰(브라우저) 저장소에 보관해 두고 다음부터 바로 보여 줘요
//  - CCTV 목록은 약 10km 칸 단위로 받아 두어, 지도를 조금 옮길 때마다 다시 받지 않아요
//  - 지도 바탕은 지도를 움직이는 동안에도 미리 불러오고, 주변 칸을 넉넉히 남겨 두어 다시 그리지 않아요
//  - 자주 쓰는 서버들과 미리 연결해 둬요
const gjStore = (() => {
  let dbp = null;
  const open = () => dbp || (dbp = new Promise((ok, no) => {
    try {
      const r = indexedDB.open("gjbis-cache", 1);
      r.onupgradeneeded = () => { try { r.result.createObjectStore("kv"); } catch {} };
      r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); r.onblocked = () => no(new Error("blocked"));
    } catch (e) { no(e); }
  }).catch(() => null));
  const get = async (k, maxAge) => {
    try {
      const db = await open(); if (!db) return null;
      const rec = await new Promise(ok => { const q = db.transaction("kv").objectStore("kv").get(k); q.onsuccess = () => ok(q.result); q.onerror = () => ok(null); });
      if (!rec || Date.now() - rec.t > maxAge) return null;
      return rec.v;
    } catch { return null; }
  };
  const set = async (k, v) => {
    try { const db = await open(); if (!db) return; db.transaction("kv", "readwrite").objectStore("kv").put({ t: Date.now(), v }, k); } catch {}
  };
  // 오래된 자료(7일 넘은 것)는 한가할 때 정리
  const prune = async () => {
    try {
      const db = await open(); if (!db) return;
      const st = db.transaction("kv", "readwrite").objectStore("kv"), lim = Date.now() - 7 * 864e5;
      st.openCursor().onsuccess = e => { const c = e.target.result; if (!c) return; if (!c.value || c.value.t < lim) c.delete(); c.continue(); };
    } catch {}
  };
  setTimeout(() => { if (window.requestIdleCallback) requestIdleCallback(prune); else prune(); }, 15000);
  return { get, set };
})();

(() => {
  // 1) 미리 연결
  ["https://api.vworld.kr", "https://apis.data.go.kr", "https://routing.openstreetmap.de", "https://valhalla1.openstreetmap.de",
   "https://api.open-meteo.com", "https://api.odcloud.kr", "https://cdnjs.cloudflare.com"].forEach(h => {
    try {
      const a = document.createElement("link"); a.rel = "preconnect"; a.href = h; a.crossOrigin = ""; document.head.appendChild(a);
      const b = document.createElement("link"); b.rel = "dns-prefetch"; b.href = h; document.head.appendChild(b);
    } catch {}
  });

  // 2) 지도 바탕: 움직이는 동안에도 불러오고, 주변 칸 넉넉히 보관 (휴대폰은 원래 손을 뗄 때까지 기다렸어요)
  try { L.TileLayer.mergeOptions({ updateWhenIdle: false, keepBuffer: 4, updateWhenZooming: false }); } catch {}

  // 3) 주변 가게·편의시설 (약 1km 칸): 3일 보관
  const POI_AGE = 3 * 864e5;
  const pf0 = poiFetchCell;
  poiFetchCell = async function (key) {
    const args = arguments;
    if (typeof key !== "string") return pf0.apply(this, args);
    if (poiCache.has(key)) return poiCache.get(key);
    const p = (async () => {
      const hit = await gjStore.get("poi:" + key, POI_AGE);
      if (Array.isArray(hit) && hit.length) return hit;
      poiCache.delete(key);
      const v = await pf0.apply(this, args);
      if (Array.isArray(v) && v.length) gjStore.set("poi:" + key, v);
      return v;
    })();
    poiCache.set(key, p);
    const out = await p;
    poiCache.set(key, out);
    return out;
  };

  // 4) 장소·주소 검색 결과: 하루 보관 (같은 검색어는 바로)
  const vs0 = vwSearch, vsMem = new Map();
  vwSearch = async function (query, center) {
    const q = String(query || "").trim();
    if (!q) return vs0.apply(this, arguments);
    const k = "vs:" + q + "|" + (center && center.lat ? `${(center.lat / 0.02).toFixed(0)},${(center.lng / 0.02).toFixed(0)}` : "-");
    if (vsMem.has(k)) return vsMem.get(k);
    const hit = await gjStore.get(k, 864e5);
    if (Array.isArray(hit) && hit.length) { vsMem.set(k, hit); return hit; }
    const r = await vs0.apply(this, arguments);
    if (Array.isArray(r) && r.length) { vsMem.set(k, r); gjStore.set(k, r); }
    return r;
  };

})();

// 📱 스마트폰 CCTV 재생 고침
//  - 안드로이드 크롬 등은 「기본 영상 재생」이 된다고 답하지만 실제로는 CCTV 영상을 못 여는 경우가 있어요
//    → 영상 도구(hls.js)를 쓸 수 있으면 먼저 쓰고, 안 되면 기본 재생으로, 그것도 안 되면 반대로 바꿔서 한 번 더
//  - 9초 안에 영상이 안 나오면 다른 방법으로 자동 전환
//  - 절전 모드 등으로 자동 재생이 막히면 「▶ 눌러서 영상 보기」를 누르면 재생
async function cctvPlay(c, vid, msg) {
  cctvStop();
  if (c.type !== "gj" && Date.now() - c.at > 60 * 60000) {
    try {
      const fresh = await cctvItsFetch(L.latLngBounds([c.lat - 0.002, c.lng - 0.002], [c.lat + 0.002, c.lng + 0.002]));
      const f = fresh.find(x => x.name === c.name); if (f) { c.url = f.url; c.at = f.at; }
    } catch {}
  }
  if (!vid || !vid.isConnected) return;
  const say = (t, tap) => {
    if (!msg) return;
    msg.textContent = t; msg.style.display = "flex"; msg.style.cursor = tap ? "pointer" : "";
    msg.onclick = tap ? (e => { e.stopPropagation(); msg.textContent = "영상 불러오는 중…"; msg.style.cursor = ""; msg.onclick = null; vid.play().catch(() => say("▶ 눌러서 영상 보기", true)); }) : null;
  };
  vid.muted = true; vid.defaultMuted = true; vid.playsInline = true; vid.autoplay = true;
  vid.setAttribute("muted", ""); vid.setAttribute("playsinline", ""); vid.setAttribute("webkit-playsinline", "");
  try { vid.disableRemotePlayback = true; } catch {}
  const run = (cctvPlay.seq = (cctvPlay.seq || 0) + 1);
  let playing = false, tried = { hls: false, nat: false };
  vid.addEventListener("playing", () => { if (run !== cctvPlay.seq) return; playing = true; if (msg) { msg.style.display = "none"; msg.onclick = null; } }, { once: true });
  const kick = () => { const p = vid.play(); if (p && p.catch) p.catch(err => { if (run === cctvPlay.seq && !playing && err && err.name === "NotAllowedError") say("▶ 눌러서 영상 보기", true); }); };
  let Hls = null;
  try { Hls = await cctvHlsLoad(); } catch {}
  if (run !== cctvPlay.seq || !vid.isConnected) return;
  const canHls = !!(Hls && Hls.isSupported());
  const canNat = !!vid.canPlayType("application/vnd.apple.mpegurl");
  const clear = () => {
    try { if (CCTV.hls) CCTV.hls.destroy(); } catch {}
    CCTV.hls = null; vid.onerror = null;
    try { vid.pause(); vid.removeAttribute("src"); vid.load(); } catch {}
  };
  const giveUp = () => { if (run === cctvPlay.seq && !playing) say("영상을 불러오지 못했어요. 잠시 후 ↻ 다시 보기를 눌러 주세요. (점검 중인 CCTV일 수 있어요)"); };
  let next = null;
  const startHls = () => {
    tried.hls = true; clear();
    const h = new Hls({ liveSyncDurationCount: 2, maxBufferLength: 8 });
    CCTV.hls = h; h.__gjRetry = true; // 자동 전환은 여기서 직접 해요
    let media = 0;
    h.on(Hls.Events.ERROR, (_, d) => {
      if (!d || !d.fatal || CCTV.hls !== h || run !== cctvPlay.seq) return;
      if (d.type === Hls.ErrorTypes.MEDIA_ERROR && media++ < 1) { try { h.recoverMediaError(); } catch {} return; }
      next ? next() : giveUp();
    });
    h.on(Hls.Events.MEDIA_ATTACHED, () => kick());
    h.loadSource(c.url); h.attachMedia(vid);
  };
  const startNat = () => {
    tried.nat = true; clear();
    vid.onerror = () => { if (run === cctvPlay.seq && !playing) (next ? next() : giveUp()); };
    vid.src = c.url; kick();
  };
  const order = canHls ? [startHls, canNat && startNat] : [canNat && startNat];
  const steps = order.filter(Boolean);
  if (!steps.length) { say("이 브라우저에서는 영상을 재생할 수 없어요. 크롬이나 사파리에서 열어 주세요."); return; }
  let i = 0;
  const go = () => {
    const f = steps[i++];
    next = i < steps.length ? () => { if (run === cctvPlay.seq && !playing) { say("다른 방법으로 영상 여는 중…"); go(); } } : null;
    f();
    clearTimeout(cctvPlay.wd);
    cctvPlay.wd = setTimeout(() => {
      if (run !== cctvPlay.seq || playing || !vid.isConnected) return;
      if (vid.readyState >= 2 && vid.paused) { say("▶ 눌러서 영상 보기", true); return; }
      if (next) next(); else say("영상이 늦게 오고 있어요… 잠시만 기다리거나 ↻ 다시 보기를 눌러 주세요.");
    }, 9000);
  };
  go();
}

// 📹 CCTV 빠르게 불러오기 + 스마트폰 전체화면
//  - 지금 보이는 화면과 바로 주변의 CCTV만 불러와요. 광주 시내 목록은 앱 안에 있어 바로 보이고, 국도·고속도로는 받는 대로 더해져요
//  - 약 10km 칸으로 40분 보관 · 처음 보는 칸들은 요청 한 번으로 묶어 받기 · 실패한 결과는 보관하지 않아요
//  - 지도를 옮기면 새로 보이는 것만 더하고 벗어난 것만 지워요 · 축소하면 가까운 것끼리 숫자로 묶어요 (누르면 확대)
//  - 전체화면: 「전체화면」 버튼 또는 영상 두 번 누르기 · 보던 영상이 끊기지 않고 그대로 커져요
const CCTV_IC = (() => {
  const v = d => `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  return {
    re: v('<path d="M20 11a8 8 0 1 0-2.3 6.3M20 4v7h-7"/>'), full: v('<path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/>'),
    x: v('<path d="M5 5l14 14M19 5L5 19"/>'), rot: v('<rect x="3" y="9" width="18" height="11" rx="2"/><path d="M8 5a6 6 0 0 1 8 0M16 2v3h-3"/>')
  };
})();
// 불러올 범위: 보이는 화면 + 둘레 15% (너무 넓게 보면 가운데 쪽만)
function cctvArea(m) {
  const b = m.getBounds(), c = b.getCenter();
  if (b.getNorth() - b.getSouth() > 0.6 || b.getEast() - b.getWest() > 0.8) return L.latLngBounds([c.lat - 0.3, c.lng - 0.36], [c.lat + 0.3, c.lng + 0.36]);
  return b.pad(0.15);
}
const cctvId = c => `${c.type}|${c.name}|${(+c.lat).toFixed(4)}|${(+c.lng).toFixed(4)}`;
const CCTV_CELL = 0.1, CCTV_AGE = 40 * 60000, cctvCells = new Map(); // 칸 → { t, v: 받은 목록, p: 받는 중 }
// onPart: 먼저 준비된 것부터 알려줘요 (앱 안 목록 → 보관해 둔 칸 → 새로 받은 칸)
async function cctvFetch(b, onPart) {
  const cell = v => Math.floor(v / CCTV_CELL + 1e-9), gj = cctvGj(b), keys = [];
  for (let y = cell(b.getSouth()); y <= cell(b.getNorth()); y++) for (let x = cell(b.getWest()); x <= cell(b.getEast()); x++) keys.push(`${y}:${x}`);
  const out = () => {
    const seen = new Set(), its = keys.flatMap(k => (cctvCells.get(k) || {}).v || []);
    return [...gj, ...its].filter(c => { if (!b.contains([c.lat, c.lng])) return false; const id = cctvId(c); if (seen.has(id)) return false; seen.add(id); return true; });
  };
  const need = keys.filter(k => { const e = cctvCells.get(k); return !e || Date.now() - e.t > CCTV_AGE; });
  if (need.length) {
    const ents = need.map(k => { const e = { t: Date.now(), v: null, p: null }; cctvCells.set(k, e); return e; });
    const p = (async () => {
      const miss = [];
      await Promise.all(need.map(async (k, i) => { const hit = await gjStore.get("cctv2:" + k, CCTV_AGE); if (Array.isArray(hit)) ents[i].v = hit; else miss.push(i); }));
      if (!miss.length) return;
      if (onPart && miss.length < need.length) onPart(out());
      const ys = miss.map(i => +need[i].split(":")[0]), xs = miss.map(i => +need[i].split(":")[1]);
      let list = [];
      try {
        list = await cctvItsFetch(L.latLngBounds([Math.min(...ys) * CCTV_CELL, Math.min(...xs) * CCTV_CELL], [(Math.max(...ys) + 1) * CCTV_CELL, (Math.max(...xs) + 1) * CCTV_CELL]));
      } catch { list.bad = true; }
      const by = new Map();
      list.forEach(c => { const k = `${cell(c.lat)}:${cell(c.lng)}`; by.has(k) ? by.get(k).push(c) : by.set(k, [c]); });
      miss.forEach(i => {
        const k = need[i], v = by.get(k) || [];
        ents[i].v = v;
        if (list.bad) { ents[i].t = 0; ents[i].bad = true; } else gjStore.set("cctv2:" + k, v); // 실패했으면 다음에 다시 받아요
      });
    })();
    ents.forEach(e => { e.p = p; });
  }
  const wait = [...new Set(keys.map(k => cctvCells.get(k)).filter(e => e && !e.v).map(e => e.p))];
  if (wait.length) { if (onPart) onPart(out()); await Promise.all(wait); }
  const list = out();
  list.bad = keys.some(k => (cctvCells.get(k) || {}).bad);
  return list;
}
// 지도 표시 맞추기: 그대로인 것은 두고 달라진 것만 (S = { layer, list })
function cctvSync(m, S, list) {
  const z = m.getZoom(), old = new Map();
  S.list.forEach(x => { if (x.mk) old.set(cctvId(x), x); });
  const open = S.list.find(x => x.mk && x.mk.isPopupOpen());
  if (open && !list.some(c => cctvId(c) === cctvId(open))) list = [...list, open]; // 보고 있는 영상은 그대로
  const next = list.map(c => { const o = old.get(cctvId(c)); if (!o) return { ...c, mk: null }; o.url = c.url; o.at = c.at; return o; });
  // 축소했을 때는 가까운 것끼리 묶기
  const groups = new Map(), solo = new Set();
  if (z <= 13) next.forEach(x => { const p = m.project([x.lat, x.lng], z), k = `${Math.floor(p.x / 60)}:${Math.floor(p.y / 60)}`; groups.has(k) ? groups.get(k).push(x) : groups.set(k, [x]); });
  else next.forEach(x => solo.add(x));
  (S.groups || []).forEach(g => S.layer.removeLayer(g)); S.groups = [];
  groups.forEach(g => {
    if (g.includes(open)) solo.add(open);
    g = g.filter(x => x !== open);
    if (g.length < 2) { g.forEach(x => solo.add(x)); return; }
    const at = [g.reduce((a, x) => a + x.lat, 0) / g.length, g.reduce((a, x) => a + x.lng, 0) / g.length];
    const mk = L.marker(at, { zIndexOffset: 390, icon: L.divIcon({ className: "", iconSize: [40, 40], iconAnchor: [20, 20], html: `<div class="cctv-grp" aria-label="CCTV ${g.length}곳">${g.length}</div>` }) });
    mk.on("click", () => m.setView(at, Math.min(z + 2, m.getMaxZoom() || 18)));
    S.groups.push(mk.addTo(S.layer));
  });
  const keep = new Set(next);
  S.list.forEach(x => { if (x.mk && !(keep.has(x) && solo.has(x))) { S.layer.removeLayer(x.mk); x.mk = null; } });
  S.list = next;
  solo.forEach(x => {
    if (x.mk) return;
    x.mk = L.marker([x.lat, x.lng], { icon: cctvIcon(x), zIndexOffset: 400 }).bindTooltip(esc(x.name), { direction: "top", offset: [0, -12] })
      .bindPopup(() => cctvPopupHtml(x, S.list.indexOf(x)), { maxWidth: 380, minWidth: 260, autoPanPaddingTopLeft: [10, 60] });
    x.mk.on("popupopen", ev => {
      const el = ev.popup.getElement(), v = el && el.querySelector("video.cctv-vid"); if (!v) return;
      cctvDblTap(v.parentElement, () => cctvFull(x, el.querySelector(".cctv-pop")));
      cctvPlay(x, v, el.querySelector(".cctv-msg"));
    });
    x.mk.on("popupclose", () => cctvStop());
    x.mk.addTo(S.layer);
  });
}
// 두 번 누르기 (스마트폰·마우스 공통)
function cctvDblTap(el, fn) {
  if (el.__dbl) { el.__dbl = fn; return; }
  el.__dbl = fn; let last = 0;
  el.addEventListener("click", () => { const n = Date.now(); if (n - last < 350) { last = 0; el.__dbl(); } else last = n; });
  el.addEventListener("dblclick", e => e.stopPropagation()); // 지도 확대로 넘어가지 않게
}
// 전체화면: 보던 영상 칸을 그대로 옮겨서 크게 (아이폰은 전체화면 기능이 없어도 화면을 꽉 채워요)
function cctvFull(c, pop) {
  const box = pop && pop.querySelector(".nv-cpop-v"), vid = box && box.querySelector("video");
  if (!vid || document.querySelector(".cfx")) return;
  const msg = box.querySelector(".cctv-msg"), hole = document.createElement("div"), ov = document.createElement("div");
  hole.className = "nv-cpop-v";
  ov.className = "cfx"; ov.setAttribute("role", "dialog"); ov.setAttribute("aria-label", c.name + " CCTV 전체화면");
  ov.innerHTML = `<div class="cfx-in"><div class="cfx-top"><b>${esc(c.name)}</b><button type="button" class="cfx-x">${CCTV_IC.x}닫기</button></div>
    <div class="cfx-bot"><button type="button" class="cfx-re">${CCTV_IC.re}다시 보기</button><button type="button" class="cfx-rot">${CCTV_IC.rot}가로로 보기</button></div></div>`;
  (document.fullscreenElement || document.body).appendChild(ov);
  L.DomEvent.disableClickPropagation(ov); L.DomEvent.disableScrollPropagation(ov);
  box.replaceWith(hole); ov.firstChild.prepend(box);
  const resume = () => { if (vid.paused && vid.readyState) vid.play().catch(() => {}); };
  resume();
  const dbl0 = box.__dbl;
  let done = false, was = false;
  const close = () => {
    if (done) return; done = true;
    document.removeEventListener("fullscreenchange", onFs); document.removeEventListener("keydown", onKey, true);
    try { screen.orientation.unlock(); } catch {}
    if (hole.isConnected) { hole.replaceWith(box); if (dbl0) box.__dbl = dbl0; resume(); } else cctvStop();
    if (document.fullscreenElement === ov) document.exitFullscreen().catch(() => {});
    ov.remove();
  };
  const onFs = () => { if (document.fullscreenElement === ov) was = true; else if (was) close(); }; // 뒤로 가기로 나가도 닫혀요
  const onKey = e => { if (e.key === "Escape") { e.stopPropagation(); close(); } };
  document.addEventListener("fullscreenchange", onFs); document.addEventListener("keydown", onKey, true);
  cctvDblTap(box, close);
  ov.querySelector(".cfx-x").onclick = close;
  ov.querySelector(".cfx-re").onclick = () => { msg.textContent = "영상 불러오는 중…"; msg.style.display = "flex"; cctvPlay(c, vid, msg); };
  const rot = ov.querySelector(".cfx-rot");
  rot.onclick = () => { rot.lastChild.textContent = ov.classList.toggle("rot") ? "세로로 보기" : "가로로 보기"; };
  try {
    const p = ov.requestFullscreen && ov.requestFullscreen({ navigationUI: "hide" });
    if (p) p.then(() => matchMedia("(pointer:coarse)").matches && screen.orientation && screen.orientation.lock && screen.orientation.lock("landscape")).catch(() => {});
  } catch {}
}
(() => {
  const st = document.createElement("style");
  st.textContent = `
  .nv-cpop-v{touch-action:manipulation;}
  /* 영상 카드 오른쪽(전체화면 버튼)이 잘리지 않게: 카드와 바깥 틀의 폭을 똑같이 */
  .leaflet-popup-content-wrapper:has(.nv-cpop),.leaflet-popup-content:has(.nv-cpop){width:min(330px, calc(100vw - 56px)) !important;min-width:0 !important;max-width:none !important;box-sizing:border-box;}
  .leaflet-popup-content .nv-cpop{width:100% !important;box-sizing:border-box;}
  .nv-cpop-acts{display:flex;gap:8px;padding:8px 10px 0;}
  .nv-cpop-acts button{flex:1;min-height:48px;display:flex;align-items:center;justify-content:center;gap:6px;border-radius:10px;border:1.5px solid #ced4da;background:#fff;color:#212529;font:inherit;font-size:15px;font-weight:800;cursor:pointer;touch-action:manipulation;white-space:nowrap;}
  .nv-cpop-acts .cctv-big{background:#1b64da;border-color:#1b64da;color:#fff;}
  .nv-cpop-acts button:active,.cfx button:active{filter:brightness(.88);}
  .nv-cpop-acts button:focus-visible,.cfx button:focus-visible{outline:3px solid #ffd43b;outline-offset:2px;}
  .cctv-grp{width:40px;height:40px;box-sizing:border-box;border-radius:50%;background:#7048e8;color:#fff;border:3px solid #fff;box-shadow:0 1px 5px rgba(0,0,0,.4);display:flex;align-items:center;justify-content:center;font-size:14px;font-weight:800;}
  .cfx{position:fixed;inset:0;z-index:2147483000;background:#000;overflow:hidden;}
  .cfx-in{position:absolute;inset:0;}
  .cfx .nv-cpop-v{position:absolute;inset:0;aspect-ratio:auto;}
  .cfx .nv-cpop-v video{object-fit:contain;}
  .cfx .nv-live{display:none;}
  .cfx-top,.cfx-bot{position:absolute;left:0;right:0;z-index:2;display:flex;align-items:center;gap:10px;pointer-events:none;
    padding:12px calc(12px + env(safe-area-inset-right)) 12px calc(12px + env(safe-area-inset-left));}
  .cfx-top{top:env(safe-area-inset-top);justify-content:space-between;}
  .cfx-bot{bottom:env(safe-area-inset-bottom);justify-content:center;}
  .cfx-top b{color:#fff;font-size:16px;text-shadow:0 1px 4px #000,0 0 2px #000;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
  .cfx button{pointer-events:auto;flex:none;min-height:52px;padding:0 18px;display:flex;align-items:center;gap:7px;border-radius:26px;border:2px solid rgba(255,255,255,.9);background:rgba(0,0,0,.72);color:#fff;font:inherit;font-size:16px;font-weight:800;cursor:pointer;touch-action:manipulation;white-space:nowrap;}
  @media (orientation:portrait){.cfx.rot .cfx-in{inset:auto;left:50%;top:50%;width:100vh;width:100dvh;height:100vw;transform:translate(-50%,-50%) rotate(90deg);}}
  @media (orientation:landscape){.cfx-rot{display:none !important;}}
  `;
  document.head.appendChild(st);
})();

// ⛽ 주유소 최저가 (오피넷 한국석유공사 자료)
//  - oil.json(가격) · oilinfo.json(주소·전화·세차 등)은 GitHub에서 2시간마다 오피넷 자료로 새로 만들어요. 인증키는 사이트 파일에 없어요.
//  - 「⛽ 주유소 최저가」 화면: 연료·지역(구)별 최저가 TOP20, 내 주변 싼 곳, 평균 가격, 지도
//  - 모든 지도 왼쪽 도구에 「유가」 버튼: 지도에 주유소 가격표를 띄워요 (가장 싼 곳은 초록)
const OIL = { data: null, info: {}, byId: new Map(), prod: "B027", area: "all", near: null, map: null, lay: null, p: null };
const OIL_PROD = { B027: "휘발유", D047: "경유", B034: "고급휘발유", K015: "LPG" };
const OIL_GU = { "2001": "동구", "2002": "서구", "2003": "북구", "2004": "광산구", "2005": "남구" };
const OIL_BRAND = { SKE: ["SK에너지", "#e4002b"], GSC: ["GS칼텍스", "#00a651"], HDO: ["HD현대오일뱅크", "#0057b8"], SOL: ["S-OIL", "#f6b400"],
  RTE: ["자영알뜰", "#7c3aed"], RTO: ["자영알뜰", "#7c3aed"], RTX: ["고속도로알뜰", "#7c3aed"], NHO: ["농협알뜰", "#2f9e44"], ETC: ["자가상표", "#6b7280"],
  E1G: ["E1", "#e8590c"], SKG: ["SK가스", "#e4002b"] };
const oilBrand = b => OIL_BRAND[b] || ["기타", "#6b7280"];
const oilWon = n => n ? n.toLocaleString() + "원" : "-";
function oilLoad() {
  if (OIL.p) return OIL.p;
  const slot = Math.floor(Date.now() / 6e5);
  OIL.p = Promise.all([
    fetch(`oil.json?t=${slot}`).then(r => r.ok ? r.json() : null).catch(() => null),
    fetch(`oilinfo.json?t=${Math.floor(Date.now() / 36e5)}`).then(r => r.ok ? r.json() : {}).catch(() => ({}))
  ]).then(([d, info]) => {
    if (!d || !d.st) { OIL.p = null; return null; }
    OIL.data = d; OIL.info = info || {};
    OIL.byId = new Map(d.st.map(a => {
      const i = OIL.info[a[0]] || {};
      return [a[0], { id: a[0], n: a[1], b: a[2], lat: a[3], lng: a[4], pr: { B027: a[5], D047: a[6], B034: a[7], K015: a[8] }, a: i.a || "", tel: i.tel || "", sg: i.sg || "", w: i.w, c: i.c, m: i.m, q: i.q, self: i.s || /셀프|self/i.test(a[1]) }];
    }));
    return d;
  });
  return OIL.p;
}
function oilTime() {
  const t = OIL.data && new Date(OIL.data.t);
  if (!t || isNaN(t)) return "";
  return `${t.getMonth() + 1}/${t.getDate()} ${String(t.getHours()).padStart(2, "0")}:${String(t.getMinutes()).padStart(2, "0")}`;
}
function oilAvgOf(prod, area) {
  const a = OIL.data && OIL.data.avg; if (!a) return 0;
  if (area && a.gu[area] && a.gu[area][prod]) return a.gu[area][prod][0];
  return (a.sido[prod] || [0])[0];
}
function oilGuOf(s) {
  if (OIL_GU[s.sg]) return s.sg;
  const m = /(동구|서구|남구|북구|광산구)/.exec(s.a || ""); if (m) return Object.keys(OIL_GU).find(k => OIL_GU[k] === m[1]);
  const low = OIL.data && OIL.data.low;
  if (low) for (const g of Object.keys(low)) if (Object.values(low[g]).some(l => l.includes(s.id))) return g;
  return "";
}
function oilBadges(s) {
  return [s.self && "셀프", s.w && "세차", s.c && "편의점", s.m && "경정비", s.q && "품질인증"].filter(Boolean).map(t => `<span class="oil-bd">${t}</span>`).join("");
}
function oilPopupHtml(s) {
  const [bn, bc] = oilBrand(s.b), gu = oilGuOf(s);
  const rows = Object.keys(OIL_PROD).filter(k => s.pr[k]).map(k => {
    const avg = oilAvgOf(k, gu), d = avg ? Math.round(s.pr[k] - avg) : 0;
    return `<tr${k === OIL.prod ? ' class="on"' : ""}><td>${OIL_PROD[k]}</td><td><b>${oilWon(s.pr[k])}</b></td><td class="${d < 0 ? "dn" : d > 0 ? "up" : ""}">${avg ? (d < 0 ? "▼" + (-d) : d > 0 ? "▲" + d : "평균") : ""}</td></tr>`;
  }).join("");
  return `<div class="oil-pop"><div class="oil-pop-h"><span class="oil-dot" style="background:${bc}"></span><b>${esc(s.n)}</b></div>
    <div class="muted" style="font-size:12px;">${esc(bn)}${gu ? " · " + OIL_GU[gu] : ""}${s.a ? " · " + esc(s.a) : ""}</div>
    <div style="margin:4px 0;">${oilBadges(s)}</div>
    <table class="oil-tb">${rows}</table>
    <div class="muted" style="font-size:11px;">▼▲ = ${gu ? OIL_GU[gu] : "전남광주"} 평균보다 싸거나 비싼 금액 · 기준 ${oilTime()} (오피넷)</div>
    <div class="oil-pop-b"><button type="button" class="btn" onclick="oilRoute('${s.id}')">🧭 길찾기</button>${s.tel ? `<a class="btn secondary" href="tel:${esc(s.tel)}">📞 전화</a>` : ""}</div></div>`;
}
function oilRoute(id) {
  const s = OIL.byId.get(id); if (!s) return;
  showTab("tab-shortest"); planEnsureMap();
  if (OIL.near && OIL.near.me) planSetPoint("start", { lat: OIL.near.lat, lng: OIL.near.lng }, "내 위치");
  planSetPoint("end", { lat: s.lat, lng: s.lng }, s.n);
  setTimeout(() => { const el = document.getElementById("planMap"); if (el) el.scrollIntoView({ behavior: "smooth", block: "center" }); }, 150);
}
function oilPill(s, cheap) {
  const [, bc] = oilBrand(s.b), p = s.pr[OIL.prod];
  return L.divIcon({ className: "", iconSize: null, iconAnchor: [0, 0], popupAnchor: [0, -22],
    html: `<div class="oil-pill${cheap ? " cheap" : ""}"><i style="background:${bc}"></i>${p.toLocaleString()}</div>` });
}
// 목록 만들기
function oilList() {
  const prod = OIL.prod;
  let list;
  if (OIL.area === "near" && OIL.near) {
    const R = OIL.near.r || 3000, C = { LATITUDE: OIL.near.lat, LONGITUDE: OIL.near.lng };
    list = [...OIL.byId.values()].filter(s => s.pr[prod]).map(s => ({ s, d: distM(C, { LATITUDE: s.lat, LONGITUDE: s.lng }) })).filter(x => x.d <= R)
      .sort((a, b) => a.s.pr[prod] - b.s.pr[prod] || a.d - b.d).slice(0, 20);
  } else if (OIL.area === "all") {
    const ids = new Set(Object.values(OIL.data.low).flatMap(g => g[prod] || []));
    list = [...ids].map(id => OIL.byId.get(id)).filter(s => s && s.pr[prod]).sort((a, b) => a.pr[prod] - b.pr[prod]).slice(0, 20).map(s => ({ s }));
  } else {
    list = ((OIL.data.low[OIL.area] || {})[prod] || []).map(id => OIL.byId.get(id)).filter(s => s && s.pr[prod]).sort((a, b) => a.pr[prod] - b.pr[prod]).map(s => ({ s }));
  }
  if (OIL.near) { const C = { LATITUDE: OIL.near.lat, LONGITUDE: OIL.near.lng }; list.forEach(x => { if (x.d == null) x.d = distM(C, { LATITUDE: x.s.lat, LONGITUDE: x.s.lng }); }); }
  return list;
}
function oilRender() {
  const box = document.getElementById("oilBox"); if (!box) return;
  if (!OIL.data) { box.innerHTML = `<p class="muted">주유소 가격을 불러오는 중…</p>`; return; }
  const prod = OIL.prod, a = OIL.data.avg, list = oilList();
  const av = (o, k) => o && o[k] ? `<b>${Math.round(o[k][0]).toLocaleString()}원</b> <span class="${o[k][1] < 0 ? "dn" : o[k][1] > 0 ? "up" : ""}">${o[k][1] < 0 ? "▼" : o[k][1] > 0 ? "▲" : ""}${o[k][1] ? Math.abs(o[k][1]).toFixed(1) : "-"}</span>` : "-";
  const guAvg = OIL_GU[OIL.area] ? `<div><span>${OIL_GU[OIL.area]} 평균</span>${av(a.gu[OIL.area], prod)}</div>` : "";
  const base = OIL_GU[OIL.area] ? OIL.area : "";
  const title = OIL.area === "near" ? `📍 ${esc(OIL.near ? OIL.near.name : "내 주변")} ${((OIL.near && OIL.near.r) || 3000) / 1000}km 안 싼 곳` : OIL.area === "all" ? "광주 전체 최저가 TOP20" : `${OIL_GU[OIL.area]} 최저가 TOP${list.length}`;
  box.innerHTML = `
    <div class="oil-avg"><div><span>전국 평균</span>${av(a.all, prod)}</div><div><span>전남광주 평균</span>${av(a.sido, prod)}</div>${guAvg}</div>
    <div class="oil-tt">${title} <span class="muted">· ${OIL_PROD[prod]} · 기준 ${oilTime()}</span></div>
    ${list.length ? `<ol class="oil-list">${list.map((x, i) => {
      const s = x.s, [bn, bc] = oilBrand(s.b), avg = oilAvgOf(prod, base || oilGuOf(s)), d = avg ? Math.round(s.pr[prod] - avg) : 0;
      return `<li data-oid="${s.id}"><span class="oil-rk${i < 3 ? " top" : ""}">${i + 1}</span>
        <div class="oil-mid"><div class="oil-nm"><span class="oil-dot" style="background:${bc}"></span>${esc(s.n)}</div>
          <div class="oil-sub">${esc(bn)}${x.d != null ? ` · ${x.d < 1000 ? Math.round(x.d) + "m" : (x.d / 1000).toFixed(1) + "km"}` : ""}${s.a ? " · " + esc(s.a.replace(/^(전남광주통합특별시|전남광주|광주광역시)\s*/, "")) : ""}</div>
          <div>${oilBadges(s)}</div></div>
        <div class="oil-pr"><b>${s.pr[prod].toLocaleString()}</b><small>원</small>${avg ? `<div class="${d < 0 ? "dn" : d > 0 ? "up" : ""}">${d < 0 ? "평균보다 " + (-d) + "원↓" : d > 0 ? "평균보다 " + d + "원↑" : "평균"}</div>` : ""}</div></li>`;
    }).join("")}</ol>` : `<p class="muted">조건에 맞는 주유소가 없어요. ${OIL.area === "near" ? "반경을 넓혀 보세요." : ""}</p>`}
    <p class="muted" style="font-size:12px;margin-top:6px;">자료: 오피넷(한국석유공사) · 2시간마다 갱신 · 실제 판매가와 다를 수 있어요.</p>`;
  box.querySelectorAll("[data-oid]").forEach(li => li.onclick = () => oilFocus(li.dataset.oid));
  oilDraw(list);
}
function oilDraw(list) {
  const el = document.getElementById("oilMap"); if (!el) return;
  if (!OIL.map) {
    OIL.map = L.map(el, { zoomControl: true }).setView([35.16, 126.85], 12);
    addBaseLayers(OIL.map);
    OIL.lay = L.layerGroup().addTo(OIL.map);
  }
  setTimeout(() => OIL.map.invalidateSize(), 60);
  OIL.lay.clearLayers(); OIL.marks = {};
  const pts = [];
  if (OIL.near) { L.circleMarker([OIL.near.lat, OIL.near.lng], { radius: 7, color: "#fff", weight: 2, fillColor: "#1b64da", fillOpacity: 1 }).addTo(OIL.lay); pts.push([OIL.near.lat, OIL.near.lng]); }
  list.forEach((x, i) => {
    const s = x.s;
    OIL.marks[s.id] = L.marker([s.lat, s.lng], { icon: oilPill(s, i < 3), zIndexOffset: 1000 - i }).bindPopup(() => oilPopupHtml(s), { maxWidth: 300 }).addTo(OIL.lay);
    pts.push([s.lat, s.lng]);
  });
  if (pts.length > 1) OIL.map.fitBounds(pts, { padding: [30, 30], maxZoom: 15 }); else if (pts.length) OIL.map.setView(pts[0], 15);
}
function oilFocus(id) {
  const mk = OIL.marks && OIL.marks[id]; if (!mk) return;
  document.getElementById("oilMap").scrollIntoView({ behavior: "smooth", block: "center" });
  setTimeout(() => { OIL.map.setView(mk.getLatLng(), 16); mk.openPopup(); }, 250);
}
function oilNearMe() {
  const box = document.getElementById("oilBox");
  if (!navigator.geolocation) { box.insertAdjacentHTML("afterbegin", `<p class="error">이 브라우저는 위치 기능을 지원하지 않아요.</p>`); return; }
  box.insertAdjacentHTML("afterbegin", `<p class="muted oil-wait">내 위치를 찾는 중… 위치 권한을 물으면 「허용」을 눌러 주세요.</p>`);
  navigator.geolocation.getCurrentPosition(p => {
    OIL.near = { lat: p.coords.latitude, lng: p.coords.longitude, name: "내 위치", me: true, r: +(document.getElementById("oilR") || {}).value || 3000 };
    OIL.area = "near"; oilChips(); oilRender();
  }, e => {
    const w = box.querySelector(".oil-wait"); if (w) w.outerHTML = `<p class="error">${e.code === 1 ? "위치 권한이 꺼져 있어요. 주소창 왼쪽 자물쇠(🔒) → 위치 → 허용으로 바꿔 주세요." : "현재 위치를 가져오지 못했어요."} 아래 칸에 장소를 입력해도 돼요.</p>`;
  }, { enableHighAccuracy: true, timeout: 15000, maximumAge: 30000 });
}
async function oilByPlace() {
  const q = document.getElementById("oilQ").value.trim(); if (!q) return;
  let hit = null; try { hit = (await vwSearch(q, { lat: 35.1595, lng: 126.8526 }))[0]; } catch {}
  if (!hit) { const b = document.getElementById("oilBox"); b.insertAdjacentHTML("afterbegin", `<p class="error">「${esc(q)}」을(를) 찾지 못했어요.</p>`); return; }
  OIL.near = { lat: hit.lat, lng: hit.lng, name: hit.name, r: +(document.getElementById("oilR") || {}).value || 3000 };
  OIL.area = "near"; oilChips(); oilRender();
}
function oilChips() {
  const c = document.getElementById("oilCard"); if (!c) return;
  c.querySelectorAll("[data-op]").forEach(b => b.classList.toggle("on", b.dataset.op === OIL.prod));
  c.querySelectorAll("[data-oa]").forEach(b => b.classList.toggle("on", b.dataset.oa === OIL.area));
}
(() => {
  const st = document.createElement("style");
  st.textContent = `
  #oilCard .oil-chips{display:flex;gap:6px;flex-wrap:wrap;margin:6px 0;}
  #oilCard .oil-chips button{border:1px solid var(--border);background:transparent;border-radius:18px;padding:6px 12px;font-size:13.5px;font-weight:700;cursor:pointer;color:inherit;font-family:inherit;}
  #oilCard .oil-chips button.on{background:#1b64da;border-color:#1b64da;color:#fff;}
  .oil-avg{display:flex;gap:8px;flex-wrap:wrap;margin:8px 0;}
  .oil-avg>div{flex:1;min-width:110px;background:var(--card-2,#f5f7fb);border-radius:10px;padding:8px 10px;font-size:13px;}
  .oil-avg span:first-child{display:block;color:#6b7684;font-size:12px;}
  .oil-avg b{font-size:16px;}
  .dn{color:#1b64da;} .up{color:#e03131;}
  .oil-tt{font-weight:800;font-size:15px;margin:10px 0 4px;}
  .oil-list{list-style:none;margin:0;padding:0;}
  .oil-list li{display:flex;gap:10px;align-items:center;padding:10px 4px;border-bottom:1px solid var(--border);cursor:pointer;}
  .oil-list li:hover{background:rgba(27,100,218,.05);}
  .oil-rk{width:24px;height:24px;border-radius:50%;background:#e9ecef;color:#495057;font-weight:800;font-size:12px;display:flex;align-items:center;justify-content:center;flex-shrink:0;}
  .oil-rk.top{background:#2f9e44;color:#fff;}
  .oil-mid{flex:1;min-width:0;} .oil-nm{font-weight:800;font-size:14.5px;display:flex;align-items:center;gap:5px;}
  .oil-sub{font-size:12px;color:#6b7684;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
  .oil-dot{width:9px;height:9px;border-radius:50%;display:inline-block;flex-shrink:0;}
  .oil-bd{display:inline-block;font-size:10.5px;border:1px solid #ced4da;border-radius:6px;padding:0 5px;margin:2px 3px 0 0;color:#495057;}
  .oil-pr{text-align:right;flex-shrink:0;} .oil-pr b{font-size:18px;} .oil-pr small{font-size:12px;margin-left:1px;} .oil-pr div{font-size:11px;}
  .oil-pill{display:inline-flex;align-items:center;gap:4px;transform:translate(-50%,-100%);background:#fff;border:1.5px solid #343a40;border-radius:12px;padding:2px 7px 2px 5px;font-size:12px;font-weight:800;white-space:nowrap;box-shadow:0 1px 4px rgba(0,0,0,.3);color:#212529;position:relative;}
  .oil-pill:after{content:"";position:absolute;left:50%;bottom:-6px;margin-left:-5px;border:5px solid transparent;border-top-color:#343a40;border-bottom:0;}
  .oil-pill i{width:8px;height:8px;border-radius:50%;display:inline-block;}
  .oil-pill.cheap{background:#2f9e44;border-color:#2f9e44;color:#fff;} .oil-pill.cheap:after{border-top-color:#2f9e44;}
  .oil-pop{min-width:220px;} .oil-pop-h{display:flex;align-items:center;gap:6px;font-size:14.5px;}
  .oil-tb{width:100%;border-collapse:collapse;margin:4px 0;font-size:13px;} .oil-tb td{padding:3px 2px;border-bottom:1px solid #f1f3f5;} .oil-tb td:nth-child(2),.oil-tb td:nth-child(3){text-align:right;}
  .oil-tb tr.on td{background:#e7f5ff;}
  .oil-pop-b{display:flex;gap:6px;margin-top:6px;} .oil-pop-b .btn{flex:1;padding:6px;font-size:13px;text-align:center;text-decoration:none;}
  .oil-toast{position:absolute;left:50%;top:10px;transform:translateX(-50%);z-index:1000;background:rgba(33,37,41,.88);color:#fff;font-size:12.5px;padding:6px 12px;border-radius:16px;pointer-events:none;transition:opacity .3s;white-space:nowrap;}
  `;
  document.head.appendChild(st);
  // 「⛽ 주유소」 화면 맨 위에 최저가 카드
  const sec = document.getElementById("tab-gas");
  if (sec && !document.getElementById("oilCard")) {
    const card = document.createElement("div");
    card.className = "card"; card.id = "oilCard";
    card.innerHTML = `<h2 style="margin-top:0;font-size:18px;">⛽ 주유소 최저가 <span class="muted" style="font-size:12px;font-weight:600;">오피넷(한국석유공사)</span></h2>
      <div class="oil-chips">${Object.entries(OIL_PROD).map(([k, v]) => `<button type="button" data-op="${k}">${v}</button>`).join("")}</div>
      <div class="oil-chips"><button type="button" data-oa="all">광주 전체</button>${Object.entries(OIL_GU).map(([k, v]) => `<button type="button" data-oa="${k}">${v}</button>`).join("")}<button type="button" data-oa="near">📍 내 주변</button></div>
      <div class="row" style="gap:6px;flex-wrap:wrap;margin-top:4px;">
        <input id="oilQ" class="grow" placeholder="장소 주변 싼 곳 (예: 상무지구, 광주송정역)" style="min-width:170px;" />
        <select id="oilR"><option value="1000">1km</option><option value="2000">2km</option><option value="3000" selected>3km</option><option value="5000">5km</option></select>
        <button class="btn secondary" type="button" id="oilGo">검색</button>
      </div>
      <div id="oilBox" style="margin-top:6px;"></div>
      <div id="oilMap" style="height:380px;border-radius:10px;border:1px solid var(--border);margin-top:10px;z-index:0;"></div>`;
    sec.prepend(card);
    card.querySelectorAll("[data-op]").forEach(b => b.onclick = () => { OIL.prod = b.dataset.op; oilChips(); oilRender(); oilLayerRefreshAll(); });
    card.querySelectorAll("[data-oa]").forEach(b => b.onclick = () => {
      if (b.dataset.oa === "near") { if (OIL.near) { OIL.area = "near"; oilChips(); oilRender(); } else oilNearMe(); return; }
      OIL.area = b.dataset.oa; oilChips(); oilRender();
    });
    card.querySelector("#oilGo").onclick = oilByPlace;
    card.querySelector("#oilQ").addEventListener("keydown", e => { if (e.key === "Enter") oilByPlace(); });
    card.querySelector("#oilR").onchange = e => { if (OIL.near) { OIL.near.r = +e.target.value; if (OIL.area === "near") oilRender(); } };
    oilChips();
    const open = () => { oilLoad().then(() => oilRender()); };
    document.querySelectorAll('.tab-btn[data-tab="tab-gas"]').forEach(b => { b.textContent = "⛽ 주유소 최저가"; b.addEventListener("click", open); });
    if (!sec.classList.contains("hidden")) open();
  }
  // 지도·길찾기 메뉴에 다시 넣기
  try {
    const g = MAIN_NAV.find(x => x.k === "map");
    if (g && !g.subs.some(s => s[0] === "tab-gas")) g.subs.push(["tab-gas", "⛽ 주유소 최저가"]);
    const act = document.querySelector(".tab-btn.active"), sub = document.getElementById("subNav");
    if (g && sub && act && g.subs.some(s => s[0] === act.dataset.tab))
      sub.innerHTML = g.subs.map(([id, label]) => `<button type="button" class="sn${id === act.dataset.tab ? " on" : ""}" data-tab="${id}">${label}</button>`).join("");
  } catch {}
})();

// 🗺 모든 지도: 왼쪽 도구 「유가」 → 보이는 지역 주유소 가격표
function oilLayerRefreshAll() { (window.__gjMaps || []).forEach(m => { try { if (m.__oil && m.__oil.on) m.__oil.refresh(); } catch {} }); }
function oilAttach(m) {
  if (!m || m.__oil) return;
  const c = m.getContainer(); if (!c || c.id === "oilMap") return;
  const bar = c.querySelector(".mt-bar"); if (!bar) return;
  const S = m.__oil = { on: false, layer: L.layerGroup(), box: null, tt: null };
  const b = document.createElement("button");
  b.type = "button"; b.className = "mt-btn mt-oil"; b.title = "주유소 가격 보기/끄기 (오피넷)";
  b.innerHTML = `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20V5a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v15M3 20h12M7 8h4"/><path d="M14 10h2a2 2 0 0 1 2 2v4a1.5 1.5 0 0 0 3 0V8l-3-3"/></svg><span>유가</span>`;
  const cc = bar.querySelector(".mt-cctv");
  if (cc && cc.nextSibling) bar.insertBefore(b, cc.nextSibling); else bar.appendChild(b);
  const toast = t => {
    if (!S.box) { S.box = document.createElement("div"); S.box.className = "oil-toast"; c.appendChild(S.box); }
    S.box.textContent = t; S.box.style.opacity = 1; clearTimeout(S.tt); S.tt = setTimeout(() => { if (S.box) S.box.style.opacity = 0; }, 3500);
  };
  S.refresh = async () => {
    if (!S.on) return;
    await oilLoad();
    if (!S.on) return;
    S.layer.clearLayers();
    if (!OIL.data) { toast("⛽ 주유소 가격을 불러오지 못했어요"); return; }
    const z = m.getZoom(), bb = m.getBounds().pad(0.1), prod = OIL.prod;
    if (z < 11) { toast("⛽ 지도를 조금 더 확대하면 주유소 가격이 보여요"); return; }
    const vis = [...OIL.byId.values()].filter(s => s.pr[prod] && bb.contains([s.lat, s.lng])).sort((a, b2) => a.pr[prod] - b2.pr[prod]);
    const show = vis.slice(0, z >= 15 ? 120 : z >= 13 ? 60 : 30);
    const min = show.length ? show[0].pr[prod] : 0;
    show.forEach((s, i) => L.marker([s.lat, s.lng], { icon: oilPill(s, s.pr[prod] === min || i < 3), zIndexOffset: 900 - i }).bindPopup(() => oilPopupHtml(s), { maxWidth: 300 }).addTo(S.layer));
    toast(vis.length ? `⛽ ${OIL_PROD[prod]} · 이 지역 최저 ${min.toLocaleString()}원 · ${vis.length}곳 (초록 = 가장 싼 곳)` : "⛽ 이 지역에는 주유소 가격 자료가 없어요");
  };
  let mt = null; const onMove = () => { clearTimeout(mt); mt = setTimeout(S.refresh, 400); };
  L.DomEvent.on(b, "click", e => {
    L.DomEvent.stop(e);
    S.on = !S.on; b.classList.toggle("on", S.on);
    if (S.on) { S.layer.addTo(m); m.on("moveend", onMove); toast("⛽ 주유소 가격 불러오는 중…"); S.refresh(); }
    else { m.off("moveend", onMove); S.layer.clearLayers(); m.removeLayer(S.layer); if (S.box) S.box.style.opacity = 0; }
  });
}
(() => {
  const ab = addBaseLayers;
  addBaseLayers = function (m) { const out = ab.apply(this, arguments); setTimeout(() => { try { oilAttach(m); } catch {} }, 30); return out; };
  const sweep = () => (window.__gjMaps || []).forEach(m => { try { oilAttach(m); } catch {} });
  sweep(); setTimeout(sweep, 2500);
})();

// 🔎 지도 검색: 길찾기처럼 「출발지」·「도착지」 칸 + 🎯 지도에서 찍기
//  - 칸에 장소·주소를 쓰면 추천 목록이 뜨고, 고르면 바로 지정
//  - 🎯 찍기를 누르고 지도를 한 번 누르면 그 자리가 출발지(도착지)가 돼요 (주소 자동 표시)
//  - 고른 곳은 지도 검색 지도에도 초록(출발)·빨강(도착) 깃발로 표시
const SRB = { pick: null, until: 0, mk: { start: null, end: null }, t: null, seq: 0 };
function srbMap() { return window.srchState && window.srchState.map; }
function srbFlag(w) {
  const c = w === "start" ? "#16a34a" : "#dc2626", t = w === "start" ? "출발" : "도착";
  return L.divIcon({ className: "", iconSize: [44, 50], iconAnchor: [22, 48],
    html: `<div class="srb-flag" style="background:${c}">${t}</div><div class="srb-flag-t" style="border-top-color:${c}"></div>` });
}
function srbMarks() {
  const m = srbMap(); if (!m) return;
  ["start", "end"].forEach(w => {
    const p = planState[w];
    if (SRB.mk[w]) { m.removeLayer(SRB.mk[w]); SRB.mk[w] = null; }
    if (p && p.lat) SRB.mk[w] = L.marker([p.lat, p.lng], { icon: srbFlag(w), zIndexOffset: 2000, interactive: false }).addTo(m);
  });
}
function srbSet(w, lat, lng, name) {
  planEnsureMap();
  planSetPoint(w, { lat: +lat, lng: +lng }, name || "지도에서 고른 곳");
  srchRouteBar();
  const m = srbMap();
  if (m) {
    const o = planState[w === "start" ? "end" : "start"];
    if (o && o.lat) m.fitBounds([[+lat, +lng], [o.lat, o.lng]], { padding: [60, 60], maxZoom: 16 });
    else m.setView([+lat, +lng], Math.max(m.getZoom(), 15));
  }
}
function srbPickStart(w) {
  const m = srbMap(); if (!m) return;
  SRB.pick = w;
  const c = m.getContainer();
  c.classList.add("srb-picking");
  let tip = c.querySelector(".srb-pick-tip");
  if (!tip) { tip = document.createElement("div"); tip.className = "srb-pick-tip"; c.appendChild(tip); }
  tip.innerHTML = `🎯 지도에서 <b>${w === "start" ? "출발지" : "도착지"}</b>를 눌러 주세요 <button type="button">취소</button>`;
  tip.style.display = "flex";
  tip.querySelector("button").onclick = e => { e.stopPropagation(); srbPickEnd(); };
  m.closePopup();
  srchRouteBar();
  c.scrollIntoView({ behavior: "smooth", block: "center" });
}
function srbPickEnd() {
  const m = srbMap();
  SRB.pick = null;
  if (m) { const c = m.getContainer(); c.classList.remove("srb-picking"); const tip = c.querySelector(".srb-pick-tip"); if (tip) tip.style.display = "none"; }
  srchRouteBar();
}
async function srbPickAt(ll) {
  const w = SRB.pick; if (!w) return;
  SRB.until = Date.now() + 1500;
  srbPickEnd();
  srbSet(w, ll.lat, ll.lng, "지도에서 고른 곳 (주소 찾는 중…)");
  let name = "지도에서 고른 곳";
  try {
    const ar = await vwAddrJsonp(ll.lat, ll.lng);
    const res = (ar && ar.status === "OK" && ar.result) || [];
    const road = (res.find(r => r.type === "road") || {}).text || "", parcel = (res.find(r => r.type === "parcel") || {}).text || "";
    const a = (road || parcel).replace(/^전남광주통합특별시\s*|^광주광역시\s*/, "").trim();
    if (a) name = a;
  } catch {}
  const p = planState[w];
  if (p && Math.abs(p.lat - ll.lat) < 1e-7 && Math.abs(p.lng - ll.lng) < 1e-7) planSetPoint(w, { lat: ll.lat, lng: ll.lng }, name);
  srchRouteBar();
}
// 찍기 중에는 지도를 눌러도 「이 자리」 창이 뜨지 않게
(() => {
  const t0 = mapTapInfo;
  mapTapInfo = function (m, ll) {
    if (m && m === srbMap() && (SRB.pick || Date.now() < SRB.until)) { if (SRB.pick) srbPickAt(ll); return; }
    return t0.apply(this, arguments);
  };
})();
function srchRouteBar() {
  const sec = document.getElementById("tab-msearch");
  const mapEl = document.getElementById("srchMap");
  if (!sec || !mapEl) return;
  let bar = document.getElementById("srchRoute");
  if (!bar) {
    bar = document.createElement("div");
    bar.id = "srchRoute";
    mapEl.parentElement.insertBefore(bar, mapEl);
    bar.addEventListener("click", e => {
      const it = e.target.closest("[data-dd]");
      if (it) { const w = it.closest("[data-w]").dataset.w, x = SRB.dd && SRB.dd[+it.dataset.dd]; if (x) srbSet(w, x.lat, x.lng, x.name); return; }
      const b = e.target.closest("[data-sr]");
      if (!b) return;
      const k = b.dataset.sr;
      if (k === "go") { srbPickEnd(); srchGoPlan(); return; }
      if (k === "swap") { if (typeof planSwap === "function") planSwap(); srchRouteBar(); return; }
      if (k === "ps" || k === "pe") { const w = k === "ps" ? "start" : "end"; if (SRB.pick === w) srbPickEnd(); else srbPickStart(w); return; }
      if (k === "me") {
        if (!navigator.geolocation) return;
        b.textContent = "찾는 중…";
        navigator.geolocation.getCurrentPosition(p => srbSet("start", p.coords.latitude, p.coords.longitude, "내 위치"),
          () => { b.textContent = "위치 권한 필요"; }, { enableHighAccuracy: true, timeout: 12000, maximumAge: 30000 });
        return;
      }
      if (k === "xs" || k === "xe") {
        const w = k === "xs" ? "start" : "end", mk = w === "start" ? "mStart" : "mEnd";
        planState[w] = null;
        const inp = document.getElementById(w === "start" ? "planStartText" : "planEndText"); if (inp) inp.value = "";
        if (planState[mk] && planState.map) { planState.map.removeLayer(planState[mk]); planState[mk] = null; }
        srchRouteBar();
      }
    });
    bar.addEventListener("input", e => {
      const inp = e.target.closest("input[data-q]"); if (!inp) return;
      const w = inp.dataset.q, q = inp.value.trim(), dd = bar.querySelector(`[data-w="${w}"] .srb-dd`);
      clearTimeout(SRB.t);
      if (q.length < 2) { dd.innerHTML = ""; dd.style.display = "none"; return; }
      const my = ++SRB.seq;
      SRB.t = setTimeout(async () => {
        const m = srbMap(), c = m ? m.getCenter() : { lat: 35.1595, lng: 126.8526 };
        let list = [];
        try { list = (await vwSearch(q, { lat: c.lat, lng: c.lng })).slice(0, 7); } catch {}
        if (my !== SRB.seq) return;
        SRB.dd = list;
        dd.innerHTML = list.length ? list.map((x, i) => `<button type="button" data-dd="${i}"><b>📍 ${esc(x.name)}</b><small>${esc((x.addr && x.addr !== x.name ? x.addr : (x.cat || "").split(" > ").slice(-1)[0]) || "")}</small></button>`).join("")
          : `<div class="srb-none">「${esc(q)}」 찾는 결과가 없어요. 🎯 찍기로 지도에서 골라 보세요.</div>`;
        dd.style.display = "block";
      }, 280);
    });
    bar.addEventListener("keydown", e => {
      const inp = e.target.closest("input[data-q]"); if (!inp || e.key !== "Enter") return;
      e.preventDefault();
      setTimeout(() => { const f = bar.querySelector(`[data-w="${inp.dataset.q}"] [data-dd="0"]`); if (f) f.click(); }, 400);
    });
    document.addEventListener("click", e => { if (!e.target.closest("#srchRoute")) bar.querySelectorAll(".srb-dd").forEach(d => d.style.display = "none"); });
  }
  const row = w => {
    const p = planState[w], on = SRB.pick === w, S = w === "start";
    return `<div class="srb-r" data-w="${w}"><span class="srb-dot ${S ? "s" : "e"}"></span><span class="srb-l">${S ? "출발" : "도착"}</span>
      <div class="srb-in"><input data-q="${w}" type="search" autocomplete="off" placeholder="${S ? "출발지" : "도착지"} 검색 (장소·주소)" value="${p ? esc(p.name || "") : ""}" /><div class="srb-dd"></div></div>
      ${p ? `<button type="button" class="srb-x" data-sr="${S ? "xs" : "xe"}" title="지우기">✕</button>` : ""}
      <button type="button" class="srb-pk${on ? " on" : ""}" data-sr="${S ? "ps" : "pe"}" title="지도에서 찍기">🎯 ${on ? "찍는 중" : "찍기"}</button>
      ${S && !p ? `<button type="button" class="srb-me" data-sr="me">📍 내 위치</button>` : ""}</div>`;
  };
  const s = planState.start, en = planState.end;
  bar.innerHTML = row("start") + row("end") +
    `<div class="srb-btns"><button type="button" class="srb-sw" data-sr="swap" title="출발·도착 바꾸기">⇅</button>
     <button type="button" class="srb-go" data-sr="go" ${s && en ? "" : "disabled"}>🧭 ${s && en ? "길찾기 (경로 보기)" : "출발지·도착지를 고르면 길찾기"}</button></div>
     <div class="srb-hint">칸에 장소를 쓰거나, 🎯 찍기를 누른 뒤 지도를 누르세요. 지도의 가게·장소를 눌러 「출발」·「도착」을 골라도 돼요.</div>`;
  srbMarks();
}
(() => {
  const st = document.createElement("style");
  st.textContent = `
  #srchRoute .srb-r{flex-wrap:nowrap;}
  .srb-in{flex:1;min-width:0;position:relative;}
  .srb-in input{width:100%;min-height:38px;border:1px solid #e5e8eb;border-radius:10px;padding:0 10px;font-size:14.5px;font-weight:700;color:#191f28;background:#f9fafb;font-family:inherit;box-sizing:border-box;}
  .srb-in input:focus{outline:none;border-color:var(--primary,#2068e3);background:#fff;}
  .srb-dd{display:none;position:absolute;left:0;right:0;top:calc(100% + 4px);z-index:1500;background:#fff;border:1px solid #e5e8eb;border-radius:12px;box-shadow:0 6px 20px rgba(0,0,0,.16);max-height:300px;overflow-y:auto;}
  .srb-dd button{display:block;width:100%;text-align:left;border:none;background:#fff;padding:9px 12px;border-bottom:1px solid #f2f4f6;cursor:pointer;font-family:inherit;}
  .srb-dd button:hover{background:#f2f8ff;} .srb-dd b{display:block;font-size:14px;color:#191f28;} .srb-dd small{display:block;font-size:12px;color:#6b7684;margin-top:1px;}
  .srb-none{padding:10px 12px;font-size:13px;color:#6b7684;}
  .srb-pk{flex:0 0 auto;min-height:36px;border:none;border-radius:10px;background:#fff4e6;color:#d9480f;font-size:12.5px;font-weight:800;padding:0 9px;cursor:pointer;font-family:inherit;white-space:nowrap;}
  .srb-pk.on{background:#d9480f;color:#fff;}
  .srb-hint{font-size:11.5px;color:#6b7684;margin-top:6px;}
  .srb-picking, .srb-picking .leaflet-interactive{cursor:crosshair !important;}
  .srb-pick-tip{display:none;position:absolute;left:50%;top:10px;transform:translateX(-50%);z-index:1200;align-items:center;gap:8px;background:#d9480f;color:#fff;font-size:13.5px;font-weight:700;padding:7px 8px 7px 14px;border-radius:20px;box-shadow:0 2px 10px rgba(0,0,0,.3);white-space:nowrap;}
  .srb-pick-tip button{border:none;background:rgba(255,255,255,.25);color:#fff;border-radius:14px;padding:4px 10px;font-weight:800;cursor:pointer;font-family:inherit;}
  .srb-flag{color:#fff;font-size:12px;font-weight:800;border-radius:10px;padding:4px 0;text-align:center;width:44px;box-shadow:0 2px 6px rgba(0,0,0,.35);}
  .srb-flag-t{width:0;height:0;margin:0 auto;border:7px solid transparent;border-bottom:0;}
  @media (max-width:420px){ .srb-l{display:none;} .srb-pk{padding:0 7px;} .srb-me{padding:0 7px;font-size:12px;} }
  `;
  document.head.appendChild(st);
  // 지도 검색 지도가 만들어지면 표시 다시 그리기
  setTimeout(() => { if (document.querySelector('.tab-btn.active[data-tab="tab-msearch"]')) srchRouteBar(); }, 300);
  // 길찾기 화면에서 바뀐 출발·도착도 따라가기
  const ps0 = planSetPoint;
  planSetPoint = function () { const r = ps0.apply(this, arguments); try { if (document.getElementById("srchRoute")) setTimeout(srchRouteBar, 0); } catch {} return r; };
})();

// ⛽ 길찾기 관련 지도(길찾기 · 지도 검색 · 지도·내 위치)는 주유소 가격표를 처음부터 켜 둬요
//  - 지도 왼쪽 「유가」로 끄면 그 지도는 다음에도 꺼진 채로 기억해요
(() => {
  const AUTO = ["planMap", "srchMap", "map"];
  const offKey = id => "gjbis_oil_off_" + id;
  const isOff = id => { try { return localStorage.getItem(offKey(id)) === "1"; } catch { return false; } };
  document.addEventListener("click", e => {
    const b = e.target.closest && e.target.closest(".mt-oil");
    if (!b || !e.isTrusted) return;
    const c = b.closest(".leaflet-container"); if (!c || !AUTO.includes(c.id)) return;
    setTimeout(() => { try { localStorage.setItem(offKey(c.id), b.classList.contains("on") ? "0" : "1"); } catch {} }, 0);
  }, true);
  const auto = m => {
    try {
      const c = m && m.getContainer(); if (!c || !AUTO.includes(c.id) || m.__oilAuto) return;
      if (!m.__oil) return;
      m.__oilAuto = true;
      if (isOff(c.id) || m.__oil.on) return;
      const b = c.querySelector(".mt-oil"); if (b) b.click();
    } catch {}
  };
  const ab = addBaseLayers;
  addBaseLayers = function (m) { const out = ab.apply(this, arguments); setTimeout(() => auto(m), 300); setTimeout(() => auto(m), 1500); return out; };
  const sweep = () => (window.__gjMaps || []).forEach(auto);
  setTimeout(sweep, 3000); setTimeout(sweep, 6000);
})();

// ⛽ 최저가 주유소 쉽게 찾기
//  - 맨 위 큰 메뉴에 「⛽ 주유소」 추가 (한 번에 최저가 화면으로)
//  - 첫 화면(버스 검색) 위에 「오늘 광주 휘발유 최저가 ○원」 띠 → 누르면 최저가 화면
//  - 최저가 화면 맨 위에 「🏆 가장 싼 곳」 큰 카드 + 50L 넣으면 평균보다 얼마 아끼는지 + 바로 길찾기
//  - 「📍 내 주변 최저가」 큰 버튼 (누르면 내 위치 3km 안 가장 싼 곳)
//  - 유가 가격표가 켜진 지도 아래쪽에 「⛽ 이 지역 최저가 ○원 ›」 단추 → 누르면 그 주유소로 이동
function oilCheapest(list, prod) { return list.filter(s => s.pr[prod]).sort((a, b) => a.pr[prod] - b.pr[prod])[0] || null; }
function oilSave50(s, prod, area) {
  const avg = oilAvgOf(prod, area || oilGuOf(s));
  return avg ? Math.round((avg - s.pr[prod]) * 50) : 0;
}
function oilHeroHtml() {
  if (!OIL.data) return "";
  const prod = OIL.prod, list = oilList();
  if (!list.length) return "";
  const top = list[0].s, d = list[0].d, [bn, bc] = oilBrand(top.b);
  const area = OIL_GU[OIL.area] ? OIL.area : "", save = oilSave50(top, prod, area);
  const where = OIL.area === "near" ? `${esc(OIL.near ? OIL.near.name : "내 주변")} 근처` : OIL.area === "all" ? "광주 전체" : OIL_GU[OIL.area];
  return `<div class="oil-hero">
    <div class="oil-hero-l"><div class="oil-hero-k">🏆 ${where}에서 가장 싼 ${OIL_PROD[prod]}</div>
      <div class="oil-hero-n"><span class="oil-dot" style="background:${bc}"></span>${esc(top.n)}</div>
      <div class="oil-hero-s">${esc(bn)}${d != null ? ` · ${d < 1000 ? Math.round(d) + "m" : (d / 1000).toFixed(1) + "km"}` : ""}${top.a ? " · " + esc(top.a.replace(/^(전남광주통합특별시|전남광주|광주광역시)\s*/, "")) : ""}</div>
      ${save > 0 ? `<div class="oil-hero-save">50L 넣으면 평균보다 약 <b>${save.toLocaleString()}원</b> 아껴요</div>` : ""}</div>
    <div class="oil-hero-r"><div class="oil-hero-p">${top.pr[prod].toLocaleString()}<small>원</small></div>
      <button type="button" class="oil-hero-go" onclick="oilRoute('${top.id}')">🧭 길찾기</button>
      <button type="button" class="oil-hero-map" onclick="oilFocus('${top.id}')">🗺 지도</button></div></div>`;
}
// 최저가 화면: 결과 위에 큰 카드
(() => {
  const r0 = oilRender;
  oilRender = function () {
    const out = r0.apply(this, arguments);
    const box = document.getElementById("oilBox");
    if (box && OIL.data) {
      const avg = box.querySelector(".oil-avg");
      const h = oilHeroHtml();
      if (h && avg) avg.insertAdjacentHTML("afterend", h);
    }
    return out;
  };
  const card = document.getElementById("oilCard");
  if (card && !card.querySelector(".oil-nearbig")) {
    const chips = card.querySelectorAll(".oil-chips")[1];
    const btn = document.createElement("button");
    btn.type = "button"; btn.className = "oil-nearbig"; btn.innerHTML = "📍 내 주변 최저가 찾기 <small>(내 위치 3km 안)</small>";
    btn.onclick = () => { const r = document.getElementById("oilR"); if (r) r.value = r.value || "3000"; oilLoad().then(() => oilNearMe()); };
    if (chips) chips.after(btn);
  }
})();
// 맨 위 큰 메뉴에 「⛽ 주유소」
(() => {
  try {
    const mapG = MAIN_NAV.find(x => x.k === "map");
    if (mapG) mapG.subs = mapG.subs.filter(s => s[0] !== "tab-gas");
    if (!MAIN_NAV.some(x => x.k === "oil")) MAIN_NAV.splice(Math.max(1, MAIN_NAV.findIndex(x => x.k === "map") + 1), 0, { k: "oil", ic: "⛽", t: "주유소", d: "최저가·내 주변 싼 곳", subs: [["tab-gas", "⛽ 주유소 최저가"]] });
    const nav = document.getElementById("mainNav");
    if (nav && !nav.querySelector('[data-g="oil"]')) {
      const b = document.createElement("button");
      b.type = "button"; b.className = "mn"; b.dataset.g = "oil";
      b.innerHTML = `<span class="i">⛽</span><span class="t">주유소</span><span class="d">최저가·내 주변 싼 곳</span>`;
      const after = nav.querySelector('[data-g="map"]');
      if (after) after.after(b); else nav.appendChild(b);
      const paintOil = on => {
        if (on) {
          nav.querySelectorAll(".mn").forEach(x => x.classList.toggle("on", x === b));
          const sub = document.getElementById("subNav"); if (sub) sub.innerHTML = "";
        } else b.classList.remove("on");
      };
      document.querySelectorAll(".tab-btn[data-tab]").forEach(t => t.addEventListener("click", () => setTimeout(() => paintOil(t.dataset.tab === "tab-gas"), 0)));
      if (document.querySelector('.tab-btn.active[data-tab="tab-gas"]')) paintOil(true);
    }
  } catch {}
})();
// 첫 화면 띠: 오늘 최저가
function oilBannerRender() {
  const easy = document.getElementById("tab-easy"); if (!easy) return;
  let bn = document.getElementById("oilBanner");
  if (!bn) {
    bn = document.createElement("button");
    bn.type = "button"; bn.id = "oilBanner";
    bn.onclick = () => { OIL.area = "all"; OIL.prod = "B027"; const t = document.querySelector('.tab-btn[data-tab="tab-gas"]'); if (t) t.click(); try { oilChips(); oilRender(); } catch {} };
    easy.prepend(bn);
  }
  oilLoad().then(() => {
    if (!OIL.data) { bn.style.display = "none"; return; }
    const all = [...OIL.byId.values()], g = oilCheapest(all.filter(s => oilGuOf(s)), "B027"), d = oilCheapest(all.filter(s => oilGuOf(s)), "D047");
    if (!g) { bn.style.display = "none"; return; }
    bn.style.display = "";
    bn.innerHTML = `<span class="ob-i">⛽</span><span class="ob-t"><b>오늘 광주 최저가</b> 휘발유 <em>${g.pr.B027.toLocaleString()}원</em>${d ? ` · 경유 <em>${d.pr.D047.toLocaleString()}원</em>` : ""}<small>${esc(g.n)} 등 · 기준 ${oilTime()}</small></span><span class="ob-a">›</span>`;
  });
}
// 지도 아래 「이 지역 최저가」 단추
function oilChipUpdate(m) {
  const S = m.__oil; if (!S) return;
  const c = m.getContainer();
  let chip = c.querySelector(".oil-best");
  if (!S.on || !OIL.data || m.getZoom() < 11) { if (chip) chip.style.display = "none"; return; }
  const bb = m.getBounds(), prod = OIL.prod;
  const best = oilCheapest([...OIL.byId.values()].filter(s => bb.contains([s.lat, s.lng])), prod);
  if (!best) { if (chip) chip.style.display = "none"; return; }
  if (!chip) {
    chip = document.createElement("button"); chip.type = "button"; chip.className = "oil-best";
    L.DomEvent.disableClickPropagation(chip);
    c.appendChild(chip);
  }
  chip.style.display = "";
  chip.innerHTML = `⛽ 이 지역 ${OIL_PROD[prod]} 최저가 <b>${best.pr[prod].toLocaleString()}원</b> · ${esc(best.n.length > 12 ? best.n.slice(0, 12) + "…" : best.n)} ›`;
  chip.onclick = e => {
    e.stopPropagation();
    m.setView([best.lat, best.lng], Math.max(m.getZoom(), 16));
    setTimeout(() => L.popup({ maxWidth: 300, offset: [0, -22] }).setLatLng([best.lat, best.lng]).setContent(oilPopupHtml(best)).openOn(m), 350);
  };
}
(() => {
  const wrap = m => {
    const S = m && m.__oil; if (!S || S.__chipWrap || !S.refresh) return;
    S.__chipWrap = true;
    const r0 = S.refresh;
    S.refresh = async function () { const out = await r0.apply(this, arguments); try { oilChipUpdate(m); } catch {} return out; };
    m.getContainer().addEventListener("click", e => { if (e.target.closest(".mt-oil")) setTimeout(() => oilChipUpdate(m), 50); }, false);
  };
  const ab = addBaseLayers;
  addBaseLayers = function (m) { const out = ab.apply(this, arguments); setTimeout(() => wrap(m), 100); return out; };
  const sweep = () => (window.__gjMaps || []).forEach(m => { wrap(m); try { if (m.__oil && m.__oil.on) oilChipUpdate(m); } catch {} });
  sweep(); setTimeout(sweep, 2500); setTimeout(sweep, 7000);
  const st = document.createElement("style");
  st.textContent = `
  #mainNav{grid-template-columns:repeat(6,1fr) !important;}
  @media (max-width:560px){ #mainNav{grid-template-columns:repeat(6,1fr) !important;gap:4px !important;} #mainNav .mn{padding:9px 1px 7px !important;} #mainNav .mn .t{font-size:10.5px !important;} #mainNav .mn .i{font-size:20px !important;} }
  .oil-hero{display:flex;gap:10px;align-items:stretch;background:linear-gradient(135deg,#ebfbee,#d3f9d8);border:1.5px solid #8ce99a;border-radius:16px;padding:12px 14px;margin:8px 0;}
  .oil-hero-l{flex:1;min-width:0;} .oil-hero-k{font-size:12.5px;font-weight:800;color:#2b8a3e;}
  .oil-hero-n{font-size:17px;font-weight:900;color:#191f28;display:flex;align-items:center;gap:6px;margin-top:2px;overflow-wrap:anywhere;}
  .oil-hero-s{font-size:12px;color:#495057;margin-top:2px;} .oil-hero-save{font-size:12.5px;color:#2b8a3e;margin-top:4px;} .oil-hero-save b{font-weight:900;}
  .oil-hero-r{flex:0 0 auto;display:flex;flex-direction:column;align-items:stretch;gap:5px;text-align:right;}
  .oil-hero-p{font-size:26px;font-weight:900;color:#2b8a3e;line-height:1.1;} .oil-hero-p small{font-size:14px;}
  .oil-hero-r button{border:none;border-radius:10px;padding:7px 10px;font-size:13px;font-weight:800;cursor:pointer;font-family:inherit;}
  .oil-hero-go{background:#2f9e44;color:#fff;} .oil-hero-map{background:#fff;color:#2b8a3e;}
  .oil-nearbig{display:block;width:100%;min-height:48px;border:none;border-radius:12px;background:#1b64da;color:#fff;font-size:15.5px;font-weight:800;cursor:pointer;font-family:inherit;margin:4px 0 6px;}
  .oil-nearbig small{font-size:12px;font-weight:600;opacity:.85;}
  #oilBanner{display:flex;align-items:center;gap:10px;width:100%;text-align:left;border:1.5px solid #8ce99a;background:linear-gradient(135deg,#ebfbee,#d3f9d8);border-radius:14px;padding:10px 12px;margin:0 0 10px;cursor:pointer;font-family:inherit;color:#191f28;}
  #oilBanner .ob-i{font-size:24px;} #oilBanner .ob-t{flex:1;min-width:0;font-size:14px;} #oilBanner em{font-style:normal;font-weight:900;color:#2b8a3e;font-size:15.5px;}
  #oilBanner small{display:block;font-size:11.5px;color:#495057;margin-top:1px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;} #oilBanner .ob-a{font-size:22px;color:#2b8a3e;font-weight:800;}
  .oil-best{position:absolute;left:50%;bottom:26px;transform:translateX(-50%);z-index:1000;border:none;border-radius:20px;background:#2f9e44;color:#fff;font-size:13px;font-weight:700;padding:8px 14px;box-shadow:0 2px 10px rgba(0,0,0,.3);cursor:pointer;font-family:inherit;white-space:nowrap;max-width:calc(100% - 120px);overflow:hidden;text-overflow:ellipsis;}
  .oil-best b{font-weight:900;}
  `;
  document.head.appendChild(st);
  setTimeout(oilBannerRender, 800);
})();

// 🛣 한국도로공사 실시간 고속도로 정체 (data.ex.co.kr)
//  - 정체 구간(trafficAmountByCongest): 노선·구간(콘존)·방향·속도·교통량·소통등급, 몇 분마다 갱신
//  - 구간 위치는 도로공사 영업소(IC) 위치 자료(locationinfoUnit)로 찾아 지도에 그려요 (없으면 브이월드 검색)
//  - 모든 지도 「교통」을 켜면 고속도로 정체 구간도 함께 표시 · 「🚦 교통·주차」 화면에 정체 목록(광주·전남 먼저)
//  - 인증키는 암호화해서 넣었고, 로그인해야 풀려요 (사이트 파일에 키 그대로 없음)
const EX_ENC = { salt: "DZsWqclzWaxr9HgnPipxng==", iv: "etGwBJxX+Zej6zAW", ct: "mSdyGAbKvlJ+LYMrwtzQTRd7EWuH8ShEFDY=", iter: 100000 };
let exKeyCache = "";
async function exKey() {
  if (exKeyCache) return exKeyCache;
  const pass = getEncodedServiceKey();
  if (!pass) throw new Error("로그인한 뒤에 볼 수 있어요");
  const enc = new TextEncoder(), b = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  const base = await crypto.subtle.importKey("raw", enc.encode(pass), "PBKDF2", false, ["deriveKey"]);
  const k = await crypto.subtle.deriveKey({ name: "PBKDF2", salt: b(EX_ENC.salt), iterations: EX_ENC.iter, hash: "SHA-256" }, base, { name: "AES-GCM", length: 256 }, false, ["decrypt"]);
  exKeyCache = new TextDecoder().decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: b(EX_ENC.iv) }, k, b(EX_ENC.ct)));
  return exKeyCache;
}
const EXC = { at: 0, p: null, list: [], units: null, unitsP: null, geo: new Map() };
const EX_GRADE = { "1": ["원활", "#12b886"], "2": ["서행", "#fd7e14"], "3": ["정체", "#e03131"] };
const exNorm = s => String(s || "").replace(/\(.*?\)/g, "").replace(/\s+/g, "").replace(/(나들목|분기점|요금소|휴게소|영업소|IC|JC|TG|IC$|JCT)$/i, "").trim();
async function exUnits() {
  if (EXC.units) return EXC.units;
  if (EXC.unitsP) return EXC.unitsP;
  EXC.unitsP = (async () => {
    let list = null;
    try { list = await gjStore.get("ex:units", 7 * 864e5); } catch {}
    if (!Array.isArray(list) || !list.length) {
      const k = await exKey(); list = [];
      for (let p = 1; p <= 10; p++) {
        const j = await (await fetch(`https://data.ex.co.kr/openapi/locationinfo/locationinfoUnit?numOfRows=99&pageNo=${p}&key=${k}&type=json`)).json();
        if (!j.list || !j.list.length) break;
        j.list.forEach(x => { if (+x.yValue && +x.xValue) list.push([exNorm(x.unitName), +(+x.yValue).toFixed(6), +(+x.xValue).toFixed(6), String(x.routeName || "")]); });
        if (j.list.length < 99) break;
      }
      if (list.length) try { gjStore.set("ex:units", list); } catch {}
    }
    EXC.units = list;
    return list;
  })().catch(() => { EXC.unitsP = null; return []; });
  return EXC.unitsP;
}
// 구간 끝 이름(예: "서광주IC") → 위치
async function exPlace(name, routeName) {
  const n = exNorm(name); if (!n) return null;
  if (EXC.geo.has(n)) return EXC.geo.get(n);
  const units = await exUnits();
  const rn = String(routeName || "").replace(/\(.*?\)|선$/g, "");
  let hit = units.filter(u => u[0] === n);
  if (hit.length > 1 && rn) hit = hit.filter(u => u[3].replace(/선.*$/, "").startsWith(rn.slice(0, 2))).concat(hit).slice(0, 1);
  let pt = hit.length ? { lat: hit[0][1], lng: hit[0][2] } : null;
  if (!pt) {
    try {
      const k = "ex:geo:" + n, c = await gjStore.get(k, 30 * 864e5);
      if (c && c.lat) pt = c;
      else {
        const r = (await vwSearch(`${n}${/JC|분기점/i.test(name) ? "분기점" : "IC"}`, null)) || [];
        const f = r.find(x => /고속|IC|JC|분기점|나들목|요금소|톨게이트|교차로/.test(`${x.name} ${x.cat}`)) || r[0];
        if (f && f.lat) { pt = { lat: f.lat, lng: f.lng }; gjStore.set(k, pt); }
      }
    } catch {}
  }
  EXC.geo.set(n, pt);
  return pt;
}
async function exFetch(force) {
  if (!force && EXC.p && Date.now() - EXC.at < 120000) return EXC.p;
  EXC.at = Date.now();
  EXC.p = (async () => {
    const k = await exKey();
    const j = await (await fetch(`https://data.ex.co.kr/openapi/odtraffic/trafficAmountByCongest?key=${k}&type=json`)).json();
    const raw = Array.isArray(j.list) ? j.list : [];
    const list = await Promise.all(raw.map(async x => {
      const [a, b] = String(x.conzoneName || "").split(/\s*-\s*/);
      const pa = await exPlace(a, x.routeName), pb = b ? await exPlace(b, x.routeName) : null;
      const from = x.updownTypeCode === "S" ? b : a, to = x.updownTypeCode === "S" ? a : b;
      return { id: x.conzoneId + x.updownTypeCode, route: String(x.routeName || "").trim(), routeNo: x.routeNo, zone: x.conzoneName, from: from || a, to: to || "", dir: x.updownTypeCode,
        speed: +x.speed || 0, amount: +x.trafficAmout || 0, share: +x.shareRatio || 0, grade: String(x.grade || ""), date: x.stdDate, hour: x.stdHour, pa, pb };
    }));
    EXC.list = list;
    return list;
  })().catch(e => { EXC.at = 0; EXC.err = String(e.message || e); return []; });
  return EXC.p;
}
const exNear = x => { const p = x.pa || x.pb; return p && p.lat > 34.3 && p.lat < 35.8 && p.lng > 126.0 && p.lng < 127.9; }; // 광주·전남·전북 남부 주변
const exTime = x => x && x.hour ? `${String(x.hour).slice(0, 2)}:${String(x.hour).slice(2, 4)}` : "";
function exPopup(x) {
  const [gn, gc] = EX_GRADE[x.grade] || ["-", "#868e96"];
  return `<div style="min-width:210px"><div style="font-weight:800;font-size:14px;">🛣 ${esc(x.route)}</div>
    <div style="font-size:13px;margin:2px 0 4px;">${esc(x.from)} → ${esc(x.to)}</div>
    <div><span style="background:${gc};color:#fff;border-radius:8px;padding:1px 8px;font-weight:800;font-size:12.5px;">${gn}</span> <b style="font-size:15px;">${x.speed}km/h</b></div>
    <div class="muted" style="font-size:12px;margin-top:4px;">교통량 ${x.amount}대 · 점유율 ${x.share}% · ${exTime(x)} 기준<br>제공: 한국도로공사 (구간 선은 IC 사이를 이은 대략 위치)</div></div>`;
}
function exDraw(m, list) {
  if (!m._exg) m._exg = L.layerGroup().addTo(m);
  else if (!m.hasLayer(m._exg)) m._exg.addTo(m);
  m._exg.clearLayers();
  list.forEach(x => {
    const [, gc] = EX_GRADE[x.grade] || ["", "#e03131"];
    if (x.pa && x.pb) {
      const off = x.dir === "S" ? 0.0006 : -0.0006;
      const ln = L.polyline([[x.pa.lat + off, x.pa.lng + off], [x.pb.lat + off, x.pb.lng + off]], { color: gc, weight: 7, opacity: .8, dashArray: "10 6", lineCap: "round" }).bindPopup(() => exPopup(x));
      ln.addTo(m._exg);
    }
    const p = x.pa && x.pb ? { lat: (x.pa.lat + x.pb.lat) / 2, lng: (x.pa.lng + x.pb.lng) / 2 } : (x.pa || x.pb);
    if (p) L.marker([p.lat, p.lng], { icon: L.divIcon({ className: "", iconSize: null, iconAnchor: [0, 0], html: `<div class="ex-badge" style="background:${gc}">🛣 ${x.speed}km/h</div>` }), zIndexOffset: 800 })
      .bindPopup(() => exPopup(x)).addTo(m._exg);
  });
}
// 「교통」을 켜면 고속도로 정체도 함께
(() => {
  const r0 = trRefresh;
  trRefresh = function (m) {
    const out = r0.apply(this, arguments);
    try { if (m && m._tr && m._tr.on) exFetch().then(list => { if (m._tr && m._tr.on) exDraw(m, list); }); } catch {}
    return out;
  };
  const t0 = trToggle;
  trToggle = function (m) {
    const out = t0.apply(this, arguments);
    try { if (m && m._tr && !m._tr.on && m._exg) m._exg.clearLayers(); } catch {}
    return out;
  };
})();
// 「🚦 교통·주차」 화면: 고속도로 정체 목록
function exCardRender() {
  const box = document.getElementById("exBox"); if (!box) return;
  box.innerHTML = `<p class="muted">고속도로 정체 정보를 불러오는 중…</p>`;
  exFetch(true).then(list => {
    if (!list.length) { box.innerHTML = EXC.err ? `<p class="error">불러오지 못했어요: ${esc(EXC.err)}</p>` : `<p class="ok" style="font-weight:700;">✅ 지금 전국 고속도로에 정체 구간이 없어요.</p>`; return; }
    const near = list.filter(exNear), far = list.filter(x => !exNear(x));
    const sortF = (a, b) => (+b.grade - +a.grade) || a.speed - b.speed;
    const item = x => {
      const [gn, gc] = EX_GRADE[x.grade] || ["-", "#868e96"];
      return `<li data-ex="${esc(x.id)}"><span class="ex-g" style="background:${gc}">${gn}</span><div class="ex-m"><b>${esc(x.route)}</b><span>${esc(x.from)} → ${esc(x.to)}</span></div><div class="ex-s"><b>${x.speed}</b><small>km/h</small></div></li>`;
    };
    box.innerHTML = `<div class="ex-sum">지금 정체·서행 구간 <b>${list.length}곳</b> (광주·전남 주변 ${near.length}곳) · ${exTime(list[0])} 기준</div>
      ${near.length ? `<div class="ex-h">📍 광주·전남 주변</div><ol class="ex-list">${near.sort(sortF).map(item).join("")}</ol>` : `<p class="ok" style="font-weight:700;margin:6px 0;">✅ 광주·전남 주변 고속도로는 지금 막히는 곳이 없어요.</p>`}
      ${far.length ? `<details ${near.length ? "" : "open"}><summary class="ex-h">🇰🇷 전국 (${far.length}곳)</summary><ol class="ex-list">${far.sort(sortF).map(item).join("")}</ol></details>` : ""}
      <p class="muted" style="font-size:12px;margin-top:6px;">목록을 누르면 지도에서 보여 줘요 · 모든 지도에서 「교통」을 켜면 고속도로 정체도 함께 나와요 · 제공: 한국도로공사</p>`;
    box.querySelectorAll("[data-ex]").forEach(li => li.onclick = () => {
      const x = list.find(y => y.id === li.dataset.ex); if (!x) return;
      const m = typeof citsState !== "undefined" && citsState.map; const p = x.pa && x.pb ? null : (x.pa || x.pb);
      if (!m) return;
      exDraw(m, list);
      if (x.pa && x.pb) m.fitBounds([[x.pa.lat, x.pa.lng], [x.pb.lat, x.pb.lng]], { padding: [50, 50], maxZoom: 14 });
      else if (p) m.setView([p.lat, p.lng], 13);
      else return;
      m.getContainer().scrollIntoView({ behavior: "smooth", block: "center" });
      setTimeout(() => L.popup().setLatLng(x.pa && x.pb ? [(x.pa.lat + x.pb.lat) / 2, (x.pa.lng + x.pb.lng) / 2] : [p.lat, p.lng]).setContent(exPopup(x)).openOn(m), 400);
    });
  });
}
(() => {
  const st = document.createElement("style");
  st.textContent = `
  .ex-badge{display:inline-block;transform:translate(-50%,-50%);color:#fff;font-size:11.5px;font-weight:800;border-radius:10px;padding:2px 7px;white-space:nowrap;box-shadow:0 1px 4px rgba(0,0,0,.35);border:1.5px solid #fff;}
  .ex-sum{font-size:14px;margin:4px 0 6px;} .ex-sum b{color:#e03131;}
  .ex-h{font-weight:800;font-size:14px;margin:8px 0 4px;cursor:pointer;}
  .ex-list{list-style:none;margin:0;padding:0;}
  .ex-list li{display:flex;align-items:center;gap:10px;padding:9px 4px;border-bottom:1px solid var(--border);cursor:pointer;}
  .ex-list li:hover{background:rgba(224,49,49,.05);}
  .ex-g{flex:0 0 auto;color:#fff;font-size:12px;font-weight:800;border-radius:8px;padding:3px 8px;}
  .ex-m{flex:1;min-width:0;} .ex-m b{display:block;font-size:14px;} .ex-m span{display:block;font-size:12.5px;color:#4e5968;}
  .ex-s{text-align:right;} .ex-s b{font-size:18px;} .ex-s small{font-size:11px;margin-left:1px;}
  `;
  document.head.appendChild(st);
  const sec = document.getElementById("tab-cits");
  if (sec && !document.getElementById("exCard")) {
    const card = document.createElement("div");
    card.className = "card"; card.id = "exCard";
    card.innerHTML = `<h2 style="margin-top:0;font-size:18px;">🛣 고속도로 실시간 정체 <span class="muted" style="font-size:12px;font-weight:600;">한국도로공사</span>
      <button type="button" class="btn secondary" id="exRe" style="float:right;padding:4px 10px;font-size:13px;">↻ 새로고침</button></h2><div id="exBox"></div>`;
    const first = sec.querySelector(".card");
    if (first) first.after(card); else sec.prepend(card);
    card.querySelector("#exRe").onclick = exCardRender;
    let done = false;
    const open = () => { if (!done) { done = true; exCardRender(); } };
    document.querySelectorAll('.tab-btn[data-tab="tab-cits"]').forEach(b => b.addEventListener("click", open));
    if (!sec.classList.contains("hidden")) open();
  }
})();

// 🚗 한국도로공사 톨게이트 입·출구 교통량 (trafficIc, 1시간 자료)
//  - 광주 주변 요금소 12곳: 들어간 차(입구)·나온 차(출구)·하이패스 비율
//  - 「🚦 교통·주차」 고속도로 카드 아래 막대그래프 · 모든 지도 「교통」을 켜면 요금소 위치에 교통량 표시
const EX_GJ_UNITS = [["167", "광주"], ["261", "동광주"], ["569", "북광주"], ["552", "서광산"], ["553", "동광산"], ["718", "남광산"], ["166", "장성"], ["719", "남장성"], ["568", "장성물류"], ["551", "나주"], ["249", "담양"], ["262", "창평"]];
const TOLL = { at: 0, p: null, list: [] };
async function tollFetch(force) {
  if (!force && TOLL.p && Date.now() - TOLL.at < 600000) return TOLL.p;
  TOLL.at = Date.now();
  TOLL.p = (async () => {
    const k = await exKey(), units = await exUnits();
    const list = await Promise.all(EX_GJ_UNITS.map(async ([code, name]) => {
      try {
        const j = await (await fetch(`https://data.ex.co.kr/openapi/trafficapi/trafficIc?key=${k}&type=json&tmType=1&unitCode=${code}&numOfRows=99&pageNo=1`)).json();
        const rows = Array.isArray(j.trafficIc) ? j.trafficIc : [];
        const o = { code, name, in: 0, out: 0, hp: 0, tm: "", date: "" };
        rows.forEach(r => { const v = +r.trafficAmout || 0; if (r.inoutType === "0") o.in += v; else o.out += v; if (r.tcsType === "2") o.hp += v; o.tm = r.sumTm || o.tm; o.date = r.sumDate || o.date; });
        const u = units.find(x => x[0] === exNorm(name) && x[1] > 34.9 && x[1] < 35.4 && x[2] > 126.5 && x[2] < 127.2);
        if (u) { o.lat = u[1]; o.lng = u[2]; }
        o.total = o.in + o.out;
        return o;
      } catch { return null; }
    }));
    TOLL.list = list.filter(x => x && x.total > 0).sort((a, b) => b.total - a.total);
    return TOLL.list;
  })().catch(() => { TOLL.at = 0; return []; });
  return TOLL.p;
}
const tollHour = x => x && x.tm ? `${+String(x.tm).slice(0, 2)}시` : "";
function tollPopup(x) {
  return `<div style="min-width:190px"><div style="font-weight:800;font-size:14px;">🚗 ${esc(x.name)} 요금소</div>
    <div style="margin:4px 0;font-size:13px;">들어감 <b>${x.in.toLocaleString()}대</b> · 나옴 <b>${x.out.toLocaleString()}대</b></div>
    <div class="muted" style="font-size:12px;">하이패스 ${x.total ? Math.round(x.hp / x.total * 100) : 0}% · ${tollHour(x)}~${(+String(x.tm).slice(0, 2) + 1) % 24}시 1시간 동안 · 제공: 한국도로공사</div></div>`;
}
function tollDraw(m, list) {
  if (!m._tollg) m._tollg = L.layerGroup().addTo(m); else if (!m.hasLayer(m._tollg)) m._tollg.addTo(m);
  m._tollg.clearLayers();
  if (m.getZoom() < 10) return;
  const max = Math.max(1, ...list.map(x => x.total));
  list.filter(x => x.lat).forEach(x => {
    const hot = x.total / max > 0.6;
    L.marker([x.lat, x.lng], { icon: L.divIcon({ className: "", iconSize: null, iconAnchor: [0, 0], html: `<div class="toll-badge${hot ? " hot" : ""}">🚗 ${esc(x.name)} ${x.total.toLocaleString()}대</div>` }), zIndexOffset: 700 })
      .bindPopup(() => tollPopup(x)).addTo(m._tollg);
  });
}
(() => {
  const r0 = trRefresh;
  trRefresh = function (m) {
    const out = r0.apply(this, arguments);
    try { if (m && m._tr && m._tr.on) tollFetch().then(list => { if (m._tr && m._tr.on) tollDraw(m, list); }); } catch {}
    return out;
  };
  const t0 = trToggle;
  trToggle = function (m) {
    const out = t0.apply(this, arguments);
    try { if (m && m._tr && !m._tr.on && m._tollg) m._tollg.clearLayers(); } catch {}
    return out;
  };
})();
function tollCardRender() {
  const box = document.getElementById("tollBox"); if (!box) return;
  box.innerHTML = `<p class="muted">톨게이트 교통량을 불러오는 중…</p>`;
  tollFetch(true).then(list => {
    if (!list.length) { box.innerHTML = `<p class="muted">톨게이트 교통량 자료를 불러오지 못했어요.</p>`; return; }
    const max = Math.max(...list.map(x => Math.max(x.in, x.out)));
    const sumIn = list.reduce((s, x) => s + x.in, 0), sumOut = list.reduce((s, x) => s + x.out, 0);
    box.innerHTML = `<div class="toll-sum">${tollHour(list[0])}~${(+String(list[0].tm).slice(0, 2) + 1) % 24}시 1시간 동안 광주 주변 요금소 <b>들어감 ${sumIn.toLocaleString()}대</b> · <b class="o">나옴 ${sumOut.toLocaleString()}대</b></div>
      <div class="toll-lg"><span class="i"></span>들어감(고속도로로) <span class="o"></span>나옴(시내로)</div>
      <ol class="toll-list">${list.map(x => `<li data-toll="${x.code}"><div class="toll-n"><b>${esc(x.name)}</b><small>${x.total.toLocaleString()}대 · 하이패스 ${x.total ? Math.round(x.hp / x.total * 100) : 0}%</small></div>
        <div class="toll-bars"><div class="toll-bar i" style="width:${Math.max(2, x.in / max * 82)}%"><span>${x.in.toLocaleString()}</span></div><div class="toll-bar o" style="width:${Math.max(2, x.out / max * 82)}%"><span>${x.out.toLocaleString()}</span></div></div></li>`).join("")}</ol>
      <p class="muted" style="font-size:12px;margin-top:6px;">한국도로공사 1시간 집계라 1~2시간 늦게 나와요 · 이름을 누르면 지도에서 보여 줘요</p>`;
    box.querySelectorAll("[data-toll]").forEach(li => li.onclick = () => {
      const x = list.find(y => y.code === li.dataset.toll), m = typeof citsState !== "undefined" && citsState.map;
      if (!x || !x.lat || !m) return;
      tollDraw(m, list); m.setView([x.lat, x.lng], 14);
      m.getContainer().scrollIntoView({ behavior: "smooth", block: "center" });
      setTimeout(() => L.popup().setLatLng([x.lat, x.lng]).setContent(tollPopup(x)).openOn(m), 400);
    });
  });
}
(() => {
  const st = document.createElement("style");
  st.textContent = `
  .toll-badge{display:inline-block;transform:translate(-50%,-50%);background:#fff;color:#343a40;border:1.5px solid #495057;font-size:11.5px;font-weight:800;border-radius:10px;padding:2px 7px;white-space:nowrap;box-shadow:0 1px 4px rgba(0,0,0,.3);}
  .toll-badge.hot{background:#fff4e6;border-color:#e8590c;color:#d9480f;}
  .toll-sum{font-size:14px;margin:4px 0;} .toll-sum b{color:#2b8a3e;} .toll-sum b.o{color:#1b64da;}
  .toll-lg{font-size:12px;color:#6b7684;margin-bottom:4px;} .toll-lg span{display:inline-block;width:12px;height:8px;border-radius:3px;margin:0 3px 0 8px;vertical-align:middle;} .toll-lg .i{background:#40c057;margin-left:0;} .toll-lg .o{background:#4dabf7;}
  .toll-list{list-style:none;margin:0;padding:0;}
  .toll-list li{display:flex;gap:10px;align-items:center;padding:7px 2px;border-bottom:1px solid var(--border);cursor:pointer;}
  .toll-n{flex:0 0 92px;} .toll-n b{display:block;font-size:14px;} .toll-n small{font-size:11px;color:#6b7684;}
  .toll-bars{flex:1;min-width:0;display:flex;flex-direction:column;gap:3px;}
  .toll-bar{height:14px;border-radius:4px;position:relative;min-width:2px;} .toll-bar.i{background:#40c057;} .toll-bar.o{background:#4dabf7;}
  .toll-bar span{position:absolute;left:calc(100% + 4px);top:-1px;font-size:11px;font-weight:700;color:#495057;white-space:nowrap;}
  `;
  document.head.appendChild(st);
  const card = document.getElementById("exCard");
  if (card && !document.getElementById("tollBox")) {
    card.insertAdjacentHTML("beforeend", `<h3 style="font-size:16px;margin:16px 0 4px;">🚗 광주 주변 톨게이트 교통량 <span class="muted" style="font-size:12px;font-weight:600;">한국도로공사</span></h3><div id="tollBox"></div>`);
    let done = false;
    const open = () => { if (!done) { done = true; tollCardRender(); } };
    document.querySelectorAll('.tab-btn[data-tab="tab-cits"]').forEach(b => b.addEventListener("click", open));
    const sec = document.getElementById("tab-cits");
    if (sec && !sec.classList.contains("hidden")) open();
    const re = document.getElementById("exRe"); if (re) re.addEventListener("click", tollCardRender);
  }
})();

// ⚡ 도로공사 자료 빨리: 요금소 위치 목록은 여러 쪽을 한꺼번에 받고(전체 602곳), 톨게이트 교통량은 위치를 기다리지 않고 먼저 보여 줘요
(() => {
  exUnits = async function () {
    if (EXC.units && EXC.units.length > 500) return EXC.units;
    if (EXC.unitsP) return EXC.unitsP;
    EXC.unitsP = (async () => {
      let list = null;
      try { list = await gjStore.get("ex:units2", 7 * 864e5); } catch {}
      if (!Array.isArray(list) || list.length < 500) {
        const k = await exKey();
        const pages = await Promise.all([1, 2, 3, 4, 5, 6, 7, 8].map(p =>
          fetch(`https://data.ex.co.kr/openapi/locationinfo/locationinfoUnit?numOfRows=99&pageNo=${p}&key=${k}&type=json`).then(r => r.json()).then(j => j.list || []).catch(() => [])));
        const seen = new Set(); list = [];
        pages.flat().forEach(x => { const id = (x.unitCode || "").trim() + x.unitName; if (seen.has(id) || !(+x.yValue && +x.xValue)) return; seen.add(id); list.push([exNorm(x.unitName), +(+x.yValue).toFixed(6), +(+x.xValue).toFixed(6), String(x.routeName || "")]); });
        if (list.length) try { gjStore.set("ex:units2", list); } catch {}
      }
      EXC.units = list;
      return list;
    })().catch(() => { EXC.unitsP = null; return EXC.units || []; }).finally(() => { setTimeout(() => { EXC.unitsP = null; }, 0); });
    return EXC.unitsP;
  };
  tollFetch = function (force) {
    if (!force && TOLL.p && Date.now() - TOLL.at < 600000) return TOLL.p;
    TOLL.at = Date.now();
    const place = (o, units) => { const u = (units || []).find(y => y[0] === exNorm(o.name) && y[1] > 34.9 && y[1] < 35.4 && y[2] > 126.5 && y[2] < 127.2); if (u) { o.lat = u[1]; o.lng = u[2]; } };
    TOLL.p = (async () => {
      const k = await exKey();
      const up = exUnits();
      const list = await Promise.all(EX_GJ_UNITS.map(async ([code, name]) => {
        try {
          const j = await (await fetch(`https://data.ex.co.kr/openapi/trafficapi/trafficIc?key=${k}&type=json&tmType=1&unitCode=${code}&numOfRows=99&pageNo=1`)).json();
          const rows = Array.isArray(j.trafficIc) ? j.trafficIc : [];
          const o = { code, name, in: 0, out: 0, hp: 0, tm: "", date: "" };
          rows.forEach(r => { const v = +r.trafficAmout || 0; if (r.inoutType === "0") o.in += v; else o.out += v; if (r.tcsType === "2") o.hp += v; o.tm = r.sumTm || o.tm; o.date = r.sumDate || o.date; });
          o.total = o.in + o.out;
          return o;
        } catch { return null; }
      }));
      TOLL.list = list.filter(x => x && x.total > 0).sort((a, b) => b.total - a.total);
      if (EXC.units) TOLL.list.forEach(o => place(o, EXC.units));
      // 위치 목록은 기다리지 않아요: 오면 지도 표시를 다시 해요
      up.then(units => {
        TOLL.list.forEach(o => { if (!o.lat) place(o, units); });
        (window.__gjMaps || []).forEach(m => { try { if (m._tr && m._tr.on) tollDraw(m, TOLL.list); } catch {} });
      });
      return TOLL.list;
    })().catch(() => { TOLL.at = 0; return []; });
    return TOLL.p;
  };
  // 첫 방문 때 미리 받아 두기 (로그인 상태에서 한가할 때)
  setTimeout(() => { try { if (getEncodedServiceKey()) exUnits(); } catch {} }, 6000);
})();

// 🚧 경찰청 TCS 도로 공사 정보 (UTIC 개방데이터 · 하루 3번 07·10·13시 30분 갱신)
//  - 광주 5개 경찰서(동부·서부·남부·북부·광산)에 신고된 공사 중 오늘 진행 중인 것만
//  - 「🚦 교통·주차」에 목록(구별·검색·짧은 공사 먼저) · 모든 지도 「교통」을 켜면 🚧 표시 (도로 이름으로 찾은 대략 위치)
//  - UTIC 인증키는 암호화해서 넣었고 로그인해야 풀려요
const UTIC_ENC = { salt: "dIz6rWKJ8BivYm73/o8CBQ==", iv: "Xnt9GwH1kfjtk9cC", ct: "kkh/C434WAfPXiEqzaUBUI8We3phEipeTc3Q1dgqihSqya6Sxf2dRc1v9sLZ6JiLHfOHllBqq9R8vw==", iter: 100000 };
let uticKeyCache = "";
async function uticKey() {
  if (uticKeyCache) return uticKeyCache;
  const pass = getEncodedServiceKey();
  if (!pass) throw new Error("로그인한 뒤에 볼 수 있어요");
  const enc = new TextEncoder(), b = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  const base = await crypto.subtle.importKey("raw", enc.encode(pass), "PBKDF2", false, ["deriveKey"]);
  const k = await crypto.subtle.deriveKey({ name: "PBKDF2", salt: b(UTIC_ENC.salt), iterations: UTIC_ENC.iter, hash: "SHA-256" }, base, { name: "AES-GCM", length: 256 }, false, ["decrypt"]);
  uticKeyCache = new TextDecoder().decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: b(UTIC_ENC.iv) }, k, b(UTIC_ENC.ct)));
  return uticKeyCache;
}
const TCS_POLI = { "2402": "동구", "2403": "서구", "2404": "남구", "2405": "북구", "2406": "광산구" };
const TCS = { p: null, at: 0, list: [], area: "all", q: "", geoP: null };
function tcsCsv(line) {
  const out = []; let cur = "", q = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (q) { if (ch === '"') { if (line[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += ch; }
    else if (ch === '"') q = true; else if (ch === ",") { out.push(cur); cur = ""; } else cur += ch;
  }
  out.push(cur); return out.map(s => s.trim());
}
const tcsYmd = d => `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}`;
const tcsDate = s => s && s.length === 8 ? `${+s.slice(4, 6)}/${+s.slice(6, 8)}` : "";
const tcsYmdFull = s => s && s.length === 8 ? `${s.slice(2, 4)}.${s.slice(4, 6)}.${s.slice(6, 8)}` : "";
const tcsTime = s => s && /^\d{4}$/.test(s) ? (s === "0000" || s === "2400" ? "" : `${s.slice(0, 2)}:${s.slice(2)}`) : "";
async function tcsFetch(force) {
  if (!force && TCS.p && Date.now() - TCS.at < 30 * 60000) return TCS.p;
  TCS.at = Date.now();
  TCS.p = (async () => {
    let rows = null;
    if (!force) try { rows = await gjStore.get("tcs:gj", 3 * 3600000); } catch {}
    if (!Array.isArray(rows)) {
      const k = await uticKey();
      const t = await (await fetch(`https://www.utic.go.kr/guide/tcsOpenData.do?key=${k}`)).text();
      rows = t.split(/\r?\n/).filter(l => /^240[2-6]-/.test(l)).map(tcsCsv);
      try { gjStore.set("tcs:gj", rows); } catch {}
    }
    const today = tcsYmd(new Date()), max = String(new Date().getFullYear() + 6);
    const days = (a, b) => (new Date(+b.slice(0, 4), +b.slice(4, 6) - 1, +b.slice(6, 8)) - new Date(+a.slice(0, 4), +a.slice(4, 6) - 1, +a.slice(6, 8))) / 864e5;
    TCS.list = rows.map(c => ({ id: c[0], poli: c[1], poliName: c[4], from: c[5], to: c[6], tFrom: c[7], tTo: c[8], road: c[9] || "", ctrl: c[10] || "", name: c[11] || "", builder: c[12] || "", gu: TCS_POLI[c[1]] || "" }))
      .filter(x => x.from && x.to && x.from <= today && x.to >= today && x.to.slice(0, 4) <= max)
      .map(x => ({ ...x, len: days(x.from, x.to), newToday: x.from === today, endSoon: days(today, x.to) <= 7 }))
      .sort((a, b) => (b.newToday - a.newToday) || (a.len > 365) - (b.len > 365) || a.to.localeCompare(b.to));
    return TCS.list;
  })().catch(e => { TCS.at = 0; TCS.err = String(e.message || e); return []; });
  return TCS.p;
}
// 도로 이름으로 대략 위치 찾기 (한 번 찾은 곳은 30일 보관)
async function tcsGeo(x) {
  if (x.pt !== undefined) return x.pt;
  const road = x.road.replace(/\(.*$/, "").split(/[,.·\/]|->|→/)[0].replace(/^(광주광역시|광주|동|서|남|북|광산)\s*/, "").trim();
  if (!road || road.length < 2 || /일반도로|일대|관내/.test(road)) { x.pt = null; return null; }
  const key = "tcs:geo:" + x.gu + road;
  try { const c = await gjStore.get(key, 30 * 864e5); if (c !== null && c !== undefined) { x.pt = c.lat ? c : null; return x.pt; } } catch {}
  let pt = null;
  try {
    const r = (await vwSearch(`광주 ${x.gu} ${road}`, { lat: 35.16, lng: 126.85 })) || [];
    const f = r.find(y => y.lat > 35.0 && y.lat < 35.3 && y.lng > 126.6 && y.lng < 127.05);
    if (f) pt = { lat: f.lat, lng: f.lng };
  } catch {}
  try { gjStore.set(key, pt || {}); } catch {}
  x.pt = pt; return pt;
}
async function tcsGeoAll(list, limit = 60) {
  const todo = list.filter(x => x.pt === undefined).slice(0, limit);
  for (let i = 0; i < todo.length; i += 6) await Promise.all(todo.slice(i, i + 6).map(tcsGeo));
  return list;
}
function tcsPopup(x) {
  const tm = [tcsTime(x.tFrom), tcsTime(x.tTo)].filter(Boolean).join("~");
  return `<div style="min-width:210px;max-width:280px"><div style="font-weight:800;font-size:14px;">🚧 ${esc(x.name || "도로 공사")}</div>
    <div style="font-size:13px;margin:3px 0;">📍 ${esc(x.road)}${x.gu ? ` (${x.gu})` : ""}</div>
    ${x.ctrl ? `<div style="font-size:13px;color:#e8590c;font-weight:700;">⛔ ${esc(x.ctrl)}</div>` : ""}
    <div class="muted" style="font-size:12px;margin-top:3px;">${tcsYmdFull(x.from)} ~ ${tcsYmdFull(x.to)}${tm ? ` · 매일 ${tm}` : ""}${x.builder ? `<br>시공: ${esc(x.builder)}` : ""}<br>제공: 경찰청(UTIC) · 위치는 도로 이름으로 찾은 대략 위치</div></div>`;
}
function tcsDraw(m, list) {
  if (!m._tcsg) m._tcsg = L.layerGroup().addTo(m); else if (!m.hasLayer(m._tcsg)) m._tcsg.addTo(m);
  m._tcsg.clearLayers();
  if (m.getZoom() < 11) return;
  list.filter(x => x.pt).forEach(x => L.marker([x.pt.lat, x.pt.lng], { icon: L.divIcon({ className: "", iconSize: [26, 26], iconAnchor: [13, 13], html: `<div class="tcs-ic${x.ctrl ? " ctl" : ""}">🚧</div>` }), zIndexOffset: 600 })
    .bindTooltip(esc(x.name.slice(0, 24)), { direction: "top", offset: [0, -12] }).bindPopup(() => tcsPopup(x)).addTo(m._tcsg));
}
(() => {
  const r0 = trRefresh;
  trRefresh = function (m) {
    const out = r0.apply(this, arguments);
    try { if (m && m._tr && m._tr.on) tcsFetch().then(list => tcsGeoAll(list)).then(list => { if (m._tr && m._tr.on) tcsDraw(m, list); }); } catch {}
    return out;
  };
  const t0 = trToggle;
  trToggle = function (m) { const out = t0.apply(this, arguments); try { if (m && m._tr && !m._tr.on && m._tcsg) m._tcsg.clearLayers(); } catch {} return out; };
})();
function tcsRender() {
  const box = document.getElementById("tcsBox"); if (!box) return;
  const all = TCS.list;
  if (!all.length) { box.innerHTML = TCS.err ? `<p class="error">불러오지 못했어요: ${esc(TCS.err)}</p>` : `<p class="muted">오늘 진행 중인 공사 정보가 없어요.</p>`; return; }
  const q = TCS.q.trim();
  const list = all.filter(x => (TCS.area === "all" || x.poli === TCS.area) && (!q || `${x.road} ${x.name} ${x.ctrl}`.includes(q)));
  const shortL = list.filter(x => x.len <= 365), longL = list.filter(x => x.len > 365);
  const item = x => {
    const tm = [tcsTime(x.tFrom), tcsTime(x.tTo)].filter(Boolean).join("~");
    return `<li data-tcs="${esc(x.id)}"><div class="tcs-top">${x.newToday ? `<span class="tcs-tag new">오늘 시작</span>` : ""}${x.endSoon ? `<span class="tcs-tag end">곧 끝남</span>` : ""}${x.ctrl ? `<span class="tcs-tag ctl">${esc(x.ctrl.slice(0, 14))}</span>` : ""}<span class="tcs-gu">${x.gu}</span></div>
      <b>${esc(x.road)}</b><span>${esc(x.name)}</span><small>${tcsDate(x.from)}~${tcsDate(x.to)}${tm ? ` · ${tm}` : ""}</small></li>`;
  };
  box.innerHTML = `<div class="tcs-sum">오늘 광주에서 진행 중인 도로 공사 <b>${all.length}건</b>${all.filter(x => x.newToday).length ? ` · 오늘 시작 ${all.filter(x => x.newToday).length}건` : ""}${all.filter(x => x.ctrl).length ? ` · 차로 통제 ${all.filter(x => x.ctrl).length}건` : ""}</div>
    ${shortL.length ? `<ol class="tcs-list">${shortL.slice(0, 60).map(item).join("")}</ol>` : `<p class="muted">조건에 맞는 단기 공사가 없어요.</p>`}
    ${longL.length ? `<details><summary class="ex-h">🏗 1년 넘는 장기 공사 (${longL.length}건 · 도시철도 2호선 등)</summary><ol class="tcs-list">${longL.slice(0, 80).map(item).join("")}</ol></details>` : ""}
    <p class="muted" style="font-size:12px;margin-top:6px;">경찰청 TCS 신고 공사 · 하루 3번(07·10·13시 30분) 갱신 · 누르면 지도에서 대략 위치를 보여 줘요</p>`;
  box.querySelectorAll("[data-tcs]").forEach(li => li.onclick = async () => {
    const x = all.find(y => y.id === li.dataset.tcs), m = typeof citsState !== "undefined" && citsState.map;
    if (!x || !m) return;
    const pt = await tcsGeo(x);
    if (!pt) { li.insertAdjacentHTML("beforeend", `<small style="color:#e03131;display:block;">지도에서 위치를 찾지 못했어요 (도로 이름이 정확하지 않아요)</small>`); return; }
    tcsDraw(m, all); m.setView([pt.lat, pt.lng], 15);
    m.getContainer().scrollIntoView({ behavior: "smooth", block: "center" });
    setTimeout(() => L.popup().setLatLng([pt.lat, pt.lng]).setContent(tcsPopup(x)).openOn(m), 400);
  });
}
(() => {
  const st = document.createElement("style");
  st.textContent = `
  .tcs-ic{width:26px;height:26px;border-radius:50%;background:#fff;border:2px solid #f59f00;display:flex;align-items:center;justify-content:center;font-size:14px;box-shadow:0 1px 4px rgba(0,0,0,.35);}
  .tcs-ic.ctl{border-color:#e8590c;background:#fff4e6;}
  .tcs-chips{display:flex;gap:5px;flex-wrap:wrap;margin:6px 0;}
  .tcs-chips button{border:1px solid var(--border);background:transparent;border-radius:16px;padding:5px 11px;font-size:13px;font-weight:700;cursor:pointer;font-family:inherit;color:inherit;}
  .tcs-chips button.on{background:#f59f00;border-color:#f59f00;color:#fff;}
  .tcs-sum{font-size:14px;margin:4px 0 6px;} .tcs-sum b{color:#e8590c;}
  .tcs-list{list-style:none;margin:0;padding:0;}
  .tcs-list li{padding:8px 4px;border-bottom:1px solid var(--border);cursor:pointer;}
  .tcs-list li:hover{background:rgba(245,159,0,.06);}
  .tcs-list li b{display:block;font-size:14px;} .tcs-list li>span{display:block;font-size:12.5px;color:#4e5968;} .tcs-list li small{font-size:12px;color:#6b7684;}
  .tcs-top{display:flex;gap:4px;align-items:center;margin-bottom:2px;}
  .tcs-tag{font-size:11px;font-weight:800;border-radius:6px;padding:1px 6px;} .tcs-tag.new{background:#e03131;color:#fff;} .tcs-tag.end{background:#e7f5ff;color:#1971c2;} .tcs-tag.ctl{background:#fff4e6;color:#d9480f;}
  .tcs-gu{margin-left:auto;font-size:11.5px;color:#868e96;}
  `;
  document.head.appendChild(st);
  const exCard = document.getElementById("exCard"), sec = document.getElementById("tab-cits");
  if (sec && !document.getElementById("tcsCard")) {
    const card = document.createElement("div");
    card.className = "card"; card.id = "tcsCard";
    card.innerHTML = `<h2 style="margin-top:0;font-size:18px;">🚧 광주 도로 공사 정보 <span class="muted" style="font-size:12px;font-weight:600;">경찰청 TCS</span></h2>
      <div class="tcs-chips"><button type="button" data-ta="all" class="on">전체</button>${Object.entries(TCS_POLI).map(([k, v]) => `<button type="button" data-ta="${k}">${v}</button>`).join("")}</div>
      <input id="tcsQ" type="search" placeholder="도로 이름·공사 이름으로 찾기 (예: 상무대로, 하수관로)" style="width:100%;box-sizing:border-box;" />
      <div id="tcsBox" style="margin-top:6px;"><p class="muted">공사 정보를 불러오는 중…</p></div>`;
    if (exCard) exCard.after(card); else sec.prepend(card);
    card.querySelectorAll("[data-ta]").forEach(b => b.onclick = () => { TCS.area = b.dataset.ta; card.querySelectorAll("[data-ta]").forEach(x => x.classList.toggle("on", x === b)); tcsRender(); });
    let qt = null; card.querySelector("#tcsQ").addEventListener("input", e => { clearTimeout(qt); qt = setTimeout(() => { TCS.q = e.target.value; tcsRender(); }, 250); });
    let done = false;
    const open = () => { if (!done) { done = true; tcsFetch().then(tcsRender); } };
    document.querySelectorAll('.tab-btn[data-tab="tab-cits"]').forEach(b => b.addEventListener("click", open));
    if (!sec.classList.contains("hidden")) open();
  }
  // 톨게이트 교통량: 1시간 단위 자료라 10분 동안은 저장해 둔 것을 바로 보여 줘요 (도로공사 서버가 느려서)
  const tf = tollFetch;
  tollFetch = function () {
    if (TOLL.p && Date.now() - TOLL.at < 600000) return TOLL.p;
    TOLL.at = Date.now();
    const p = gjStore.get("toll:gj", 600000).then(c => {
      if (Array.isArray(c) && c.length) { TOLL.list = c; return c; }
      return tf.call(this, true).then(l => { setTimeout(() => { if (TOLL.list.length && TOLL.list.every(x => x.lat)) gjStore.set("toll:gj", TOLL.list); }, 4000); return l; });
    });
    TOLL.p = p;
    return p;
  };
})();

// 🔎 지도 검색 출발·도착 칸에도 길찾기 화면처럼 「↺ 다시입력」·「＋ 경유지」(최대 5곳) · 「🕘 최근 길찾기」(출발·도착 기억)
//  - 경유지도 이름·주소로 찾거나 🎯 찍기로 지도에서 고르기 · ✕로 빼기
//  - 길찾기 화면과 같은 출발·경유·도착을 함께 써요 (어느 쪽에서 바꿔도 같이 바뀜)
(() => {
  const VMAX = 5;
  const isVia = w => /^via\d+$/.test(String(w || ""));
  const vIdx = w => +String(w).slice(3);
  const syncPlan = () => { try { viaRender(); viaMarks(); } catch {} };
  // 경유지 지정 (srbSet 이 via 를 받으면)
  const set0 = srbSet;
  srbSet = function (w, lat, lng, name) {
    if (!isVia(w)) return set0.apply(this, arguments);
    const i = vIdx(w);
    planState.via = planState.via || [];
    planState.via[i] = { lat: +lat, lng: +lng, name: name || "지도에서 고른 곳" };
    syncPlan(); srchRouteBar();
    const m = srbMap(); if (m) m.setView([+lat, +lng], Math.max(m.getZoom(), 15));
    if (/주소 찾는 중/.test(name || "")) {
      vwAddrJsonp(+lat, +lng).then(ar => {
        const res = (ar && ar.status === "OK" && ar.result) || [];
        const a = ((res.find(r => r.type === "road") || {}).text || (res.find(r => r.type === "parcel") || {}).text || "").replace(/^전남광주통합특별시\s*|^광주광역시\s*/, "").trim();
        const v = planState.via[i];
        if (v && v.lat === +lat && v.lng === +lng) { v.name = a || "지도에서 고른 곳"; syncPlan(); srchRouteBar(); }
      }).catch(() => {});
    }
  };
  const pk0 = srbPickStart;
  srbPickStart = function (w) {
    const out = pk0.apply(this, arguments);
    if (isVia(w)) { const m = srbMap(), tip = m && m.getContainer().querySelector(".srb-pick-tip b"); if (tip) tip.textContent = `경유지${(planState.via || []).length > 1 ? vIdx(w) + 1 : ""}`; }
    return out;
  };
  // 지도 검색 지도에 경유지 표시
  const mk0 = srbMarks;
  srbMarks = function () {
    mk0.apply(this, arguments);
    const m = srbMap(); if (!m) return;
    if (!SRB.viaLayer) SRB.viaLayer = L.layerGroup().addTo(m); else if (!m.hasLayer(SRB.viaLayer)) SRB.viaLayer.addTo(m);
    SRB.viaLayer.clearLayers();
    (planState.via || []).forEach((v, i) => { if (v && v.lat) L.marker([v.lat, v.lng], { icon: L.divIcon({ className: "", iconSize: [26, 26], iconAnchor: [13, 13], html: `<div class="via-mk">${i + 1}</div>` }), zIndexOffset: 1900, interactive: false }).addTo(SRB.viaLayer); });
  };
  // 출발·도착 칸 사이에 경유지 줄, 아래에 「다시입력 · 경유지」 버튼
  const bar0 = srchRouteBar;
  srchRouteBar = function () {
    const out = bar0.apply(this, arguments);
    const bar = document.getElementById("srchRoute"); if (!bar) return out;
    const vias = planState.via || [];
    const endRow = bar.querySelector('[data-w="end"]');
    if (endRow) endRow.insertAdjacentHTML("beforebegin", vias.map((v, i) => {
      const w = "via" + i, on = SRB.pick === w;
      return `<div class="srb-r" data-w="${w}"><span class="srb-dot v">${i + 1}</span><span class="srb-l">경유</span>
        <div class="srb-in"><input data-q="${w}" type="search" autocomplete="off" placeholder="경유지${vias.length > 1 ? i + 1 : ""} 검색 (장소·주소)" value="${v && v.name ? esc(v.name) : ""}" /><div class="srb-dd"></div></div>
        <button type="button" class="srb-x" data-sv="x${i}" title="경유지 빼기">✕</button>
        <button type="button" class="srb-pk${on ? " on" : ""}" data-sr="${w}" data-sv="p${i}" title="지도에서 찍기">🎯 ${on ? "찍는 중" : "찍기"}</button></div>`;
    }).join(""));
    const btns = bar.querySelector(".srb-btns");
    if (btns) btns.insertAdjacentHTML("beforebegin", `<div class="srb-acts"><button type="button" data-sv="reset">↺ 다시입력</button><button type="button" data-sv="add" ${vias.length >= VMAX ? "disabled" : ""}>＋ 경유지${vias.length ? ` (${vias.length}/${VMAX})` : ""}</button></div>`);
    if (!bar.__via) {
      bar.__via = true;
      bar.addEventListener("click", e => {
        const b = e.target.closest("[data-sv]"); if (!b) return;
        e.stopPropagation();
        const k = b.dataset.sv;
        if (k === "add") { planState.via = planState.via || []; if (planState.via.length >= VMAX) return; planState.via.push(null); syncPlan(); srchRouteBar(); setTimeout(() => { const inp = bar.querySelector(`input[data-q="via${planState.via.length - 1}"]`); if (inp) inp.focus(); }, 30); return; }
        if (k === "reset") {
          srbPickEnd();
          try { planReset(); } catch { planState.start = planState.end = null; planState.via = []; }
          ["start", "end"].forEach(w => { planState[w] = null; });
          planState.via = []; syncPlan(); srchRouteBar();
          return;
        }
        const i = +k.slice(1);
        if (k[0] === "h") {
          const x = planHistLoad()[i]; if (!x) return;
          srbPickEnd(); planEnsureMap();
          planState.via = []; syncPlan();
          planSetPoint("start", { lat: x.s.lat, lng: x.s.lng }, x.s.name);
          planSetPoint("end", { lat: x.e.lat, lng: x.e.lng }, x.e.name);
          srchRouteBar();
          const m = srbMap(); if (m) m.fitBounds([[x.s.lat, x.s.lng], [x.e.lat, x.e.lng]], { padding: [60, 60], maxZoom: 16 });
          return;
        }
        if (k[0] === "d") { const l = planHistLoad(); l.splice(i, 1); planHistStore(l); try { planHistoryRender(); } catch {} srchRouteBar(); return; }
        if (k[0] === "x") { if (SRB.pick === "via" + i) srbPickEnd(); planState.via.splice(i, 1); syncPlan(); srchRouteBar(); return; }
        if (k[0] === "p") { const w = "via" + i; if (SRB.pick === w) srbPickEnd(); else srbPickStart(w); return; }
      }, true);
      bar.addEventListener("input", e => { const inp = e.target.closest('input[data-q^="via"]'); if (inp) { const i = vIdx(inp.dataset.q); if (planState.via && planState.via[i] && planState.via[i].lat) planState.via[i] = { name: inp.value.trim() }; } });
    }
    // 🕘 최근 길찾기 (출발·도착 기억) : 누르면 그대로 다시 지정
    const hist = (typeof planHistLoad === "function" ? planHistLoad() : []).slice(0, 6);
    if (hist.length) {
      const short = n => esc(String(n || "").replace(/\s*\(.*?\)\s*/g, "").slice(0, 14));
      bar.insertAdjacentHTML("beforeend", `<div class="srb-hist"><div class="srb-hist-h">🕘 최근 길찾기 <small>누르면 출발·도착을 그대로 넣어요</small></div>
        <div class="srb-hist-l">${hist.map((x, k) => `<span class="srb-hc"><button type="button" data-sv="h${k}">${short(x.s.name)} <b>→</b> ${short(x.e.name)}</button><button type="button" class="hx" data-sv="d${k}" title="기록 지우기">✕</button></span>`).join("")}</div></div>`);
    }
    try { srbMarks(); } catch {}
    return out;
  };
  // 길찾기 화면에서 경유지를 바꿔도 지도 검색 칸에 반영
  const vr0 = viaRender;
  viaRender = function () { const out = vr0.apply(this, arguments); try { if (document.getElementById("srchRoute") && !viaRender.__in) { viaRender.__in = true; srchRouteBar(); viaRender.__in = false; } } catch { viaRender.__in = false; } return out; };
  try { const hr0 = planHistoryRender; planHistoryRender = function () { const o = hr0.apply(this, arguments); try { if (document.getElementById("srchRoute")) setTimeout(srchRouteBar, 0); } catch {} return o; }; } catch {}
  const st = document.createElement("style");
  st.textContent = `
  .srb-hist{margin-top:8px;border-top:1px solid #f2f4f6;padding-top:6px;}
  .srb-hist-h{font-size:13px;font-weight:800;color:#333d4b;} .srb-hist-h small{font-weight:600;color:#8b95a1;font-size:11.5px;margin-left:4px;}
  .srb-hist-l{display:flex;gap:6px;overflow-x:auto;padding:6px 0 2px;scrollbar-width:none;} .srb-hist-l::-webkit-scrollbar{display:none;}
  .srb-hc{flex:0 0 auto;display:inline-flex;align-items:center;border:1px solid #d0ebff;background:#f1f8ff;border-radius:18px;overflow:hidden;}
  .srb-hc button{border:none;background:transparent;font-size:13px;font-weight:700;color:#1864ab;padding:7px 4px 7px 11px;cursor:pointer;font-family:inherit;white-space:nowrap;}
  .srb-hc button b{color:#868e96;} .srb-hc .hx{padding:7px 9px 7px 4px;color:#868e96;font-size:12px;}
  .srb-dot.v{flex:0 0 18px;height:18px;border-radius:50%;background:#f08c00;color:#fff;font-size:11px;font-weight:800;display:flex;align-items:center;justify-content:center;}
  .srb-acts{display:flex;gap:6px;margin-top:8px;}
  .srb-acts button{flex:1;min-height:40px;border:1px solid #e5e8eb;border-radius:12px;background:#fff;color:#333d4b;font-size:14px;font-weight:800;cursor:pointer;font-family:inherit;}
  .srb-acts button:disabled{opacity:.45;cursor:default;}
  `;
  document.head.appendChild(st);
  setTimeout(() => { try { if (document.getElementById("srchRoute")) srchRouteBar(); } catch {} }, 500);
})();

// 🗺 지도 위 버튼(「주변 편의시설 상세 보기」 등)을 눌러도 그 아래 지도가 눌린 것으로 처리되지 않게
//  - 전에는 버튼을 누르면 지도에도 눌림이 전해져 「이 자리」 창이 뜨며 특정 위치가 선택됐어요
(() => {
  const SEL = ".poi-bar, .srb-pick-tip, .oil-best, .ex-guard, .nv-cctv-bar, .map-overlay-btn";
  const guard = el => {
    if (!el || el.__noMapClick) return;
    el.__noMapClick = true;
    try { L.DomEvent.disableClickPropagation(el); L.DomEvent.disableScrollPropagation(el); } catch {}
    // 버튼을 누르면 목록이 새로 그려져 눌린 버튼이 사라지는 경우가 있어, 지도까지 전해지지 않게 직접 막아요
    el.addEventListener("click", e => e.stopPropagation());
    el.addEventListener("dblclick", e => e.stopPropagation());
  };
  const sweep = root => { try { (root || document).querySelectorAll(".leaflet-container " + SEL.split(", ").join(", .leaflet-container ")).forEach(guard); } catch {} };
  sweep();
  const mo = new MutationObserver(list => {
    for (const r of list) for (const n of r.addedNodes) {
      if (n.nodeType !== 1) continue;
      if (n.matches && n.matches(SEL) && n.closest(".leaflet-container")) guard(n);
      if (n.querySelectorAll) n.querySelectorAll(SEL).forEach(x => { if (x.closest(".leaflet-container")) guard(x); });
    }
  });
  mo.observe(document.body, { childList: true, subtree: true });
  // 혹시 막지 못한 경우에도: 방금 지도 위 버튼을 눌렀다면 「이 자리」 창을 띄우지 않아요
  let lastUi = 0;
  ["pointerdown", "touchstart", "mousedown"].forEach(t => document.addEventListener(t, e => { if (e.target.closest && e.target.closest(SEL + ", .leaflet-control, .mt-bar")) lastUi = Date.now(); }, true));
  const t0 = mapTapInfo;
  mapTapInfo = function () { if (Date.now() - lastUi < 700) return; return t0.apply(this, arguments); };
})();

// 🎤 음성으로 출발지·도착지 지정 (지도 검색 · 길찾기) + 지도 검색 「🕘 최근 길찾기」를 길찾기 화면처럼 목록으로
//  - 칸 옆 🎤를 누르고 장소 이름을 말하면 찾아서 바로 지정 (예: "광주송정역")
//  - 「🎤 말로 길찾기」: "광주송정역에서 전남대까지"처럼 말하면 출발·도착을 한 번에
//  - 크롬(안드로이드·PC)·사파리(아이폰) 등 음성 인식을 지원하는 브라우저에서만 보여요
(() => {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  const HAS = !!SR;
  let rec = null, busyBtn = null;
  const toast = (t, ms = 3500) => {
    let el = document.getElementById("micToast");
    if (!el) { el = document.createElement("div"); el.id = "micToast"; document.body.appendChild(el); }
    el.innerHTML = t; el.style.opacity = 1; clearTimeout(toast.t); toast.t = setTimeout(() => { el.style.opacity = 0; }, ms);
  };
  const stop = () => { try { if (rec) rec.abort(); } catch {} rec = null; if (busyBtn) busyBtn.classList.remove("on"); busyBtn = null; };
  function listen(btn, onText) {
    if (rec) { stop(); return; }
    rec = new SR(); rec.lang = "ko-KR"; rec.interimResults = true; rec.maxAlternatives = 3; rec.continuous = false;
    busyBtn = btn; if (btn) btn.classList.add("on");
    let finalText = "";
    toast("🎤 듣고 있어요… 장소 이름을 말해 주세요", 8000);
    rec.onresult = e => {
      let t = ""; for (let i = 0; i < e.results.length; i++) t += e.results[i][0].transcript;
      toast(`🎤 「${esc(t)}」`, 8000);
      if (e.results[e.results.length - 1].isFinal) finalText = t;
    };
    rec.onerror = e => { const m = e.error === "not-allowed" || e.error === "service-not-allowed" ? "마이크 권한이 꺼져 있어요. 주소창 왼쪽 자물쇠(🔒) → 마이크 → 허용으로 바꿔 주세요." : e.error === "no-speech" ? "말소리가 들리지 않았어요. 🎤를 다시 눌러 주세요." : "음성을 알아듣지 못했어요. 다시 해 주세요."; toast("⚠️ " + m, 5000); };
    rec.onend = () => { const t = finalText.trim().replace(/[.?!。]+$/, ""); stop(); if (t) onText(t); };
    try { rec.start(); } catch { stop(); }
  }
  const clean = t => t.replace(/\s*(가는\s*길|가줘|가 줘|가자|안내해\s*줘|찾아\s*줘|해\s*줘|부탁해)\s*$/, "").replace(/^(출발지|출발|도착지|도착|목적지|경유지)\s*(는|은|를|을)?\s*/, "").trim();
  async function findPlace(q) {
    const m = (window.srchState && srchState.map) || planState.map, c = m ? m.getCenter() : { lat: 35.1595, lng: 126.8526 };
    let r = [];
    try { r = await vwSearch(q, { lat: c.lat, lng: c.lng }); } catch {}
    if (!r.length) { const st = typeof searchStations === "function" && searchStations(q, 1)[0]; if (st && +st.LATITUDE) r = [{ lat: +st.LATITUDE, lng: +st.LONGITUDE, name: st.BUSSTOP_NAME }]; }
    return r[0] || null;
  }
  async function setByVoice(w, text) {
    const q = clean(text);
    if (!q) return;
    toast(`🔎 「${esc(q)}」 찾는 중…`);
    const x = await findPlace(q);
    if (!x) { toast(`⚠️ 「${esc(q)}」을(를) 찾지 못했어요. 다시 말하거나 글자로 써 주세요.`, 5000); return false; }
    if (/^via\d+$/.test(w)) srbSet(w, x.lat, x.lng, x.name);
    else if (document.querySelector('.tab-btn.active[data-tab="tab-msearch"]') && typeof srbSet === "function") srbSet(w, x.lat, x.lng, x.name);
    else { planEnsureMap(); planSetPoint(w, { lat: x.lat, lng: x.lng }, x.name); const inp = document.getElementById(w === "start" ? "planStartText" : "planEndText"); if (inp) inp.value = x.name; }
    toast(`✅ ${w === "start" ? "출발지" : w === "end" ? "도착지" : "경유지"}: <b>${esc(x.name)}</b>`);
    return true;
  }
  // "A에서 B까지" → 출발·도착 한 번에
  async function routeByVoice(text) {
    const t = clean(text);
    const m = t.match(/^(.+?)\s*에서\s*(.+?)\s*(까지)?$/);
    if (!m) { toast(`⚠️ 「${esc(t)}」 — "광주송정역에서 전남대까지"처럼 말해 주세요.`, 5000); return; }
    const a = m[1].trim(), b = m[2].trim();
    // "충장로"처럼 이름이 「로」로 끝날 수도 있어 그대로 먼저 찾고, 없으면 「로·으로」를 떼고 찾아요
    const findB = async () => {
      if (!/(으로|로)$/.test(b)) return findPlace(b);
      const bs = b.replace(/(으로|로)$/, "");
      const [raw, cut] = await Promise.all([findPlace(b), findPlace(bs)]);
      return (raw && raw.name && raw.name.replace(/\s/g, "").includes(b.replace(/\s/g, ""))) ? raw : (cut || raw);
    };
    const [pa, pb] = await Promise.all([findPlace(a), findB()]);
    if (!pa || !pb) { toast(`⚠️ ${!pa ? `「${esc(a)}」` : ""}${!pa && !pb ? "·" : ""}${!pb ? `「${esc(b)}」` : ""}을(를) 찾지 못했어요.`, 5000); return; }
    const inSrch = document.querySelector('.tab-btn.active[data-tab="tab-msearch"]');
    planEnsureMap();
    planSetPoint("start", { lat: pa.lat, lng: pa.lng }, pa.name);
    planSetPoint("end", { lat: pb.lat, lng: pb.lng }, pb.name);
    ["planStartText", "planEndText"].forEach((id, i) => { const inp = document.getElementById(id); if (inp) inp.value = i ? pb.name : pa.name; });
    if (inSrch) { try { srchRouteBar(); const mm = srchState.map; mm.fitBounds([[pa.lat, pa.lng], [pb.lat, pb.lng]], { padding: [60, 60], maxZoom: 16 }); } catch {} }
    toast(`✅ 출발 <b>${esc(pa.name)}</b> → 도착 <b>${esc(pb.name)}</b> · 「길찾기」를 누르세요`, 5000);
  }
  const micSvg = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg>';
  // 지도 검색 칸에 🎤
  const bar0 = srchRouteBar;
  srchRouteBar = function () {
    const out = bar0.apply(this, arguments);
    const bar = document.getElementById("srchRoute"); if (!bar) return out;
    if (HAS) bar.querySelectorAll(".srb-r[data-w]").forEach(r => {
      const w = r.dataset.w, inn = r.querySelector(".srb-in");
      if (!inn || r.querySelector(".srb-mic")) return;
      inn.insertAdjacentHTML("afterend", `<button type="button" class="srb-mic" data-mic="${w}" title="음성으로 말하기">${micSvg}</button>`);
    });
    // 🕘 최근 길찾기: 길찾기 화면처럼 목록으로 (출발 → 도착 · 날짜 · 넣기 · 다시 찾기 · ✕)
    const oldH = bar.querySelector(".srb-hist"); if (oldH) oldH.remove();
    const hist = (typeof planHistLoad === "function" ? planHistLoad() : []);
    if (hist.length) {
      const d = t => { const x = new Date(t); return isNaN(x) ? "" : `${x.getMonth() + 1}/${x.getDate()}`; };
      bar.insertAdjacentHTML("beforeend", `<div class="srb-hl"><div class="srb-hl-h"><b>🕘 최근 길찾기</b> <span class="muted">${hist.length}개</span><button type="button" data-hl="clear">전체 삭제</button></div>
        <div class="srb-hl-list">${hist.map((x, k) => `<div class="srb-hl-r"><button type="button" class="srb-hl-n" data-hl="u${k}" title="출발·도착에 넣기"><span style="color:#03c75a;">●</span> ${esc(x.s.name)} <span class="muted">→</span> <span style="color:#e03131;">●</span> ${esc(x.e.name)} <small>${d(x.at)}</small></button>
          <button type="button" class="srb-hl-go" data-hl="g${k}">다시 찾기</button><button type="button" class="srb-hl-x" data-hl="d${k}" title="지우기">✕</button></div>`).join("")}</div>
        <div class="muted" style="font-size:11px;margin-top:4px;">이름을 누르면 출발·도착에 넣고, 「다시 찾기」를 누르면 바로 경로를 찾아요. 이 기기(브라우저)에만 저장돼요.</div></div>`);
    }
    if (!bar.__hl) {
      bar.__hl = true;
      bar.addEventListener("click", e => {
        const b = e.target.closest("[data-hl]"); if (!b) return;
        e.stopPropagation(); e.preventDefault();
        const k = b.dataset.hl;
        if (k === "clear") { if (!confirm("최근 길찾기 기록을 모두 지울까요?")) return; planHistStore([]); try { planHistoryRender(); } catch {} srchRouteBar(); return; }
        const i = +k.slice(1), x = planHistLoad()[i]; if (!x && k[0] !== "d") return;
        if (k[0] === "d") { const l = planHistLoad(); l.splice(i, 1); planHistStore(l); try { planHistoryRender(); } catch {} srchRouteBar(); return; }
        try { srbPickEnd(); } catch {}
        planEnsureMap(); planState.via = []; try { viaRender(); viaMarks(); } catch {}
        planSetPoint("start", { lat: x.s.lat, lng: x.s.lng }, x.s.name);
        planSetPoint("end", { lat: x.e.lat, lng: x.e.lng }, x.e.name);
        srchRouteBar();
        if (k[0] === "g") { try { srchGoPlan(); } catch {} return; }
        const m = window.srchState && srchState.map; if (m) m.fitBounds([[x.s.lat, x.s.lng], [x.e.lat, x.e.lng]], { padding: [60, 60], maxZoom: 16 });
      }, true);
    }
    const acts = bar.querySelector(".srb-acts");
    if (HAS && acts && !acts.querySelector("[data-micr]")) acts.insertAdjacentHTML("beforeend", `<button type="button" data-micr="1" class="srb-micr">🎤 말로 길찾기</button>`);
    if (!bar.__mic) {
      bar.__mic = true;
      bar.addEventListener("click", e => {
        const b = e.target.closest("[data-mic],[data-micr]"); if (!b) return;
        e.stopPropagation(); e.preventDefault();
        if (b.dataset.micr) listen(b, routeByVoice); else listen(b, t => setByVoice(b.dataset.mic, t));
      }, true);
    }
    return out;
  };
  // 길찾기 화면 칸에 🎤
  const addPlanMics = () => {
    [["planStartText", "start"], ["planEndText", "end"]].forEach(([id, w]) => {
      const inp = document.getElementById(id); if (!inp || inp.__mic) return;
      inp.__mic = true;
      const b = document.createElement("button");
      b.type = "button"; b.className = "plan-mic"; b.title = "음성으로 말하기"; b.innerHTML = micSvg;
      b.onclick = e => { e.preventDefault(); e.stopPropagation(); listen(b, t => setByVoice(w, t)); };
      inp.insertAdjacentElement("afterend", b);
      const p = inp.parentElement; if (p && getComputedStyle(p).position === "static") p.style.position = "relative";
      inp.style.paddingRight = "44px";
    });
    const acts = document.querySelector("#tab-shortest .plan-acts");
    if (acts && !acts.querySelector(".pa-mic")) {
      const b = document.createElement("button"); b.type = "button"; b.className = "pa-mic"; b.textContent = "🎤 말로";
      b.title = "\"광주송정역에서 전남대까지\"처럼 말하면 출발·도착을 한 번에";
      b.onclick = () => listen(b, routeByVoice);
      acts.insertBefore(b, acts.querySelector(".pa-go"));
    }
  };
  if (HAS) { addPlanMics(); setTimeout(addPlanMics, 1500); }
  if (HAS) document.querySelectorAll('.tab-btn[data-tab="tab-shortest"]').forEach(b => b.addEventListener("click", () => setTimeout(addPlanMics, 100)));
  const st = document.createElement("style");
  st.textContent = `
  .srb-mic{flex:0 0 36px;height:36px;border:none;border-radius:10px;background:#f3f0ff;color:#6741d9;cursor:pointer;display:flex;align-items:center;justify-content:center;}
  .srb-mic.on,.plan-mic.on,.srb-micr.on,.pa-mic.on{background:#e03131 !important;color:#fff !important;animation:micPulse 1s infinite;}
  .srb-acts .srb-micr{color:#6741d9;border-color:#d0bfff;background:#f8f5ff;}
  .plan-mic{position:absolute;right:6px;top:50%;transform:translateY(-50%);width:34px;height:34px;border:none;border-radius:50%;background:#f3f0ff;color:#6741d9;cursor:pointer;display:flex;align-items:center;justify-content:center;z-index:2;}
  .plan-acts .pa-mic{color:#6741d9;border-color:#d0bfff;background:#f8f5ff;}
  @keyframes micPulse{0%{box-shadow:0 0 0 0 rgba(224,49,49,.5);}100%{box-shadow:0 0 0 10px rgba(224,49,49,0);}}
  .srb-hl{margin-top:10px;border-top:1px solid #f2f4f6;padding-top:8px;}
  .srb-hl-h{display:flex;align-items:center;gap:6px;font-size:14.5px;margin-bottom:6px;} .srb-hl-h .muted{font-size:12px;}
  .srb-hl-h button{margin-left:auto;border:1px solid #e5e8eb;background:#fff;border-radius:8px;padding:4px 10px;font-size:12.5px;font-weight:700;cursor:pointer;font-family:inherit;color:#4e5968;}
  .srb-hl-list{display:flex;flex-direction:column;gap:4px;max-height:232px;overflow-y:auto;overscroll-behavior:contain;padding-right:2px;}
  .srb-hl-r{display:flex;align-items:center;gap:6px;border:1px solid var(--border,#e5e8eb);border-radius:10px;padding:4px 6px 4px 4px;}
  .srb-hl-n{flex:1;min-width:0;text-align:left;border:none;background:transparent;font-size:14px;font-weight:600;color:#191f28;padding:6px;cursor:pointer;font-family:inherit;overflow-wrap:anywhere;}
  .srb-hl-n small{font-size:12px;color:#8b95a1;margin-left:4px;font-weight:500;}
  .srb-hl-go{flex:none;border:1px solid #d0ebff;background:#f1f8ff;color:#1864ab;border-radius:8px;padding:6px 10px;font-size:13px;font-weight:800;cursor:pointer;font-family:inherit;white-space:nowrap;}
  .srb-hl-x{flex:none;width:30px;height:30px;border:none;border-radius:50%;background:#f1f3f5;color:#868e96;cursor:pointer;}
  #micToast{position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:5000;background:rgba(33,37,41,.92);color:#fff;font-size:14.5px;padding:10px 16px;border-radius:22px;max-width:calc(100vw - 32px);text-align:center;transition:opacity .3s;pointer-events:none;box-shadow:0 4px 14px rgba(0,0,0,.3);}
  `;
  document.head.appendChild(st);
  setTimeout(() => { try { if (document.getElementById("srchRoute")) srchRouteBar(); } catch {} }, 600);
})();

// ⛽ 「오늘 광주 최저가」 띠를 버스 첫 화면이 아니라 「⛽ 주유소」 화면 맨 위로
function oilBannerRender() {
  const old = document.querySelector("#tab-easy #oilBanner"); if (old) old.remove();
  const sec = document.getElementById("tab-gas"); if (!sec) return;
  let bn = document.getElementById("oilBanner");
  if (!bn) {
    bn = document.createElement("button");
    bn.type = "button"; bn.id = "oilBanner";
    bn.onclick = () => {
      OIL.area = "all"; OIL.prod = "B027";
      try { oilChips(); oilRender(); } catch {}
      const h = document.querySelector("#oilCard .oil-hero") || document.getElementById("oilCard");
      if (h) h.scrollIntoView({ behavior: "smooth", block: "start" });
    };
  }
  if (bn.parentElement !== sec || sec.firstElementChild !== bn) sec.prepend(bn);
  oilLoad().then(() => {
    if (!OIL.data) { bn.style.display = "none"; return; }
    const all = [...OIL.byId.values()].filter(s => oilGuOf(s)), g = oilCheapest(all, "B027"), d = oilCheapest(all, "D047"), lp = oilCheapest(all, "K015");
    if (!g) { bn.style.display = "none"; return; }
    bn.style.display = "";
    bn.innerHTML = `<span class="ob-i">⛽</span><span class="ob-t"><b>오늘 광주 최저가</b> 휘발유 <em>${g.pr.B027.toLocaleString()}원</em>${d ? ` · 경유 <em>${d.pr.D047.toLocaleString()}원</em>` : ""}${lp ? ` · LPG <em>${lp.pr.K015.toLocaleString()}원</em>` : ""}<small>휘발유 최저 ${esc(g.n)} · 기준 ${oilTime()}</small></span><span class="ob-a">›</span>`;
  });
}
(() => {
  oilBannerRender();
  document.querySelectorAll('.tab-btn[data-tab="tab-gas"]').forEach(b => b.addEventListener("click", () => setTimeout(oilBannerRender, 50)));
})();

// 🧭 큰 메뉴를 바꾸면 아래 작은 메뉴(하위 메뉴)도 항상 그 메뉴 것으로 맞추기
//  - 어떤 경로로 화면이 바뀌어도(버튼·링크·뒤로가기·화면 안 버튼) 지금 보이는 화면에 맞는 큰 메뉴·작은 메뉴로 다시 그려요
(() => {
  const nav = document.getElementById("mainNav"), sub = document.getElementById("subNav");
  if (!nav || !sub) return;
  const groupOfTab = id => MAIN_NAV.find(g => g.subs.some(s => s[0] === id));
  const sync = () => {
    const act = document.querySelector(".tab-btn.active");
    const id = act && act.dataset.tab; if (!id) return;
    const g = groupOfTab(id); if (!g) return;
    nav.querySelectorAll(".mn").forEach(b => b.classList.toggle("on", b.dataset.g === g.k));
    const want = g.subs.length > 1 ? g.subs.map(s => s[0]).join(",") : "";
    const have = [...sub.querySelectorAll(".sn")].map(b => b.dataset.tab).join(",");
    if (want !== have) sub.innerHTML = g.subs.length > 1 ? g.subs.map(([t, label]) => `<button type="button" class="sn${t === id ? " on" : ""}" data-tab="${t}">${label}</button>`).join("") : "";
    else sub.querySelectorAll(".sn").forEach(b => b.classList.toggle("on", b.dataset.tab === id));
  };
  let t = null;
  const later = () => { clearTimeout(t); t = setTimeout(sync, 30); };
  // 화면(탭)이 바뀌는 모든 경우를 지켜봐요
  const mo = new MutationObserver(later);
  document.querySelectorAll(".tab-btn[data-tab]").forEach(b => mo.observe(b, { attributes: true, attributeFilter: ["class"] }));
  nav.addEventListener("click", () => setTimeout(sync, 80));
  sub.addEventListener("click", e => { const b = e.target.closest(".sn"); if (b && !b.onclick) { const tb = document.querySelector(`.tab-btn[data-tab="${b.dataset.tab}"]`); if (tb && !tb.classList.contains("active")) tb.click(); } setTimeout(sync, 80); });
  window.addEventListener("pageshow", later);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) later(); });
  sync();
})();

// 🏛 국토지리정보원 바로e맵 (배경지도·영상지도) + 장소·주소 찾기 보탬
//  - 모든 지도 오른쪽 위 ▤ 에서 「🏛 바로e맵 …」 고르기 (일반·HD·영상·영상+지명·야간·백지도·큰글씨·영문·색각)
//  - 바로e맵 타일은 EPSG:5179 좌표라서, 브라우저에서 지도 좌표(웹 메르카토르)에 맞게 바꿔 그려요
//  - 국토지리정보원 인증키는 암호화해서 넣었고 로그인해야 풀려요 (이 주소에서만 쓰이는 키)
const NGII_ENC = {"salt":"lhDEtyuIUP9d4h4S5G86Aw==","iv":"B4u7Ff8cyi1h0EPA","ct":"ArxnijBH78xJ6XGQpPtGLihnh6dMyHc32JTEvpScjJuQQt0WxM99VBpN5ilZaUarxaL1eFux3RloRw==","iter":100000};
let ngiiKeyCache = "", ngiiKeyP = null;
function ngiiKey() {
  if (ngiiKeyCache) return Promise.resolve(ngiiKeyCache);
  if (ngiiKeyP) return ngiiKeyP;
  ngiiKeyP = (async () => {
    const pass = getEncodedServiceKey();
    if (!pass) throw new Error("로그인한 뒤에 볼 수 있어요");
    const enc = new TextEncoder(), b = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
    const base = await crypto.subtle.importKey("raw", enc.encode(pass), "PBKDF2", false, ["deriveKey"]);
    const k = await crypto.subtle.deriveKey({ name: "PBKDF2", salt: b(NGII_ENC.salt), iterations: NGII_ENC.iter, hash: "SHA-256" }, base, { name: "AES-GCM", length: 256 }, false, ["decrypt"]);
    ngiiKeyCache = new TextDecoder().decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: b(NGII_ENC.iv) }, k, b(NGII_ENC.ct)));
    return ngiiKeyCache;
  })();
  ngiiKeyP.catch(() => { ngiiKeyP = null; });
  return ngiiKeyP;
}
// GRS80 TM (EPSG:5179 · UTM-K) ↔ 위경도
const NGTM = (() => {
  const A = 6378137, F = 1 / 298.257222101, E2 = 2 * F - F * F, EP2 = E2 / (1 - E2), K0 = 0.9996, LA0 = 38 * Math.PI / 180, LO0 = 127.5 * Math.PI / 180, X0 = 1e6, Y0 = 2e6;
  const e4 = E2 * E2, e6 = e4 * E2, R = Math.PI / 180;
  const Mf = p => A * ((1 - E2 / 4 - 3 * e4 / 64 - 5 * e6 / 256) * p - (3 * E2 / 8 + 3 * e4 / 32 + 45 * e6 / 1024) * Math.sin(2 * p) + (15 * e4 / 256 + 45 * e6 / 1024) * Math.sin(4 * p) - (35 * e6 / 3072) * Math.sin(6 * p));
  const M0 = Mf(LA0);
  const fwd = (lat, lng) => {
    const p = lat * R, s = Math.sin(p), c = Math.cos(p), t = Math.tan(p);
    const N = A / Math.sqrt(1 - E2 * s * s), T = t * t, C = EP2 * c * c, a = (lng * R - LO0) * c;
    return [X0 + K0 * N * (a + (1 - T + C) * a ** 3 / 6 + (5 - 18 * T + T * T + 72 * C - 58 * EP2) * a ** 5 / 120),
      Y0 + K0 * (Mf(p) - M0 + N * t * (a * a / 2 + (5 - T + 9 * C + 4 * C * C) * a ** 4 / 24 + (61 - 58 * T + T * T + 600 * C - 330 * EP2) * a ** 6 / 720))];
  };
  const inv = (X, Y) => {
    const M = M0 + (Y - Y0) / K0, mu = M / (A * (1 - E2 / 4 - 3 * e4 / 64 - 5 * e6 / 256)), e1 = (1 - Math.sqrt(1 - E2)) / (1 + Math.sqrt(1 - E2));
    const p1 = mu + (3 * e1 / 2 - 27 * e1 ** 3 / 32) * Math.sin(2 * mu) + (21 * e1 * e1 / 16 - 55 * e1 ** 4 / 32) * Math.sin(4 * mu) + (151 * e1 ** 3 / 96) * Math.sin(6 * mu) + (1097 * e1 ** 4 / 512) * Math.sin(8 * mu);
    const s = Math.sin(p1), c = Math.cos(p1), t = Math.tan(p1), C1 = EP2 * c * c, T1 = t * t, N1 = A / Math.sqrt(1 - E2 * s * s), R1 = A * (1 - E2) / Math.pow(1 - E2 * s * s, 1.5), D = (X - X0) / (N1 * K0);
    const lat = p1 - (N1 * t / R1) * (D * D / 2 - (5 + 3 * T1 + 10 * C1 - 4 * C1 * C1 - 9 * EP2) * D ** 4 / 24 + (61 + 90 * T1 + 298 * C1 + 45 * T1 * T1 - 252 * EP2 - 3 * C1 * C1) * D ** 6 / 720);
    const lng = LO0 + (D - (1 + 2 * T1 + C1) * D ** 3 / 6 + (5 - 2 * C1 + 28 * T1 - 3 * C1 * C1 + 8 * EP2 + 24 * T1 * T1) * D ** 5 / 120) / c;
    return { lat: lat / R, lng: lng / R };
  };
  return { fwd, inv };
})();
(() => {
  if (typeof L === "undefined" || !L.GridLayer) return;
  const RES = [2088.96, 1044.48, 522.24, 261.12, 130.56, 65.28, 32.64, 16.32, 8.16, 4.08, 2.04, 1.02, 0.51, 0.255]; // L05 ~ L18
  const OX = -200000, OY = 4000000;
  const img = new Map();
  const load = url => {
    let p = img.get(url);
    if (p) { img.delete(url); img.set(url, p); return p; }
    p = new Promise(res => { const i = new Image(); i.decoding = "async"; i.onload = () => res(i); i.onerror = () => res(null); i.src = url; });
    img.set(url, p);
    if (img.size > 500) img.delete(img.keys().next().value);
    return p;
  };
  const url = (key, layer, lv, col, row) => `https://map.ngii.go.kr/openapi/Gettile.do?apikey=${key}&layer=${layer}&style=korean&tilematrixset=EPSG%3A5179&Service=WMTS&Request=GetTile&Version=1.0.0&Format=image%2Fpng&TileMatrix=L${String(lv + 5).padStart(2, "0")}&TileCol=${col}&TileRow=${row}`;
  const NgLayer = L.GridLayer.extend({
    createTile(coords, done) {
      const ts = this.getTileSize(), r = Math.min(2, window.devicePixelRatio || 1);
      const cv = L.DomUtil.create("canvas", "leaflet-tile");
      cv.width = ts.x * r; cv.height = ts.y * r;
      const m = this._map, nw = coords.scaleBy(ts), z = coords.z;
      const P = (dx, dy) => { const ll = m.unproject(L.point(nw.x + dx, nw.y + dy), z); return NGTM.fwd(ll.lat, ll.lng); };
      const p0 = P(0, 0), p1 = P(ts.x, 0), p2 = P(0, ts.y), p3 = P(ts.x, ts.y);
      const a = (p1[0] - p0[0]) / ts.x, c = (p1[1] - p0[1]) / ts.x, b = (p2[0] - p0[0]) / ts.y, d = (p2[1] - p0[1]) / ts.y, det = a * d - b * c;
      const want = Math.hypot(a, c) / r;
      const maxLv = this.options.maxLv;
      let lv = RES.findIndex(x => x <= want * 1.25);
      if (lv < 0 || lv > maxLv) lv = maxLv;
      const S = 256 * RES[lv];
      const xs = [p0[0], p1[0], p2[0], p3[0]], ys = [p0[1], p1[1], p2[1], p3[1]];
      const c0 = Math.floor((Math.min(...xs) - OX) / S), c1 = Math.floor((Math.max(...xs) - OX) / S);
      const r0 = Math.floor((OY - Math.max(...ys)) / S), r1 = Math.floor((OY - Math.min(...ys)) / S);
      if ((c1 - c0 + 1) * (r1 - r0 + 1) > 16 || r0 < 0 || c0 < 0) { setTimeout(() => done(null, cv), 0); return cv; }
      ngiiKey().then(key => {
        const jobs = [];
        this.options.layers.forEach(layer => { for (let row = r0; row <= r1; row++) for (let col = c0; col <= c1; col++) jobs.push(load(url(key, layer, lv, col, row)).then(im => ({ im, col, row }))); });
        return Promise.all(jobs);
      }).then(list => {
        const ctx = cv.getContext("2d");
        ctx.imageSmoothingQuality = "high";
        list.forEach(({ im, col, row }) => {
          if (!im) return;
          const q = S / im.naturalWidth, Xl = OX + col * S, Yt = OY - row * S;
          const e = (d * (Xl - p0[0]) - b * (Yt - p0[1])) / det, f = (-c * (Xl - p0[0]) + a * (Yt - p0[1])) / det;
          ctx.setTransform(r * d * q / det, r * -c * q / det, r * b * q / det, r * -a * q / det, r * e, r * f);
          ctx.drawImage(im, 0, 0, im.naturalWidth + 0.6, im.naturalHeight + 0.6); // 이음새 안 보이게 살짝 겹치기
        });
        done(null, cv);
      }).catch(err => done(null, cv));
      return cv;
    }
  });
  const ATT = '&copy; <a href="https://map.ngii.go.kr" target="_blank">국토지리정보원</a>';
  const mk = (layers, maxLv) => new NgLayer({ layers, maxLv, tileSize: 256, minZoom: 6, maxZoom: 21, maxNativeZoom: 21, attribution: ATT, updateWhenIdle: false, keepBuffer: 3 });
  window.NG_BASES = () => ({
    "🏛 바로e맵 일반": mk(["korean_map"], 13),
    "🏛 바로e맵 HD(선명)": mk(["base_hd"], 13),
    "🏛 바로e맵 영상": mk(["satellite_map"], 11),
    "🏛 바로e맵 영상+지명": mk(["satellite_map", "hybrid_map"], 11),
    "🏛 바로e맵 야간": mk(["night_map"], 13),
    "🏛 바로e맵 백지도": mk(["white_map"], 13),
    "🏛 바로e맵 큰글씨": mk(["lowV_map"], 13),
    "🏛 바로e맵 색각": mk(["color_map"], 13),
    "🏛 바로e맵 영문": mk(["english_map"], 13)
  });
  // 모든 지도의 ▤ 바탕 지도 목록에 넣기
  const a0 = addBaseLayers;
  addBaseLayers = function (m) {
    const lc0 = L.control.layers;
    let ctl = null;
    L.control.layers = function () { const x = lc0.apply(this, arguments); if (!ctl) ctl = x; return x; };
    let out;
    try { out = a0.apply(this, arguments); } finally { L.control.layers = lc0; }
    try {
      const ng = NG_BASES(), t = m._baseTiles || (m._baseTiles = {});
      Object.entries(ng).forEach(([nm, l]) => { t[nm] = l; if (ctl) ctl.addBaseLayer(l, nm); });
      let saved = ""; try { saved = localStorage.getItem("gjbis_basemap2") || ""; } catch {}
      if (ng[saved]) {
        Object.entries(t).forEach(([nm, l]) => { if (nm !== saved && m.hasLayer(l)) m.removeLayer(l); });
        ng[saved].addTo(m);
      }
    } catch (e) { console.warn("바로e맵", e); }
    return out;
  };
})();

// 국토정보플랫폼 검색 (관심지점 · 주소 · 좌표→주소)
function ngiiSearchApi(params, ms = 4000) {
  return ngiiKey().then(key => new Promise(res => {
    const cb = "__ngs" + Math.random().toString(36).slice(2);
    const s = document.createElement("script");
    const done = v => { clearTimeout(tm); try { delete window[cb]; } catch {} s.remove(); res(v); };
    const tm = setTimeout(() => done(null), ms);
    window[cb] = d => { const h = d && d.search && d.search.header; done(h && (h.responseCode == 0 || h.responseCode == 100) ? d.search : null); };
    s.onerror = () => done(null);
    s.src = "https://map.ngii.go.kr/openapi/search.json?" + new URLSearchParams({ ...params, apikey: key, callback: cb });
    document.head.appendChild(s);
  })).catch(() => null);
}
async function ngiiPoi(q, rows = 15) {
  const k = "ng:poi:" + q;
  try { const c = typeof gjStore !== "undefined" && await gjStore.get(k, 864e5); if (c) return c; } catch {}
  const r = await ngiiSearchApi({ target: "poi", keyword: q, onePageRows: rows, currentPage: 1 });
  const list = ((r && r.contents && r.contents.poi) || []).filter(p => p.name && Number(p.x) && !/진출입시설/.test(p.typeName || "")).map(p => {
    const ll = NGTM.inv(Number(p.x), Number(p.y));
    return { id: "ng" + p.x + p.y, name: p.name, cat: String(p.typeName || "").split(">").pop().trim(), addr: p.roadAdres || String(p.jibunAdres || "").replace(/\s+/g, " ").trim(), lat: ll.lat, lng: ll.lng, src: "ngii" };
  });
  try { if (list.length && typeof gjStore !== "undefined") gjStore.set(k, list); } catch {}
  return list;
}
async function ngiiGeo(juso) {
  const r = await ngiiSearchApi({ target: "geo", juso });
  const g = r && r.contents && r.contents.geo;
  if (!g || !Number(g.x)) return null;
  const ll = NGTM.inv(Number(g.x), Number(g.y));
  return { id: "nga" + g.x + g.y, name: g.adres, cat: "주소", addr: g.adres, lat: ll.lat, lng: ll.lng, src: "ngii" };
}
async function ngiiReverse(lat, lng) {
  const [x, y] = NGTM.fwd(lat, lng);
  const r = await ngiiSearchApi({ target: "reverseGeo", x: x.toFixed(2), y: y.toFixed(2) });
  const c = (r && r.contents) || {};
  return { road: (c.road && c.road.roadAdres) || "", jibun: (c.jibun && c.jibun.jibunAdres) || "" };
}
(() => {
  // 장소 찾기: 브이월드 결과에 국토정보플랫폼 관심지점·주소를 보태기 (같은 이름·가까운 곳은 하나만)
  if (typeof vwSearch === "function") {
    const s0 = vwSearch;
    vwSearch = async function (query, center) {
      const q = String(query || "").trim();
      const isAddr = /\d/.test(q) && /(로|길|동|리|가)\s*\d/.test(q);
      const [base, ng, ga] = await Promise.all([
        Promise.resolve(s0.apply(this, arguments)).catch(() => []),
        q.length >= 2 ? ngiiPoi(q).catch(() => []) : [],
        isAddr ? ngiiGeo(q).catch(() => null) : null
      ]);
      const list = Array.isArray(base) ? base.slice() : [];
      const near = (a, b) => Math.abs(a.lat - b.lat) < 0.0015 && Math.abs(a.lng - b.lng) < 0.0018;
      const norm = s => String(s || "").replace(/\s/g, "");
      const add = x => { if (x && x.lat && !list.some(y => near(x, y) && (norm(y.name) === norm(x.name) || norm(y.addr) === norm(x.addr)))) list.push(x); };
      if (ga && !list.length) add(ga);
      let extra = (ng || []).slice();
      if (center && center.lat) extra = extra.filter(x => Math.abs(x.lat - center.lat) < 0.6 && Math.abs(x.lng - center.lng) < 0.7).concat(extra.filter(x => !(Math.abs(x.lat - center.lat) < 0.6 && Math.abs(x.lng - center.lng) < 0.7)));
      extra.forEach(add);
      if (ga) add(ga);
      const qk = norm(q);
      const exact = x => (norm(x.name) === qk || norm(x.addr).replace(/\(.*\)/g, "").endsWith(qk)) ? 0 : 1;
      if (center && center.lat) list.sort((a, b) => exact(a) - exact(b) || ((a.lat - center.lat) ** 2 + (a.lng - center.lng) ** 2) - ((b.lat - center.lat) ** 2 + (b.lng - center.lng) ** 2));
      return list;
    };
  }
  // 지도에서 누른 곳 주소: 브이월드가 비면 국토정보플랫폼으로
  if (typeof vwAddress === "function") {
    const a0 = vwAddress;
    vwAddress = async function (lat, lng) {
      let v = "";
      try { v = await a0.apply(this, arguments); } catch {}
      if (v) return v;
      try {
        const r = await ngiiReverse(lat, lng);
        return [r.road && `🏠 ${esc(r.road)}`, r.jibun && `📌 지번 ${esc(r.jibun.split(" ").slice(-2).join(" "))}`].filter(Boolean).join("<br>");
      } catch { return ""; }
    };
  }
})();

// 📐 지적(땅 경계·번지) 버튼 + 건물까지 크게 확대
//  - 모든 지도 왼쪽 도구 막대 「지적」: 켜면 지적도(필지 경계·지번)와 건물 윤곽을 겹치고, 누른 땅의 지번·지목·면적·공시지가·건물을 보여줘요 (브이월드)
//  - 모든 지도를 21단계까지 확대 (바탕 지도는 19단계 그림을 키워 보여주고, 지적·건물 선은 끝까지 선명)
const CAD_JIMOK = { 전: "전(밭)", 답: "답(논)", 과: "과수원", 목: "목장용지", 임: "임야", 광: "광천지", 염: "염전", 대: "대(대지)", 장: "공장용지", 학: "학교용지", 차: "주차장", 주: "주유소용지", 창: "창고용지", 도: "도로", 철: "철도용지", 제: "제방", 천: "하천", 구: "구거(도랑)", 유: "유지(저수지)", 양: "양어장", 수: "수도용지", 공: "공원", 체: "체육용지", 원: "유원지", 종: "종교용지", 사: "사적지", 묘: "묘지", 잡: "잡종지" };
function cadData(data, ll, geometry) {
  const k = vworldKey();
  if (!k) return Promise.resolve(null);
  return new Promise(res => {
    const cb = "__cad" + Math.random().toString(36).slice(2);
    const s = document.createElement("script");
    const done = v => { clearTimeout(tm); try { delete window[cb]; } catch {} s.remove(); res(v); };
    const tm = setTimeout(() => done(null), 8000);
    window[cb] = d => { const r = d && d.response; done(r && r.status === "OK" ? ((r.result && r.result.featureCollection && r.result.featureCollection.features) || [])[0] || null : null); };
    s.onerror = () => done(null);
    s.src = "https://api.vworld.kr/req/data?" + new URLSearchParams({ service: "data", request: "GetFeature", data, key: k, domain: location.hostname, geomFilter: `POINT(${ll.lng.toFixed(7)} ${ll.lat.toFixed(7)})`, crs: "EPSG:4326", format: "json", errorformat: "json", geometry: geometry ? "true" : "false", attribute: "true", size: "1", callback: cb });
    document.head.appendChild(s);
  });
}
function cadArea(geom) {
  // 면적(㎡): 필지 가운데 기준 평면 좌표로 바꿔 계산
  try {
    const polys = geom.type === "MultiPolygon" ? geom.coordinates : [geom.coordinates];
    const lat0 = polys[0][0][0][1] * Math.PI / 180, mx = 111320 * Math.cos(lat0), my = 110574;
    const ring = r => { let s = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) s += (r[j][0] * mx) * (r[i][1] * my) - (r[i][0] * mx) * (r[j][1] * my); return Math.abs(s) / 2; };
    return polys.reduce((t, p) => t + ring(p[0]) - p.slice(1).reduce((h, r) => h + ring(r), 0), 0);
  } catch { return 0; }
}
async function cadInfo(m, ll) {
  const S = m.__cad;
  const pop = L.popup({ maxWidth: 300, minWidth: 230, autoPanPadding: [20, 20], className: "tap-pop" }).setLatLng(ll)
    .setContent(`<div class="tap"><div class="tap-h">📐 이 땅 찾는 중...</div></div>`).openOn(m);
  const [p, b] = await Promise.all([cadData("LP_PA_CBND_BUBUN", ll, true), cadData("LT_C_SPBD", ll, false)]);
  S.hl.clearLayers();
  if (!p && !b) { pop.setContent(`<div class="tap"><div class="tap-h">📐 지적 정보를 찾지 못했어요</div><div style="font-size:12px;color:#666">브이월드 키·주소 등록을 확인하거나, 땅 위를 다시 눌러 주세요.</div></div>`); return; }
  const rows = [];
  if (p) {
    const a = p.properties || {};
    const jm = String(a.jibun || "").replace(/^[\d\-\s산]+/, "").trim();
    const area = p.geometry ? cadArea(p.geometry) : 0;
    if (p.geometry) L.geoJSON(p.geometry, { style: { color: "#e11d48", weight: 3, fillColor: "#e11d48", fillOpacity: 0.12 }, interactive: false }).addTo(S.hl);
    rows.push(["지번", esc(a.addr || "")]);
    if (jm) rows.push(["지목", esc(CAD_JIMOK[jm] || jm)]);
    if (area) rows.push(["면적", `약 ${Math.round(area).toLocaleString()}㎡ (${(area / 3.305785).toFixed(1)}평)`]);
    if (Number(a.jiga)) rows.push(["공시지가", `${Number(a.jiga).toLocaleString()}원/㎡${a.gosi_year ? ` <span style="color:#888">(${esc(a.gosi_year)}.${esc(a.gosi_month || "01")})</span>` : ""}`]);
    if (Number(a.jiga) && area) rows.push(["땅값 합계", `약 ${Math.round(Number(a.jiga) * area / 1e4).toLocaleString()}만원 <span style="color:#888">(공시지가×면적)</span>`]);
    if (a.pnu) rows.push(["PNU", `<span style="font-size:11px;color:#666">${esc(a.pnu)}</span>`]);
  }
  if (b) {
    const a = b.properties || {};
    if (a.buld_nm) rows.push(["건물", esc(a.buld_nm) + (a.buld_nm_dc ? " " + esc(a.buld_nm_dc) : "")]);
    if (a.rd_nm) rows.push(["도로명", esc([a.sigungu, a.rd_nm, a.buld_no].filter(Boolean).join(" "))]);
    if (Number(a.gro_flo_co)) rows.push(["지상층", a.gro_flo_co + "층"]);
  }
  const enc = encodeURIComponent((p && p.properties && p.properties.addr) || (b && b.properties && b.properties.buld_nm) || "선택한 곳").replace(/'/g, "%27");
  pop.setContent(`<div class="tap"><div class="tap-h">📐 땅·건물 정보</div>
    <table style="font-size:12.5px;border-collapse:collapse;width:100%">${rows.map(([k, v]) => `<tr><td style="color:#666;padding:2px 8px 2px 0;white-space:nowrap;vertical-align:top">${k}</td><td style="padding:2px 0">${v}</td></tr>`).join("")}</table>
    ${typeof poiSetPlan === "function" ? `<div style="display:flex;gap:6px;margin-top:8px"><button type="button" class="s" style="flex:1;padding:6px;border-radius:8px;border:1px solid #2563eb;background:#eff6ff;color:#1d4ed8;cursor:pointer" onclick="poiSetPlan('start', ${ll.lat}, ${ll.lng}, decodeURIComponent('${enc}'))">출발</button><button type="button" class="e" style="flex:1;padding:6px;border-radius:8px;border:1px solid #dc2626;background:#fef2f2;color:#b91c1c;cursor:pointer" onclick="poiSetPlan('end', ${ll.lat}, ${ll.lng}, decodeURIComponent('${enc}'))">도착</button></div>` : ""}
    <div style="font-size:11px;color:#999;margin-top:6px">자료: 브이월드 연속지적도·도로명주소 건물 · 참고용(법적 효력 없음)</div></div>`);
}
function cadAttach(m) {
  if (!m || m.__cad) return;
  const c = m.getContainer(); if (!c) return;
  const bar = c.querySelector(".mt-bar"); if (!bar) return;
  const S = m.__cad = { on: false, hl: L.layerGroup().addTo(m), ov: null };
  const b = document.createElement("button");
  b.type = "button"; b.className = "mt-btn mt-cad"; b.title = "지적도(땅 경계·번지)·건물 보기/끄기";
  b.innerHTML = `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 4h7v6H3zM10 4h11v9H10zM3 10h7v10H3zM10 13h6v7h-6zM16 13h5v7h-5z"/></svg><span>지적</span>`;
  const after = bar.querySelector(".mt-oil") || bar.querySelector(".mt-cctv");
  if (after && after.nextSibling) bar.insertBefore(b, after.nextSibling); else bar.appendChild(b);
  ["click", "pointerdown", "touchstart", "dblclick"].forEach(ev => b.addEventListener(ev, e => e.stopPropagation()));
  const set = on => {
    S.on = on; b.classList.toggle("on", on);
    b.style.background = on ? "#fff1f2" : ""; b.style.color = on ? "#e11d48" : "";
    if (on) {
      const k = vworldKey();
      if (!k) { S.on = false; b.classList.remove("on"); b.style.background = b.style.color = ""; if (typeof vworldAskKey === "function") vworldAskKey(); return; }
      if (!S.ov) {
        const wms = (layers, minZoom, op) => L.tileLayer.wms("https://api.vworld.kr/req/wms", { layers, styles: layers, format: "image/png", transparent: true, version: "1.3.0", uppercase: true, key: k, domain: location.hostname, minZoom, maxZoom: 21, opacity: op, attribution: '&copy; <a href="https://www.vworld.kr" target="_blank">브이월드</a>' });
        S.ov = L.layerGroup([wms("lt_c_spbd", 15, 0.7), wms("lp_pa_cbnd_bubun,lp_pa_cbnd_bonbun", 15, 0.95)]);
      }
      S.ov.addTo(m);
      if (m.getZoom() < 17) m.setZoom(18);
      try { if (typeof showToast === "function") showToast("📐 땅을 누르면 지번·지목·면적·공시지가가 나와요"); } catch {}
    } else {
      if (S.ov) m.removeLayer(S.ov);
      S.hl.clearLayers(); m.closePopup();
    }
    try { localStorage.setItem("gjbis_cad_" + (c.id || "map"), on ? "1" : ""); } catch {}
  };
  b.addEventListener("click", () => set(!S.on));
  try { if (localStorage.getItem("gjbis_cad_" + (c.id || "map")) === "1") setTimeout(() => set(true), 300); } catch {}
}
// 건물까지 크게: 모든 바탕 지도를 21단계까지 (그림이 없는 단계는 가까운 단계 그림을 키워서)
function zoomDeep(m) {
  try {
    const fix = l => {
      if (!l) return;
      if (l.eachLayer && !l.options.tileSize) { l.eachLayer(fix); return; }
      if (l.options && (l.options.maxZoom || 18) < 21) {
        if (!l.options.maxNativeZoom) l.options.maxNativeZoom = l.options.maxZoom || 18;
        l.options.maxZoom = 21;
      }
    };
    Object.values(m._baseTiles || {}).forEach(fix);
    m.eachLayer(fix);
    m.setMaxZoom(21);
  } catch {}
}
(() => {
  const st = document.createElement("style");
  st.textContent = `.mt-cad.on span{font-weight:700}`;
  document.head.appendChild(st);
  const ab = addBaseLayers;
  addBaseLayers = function (m) { const out = ab.apply(this, arguments); zoomDeep(m); setTimeout(() => { try { cadAttach(m); } catch {} }, 60); return out; };
  const sweep = () => (window.__gjMaps || []).forEach(m => { try { if (m && m._baseTiles) zoomDeep(m); cadAttach(m); } catch {} });
  sweep(); setTimeout(sweep, 1500); setTimeout(sweep, 5000);
  if (typeof mapTapInfo === "function") {
    const t0 = mapTapInfo;
    mapTapInfo = function (m, ll) { if (m && m.__cad && m.__cad.on) return cadInfo(m, ll); return t0.apply(this, arguments); };
  }
})();

// ✅ 카카오맵으로 위치 검증 + 장소 찾기 정확도 올리기
//  - 장소 찾기(길찾기·지도 검색 등)에서 카카오맵 장소 결과를 맨 앞에 두고, 브이월드·국토정보플랫폼 결과는 겹치지 않는 것만 뒤에 보태요
//  - 지도에서 누른 곳 / 지적 정보 창 아래에 「카카오맵·네이버지도에서 이 위치 확인」 링크
function kakaoReady() {
  if (window.kakao && window.kakao.maps && window.kakao.maps.LatLng && window.kakao.maps.services) return Promise.resolve(true);
  if (window.__kkReadyP) return window.__kkReadyP;
  window.__kkReadyP = new Promise(res => {
    if (window.kakao && window.kakao.maps && window.kakao.maps.LatLng) { res(true); return; } // 이미 서비스 없이 불러온 경우: 지도는 그대로 쓰기
    const s = document.createElement("script");
    s.src = `https://dapi.kakao.com/v2/maps/sdk.js?appkey=${KAKAO_JS_KEY}&autoload=false&libraries=services`;
    const to = setTimeout(() => res(false), 10000);
    s.onload = () => { try { kakao.maps.load(() => { clearTimeout(to); res(true); }); } catch { clearTimeout(to); res(false); } };
    s.onerror = () => { clearTimeout(to); res(false); };
    document.head.appendChild(s);
  }).then(ok => { if (!ok) window.__kkReadyP = null; return ok; });
  return window.__kkReadyP;
}
async function kakaoPlaces(q, center) {
  const c = center && center.lat ? center : { lat: 35.1595, lng: 126.8526 };
  const key = "kk:" + q + "|" + c.lat.toFixed(2) + "," + c.lng.toFixed(2);
  try { const v = typeof gjStore !== "undefined" && await gjStore.get(key, 864e5); if (v) return v; } catch {}
  if (!(await kakaoReady()) || !kakao.maps.services) return [];
  const ps = new kakao.maps.services.Places();
  const list = await new Promise(res => {
    const to = setTimeout(() => res([]), 5000);
    ps.keywordSearch(q, (d, st) => { clearTimeout(to); res(st === kakao.maps.services.Status.OK ? d : []); }, { location: new kakao.maps.LatLng(c.lat, c.lng), radius: 20000, size: 15 });
  });
  let out = list.map(p => ({ id: "kk" + p.id, name: p.place_name, cat: String(p.category_name || "").split(">").pop().trim(), addr: p.road_address_name || p.address_name || "", lat: +p.y, lng: +p.x, src: "kakao", url: p.place_url }));
  if (!out.length) { // 반경 밖이면 전국에서
    const all = await new Promise(res => { const to = setTimeout(() => res([]), 5000); ps.keywordSearch(q, (d, st) => { clearTimeout(to); res(st === kakao.maps.services.Status.OK ? d : []); }, { size: 10 }); });
    out = all.map(p => ({ id: "kk" + p.id, name: p.place_name, cat: String(p.category_name || "").split(">").pop().trim(), addr: p.road_address_name || p.address_name || "", lat: +p.y, lng: +p.x, src: "kakao", url: p.place_url }));
  }
  try { if (out.length && typeof gjStore !== "undefined") gjStore.set(key, out); } catch {}
  return out;
}
const verifyLinks = (lat, lng, name) => {
  const n = encodeURIComponent(name || "선택한 곳");
  return `<div class="vf-links" style="display:flex;gap:6px;margin-top:8px;font-size:12px">
    <a href="https://map.kakao.com/link/map/${n},${lat.toFixed(6)},${lng.toFixed(6)}" target="_blank" rel="noopener" style="flex:1;text-align:center;padding:5px;border-radius:8px;background:#fee500;color:#191919;text-decoration:none;font-weight:600">카카오맵에서 확인</a>
    <a href="https://map.naver.com/p?c=${lng.toFixed(6)},${lat.toFixed(6)},18,0,0,0,dh" target="_blank" rel="noopener" style="flex:1;text-align:center;padding:5px;border-radius:8px;background:#03c75a;color:#fff;text-decoration:none;font-weight:600">네이버지도에서 확인</a></div>`;
};
(() => {
  if (typeof vwSearch === "function") {
    const s0 = vwSearch;
    vwSearch = async function (query, center) {
      const q = String(query || "").trim();
      const [kk, base] = await Promise.all([q.length >= 2 ? kakaoPlaces(q, center).catch(() => []) : [], Promise.resolve(s0.apply(this, arguments)).catch(() => [])]);
      if (!kk.length) return base;
      const norm = s => String(s || "").replace(/\s/g, "");
      const near = (a, b) => Math.abs(a.lat - b.lat) < 0.003 && Math.abs(a.lng - b.lng) < 0.0035;
      const list = kk.slice();
      (base || []).forEach(x => { if (x && x.lat && !list.some(y => near(x, y) && (norm(y.name).includes(norm(x.name)) || norm(x.name).includes(norm(y.name)) || norm(y.addr) === norm(x.addr)))) list.push(x); });
      return list;
    };
  }
  // 지도에서 누른 곳 정보 창 아래에 검증 링크
  if (typeof mapTapInfo === "function") {
    const t0 = mapTapInfo;
    mapTapInfo = async function (m, ll) {
      const r = await t0.apply(this, arguments);
      try {
        const pop = m && m._popup, el = pop && pop.getElement && pop.getElement();
        const box = el && el.querySelector(".tap");
        if (box && !box.querySelector(".vf-links")) {
          const nm = (box.querySelector(".tap-h") || {}).textContent || "";
          box.insertAdjacentHTML("beforeend", verifyLinks(ll.lat, ll.lng, nm.replace(/^[^\w가-힣]+/, "").slice(0, 30)));
          pop.update();
        }
      } catch {}
      return r;
    };
  }
  if (typeof cadInfo === "function") {
    const c0 = cadInfo;
    cadInfo = async function (m, ll) {
      const r = await c0.apply(this, arguments);
      try {
        const pop = m && m._popup, el = pop && pop.getElement && pop.getElement(), box = el && el.querySelector(".tap");
        if (box && !box.querySelector(".vf-links")) { box.insertAdjacentHTML("beforeend", verifyLinks(ll.lat, ll.lng, "선택한 땅")); pop.update(); }
      } catch {}
      return r;
    };
  }
})();

// ✅ 위치 확인 링크가 정보 창이 다시 그려질 때 사라지지 않게 (내용 자체에 붙이기)
(() => {
  const addLinks = (m, ll, name) => {
    try {
      const pop = m && m._popup;
      if (!pop || !pop.getContent) return;
      const c = pop.getContent();
      if (typeof c !== "string" || c.includes("vf-links")) return;
      let nm = name;
      if (!nm) { const t = /class="tap-h">([^<]*)</.exec(c); nm = t ? t[1].replace(/^[^\w가-힣]+/, "").slice(0, 30) : ""; }
      pop.setContent(c + verifyLinks(ll.lat, ll.lng, nm));
    } catch {}
  };
  if (typeof mapTapInfo === "function") {
    const t0 = mapTapInfo;
    mapTapInfo = async function (m, ll) {
      const r = await t0.apply(this, arguments);
      const cad = m && m.__cad && m.__cad.on;
      addLinks(m, ll, cad ? "선택한 땅" : "");
      return r;
    };
  }
})();

// 🏞 국립공원 주차장 · 개요 (국립공원공단 · 공공데이터포털)
//  - 「🚦 교통·주차」 화면에 카드: 공원 고르기(무등산 먼저) → 개요(면적·탐방객·붐비는 달·탐방로·주차면) + 주차장 목록·지도·길찾기
//  - 주차장 자료에는 좌표가 없어서 주소(카카오 주소 검색)와 카카오 장소 이름으로 위치를 찾아요 (찾은 위치는 30일 저장)
const NP = { lots: null, ov: null, park: "", map: null, layer: null, p: null };
const NP_FIRST = ["무등산", "내장산", "월출산", "지리산", "다도해해상", "변산반도", "덕유산", "한려해상"];
function npFetch() {
  if (NP.p) return NP.p;
  NP.p = (async () => {
    const get = async (svc, op, key) => {
      try { const c = typeof gjStore !== "undefined" && await gjStore.get(key, 7 * 864e5); if (c) return c; } catch {}
      const k = getEncodedServiceKey();
      if (!k) throw new Error("로그인한 뒤에 볼 수 있어요");
      const r = await fetch(`https://apis.data.go.kr/B553991/${svc}/${op}?serviceKey=${k}&pageNo=1&numOfRows=1000&type=json`);
      const j = await r.json();
      const h = j && j.response && j.response.header;
      if (!h || h.resultCode !== "00") throw new Error((h && h.resultMsg) || "자료를 받지 못했어요");
      let it = (j.response.body.items && j.response.body.items.item) || [];
      if (!Array.isArray(it)) it = [it];
      try { if (it.length && typeof gjStore !== "undefined") gjStore.set(key, it); } catch {}
      return it;
    };
    const [lots, ov] = await Promise.all([get("ParkingLotService", "getParkingLot", "np:lots"), get("ParkOverviewService", "getParkOverview", "np:ov")]);
    NP.lots = lots; NP.ov = ov;
    return NP;
  })();
  NP.p.catch(() => { NP.p = null; });
  return NP.p;
}
async function npGeo(x) {
  const key = "np:geo:" + x.recordId;
  try { const c = typeof gjStore !== "undefined" && await gjStore.get(key, 30 * 864e5); if (c) return c; } catch {}
  if (!(await kakaoReady()) || !kakao.maps.services) return null;
  const gc = new kakao.maps.services.Geocoder(), ps = new kakao.maps.services.Places();
  const addr = String(x.address || "").replace(/\s*(일원|일대|부근|인근|주변|외\s*\d*필지).*$/, "").trim();
  const a = addr ? await new Promise(res => gc.addressSearch(addr, (d, st) => res(st === kakao.maps.services.Status.OK && d[0] ? { lat: +d[0].y, lng: +d[0].x } : null))) : null;
  const nm = String(x.parkingName || "").replace(/\s+/g, " ").replace(/\s*(대형|소형|주차장)$/, "").trim();
  const kw = q => new Promise(res => ps.keywordSearch(q, (d, st) => res(st === kakao.maps.services.Status.OK ? d : []), { size: 5 }));
  let k = (await kw(`${x.parkName} ${nm} 주차장`)).filter(p => /주차/.test(p.category_name + p.place_name))[0];
  let kp = k ? { lat: +k.y, lng: +k.x } : null;
  const far = (p, q) => Math.abs(p.lat - q.lat) > 0.014 || Math.abs(p.lng - q.lng) > 0.017; // 약 1.5km
  let g = null;
  if (a && kp) g = far(a, kp) ? a : kp; else g = kp || a;
  if (!g) { const k2 = (await kw(`${x.parkName}국립공원 ${nm}`))[0]; if (k2) g = { lat: +k2.y, lng: +k2.x }; }
  if (g) try { if (typeof gjStore !== "undefined") gjStore.set(key, g); } catch {}
  return g;
}
function npParks() {
  const names = [...new Set([...(NP.ov || []).map(o => o.parkName), ...(NP.lots || []).map(l => l.parkName)])];
  return names.sort((a, b) => { const ia = NP_FIRST.indexOf(a), ib = NP_FIRST.indexOf(b); return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib) || a.localeCompare(b, "ko"); });
}
function npOverviewHtml(o, lots) {
  if (!o) return "";
  const n = v => Number(v || 0).toLocaleString();
  const sp = lots.reduce((t, l) => t + (+l.totalSpaces || 0), 0);
  const cell = (k, v) => `<div class="np-c"><div class="np-k">${k}</div><div class="np-v">${v}</div></div>`;
  return `<div class="np-ov">
    ${cell("지정", `${o.designationOrder ? o.designationOrder + "번째 · " : ""}${esc(o.designatedOn || "")}`)}
    ${cell("지역 · 면적", `${esc(String(o.regions || "").split("|").join("·"))} · ${n(o.areaKm2)}㎢`)}
    ${cell(`탐방객(${esc(o.year || "")}년)`, `${n(o.annualVisitors)}명`)}
    ${cell("가장 붐비는 달", `${o.peakMonth}월 · 하루 약 ${n(Math.round(o.peakAvgDailyVisitors))}명`)}
    ${cell("한가한 달", `${o.quietMonth}월 · 하루 약 ${n(Math.round(o.quietAvgDailyVisitors))}명`)}
    ${cell("탐방로", `${n(o.trailSections)}구간 · ${n(o.trailKm)}km`)}
    ${cell("주차장", `${n(o.parkingLots || lots.length)}곳 · ${n(o.parkingSpaces || sp)}면`)}
    ${cell("화장실 · 지원센터", `${n(o.restrooms)}곳 · ${n((+o.visitorSupportCenters || 0) + (+o.visitorInfoOffices || 0))}곳`)}
  </div>
  ${o.peakMonth ? `<p class="muted" style="font-size:12px;margin:4px 0 0;">💡 ${o.peakMonth}월 주말은 주차장이 일찍 차요. 붐비는 달엔 버스나 이른 시간 방문을 권해요.</p>` : ""}`;
}
async function npRender() {
  const box = document.getElementById("npBox"), sel = document.getElementById("npSel");
  if (!box || !sel) return;
  box.innerHTML = `<p class="muted">국립공원 자료를 불러오는 중…</p>`;
  try { await npFetch(); } catch (e) { box.innerHTML = `<p class="error">불러오지 못했어요: ${esc(e.message)}</p>`; return; }
  if (!sel.options.length) {
    sel.innerHTML = npParks().map(p => `<option value="${esc(p)}">${esc(p)}${p === "무등산" ? " (광주)" : ""}</option>`).join("");
    let saved = "무등산"; try { saved = localStorage.getItem("gjbis_np_park") || "무등산"; } catch {}
    sel.value = npParks().includes(saved) ? saved : npParks()[0];
  }
  const park = NP.park = sel.value;
  try { localStorage.setItem("gjbis_np_park", park); } catch {}
  const lots = (NP.lots || []).filter(l => l.parkName === park).sort((a, b) => (+b.totalSpaces || 0) - (+a.totalSpaces || 0));
  const o = (NP.ov || []).find(x => x.parkName === park);
  const asOf = (lots[0] && lots[0].asOf) || (o && o.asOf) || "";
  box.innerHTML = `${npOverviewHtml(o, lots)}
    <h3 style="font-size:15px;margin:12px 0 6px;">🅿️ ${esc(park)} 주차장 ${lots.length}곳 <span class="muted" style="font-size:12px;font-weight:500;">${asOf ? esc(asOf) + " 기준" : ""} · 많은 순</span></h3>
    <div id="npMap" style="height:300px;border-radius:12px;overflow:hidden;margin-bottom:8px;"></div>
    <div class="np-list">${lots.map((l, i) => `<div class="np-row" data-i="${i}">
      <div class="np-main"><b>${esc(String(l.parkingName).replace(/\s+/g, " "))}</b> <span class="np-sp">${(+l.totalSpaces || 0).toLocaleString()}면</span>
        <div class="np-sub">${esc(l.address || "")}${l.office ? ` · ${esc(l.office)}사무소` : ""}</div>
        <div class="np-sub">${+l.largeSpaces ? `대형 ${l.largeSpaces}` : ""}${+l.largeSpaces && +l.smallSpaces ? " · " : ""}${+l.smallSpaces ? `소형 ${l.smallSpaces}` : ""}${+l.areaM2 ? ` · ${(+l.areaM2).toLocaleString()}㎡` : ""}</div></div>
      <div class="np-btns"><button type="button" data-a="map">지도</button><button type="button" data-a="go">길찾기</button></div></div>`).join("") || `<p class="muted">주차장 자료가 없어요.</p>`}</div>
    <p class="muted" style="font-size:11px;margin-top:6px;">자료: 국립공원공단(공공데이터포털) · 위치는 주소로 찾은 대략 위치예요. 요금·운영 시간은 현장 안내를 확인해 주세요.</p>`;
  // 지도
  const el = document.getElementById("npMap");
  if (NP.map) { try { NP.map.remove(); } catch {} NP.map = null; }
  const m = NP.map = L.map(el, { zoomControl: true }).setView([35.13, 126.99], 12);
  try { addBaseLayers(m); } catch {}
  [200, 600, 1500].forEach(t => setTimeout(() => { try { m.invalidateSize(); } catch {} }, t));
  const g = NP.layer = L.featureGroup().addTo(m);
  const pts = [];
  const mk = {};
  for (let i = 0; i < lots.length; i++) {
    const l = lots[i];
    npGeo(l).then(p => {
      if (!p || NP.park !== park) return;
      const nm = String(l.parkingName).replace(/\s+/g, " ");
      mk[i] = L.marker([p.lat, p.lng], { icon: L.divIcon({ className: "np-pin", html: `<span>🅿️ ${esc(nm)} <b>${+l.totalSpaces || ""}</b></span>`, iconSize: null, iconAnchor: [14, 14] }) })
        .bindPopup(`<b>${esc(park)} · ${esc(nm)}</b><br>${esc(l.address || "")}<br>총 ${(+l.totalSpaces || 0).toLocaleString()}면${+l.largeSpaces ? ` (대형 ${l.largeSpaces})` : ""}
          <div style="display:flex;gap:6px;margin-top:6px"><button type="button" onclick="poiSetPlan('end', ${p.lat}, ${p.lng}, '${esc(park + " " + nm + " 주차장").replace(/'/g, "")}')">🚗 여기로 길찾기</button></div>${typeof verifyLinks === "function" ? verifyLinks(p.lat, p.lng, park + " " + nm + " 주차장") : ""}`).addTo(g);
      l.__p = p; pts.push([p.lat, p.lng]);
      if (pts.length === 1) m.setView(pts[0], 14); else m.fitBounds(L.latLngBounds(pts).pad(0.25), { maxZoom: 15 });
    }).catch(() => {});
  }
  box.querySelectorAll(".np-row").forEach(row => {
    const i = +row.dataset.i, l = lots[i];
    row.querySelectorAll("button").forEach(b => b.onclick = async () => {
      const p = l.__p || await npGeo(l);
      if (!p) { alert("이 주차장 위치를 찾지 못했어요"); return; }
      const nm = `${park} ${String(l.parkingName).replace(/\s+/g, " ")} 주차장`;
      if (b.dataset.a === "go") { if (typeof poiSetPlan === "function") poiSetPlan("end", p.lat, p.lng, nm); return; }
      el.scrollIntoView({ behavior: "smooth", block: "center" });
      m.setView([p.lat, p.lng], 17); if (mk[i]) mk[i].openPopup();
    });
  });
}
(() => {
  const st = document.createElement("style");
  st.textContent = `
  .np-ov{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:6px;}
  .np-c{background:#f8f9fa;border-radius:10px;padding:7px 9px;}
  .np-k{font-size:11.5px;color:#868e96;} .np-v{font-size:13.5px;font-weight:700;color:#212529;}
  .np-row{display:flex;gap:8px;align-items:center;padding:8px 2px;border-bottom:1px solid #f1f3f5;}
  .np-main{flex:1;min-width:0;} .np-sp{color:#1971c2;font-weight:800;margin-left:4px;}
  .np-sub{font-size:12px;color:#868e96;}
  .np-btns{display:flex;gap:4px;flex-shrink:0;} .np-btns button{padding:6px 9px;border-radius:8px;border:1px solid #dee2e6;background:#fff;cursor:pointer;font-size:12.5px;}
  .np-btns button[data-a=go]{background:#e7f5ff;border-color:#74c0fc;color:#1864ab;font-weight:700;}
  .np-pin span{display:inline-block;white-space:nowrap;background:#fff;border:2px solid #1971c2;border-radius:14px;padding:2px 7px;font-size:12px;box-shadow:0 1px 4px rgba(0,0,0,.3);}
  .np-pin b{color:#1971c2;}
  `;
  document.head.appendChild(st);
  const sec = document.getElementById("tab-cits");
  if (!sec || document.getElementById("npCard")) return;
  const card = document.createElement("div");
  card.className = "card"; card.id = "npCard";
  card.innerHTML = `<h2 style="margin-top:0;font-size:18px;">🏞 국립공원 주차장·개요 <span class="muted" style="font-size:12px;font-weight:600;">국립공원공단</span></h2>
    <select id="npSel" style="width:100%;box-sizing:border-box;padding:8px;border-radius:10px;font-size:15px;"></select>
    <div id="npBox" style="margin-top:8px;"><p class="muted">「🚦 교통·주차」를 열면 불러와요.</p></div>`;
  const after = document.getElementById("tcsCard") || document.getElementById("exCard");
  if (after) after.after(card); else sec.appendChild(card);
  card.querySelector("#npSel").addEventListener("change", npRender);
  let done = false;
  const open = () => { if (!done) { done = true; setTimeout(npRender, 50); } };
  document.querySelectorAll('.tab-btn[data-tab="tab-cits"]').forEach(b => b.addEventListener("click", open));
  if (!sec.classList.contains("hidden")) open();
  try { new MutationObserver(() => { if (!sec.classList.contains("hidden")) open(); }).observe(sec, { attributes: true, attributeFilter: ["class", "style"] }); } catch {}
})();

// 🗑 「🔎 지도 검색」 메뉴 없애기 (지도·길찾기 하위 메뉴에서 빼고, 지도 검색 화면이 열려 있었으면 길찾기로)
(() => {
  const ID = "tab-msearch";
  const g = typeof MAIN_NAV !== "undefined" && MAIN_NAV.find(x => x.k === "map");
  if (g) {
    g.subs = g.subs.filter(s => s[0] !== ID);
    g.d = String(g.d || "").replace(/지도 검색·?/g, "").replace(/·$/, "") || "길찾기·내 위치";
    const d = document.querySelector('#mainNav .mn[data-g="map"] .d');
    if (d) d.textContent = g.d;
  }
  const st = document.createElement("style");
  st.textContent = `.tab-btn[data-tab="${ID}"], #subNav .sn[data-tab="${ID}"]{display:none !important;}`;
  document.head.appendChild(st);
  try {
    if (localStorage.getItem("gjbis_nav_tab") === ID) localStorage.setItem("gjbis_nav_tab", "tab-shortest");
    const last = JSON.parse(localStorage.getItem("gjbis_nav_last") || "{}");
    if (last.map === ID) { last.map = "tab-shortest"; localStorage.setItem("gjbis_nav_last", JSON.stringify(last)); }
  } catch {}
  const fix = () => {
    const act = document.querySelector(".tab-btn.active");
    if (act && act.dataset.tab === ID) { const b = document.querySelector('.tab-btn[data-tab="tab-shortest"]'); if (b) b.click(); return; }
    const sub = document.getElementById("subNav");
    if (sub && g && act && g.subs.some(s => s[0] === act.dataset.tab)) sub.innerHTML = g.subs.length > 1 ? g.subs.map(([id, label]) => `<button type="button" class="sn${id === act.dataset.tab ? " on" : ""}" data-tab="${id}">${label}</button>`).join("") : "";
  };
  fix(); setTimeout(fix, 300); setTimeout(fix, 1500);
})();

// 🚻 개방·공중화장실 (행정안전부 공중화장실정보 · 광주와 나주·담양·화순·장성 1,999곳)
//  - 모든 지도 왼쪽 도구 「화장실」: 보고 있는 곳의 화장실을 지도에 표시 + 가까운 순 목록(지금 열림·장애인·기저귀 거르기)
//  - 원자료에 좌표가 없어서 주소를 브이월드 주소 검색으로 바꿔 넣었어요 (toilets.json)
const WC = { d: null, p: null };
function wcLoad() {
  if (WC.p) return WC.p;
  WC.p = fetch("toilets.json?v=20270101b", { cache: "force-cache" }).then(r => r.json()).then(j => {
    WC.asOf = j.asOf;
    WC.d = j.d.map((x, i) => ({ i, n: x[0], t: x[1], a: x[2], j: x[3], h: x[4], c: String(x[5]).split(",").map(Number), f: x[6], p: x[7], o: x[8], ow: x[9], lat: x[10] / 1e5, lng: x[11] / 1e5, ap: x[12] }));
    return WC.d;
  });
  WC.p.catch(() => { WC.p = null; });
  return WC.p;
}
const WC_TYPE = ["공중화장실", "개방화장실", "이동화장실", "간이화장실"];
// 지금 열려 있는지: true / false / null(알 수 없음)
function wcOpenNow(x, now = new Date()) {
  const h = String(x.h || "");
  if (/24\s*시간|상시/.test(h)) return true;
  const m = h.match(/(\d{1,2}):?(\d{2})?\s*~\s*(\d{1,2}):?(\d{2})?/);
  if (!m) return null;
  const wd = now.getDay();
  if (/평일/.test(h) && !/주말|토요일|일요일|토\s*[·,~\-]\s*일/.test(h) && (wd === 0 || wd === 6)) return false;
  if (/일요일\s*(폐쇄|휴무)/.test(h) && wd === 0) return false;
  const a = +m[1] * 60 + +(m[2] || 0), b = +m[3] * 60 + +(m[4] || 0), t = now.getHours() * 60 + now.getMinutes();
  return b > a ? (t >= a && t < b) : (t >= a || t < b);
}
const wcDist = (a, b) => { const R = 6371000, r = Math.PI / 180, dl = (b.lat - a.lat) * r, dg = (b.lng - a.lng) * r; return 2 * R * Math.asin(Math.sqrt(Math.sin(dl / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dg / 2) ** 2)); };
const wcDistTxt = m => m < 1000 ? Math.round(m) + "m" : (m / 1000).toFixed(1) + "km";
function wcPopup(x, from) {
  const o = wcOpenNow(x);
  const [md, mu, dis, fd, fdis, kid] = x.c;
  const badge = (on, t) => on ? `<span class="wc-b">${t}</span>` : "";
  const nm = encodeURIComponent(x.n).replace(/'/g, "%27");
  return `<div class="tap wc-pop"><div class="tap-h">🚻 ${esc(x.n)}</div>
    <div style="font-size:12px;color:#666;margin-bottom:4px">${WC_TYPE[x.t] || ""}${x.ow ? " · " + esc(x.ow) : ""}${from ? " · 여기서 " + wcDistTxt(wcDist(from, x)) : ""}</div>
    <div style="font-size:13px;margin-bottom:4px"><b style="color:${o === true ? "#2b8a3e" : o === false ? "#c92a2a" : "#868e96"}">${o === true ? "● 지금 열려 있어요" : o === false ? "● 지금은 닫혀 있어요" : "● 개방 시간 확인 필요"}</b> <span style="color:#555">${esc(x.h || "시간 정보 없음")}</span></div>
    <div style="font-size:12.5px;color:#333">${esc(x.a || x.j)}</div>
    <div style="font-size:12.5px;margin:6px 0 2px">🚹 대변기 ${md} · 소변기 ${mu} &nbsp; 🚺 대변기 ${fd}</div>
    <div>${badge(dis + fdis > 0, "♿ 장애인 칸 " + (dis + fdis))}${badge(kid > 0, "🧒 어린이 " + kid)}${badge(x.f & 1, "🍼 기저귀교환대")}${badge(x.f & 2, "🚨 비상벨")}${badge(x.f & 4, "📹 입구 CCTV")}</div>
    ${x.o || x.p ? `<div style="font-size:12px;color:#666;margin-top:4px">관리: ${esc(x.o || "")}${x.p ? ` · <a href="tel:${esc(x.p)}">${esc(x.p.replace(/^(02|0\d{2})(\d{3,4})(\d{4})$/, "$1-$2-$3"))}</a>` : ""}</div>` : ""}
    ${x.ap ? `<div style="font-size:11px;color:#e8590c;margin-top:3px">※ 주소가 자세하지 않아 동네 위치로 표시했어요</div>` : ""}
    ${typeof poiSetPlan === "function" ? `<div style="display:flex;gap:6px;margin-top:8px"><button type="button" class="wc-go" onclick="poiSetPlan('end', ${x.lat}, ${x.lng}, '${nm}')">🚶 여기로 길찾기</button></div>` : ""}
    ${typeof verifyLinks === "function" ? verifyLinks(x.lat, x.lng, x.n) : ""}
    <div style="font-size:10.5px;color:#aaa;margin-top:4px">자료: 행정안전부 공중화장실정보(${esc(WC.asOf || "")})</div></div>`;
}
function wcAttach(m) {
  if (!m || m.__wc) return;
  const c = m.getContainer(); if (!c) return;
  const bar = c.querySelector(".mt-bar"); if (!bar) return;
  const S = m.__wc = { on: false, layer: L.layerGroup(), panel: null, filt: { open: false, dis: false, baby: false }, mk: new Map() };
  const b = document.createElement("button");
  b.type = "button"; b.className = "mt-btn mt-wc"; b.title = "개방·공중화장실 보기/끄기";
  b.innerHTML = `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="7" cy="4.5" r="1.8"/><circle cx="17" cy="4.5" r="1.8"/><path d="M5 9h4v6H8v6H6v-6H5zM15.5 9h3l2 7h-2v5h-3v-5h-2z"/><path d="M12 3v18"/></svg><span>화장실</span>`;
  const after = bar.querySelector(".mt-cad") || bar.querySelector(".mt-oil") || bar.querySelector(".mt-cctv");
  if (after && after.nextSibling) bar.insertBefore(b, after.nextSibling); else bar.appendChild(b);
  ["click", "pointerdown", "touchstart", "dblclick", "mousedown"].forEach(ev => b.addEventListener(ev, e => e.stopPropagation()));
  const pass = x => (!S.filt.open || wcOpenNow(x) === true) && (!S.filt.dis || x.c[2] + x.c[4] > 0) && (!S.filt.baby || (x.f & 1));
  const icon = x => { const o = wcOpenNow(x); return L.divIcon({ className: "wc-pin", html: `<span class="${o === true ? "op" : o === false ? "cl" : "un"}">🚻</span>`, iconSize: [26, 26], iconAnchor: [13, 13] }); };
  const draw = async () => {
    if (!S.on) return;
    await wcLoad();
    if (!S.on) return;
    const z = m.getZoom(), bb = m.getBounds().pad(0.15), ctr = m.getCenter();
    S.layer.clearLayers(); S.mk.clear();
    const vis = z >= 13 ? WC.d.filter(x => bb.contains([x.lat, x.lng]) && pass(x)) : [];
    vis.slice(0, 400).forEach(x => {
      const mk = L.marker([x.lat, x.lng], { icon: icon(x), zIndexOffset: 500 }).bindPopup(() => wcPopup(x, m.__wcFrom || ctr), { maxWidth: 300, minWidth: 230, className: "tap-pop" });
      mk.addTo(S.layer); S.mk.set(x.i, mk);
    });
    // 가까운 순 목록 (지도 가운데 기준)
    const near = WC.d.filter(pass).map(x => [x, wcDist(ctr, x)]).sort((a, b2) => a[1] - b2[1]).slice(0, 6);
    if (S.panel) {
      S.panel.querySelector(".wc-list").innerHTML = near.length ? near.map(([x, d]) => { const o = wcOpenNow(x); return `<button type="button" class="wc-it" data-i="${x.i}"><span class="dot ${o === true ? "op" : o === false ? "cl" : "un"}"></span><b>${esc(x.n)}</b><span class="dd">${wcDistTxt(d)}</span><span class="hh">${esc(x.h || "")}${x.c[2] + x.c[4] > 0 ? " · ♿" : ""}${x.f & 1 ? " · 🍼" : ""}</span></button>`; }).join("") : `<p class="muted" style="margin:6px">조건에 맞는 화장실이 없어요</p>`;
      S.panel.querySelector(".wc-cnt").textContent = z >= 13 ? `지도에 ${vis.length}곳` : "확대하면 지도에 표시돼요";
    }
  };
  const mkPanel = () => {
    const p = S.panel = L.DomUtil.create("div", "wc-panel", c);
    p.innerHTML = `<div class="wc-hd"><b>🚻 가까운 화장실</b><span class="wc-cnt"></span><button type="button" class="wc-x" title="닫기">✕</button></div>
      <div class="wc-f"><button type="button" data-f="open">지금 열림</button><button type="button" data-f="dis">♿ 장애인</button><button type="button" data-f="baby">🍼 기저귀</button><button type="button" data-f="me">📍 내 위치</button></div>
      <div class="wc-list"></div>`;
    L.DomEvent.disableClickPropagation(p); L.DomEvent.disableScrollPropagation(p);
    p.querySelector(".wc-x").onclick = () => set(false);
    p.querySelectorAll("[data-f]").forEach(x => x.onclick = () => {
      const f = x.dataset.f;
      if (f === "me") {
        if (!navigator.geolocation) return;
        x.textContent = "📍 찾는 중…";
        navigator.geolocation.getCurrentPosition(pos => { x.textContent = "📍 내 위치"; const ll = L.latLng(pos.coords.latitude, pos.coords.longitude); m.__wcFrom = ll; m.setView(ll, Math.max(m.getZoom(), 16)); }, () => { x.textContent = "📍 내 위치"; alert("내 위치를 찾지 못했어요"); }, { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 });
        return;
      }
      S.filt[f] = !S.filt[f]; x.classList.toggle("on", S.filt[f]); draw();
    });
    p.querySelector(".wc-list").addEventListener("click", e => {
      const it = e.target.closest(".wc-it"); if (!it) return;
      const x = WC.d[+it.dataset.i];
      m.setView([x.lat, x.lng], Math.max(m.getZoom(), 17));
      setTimeout(() => { const mk = S.mk.get(x.i); if (mk) mk.openPopup(); else L.popup({ maxWidth: 300, className: "tap-pop" }).setLatLng([x.lat, x.lng]).setContent(wcPopup(x, m.__wcFrom)).openOn(m); }, 350);
    });
  };
  let tmr = null;
  const onMove = () => { clearTimeout(tmr); tmr = setTimeout(draw, 250); };
  const set = on => {
    S.on = on; b.classList.toggle("on", on);
    b.style.background = on ? "#e6fcf5" : ""; b.style.color = on ? "#0c8599" : "";
    if (on) {
      S.layer.addTo(m); if (!S.panel) mkPanel(); S.panel.style.display = "";
      if (m.getZoom() < 14) m.setZoom(15);
      m.on("moveend", onMove); draw();
    } else {
      m.off("moveend", onMove); m.removeLayer(S.layer); if (S.panel) S.panel.style.display = "none";
    }
    try { localStorage.setItem("gjbis_wc_" + (c.id || "map"), on ? "1" : ""); } catch {}
  };
  b.addEventListener("click", () => set(!S.on));
  try { if (localStorage.getItem("gjbis_wc_" + (c.id || "map")) === "1") setTimeout(() => set(true), 400); } catch {}
}
(() => {
  const st = document.createElement("style");
  st.textContent = `
  .wc-pin span{display:flex;align-items:center;justify-content:center;width:26px;height:26px;border-radius:50%;background:#fff;border:2.5px solid #0c8599;font-size:14px;box-shadow:0 1px 4px rgba(0,0,0,.35);}
  .wc-pin span.cl{border-color:#adb5bd;filter:grayscale(1);opacity:.75;} .wc-pin span.un{border-color:#74c0fc;}
  .wc-b{display:inline-block;background:#f1f3f5;border-radius:10px;padding:2px 7px;margin:2px 3px 0 0;font-size:11.5px;}
  .wc-go{flex:1;padding:7px;border-radius:8px;border:1px solid #0c8599;background:#e6fcf5;color:#0b7285;font-weight:700;cursor:pointer;}
  .wc-panel{position:absolute;right:10px;bottom:28px;z-index:800;width:270px;max-width:calc(100% - 90px);background:#fff;border-radius:14px;box-shadow:0 2px 12px rgba(0,0,0,.25);padding:8px;font-size:13px;}
  .wc-hd{display:flex;align-items:center;gap:6px;margin-bottom:6px;} .wc-hd b{font-size:14px;} .wc-cnt{flex:1;font-size:11.5px;color:#868e96;}
  .wc-x{border:none;background:#f1f3f5;border-radius:50%;width:24px;height:24px;cursor:pointer;}
  .wc-f{display:flex;flex-wrap:wrap;gap:4px;margin-bottom:6px;} .wc-f button{border:1px solid #dee2e6;background:#fff;border-radius:14px;padding:3px 8px;font-size:12px;cursor:pointer;}
  .wc-f button.on{background:#0c8599;border-color:#0c8599;color:#fff;font-weight:700;}
  .wc-list{max-height:210px;overflow:auto;}
  .wc-it{display:grid;grid-template-columns:12px 1fr auto;gap:2px 6px;align-items:center;width:100%;text-align:left;border:none;background:none;border-bottom:1px solid #f1f3f5;padding:6px 2px;cursor:pointer;}
  .wc-it:hover{background:#f8f9fa;} .wc-it b{font-size:13px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;} .wc-it .dd{font-size:12px;color:#0b7285;font-weight:700;}
  .wc-it .hh{grid-column:2/4;font-size:11.5px;color:#868e96;}
  .wc-it .dot{width:9px;height:9px;border-radius:50%;background:#74c0fc;} .wc-it .dot.op{background:#2b8a3e;} .wc-it .dot.cl{background:#adb5bd;}
  @media (max-width:560px){.wc-panel{left:66px;right:8px;width:auto;max-width:none;bottom:22px;} .wc-list{max-height:150px;}}
  `;
  document.head.appendChild(st);
  const ab = addBaseLayers;
  addBaseLayers = function (m) { const out = ab.apply(this, arguments); setTimeout(() => { try { wcAttach(m); } catch {} }, 80); return out; };
  const sweep = () => (window.__gjMaps || []).forEach(m => { try { wcAttach(m); } catch {} });
  sweep(); setTimeout(sweep, 1500); setTimeout(sweep, 5000);
})();

// 📶 무료 와이파이 (행정안전부 무료와이파이정보 · 매일 갱신, 2일 전 기준)
//  - 모든 지도 왼쪽 도구 「와이파이」: 광주 5개 구와 나주·담양·화순·장성의 공공 와이파이를 지도에 표시 + 가까운 순 목록
//  - 같은 자리의 여러 AP는 한 표시로 묶어요 (예: AP 6개) · 자료는 하루 동안 저장해 두고 바로 보여 줘요
const WF = { d: null, g: null, p: null, at: "" };
const WF_AREA = ["동구", "서구", "남구", "북구", "광산구", "나주시", "담양군", "화순군", "장성군"];
function wfLoad() {
  if (WF.p) return WF.p;
  WF.p = (async () => {
    let raw = null;
    try { raw = typeof gjStore !== "undefined" && await gjStore.get("wifi:gj2", 864e5); } catch {}
    if (!raw) {
      const k = getEncodedServiceKey();
      if (!k) throw new Error("로그인한 뒤에 볼 수 있어요");
      const e = encodeURIComponent;
      const url = (sgg, page) => `https://apis.data.go.kr/1741000/free_wifi_info/info?serviceKey=${k}&pageNo=${page}&numOfRows=100&returnType=json&${e("cond[INSTL_CTPV_NM::EQ]")}=${e("전남광주통합특별시")}&${e("cond[INSTL_SGG_NM::EQ]")}=${e(sgg)}`;
      const get = async (sgg, page) => { for (let t = 0; t < 2; t++) { try { const j = await (await fetch(url(sgg, page))).json(); const b = j.response && j.response.body; if (b) return b; } catch {} } return null; };
      const firsts = await Promise.all(WF_AREA.map(s => get(s, 1)));
      const jobs = [];
      firsts.forEach((b, i) => { if (b) for (let p = 2; p <= Math.ceil((+b.totalCount || 0) / 100); p++) jobs.push([WF_AREA[i], p]); });
      const rest = [];
      let idx = 0;
      await Promise.all(Array.from({ length: 6 }, async () => { while (idx < jobs.length) { const [s, p] = jobs[idx++]; rest.push(await get(s, p)); } }));
      raw = [];
      [...firsts, ...rest].forEach(b => { let it = b && b.items && b.items.item; if (!it) return; if (!Array.isArray(it)) it = [it]; it.forEach(x => { if (+x.WGS84_LAT && +x.WGS84_LOT) raw.push([x.INSTL_PLC_NM || "", x.INSTL_PLC_DTL || "", x.INSTL_FCLT_SE_NM || "", x.LCTN_ROAD_NM_ADDR || x.LCTN_LOTNO_ADDR || "", x.WIFI_SSID || "", x.SRVC_PROV_NM || "", x.MNG_INST_NM || "", x.MNG_INST_TELNO || "", +x.WGS84_LAT, +x.WGS84_LOT, x.INSTL_YM || "", x.DAT_CRTR_YMD || "", x.INSTL_SGG_NM || ""]); }); });
      if (!raw.length) throw new Error("와이파이 자료를 받지 못했어요");
      try { if (typeof gjStore !== "undefined") gjStore.set("wifi:gj2", raw); } catch {}
    }
    WF.d = raw.map(x => ({ n: x[0], dt: x[1], k: x[2], a: String(x[3]).replace(/^전남광주통합특별시\s*/, ""), s: x[4], pv: x[5], o: x[6], tel: x[7], lat: x[8], lng: x[9], ym: x[10], asOf: x[11], sgg: x[12] }));
    WF.at = WF.d.reduce((m, x) => x.asOf > m ? x.asOf : m, "");
    // 같은 자리(약 15m 안) AP 묶기
    const map = new Map();
    WF.d.forEach(x => { const key = Math.round(x.lat * 7000) + ":" + Math.round(x.lng * 6000); let g = map.get(key); if (!g) { g = { i: map.size, lat: x.lat, lng: x.lng, list: [] }; map.set(key, g); } g.list.push(x); });
    WF.g = [...map.values()];
    WF.g.forEach(g => {
      const f = g.list[0];
      g.n = String(f.n).replace(/[_\s-]*(ap|AP|Ap)?\s*\d+$|\s*\((옥내|옥외|실내|실외)\d*\)$/g, "").replace(/[_\s]+$/, "") || f.n;
      g.ssids = [...new Set(g.list.map(x => x.s).filter(Boolean))];
      g.pvs = [...new Set(g.list.map(x => x.pv).filter(Boolean))];
    });
    return WF.g;
  })();
  WF.p.catch(() => { WF.p = null; });
  return WF.p;
}
function wfPopup(g, from) {
  const f = g.list[0];
  const dts = [...new Set(g.list.map(x => x.dt).filter(x => x && x !== f.n))].slice(0, 6);
  const nm = encodeURIComponent(g.n).replace(/'/g, "%27");
  return `<div class="tap"><div class="tap-h">📶 ${esc(g.n)}</div>
    <div style="font-size:12px;color:#666;margin-bottom:4px">무료 와이파이${g.list.length > 1 ? ` · AP ${g.list.length}개` : ""}${f.k && f.k !== "기타" ? " · " + esc(f.k) : ""}${from && typeof wcDist === "function" ? " · 여기서 " + wcDistTxt(wcDist(from, g)) : ""}</div>
    <div style="font-size:13px;margin:4px 0"><b>와이파이 이름</b> ${g.ssids.length ? g.ssids.map(s => `<code style="background:#e7f5ff;color:#1864ab;padding:1px 6px;border-radius:6px">${esc(s)}</code>`).join(" ") : `<span style="color:#868e96">등록 안 됨 (보통 <code>Public WiFi Free</code> 또는 <code>Public WiFi@…</code>)</span>`}</div>
    <div style="font-size:12.5px">통신사: ${esc(g.pvs.join("·") || "-")}</div>
    ${dts.length ? `<div style="font-size:12px;color:#555">위치: ${dts.map(esc).join(", ")}</div>` : ""}
    <div style="font-size:12.5px;color:#333;margin-top:2px">${esc(f.a)}</div>
    ${f.o || f.tel ? `<div style="font-size:12px;color:#666;margin-top:4px">관리: ${esc(f.o)}${f.tel ? ` · <a href="tel:${esc(f.tel)}">${esc(f.tel)}</a>` : ""}${f.ym ? ` · ${esc(f.ym)} 설치` : ""}</div>` : ""}
    ${typeof poiSetPlan === "function" ? `<div style="display:flex;gap:6px;margin-top:8px"><button type="button" class="wf-go" onclick="poiSetPlan('end', ${g.lat}, ${g.lng}, '${nm}')">🚶 여기로 길찾기</button></div>` : ""}
    ${typeof verifyLinks === "function" ? verifyLinks(g.lat, g.lng, g.n) : ""}
    <div style="font-size:10.5px;color:#aaa;margin-top:4px">자료: 행정안전부 무료와이파이정보 (${esc(WF.at || "")} 기준)</div></div>`;
}
function wfAttach(m) {
  if (!m || m.__wf) return;
  const c = m.getContainer(); if (!c) return;
  const bar = c.querySelector(".mt-bar"); if (!bar) return;
  const S = m.__wf = { on: false, layer: L.layerGroup(), panel: null, mk: new Map() };
  const b = document.createElement("button");
  b.type = "button"; b.className = "mt-btn mt-wf"; b.title = "무료 와이파이 보기/끄기";
  b.innerHTML = `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M2.5 9a14 14 0 0 1 19 0M5.5 12.5a9.5 9.5 0 0 1 13 0M8.6 16a5 5 0 0 1 6.8 0"/><circle cx="12" cy="19.3" r="1.2" fill="currentColor"/></svg><span>와이파이</span>`;
  const after = bar.querySelector(".mt-wc") || bar.querySelector(".mt-cad") || bar.querySelector(".mt-oil");
  if (after && after.nextSibling) bar.insertBefore(b, after.nextSibling); else bar.appendChild(b);
  ["click", "pointerdown", "touchstart", "dblclick", "mousedown"].forEach(ev => b.addEventListener(ev, e => e.stopPropagation()));
  const icon = g => L.divIcon({ className: "wf-pin", html: `<span>📶${g.list.length > 1 ? `<i>${g.list.length}</i>` : ""}</span>`, iconSize: [26, 26], iconAnchor: [13, 13] });
  const draw = async () => {
    if (!S.on) return;
    if (S.panel && !WF.g) S.panel.querySelector(".wf-list").innerHTML = `<p class="muted" style="margin:6px">와이파이 자료를 불러오는 중… (처음 한 번만 몇 초)</p>`;
    try { await wfLoad(); } catch (e) { if (S.panel) S.panel.querySelector(".wf-list").innerHTML = `<p class="error" style="margin:6px">${esc(e.message)}</p>`; return; }
    if (!S.on) return;
    const z = m.getZoom(), bb = m.getBounds().pad(0.15), ctr = m.__wfFrom || m.getCenter();
    S.layer.clearLayers(); S.mk.clear();
    const vis = z >= 13 ? WF.g.filter(g => bb.contains([g.lat, g.lng])) : [];
    vis.slice(0, 400).forEach(g => { const mk = L.marker([g.lat, g.lng], { icon: icon(g), zIndexOffset: 400 }).bindPopup(() => wfPopup(g, m.__wfFrom || m.getCenter()), { maxWidth: 300, minWidth: 230, className: "tap-pop" }); mk.addTo(S.layer); S.mk.set(g.i, mk); });
    const near = WF.g.map(g => [g, wcDist(ctr, g)]).sort((a, b2) => a[1] - b2[1]).slice(0, 6);
    if (S.panel) {
      S.panel.querySelector(".wf-list").innerHTML = near.map(([g, d]) => `<button type="button" class="wf-it" data-i="${g.i}"><b>${esc(g.n)}</b><span class="dd">${wcDistTxt(d)}</span><span class="hh">${esc(g.ssids[0] || "와이파이 이름 미등록")}${g.list.length > 1 ? ` · AP ${g.list.length}` : ""} · ${esc(g.pvs.join("·"))}</span></button>`).join("");
      S.panel.querySelector(".wf-cnt").textContent = z >= 13 ? `지도에 ${vis.length}곳` : "확대하면 지도에 표시돼요";
    }
  };
  const mkPanel = () => {
    const p = S.panel = L.DomUtil.create("div", "wf-panel", c);
    p.innerHTML = `<div class="wf-hd"><b>📶 가까운 무료 와이파이</b><span class="wf-cnt"></span><button type="button" class="wf-x" title="닫기">✕</button></div>
      <div class="wf-f"><button type="button" data-f="me">📍 내 위치 기준</button></div><div class="wf-list"></div>`;
    L.DomEvent.disableClickPropagation(p); L.DomEvent.disableScrollPropagation(p);
    p.querySelector(".wf-x").onclick = () => set(false);
    p.querySelector('[data-f="me"]').onclick = e => {
      const x = e.currentTarget; if (!navigator.geolocation) return;
      x.textContent = "📍 찾는 중…";
      navigator.geolocation.getCurrentPosition(pos => { x.textContent = "📍 내 위치 기준"; x.classList.add("on"); const ll = L.latLng(pos.coords.latitude, pos.coords.longitude); m.__wfFrom = ll; m.setView(ll, Math.max(m.getZoom(), 16)); }, () => { x.textContent = "📍 내 위치 기준"; alert("내 위치를 찾지 못했어요"); }, { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 });
    };
    p.querySelector(".wf-list").addEventListener("click", e => {
      const it = e.target.closest(".wf-it"); if (!it) return;
      const g = WF.g[+it.dataset.i];
      m.setView([g.lat, g.lng], Math.max(m.getZoom(), 17));
      setTimeout(() => { const mk = S.mk.get(g.i); if (mk) mk.openPopup(); else L.popup({ maxWidth: 300, className: "tap-pop" }).setLatLng([g.lat, g.lng]).setContent(wfPopup(g, m.__wfFrom)).openOn(m); }, 350);
    });
  };
  let tmr = null;
  const onMove = () => { clearTimeout(tmr); tmr = setTimeout(draw, 250); };
  const set = on => {
    S.on = on; b.classList.toggle("on", on);
    b.style.background = on ? "#e7f5ff" : ""; b.style.color = on ? "#1971c2" : "";
    if (on) {
      // 화장실 목록 창과 겹치지 않게 화장실은 끄기
      if (m.__wc && m.__wc.on) { const wb = c.querySelector(".mt-wc"); if (wb) wb.click(); }
      S.layer.addTo(m); if (!S.panel) mkPanel(); S.panel.style.display = "";
      if (m.getZoom() < 14) m.setZoom(15);
      m.on("moveend", onMove); draw();
    } else {
      m.off("moveend", onMove); m.removeLayer(S.layer); if (S.panel) S.panel.style.display = "none";
    }
    try { localStorage.setItem("gjbis_wf_" + (c.id || "map"), on ? "1" : ""); } catch {}
  };
  b.addEventListener("click", () => set(!S.on));
  try { if (localStorage.getItem("gjbis_wf_" + (c.id || "map")) === "1") setTimeout(() => set(true), 500); } catch {}
  // 와이파이를 켠 채로 화장실을 켜면 와이파이 목록은 끄기
  const wcb = c.querySelector(".mt-wc");
  if (wcb) wcb.addEventListener("click", () => { setTimeout(() => { if (m.__wc && m.__wc.on && S.on) set(false); }, 0); });
}
(() => {
  const st = document.createElement("style");
  st.textContent = `
  .wf-pin span{position:relative;display:flex;align-items:center;justify-content:center;width:26px;height:26px;border-radius:50%;background:#fff;border:2.5px solid #1971c2;font-size:13px;box-shadow:0 1px 4px rgba(0,0,0,.35);}
  .wf-pin i{position:absolute;right:-7px;top:-6px;background:#1971c2;color:#fff;font-style:normal;font-size:10px;font-weight:800;border-radius:8px;padding:0 4px;line-height:15px;}
  .wf-go{flex:1;padding:7px;border-radius:8px;border:1px solid #1971c2;background:#e7f5ff;color:#1864ab;font-weight:700;cursor:pointer;}
  .wf-panel{position:absolute;right:10px;bottom:28px;z-index:800;width:280px;max-width:calc(100% - 90px);background:#fff;border-radius:14px;box-shadow:0 2px 12px rgba(0,0,0,.25);padding:8px;font-size:13px;}
  .wf-hd{display:flex;align-items:center;gap:6px;margin-bottom:6px;} .wf-hd b{font-size:14px;white-space:nowrap;} .wf-cnt{flex:1;font-size:11.5px;color:#868e96;}
  .wf-x{border:none;background:#f1f3f5;border-radius:50%;width:24px;height:24px;cursor:pointer;}
  .wf-f{display:flex;gap:4px;margin-bottom:6px;} .wf-f button{border:1px solid #dee2e6;background:#fff;border-radius:14px;padding:3px 8px;font-size:12px;cursor:pointer;} .wf-f button.on{background:#1971c2;border-color:#1971c2;color:#fff;}
  .wf-list{max-height:210px;overflow:auto;}
  .wf-it{display:grid;grid-template-columns:1fr auto;gap:2px 6px;align-items:center;width:100%;text-align:left;border:none;background:none;border-bottom:1px solid #f1f3f5;padding:6px 2px;cursor:pointer;}
  .wf-it:hover{background:#f8f9fa;} .wf-it b{font-size:13px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;} .wf-it .dd{font-size:12px;color:#1864ab;font-weight:700;}
  .wf-it .hh{grid-column:1/3;font-size:11.5px;color:#868e96;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
  @media (max-width:560px){.wf-panel{left:66px;right:8px;width:auto;max-width:none;bottom:22px;} .wf-list{max-height:150px;}}
  `;
  document.head.appendChild(st);
  const ab = addBaseLayers;
  addBaseLayers = function (m) { const out = ab.apply(this, arguments); setTimeout(() => { try { wfAttach(m); } catch {} }, 120); return out; };
  const sweep = () => (window.__gjMaps || []).forEach(m => { try { wfAttach(m); } catch {} });
  sweep(); setTimeout(sweep, 1600); setTimeout(sweep, 5200);
})();

// 🗺 길찾기 경로 정확도 + 카카오 이용약관 (blk162)
//  - 지하철: 역끼리 직선 → 실제 1호선 선로 모양(OpenStreetMap)을 따라 그려요
//  - 걷는 길: 길 건너편 정류장 등 돌아가야 하는 길도 실제 보행 경로로 그리고, 경로 서버가 잠깐 실패하면 한 번 더 시도해요
//  - 「최근 길찾기」를 지도 위로 옮겨요
//  - 카카오 장소 검색 결과는 화면에만 쓰고 저장하지 않아요(카카오 정책) + 페이지 아래 카카오 이용약관·출처 안내
const KK_MEM = new Map();
async function kakaoPlaces(q, center) {
  const c = center && center.lat ? center : { lat: 35.1595, lng: 126.8526 };
  const key = q + "|" + c.lat.toFixed(2) + "," + c.lng.toFixed(2), hit = KK_MEM.get(key);
  if (hit && Date.now() - hit.t < 10 * 60000) return hit.v; // 같은 화면에서 잠깐(10분, 메모리)만
  if (!(await kakaoReady()) || !kakao.maps.services) return [];
  const ps = new kakao.maps.services.Places();
  const run = opt => new Promise(res => { const to = setTimeout(() => res([]), 5000); ps.keywordSearch(q, (d, st) => { clearTimeout(to); res(st === kakao.maps.services.Status.OK ? d : []); }, opt); });
  let list = await run({ location: new kakao.maps.LatLng(c.lat, c.lng), radius: 20000, size: 15 });
  if (!list.length) list = await run({ size: 10 });
  const out = list.map(p => ({ id: "kk" + p.id, name: p.place_name, cat: String(p.category_name || "").split(">").pop().trim(), addr: p.road_address_name || p.address_name || "", lat: +p.y, lng: +p.x, src: "kakao", url: p.place_url }));
  KK_MEM.set(key, { t: Date.now(), v: out }); if (KK_MEM.size > 200) KK_MEM.delete(KK_MEM.keys().next().value);
  return out;
}
// 국립공원 주차장 위치: 브이월드 주소·장소 검색으로 (브이월드 결과는 저장해도 돼요)
function vwJsonp2(url, params, ms = 9000) {
  const k = typeof vworldKey === "function" && vworldKey();
  if (!k) return Promise.resolve(null);
  return new Promise(res => {
    const cb = "__vj" + Math.random().toString(36).slice(2), s = document.createElement("script");
    const done = v => { clearTimeout(tm); try { delete window[cb]; } catch {} s.remove(); res(v); };
    const tm = setTimeout(() => done(null), ms);
    window[cb] = d => done(d && d.response);
    s.onerror = () => done(null);
    s.src = url + "?" + new URLSearchParams(Object.assign({ format: "json", key: k, domain: location.hostname, callback: cb }, params));
    document.head.appendChild(s);
  });
}
async function vwGeocode(addr) {
  for (const type of ["road", "parcel"]) {
    const r = await vwJsonp2("https://api.vworld.kr/req/address", { service: "address", request: "getcoord", version: "2.0", crs: "epsg:4326", address: addr, refine: "true", simple: "true", type });
    if (r && r.status === "OK") return { lat: +r.result.point.y, lng: +r.result.point.x };
  }
  return null;
}
async function npGeo(x) {
  const key = "np:vgeo:" + x.recordId;
  try { const c = typeof gjStore !== "undefined" && await gjStore.get(key, 30 * 864e5); if (c) return c; } catch {}
  const addr = String(x.address || "").replace(/\s*(일원|일대|부근|인근|주변|외\s*\d*필지).*$/, "").trim();
  const nm = String(x.parkingName || "").replace(/\s+/g, " ").replace(/\s*(대형|소형|주차장)$/, "").trim();
  let g = null;
  if (addr) g = await vwGeocode(addr) || await vwGeocode(addr.replace(/^광주\s/, "광주광역시 ").replace(/^전북\s/, "전북특별자치도 ").replace(/^전남\s/, "전라남도 ").replace(/^경남\s/, "경상남도 ").replace(/^경북\s/, "경상북도 "));
  // 주소가 넓으면(번지 없음) 브이월드 장소 이름이 더 정확해요
  const r = await vwJsonp2("https://api.vworld.kr/req/search", { service: "search", request: "search", version: "2.0", crs: "EPSG:4326", query: `${x.parkName} ${nm} 주차장`, type: "place", size: 3 });
  const it = r && r.status === "OK" && r.result && r.result.items && r.result.items.find(i => /주차/.test(i.title + (i.category || "")));
  const p = it ? { lat: +it.point.y, lng: +it.point.x } : null;
  if (p && (!g || (Math.abs(p.lat - g.lat) < 0.014 && Math.abs(p.lng - g.lng) < 0.017))) g = p;
  if (g) try { if (typeof gjStore !== "undefined") gjStore.set(key, g); } catch {}
  return g;
}
// 예전에 저장된 카카오 결과 지우기 (한 번)
(() => {
  try {
    if (localStorage.getItem("gjbis_kk_purged") === "1") return;
    const r = indexedDB.open("gjbis-cache", 1);
    r.onsuccess = () => {
      try {
        const st = r.result.transaction("kv", "readwrite").objectStore("kv");
        st.openCursor().onsuccess = e => { const c = e.target.result; if (!c) { localStorage.setItem("gjbis_kk_purged", "1"); return; } if (/^(kk:|np:geo:)/.test(String(c.key))) c.delete(); c.continue(); };
      } catch {}
    };
  } catch {}
})();

const SUB1_SHAPE = [[35.12483,126.7704],[35.12523,126.77465],[35.12534,126.77537],[35.12576,126.77673],[35.12607,126.77738],[35.12841,126.78185],[35.13112,126.7869],[35.13157,126.78761],[35.13218,126.78836],[35.13287,126.78904],[35.1333,126.78933],[35.1342,126.78977],[35.13552,126.79055],[35.13713,126.79138],[35.13938,126.79283],[35.14021,126.79346],[35.14151,126.79464],[35.14234,126.7955],[35.14284,126.79611],[35.14315,126.79683],[35.14332,126.79761],[35.14353,126.79924],[35.14368,126.80251],[35.14405,126.80689],[35.14415,126.80976],[35.14412,126.81143],[35.14261,126.82145],[35.14202,126.82456],[35.14103,126.82852],[35.14038,126.83079],[35.14008,126.8323],[35.14006,126.83296],[35.14017,126.8343],[35.14026,126.83479],[35.1406,126.83601],[35.14092,126.83677],[35.1442,126.84343],[35.14927,126.85391],[35.14933,126.85433],[35.14971,126.85541],[35.14992,126.85618],[35.15074,126.86065],[35.15126,126.86456],[35.15163,126.87518],[35.15218,126.87865],[35.1529,126.88218],[35.1535,126.88635],[35.15341,126.88699],[35.15326,126.88736],[35.15294,126.8878],[35.15097,126.88992],[35.15076,126.89034],[35.15055,126.89101],[35.15052,126.89164],[35.15063,126.89235],[35.15152,126.89512],[35.15318,126.90003],[35.15471,126.90216],[35.15588,126.90349],[35.15638,126.90438],[35.1565,126.90502],[35.1565,126.90536],[35.15618,126.90627],[35.15374,126.90999],[35.15172,126.91293],[35.14833,126.91812],[35.14787,126.91876],[35.14748,126.91917],[35.14713,126.91948],[35.14667,126.91979],[35.14571,126.92019],[35.14496,126.9203],[35.14285,126.92032],[35.14251,126.9204],[35.1419,126.92068],[35.14108,126.92128],[35.13923,126.92294],[35.13853,126.92348],[35.13645,126.92559],[35.13443,126.92721],[35.13317,126.9281],[35.13102,126.92913],[35.12649,126.93113],[35.12491,126.93175],[35.12031,126.93332],[35.11859,126.93361],[35.11558,126.93488],[35.11452,126.93526],[35.11405,126.93531],[35.11322,126.93528],[35.10981,126.93512],[35.10917,126.93492],[35.1079,126.93424],[35.10757,126.93412],[35.10682,126.93404]];
function sub1Locate(p) {
  const kx = Math.cos(p[0] * Math.PI / 180) * 111320, ky = 110540;
  let best = null;
  for (let i = 0; i < SUB1_SHAPE.length - 1; i++) {
    const a = SUB1_SHAPE[i], b = SUB1_SHAPE[i + 1];
    const bx = (b[1] - a[1]) * kx, by = (b[0] - a[0]) * ky, px = (p[1] - a[1]) * kx, py = (p[0] - a[0]) * ky;
    const L2 = bx * bx + by * by || 1, t = Math.max(0, Math.min(1, (px * bx + py * by) / L2));
    const d = Math.hypot(px - t * bx, py - t * by);
    if (!best || d < best.d) best = { i, t, d, p: [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t] };
  }
  return best;
}
function sub1Path(sts) {
  const pts = sts.filter(Boolean);
  if (pts.length < 2) return null;
  const A = sub1Locate(pts[0]), B = sub1Locate(pts[pts.length - 1]);
  if (!A || !B || A.d > 300 || B.d > 300) return null;
  const fw = B.i > A.i || (B.i === A.i && B.t >= A.t);
  const lo = fw ? A : B, hi = fw ? B : A, out = [lo.p];
  for (let i = lo.i + 1; i <= hi.i; i++) out.push(SUB1_SHAPE[i]);
  out.push(hi.p);
  if (!fw) out.reverse();
  return [pts[0], ...out, pts[pts.length - 1]];
}
(() => {
  const b0 = planBusPath;
  planBusPath = async function (l) {
    if (l && isSub(l.ln)) {
      const sp = (l.stops || []).map(s => stopLatLng(s));
      const g = sub1Path(sp);
      if (g) return { path: g, ok: 1, n: 1 };
    }
    return b0.apply(this, arguments);
  };
})();
// 걷는 길: 직선 대신 실제 보행 경로 (길 건너편·지하도 등 돌아가는 길도 표시, 실패하면 한 번 더)
PLAN_WALK.clear();
planWalkPath = function (p, q) {
  const key = [p, q].map(x => x[0].toFixed(5) + "," + x[1].toFixed(5)).join("|");
  if (PLAN_WALK.has(key)) return PLAN_WALK.get(key);
  const pr = (async () => {
    const d = tagoHv(p, q);
    if (d < 25) return null;
    let trip = null;
    for (let t = 0; t < 2 && !trip; t++) {
      try { trip = await vhPost("route", { locations: [{ lat: p[0], lon: p[1], radius: 25 }, { lat: q[0], lon: q[1], radius: 25 }], costing: "pedestrian", directions_type: "none" }); }
      catch (e) { if (t === 1) throw e; await new Promise(r => setTimeout(r, 1200)); }
    }
    const g = vhDecode(trip.legs[0].shape);
    const len = trip.summary.length * 1000;
    if (g.length < 2 || len > Math.max(6 * d, 1500)) return null;
    return [p, ...g, q];
  })();
  PLAN_WALK.set(key, pr);
  pr.catch(() => PLAN_WALK.delete(key));
  return pr;
};
// 「최근 길찾기」를 지도 위로
function planHistoryToTop() {
  const h = document.getElementById("planHistory"), m = document.getElementById("planMap");
  if (!h || !m || !m.parentElement) return;
  if (h.nextElementSibling === m) return;
  m.before(h);
  h.style.margin = "0 0 6px";
}
planHistoryToTop();
setTimeout(planHistoryToTop, 1500);
(() => { const r0 = planHistoryRender; planHistoryRender = function () { const o = r0.apply(this, arguments); try { planHistoryToTop(); } catch {} return o; }; })();
// 카카오 이용약관·출처 안내 (페이지 아래 + 길찾기 지도 아래)
(() => {
  const st = document.createElement("style");
  st.textContent = `.gj-terms{margin:18px auto 24px;max-width:960px;padding:12px 14px;font-size:12px;line-height:1.6;color:var(--muted,#6b7280);border-top:1px solid rgba(0,0,0,.08);}
.gj-terms b{color:var(--text,#111827);font-weight:700;}
.gj-terms a{color:inherit;text-decoration:underline;margin-right:10px;white-space:nowrap;}
.gj-terms details summary{cursor:pointer;font-weight:700;color:var(--text,#374151);}
.gj-terms ul{margin:6px 0 0;padding-left:18px;}
.gj-terms-mini{font-size:11px;color:var(--muted,#6b7280);margin:4px 2px 0;}
.gj-terms-mini a{color:inherit;}`;
  document.head.appendChild(st);
  const ft = document.createElement("footer");
  ft.className = "gj-terms"; ft.id = "gjTerms";
  ft.innerHTML = `<details open><summary>ⓘ 지도·장소 정보 출처와 카카오맵 이용약관</summary>
<ul>
<li><b>장소 검색 일부(카카오 로컬 API)</b>는 카카오가 제공해요. 결과는 검색한 그 화면에만 보여 주고 <b>기기나 서버에 저장하지 않아요</b>(카카오 정책). 같은 화면에서 다시 찾을 때만 잠깐(10분) 메모리에 두었다가 버려요.</li>
<li>카카오 결과를 다른 회사의 지도·API로 넘기거나 가공해 저장하지 않아요. 장소 상세는 「카카오맵에서 보기」 링크로 카카오맵에서 확인하세요.</li>
<li>바탕 지도·주소 검색·주제도: 브이월드(국토교통부) · 걷는 길·지하철 선로 모양: © OpenStreetMap 기여자 · 버스: 광주광역시 버스정보시스템(BIS)·국토교통부 TAGO</li>
</ul>
<div style="margin-top:6px;">카카오 약관:
<a href="https://www.kakao.com/policy/terms?type=a&lang=ko" target="_blank" rel="noopener">카카오 서비스 약관</a>
<a href="https://www.kakao.com/policy/location" target="_blank" rel="noopener">위치기반서비스 이용약관</a>
<a href="https://www.kakao.com/policy/privacy" target="_blank" rel="noopener">개인정보 처리방침</a>
<a href="https://developers.kakao.com/terms/ko/site-policies-20241201" target="_blank" rel="noopener">카카오 개발자 운영정책</a>
</div>
<div style="margin-top:4px;">이 사이트는 카카오와 관계없는 개인 제작 서비스이며, 카카오 장소 정보의 권리는 ㈜카카오에 있어요.</div></details>`;
  const place = () => { if (document.getElementById("gjTerms")) return; (document.querySelector("main") || document.body).appendChild(ft); };
  place();
  const mini = () => {
    const m = document.getElementById("planMap");
    if (!m || document.getElementById("planTermsMini")) return;
    const d = document.createElement("div"); d.id = "planTermsMini"; d.className = "gj-terms-mini";
    d.innerHTML = `장소 검색 일부 © Kakao (저장하지 않음) · <a href="#gjTerms" onclick="const t=document.querySelector('#gjTerms details'); if(t) t.open=true;">출처·카카오 이용약관</a>`;
    m.after(d);
  };
  mini(); setTimeout(mini, 1500);
})();

// 🗺 기본 지도를 카카오맵으로 (blk163) — 무료 사용량 안에서만
//  - 지도 그림은 카카오맵(Web SDK), 그 위에 버스·정류장·CCTV·유가·화장실·와이파이·길찾기 선 등을 그대로 얹어요 (좌표계 WTM에 맞춰 정확히 겹침)
//  - 카카오맵 앱은 유료 설정을 켜지 않아서, 하루 무료 사용량(웹 지도 30만 건)을 넘으면 카카오가 지도를 내주지 않아요
//    → 그때(또는 카카오 접속 장애 때)는 자동으로 브이월드 지도로 보여 줘요. 추가 요금은 생기지 않아요
//  - 🗂 패널의 「브이월드 지도로 보기」로 직접 바꿀 수도 있어요 (돌아오기: 지도 오른쪽 위 「카카오 지도로」)
//  - 장소·주소 검색은 지금처럼(카카오 우선, 안 되면 브이월드) 그대로 둬요
// 점검용: 주소 끝에 ?kkfail=1 을 붙이면 카카오 사용량 초과 상황을 흉내 내요
if (/[?&]kkfail=1/.test(location.search)) kakaoReady = () => Promise.resolve(false);
window.GJ_KAKAO = (() => { try { return localStorage.getItem("gjbis_map_engine") !== "vw"; } catch { return true; } })();
const KKTM = (() => {
  const A = 6378137, F = 1 / 298.257222101, E2 = 2 * F - F * F, EP2 = E2 / (1 - E2), K0 = 1, LA0 = 38 * Math.PI / 180, LO0 = 127 * Math.PI / 180, X0 = 200000, Y0 = 500000, R = Math.PI / 180;
  const e4 = E2 * E2, e6 = e4 * E2;
  const Mf = p => A * ((1 - E2 / 4 - 3 * e4 / 64 - 5 * e6 / 256) * p - (3 * E2 / 8 + 3 * e4 / 32 + 45 * e6 / 1024) * Math.sin(2 * p) + (15 * e4 / 256 + 45 * e6 / 1024) * Math.sin(4 * p) - (35 * e6 / 3072) * Math.sin(6 * p));
  const M0 = Mf(LA0);
  const fwd = (lat, lng) => {
    const p = lat * R, s = Math.sin(p), c = Math.cos(p), t = Math.tan(p), N = A / Math.sqrt(1 - E2 * s * s), T = t * t, C = EP2 * c * c, a = (lng * R - LO0) * c;
    return [X0 + K0 * N * (a + (1 - T + C) * a ** 3 / 6 + (5 - 18 * T + T * T + 72 * C - 58 * EP2) * a ** 5 / 120),
      Y0 + K0 * (Mf(p) - M0 + N * t * (a * a / 2 + (5 - T + 9 * C + 4 * C * C) * a ** 4 / 24 + (61 - 58 * T + T * T + 600 * C - 330 * EP2) * a ** 6 / 720))];
  };
  const inv = (X, Y) => {
    const M = M0 + (Y - Y0) / K0, mu = M / (A * (1 - E2 / 4 - 3 * e4 / 64 - 5 * e6 / 256)), e1 = (1 - Math.sqrt(1 - E2)) / (1 + Math.sqrt(1 - E2));
    const p1 = mu + (3 * e1 / 2 - 27 * e1 ** 3 / 32) * Math.sin(2 * mu) + (21 * e1 * e1 / 16 - 55 * e1 ** 4 / 32) * Math.sin(4 * mu) + (151 * e1 ** 3 / 96) * Math.sin(6 * mu) + (1097 * e1 ** 4 / 512) * Math.sin(8 * mu);
    const s = Math.sin(p1), c = Math.cos(p1), t = Math.tan(p1), C1 = EP2 * c * c, T1 = t * t, N1 = A / Math.sqrt(1 - E2 * s * s), R1 = A * (1 - E2) / Math.pow(1 - E2 * s * s, 1.5), D = (X - X0) / (N1 * K0);
    const lat = p1 - (N1 * t / R1) * (D * D / 2 - (5 + 3 * T1 + 10 * C1 - 4 * C1 * C1 - 9 * EP2) * D ** 4 / 24 + (61 + 90 * T1 + 298 * C1 + 45 * T1 * T1 - 252 * EP2 - 3 * C1 * C1) * D ** 6 / 720);
    const lng = LO0 + (D - (1 + 2 * T1 + C1) * D ** 3 / 6 + (5 - 2 * C1 + 28 * T1 - 3 * C1 * C1 + 8 * EP2 + 24 * T1 * T1) * D ** 5 / 120) / c;
    return [lat / R, lng / R];
  };
  return { fwd, inv };
})();
// 카카오맵 단계(level 1~14) ↔ 지도 확대 단계(zoom 19~6): level = 20 - zoom, 1픽셀 = 2^(level-3) m
L.CRS.KAKAO = L.extend({}, L.CRS.Earth, {
  code: "KAKAO-WTM",
  projection: { project: ll => { const [x, y] = KKTM.fwd(ll.lat, ll.lng); return new L.Point(x, y); }, unproject: p => { const [a, b] = KKTM.inv(p.x, p.y); return new L.LatLng(a, b); }, bounds: L.bounds([-400000, -400000], [800000, 1400000]) },
  transformation: new L.Transformation(1, 400000, -1, 1400000),
  scale: z => Math.pow(2, z - 17),
  zoom: s => Math.log(s) / Math.LN2 + 17,
  infinite: true
});
if (window.GJ_KAKAO) L.Map.mergeOptions({ crs: L.CRS.KAKAO, zoomAnimation: false, fadeAnimation: false, zoomSnap: 1, zoomDelta: 1, minZoom: 6, maxZoom: 19 });
const KK_TYPES = { road: "일반 지도", sky: "스카이뷰", hybrid: "스카이뷰 + 이름" };
const KK_OVS = { TRAFFIC: "🚦 교통정보", USE_DISTRICT: "📐 지적편집도", BICYCLE: "🚲 자전거길", TERRAIN: "⛰ 지형도", ROADVIEW: "📷 로드뷰 길" };
function kkPref() { try { return JSON.parse(localStorage.getItem("gjbis_kk_pref") || "{}"); } catch { return {}; } }
function kkSavePref(p) { try { localStorage.setItem("gjbis_kk_pref", JSON.stringify(p)); } catch {} }
function kkAttach(m) {
  if (!m || m.__kk || !window.GJ_KAKAO || !window.kakao || !kakao.maps || !kakao.maps.Map) return;
  const c = m.getContainer(); if (!c) return;
  // 이미 만들어진 지도는 좌표계를 카카오맵에 맞게 바꿔요
  if (m.options.crs !== L.CRS.KAKAO) {
    const ctr = m.getCenter(), z = Math.min(19, Math.max(6, Math.round(m.getZoom())));
    m.options.crs = L.CRS.KAKAO; m.options.zoomSnap = 1; m.options.zoomDelta = 1;
    try { m._resetView(ctr, z, true); } catch { try { m.setView(ctr, z, { reset: true }); } catch {} }
  }
  m._zoomAnimated = false; m.options.fadeAnimation = false;
  m.setMinZoom(6); m.setMaxZoom(19);
  const S = m.__kk = {};
  const div = document.createElement("div");
  div.className = "kk-under";
  c.insertBefore(div, c.firstChild);
  c.classList.add("kk-on");
  const pref = kkPref();
  const km = S.map = new kakao.maps.Map(div, { center: new kakao.maps.LatLng(m.getCenter().lat, m.getCenter().lng), level: Math.min(14, Math.max(1, 20 - Math.round(m.getZoom()))), draggable: false, scrollwheel: false, disableDoubleClick: true, disableDoubleClickZoom: true, keyboardShortcuts: false, tileAnimation: false });
  try { km.setCopyrightPosition(kakao.maps.CopyrightPosition.BOTTOMRIGHT, true); } catch {}
  const T = kakao.maps.MapTypeId;
  const setType = t => { km.setMapTypeId(t === "sky" ? T.SKYVIEW : t === "hybrid" ? T.HYBRID : T.ROADMAP); };
  setType(pref.type || "road");
  S.ov = new Set();
  const setOv = (k, on) => { if (on && !S.ov.has(k)) { km.addOverlayMapTypeId(T[k]); S.ov.add(k); } if (!on && S.ov.has(k)) { km.removeOverlayMapTypeId(T[k]); S.ov.delete(k); } };
  (pref.ov || []).forEach(k => KK_OVS[k] && setOv(k, true));
  S.setType = setType; S.setOv = setOv;
  let raf = 0;
  const sync = () => {
    raf = 0;
    const z = m.getZoom(), lv = Math.min(14, Math.max(1, 20 - Math.round(z))), ct = m.getCenter();
    if (km.getLevel() !== lv) km.setLevel(lv, { animate: false });
    km.setCenter(new kakao.maps.LatLng(ct.lat, ct.lng));
  };
  const later = () => { if (!raf) raf = requestAnimationFrame(sync); };
  m.on("move zoom viewreset", later);
  m.on("resize", () => { km.relayout(); sync(); });
  try { new ResizeObserver(() => { km.relayout(); sync(); }).observe(c); } catch {}
  sync();
  // 브이월드·OSM 지도 그림과 브이월드 겹침 지도는 끄고, 교통(ITS) 그림은 카카오 교통정보로 바꿔요
  const tame = l => {
    if (!(l instanceof L.GridLayer)) return;
    if (l.__kkTamed) return; l.__kkTamed = true;
    try { if (l.options.attribution && m.attributionControl) m.attributionControl.removeAttribution(l.options.attribution); } catch {}
    l._update = function () {}; l._addTile = function () {};
    try { const ct = l.getContainer && l.getContainer(); if (ct) ct.style.display = "none"; } catch {}
    if (/its\.go\.kr/.test(l._url || "")) { l.__kkTraffic = true; setOv("TRAFFIC", true); l.once("remove", () => { if (!(kkPref().ov || []).includes("TRAFFIC")) setOv("TRAFFIC", false); }); }
  };
  m.eachLayer(tame);
  m.on("layeradd", e => tame(e.layer));
  // 브이월드 관련 버튼 숨기기
  const hideVw = () => {
    c.querySelectorAll(".mt-btn").forEach(b => { const t = (b.textContent || "").trim(); if (/^(저장|지적)$/.test(t) || b.classList.contains("mt-cad")) b.style.display = "none"; });
    c.querySelectorAll("button").forEach(b => { if (/정밀 지도/.test(b.textContent || "")) b.style.display = "none"; });
  };
  hideVw(); setTimeout(hideVw, 800); setTimeout(hideVw, 3000);
  // 🗂 카카오맵 설정
  const Ctl = L.Control.extend({ options: { position: "topright" }, onAdd() {
    const wrap = L.DomUtil.create("div", "kk-ctl");
    wrap.innerHTML = `<button type="button" class="kk-btn" title="지도 종류·겹쳐 보기">🗂</button><div class="kk-pan"></div>`;
    L.DomEvent.disableClickPropagation(wrap); L.DomEvent.disableScrollPropagation(wrap);
    const pan = wrap.querySelector(".kk-pan");
    const draw = () => {
      const p = kkPref(), t = p.type || "road";
      pan.innerHTML = `<div class="kk-h">지도 종류</div><div class="kk-row">${Object.entries(KK_TYPES).map(([k, v]) => `<button type="button" data-t="${k}" class="${k === t ? "on" : ""}">${v}</button>`).join("")}</div>
        <div class="kk-h">겹쳐 보기</div><div class="kk-row">${Object.entries(KK_OVS).map(([k, v]) => `<button type="button" data-o="${k}" class="${S.ov.has(k) ? "on" : ""}">${v}</button>`).join("")}</div>
        <div class="kk-src">지도: 카카오맵 (무료 사용량 안에서만 · 넘으면 브이월드로 자동 전환)</div><button type="button" class="kk-vw" data-eng="vw">🗺 브이월드 지도로 보기</button>`;
    };
    wrap.querySelector(".kk-btn").onclick = () => { const s = pan.classList.toggle("show"); if (s) draw(); };
    pan.addEventListener("click", e => {
      const b = e.target.closest("button"); if (!b) return;
      if (b.dataset.eng) { try { localStorage.setItem("gjbis_map_engine", "vw"); } catch {} location.reload(); return; }
      const p = kkPref();
      if (b.dataset.t) { p.type = b.dataset.t; setType(p.type); }
      if (b.dataset.o) { const k = b.dataset.o, on = !S.ov.has(k); setOv(k, on); p.ov = [...S.ov]; }
      kkSavePref(p); draw();
      (window.__gjMaps || []).forEach(o => { if (o !== m && o.__kk) { if (b.dataset.t) o.__kk.setType(p.type); if (b.dataset.o) o.__kk.setOv(b.dataset.o, S.ov.has(b.dataset.o)); } });
    });
    return wrap;
  } });
  new Ctl().addTo(m);
}
(() => {
  const st = document.createElement("style");
  st.textContent = `
  .kk-on.leaflet-container{background:transparent !important;}
  .kk-under{position:absolute;inset:0;z-index:0;pointer-events:none;}
  .kk-on .leaflet-control-layers,.kk-on .vwl-btn,.kk-on .vwl-panel,.kk-on .nc-btn,.kk-on .mt-cad{display:none !important;}
  .kk-on .leaflet-bottom.leaflet-right{margin-bottom:18px;}
  .kk-btn{width:44px;height:44px;border:none;border-radius:12px;background:#fff;box-shadow:0 1px 5px rgba(0,0,0,.25);cursor:pointer;font-size:19px;color:#1f2937;}
  .kk-pan{display:none;position:absolute;right:0;top:50px;width:250px;background:#fff;border-radius:14px;box-shadow:0 6px 20px rgba(0,0,0,.25);padding:10px 12px;z-index:1000;}
  .kk-pan.show{display:block;} .kk-ctl{position:relative;}
  .kk-h{font-size:12px;font-weight:800;color:#495057;margin:4px 0 6px;}
  .kk-row{display:flex;flex-wrap:wrap;gap:5px;margin-bottom:6px;}
  .kk-row button{border:1px solid #dee2e6;background:#fff;border-radius:16px;padding:5px 10px;font-size:12.5px;cursor:pointer;}
  .kk-row button.on{background:#1971c2;border-color:#1971c2;color:#fff;font-weight:700;}
  .kk-src{font-size:10.5px;color:#adb5bd;margin-top:4px;}
  .kk-vw,.kk-back{margin-top:6px;width:100%;border:1px solid #dee2e6;background:#f8f9fa;border-radius:10px;padding:7px;font-size:12.5px;cursor:pointer;}
  .kk-back{width:auto;background:#fff;box-shadow:0 1px 5px rgba(0,0,0,.25);border:none;font-weight:700;}
  @media (max-width:560px){.kk-btn{width:40px;height:40px;}}
  `;
  document.head.appendChild(st);
  const sweep = () => (window.__gjMaps || []).forEach(m => { try { kkAttach(m); } catch (e) { console.warn("카카오맵", e); } });
  L.Map.addInitHook(function () { const m = this; setTimeout(() => window.GJ_KAKAO && kakaoReady().then(ok => { if (ok && window.GJ_KAKAO) { try { kkAttach(m); } catch (e) { console.warn("카카오맵", e); } } }), 0); });
  const ab = addBaseLayers;
  addBaseLayers = function (m) { const out = ab.apply(this, arguments); if (window.GJ_KAKAO) kakaoReady().then(ok => { if (ok) { try { kkAttach(m); } catch (e) { console.warn("카카오맵", e); } setTimeout(() => { try { m.setMaxZoom(19); } catch {} }, 300); } }); return out; };
  (window.GJ_KAKAO ? kakaoReady() : Promise.resolve(false)).then(ok => {
    if (!ok) { // 카카오맵을 못 불러오면 예전 지도(웹 메르카토르)로 되돌려요
      window.GJ_KAKAO = false;
      L.Map.mergeOptions({ crs: L.CRS.EPSG3857, zoomAnimation: true, fadeAnimation: true, maxZoom: 21 });
      (window.__gjMaps || []).forEach(m => { if (m.options.crs === L.CRS.KAKAO) { const c0 = m.getCenter(), z0 = m.getZoom(); m.options.crs = L.CRS.EPSG3857; try { m._resetView(c0, z0, true); } catch {} } });
      console.info("카카오맵을 불러오지 못해(무료 사용량 초과 등) 브이월드 지도로 보여 줘요");
      return;
    }
    sweep(); setTimeout(sweep, 1500); setTimeout(sweep, 5000);
  });
})();
// 🚦 「교통」 버튼을 켜면 카카오맵 실시간 교통정보도 함께
(() => {
  const hook = m => {
    if (!m || !m.__kk || m.__kkTr) return;
    const b = [...m.getContainer().querySelectorAll(".mt-btn")].find(x => (x.textContent || "").trim() === "교통");
    if (!b) return;
    m.__kkTr = true;
    b.addEventListener("click", () => setTimeout(() => { m.__kk.setOv("TRAFFIC", b.classList.contains("on")); }, 50));
  };
  const sweep = () => (window.__gjMaps || []).forEach(m => { try { hook(m); } catch {} });
  setInterval(sweep, 3000); sweep();
})();
// 브이월드 지도로 바꿔 둔 경우: 지도 오른쪽 위 「카카오 지도로」 버튼
(() => {
  if (window.GJ_KAKAO) return;
  const add = m => {
    if (!m || m.__kkBack || !m.getContainer()) return; m.__kkBack = true;
    const C = L.Control.extend({ options: { position: "topright" }, onAdd() {
      const b = L.DomUtil.create("button", "kk-back"); b.type = "button"; b.textContent = "카카오 지도로";
      L.DomEvent.disableClickPropagation(b);
      b.onclick = () => { try { localStorage.removeItem("gjbis_map_engine"); } catch {} location.reload(); };
      return b;
    } });
    new C().addTo(m);
  };
  const sweep = () => (window.__gjMaps || []).forEach(m => { try { add(m); } catch {} });
  setTimeout(sweep, 800); setInterval(sweep, 3000);
})();

// 🗺 카카오맵 ↔ 브이월드 자동 전환 보강 (blk164)
//  - 카카오맵이 떠 있는 동안에는 브이월드 바탕 지도 설정(정밀 지도 등)을 바꾸지 않아요 → 브이월드로 넘어갈 때 원래 고른 지도로
//  - 무료 사용량 초과 등으로 브이월드로 넘어간 뒤에도 30분마다 카카오맵을 다시 확인해서, 사용량이 초기화되면 새로 고침 없이 카카오맵으로 돌아와요
(() => {
  try {
    const set0 = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k, v) {
      if (k === "gjbis_basemap2" && window.GJ_KAKAO && (window.__gjMaps || []).some(m => m.__kk)) return;
      return set0.apply(this, arguments);
    };
  } catch {}
  let pref0 = "🗺 정밀 지도";
  try { pref0 = localStorage.getItem("gjbis_basemap2") || pref0; if (pref0 === "🗺 기본 지도") { pref0 = "🗺 정밀 지도"; localStorage.setItem("gjbis_basemap2", pref0); } } catch {}
  const useVwBase = () => (window.__gjMaps || []).forEach(m => {
    const B = m._baseTiles; if (!B || !B[pref0] || m.hasLayer(B[pref0])) return;
    Object.values(B).forEach(l => { if (m.hasLayer(l)) m.removeLayer(l); });
    B[pref0].addTo(m);
  });
  let userVw = false; try { userVw = localStorage.getItem("gjbis_map_engine") === "vw"; } catch {}
  setTimeout(() => { if (!window.GJ_KAKAO) useVwBase(); }, 2500);
  if (userVw) return; // 직접 브이월드를 고른 경우엔 다시 시도하지 않아요
  const retry = async () => {
    if (window.GJ_KAKAO || document.hidden) return;
    const ok = await kakaoReady().catch(() => false);
    if (!ok) return;
    window.GJ_KAKAO = true;
    L.Map.mergeOptions({ crs: L.CRS.KAKAO, zoomAnimation: false, fadeAnimation: false, zoomSnap: 1, zoomDelta: 1, minZoom: 6, maxZoom: 19 });
    (window.__gjMaps || []).forEach(m => { try { kkAttach(m); } catch (e) { console.warn("카카오맵", e); } });
    console.info("카카오맵 무료 사용량이 다시 생겨 카카오 지도로 돌아왔어요");
  };
  setInterval(retry, 30 * 60000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden && !window.GJ_KAKAO && Date.now() - (window.__kkLastTry || 0) > 30 * 60000) { window.__kkLastTry = Date.now(); retry(); } });
  window.__kkLastTry = Date.now();
})();

// 카카오 지도 위에는 브이월드 안내문을 띄우지 않아요 (blk165)
(() => { const st = document.createElement("style"); st.textContent = `.kk-on .gj-vw-warn{display:none !important;}`; document.head.appendChild(st); })();
// 카카오 지도일 때는 따로 얹던 가게 아이콘·이름(자동 이름표)을 숨겨요 — 카카오 지도에 이미 나와서 겹쳐 보였어요 (blk166)
(() => {
  const st = document.createElement("style"); st.textContent = `.kk-on .nv-lbl{display:none !important;}`; document.head.appendChild(st);
  const sweep = () => (window.__gjMaps || []).forEach(m => {
    try {
      const l = m.__poiLbl; if (!l) return;
      if (m.__kk) { if (m.hasLayer(l)) { l.clearLayers(); m.removeLayer(l); } }
      else if (!m.hasLayer(l)) l.addTo(m);
    } catch {}
  });
  setInterval(sweep, 1500); setTimeout(sweep, 500);
})();
// 카카오 지도와 경로·표시를 같은 순간에 맞춰요 (blk167)
//  - 전에는 다음 화면 그리기(한 프레임) 뒤에 카카오 지도를 옮겨서, 확대·축소·이동 순간 경로가 지도에서 떠 보였어요
//  - 지도가 움직이는 그 즉시 카카오 지도를 같은 단계·같은 가운데로 맞추고, 남는 1px 미만 차이도 카카오 지도 쪽을 살짝 밀어 맞춰요
function kkSyncNow(m) {
  const S = m && m.__kk; if (!S || !S.map) return;
  const km = S.map, z = m.getZoom(), lv = Math.min(14, Math.max(1, 20 - Math.round(z))), ct = m.getCenter();
  if (km.getLevel() !== lv) km.setLevel(lv, { animate: false });
  km.setCenter(new kakao.maps.LatLng(ct.lat, ct.lng));
  const div = S.div || (S.div = m.getContainer().querySelector(".kk-under"));
  if (!div) return;
  try {
    div.style.transform = "";
    const a = m.latLngToContainerPoint(ct), b = km.getProjection().containerPointFromCoords(new kakao.maps.LatLng(ct.lat, ct.lng));
    const dx = a.x - b.x, dy = a.y - b.y;
    if (Math.abs(dx) < 40 && Math.abs(dy) < 40 && (Math.abs(dx) > 0.05 || Math.abs(dy) > 0.05)) div.style.transform = `translate(${dx.toFixed(2)}px,${dy.toFixed(2)}px)`;
  } catch {}
}
(() => {
  const hook = m => {
    if (!m || !m.__kk || m.__kkNow) return;
    m.__kkNow = true;
    const f = () => kkSyncNow(m);
    m.on("move zoom viewreset zoomend moveend resize", f);
    f();
  };
  const sweep = () => (window.__gjMaps || []).forEach(m => { try { hook(m); } catch {} });
  setInterval(sweep, 1000); setTimeout(sweep, 300);
})();
// 카카오 지도일 땐 '날아가듯 이동'(중간 확대 단계가 소수)을 바로 이동으로 — 카카오 지도는 정수 단계만 있어서 이동 중 경로가 어긋나 보였어요 (blk168)
(() => {
  const P = L.Map.prototype, f0 = P.flyTo, fb0 = P.flyToBounds;
  P.flyTo = function (ll, z, o) { if (this.__kk) return this.setView(ll, z == null ? this.getZoom() : Math.round(z), { animate: false }); return f0.apply(this, arguments); };
  P.flyToBounds = function (b, o) { if (this.__kk) return this.fitBounds(b, Object.assign({}, o, { animate: false })); return fb0.apply(this, arguments); };
})();
// 🏪 카카오 지도일 때 「주변 편의시설 상세 보기」는 카카오 분류·카카오 자료로, 브이월드일 때는 지금 그대로 (blk170)
//  - 카카오 분류 전부: 음식점·카페·편의점·마트·주유소·주차장·은행·숙박·병원·약국·지하철역·학교·학원·어린이집·문화시설·관광명소·공공기관·중개업소
//    (+ 🚑 응급진료는 카카오 분류에 없어 국립중앙의료원 자료로 그대로 둬요)
//  - 고른 분류만 카카오에서 받아요(「전체」는 주요 분류만) · 결과는 화면에만 쓰고 저장하지 않아요(메모리 10분)
const KKP_GROUPS = { all: "전체", food: "🍽 음식점", cafe: "☕ 카페", conv: "🏪 편의점", mart: "🛒 대형마트", gas: "⛽ 주유소·충전소", park: "🅿 주차장", bank: "🏦 은행", motel: "🛏 숙박", khosp: "🏥 병원", kpharm: "💊 약국", er: "🚑 응급진료", subway: "🚇 지하철역", school: "🏫 학교", academy: "✏️ 학원", kids: "🧸 어린이집·유치원", culture: "🎭 문화시설", tour: "📸 관광명소", public: "🏛 공공기관", realty: "🏠 중개업소" };
const KKP_CODE = { food: "FD6", cafe: "CE7", conv: "CS2", mart: "MT1", gas: "OL7", park: "PK6", bank: "BK9", motel: "AD5", khosp: "HP8", kpharm: "PM9", subway: "SW8", school: "SC4", academy: "AC5", kids: "PS3", culture: "CT1", tour: "AT4", public: "PO3", realty: "AG2" };
const KKP_ALL = ["food", "cafe", "conv", "mart", "gas", "park", "bank", "motel", "khosp", "kpharm", "subway"];
const KKP_COLOR = { khosp: "#be123c", kpharm: "#15803d", subway: "#0f766e", school: "#1d4ed8", academy: "#9333ea", kids: "#db2777", culture: "#7c3aed", tour: "#ea580c", public: "#475569", realty: "#65a30d" };
Object.assign(POI_COLOR, KKP_COLOR);
const VW_POI_GROUPS = Object.assign({}, POI_GROUPS);
const KKP_MEM = new Map(), KKP_CTLS = new Set();
const kkMode = () => !!(window.GJ_KAKAO && (window.__gjMaps || []).some(m => m.__kk));
function kkpOnCtls() {
  const list = [...KKP_CTLS];
  [typeof mapState !== "undefined" && mapState, typeof planState !== "undefined" && planState, window.srchState].forEach(s => { if (s && s.poi) list.push(s.poi); });
  return [...new Set(list)].filter(c => c && c.on);
}
async function kkpCode(key, code, pages) {
  const mk = key + "|" + code + "|" + pages, hit = KKP_MEM.get(mk);
  if (hit && Date.now() - hit.t < 10 * 60000) return hit.v;
  if (!(await kakaoReady()) || !kakao.maps.services) return null;
  const [y, x] = key.split(":").map(Number);
  const bounds = new kakao.maps.LatLngBounds(new kakao.maps.LatLng(y * POI_CELL, x * POI_CELL), new kakao.maps.LatLng((y + 1) * POI_CELL, (x + 1) * POI_CELL));
  const ps = new kakao.maps.services.Places(), ST = kakao.maps.services.Status;
  const out = [];
  for (let p = 1; p <= pages; p++) {
    const r = await new Promise(res => { const to = setTimeout(() => res(null), 6000); ps.categorySearch(code, (d, st, pg) => { clearTimeout(to); res(st === ST.OK ? { d, more: pg && pg.hasNextPage } : st === ST.ZERO_RESULT ? { d: [], more: false } : null); }, { bounds, page: p, size: 15 }); });
    if (!r) { if (p === 1) return null; break; }
    out.push(...r.d); if (!r.more) break;
  }
  KKP_MEM.set(mk, { t: Date.now(), v: out }); if (KKP_MEM.size > 300) KKP_MEM.delete(KKP_MEM.keys().next().value);
  return out;
}
const KKP_IC = { food: "🍽", cafe: "☕", conv: "🏪", mart: "🛒", gas: "⛽", park: "🅿", bank: "🏦", motel: "🛏", khosp: "🏥", kpharm: "💊", subway: "🚇", school: "🏫", academy: "✏️", kids: "🧸", culture: "🎭", tour: "📸", public: "🏛", realty: "🏠" };
function kkpItem(v, grp) {
  const cat = String(v.category_name || ""), sub = cat.split(">").pop().trim();
  let ic = KKP_IC[grp];
  if (grp === "food" && /치킨/.test(cat)) ic = "🍗"; else if (grp === "food" && /술집|호프|주점/.test(cat)) ic = "🍺";
  else if (grp === "cafe" && /제과|베이커리|도넛/.test(cat)) ic = "🥐"; else if (grp === "motel" && /호텔/.test(cat + v.place_name)) ic = "🏨";
  else if (grp === "gas" && /충전/.test(cat)) ic = "🔌";
  const nm = KKP_GROUPS[grp].replace(/^\S+\s/, "");
  return { id: "kk" + v.id, lat: +v.y, lng: +v.x, name: v.place_name, ic, cat: sub && sub !== nm ? `${nm} · ${sub}` : nm, grp, src: "kakao", url: v.place_url, t: { "addr:full": v.road_address_name || v.address_name || "", phone: v.phone || "" } };
}
(() => {
  const a0 = attachPoi;
  attachPoi = function () { const c = a0.apply(this, arguments); try { if (c) KKP_CTLS.add(c); } catch {} return c; };
  const f0 = poiFetchCell;
  poiFetchCell = async function (key) {
    if (typeof key !== "string" || !kkMode()) {
      const base = await f0.apply(this, arguments);
      return Array.isArray(base) ? base.filter(p => p && p.src !== "kakao") : base;
    }
    // 카카오 지도: 켜 둔 분류만 카카오에서
    const want = new Set();
    kkpOnCtls().forEach(c => { if (c.grp === "all") KKP_ALL.forEach(g => want.add(g)); else if (KKP_CODE[c.grp]) want.add(c.grp); });
    if (!want.size) return [];
    const res = await Promise.all([...want].map(g => kkpCode(key, KKP_CODE[g], g === "food" ? 3 : 2).then(d => d && d.map(v => kkpItem(v, g)))));
    if (res.every(r => r === null)) { // 카카오 검색이 안 되면(사용량 초과 등) 기존 자료로
      const base = await f0.apply(this, arguments);
      return Array.isArray(base) ? base.filter(p => p && p.src !== "kakao") : base;
    }
    const seen = new Set();
    return res.filter(Boolean).flat().filter(p => !seen.has(p.id) && seen.add(p.id));
  };
  // 카카오 ↔ 브이월드에 따라 분류 목록을 바꿔요
  let was = null;
  const apply = () => {
    const now = kkMode();
    if (was === now) return;
    const G = now ? KKP_GROUPS : VW_POI_GROUPS;
    Object.keys(POI_GROUPS).forEach(k => delete POI_GROUPS[k]); Object.assign(POI_GROUPS, G);
    try { poiCache.clear(); } catch {}
    const ctls = new Set([...KKP_CTLS]);
    [typeof mapState !== "undefined" && mapState, typeof planState !== "undefined" && planState, window.srchState].forEach(s => { if (s && s.poi) ctls.add(s.poi); });
    ctls.forEach(c => { try { if (!POI_GROUPS[c.grp]) c.grp = "all"; c.last = null; c.paintBar && c.paintBar(); } catch {} });
    was = now;
  };
  apply(); setInterval(apply, 1500);
  // 카카오 분류를 새로 고르면 그 분류를 바로 받아요 (분류 막대 클릭 뒤 목록 갱신)
  document.addEventListener("click", e => {
    const b = e.target.closest && e.target.closest("[data-barg],[data-poig]"); if (!b || !kkMode()) return;
    setTimeout(() => { kkpOnCtls().forEach(c => { c.last = null; }); (window.__gjMaps || []).forEach(m => { try { m.fire("moveend"); } catch {} }); }, 60);
  }, true);
})();

// 🧰 카카오 지도일 때 지도 왼쪽 메뉴를 카카오 지도 기능으로 (blk170)
//  - 카카오: 전체화면·크게·로드뷰·교통정보·스카이뷰·지적편집도·자전거길·지형도 + CCTV·유가·화장실·와이파이
//  - 브이월드: 지금 메뉴 그대로 (거리뷰·교통·3D·저장·지적)
Object.assign(MT_ICON, {
  kroad: '<path d="M13.997 4a2 2 0 0 1 1.76 1.05l.486.9A2 2 0 0 0 18.003 7H20a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2h1.997a2 2 0 0 0 1.759-1.048l.489-.904A2 2 0 0 1 10.004 4z"/><circle cx="12" cy="13" r="3"/>',
  ktraffic: '<rect x="7" y="2.5" width="10" height="19" rx="3"/><circle cx="12" cy="7.2" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="12" cy="16.8" r="1.6"/>',
  ksky: '<path d="m13.5 6.5-3.148-3.148a1.205 1.205 0 0 0-1.704 0L6.352 5.648a1.205 1.205 0 0 0 0 1.704L9.5 10.5"/><path d="M16.5 7.5 19 5"/><path d="m17.5 10.5 3.148 3.148a1.205 1.205 0 0 1 0 1.704l-2.296 2.296a1.205 1.205 0 0 1-1.704 0L13.5 14.5"/><path d="M9 21a6 6 0 0 0-6-6"/><path d="M9.352 10.648a1.205 1.205 0 0 0 0 1.704l2.296 2.296a1.205 1.205 0 0 0 1.704 0l4.296-4.296a1.205 1.205 0 0 0 0-1.704l-2.296-2.296a1.205 1.205 0 0 0-1.704 0z"/>',
  kdist: '<path d="m12 8 6-3-6-3v10"/><path d="m8 11.99-5.5 3.14a1 1 0 0 0 0 1.74l8.5 4.86a2 2 0 0 0 2 0l8.5-4.86a1 1 0 0 0 0-1.74L16 12"/><path d="m6.49 12.85 11.02 6.3"/><path d="M17.51 12.85 6.5 19.15"/>',
  kbike: '<circle cx="5.5" cy="16.5" r="3.5"/><circle cx="18.5" cy="16.5" r="3.5"/><path d="M5.5 16.5 9 9h6l3.5 7.5M9 9l3 7.5 3-7.5M8 6h3M15 9l-1-3h2.5"/>',
  kterrain: '<path d="M9.895 2.553a1 1 0 0 0-1.777-.021l-.061.135-6 17A1 1 0 0 0 3 21h18a1 1 0 0 0 .942-1.336l-5-14a1 1 0 0 0-1.717-.296l-1.208 1.993a1 1 0 0 1-1.752-.067z"/>'
});
(() => {
  const st = document.createElement("style");
  st.textContent = `.kk-on .mt-bar .mt-vw{display:none !important;} .mt-bar .mt-kk{display:none;} .kk-on .mt-bar .mt-kk{display:flex;}
  .mt-bar{max-height:calc(100% - 20px);overflow-y:auto;scrollbar-width:none;} .mt-bar::-webkit-scrollbar{display:none;}`;
  document.head.appendChild(st);
  const VW_LABELS = /^(거리뷰|교통|3D|저장|지적)$/;
  const build = m => {
    if (!m || !m.__kk || m.__kkMenu) return;
    const bar = m.getContainer().querySelector(".mt-bar"); if (!bar) return;
    const btns = [...bar.querySelectorAll(".mt-btn")];
    const lbl = b => (b.querySelector("span") ? b.querySelector("span").textContent : b.textContent).trim();
    const vwBtns = btns.filter(b => VW_LABELS.test(lbl(b)));
    if (!btns.some(b => lbl(b) === "크게")) return;
    m.__kkMenu = true;
    vwBtns.forEach(b => b.classList.add("mt-vw"));
    const photo = btns.find(b => lbl(b) === "거리뷰");
    const S = m.__kk, p = kkPref();
    const anchor = btns.find(b => lbl(b) === "크게");
    const items = [
      ["kroad", "로드뷰", "카카오 로드뷰: 파란 길을 누르면 그 자리 거리 사진이 열려요", () => S.ov.has("ROADVIEW"), on => { S.setOv("ROADVIEW", on); m._photoMode = on; m.getContainer().style.cursor = on ? "crosshair" : ""; if (photo) photo.classList.toggle("on", on); if (on) L.popup().setLatLng(m.getCenter()).setContent("📷 파란 길 위를 누르면 그 자리 거리 사진(로드뷰)을 볼 수 있어요").openOn(m); else m.closePopup(); }],
      ["ktraffic", "교통정보", "카카오 실시간 교통정보", () => S.ov.has("TRAFFIC"), on => S.setOv("TRAFFIC", on)],
      ["ksky", "스카이뷰", "카카오 스카이뷰(항공 사진 + 이름)", () => (kkPref().type || "road") !== "road", on => { S.setType(on ? "hybrid" : "road"); const q = kkPref(); q.type = on ? "hybrid" : "road"; kkSavePref(q); }],
      ["kdist", "지적편집도", "카카오 지적편집도(땅 경계·용도지역)", () => S.ov.has("USE_DISTRICT"), on => S.setOv("USE_DISTRICT", on)],
      ["kbike", "자전거길", "카카오 자전거 도로", () => S.ov.has("BICYCLE"), on => S.setOv("BICYCLE", on)],
      ["kterrain", "지형도", "카카오 지형도(산·높낮이)", () => S.ov.has("TERRAIN"), on => S.setOv("TERRAIN", on)]
    ];
    m.on("click", () => setTimeout(() => { if (S.ov.has("ROADVIEW")) { m._photoMode = true; m.getContainer().style.cursor = "crosshair"; } }, 30));
    let after = anchor;
    items.forEach(([ic, label, title, isOn, set]) => {
      const b = document.createElement("button");
      b.type = "button"; b.className = "mt-btn mt-kk"; b.title = title;
      b.innerHTML = `${mtSvg(ic)}<span>${label}</span>`;
      b.classList.toggle("on", !!isOn());
      L.DomEvent.on(b, "click", e => {
        L.DomEvent.stop(e);
        const on = !isOn(); set(on); b.classList.toggle("on", on);
        if (ic !== "ksky") { const q = kkPref(); q.ov = [...S.ov].filter(k => k !== "ROADVIEW"); kkSavePref(q); }
      });
      after.after(b); after = b;
    });
  };
  const sweep = () => (window.__gjMaps || []).forEach(m => { try { build(m); } catch (e) { console.warn(e); } });
  setInterval(sweep, 1200); setTimeout(sweep, 400);
})();

// ⭐ 자주 찾는 버스·정류장 (내가 고른 것) + 더 편한 정류장 검색 (blk171)
//  - 🔍 버스·정류장 검색 첫 화면에 내가 고른 버스·정류장이 칩으로 나와요 → 누르면 번호 검색 없이 바로 위치·도착 정보
//  - 추가: 검색 결과·상세 화면의 ☆ 버튼, 또는 칩 줄의 「＋ 추가」 · 삭제: 「편집」 → ✕ (순서 바꾸기 ◀)
//  - 「⏱ 정류장 도착 정보」 탭에도 자주 찾는 정류장 칩과 ☆ 버튼
//  - 정류장 검색: 띄어쓰기·「정류장/정류소」 무시, 초성(ㄱㅈㅅㅈㅇ), 여러 단어(송정 역), 정류장 번호, 오타도 비슷한 이름으로 찾아요 · 최근 본 정류장 5곳
const FAV_KEY = { bus: "gjbis_fav_bus", stop: "gjbis_fav_stop" }, RECENT_STOP_KEY = "gjbis_recent_stop";
const favGet = k => { try { return JSON.parse(localStorage.getItem(FAV_KEY[k]) || "[]").map(String); } catch { return []; } };
const favSet = (k, a) => { try { localStorage.setItem(FAV_KEY[k], JSON.stringify([...new Set(a.map(String))].slice(0, 30))); } catch {} favRenderAll(); };
const favHas = (k, id) => favGet(k).includes(String(id));
const favToggle = (k, id) => { const a = favGet(k); id = String(id); favSet(k, a.includes(id) ? a.filter(x => x !== id) : [...a, id]); };
const favLine = id => (state.lines || []).find(l => String(l.LINE_ID) === String(id));
const favStop = id => state.stationById && state.stationById.get(String(id));
const favEdit = { bus: false, stop: false };

// ---- 정류장 검색: 초성·여러 단어·오타 ----
const HG_CHO = "ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ";
const hgCho = s => String(s || "").replace(/[가-힣]/g, c => HG_CHO[Math.floor((c.charCodeAt(0) - 0xac00) / 588)]);
const stopNorm = s => String(s || "").toLowerCase().replace(/\s+/g, "").replace(/(버스)?(정류장|정류소)$/, "").replace(/[()·.,\-]/g, "");
const bigr = s => { const a = []; for (let i = 0; i < s.length - 1; i++) a.push(s.slice(i, i + 2)); return a; };
const dice = (a, b) => { if (!a || !b) return 0; if (a.length < 2 || b.length < 2) return a === b ? 1 : 0; const A = bigr(a), B = bigr(b).slice(); let n = 0; A.forEach(x => { const i = B.indexOf(x); if (i >= 0) { n++; B.splice(i, 1); } }); return 2 * n / (A.length + bigr(b).length); };
const searchStations0 = searchStations;
searchStations = function (rawQuery, limit = 200) {
  const raw = String(rawQuery || "").trim();
  if (!raw) return searchStations0(raw, limit);
  const all = state.stations || [];
  const out = [], seen = new Set(), add = s => { const k = String(s.BUSSTOP_ID); if (!seen.has(k)) { seen.add(k); out.push(s); } };
  searchStations0(raw, limit).forEach(add);
  const q = stopNorm(raw);
  if (q && q !== raw.toLowerCase().replace(/\s+/g, "")) searchStations0(q, limit).forEach(add);
  // 초성
  if (/^[ㄱ-ㅎ\s]+$/.test(raw)) { const c = raw.replace(/\s+/g, ""); all.filter(s => hgCho(stopNorm(s.BUSSTOP_NAME)).includes(c)).sort((a, b) => hgCho(stopNorm(a.BUSSTOP_NAME)).indexOf(c) - hgCho(stopNorm(b.BUSSTOP_NAME)).indexOf(c)).forEach(add); }
  // 여러 단어: 모두 들어간 이름 (다음 정류장 이름도 함께 봐요)
  const toks = raw.split(/\s+/).map(stopNorm).filter(Boolean);
  if (toks.length > 1) all.filter(s => { const h = stopNorm(s.BUSSTOP_NAME) + "|" + stopNorm(s.NEXT_BUSSTOP); return toks.every(t => h.includes(t)); }).forEach(add);
  // 오타·비슷한 이름
  if (out.length < 3 && q.length >= 2 && !/^\d+$/.test(q)) {
    const tk = toks.filter(x => x.length >= 2);
    all.map(s => { const n = stopNorm(s.BUSSTOP_NAME), hit = tk.length > 1 ? tk.filter(x => n.includes(x)).length / tk.length : 0; return [s, dice(q, n) + 0.6 * hit, hit]; })
      .filter(x => x[1] >= 0.5).sort((a, b) => b[2] - a[2] || b[1] - a[1]).slice(0, 15).forEach(x => add(x[0]));
  }
  return out.slice(0, limit);
};
// 자동완성(버스·정류장 입력칸): 정류장은 똑똑한 검색 결과를 그대로
const busAcList0 = busAcList;
busAcList = function (q, opt) {
  const raw = String(q || "").trim();
  if (!raw || !opt.stops) return busAcList0(q, opt);
  const out = opt.lines ? busAcList0(q, Object.assign({}, opt, { stops: false })) : [];
  searchStations(raw, 40).slice(0, opt.lines ? 7 : 10).forEach(s => out.push({ kind: "stop", s }));
  return out;
};
// 🔍 검색 결과의 정류장도 똑똑한 검색으로 (결과 카드마다 ☆)
const easySearch0 = easySearch;
easySearch = function () {
  easySearch0.apply(this, arguments);
  const raw = $("easyQuery").value.trim(), box = $("easyResults");
  if (!raw) { favRenderAll(); return; }
  const stops = searchStations(raw, 12);
  const have = new Set([...box.querySelectorAll("[data-stop]")].map(b => b.dataset.stop));
  if (stops.length && stops.some(s => !have.has(String(s.BUSSTOP_ID)))) {
    const html = `<div class="easy-section">🚏 정류장 (${stops.length})</div>` + stops.map(s => `
      <button class="easy-card" data-stop="${esc(s.BUSSTOP_ID)}">
        <span><strong style="font-size:17px;">${easyStopName(s)}</strong><br>
          <span class="muted" style="font-size:12px;">정류장 번호 ${esc(s.ARS_ID || "-")}</span></span>
        <span class="go">›</span>
      </button>`).join("");
    const sec = [...box.querySelectorAll(".easy-section")].find(x => /정류장/.test(x.textContent));
    if (sec) { let n = sec.nextElementSibling; while (n && !n.classList.contains("easy-section")) { const nx = n.nextElementSibling; n.remove(); n = nx; } sec.remove(); }
    const p = box.querySelector("p.muted"); if (p && !box.querySelector("[data-line]")) p.remove();
    box.insertAdjacentHTML("beforeend", html);
  }
  favStarCards();
};
function favStarCards() {
  document.querySelectorAll("#easyResults .easy-card").forEach(c => {
    const k = c.dataset.line ? "bus" : c.dataset.stop ? "stop" : null; if (!k) return;
    const id = c.dataset.line || c.dataset.stop;
    let s = c.querySelector(".fav-star");
    if (!s) { s = document.createElement("span"); s.className = "fav-star"; s.dataset.fk = k; s.dataset.fid = id; c.insertBefore(s, c.querySelector(".go")); }
    const on = favHas(k, id); s.textContent = on ? "★" : "☆"; s.classList.toggle("on", on); s.title = on ? "자주 찾는 목록에서 빼기" : "자주 찾는 목록에 넣기";
  });
}
// 최근 본 정류장
function recentStops() { try { return JSON.parse(localStorage.getItem(RECENT_STOP_KEY) || "[]").map(String); } catch { return []; } }
function recentStopAdd(id) { if (!id) return; try { const a = [String(id), ...recentStops().filter(x => x !== String(id))].slice(0, 5); localStorage.setItem(RECENT_STOP_KEY, JSON.stringify(a)); } catch {} }

// ---- 칩 그리기 ----
const lineChipName = l => `${l.LINE_NAME}번`;
const stopChipName = s => s.BUSSTOP_NAME;
const stopChipSub = s => s.NEXT_BUSSTOP ? `${s.NEXT_BUSSTOP} 방면` : (s.ARS_ID ? `번호 ${s.ARS_ID}` : "");
function favSectionHtml(k, where) {
  const ids = favGet(k), ed = favEdit[k];
  const items = ids.map(id => [id, k === "bus" ? favLine(id) : favStop(id)]).filter(x => x[1]);
  const title = k === "bus" ? "⭐ 자주 찾는 버스" : "⭐ 자주 찾는 정류장";
  const chips = items.map(([id, o], i) => {
    const c = k === "bus" ? ((typeof NV_KIND_COLOR !== "undefined" && NV_KIND_COLOR[String(o.LINE_KIND)]) || "#1f6feb") : "#f97316";
    const label = k === "bus" ? `<b style="color:${c}">🚌 ${esc(lineChipName(o))}</b><small>${esc(o.DIR_UP_NAME || "")}↔${esc(o.DIR_DOWN_NAME || "")}</small>` : `<b>🚏 ${esc(stopChipName(o))}</b><small>${esc(stopChipSub(o))}</small>`;
    return `<span class="fav-chip${ed ? " ed" : ""}" data-fopen="${k}:${esc(id)}" data-where="${where}">${ed && i ? `<i data-fmove="${k}:${esc(id)}" title="앞으로">◀</i>` : ""}<span class="fc-t">${label}</span>${ed ? `<i data-fdel="${k}:${esc(id)}" title="삭제">✕</i>` : ""}</span>`;
  }).join("");
  const empty = !items.length ? `<span class="muted fav-empty">${k === "bus" ? "검색 결과나 버스 화면의 ☆를 누르거나 「＋ 추가」로 넣어 두면, 번호를 찾지 않고 바로 볼 수 있어요." : "정류장 화면의 ☆나 「＋ 추가」로 넣어 두면 바로 도착 정보를 볼 수 있어요."}</span>` : "";
  return `<div class="fav-sec" data-fsec="${k}">
    <div class="fav-head"><span>${title}</span>${items.length ? `<button type="button" class="fav-tbtn" data-fedit="${k}">${ed ? "완료" : "편집"}</button>` : ""}</div>
    <div class="fav-row">${chips}${empty}<span class="fav-chip add" data-fadd="${k}" data-where="${where}">＋ 추가</span></div>
    <div class="fav-addbox" data-faddbox="${k}" style="display:none;"><div class="row" style="position:relative;"><input type="search" class="grow" id="favAdd_${where}_${k}" placeholder="${k === "bus" ? "버스 번호 (예: 01, 급행03, 마을700)" : "정류장 이름·초성·번호 (예: 송정역, ㄱㅈㅅㅈㅇ, 5140)"}" autocomplete="off"/></div></div>
  </div>`;
}
function recentHtml(where) {
  const ids = recentStops().filter(id => favStop(id) && !favHas("stop", id));
  if (!ids.length) return "";
  return `<div class="fav-sec"><div class="fav-head"><span>🕘 최근 본 정류장</span><button type="button" class="fav-tbtn" data-frclear="1">지우기</button></div><div class="fav-row">${ids.map(id => { const s = favStop(id); return `<span class="fav-chip rc" data-fopen="stop:${esc(id)}" data-where="${where}"><span class="fc-t"><b>🚏 ${esc(stopChipName(s))}</b><small>${esc(stopChipSub(s))}</small></span><i data-fstar="stop:${esc(id)}" title="자주 찾는 정류장에 넣기">☆</i></span>`; }).join("")}</div></div>`;
}
function favRenderAll() {
  if (!state.lines || !state.lines.length || !state.stationById) return;
  const e = document.getElementById("easyChips");
  if (e && !($("easyQuery") && $("easyQuery").value.trim())) e.innerHTML = favSectionHtml("bus", "easy") + favSectionHtml("stop", "easy") + recentHtml("easy");
  else if (e) e.innerHTML = "";
  let s = document.getElementById("favStationBox");
  if (!s) { const anchor = document.getElementById("stationMatchInfo"); if (anchor) { s = document.createElement("div"); s.id = "favStationBox"; s.style.marginTop = "8px"; anchor.parentElement.insertBefore(s, anchor); } }
  if (s) s.innerHTML = favSectionHtml("stop", "st") + recentHtml("st");
  let r = document.getElementById("favRouteBox");
  if (!r) { const q = document.getElementById("quickBusChips"); if (q) { r = document.createElement("div"); r.id = "favRouteBox"; r.style.marginTop = "8px"; q.parentElement.insertBefore(r, q); } }
  if (r) r.innerHTML = favSectionHtml("bus", "rt");
  favStarCards(); favDetailBar(true); favStationStar();
  document.querySelectorAll("input[id^=favAdd_]").forEach(inp => {
    const [, where, k] = inp.id.split("_");
    busAcAttach(inp.id, k === "bus"
      ? { lines: true, onLine: l => { favSet("bus", [...favGet("bus"), l.LINE_ID]); } }
      : { stops: true, onStop: st => { favSet("stop", [...favGet("stop"), st.BUSSTOP_ID]); } });
  });
}
easyRenderChips = function () { favRenderAll(); };
function favOpen(k, id, where) {
  if (k === "bus") {
    if (where === "rt") { const l = favLine(id); if (l) { $("routeQuery").value = l.LINE_NAME; renderLines(); selectLine(l); } return; }
    if (!document.getElementById("tab-easy").classList.contains("hidden") || true) { showTab("tab-easy"); easyOpenLine(id); }
    return;
  }
  recentStopAdd(id);
  if (where === "st") {
    const s = favStop(id); if (!s) return;
    const others = searchStations(s.BUSSTOP_NAME).filter(x => String(x.BUSSTOP_ID) !== String(id));
    fillStationSelect("stationIdSelect", [s, ...others]); $("stationIdSelect").value = String(id);
    $("stationQuery").value = s.BUSSTOP_NAME;
    $("stationMatchInfo").textContent = `「${s.BUSSTOP_NAME}」 (정류장 번호 ${s.ARS_ID || "-"}) 도착 정보예요.`;
    loadArriveInfo(String(id)); favStationStar();
    return;
  }
  showTab("tab-easy"); easyOpenStop(id);
}
document.addEventListener("click", e => {
  const t = e.target.closest && e.target.closest("[data-fdel],[data-fmove],[data-fedit],[data-fadd],[data-fopen],[data-fstar],[data-frclear],.fav-star,#favDetailBtn,#favStationBtn");
  if (!t) return;
  e.preventDefault(); e.stopPropagation();
  const kv = v => { const i = v.indexOf(":"); return [v.slice(0, i), v.slice(i + 1)]; };
  if (t.dataset.fdel) { const [k, id] = kv(t.dataset.fdel); favSet(k, favGet(k).filter(x => x !== id)); return; }
  if (t.dataset.fmove) { const [k, id] = kv(t.dataset.fmove); const a = favGet(k), i = a.indexOf(id); if (i > 0) { a.splice(i, 1); a.splice(i - 1, 0, id); favSet(k, a); } return; }
  if (t.dataset.fedit) { const k = t.dataset.fedit; favEdit[k] = !favEdit[k]; favRenderAll(); return; }
  if (t.dataset.frclear) { try { localStorage.removeItem(RECENT_STOP_KEY); } catch {} favRenderAll(); return; }
  if (t.dataset.fstar) { const [k, id] = kv(t.dataset.fstar); favToggle(k, id); return; }
  if (t.dataset.fadd) { const sec = t.closest(".fav-sec"), box = sec && sec.querySelector(".fav-addbox"); if (box) { const on = box.style.display === "none"; box.style.display = on ? "" : "none"; if (on) setTimeout(() => box.querySelector("input").focus(), 30); } return; }
  if (t.classList.contains("fav-star")) { favToggle(t.dataset.fk, t.dataset.fid); return; }
  if (t.id === "favDetailBtn") { favToggle(t.dataset.fk, t.dataset.fid); return; }
  if (t.id === "favStationBtn") { const v = $("stationIdSelect").value; if (v) favToggle("stop", v); return; }
  if (t.dataset.fopen) { if (t.classList.contains("ed")) return; const [k, id] = kv(t.dataset.fopen); favOpen(k, id, t.dataset.where); }
}, true);
// 상세 화면 위 ☆ 버튼 (버스·정류장)
function favDetailBar(force) {
  const card = document.getElementById("easyDetailCard"); if (!card) return;
  const v = easyState.view, id = easyState.id, k = v === "line" ? "bus" : v === "stop" ? "stop" : null;
  let bar = document.getElementById("favDetailBar");
  if (!bar) { bar = document.createElement("div"); bar.id = "favDetailBar"; bar.style.cssText = "margin-top:10px;"; const d = document.getElementById("easyDetail"); d.parentElement.insertBefore(bar, d); }
  const key = `${k}:${id}:${k ? favHas(k, id) : ""}`;
  if (!force && bar.dataset.key === key) return;
  bar.dataset.key = key;
  if (!k || !id) { bar.innerHTML = ""; return; }
  if (k === "stop") recentStopAdd(id);
  const on = favHas(k, id), o = k === "bus" ? favLine(id) : favStop(id);
  const nm = o ? (k === "bus" ? lineChipName(o) : o.BUSSTOP_NAME) : "";
  bar.innerHTML = `<button type="button" id="favDetailBtn" class="fav-big${on ? " on" : ""}" data-fk="${k}" data-fid="${esc(id)}">${on ? "★" : "☆"} ${esc(nm)} ${on ? "자주 찾는 목록에 있어요 (누르면 빼기)" : (k === "bus" ? "자주 찾는 버스에 넣기" : "자주 찾는 정류장에 넣기")}</button>`;
}
// 정류장 도착 정보 탭: 고른 정류장 옆 ☆
function favStationStar() {
  const sel = document.getElementById("stationIdSelect"); if (!sel) return;
  let b = document.getElementById("favStationBtn");
  if (!b) { b = document.createElement("button"); b.type = "button"; b.id = "favStationBtn"; b.className = "fav-big sm"; sel.after(b); }
  const v = sel.value, on = v && favHas("stop", v);
  b.style.display = v ? "" : "none";
  b.textContent = on ? "★ 자주 찾는 정류장" : "☆ 자주 찾는 정류장에 넣기";
  b.classList.toggle("on", !!on);
}
(() => {
  const st = document.createElement("style");
  st.textContent = `
  .fav-sec{margin-top:10px;}
  .fav-head{display:flex;align-items:center;gap:8px;font-size:13px;font-weight:800;color:var(--muted,#6b7280);margin-bottom:5px;}
  .fav-tbtn{border:1px solid var(--border,#e5e7eb);background:#fff;border-radius:999px;padding:2px 10px;font-size:12px;cursor:pointer;color:#374151;}
  .fav-row{display:flex;flex-wrap:wrap;gap:6px;align-items:stretch;}
  .fav-chip{display:inline-flex;align-items:center;gap:6px;border:1px solid var(--border,#e5e7eb);background:#fff;border-radius:12px;padding:7px 11px;cursor:pointer;color:#111827;max-width:100%;box-shadow:0 1px 2px rgba(0,0,0,.05);}
  .fav-chip:hover{border-color:#93c5fd;background:#f8fbff;}
  .fav-chip .fc-t{display:flex;flex-direction:column;line-height:1.25;min-width:0;}
  .fav-chip .fc-t b{font-size:15px;white-space:nowrap;}
  .fav-chip .fc-t small{font-size:11px;color:#6b7280;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:180px;}
  .fav-chip i{font-style:normal;font-size:13px;color:#9ca3af;padding:2px 4px;border-radius:6px;}
  .fav-chip i[data-fdel]{color:#dc2626;font-weight:800;background:#fee2e2;}
  .fav-chip i[data-fstar]{color:#f59e0b;font-size:16px;}
  .fav-chip.ed{cursor:default;border-style:dashed;}
  .fav-chip.add{border-style:dashed;color:#1d4ed8;font-weight:700;}
  .fav-chip.rc{background:#fafafa;}
  .fav-empty{font-size:12.5px;align-self:center;}
  .fav-addbox{margin-top:6px;max-width:420px;}
  .easy-card .fav-star{font-size:22px;color:#cbd5e1;padding:0 8px;line-height:1;cursor:pointer;flex:none;}
  .easy-card .fav-star.on{color:#f59e0b;}
  .fav-big{border:1px solid #fcd34d;background:#fffbeb;color:#92400e;border-radius:10px;padding:8px 12px;font-size:14px;font-weight:700;cursor:pointer;}
  .fav-big.on{background:#f59e0b;border-color:#f59e0b;color:#fff;}
  .fav-big.sm{margin-left:6px;padding:6px 10px;font-size:13px;white-space:nowrap;}`;
  document.head.appendChild(st);
  const tick = () => { try { favDetailBar(false); } catch {} };
  setInterval(tick, 600);
  const t0 = setInterval(() => { if (state.lines && state.lines.length && state.stationById && state.stationById.size) { clearInterval(t0); favRenderAll(); } }, 500);
  document.addEventListener("change", e => { if (e.target && e.target.id === "stationIdSelect") { favStationStar(); recentStopAdd(e.target.value); } });
  document.addEventListener("input", e => { if (e.target && e.target.id === "easyQuery" && !e.target.value.trim()) setTimeout(favRenderAll, 50); });
  const mo = new MutationObserver(() => favStarCards());
  const er = document.getElementById("easyResults"); if (er) mo.observe(er, { childList: true });
})();

// 🧭 길찾기 지도: 「출발지 찍기」·「도착지 찍기」를 누른 뒤에만 지도에서 찍혀요 (blk172)
//  - 처음엔 아무것도 선택돼 있지 않아요 → 지도를 눌러도 출발·도착이 찍히지 않아요
//  - 「🟢 출발지 찍기」 누름 → 지도에서 한 번 누르면 출발지 · 「🔴 도착지 찍기」 누름 → 도착지 (찍고 나면 선택이 풀려요)
//  - 같은 버튼을 한 번 더 누르면 선택 취소
(() => {
  const paint = () => {
    const a = document.getElementById("planPickStart"), b = document.getElementById("planPickEnd");
    if (a) { a.style.cssText = planState.armed === "start" ? "background:#16a34a;color:#fff;border-color:#16a34a;" : ""; a.classList.toggle("armed", planState.armed === "start"); }
    if (b) { b.style.cssText = planState.armed === "end" ? "background:#dc2626;color:#fff;border-color:#dc2626;" : ""; b.classList.toggle("armed", planState.armed === "end"); }
    const c = planState.map && planState.map.getContainer(); if (c && !planState.map._photoMode) c.style.cursor = planState.armed ? "crosshair" : "";
  };
  window.planPickPaint = paint;
  planState.armed = null;
  // 처음·점을 찍은 뒤 자동으로 '출발지 찍기'가 켜지던 것을 없애요 (모양만 선택 상태 따라)
  planSetPickMode = function (mode) { planState.pick = mode; setTimeout(paint, 0); };
  // 버튼: 누르면 선택, 한 번 더 누르면 취소 (기존 클릭 처리보다 먼저)
  document.addEventListener("click", e => {
    const b = e.target.closest && e.target.closest("#planPickStart, #planPickEnd");
    if (!b) return;
    e.stopImmediatePropagation(); e.preventDefault();
    const w = b.id === "planPickStart" ? "start" : "end";
    planState.armed = planState.armed === w ? null : w;
    planState.pick = w;
    paint();
    if (planState.armed) { try { toast(w === "start" ? "🟢 지도에서 출발지를 눌러 주세요" : "🔴 지도에서 도착지를 눌러 주세요"); } catch {} }
  }, true);
  const p1 = planSetPoint;
  planSetPoint = function (which, p, label) {
    const fromMap = !label && planState.__mapClickAt && Date.now() - planState.__mapClickAt < 80;
    if (fromMap && !planState.armed) {
      planState.__mapClickAt = 0;
      try { toast("출발·도착을 찍으려면 먼저 「🟢 출발지 찍기」나 「🔴 도착지 찍기」를 눌러 주세요"); } catch {}
      return;
    }
    if (fromMap) which = planState.armed;
    const out = p1.call(this, which, p, label);
    if (fromMap) { planState.armed = null; }
    setTimeout(paint, 0);
    return out;
  };
  setTimeout(paint, 500);
})();

// 🏪 카카오 지도일 때 지도 위쪽 편의시설을 카카오맵 앱처럼 '분류 버튼 줄'로 (blk173)
//  - 「상세 보기」 버튼 없이 음식점·카페·편의점·주유소… 버튼이 가로로 늘 보이고, 누르면 바로 표시 · 한 번 더 누르면 끄기
//  - 브이월드 지도일 때는 지금처럼 「주변 편의시설 상세 보기」
const KKP_ROW = ["food", "cafe", "conv", "gas", "park", "khosp", "kpharm", "bank", "mart", "motel", "subway", "culture", "tour", "school", "academy", "kids", "public", "realty", "er"];
function kkpRowPaint(bar) {
  const m = (window.__gjMaps || []).find(x => x.getContainer() === bar.parentElement);
  const ctl = [...KKP_CTLS].find(c => c && m && c.layer && m.hasLayer(c.layer)) || (typeof planState !== "undefined" && planState.map === m ? planState.poi : null);
  if (!ctl) return;
  bar.style.cssText = "position:absolute;top:8px;left:62px;right:54px;z-index:800;display:flex;gap:6px;overflow-x:auto;scrollbar-width:none;padding:2px 2px 4px;-webkit-overflow-scrolling:touch;";
  bar.innerHTML = `<div class="kkp-row">` + KKP_ROW.filter(g => POI_GROUPS[g]).map(g => {
    const n = POI_GROUPS[g], sp = n.indexOf(" "), ic = n.slice(0, sp), tx = n.slice(sp + 1).replace(/·.*$/, "");
    const on = ctl.on && ctl.grp === g, col = POI_COLOR[g] || "#1e3a8a";
    return `<button type="button" data-barg="${g}" class="kkp-pill${on ? " on" : ""}" style="${on ? `background:${col};border-color:${col};color:#fff;` : ""}"><span class="i">${ic}</span>${esc(tx)}</button>`;
  }).join("") + `</div>`;
}
(() => {
  const st = document.createElement("style");
  st.textContent = `.kkp-row{display:flex;gap:6px;flex:none;}
  .kkp-pill{flex:none;display:inline-flex;align-items:center;gap:4px;height:34px;padding:0 12px;border-radius:17px;border:1px solid rgba(0,0,0,.08);background:#fff;color:#222;font-size:13px;font-weight:700;letter-spacing:-.3px;box-shadow:0 1px 4px rgba(0,0,0,.18);cursor:pointer;white-space:nowrap;}
  .kkp-pill .i{font-size:15px;line-height:1;}
  .kkp-pill:active{transform:scale(.97);}
  .poi-bar::-webkit-scrollbar{display:none;}`;
  document.head.appendChild(st);
  const watch = bar => {
    if (bar.__kkpObs) return;
    const fix = () => {
      if (!kkMode()) return;
      const m = (window.__gjMaps || []).find(x => x.getContainer() === bar.parentElement);
      if (!m || !m.__kk) return;
      const fresh = bar.firstElementChild && bar.firstElementChild.classList.contains("kkp-row");
      // 원래 그림이 다시 그려졌거나(분류를 누른 뒤 등) 선택이 바뀌었으면 분류 줄로 다시 그려요
      if (fresh && !bar.__kkpDirty) return;
      bar.__kkpDirty = false;
      kkpRowPaint(bar);
    };
    bar.__kkpObs = new MutationObserver(() => fix());
    bar.__kkpObs.observe(bar, { childList: true });
    bar.addEventListener("click", () => { bar.__kkpDirty = true; setTimeout(fix, 0); });
    fix();
  };
  let was = null;
  const sweep = () => {
    const now = kkMode();
    document.querySelectorAll(".poi-bar").forEach(b => { watch(b); if (now && (!b.firstElementChild || !b.firstElementChild.classList.contains("kkp-row"))) { const m = (window.__gjMaps || []).find(x => x.getContainer() === b.parentElement); if (m && m.__kk) kkpRowPaint(b); } });
    if (was !== null && was !== now && !now) [...KKP_CTLS].forEach(c => { try { c.open = false; c.paintBar && c.paintBar(); } catch {} });
    was = now;
  };
  setInterval(sweep, 1200); setTimeout(sweep, 400);
})();

// 🗺 브이월드 지도로 볼 때는 브이월드 자료만, 브이월드 최신 지도로 (blk175)
//  - 카카오 장소 이름·검색을 쓰지 않아요 (바탕 지도·장소 검색·주변 편의시설 모두 브이월드)
//  - 지도 그림은 브이월드 최신판(주 단위로 새로 받기), 장소 이름은 브이월드 최신 장소 검색 자료
//  - 잘린 이름(「농성공단」/「농성공단어린이공원」)은 온전한 이름으로 합치고, 지도 위 자동 가게 이름표는 숨겨 지도 글씨와 겹쳐 틀려 보이지 않게

// 🗺 브이월드 최신 지도로 (공식 WMTS 1.0.0 · Base/white/midnight/Satellite/Hybrid)
//  - 브이월드가 같은 주소의 지도 그림을 새로 바꿔도 브라우저에 저장된 옛 그림이 남지 않게, 지도 그림 주소에 주(週) 단위 버전을 붙여요
//  - 회색·어두운 지도는 브이월드가 18단계까지만 그려서, 19단계부터는 18단계 그림을 키워 보여 줘요 (그동안 빈 화면이 되던 문제)
//  - 바탕 지도를 다른 것으로 바꿔 두었던 분도 한 번은 브이월드 「🗺 정밀 지도」로 맞춰요 (그 뒤엔 고른 대로)
const VW_LATEST = (() => { const d = new Date(), y = d.getFullYear(), s = new Date(y, 0, 1); return y + "w" + Math.ceil(((d - s) / 864e5 + s.getDay() + 1) / 7); })();
function vwLatestFix(m) {
  if (!m || !m._baseTiles || m.__vwLatest) return;
  m.__vwLatest = true;
  const fix = l => {
    if (!l) return;
    if (l.eachLayer && !(l instanceof L.TileLayer)) { l.eachLayer(fix); return; }
    if (!(l instanceof L.TileLayer) || l instanceof L.TileLayer.WMS || !/api\.vworld\.kr\/req\/wmts/.test(l._url || "")) return;
    if (/\/(white|midnight)\//.test(l._url)) { l.options.maxNativeZoom = 18; l.options.maxZoom = 21; }
    else { l.options.maxNativeZoom = 19; l.options.maxZoom = 21; }
    if (!/[?&]v=/.test(l._url)) l.setUrl(l._url + "?v=" + VW_LATEST, !m.hasLayer(l));
  };
  Object.values(m._baseTiles).forEach(fix);
}
(() => {
  // 한 번만: 바탕 지도를 브이월드 정밀 지도로
  try {
    if (localStorage.getItem("gjbis_vw_latest") !== "1") {
      if (typeof vworldKey === "function" && vworldKey()) localStorage.setItem("gjbis_basemap2", "🗺 정밀 지도");
      localStorage.setItem("gjbis_vw_latest", "1");
    }
  } catch {}
  const ab = addBaseLayers;
  addBaseLayers = function (m) {
    const out = ab.apply(this, arguments);
    try { vwLatestFix(m); } catch {}
    return out;
  };
  const sweep = () => (window.__gjMaps || []).forEach(m => { try { vwLatestFix(m); } catch {} });
  sweep(); setTimeout(sweep, 1500); setTimeout(sweep, 5000);
})();

(() => {
  // 카카오 장소 검색은 카카오 지도일 때만 (브이월드 모드면 빈 결과 → 브이월드 검색만 보여요)
  const kp0 = kakaoPlaces;
  kakaoPlaces = async function () { if (!window.GJ_KAKAO) return []; return kp0.apply(this, arguments); };
  // 예전 「글씨 없는 지도」 설정 정리
  try { if (localStorage.getItem("gjbis_basemap2") === "🗺 글씨 없는 지도") localStorage.setItem("gjbis_basemap2", "🗺 정밀 지도"); localStorage.removeItem("gjbis_vw_nolabel2"); } catch {}
  // 브이월드 모드에선 지도 위 자동 가게 이름표(nv-lbl)를 숨겨요 — 지도 그림 글씨와 겹쳐 엉뚱해 보였어요
  const st = document.createElement("style"); st.textContent = `.nv-lbl{display:none !important;}`; document.head.appendChild(st);
})();
// 브이월드 모드 이름 다듬기 (blk176)
//  - 같은 자리(60m 안)에 한두 글자만 다른 이름이 둘 있으면, 바른 낱말(행정복지센터·초등학교·어린이공원 등)로 끝나는 쪽만 남겨요 (예: 「농성2동행동복지센터」 ✕)
//  - 브이월드 모드의 검색은 브이월드 자료만 (국토지리정보원 바로e맵 결과는 빼요)
const VW_OK_SUFFIX = /(행정복지센터|주민센터|초등학교|중학교|고등학교|대학교|어린이공원|근린공원|소공원|체육공원|공원|파출소|지구대|경찰서|소방서|119안전센터|우체국|도서관|보건소|보건지소|병원|의원|약국|역|터미널|시장|아파트|교회|성당|사찰|유치원|어린이집)$/;
function editDist(a, b) { if (Math.abs(a.length - b.length) > 2) return 9; const d = Array.from({ length: a.length + 1 }, (_, i) => [i]); for (let j = 1; j <= b.length; j++) d[0][j] = j; for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); return d[a.length][b.length]; }
function vwTypoFix(list) {
  if (!Array.isArray(list) || list.length < 2) return list;
  const nm = x => String(x && x.name || "").replace(/\s+/g, "");
  const drop = new Set();
  for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
    const a = list[i], b = list[j]; if (!a || !b || !a.lat || !b.lat) continue;
    const A = nm(a), B = nm(b); if (!A || !B || A === B) continue;
    if (Math.abs(a.lat - b.lat) > 0.0006 || Math.abs(a.lng - b.lng) > 0.0007) continue;
    if (editDist(A, B) > 2) continue;
    const okA = VW_OK_SUFFIX.test(A), okB = VW_OK_SUFFIX.test(B);
    if (okA && !okB) drop.add(b); else if (okB && !okA) drop.add(a);
  }
  return drop.size ? list.filter(x => !drop.has(x)) : list;
}
(() => {
  const s0 = vwSearch;
  vwSearch = async function () {
    let r = await s0.apply(this, arguments);
    if (!Array.isArray(r)) return r;
    if (!window.GJ_KAKAO) r = r.filter(x => x && x.src !== "ngii" && x.src !== "kakao");
    return vwTypoFix(r);
  };
  const p0 = vwPoiCell;
  vwPoiCell = async function () { const r = await p0.apply(this, arguments); return Array.isArray(r) ? vwTypoFix(r) : r; };
})();

// 🏷 브이월드 지도: 브이월드 공간정보로 카카오 지도처럼 다양한 이름 표시 (blk177)
//  - 동 이름(읍면동 경계) · 학교·도서관·관공서·경찰·소방·우체국·보건소·공원·역·터미널·시장·백화점·병원·교회 (장소 검색) · 아파트·빌딩 이름(건물 정보) · 가게(편의시설 자료)
//  - 확대할수록 더 많이: 동(13~16) → 역·학교·관공서·공원(15~) → 병원·시장·아파트(16~) → 빌딩·가게(18~)
//  - 이름표 바탕을 살짝 흰색으로 깔아, 지도 그림에 인쇄된 (옛) 글씨와 겹쳐도 바른 이름이 또렷하게 보여요
//  - 브이월드 자료만 써요(카카오 지도일 때는 안 보여요) · 받은 자료는 이 기기에 3일 보관해 다시 받지 않아요
const VWN_Q = ["학교", "대학교", "도서관", "행정복지센터", "구청", "시청", "경찰서", "파출소", "지구대", "소방서", "119안전센터", "우체국", "보건소", "공원", "역", "터미널", "시장", "백화점", "병원", "교회", "성당", "아파트", "빌딩", "호텔", "체육관", "문화센터", "복지관", "법원", "세무서"];
const VWN_CLS = [
  [/지하철|도시철도|철도역|역사$|기차역/, "st", "🚇"], [/터미널/, "st", "🚌"],
  [/초등학교|중학교|고등학교|대학교|학교/, "sc", "🏫"], [/도서관/, "lib", "📚"],
  [/행정복지센터|주민센터|구청|시청|군청|도청|법원|세무서|공공기관|행정기관|관공서/, "gov", "🏛"],
  [/경찰|파출소|지구대/, "gov", "🚓"], [/소방|119/, "gov", "🚒"], [/우체국/, "gov", "📮"], [/보건소|보건지소/, "hosp", "🏥"],
  [/공원|녹지/, "park", "🌳"], [/시장/, "mall", "🛍"], [/백화점|쇼핑/, "mall", "🏬"], [/종합병원|병원/, "hosp", "🏥"],
  [/교회|성당|사찰|절/, "rel", "⛪"], [/아파트|공동주택/, "apt", "🏢"], [/호텔/, "mall", "🏨"], [/체육|문화|복지관|공연|전시|박물관|미술관/, "cul", "🎭"], [/빌딩|업무시설/, "bld", "🏢"]
];
const VWN_PRI = { dong: 0, st: 1, gov: 2, sc: 2, lib: 2, park: 3, hosp: 4, mall: 4, cul: 5, rel: 6, apt: 6, bld: 7, shop: 8 };
const VWN_MINZ = { dong: 13, st: 15, gov: 15, sc: 15, lib: 15, park: 15, hosp: 16, mall: 16, cul: 16, rel: 17, apt: 16, bld: 18, shop: 18 };
const vwnMem = new Map();
async function vwnCache(k, age, fn) {
  if (vwnMem.has(k)) return vwnMem.get(k);
  const p = (async () => { const h = await gjStore.get(k, age); if (h) return h; const v = await fn(); if (v) gjStore.set(k, v); return v; })();
  vwnMem.set(k, p); const v = await p; if (!v) vwnMem.delete(k); return v;
}
const vwnCenter = g => { // 가장 큰 고리의 가운데
  try {
    const polys = g.type === "MultiPolygon" ? g.coordinates : g.type === "Polygon" ? [g.coordinates] : [];
    let best = null, ba = -1;
    polys.forEach(p => { const r = p[0]; let a = 0, cx = 0, cy = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const f = r[j][0] * r[i][1] - r[i][0] * r[j][1]; a += f; cx += (r[j][0] + r[i][0]) * f; cy += (r[j][1] + r[i][1]) * f; } if (Math.abs(a) > ba && a) { ba = Math.abs(a); best = [cy / (3 * a), cx / (3 * a)]; } });
    return best;
  } catch { return null; }
};
async function vwnLandmarks(key) {
  return vwnCache("vwn:lm3:" + key, 3 * 864e5, async () => {
    const [y, x] = key.split(":").map(Number);
    const bb = `${(x * POI_CELL).toFixed(4)},${(y * POI_CELL).toFixed(4)},${((x + 1) * POI_CELL).toFixed(4)},${((y + 1) * POI_CELL).toFixed(4)}`;
    const parts = await Promise.all(VWN_Q.map(q => vwJsonp({ query: q, type: "place", size: 100, bbox: bb }, 12000)));
    if (parts.every(p => p === null)) return null;
    const out = [], seen = new Set();
    parts.forEach(r => vwItems(r).forEach(i => {
      const v = vwNorm(i, "place");
      if (!v.name || !v.lat || seen.has(v.id)) return;
      if (/진출입시설|입구$|출입구|주차장|관리사무소|경비실|근린생활시설|대피소|대피시설|안내실|협동조합|교실$|학원|교습|재활용|매점|행정실|교무실|체육창고|급식/.test(v.cat + "|" + v.name) || /[,/]/.test(v.name)) return;
      const c = VWN_CLS.find(([re]) => re.test(v.cat) || re.test(v.name)); if (!c) return;
      if (c[1] === "st" && !/역$|터미널/.test(v.name)) return;
      if (c[1] === "sc" && !/(초등학교|중학교|고등학교|대학교|학교|대학|캠퍼스)$/.test(v.name)) return;
      if (/동물병원|애견|반려|펫/.test(v.name + v.cat)) return;
      if (c[2] === "🏨" && !/호텔/.test(v.cat)) return;
      if (c[1] === "apt" && !/아파트|APT|빌|타운|캐슬|자이|푸르지오|힐스테이트|아이파크|더샵|e편한|센트럴|팰리스|파크/.test(v.name)) return;
      seen.add(v.id);
      out.push({ t: c[1], ic: c[2], name: v.name.replace(/\s*(정문|후문|본관)$/, ""), lat: v.lat, lng: v.lng });
    }));
    return out;
  });
}
async function vwnDongs(key) {
  return vwnCache("vwn:emd:" + key, 30 * 864e5, async () => {
    const [y, x] = key.split(":").map(Number);
    const r = await areaJsonp({ data: "LT_C_ADEMD_INFO", geomFilter: `BOX(${x * POI_CELL},${y * POI_CELL},${(x + 1) * POI_CELL},${(y + 1) * POI_CELL})`, geometry: "true", size: "50" });
    const f = r && r.response && r.response.result && r.response.result.featureCollection;
    if (!f) return r && r.response && r.response.status === "NOT_FOUND" ? [] : null;
    return f.features.map(ft => { const c = vwnCenter(ft.geometry); return c && { t: "dong", name: ft.properties.emd_kor_nm, lat: c[0], lng: c[1] }; }).filter(Boolean);
  });
}
async function vwnBuildings(key) { // 0.0025° 작은 칸
  return vwnCache("vwn:bd:" + key, 3 * 864e5, async () => {
    const [y, x] = key.split(":").map(Number), S = 0.0025;
    const r = await areaJsonp({ data: "LT_C_SPBD", geomFilter: `BOX(${x * S},${y * S},${(x + 1) * S},${(y + 1) * S})`, geometry: "true", size: "1000" });
    const f = r && r.response && r.response.result && r.response.result.featureCollection;
    if (!f) return r && r.response && r.response.status === "NOT_FOUND" ? [] : null;
    const out = [];
    f.features.forEach(ft => {
      const p = ft.properties, n = String(p.buld_nm || "").trim(); if (!n || n.length < 2 || /^\d|창고|화장실|경비|관리동|기계실|주차|부속|^주택$|^상가$|^근린/.test(n)) return;
      const c = vwnCenter(ft.geometry); if (!c) return;
      const dc = String(p.buld_nm_dc || "").trim();
      out.push({ t: /아파트|APT/i.test(n) ? "apt" : "bld", ic: "🏢", name: dc && !/^\d+동$/.test(dc) && n.length < 14 ? n : n, dongNo: /^\d+동$/.test(dc) ? dc : "", lat: c[0], lng: c[1], fl: +p.gro_flo_co || 0 });
    });
    // 같은 아파트 여러 동은 하나만 (가장 높은 동)
    const byName = new Map(); out.forEach(b => { const o = byName.get(b.name); if (!o || b.fl > o.fl) byName.set(b.name, b); });
    return [...byName.values()].filter(b => b.t === "apt" || b.fl >= 3 || /빌딩|타워|센터|플라자|병원|교회|학교|회관|청사/.test(b.name));
  });
}
function vwnAttach(m) {
  if (!m || m.__vwn) return;
  if (!m.getPane("vwnPane")) { const p = m.createPane("vwnPane"); p.style.zIndex = 450; p.style.pointerEvents = "none"; }
  const lay = L.layerGroup(); const S = m.__vwn = { lay, seq: 0 };
  const run = async () => {
    const my = ++S.seq;
    const onVw = !m.__kk && !window.GJ_KAKAO && m._baseTiles && Object.entries(m._baseTiles).some(([n, l]) => m.hasLayer(l) && /정밀|회색|어두운|기본|위성|글씨 없는/.test(n));
    if (!onVw) { lay.clearLayers(); if (m.hasLayer(lay)) m.removeLayer(lay); return; }
    if (!m.hasLayer(lay)) lay.addTo(m);
    const z = m.getZoom(); if (z < 13) { lay.clearLayers(); return; }
    const b = m.getBounds();
    const cells = (size, max) => { const k = []; for (let y = Math.floor(b.getSouth() / size); y <= Math.floor(b.getNorth() / size); y++) for (let x = Math.floor(b.getWest() / size); x <= Math.floor(b.getEast() / size); x++) k.push(`${y}:${x}`); return k.length > max ? [] : k; };
    const big = cells(POI_CELL, 30), small = z >= 18 ? cells(0.0025, 12) : [];
    const jobs = [];
    big.forEach(k => jobs.push(vwnDongs(k)));
    if (z >= 15) big.slice(0, 16).forEach(k => jobs.push(vwnLandmarks(k)));
    small.forEach(k => jobs.push(vwnBuildings(k)));
    if (z >= 18) big.slice(0, 6).forEach(k => jobs.push(Promise.resolve(poiCache.get(k) instanceof Array ? poiCache.get(k) : poiFetchCell(k)).then(v => (v || []).filter(p => p && p.name && p.src !== "kakao").map(p => ({ t: "shop", ic: p.ic || "•", name: p.name, lat: p.lat, lng: p.lng }))).catch(() => [])));
    const parts = await Promise.all(jobs.map(j => Promise.resolve(j).catch(() => null)));
    if (my !== S.seq) return;
    if (jobs.length && parts.every(p => p === null) && typeof NL_NAME !== "undefined" && m._baseTiles && m.hasLayer(m._baseTiles[NL_NAME])) {
      // 브이월드 이름을 못 받으면 글씨 있는 정밀 지도로
      m.__nlFail = true; m.removeLayer(m._baseTiles[NL_NAME]); (m._baseTiles["🗺 정밀 지도"] || m._baseTiles["🗺 기본 지도"]).addTo(m); lay.clearLayers(); return;
    }
    let items = parts.flat().filter(Boolean);
    // 동은 칸마다 나뉘어 와서 이름별로 하나
    const dong = new Map(); items = items.filter(it => { if (it.t !== "dong") return true; if (!dong.has(it.name)) dong.set(it.name, it); return false; });
    items.push(...dong.values());
    try { items = vwTypoFix(items); } catch {}
    // 같은 자리(약 80m)의 같은 종류 둘 중 하나만 바른 이름꼴(…공원/…학교/…센터 등)이면 그쪽만 (예: 「염주」 ✕ 「농성어린이공원」 ○)
    items = items.filter(a => a.t === "dong" || VW_OK_SUFFIX.test(a.name.replace(/\s+/g, "")) || !items.some(c => c !== a && c.t === a.t && VW_OK_SUFFIX.test(c.name.replace(/\s+/g, "")) && Math.abs(c.lat - a.lat) < 0.0008 && Math.abs(c.lng - a.lng) < 0.0009));
    // 잘린 이름(「농성」/「농성어린이공원」)은 온전한 이름만
    items = items.filter(a => a.t === "dong" || !items.some(c => c !== a && c.t !== "dong" && c.name.length > a.name.length && c.name.startsWith(a.name) && Math.abs(c.lat - a.lat) < 0.002 && Math.abs(c.lng - a.lng) < 0.0024));
    const seen = [];
    const sz = m.getSize(), boxes = [];
    lay.clearLayers();
    items.filter(it => z >= VWN_MINZ[it.t] && !(it.t === "dong" && z > 16) && b.contains([it.lat, it.lng]))
      .sort((a, c) => VWN_PRI[a.t] - VWN_PRI[c.t] || (c.fl || 0) - (a.fl || 0))
      .forEach(it => {
        const nk = it.name.replace(/\s+/g, "");
        if (seen.some(s => ((s.nk === nk && Math.abs(s.lat - it.lat) < 0.004 && Math.abs(s.lng - it.lng) < 0.005) || (s.nk.includes(nk) && nk.length >= 4 && Math.abs(s.lat - it.lat) < 0.0012 && Math.abs(s.lng - it.lng) < 0.0014)))) return;
        const pt = m.latLngToContainerPoint([it.lat, it.lng]);
        const dongL = it.t === "dong", fs = dongL ? 14 : it.t === "shop" || it.t === "bld" ? 11 : 12;
        const w = Math.round(it.name.length * fs * 0.98 + (dongL ? 12 : 26)), h = dongL ? 22 : 20;
        const bx = [pt.x - (dongL ? w / 2 : 10), pt.y - h / 2, pt.x + (dongL ? w / 2 : w - 10), pt.y + h / 2];
        if (bx[0] < 2 || bx[1] < 2 || bx[2] > sz.x - 2 || bx[3] > sz.y - 2) return;
        if (boxes.some(o => !(bx[2] + 3 < o[0] || bx[0] - 3 > o[2] || bx[3] + 1 < o[1] || bx[1] - 1 > o[3]))) return;
        boxes.push(bx); seen.push({ nk, lat: it.lat, lng: it.lng });
        const html = dongL ? `<div class="vwn vwn-dong">${esc(it.name)}</div>` : `<div class="vwn vwn-${it.t}"><span class="vi">${it.ic}</span><span class="vt">${esc(it.name)}</span></div>`;
        L.marker([it.lat, it.lng], { pane: "vwnPane", interactive: false, keyboard: false, icon: L.divIcon({ className: "", iconSize: [w, h], iconAnchor: dongL ? [w / 2, h / 2] : [10, h / 2], html }) }).addTo(lay);
      });
  };
  let tmr = null; const later = () => { clearTimeout(tmr); tmr = setTimeout(run, 400); };
  m.on("moveend zoomend baselayerchange", later);
  m.on("zoomstart", () => lay.clearLayers());
  S.run = later; later();
}
(() => {
  const st = document.createElement("style");
  st.textContent = `.vwn{display:inline-flex;align-items:center;gap:3px;white-space:nowrap;font-size:12px;font-weight:700;letter-spacing:-.5px;color:#1f2937;line-height:1;
    text-shadow:-1px 0 #fff,1px 0 #fff,0 -1px #fff,0 1px #fff;}
  .vwn .vi{display:inline-flex;align-items:center;justify-content:center;width:18px;height:18px;border-radius:50%;background:#fff;box-shadow:0 0 0 1.5px currentColor,0 1px 2px rgba(0,0,0,.25);font-size:10.5px;text-shadow:none;flex:none;}
  .vwn .vt{background:rgba(255,255,255,.86);border-radius:4px;padding:2px 4px;}
  .vwn-dong{font-size:14px;font-weight:800;color:#4b5563;letter-spacing:1.5px;background:rgba(255,255,255,.7);border-radius:6px;padding:2px 6px;text-shadow:-1.5px 0 #fff,1.5px 0 #fff,0 -1.5px #fff,0 1.5px #fff;}
  .vwn-st{color:#1d4ed8;} .vwn-sc{color:#a16207;} .vwn-lib{color:#7c3aed;} .vwn-gov{color:#334155;} .vwn-park{color:#15803d;} .vwn-hosp{color:#dc2626;}
  .vwn-mall{color:#c2410c;} .vwn-cul{color:#9333ea;} .vwn-rel{color:#6b7280;} .vwn-apt{color:#475569;} .vwn-bld{color:#475569;font-weight:600;font-size:11px;} .vwn-shop{color:#374151;font-weight:600;font-size:11px;}
  .vwn-st .vt,.vwn-sc .vt,.vwn-gov .vt,.vwn-park .vt,.vwn-lib .vt{font-weight:800;}`;
  document.head.appendChild(st);
  const sweep = () => (window.__gjMaps || []).forEach(m => { try { if (!m.__kk && m._baseTiles) vwnAttach(m); else if (m.__vwn) m.__vwn.run(); } catch (e) { console.warn(e); } });
  setInterval(sweep, 2000); setTimeout(sweep, 1500);
})();

// 🗺 브이월드 모드 바탕: 글씨 없는 지도 + 브이월드 이름표 (blk178)
//  - 지도 그림의 (옛) 글씨를 빼고, 브이월드 공간정보 이름표만 올려 카카오맵처럼 보이게
//  - CARTO 글씨 없는 지도는 이제 키가 필요해서, 같은 방식의 OpenFreeMap(키 없이 무료, OpenStreetMap)에서 글씨 층만 빼서 그려요
//  - 브이월드 이름표를 못 받으면 브이월드 정밀 지도(글씨 포함)로 돌아가요 · ▤ 목록에서 직접 고른 바탕은 기억해요
const NL_NAME = "🗺 글씨 없는 지도 + 브이월드 이름";

// 카카오맵처럼 깔끔한 색: 밝은 바탕 · 흰 길(회색 테두리) · 큰길 노란색 · 연두 공원 · 하늘색 물 · 연회색 건물
function nlKakaoTheme(st) {
  const P = (id, k, v) => { const l = st.layers.find(x => x.id === id); if (l) { l.paint = l.paint || {}; l.paint[k] = v; } };
  const each = (re, k, v) => st.layers.filter(l => re.test(l.id)).forEach(l => { l.paint = l.paint || {}; l.paint[k] = v; });
  P("background", "background-color", "#f5f4f0");
  P("park", "fill-color", "#d4ebc6"); P("park", "fill-opacity", 1); P("park_outline", "line-opacity", 0);
  P("landcover_wood", "fill-color", "#d6ebca"); P("landcover_wood", "fill-opacity", 1);
  P("landcover_grass", "fill-color", "#ddefcf"); P("landcover_grass", "fill-opacity", 1);
  P("landuse_residential", "fill-color", "#f0eee8"); P("landuse_residential", "fill-opacity", 0.6);
  P("landuse_school", "fill-color", "#f3ecdc"); P("landuse_hospital", "fill-color", "#f7e4e4"); P("landuse_pitch", "fill-color", "#cfe8c0"); P("landuse_cemetery", "fill-color", "#dcebd2");
  P("water", "fill-color", "#aad3f4"); each(/^waterway/, "line-color", "#aad3f4");
  P("building", "fill-color", "#e6e3dd"); P("building", "fill-outline-color", "#d2cec6"); P("building", "fill-opacity", 1);
  each(/(road|bridge)_(minor|street|link|service_track)$/, "line-color", "#ffffff");
  each(/(road|bridge)_(minor|street|link|service_track)_casing$/, "line-color", "#dedcd6");
  each(/(road|bridge)_secondary_tertiary$/, "line-color", "#ffffff");
  each(/(road|bridge)_secondary_tertiary_casing$/, "line-color", "#cfccc4");
  each(/(road|bridge)_trunk_primary$/, "line-color", "#ffe39a");
  each(/(road|bridge)_trunk_primary_casing$/, "line-color", "#e2b55c");
  each(/(road|bridge)_motorway(_link)?$/, "line-color", "#ffc882");
  each(/(road|bridge)_motorway(_link)?_casing$/, "line-color", "#dd9a45");
  each(/path_pedestrian/, "line-color", "#e4e1da");
  each(/^boundary_3$/, "line-color", "#c9c3d6");
  return st;
}
// 글씨 없는 지도: OpenFreeMap(키 없이 무료, OpenStreetMap) 벡터 지도에서 글씨 층만 빼고 그려요
let __nlStyle = null, __nlLoading = null;
function nlLoad() {
  if (__nlLoading) return __nlLoading;
  const js = src => new Promise((res, rej) => { const s = document.createElement("script"); s.src = src; s.onload = res; s.onerror = rej; document.head.appendChild(s); });
  const css = document.createElement("link"); css.rel = "stylesheet"; css.href = "https://cdn.jsdelivr.net/npm/maplibre-gl@4.7.1/dist/maplibre-gl.css"; document.head.appendChild(css);
  __nlLoading = (async () => {
    try {
      const st = await fetch("https://tiles.openfreemap.org/styles/liberty").then(r => r.json());
      st.layers = st.layers.filter(l => l.type !== "symbol" && l.type !== "fill-extrusion" && l.type !== "raster");
      nlKakaoTheme(st);
      __nlStyle = st;
      if (!window.maplibregl) await js("https://cdn.jsdelivr.net/npm/maplibre-gl@4.7.1/dist/maplibre-gl.js");
      if (!L.maplibreGL) await js("https://cdn.jsdelivr.net/npm/@maplibre/maplibre-gl-leaflet@0.0.22/leaflet-maplibre-gl.js");
      window.__nlReady = !!(window.maplibregl && L.maplibreGL);
    } catch (e) { console.warn("글씨 없는 지도를 불러오지 못했어요", e); window.__nlReady = false; }
  })();
  return __nlLoading;
}
function nlLayer() {
  const lay = L.maplibreGL({ style: JSON.parse(JSON.stringify(__nlStyle)), pixelRatio: Math.max(2, window.devicePixelRatio || 1), antialias: true, fadeDuration: 0, attribution: '&copy; <a href="https://openfreemap.org" target="_blank">OpenFreeMap</a> &copy; <a href="https://www.openmaptiles.org/" target="_blank">OpenMapTiles</a> &copy; <a href="https://www.openstreetmap.org/copyright" target="_blank">OpenStreetMap</a> 기여자', interactive: false });
  return lay;
}

(() => {
  const NLK = "gjbis_vw_nl3";
  const add = m => {
    if (!m || m.__nl || !m._baseTiles || m.__kk) return;
    m.__nl = true; m.__nlUntil = Date.now() + 15000;
    const nl = nlLayer();
    m._baseTiles[NL_NAME] = nl;
    try { if (m.__layersCtl) m.__layersCtl.addBaseLayer(nl, NL_NAME); } catch {}
    try { const box = m.__layersCtl && m.__layersCtl.getContainer(); if (box) box.addEventListener("change", () => setTimeout(() => { try { localStorage.setItem(NLK, m.hasLayer(nl) ? "1" : "0"); } catch {} }, 0)); } catch {}
  };
  const useNl = m => {
    let pref = "1"; try { pref = localStorage.getItem(NLK) || "1"; } catch {}
    const nl = m._baseTiles && m._baseTiles[NL_NAME];
    if (!nl || pref === "0" || m.__nlFail || Date.now() > (m.__nlUntil || 0) || m.hasLayer(nl)) return;
    Object.values(m._baseTiles).forEach(l => { if (l !== nl && m.hasLayer(l)) m.removeLayer(l); }); nl.addTo(m);
  };
  const sweep = () => {
    if (window.GJ_KAKAO) return;
    if (!window.__nlReady) { nlLoad(); return; }
    (window.__gjMaps || []).forEach(m => { try { if (m.__kk) return; add(m); useNl(m); } catch (e) { console.warn(e); } });
  };
  setInterval(sweep, 1500); setTimeout(sweep, 2600);
  try { if (/글씨 없는 지도/.test(localStorage.getItem("gjbis_basemap2") || "")) localStorage.setItem("gjbis_basemap2", "🗺 정밀 지도"); } catch {}
})();
