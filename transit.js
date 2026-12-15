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
