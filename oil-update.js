// 오피넷 광주 주유소 가격 갱신 스크립트 (GitHub Actions에서 2시간마다 실행 → oil.json · oilinfo.json)
// 인증키는 저장소 비밀값 OPINET_KEY 에서만 읽어요. 이 파일에는 키가 없어요.
// KATEC (오피넷 좌표) ↔ WGS84 위경도 변환 (Bessel 타원체 · TM 128°E/38°N · 7변수 변환)
(function (root) {
  const D = Math.PI / 180;
  const BES = { a: 6377397.155, f: 1 / 299.1528128 }, WGS = { a: 6378137, f: 1 / 298.257223563 };
  const P = { lat0: 38 * D, lon0: 128 * D, k0: 0.9999, x0: 400000, y0: 600000 };
  const H = [-115.80, 474.99, 674.11, 1.16, -2.31, -1.63, 6.43]; // towgs84 (position vector)
  const e2 = e => e.f * (2 - e.f);
  function mlen(e, phi) {
    const es = e2(e), e4 = es * es, e6 = e4 * es;
    return e.a * ((1 - es / 4 - 3 * e4 / 64 - 5 * e6 / 256) * phi - (3 * es / 8 + 3 * e4 / 32 + 45 * e6 / 1024) * Math.sin(2 * phi)
      + (15 * e4 / 256 + 45 * e6 / 1024) * Math.sin(4 * phi) - (35 * e6 / 3072) * Math.sin(6 * phi));
  }
  function tmFwd(lat, lon) { // radians (Bessel) → x,y
    const e = BES, es = e2(e), ep = es / (1 - es);
    const N = e.a / Math.sqrt(1 - es * Math.sin(lat) ** 2), T = Math.tan(lat) ** 2, C = ep * Math.cos(lat) ** 2, A = (lon - P.lon0) * Math.cos(lat);
    const M = mlen(e, lat), M0 = mlen(e, P.lat0);
    const x = P.k0 * N * (A + (1 - T + C) * A ** 3 / 6 + (5 - 18 * T + T * T + 72 * C - 58 * ep) * A ** 5 / 120);
    const y = P.k0 * (M - M0 + N * Math.tan(lat) * (A * A / 2 + (5 - T + 9 * C + 4 * C * C) * A ** 4 / 24 + (61 - 58 * T + T * T + 600 * C - 330 * ep) * A ** 6 / 720));
    return [x + P.x0, y + P.y0];
  }
  function tmInv(x, y) { // → radians (Bessel)
    const e = BES, es = e2(e), ep = es / (1 - es);
    const M = mlen(e, P.lat0) + (y - P.y0) / P.k0;
    const mu = M / (e.a * (1 - es / 4 - 3 * es * es / 64 - 5 * es ** 3 / 256));
    const e1 = (1 - Math.sqrt(1 - es)) / (1 + Math.sqrt(1 - es));
    const p1 = mu + (3 * e1 / 2 - 27 * e1 ** 3 / 32) * Math.sin(2 * mu) + (21 * e1 * e1 / 16 - 55 * e1 ** 4 / 32) * Math.sin(4 * mu)
      + (151 * e1 ** 3 / 96) * Math.sin(6 * mu) + (1097 * e1 ** 4 / 512) * Math.sin(8 * mu);
    const N1 = e.a / Math.sqrt(1 - es * Math.sin(p1) ** 2), T1 = Math.tan(p1) ** 2, C1 = ep * Math.cos(p1) ** 2;
    const R1 = e.a * (1 - es) / Math.pow(1 - es * Math.sin(p1) ** 2, 1.5), Dd = (x - P.x0) / (N1 * P.k0);
    const lat = p1 - (N1 * Math.tan(p1) / R1) * (Dd * Dd / 2 - (5 + 3 * T1 + 10 * C1 - 4 * C1 * C1 - 9 * ep) * Dd ** 4 / 24
      + (61 + 90 * T1 + 298 * C1 + 45 * T1 * T1 - 252 * ep - 3 * C1 * C1) * Dd ** 6 / 720);
    const lon = P.lon0 + (Dd - (1 + 2 * T1 + C1) * Dd ** 3 / 6 + (5 - 2 * C1 + 28 * T1 - 3 * C1 * C1 + 8 * ep + 24 * T1 * T1) * Dd ** 5 / 120) / Math.cos(p1);
    return [lat, lon];
  }
  function toEcef(e, lat, lon) { const es = e2(e), N = e.a / Math.sqrt(1 - es * Math.sin(lat) ** 2); return [N * Math.cos(lat) * Math.cos(lon), N * Math.cos(lat) * Math.sin(lon), N * (1 - es) * Math.sin(lat)]; }
  function fromEcef(e, X, Y, Z) {
    const es = e2(e), p = Math.hypot(X, Y), lon = Math.atan2(Y, X);
    let lat = Math.atan2(Z, p * (1 - es));
    for (let i = 0; i < 8; i++) { const N = e.a / Math.sqrt(1 - es * Math.sin(lat) ** 2); lat = Math.atan2(Z + es * N * Math.sin(lat), p); }
    return [lat, lon];
  }
  function helmert([X, Y, Z], s) {
    const r = Math.PI / 180 / 3600, rx = H[3] * r * s, ry = H[4] * r * s, rz = H[5] * r * s, m = 1 + H[6] * 1e-6 * s;
    return [s * H[0] + m * (X - rz * Y + ry * Z), s * H[1] + m * (rz * X + Y - rx * Z), s * H[2] + m * (-ry * X + rx * Y + Z)];
  }
  function katecToWgs(x, y) {
    const [la, lo] = tmInv(+x, +y);
    const [lat, lon] = fromEcef(WGS, ...helmert(toEcef(BES, la, lo), 1));
    return [lat / D, lon / D];
  }
  function wgsToKatec(lat, lon) {
    const [la, lo] = fromEcef(BES, ...helmert(toEcef(WGS, lat * D, lon * D), -1));
    return tmFwd(la, lo);
  }
  const api = { katecToWgs, wgsToKatec };
  root.KATEC = api;
})(typeof window !== "undefined" ? window : globalThis);
// 오피넷 광주 주유소 가격 모으기 (브라우저·Node 공용). KATEC 변환기(KATEC)가 필요해요.
async function oilCollect(key, K, info, opt = {}) {
  const base = opt.base || "https://www.opinet.co.kr/api/";
  const PRODS = ["B027", "D047", "B034", "K015"];
  const GU = { "2001": "동구", "2002": "서구", "2003": "북구", "2004": "광산구", "2005": "남구" };
  let calls = 0;
  const get = async (op, q = "") => {
    calls++;
    const r = await fetch(`${base}${op}?out=json${q}&certkey=${key}`);
    const j = await r.json();
    const o = j && j.RESULT && j.RESULT.OIL;
    return Array.isArray(o) ? o : o ? [o] : [];
  };
  const st = new Map();
  const add = (x, prod) => {
    if (!x || !x.UNI_ID) return;
    let s = st.get(x.UNI_ID);
    if (!s) {
      const [lat, lng] = K.katecToWgs(+x.GIS_X_COOR, +x.GIS_Y_COOR);
      s = { id: x.UNI_ID, n: String(x.OS_NM || "").trim(), b: x.POLL_DIV_CD || x.POLL_DIV_CO || "", lat: +lat.toFixed(6), lng: +lng.toFixed(6), p: {} };
      st.set(x.UNI_ID, s);
    }
    if (prod && +x.PRICE > 0) s.p[prod] = +x.PRICE;
  };
  // 1) 광주 전체를 반경 5km 원으로 덮어서 모든 주유소 가격 받기
  const [xa, ya] = K.wgsToKatec(35.04, 126.63), [xb, yb] = K.wgsToKatec(35.27, 127.03);
  const pts = [];
  for (let x = Math.min(xa, xb) + 3000; x < Math.max(xa, xb) + 3500; x += 7000)
    for (let y = Math.min(ya, yb) + 3000; y < Math.max(ya, yb) + 3500; y += 7000) pts.push([Math.round(x), Math.round(y)]);
  for (const prod of PRODS) {
    for (const [x, y] of pts) {
      try { (await get("aroundAll.do", `&x=${x}&y=${y}&radius=5000&prodcd=${prod}&sort=1`)).forEach(o => add(o, prod)); } catch {}
    }
  }
  // 2) 구별 최저가 TOP20
  const low = {};
  for (const g of Object.keys(GU)) {
    low[g] = {};
    for (const prod of PRODS) {
      try {
        const l = await get("lowTop10.do", `&prodcd=${prod}&area=${g}&cnt=20`);
        l.forEach(o => { add(o, prod); const s = st.get(o.UNI_ID); if (s && o.NEW_ADR) s.a = s.a || o.NEW_ADR; });
        low[g][prod] = l.map(o => o.UNI_ID);
      } catch { low[g][prod] = []; }
    }
  }
  // 3) 평균 가격 (전국 · 전남광주 · 구별)
  const avg = { all: {}, sido: {}, gu: {} };
  try { (await get("avgAllPrice.do")).forEach(o => avg.all[o.PRODCD] = [+o.PRICE, +o.DIFF, o.TRADE_DT]); } catch {}
  try { (await get("avgSidoPrice.do", "&sido=20")).forEach(o => avg.sido[o.PRODCD] = [+o.PRICE, +o.DIFF]); } catch {}
  try { (await get("avgSigunPrice.do", "&sido=20")).forEach(o => { if (GU[o.SIGUNCD]) (avg.gu[o.SIGUNCD] = avg.gu[o.SIGUNCD] || {})[o.PRODCD] = [+o.PRICE, +o.DIFF]; }); } catch {}
  // 4) 주유소 상세(주소·전화·세차장 등): 처음 보는 곳만, 한 번에 최대 opt.detail곳
  info = info || {};
  const need = [...st.keys()].filter(id => !info[id]).slice(0, opt.detail == null ? 80 : opt.detail);
  for (const id of need) {
    try {
      const d = (await get("detailById.do", `&id=${id}`))[0];
      if (!d) continue;
      info[id] = { a: (d.NEW_ADR || d.VAN_ADR || "").trim(), tel: (d.TEL || "").trim(), sg: d.SIGUNCD || "", lpg: d.LPG_YN || "",
        w: d.CAR_WASH_YN === "Y" ? 1 : 0, c: d.CVS_YN === "Y" ? 1 : 0, m: d.MAINT_YN === "Y" ? 1 : 0, q: d.KPETRO_YN === "Y" ? 1 : 0, s: /셀프/.test(d.OS_NM || "") ? 1 : 0 };
      const tp = {};
      (Array.isArray(d.OIL_PRICE) ? d.OIL_PRICE : d.OIL_PRICE ? [d.OIL_PRICE] : []).forEach(p => { if (+p.PRICE > 0) tp[p.PRODCD] = +p.PRICE; });
      const s = st.get(id); if (s) Object.keys(tp).forEach(k => { if (!s.p[k]) s.p[k] = tp[k]; });
    } catch {}
  }
  const list = [...st.values()].filter(s => Object.keys(s.p).length).map(s => {
    const i = info[s.id] || {};
    return [s.id, s.n, s.b, s.lat, s.lng, s.p.B027 || 0, s.p.D047 || 0, s.p.B034 || 0, s.p.K015 || 0];
  });
  return { data: { t: new Date().toISOString(), v: 1, cols: ["id", "name", "brand", "lat", "lng", "B027", "D047", "B034", "K015"], st: list, low, avg }, info, calls };
}
const fs = require("fs");
(async () => {
  const key = process.env.OPINET_KEY;
  if (!key) { console.log("OPINET_KEY 비밀값이 없어요. 저장소 Settings → Secrets and variables → Actions 에 추가해 주세요."); process.exit(0); }
  let info = {};
  try { info = JSON.parse(fs.readFileSync("oilinfo.json", "utf8")); } catch {}
  const r = await oilCollect(key, globalThis.KATEC, info, { detail: 60 });
  if (!r.data.st.length) { console.log("받은 주유소가 없어요 (서버 응답 없음). 기존 파일을 그대로 둬요."); process.exit(0); }
  fs.writeFileSync("oil.json", JSON.stringify(r.data));
  fs.writeFileSync("oilinfo.json", JSON.stringify(r.info));
  console.log(`주유소 ${r.data.st.length}곳 · 요청 ${r.calls}번`);
})().catch(e => { console.error(e); process.exit(1); });
