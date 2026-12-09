/* 樹木点検 — 台帳図面を見ながら入力する
   ・統合ハブで作った「点検データ（リスト＋図面）」(.json) を取り込むと、路線ごとの点検リストと台帳図面が入る
   ・図面の樹木をタップすると、その樹木の点検入力に切り替わる（リストの何番目かに飛ぶ）
   ・印の色：未点検＝橙の輪、良好＝緑、維持管理＝黄、外観診断が必要＝赤、要経過観察＝紫、空桝/桝無し/伐採済/番号抹消＝灰、入力中＝青
   index.html の関数（listState, showListItem, routeKey, routeRecords, judgeOf …）をそのまま使う */
(function(){
"use strict";
const ZVER = 4;

/* ================= 保存（IndexedDB） ================= */
let zdbP = null;
function zdb(){
  if(!zdbP) zdbP = new Promise((res, rej)=>{
    const q = indexedDB.open("gj_zumen", 1);
    q.onupgradeneeded = ()=>{
      const d = q.result;
      if(!d.objectStoreNames.contains("routes")) d.createObjectStore("routes");
      if(!d.objectStoreNames.contains("imgs")) d.createObjectStore("imgs");
    };
    q.onsuccess = ()=> res(q.result);
    q.onerror = ()=> rej(q.error);
  });
  return zdbP;
}
async function zget(store, key){
  const d = await zdb();
  return new Promise((res, rej)=>{
    const r = d.transaction(store, "readonly").objectStore(store).get(key);
    r.onsuccess = ()=> res(r.result); r.onerror = ()=> rej(r.error);
  });
}
async function zput(store, key, val){
  const d = await zdb();
  return new Promise((res, rej)=>{
    const t = d.transaction(store, "readwrite");
    t.objectStore(store).put(val, key);
    t.oncomplete = ()=> res(); t.onerror = ()=> rej(t.error);
  });
}

/* ================= 画面の部品 ================= */
const css = document.createElement("style");
css.textContent = `
#zCard{padding:8px;display:none}
body.zOn #zCard{display:block}
.zBar{display:flex;gap:6px;align-items:center;margin-bottom:6px;flex-wrap:wrap}
.zBar select{flex:1;min-width:96px;font-size:15px;padding:7px 8px}
.zBar .miniBtn{padding:8px 9px}
#zView{position:relative;overflow:hidden;touch-action:none;background:#E9E8E2;border-radius:10px;height:42vh;min-height:260px}
#zStage{position:absolute;left:0;top:0;transform-origin:0 0}
#zImg{display:block;user-select:none;-webkit-user-drag:none;pointer-events:none}
#zMarks{position:absolute;inset:0;pointer-events:none;overflow:hidden}
.zmk{position:absolute;left:0;top:0;border-radius:50%;border:3px solid #E07B00;background:rgba(224,123,0,.10)}
.zmk.ok{border-color:#3B6D11;background:rgba(59,109,17,.45)}
.zmk.warn{border-color:#B07A00;background:rgba(240,190,40,.65)}
.zmk.ng{border-color:#C62828;background:rgba(198,40,40,.55)}
.zmk.none{border-color:#555;background:rgba(80,80,80,.45)}
.zmk.obs{border-color:#6A3D9A;background:rgba(106,61,154,.45)}
.zmk.cur{border-color:#185FA5;border-width:4px;box-shadow:0 0 0 4px rgba(24,95,165,.35)}
.zmk.unsure{border-style:dashed}
.zmk.sel{border-color:#185FA5;border-width:4px;animation:zBlink .9s ease-in-out infinite alternate}
@keyframes zBlink{from{box-shadow:0 0 0 2px rgba(24,95,165,.25)}to{box-shadow:0 0 0 9px rgba(24,95,165,.55)}}
.zmk.added::before{content:"+";position:absolute;left:-7px;top:-9px;font-size:13px;font-weight:700;color:#3B6D11}
.zFlash{animation:zFl 1.2s ease-out}
@keyframes zFl{from{box-shadow:0 0 0 4px rgba(24,95,165,.7)}to{box-shadow:0 0 0 0 rgba(24,95,165,0)}}
.zmk.newpt{border-color:#3B6D11;border-style:dashed;background:rgba(59,109,17,.25)}
.ztag{position:absolute;left:0;top:0;font-size:11px;line-height:15px;height:15px;font-weight:600;color:#7a2a00;background:rgba(255,255,255,.88);padding:0 3px;border-radius:3px;white-space:nowrap;box-sizing:border-box}
.ztag.zcurtag{color:#185FA5;z-index:2;box-shadow:0 0 0 1px #185FA5}
.zlead{position:absolute;left:0;top:0;overflow:visible;pointer-events:none}
.zmk.colmk,.ztag.colt{z-index:4}
.zcolbg{position:absolute;z-index:3;background:rgba(255,255,255,.93);border:1px solid #D8D6CC;border-radius:8px;box-shadow:0 2px 8px rgba(0,0,0,.12)}
.zcolbg span{position:absolute;left:8px;top:3px;font-size:11px;font-weight:700;color:#7a2a00}
.zlead line{stroke:#7a2a00;stroke-width:1;opacity:.75}
#zLegend{position:absolute;left:6px;bottom:6px;right:6px;width:fit-content;background:rgba(255,255,255,.92);border-radius:8px;padding:4px 8px;font-size:12px;line-height:1.9;z-index:5}
#zLegend:empty{display:none}
#zLegend .lg{cursor:pointer;white-space:nowrap;border-radius:5px;padding:2px 0}
#zLegend .lg:active{background:rgba(0,0,0,.08)}
#zLegend .lg.off{opacity:.35;text-decoration:line-through}
#zLegend .lgAll{margin-left:10px;color:#185FA5;font-weight:700;text-decoration:underline;cursor:pointer;white-space:nowrap}
#zLegend i{display:inline-block;width:11px;height:11px;border-radius:50%;border:2px solid;vertical-align:-1px;margin:0 3px 0 8px}
#zLegend i:first-child{margin-left:0}
#zEmpty{position:absolute;inset:0;display:none;align-items:center;justify-content:center;text-align:center;color:#6b6a64;font-size:13px;padding:20px}
#zChoose{display:none;position:absolute;z-index:6;background:#fff;border:1px solid #D8D6CC;border-radius:10px;box-shadow:0 6px 18px rgba(0,0,0,.2);padding:6px;max-height:60%;overflow:auto}
#zChoose button{display:block;width:100%;text-align:left;font-size:14px;padding:9px 12px;border:none;background:none;border-radius:7px;font-family:inherit}
#zChoose button:active{background:#E6F1FB}
#zShowBtn{display:none;margin:0 0 10px}
.zmk.moved::after{content:"";position:absolute;right:-4px;top:-4px;width:8px;height:8px;border-radius:50%;background:#185FA5;border:1px solid #fff}
/* 要確認（index.html の #issueBar）：図面を出しているときは図面の上部に重ねる。位置を直す・樹木を追加している間は隠す */
#zView #issueBar{position:absolute;left:6px;right:6px;top:6px;z-index:6;margin:0;max-height:40%;overflow:auto;box-shadow:0 2px 8px rgba(0,0,0,.18);font-size:12px;padding:6px 9px}
#zView #issueBar button{font-size:12px;padding:5px 8px;margin:3px 5px 0 0}
body.zFixing #zView #issueBar,body.zAdding #zView #issueBar,body.zDeleting #zView #issueBar{display:none}
body.zDeleting #zFixBar{display:flex;background:#C62828}
body.zDeleting #zView{outline:3px solid #C62828;cursor:crosshair}
#zDelBtn{color:#C62828;border-color:#E3A3A3}
#zMvBtn.on{background:#6A3D9A;color:#fff;border-color:#6A3D9A}
body.zMoving #zFixBar{display:flex;background:#6A3D9A}
body.zMoving #zView{outline:3px solid #6A3D9A;cursor:crosshair}
body.zMoving #zView #issueBar{display:none}
#zDelBtn.on{background:#C62828;color:#fff;border-color:#C62828}
#zFixBar{display:none;position:absolute;left:6px;right:6px;top:6px;z-index:7;background:#185FA5;color:#fff;border-radius:9px;padding:8px 10px;font-size:13px;align-items:center;gap:8px;flex-wrap:wrap}
body.zAdding #zFixBar{display:flex;background:#3B6D11}
body.zAdding #zView{outline:3px solid #3B6D11;cursor:crosshair}
#zFixBar input{font-size:15px;padding:6px 7px;border:none;border-radius:6px;width:76px;font-family:inherit}
#zFixBar input#zAddS{width:120px}
#zFixBar label{display:flex;align-items:center;gap:4px;white-space:nowrap}
#zAddBtn.on{background:#3B6D11;color:#fff;border-color:#3B6D11}
#zInpBtn.on{background:#5F5E5A;color:#fff;border-color:#5F5E5A}
#zFixBar b{font-size:14px}
#zFixBar button{background:#fff;color:#185FA5;border:none;border-radius:7px;padding:6px 10px;font-size:13px;font-weight:600;font-family:inherit}
body.zFixing #zFixBar{display:flex}
body.zFixing #zView{outline:3px solid #185FA5;cursor:crosshair}
#zFixBtn.on{background:#185FA5;color:#fff;border-color:#185FA5}
body.zHas:not(.zOn) #zShowBtn{display:block}
/* 入力を隠す：図面を大きく */
body.zOn.zNoInp #view-input > *:not(#zCard){display:none !important}
body.zOn.zNoInp #view-input{grid-template-columns:minmax(0,1fr) !important}
body.zOn.zNoInp #zCard{position:sticky !important;top:var(--zTop,120px) !important}
body.zOn.zNoInp #zView{height:calc(100vh - var(--zTop,120px) - 74px) !important}
/* iPad 横向き：図面を左、入力を右に並べる（横向きなら必ず。判定は applyWide で body.zWide を付ける） */
body.zOn.zWide #view-input{display:grid;grid-template-columns:minmax(0,1.25fr) minmax(0,1fr);column-gap:14px;align-items:start}
body.zOn.zWide #view-input > *{grid-column:2}
body.zOn.zWide #zCard{grid-column:1;grid-row:1 / span 40;position:sticky;top:calc(var(--zTop,120px) + 6px);margin-bottom:0}
body.zOn.zWide #zView{height:calc(100vh - var(--zTop,120px) - 74px)}
/* iPad 縦向き・スマホ：図面を上に固定して、その下で入力 */
body.zOn:not(.zWide) #zCard{position:sticky;top:var(--zTop,120px);z-index:5;box-shadow:0 4px 10px rgba(0,0,0,.08)}
body.zOn:not(.zWide) #zView{height:34vh}
/* 要確認（幹周り未入力・写真不足・写真だけで未保存）の樹木 */
.zmk.inc{box-shadow:0 0 0 3px #fff,0 0 0 6px #D32F2F}
/* 要伐採：印の左上に赤い札、矢印で印を指す */
.zcut{position:absolute;left:0;top:0;pointer-events:none;z-index:4}
.zcut span{display:block;background:#C62828;color:#fff;font-size:17px;font-weight:700;padding:3px 9px;border-radius:5px;border:2px solid #fff;white-space:nowrap;box-shadow:0 1px 4px rgba(0,0,0,.5)}
.zcut svg{position:absolute;overflow:visible}
/* 点検結果の図面PDFの保存画面 */
#zPdfDlg{display:none;position:fixed;inset:0;background:rgba(0,0,0,.45);z-index:46;align-items:center;justify-content:center;padding:16px}
#zPdfDlg.show{display:flex}
#zPdfBox{background:#fff;border-radius:14px;padding:16px;width:100%;max-width:520px}
#zPdfBox h3{margin:0 0 8px;font-size:17px}
#zPdfBox p{font-size:14px;line-height:1.6;margin:0 0 6px;word-break:break-all}
#zPdfBox button{flex:1;min-height:48px;border-radius:10px;font-size:16px;font-weight:600;font-family:inherit;border:1px solid #1b6b5f}
#zPdfSave{background:#1b6b5f;color:#fff}
#zPdfClose{background:#fff;color:#1b6b5f}
`;
document.head.appendChild(css);

const card = document.createElement("div");
card.id = "zCard"; card.className = "card";
card.innerHTML =
  '<div class="zBar">' +
    '<button type="button" class="miniBtn" id="zPrev">◀</button>' +
    '<select id="zSel"></select>' +
    '<button type="button" class="miniBtn" id="zNext">▶</button>' +
    '<button type="button" class="miniBtn" id="zFit">全体</button>' +
    '<button type="button" class="miniBtn" id="zRot">↻</button>' +
    '<button type="button" class="miniBtn" id="zPdfBtn" title="点検結果を描いた図面をPDFにしてPCへ">PDF</button>' +
    '<button type="button" class="miniBtn" id="zFixBtn">位置を直す</button>' +
    '<button type="button" class="miniBtn" id="zAddBtn">＋樹木</button>' +
    '<button type="button" class="miniBtn" id="zMvBtn" title="点検結果・写真を、番号はそのままで別の樹木へ移す（1桝ずれていたとき）">情報を移す</button>' +
    '<button type="button" class="miniBtn" id="zDelBtn">削除</button>' +
    '<button type="button" class="miniBtn del" id="zDelAdd" style="display:none">追加を取り消す</button>' +
    '<button type="button" class="miniBtn" id="zInpBtn">入力を隠す</button>' +
    '<button type="button" class="miniBtn" id="zHide">図面を隠す</button>' +
  '</div>' +
  '<div id="zView"><div id="zStage"><img id="zImg" alt=""></div><div id="zMarks"></div>' +
  '<div id="zLegend"></div><div id="zEmpty"></div><div id="zChoose"></div><div id="zFixBar"></div></div>';
const showBtn = document.createElement("button");
showBtn.type = "button"; showBtn.id = "zShowBtn"; showBtn.className = "miniBtn pri";
showBtn.textContent = "🗺 図面を表示する";
const vi = document.getElementById("view-input");
vi.insertBefore(showBtn, vi.firstChild);
vi.insertBefore(card, vi.firstChild);

/* 取込ボタン（入力の設定の中） */
(function addImport(){
  const lp = document.getElementById("listPanel");
  const wrap = document.createElement("div");
  wrap.style.cssText = "margin:4px 0 12px;padding:10px;background:#F1F7F4;border-radius:10px";
  wrap.innerHTML = '<div class="rowFlex"><span style="font-size:14px;font-weight:600">点検データ（リスト＋台帳図面）</span>' +
    '<button type="button" class="miniBtn pri" id="zImpBtn">取り込む</button></div>' +
    '<p class="note" id="zImpNote">統合ハブの［樹木点検アプリ用データ］で作った .json を取り込むと、案件の全路線の点検リストと台帳図面が入ります。図面の樹木をタップして入力できます。</p>' +
    '<input type="file" id="zImpFile" accept=".json,application/json" style="display:none">';
  lp.parentNode.insertBefore(wrap, lp);
})();

const $z = id => document.getElementById(id);

/* ================= 状態 ================= */
const V = {s: 0, tx: 0, ty: 0, w: 0, h: 0, rot: 0};
let R = null;          // 今の路線の図面データ {drawings, pos}
let rKey = "";
let dz = "";           // 表示中の図面番号
let imgUrl = "";
let idxOf = new Map(); // "図面|桝|補助" → リストの何番目か
const opt = Object.assign({hide: false, noInp: false}, load("gj_zopt", {}));
/* 凡例で隠したもの（opt.lgHide。gj-v72〜）。"s_"＋状態（s_＝未点検 s_ok s_warn s_ng s_obs s_none）・unsure・inc・cut */
function lgHidden(k){ return !!(opt.lgHide && opt.lgHide[k]); }
/* 印を出すか：区分を隠していても、出している要伐採の札がある木・いま選んでいる木は出す */
function markShown(s, p, rec, keep){
  if(keep) return true;
  if(rec && rec.bassai && !lgHidden("cut")) return true;
  if(lgHidden("s_" + s)) return false;
  if(p.u && !p.moved && lgHidden("unsure")) return false;
  return true;
}

function nz(z){ z = String(z == null ? "" : z).trim(); return /^\d+$/.test(z) ? String(parseInt(z, 10)) : z; }
function keyOf(z, m, h){ return nz(z) + "|" + String(m || "").trim() + "|" + String(h || "").trim(); }

function buildIndex(){
  idxOf = new Map();
  const st = listState();
  if(!st) return;
  st.items.forEach((it, i)=>{
    const b = it.base != null ? it.base : splitHojo(it.no).base;
    const h = it.base != null ? (it.hojo || "") : splitHojo(it.no).hojo;
    idxOf.set(keyOf(it.zumen, b, h), i);
  });
}
/* 現場で直した位置（路線ごと・樹木ごと）。{路線キー: {"図面|桝|補助": {z,x,y,m,h}}} */
let FIX = load("gj_zfix", {});
function fixesFor(){ return FIX[rKey] || {}; }
/* 現場で直した位置・追加した木の位置（点検CSVの「位置図面・位置X・位置Y」に書く。PCの見比べ画面で使う。gj-v84〜）。無ければ null */
function fixOf(route, z, m, h){
  const f = (FIX[route] || {})[keyOf(z, m, h)];
  return f && f.x != null ? {z: f.z, x: Math.round(f.x * 10) / 10, y: Math.round(f.y * 10) / 10} : null;
}
/* 図面上の位置の一覧（現場で直した位置があればそちらを使う。図面に無かった樹木も、置けば出る） */
function allPos(){
  if(!R) return [];
  const fx = fixesFor(), seen = new Set();
  const out = R.pos.map(p => {
    const k = keyOf(p.kz || p.z, p.m, p.h); seen.add(k);   // kz … 台帳の図面番号（隣の図面に描かれた樹木）
    const f = fx[k];
    return f ? {z: f.z, m: p.m, h: p.h, x: f.x, y: f.y, k, moved: true} : Object.assign({k}, p);
  });
  Object.keys(fx).forEach(k => { if(!seen.has(k)){ const f = fx[k]; out.push({z: f.z, m: f.m, h: f.h, x: f.x, y: f.y, k, moved: !f.add, added: !!f.add, u: !!f.u}); } });
  colLayout(out);
  return out;
}
/* 位置未確定の樹木（まだ置いていない木）は、画面の右端に番号順で縦に並べる（gj-v87〜、2026-12-09 ユーザー指示）。
   図面の上に並べると図面の線や文字が隠れ、どれを置いたか分かりにくかった。
   gj-v88：右の列は画面に固定（図面を拡大・移動しても動かない）。p.col＝右の列の木、p.slot＝列の何番目か（置いた木も数える）、p.slots＝列の数 */
const COL_ROWH = 26, COL_W = 92;
function colLayout(out){
  const by = {}, posU = new Set((R.pos || []).filter(p => p.u).map(p => keyOf(p.kz || p.z, p.m, p.h)));
  // 場所は置いた木も含めた順番で決める（置いても残りの木の場所が動かない。置いた木の所は空く）
  out.forEach(p => { if(p.u || (p.moved && posU.has(p.k))) (by[nz(p.z)] = by[nz(p.z)] || []).push(p); });
  Object.keys(by).forEach(z => {
    const d = R.drawings.find(x => nz(x.zumen) === z);
    if(!d) return;
    const io = p => { const i = idxOf.get(p.k); return i == null ? 1e9 : i; }, all = by[z].length;
    by[z].sort((a, b) => io(a) - io(b)).forEach((p, n) => {
      if(p.moved) return;
      p.col = true; p.slot = n; p.slots = all;
    });
  });
}
/* 右の列の枠（画面の座標）。上は操作の帯の下、下は凡例の上まで */
function colBox(slots, vs){
  vs = vs || vsize();
  const bar = $z("zFixBar"), lg = $z("zLegend");
  const top = (bar && bar.offsetHeight ? bar.offsetTop + bar.offsetHeight : 0) + 8 + 18;      // 18＝見出し「位置未確定」
  const bottom = vs.h - (lg && lg.offsetHeight ? lg.offsetHeight + 12 : 8);
  const rows = Math.max(3, Math.floor((bottom - top) / COL_ROWH));
  const cols = Math.ceil(slots / rows);
  const w = cols * COL_W;
  return {top, rows, cols, x0: vs.w - 6 - w, w, h: Math.min(slots, rows) * COL_ROWH};
}
/* 右の列の木の画面の位置（印の中心） */
function colScreen(p, vs){
  const b = colBox(p.slots, vs);
  return {x: b.x0 + Math.floor(p.slot / b.rows) * COL_W + 14, y: b.top + (p.slot % b.rows) * COL_ROWH + COL_ROWH / 2};
}
/* 続けて直す：この図面で次に置く位置未確定の樹木（リストの順で after の次、無ければ最初） */
function nextUnsure(after){
  const ps = posOnDrawing(dz).filter(p => p.col && idxOf.get(p.k) != null);
  if(!ps.length) return null;
  const io = p => idxOf.get(p.k);
  return ps.find(p => io(p) > after) || ps[0];
}
/* 現場で追加した樹木（図面・リストに無かった樹木）。点検データを取り込み直しても残すため別に持つ
   {路線キー: {"図面|桝|補助": {item: リストの1行, after: "直前の樹木のキー"}}} */
let ADD = load("gj_zadd", {});
/* 図面で削除した台帳の樹木（取り込み直しても外したまま）と、削除の操作中か */
let DEL = load("gj_zdel", {});      // {路線キー: {"図面|桝|補助": {item, after, at}}}
let delMode = false;
let mvMode = false, mvSel = null;      // 情報を移す（移す元を選んだら mvSel）
function itemKey(it){
  const b = it.base != null ? it.base : splitHojo(it.no).base;
  const h = it.base != null ? (it.hojo || "") : splitHojo(it.no).hojo;
  return {k: keyOf(it.zumen, b, h), m: b, h};
}
function posOnDrawing(z){ return allPos().filter(p => nz(p.z) === nz(z)); }
function curItem(){ const st = listState(); return st && st.items[st.idx]; }

function statusOf(i, doneMap){
  const st = listState(); if(!st) return "";
  const it = st.items[i];
  const r = doneMap.get(it.no);
  if(!r) return "";
  const j = judgeOf(r.items || [], r.sp, r.lv, r.bassai, r.hangare);
  if(isNoTree(r.sp)) return "none";
  if(j.indexOf("要経過観察") > -1) return "obs";
  if(j.indexOf("外観") > -1) return "ng";
  if(j.indexOf("維持") > -1) return "warn";
  return "ok";
}

/* ================= 路線の図面を読む ================= */
/* 路線（区間）の図面を読む。読み終わる前に樹木を合わせようとしても前の区間の図面のままなので、sync は読み終わるのを待つ */
let loadP = null;
function loadRoute(){
  const p = loadRouteCore(); loadP = p;
  p.finally(()=>{ if(loadP === p) loadP = null; });
  return p;
}
async function loadRouteCore(){
  const k = routeKey();
  if(k !== rKey){ if(fixing) setFixing(false); if(addMode) setAdding(false); if(delMode) setDeleting(false); if(mvMode) setMoving(false); }
  rKey = k;
  let d = null;
  try{ d = await zget("routes", k); }catch(e){ d = null; }
  if(k !== rKey) return;
  R = d || null;
  document.body.classList.toggle("zHas", !!(R && R.drawings && R.drawings.length));
  document.body.classList.toggle("zOn", !!(R && R.drawings && R.drawings.length) && !opt.hide);
  placeIssueBar();
  buildIndex();
  fillSel();
  if(!R || !R.drawings.length){ return; }
  const it = curItem();
  const z = it && R.drawings.some(x => nz(x.zumen) === nz(it.zumen)) ? it.zumen : R.drawings[0].zumen;
  await showDrawing(z, true);
  layoutTop();
}
function fillSel(){
  const sel = $z("zSel");
  sel.innerHTML = "";
  if(!R) return;
  R.drawings.forEach(d => {
    const n = posOnDrawing(d.zumen).length;
    const o = document.createElement("option");
    o.value = d.zumen; o.textContent = (d.label || d.zumen) + (n ? "（" + n + "本）" : "");
    sel.appendChild(o);
  });
  sel.value = dz;
}
let showTok = 0, pendingZ = "";
async function showDrawing(z, fit){
  if(!R) return;
  const d = R.drawings.find(x => nz(x.zumen) === nz(z));
  if(!d) return;
  // 続けて切り替えたとき、後から届いた古い図面の画像で上書きしない（画像と印の図面が食い違うとタップが効かなくなる）
  const tok = ++showTok;
  pendingZ = d.zumen;
  $z("zSel").value = d.zumen;
  hideChoose();
  const blob = await zget("imgs", rKey + "|" + d.zumen).catch(()=>null);
  if(tok !== showTok) return;
  pendingZ = "";
  if(nz(dz) !== nz(d.zumen)){ fixSel = null; addPt = null; updateBar(); }
  dz = d.zumen;
  if(imgUrl) URL.revokeObjectURL(imgUrl);
  imgUrl = blob ? URL.createObjectURL(blob) : "";
  const img = $z("zImg");
  V.w = d.w; V.h = d.h;
  img.style.width = d.w + "px"; img.style.height = d.h + "px";
  img.src = imgUrl;
  $z("zEmpty").style.display = blob ? "none" : "flex";
  $z("zEmpty").textContent = blob ? "" : "図面の画像がありません。点検データを取り込み直してください";
  if(fit || !V.s) fitView();
  applyView();
}

/* ================= 拡大・移動 ================= */
function vsize(){ const r = $z("zView").getBoundingClientRect(); return {w: r.width, h: r.height}; }
/* 回した図面を囲む大きさ（斜めに回しているときも全体が入るように） */
function rdim(){ const a = V.rot * Math.PI / 180, c = Math.abs(Math.cos(a)), s = Math.abs(Math.sin(a)); return {w: V.w * c + V.h * s, h: V.w * s + V.h * c}; }
function fitView(){
  const vs = vsize(), rd = rdim();
  if(!rd.w || !vs.w) return;
  // 右の列（位置未確定）があれば、図面はその左に収める
  const ps = V.rot ? [] : posOnDrawing(dz).filter(p => p.col), pw = ps.length ? colBox(ps[0].slots, vs).w + 12 : 0;
  V.s = Math.min((vs.w - pw) / rd.w, vs.h / rd.h) * 0.97;
  V.tx = (vs.w - pw) / 2; V.ty = vs.h / 2;
}
function applyView(){
  $z("zStage").style.transform = "translate(" + V.tx + "px," + V.ty + "px) scale(" + V.s + ") rotate(" + V.rot + "deg) translate(" + (-V.w / 2) + "px," + (-V.h / 2) + "px)";
  const rb = $z("zRot"); if(rb){ const f = rotFree(); rb.textContent = f ? "向きを戻す" : "回転"; rb.classList.toggle("on", f); }
  schedule();
}
function toScreen(x, y){
  const dx = x - V.w / 2, dy = y - V.h / 2, a = V.rot * Math.PI / 180;
  return {x: V.tx + V.s * (dx * Math.cos(a) - dy * Math.sin(a)), y: V.ty + V.s * (dx * Math.sin(a) + dy * Math.cos(a))};
}
function toImage(sx, sy){
  const px = (sx - V.tx) / V.s, py = (sy - V.ty) / V.s, a = -V.rot * Math.PI / 180;
  return {x: px * Math.cos(a) - py * Math.sin(a) + V.w / 2, y: px * Math.sin(a) + py * Math.cos(a) + V.h / 2};
}
function zoomAt(sx, sy, f){
  const ns = Math.max(0.03, Math.min(4, V.s * f)), k = ns / V.s;
  V.tx = sx - (sx - V.tx) * k; V.ty = sy - (sy - V.ty) * k; V.s = ns;
  applyView();
}
function centerOnPos(p, minScale){
  const vs = vsize();
  if(minScale && V.s < minScale) V.s = minScale;
  const q = toScreen(p.x, p.y);
  V.tx += vs.w / 2 - q.x; V.ty += vs.h / 2 - q.y;
  applyView();
}

/* ================= 印 ================= */
let raf = 0;
function schedule(){
  if(raf) return;
  const run = ()=>{ if(!raf) return; cancelAnimationFrame(raf.a); clearTimeout(raf.b); raf = 0; renderMarks(); };
  raf = {a: requestAnimationFrame(run), b: setTimeout(run, 60)};
}
function markSize(){ return Math.max(14, Math.min(30, V.s * 40)); }
const CUT_LEAD = 44;     // 「要伐採」の札から印までの引き出し線（px、斜め）
/* ================= 番号札を重ならないように置く（gj-v67） =================
   1つの桝に何本も並ぶと、印の右上に決まった位置で描く札が隣どうし重なって読めなかった（八尾茨木線 図5 左34 など）。
   札ごとに、印のまわり8か所 → 少し離した所（引出線で印とつなぐ）の順に、ほかの札・印と重ならない所を探す。
   tags：[{x, y, r, w, h, self, pri}]（印の中心・半径・札の幅と高さ・自分の印の番号・先に置く順）
   obst：[{x, y, r}]（印。札が印にかぶらないように）／boxes：最初から置いてある札など（要伐採の札）
   返り値は tags に lx, ly（札の左上）と lead（印から離した＝引出線を引く）を入れる */
function layoutTags(tags, obst, gap, boxes){
  const placed = (boxes || []).slice();
  const area = (a, b) => Math.max(0, Math.min(a.x2, b.x2) - Math.max(a.x1, b.x1)) * Math.max(0, Math.min(a.y2, b.y2) - Math.max(a.y1, b.y1));
  const ob = obst.map(o => ({x1: o.x - o.r, y1: o.y - o.r, x2: o.x + o.r, y2: o.y + o.r}));
  const order = tags.map((t, i) => i).sort((a, b) => (tags[b].pri || 0) - (tags[a].pri || 0) || tags[a].x - tags[b].x || tags[a].y - tags[b].y);
  order.forEach(i => {
    const t = tags[i], r = t.r, w = t.w, h = t.h, g = gap, c = r * 0.72;
    const cand = [[c, -c - h], [c, c], [-c - w, -c - h], [-c - w, c], [r + g, -h / 2], [-r - g - w, -h / 2], [-w / 2, -r - g - h], [-w / 2, r + g]];
    const near = cand.length;
    for(let k = 1; k <= 5; k++){
      cand.push([-w / 2, -r - g - h - k * (h + g)], [-w / 2, r + g + k * (h + g)],
                [c + k * (w * 0.6), -c - h - k * (h * 0.7)], [-c - w - k * (w * 0.6), -c - h - k * (h * 0.7)],
                [c + k * (w * 0.6), c + k * (h * 0.7)], [-c - w - k * (w * 0.6), c + k * (h * 0.7)]);
    }
    let best = null, bs = Infinity;
    for(let ci = 0; ci < cand.length; ci++){
      const [dx, dy] = cand[ci];
      const rc = {x1: t.x + dx, y1: t.y + dy, x2: t.x + dx + w, y2: t.y + dy + h};
      let s = 0;
      for(const p of placed){ s += area(rc, p) * 10; }
      for(let j = 0; j < ob.length; j++){ if(j !== t.self) s += area(rc, ob[j]) * 3; }
      if(s === 0){ best = {rc, ci}; break; }
      s += ci * w * h * 0.02;                   // 重なりが同じなら、印に近い所
      if(s < bs){ bs = s; best = {rc, ci}; }
    }
    placed.push(best.rc);
    t.lx = best.rc.x1; t.ly = best.rc.y1; t.lead = best.ci >= near;
  });
  return tags;
}
/* 引出線：印のふちから札のいちばん近い所まで */
function leadLine(t){
  const cx = Math.max(t.lx, Math.min(t.x, t.lx + t.w)), cy = Math.max(t.ly, Math.min(t.y, t.ly + t.h));
  const dx = cx - t.x, dy = cy - t.y, d = Math.hypot(dx, dy) || 1;
  return {x1: t.x + dx / d * t.r, y1: t.y + dy / d * t.r, x2: cx, y2: cy};
}
let tagCtx = null;
function tagWidth(text){
  if(!tagCtx){ tagCtx = document.createElement("canvas").getContext("2d"); tagCtx.font = "600 11px sans-serif"; }
  return Math.ceil(tagCtx.measureText(text).width) + 6;
}
function renderMarks(){
  const box = $z("zMarks");
  if(!R || !dz){ box.innerHTML = ""; $z("zLegend").innerHTML = ""; return; }
  const st = listState();
  const done = recMap(routeRecords());       // 番号を直して保存した記録（listNo）も、リストの元の番号の印に出す
  let incNos = new Set();     // 要確認の樹木（index.html の issuesOf）→ 印に赤い輪
  try{ incNos = new Set(issuesOf(routeKey()).map(x => x.no)); }catch(_){}
  const cur = st ? st.idx : -1;
  const d = markSize(), vs = vsize(), tags = V.s > 0.55;
  const cnt = {"": 0, ok: 0, warn: 0, ng: 0, obs: 0, none: 0};
  let html = "";
  const tagReq = [], obst = [];     // 番号札（あとで重ならない所に置く）と印
  const seen = new Map();   // 同じ位置に複数の樹木（1つの桝に数本）→ 少しずらして並べる
  let colN = 0;             // 右の列（位置未確定）の数
  posOnDrawing(dz).forEach(p => {
    const i = idxOf.get(p.k);
    if(i == null) return;
    const s = statusOf(i, done);
    cnt[s]++;
    if((done.get(st.items[i].no) || {}).bassai) cnt.cut = (cnt.cut || 0) + 1;     // 要伐採（図面全体の本数）
    if(p.u && !p.moved) cnt.u = (cnt.u || 0) + 1;
    let q;
    if(p.col){ q = colScreen(p, vs); colN = Math.max(colN, p.slots); }       // 右の列：画面に固定
    else {
      const k = Math.round(p.x) + "," + Math.round(p.y);
      const n = seen.get(k) || 0; seen.set(k, n + 1);
      q = toScreen(p.x, p.y);
      q = {x: q.x + n * (d * 0.75), y: q.y};
    }
    if(q.x < -40 || q.y < -40 || q.x > vs.w + 40 || q.y > vs.h + 40) return;
    const isCur = i === cur && !fixing && !addMode && !mvMode, isSel = !!(fixSel && fixSel.k === p.k) || !!(mvSel && mvSel.k === p.k);
    if(!markShown(s, p, done.get(st.items[i].no), isCur || isSel || fixing || mvMode)) return;
    const isInc = incNos.has(st.items[i].no) && !lgHidden("inc");
    const dd = p.col ? ((isCur || isSel) ? 22 : 16) : (isCur || isSel) ? d + 8 : d;
    obst.push({x: q.x, y: q.y, r: dd / 2});
    html += '<div class="zmk ' + s + (isCur ? " cur" : "") + (isSel ? " sel" : "") + (p.moved ? " moved" : "") +
            (p.added ? " added" : "") + (p.u && !p.moved ? " unsure" : "") + (isInc ? " inc" : "") + (p.col ? " colmk" : "") +
            '" style="width:' + dd + 'px;height:' + dd + 'px;transform:translate(' + (q.x - dd / 2) + 'px,' + (q.y - dd / 2) + 'px)"></div>';
    const rec = done.get(st.items[i].no);
    if(rec && rec.bassai && !lgHidden("cut")){
      const tx = q.x - dd * 0.36, ty = q.y - dd * 0.36;      // 矢印の先＝印の左上のふち
      const L = CUT_LEAD;       // 引き出し線の長さ（斜め45°、縦横それぞれ L px）
      html += '<div class="zcut" style="transform:translate(' + (tx - L) + 'px,' + (ty - L) + 'px) translate(-100%,-100%)"><span>要伐採</span>' +
        '<svg width="' + L + '" height="' + L + '" viewBox="0 0 ' + L + ' ' + L + '" style="right:-' + L + 'px;bottom:-' + L + 'px">' +
        '<path d="M0 0L' + (L - 9) + ' ' + (L - 9) + '" stroke="#fff" stroke-width="6"/>' +            // 図面の線に紛れないよう白い縁
        '<path d="M0 0L' + (L - 9) + ' ' + (L - 9) + '" stroke="#C62828" stroke-width="3"/>' +
        '<path d="M' + L + ' ' + L + 'L' + (L - 15) + ' ' + (L - 4) + 'L' + (L - 4) + ' ' + (L - 15) + 'Z" fill="#C62828" stroke="#fff" stroke-width="1"/></svg></div>';
    }
    // g … 並べて表示する樹木（植樹帯など）。少し拡大した所から番号を出す（まだ狭いときは補助番号だけ）
    const gShort = p.g && !tags && !isCur && !isSel && !p.col && V.s >= 0.28;
    if(tags || isCur || isSel || gShort || p.col){      // 右の列（位置未確定）はいつも番号を出す
      const it = st.items[i];
      const lbl = gShort ? (it.hojo || treeLabel(it, false)) : labelOf(it, done.get(it.no));
      const tq = {x: q.x, y: q.y, r: dd / 2, w: tagWidth(lbl), h: 15, self: obst.length - 1, pri: (isCur || isSel) ? 2 : 0, text: lbl, cur: isCur || isSel};
      if(p.col){ tq.fixed = true; tq.lx = q.x + dd / 2 + 3; tq.ly = q.y - 7.5; tq.lead = false; }     // 右の列：番号は印のすぐ右
      tagReq.push(tq);
    }
  });
  // 右の列の下地（画面に固定。図面の印の上に重ねる）
  if(colN){
    const b = colBox(colN, vs);
    html = '<div class="zcolbg" style="left:' + (b.x0 - 4) + 'px;top:' + (b.top - 22) + 'px;width:' + (b.w + 4) + 'px;height:' + (b.h + 26) + 'px"><span>位置未確定</span></div>' + html;
  }
  // 番号札：ほかの札・印と重ならない所に置く。離して置いた札は引出線で印とつなぐ
  if(tagReq.length){
    const fixedT = tagReq.filter(t => t.fixed);
    layoutTags(tagReq.filter(t => !t.fixed), obst, 2, fixedT.map(t => ({x1: t.lx, y1: t.ly, x2: t.lx + t.w, y2: t.ly + t.h})));
    let lines = "";
    tagReq.forEach(t => {
      if(t.lead){ const L = leadLine(t); lines += '<line x1="' + L.x1.toFixed(1) + '" y1="' + L.y1.toFixed(1) + '" x2="' + L.x2.toFixed(1) + '" y2="' + L.y2.toFixed(1) + '"/>'; }
      html += '<div class="ztag' + (t.cur ? " zcurtag" : "") + (t.fixed ? " colt" : "") + '" style="transform:translate(' + t.lx.toFixed(1) + 'px,' + t.ly.toFixed(1) + 'px)">' + esc(t.text) + '</div>';
    });
    if(lines) html = '<svg class="zlead" width="' + vs.w + '" height="' + vs.h + '">' + lines + '</svg>' + html;
  }
  if(addMode && addPt){
    const q = toScreen(addPt.x, addPt.y), dd = d + 6;
    html += '<div class="zmk newpt" style="width:' + dd + 'px;height:' + dd + 'px;transform:translate(' + (q.x - dd / 2) + 'px,' + (q.y - dd / 2) + 'px)"></div>';
  }
  box.innerHTML = html;
  updDelAdd();
  // 凡例：項目を押すと図面での表示・非表示を切り替える（gj-v72〜。設定はこのiPadに残る）
  const lg = (k, icon, label) => '<span class="lg' + (lgHidden(k) ? " off" : "") + '" data-h="' + k + '">' + icon + label + '</span>';
  const anyOff = Object.keys(opt.lgHide || {}).some(k => opt.lgHide[k]);
  $z("zLegend").innerHTML =
    lg("s_", '<i style="border-color:#E07B00"></i>', "未点検 " + cnt[""]) +
    lg("s_ok", '<i style="border-color:#3B6D11;background:rgba(59,109,17,.45)"></i>', "良好 " + cnt.ok) +
    lg("s_warn", '<i style="border-color:#B07A00;background:rgba(240,190,40,.65)"></i>', "維持管理 " + cnt.warn) +
    lg("s_ng", '<i style="border-color:#C62828;background:rgba(198,40,40,.55)"></i>', "要外観 " + cnt.ng) +
    lg("s_obs", '<i style="border-color:#6A3D9A;background:rgba(106,61,154,.45)"></i>', "要経過観察 " + cnt.obs) +
    (cnt.none ? lg("s_none", '<i style="border-color:#555;background:rgba(80,80,80,.45)"></i>', "空桝等 " + cnt.none) : "") +
    (cnt.u ? lg("unsure", '<i style="border-color:#E07B00;border-style:dashed"></i>', "位置未確定 " + cnt.u) : "") +
    (incNos.size ? lg("inc", '<i style="border-color:#E07B00;box-shadow:0 0 0 2px #fff,0 0 0 4px #D32F2F"></i>', "要確認 " + incNos.size) : "") +
    (cnt.cut ? lg("cut", '<b style="margin-left:8px;color:#fff;background:#C62828;border-radius:3px;padding:0 4px">要伐採</b> ', String(cnt.cut)) : "") +
    (anyOff ? '<span class="lgAll" data-h="*">すべて表示</span>' : "");
}
$z("zLegend").addEventListener("pointerdown", e => e.stopPropagation());   // 凡例を押しても図面は動かさない・木を選ばない
$z("zLegend").addEventListener("click", e => {
  e.stopPropagation();
  const el = e.target.closest("[data-h]"); if(!el) return;
  const k = el.dataset.h, wasOff = el.classList.contains("off");
  opt.lgHide = opt.lgHide || {};
  if(k === "*") opt.lgHide = {}; else opt.lgHide[k] = !opt.lgHide[k];
  store("gj_zopt", opt);
  renderMarks();
  const name = el.textContent.replace(/\s*\d+$/, "").trim();
  toast(k === "*" ? "図面の印をすべて表示しました" : name + (wasOff ? " を表示しました" : " を隠しました"));
});

/* 印・一覧・図面PDFに出す番号。「左27#2」（同じ桝の2本目）は「左27-2」、「左27#2」の補助番号1 は「左27-2-1」と書く
   （2026-11-14 ユーザー指示。前は「左27（2本目）」）。many … 同じ桝の樹木が並ぶ一覧（今は使わない） */
function noLabel(base, hojo){ return String(base).replace(/#(\d+)$/, "-$1") + (hojo ? "-" + hojo : ""); }
/* 印の番号：番号を直して保存した木（リストの左17 の欄を左15 として保存＝同じ木）は、保存した番号を出す */
function labelOf(it, rec, many){
  if(rec && rec.listNo && rec.listNo === it.no && rec.no !== it.no) return noLabel(rec.masu || rec.no, rec.hojo);
  return treeLabel(it, many);
}
function treeLabel(it, many){
  if(it.base == null) return String(it.no).replace(/#(\d+)/, "-$1");
  return noLabel(it.base, it.hojo);
}

/* タップした位置の近くの樹木（同じ桝の数本は一覧から選ぶ） */
function treesNear(sx, sy){
  if(!R) return [];
  const d = markSize(), lim = Math.max(22, d * 0.9);
  const out = [], seen = new Map();
  const st0 = listState(), done0 = recMap(routeRecords());
  posOnDrawing(dz).forEach(p => {
    const i = idxOf.get(p.k); if(i == null) return;
    if(st0 && !fixing && !mvMode && !markShown(statusOf(i, done0), p, done0.get(st0.items[i].no), i === st0.idx)) return;
    if(p.col){       // 右の列：印と番号の行のどこを押しても
      const q = colScreen(p);
      if(sx >= q.x - 14 && sx <= q.x - 14 + COL_W && Math.abs(sy - q.y) <= COL_ROWH / 2) out.push({i, dist: Math.abs(sy - q.y), k: "col" + p.slot, key: p.k, col: true});
      return;
    }
    const k = Math.round(p.x) + "," + Math.round(p.y);
    const n = seen.get(k) || 0; seen.set(k, n + 1);
    const q = toScreen(p.x, p.y);
    const dist = Math.hypot(q.x + n * (d * 0.75) - sx, q.y - sy);
    if(dist <= lim + n * d * 0.75) out.push({i, dist, k, key: p.k});
  });
  const c = out.filter(x => x.col);
  return c.length ? c.slice(0, 1) : out.sort((a, b) => a.dist - b.dist);      // 右の列が前にある
}
/* 近くの樹木を1本に決める（数本あれば一覧から選ぶ）→ done(リストの何番目か) */
function chooseNear(sx, sy, done){
  const near = treesNear(sx, sy);
  if(!near.length) return false;
  const best = near[0].dist;
  // 同じ桝の樹木（同じ位置に並べた印）はまとめて選べるようにする
  const group = near.filter(x => x.k === near[0].k || x.dist <= best + 12);
  if(group.length === 1){ done(group[0].i); return true; }
  const st = listState(), recs = recMap(routeRecords());
  const baseOf = it => String(it.base != null ? it.base : it.no).replace(/#\d+$/, "");
  const bases = {};
  group.forEach(x => { const b = baseOf(st.items[x.i]); bases[b] = (bases[b] || 0) + 1; });
  const ch = $z("zChoose");
  ch.innerHTML = group.slice(0, 12).map(x => {
    const it = st.items[x.i];
    const s = statusOf(x.i, recs);
    const lab = {"": "未点検", ok: "良好", warn: "維持管理", ng: "要外観診断", none: "空桝等"}[s];
    return '<button data-i="' + x.i + '"><b>' + esc(treeLabel(it, bases[baseOf(it)] > 1)) + '</b>　' +
           esc(it.sp || "") + '　<small style="color:#6b6a64;white-space:nowrap">' + lab + '</small></button>';
  }).join("");
  const vs = vsize(), w = Math.min(280, vs.w - 12);
  ch.style.display = "block";
  ch.style.width = w + "px";
  ch.style.left = Math.max(6, Math.min(sx + 8, vs.w - w - 6)) + "px";
  ch.style.top = Math.max(6, Math.min(sy - 20, vs.h - 200)) + "px";
  ch.querySelectorAll("button").forEach(b => b.onclick = ev => { ev.stopPropagation(); hideChoose(); done(+b.dataset.i); });
  return true;
}
function tapAt(sx, sy){
  hideChoose();
  if(delMode){ if(!chooseNear(sx, sy, i => deleteTree(i))) toast("削除する樹木の印をタップしてください"); return; }
  if(mvMode){ if(!chooseNear(sx, sy, i => mvPick(i))) toast(mvSel ? "移す先の樹木の印をタップしてください" : "移す元の樹木の印をタップしてください"); return; }
  if(addMode){ placeAdd(sx, sy); return; }
  if(fixing){
    if(fixSel && swapping){
      if(!chooseNear(sx, sy, i => doSwap(i))) toast("入れ替える相手の樹木の印をタップしてください");
      return;
    }
    if(fixSel){
      // 図面の外（右の列）をタップしたら、その木を選び直す（続けて直している途中で順番を変えるとき）
      if(treesNear(sx, sy).some(x => x.col)){ chooseNear(sx, sy, i => selectFix(i)); return; }
      if(inColBox(sx, sy)) return;        // 右の列の空いた所：図面に置かない
      placeFix(sx, sy); return;
    }
    if(!chooseNear(sx, sy, i => selectFix(i))) toast("動かす樹木の印をタップしてください");
    return;
  }
  chooseNear(sx, sy, i => pick(i));
}
function inColBox(sx, sy){
  const ps = posOnDrawing(dz).filter(p => p.col);
  if(!ps.length) return false;
  const b = colBox(ps[0].slots);
  return sx >= b.x0 - 4 && sy >= b.top - 22 && sy <= b.top + b.h + 4;
}
function hideChoose(){ $z("zChoose").style.display = "none"; }

/* ================= 位置を直す（続けて何本でも直せる。直すたびにiPadに保存） ================= */
let fixing = false, fixSel = null, swapping = false;
/* 戻す（gj-v89、2026-12-09 ユーザー指示「間違えて二つ続けて重なったときなど」）：位置を直す操作を1つずつ取り消す。
   [{route, label, short, items: [{k, i, old}]}]（old＝直す前の gj_zfix の値。無ければ null＝台帳の位置・右の列に戻る）。
   iPadに残す（gj_zundo、最大50。アプリを開き直しても戻せる） */
const UNDO = load("gj_zundo", []);
function pushUndo(label, keys, short){
  const f = FIX[rKey] || {};
  UNDO.push({route: rKey, label, short, items: keys.map(x => ({k: x.k, i: x.i, old: f[x.k] ? JSON.parse(JSON.stringify(f[x.k])) : null}))});
  if(UNDO.length > 50) UNDO.shift();
  store("gj_zundo", UNDO);
}
function lastUndo(){ for(let j = UNDO.length - 1; j >= 0; j--){ if(UNDO[j].route === rKey) return j; } return -1; }
async function doUndo(){
  const j = lastUndo(); if(j < 0){ toast("戻せる操作がありません"); return; }
  const u = UNDO.splice(j, 1)[0], f = FIX[rKey] || {};
  store("gj_zundo", UNDO);
  u.items.forEach(x => { if(x.old) f[x.k] = x.old; else delete f[x.k]; });
  FIX[rKey] = f; store("gj_zfix", FIX);
  swapping = false;
  // 戻した木が別の図面なら、その図面を出す
  const p0 = u.items[0] && allPos().find(p => p.k === u.items[0].k);
  if(p0 && nz(p0.z) !== nz(dz)) await showDrawing(p0.z, true);
  const x0 = u.items[0];
  const i0 = x0 ? idxOf.get(x0.k) : null;      // リストの何番目かは取り込み直しで変わるので、キーで探す
  if(i0 != null) selectFix(i0); else { fixSel = null; updateBar(); schedule(); }
  toast(u.label + "を取り消しました" + (fixSel ? "。" + treeLabel(fixSel.it, false) + " を置き直せます" : ""));
}
let addMode = false, addPt = null;
function setFixing(on){
  if(on && addMode) setAdding(false);
  if(on && delMode) setDeleting(false);
  if(on && mvMode) setMoving(false);
  fixing = on; fixSel = null; swapping = false;
  document.body.classList.toggle("zFixing", on);
  $z("zFixBtn").classList.toggle("on", on);
  if(on){
    // 入力中の樹木がこの図面にあれば、その樹木から直せるようにしておく
    // 右の列（位置未確定）の木があれば、入力中の木がその列に無いかぎり列の最初の木から（gj-v87）
    const st = listState(), it = curItem(), ps = posOnDrawing(dz), c = it && itemKey(it);
    const cur = c && ps.find(p => p.k === c.k), col0 = nextUnsure(-1);
    if(cur && (cur.col || !col0)) selectFix(st.idx);
    else if(col0) selectFix(idxOf.get(col0.k));
  }
  updateBar(); schedule();
}
function selectFix(i){
  const st = listState(); if(!st) return;
  const it = st.items[i]; if(!it) return;
  swapping = false;
  fixSel = Object.assign({it, i}, itemKey(it));
  fixSel.col = posOnDrawing(dz).some(p => p.k === fixSel.k && p.col);     // 右の列（位置未確定）の木
  updateBar(); schedule();
}
function updateBar(){
  const bar = $z("zFixBar");
  document.body.classList.toggle("zAdding", addMode);
  if(addMode){
    if(!addPt){
      bar.innerHTML = '<span><b>樹木を追加</b>：図面・リストに無い樹木の位置をタップしてください（間違えて追加した樹木は、その樹木を開いて［追加を取り消す］）</span><span style="flex:1"></span>' +
                      '<button type="button" data-a="addEnd">やめる</button>';
    } else {
      bar.innerHTML = '<label>桝No.<input id="zAddM" value="' + esc(addPt.m) + '"></label>' +
        '<label>樹木No.<input id="zAddH" value="' + esc(addPt.h) + '" placeholder="なし"></label>' +
        '<label>樹種<input id="zAddS" list="zSpList" value="' + esc(addPt.sp) + '"></label>' +
        '<datalist id="zSpList">' + spList().map(v => '<option value="' + esc(v) + '">').join("") + '</datalist>' +
        '<span style="flex:1"></span><button type="button" data-a="addOk">追加する</button><button type="button" data-a="addEnd">やめる</button>';
    }
  } else if(mvMode){
    bar.innerHTML = !mvSel
      ? '<span><b>情報を移す</b>：移す元の樹木の印をタップ（点検結果・写真を、番号はそのままで別の樹木へ。続けて何本でも）</span><span style="flex:1"></span><button type="button" data-a="mvEnd">終わる</button>'
      : '<span><b>' + esc(treeLabel(mvSel.it, false)) + '</b> の点検結果・写真を移す先の樹木の印をタップ</span><span style="flex:1"></span>' +
        '<button type="button" data-a="mvRe">元を選び直す</button><button type="button" data-a="mvEnd">終わる</button>';
  } else if(delMode){
    const nh = Object.keys(DEL[rKey] || {}).length;
    bar.innerHTML = '<span><b>樹木を削除</b>：削除する樹木の印をタップ（その樹木の点検結果・写真も消えます）</span><span style="flex:1"></span>' +
      (nh ? '<button type="button" data-a="delRestore">外した台帳の樹木を戻す（' + nh + '本）</button>' : '') +
      '<button type="button" data-a="delEnd">やめる</button>';
  } else if(fixing){
    if(!fixSel){
      bar.innerHTML = '<span><b>位置を直す</b>：動かす樹木の印をタップ → 正しい位置をタップ（続けて直せます）</span><span style="flex:1"></span>' +
                      undoBtn() + '<button type="button" data-a="fixEnd">終わる</button>';
    } else if(swapping){
      bar.innerHTML = '<span><b>' + esc(treeLabel(fixSel.it, false)) + '</b> と番号（位置）を入れ替える樹木の印をタップ</span><span style="flex:1"></span>' +
        '<button type="button" data-a="swapEnd">やめる</button><button type="button" data-a="fixEnd">終わる</button>';
    } else {
      const f = fixesFor()[fixSel.k];
      const nCol = fixSel.col ? posOnDrawing(dz).filter(p => p.col).length : 0;
      bar.innerHTML = '<span><b>' + esc(treeLabel(fixSel.it, false)) + '</b> の正しい位置をタップ（拡大すると正確です）' +
        (nCol ? '<br><small>位置未確定 残り' + nCol + '本：置くと右の列の次の木に進みます</small>' : '') + '</span><span style="flex:1"></span>' +
        '<button type="button" data-a="swap">番号を入れ替える</button>' +
        (f && f.add ? '<button type="button" data-a="addDel">追加を取り消す</button>'
                    : (f ? '<button type="button" data-a="fixUndo">元の位置に戻す</button>' : '')) +
        undoBtn() + '<button type="button" data-a="fixOther">別の樹木</button><button type="button" data-a="fixEnd">終わる</button>';
    }
  } else bar.innerHTML = "";
  bar.querySelectorAll("button[data-a]").forEach(b => b.onclick = ev => { ev.stopPropagation(); barAction(b.dataset.a); });
}
function undoBtn(){
  const j = lastUndo();
  return j < 0 ? "" : '<button type="button" data-a="fixBack">↩ 戻す（' + esc(UNDO[j].short) + '）</button>';
}
function barAction(a){
  if(a === "fixBack"){ doUndo(); return; }
  if(a === "mvEnd"){ setMoving(false); return; }
  if(a === "mvRe"){ mvSel = null; updateBar(); schedule(); return; }
  if(a === "delEnd"){ setDeleting(false); return; }
  if(a === "delRestore"){ restoreDeleted(); return; }
  if(a === "fixEnd") setFixing(false);
  else if(a === "fixOther"){ fixSel = null; swapping = false; updateBar(); schedule(); }
  else if(a === "swap"){ swapping = true; updateBar(); }
  else if(a === "swapEnd"){ swapping = false; updateBar(); }
  else if(a === "fixUndo"){
    pushUndo(treeLabel(fixSel.it, false) + " を元の位置に戻した操作", [fixSel], treeLabel(fixSel.it, false));
    const f = FIX[rKey] || {}; delete f[fixSel.k]; FIX[rKey] = f; store("gj_zfix", FIX);
    toast(treeLabel(fixSel.it, false) + " を元の位置に戻しました");
    fixSel = null; updateBar(); schedule();
  }
  else if(a === "addDel") removeAdded(fixSel);
  else if(a === "addEnd") setAdding(false);
  else if(a === "addOk") commitAdd();
}
function placeFix(sx, sy){
  if(!fixSel) return;
  const ip = toImage(sx, sy);
  if(ip.x < 0 || ip.y < 0 || ip.x > V.w || ip.y > V.h){ toast("図面の中をタップしてください"); return; }
  pushUndo(treeLabel(fixSel.it, false) + " の配置", [fixSel], treeLabel(fixSel.it, false));
  const f = FIX[rKey] || {}, old = f[fixSel.k] || {};
  f[fixSel.k] = Object.assign({}, old, {z: dz, x: Math.round(ip.x * 10) / 10, y: Math.round(ip.y * 10) / 10, m: fixSel.m, h: fixSel.h, t: Date.now()});
  delete f[fixSel.k].u;
  FIX[rKey] = f; store("gj_zfix", FIX);
  // 続けて直す（gj-v87）：位置未確定の木を置いたら、この図面の次の位置未確定の木を選んでおく（正しい位置をタップするだけで次々に置ける）
  const wasCol = !!fixSel.col, placed = treeLabel(fixSel.it, false), nx = wasCol ? nextUnsure(fixSel.i) : null;
  if(nx){
    selectFix(idxOf.get(nx.k));
    toast(placed + " を置きました。次は " + treeLabel(fixSel.it, false) + "（違う木なら右の列でその木をタップ）");
  } else {
    toast(treeLabel(fixSel.it, false) + " の位置を保存しました" + (wasCol ? "（この図面の位置未確定の樹木はすべて置きました）" : ""));
    fixSel = null; updateBar(); schedule();
  }
}
/* 2本の樹木の位置を入れ替える（図面の番号と印が逆になっていたとき）。直した位置として保存 */
function doSwap(i){
  const st = listState(); if(!st || !fixSel) return;
  const it = st.items[i]; if(!it) return;
  const b = itemKey(it);
  if(b.k === fixSel.k){ toast("別の樹木の印をタップしてください"); return; }
  const pos = allPos(), pa = pos.find(p => p.k === fixSel.k), pb = pos.find(p => p.k === b.k);
  if(!pa || !pb){ toast("位置が分からない樹木とは入れ替えできません"); return; }
  if(pa.col || pb.col){ toast("右の列（位置未確定）の樹木とは入れ替えできません。正しい位置をタップして置いてください"); return; }
  pushUndo(treeLabel(fixSel.it, false) + " と " + treeLabel(it, false) + " の入れ替え", [fixSel, {k: b.k, i}], "入れ替え");
  const f = FIX[rKey] || {}, t = Date.now();
  f[fixSel.k] = Object.assign({}, f[fixSel.k] || {}, {z: pb.z, x: pb.x, y: pb.y, m: fixSel.m, h: fixSel.h, t});
  f[b.k] = Object.assign({}, f[b.k] || {}, {z: pa.z, x: pa.x, y: pa.y, m: b.m, h: b.h, t});
  FIX[rKey] = f; store("gj_zfix", FIX);
  toast(treeLabel(fixSel.it, false) + " と " + treeLabel(it, false) + " の位置を入れ替えました");
  fixSel = null; swapping = false; updateBar(); schedule();
}
$z("zFixBar").addEventListener("pointerdown", e => e.stopPropagation());

/* ================= 樹木を追加（図面・数量表に無い樹木） ================= */
function setAdding(on){
  if(on && delMode) setDeleting(false);
  if(on && mvMode) setMoving(false);
  if(on && fixing){ fixing = false; fixSel = null; document.body.classList.remove("zFixing"); $z("zFixBtn").classList.remove("on"); }
  addMode = on; addPt = null;
  $z("zAddBtn").classList.toggle("on", on);
  updateBar(); schedule();
}
function spList(){
  const st = listState(), s = new Set();
  if(st) st.items.forEach(it => { if(it.sp && !isNoTree(it.sp)) s.add(it.sp); });
  return [...s];
}
function placeAdd(sx, sy){
  const ip = toImage(sx, sy);
  if(ip.x < 0 || ip.y < 0 || ip.x > V.w || ip.y > V.h){ toast("図面の中をタップしてください"); return; }
  // いちばん近い樹木の桝番号・樹種を初めの値にする（樹木No.は、その桝の次の番号）
  const st = listState();
  let near = null, nd = 1e9;
  posOnDrawing(dz).forEach(p => {
    const d = Math.hypot(p.x - ip.x, p.y - ip.y);
    if(d < nd && idxOf.has(p.k)){ nd = d; near = p; }
  });
  let m = "", h = "", sp = "", ni = -1;
  if(near && st){
    ni = idxOf.get(near.k);
    const it = st.items[ni];
    m = String(it.base != null ? it.base : splitHojo(it.no).base).replace(/#\d+$/, "");
    sp = it.sp || "";
    const hs = st.items.filter(x => String(x.base != null ? x.base : "").replace(/#\d+$/, "") === m && x.hojo).map(x => x.hojo);
    h = hs.length ? (nextHojo(hs[hs.length - 1]) || "") : "1";
  }
  addPt = {x: Math.round(ip.x * 10) / 10, y: Math.round(ip.y * 10) / 10, m, h, sp, near: near ? near.k : "", ni};
  updateBar(); schedule();
}
function commitAdd(){
  const st = listState();
  if(!st || !addPt){ setAdding(false); return; }
  const m = $z("zAddM").value.trim(), h = $z("zAddH").value.trim(), sp = $z("zAddS").value.trim();
  if(!m){ toast("桝No.を入れてください"); return; }
  const near = addPt.ni >= 0 ? st.items[addPt.ni] : null;
  const zumen = near ? near.zumen : dz;
  const k = keyOf(zumen, m, h);
  if(idxOf.has(k)){ toast(m + (h ? "-" + h : "") + " はもうリストにあります。樹木No.を変えてください"); return; }
  const it = {no: "", base: m, hojo: h, sp, zumen, city: near ? near.city : "", town: near ? near.town : "",
              bikou: "現場で追加", girth: "", added: true, solo: false};
  it.no = composeNo(zumen, m, h, st.zumenKey);
  if(st.items.some(x => x.no === it.no)){ toast(it.no + " はもうリストにあります。樹木No.を変えてください"); return; }
  const at = addPt.ni >= 0 ? addPt.ni + 1 : st.items.length;
  // 同じ桝に樹木が増えたので、元の樹木を「枝番付きで保存されたら済」とみなさない
  st.items.forEach(x => { if(String(x.base != null ? x.base : x.no).replace(/#\d+$/, "") === m) x.solo = false; });
  st.items.splice(at, 0, it);
  if(st.idx >= at) st.idx++;
  store("gj_imports", imports);
  const f = FIX[rKey] || {};
  f[k] = {z: dz, x: addPt.x, y: addPt.y, m, h, t: Date.now(), add: 1};
  FIX[rKey] = f; store("gj_zfix", FIX);
  const a = ADD[rKey] || {};
  a[k] = {item: it, after: addPt.near};
  ADD[rKey] = a; store("gj_zadd", ADD);
  buildIndex();
  setAdding(false);
  fillSel();
  pick(at);
  toast(treeLabel(it, false) + " を追加しました。続けて点検を入力できます");
}
/* ③ リストに無い番号で保存した樹木を、リストの欄 ni の次に足す。位置は ni の樹木と同じ所（印は横にずらして並ぶ・点線＝位置未確定）。
   ＋樹木と同じ仕組み（FIX の add・ADD）なので、点検データを取り込み直しても残り、［位置を直す］で動かせる */
function addSaved(o, ni){
  const st = listState(); if(!st || !o || !o.base) return false;
  const near = ni >= 0 ? st.items[ni] : null;
  const zumen = o.zumen || (near && near.zumen) || dz;
  const k = keyOf(zumen, o.base, o.hojo || "");
  if(idxOf.has(k)) return false;
  const it = {no: "", base: o.base, hojo: o.hojo || "", sp: o.sp || "", zumen, city: o.city || (near ? near.city : ""), town: o.town || (near ? near.town : ""),
              bikou: "現場で追加", girth: "", added: true, solo: false};
  it.no = composeNo(zumen, it.base, it.hojo, st.zumenKey);
  if(st.items.some(x => x.no === it.no)) return false;
  const at = near ? ni + 1 : st.items.length;
  st.items.forEach(x => { if(String(x.base != null ? x.base : x.no).replace(/#\d+$/, "") === it.base) x.solo = false; });
  st.items.splice(at, 0, it);
  if(st.idx >= at) st.idx++;
  store("gj_imports", imports);
  const np = near ? allPos().find(p => p.k === itemKey(near).k) : null;
  if(np){
    const f = FIX[rKey] || {};
    f[k] = {z: np.z, x: np.x, y: np.y, m: it.base, h: it.hojo, t: Date.now(), add: 1, u: 1};
    FIX[rKey] = f; store("gj_zfix", FIX);
  }
  const a = ADD[rKey] || {};
  a[k] = {item: it, after: near ? itemKey(near).k : ""};
  ADD[rKey] = a; store("gj_zadd", ADD);
  buildIndex(); fillSel(); schedule();
  return true;
}
/* ================= 図面で樹木を選んで削除する（gj-v64） =================
   ・その樹木の点検結果と写真を消す
   ・現場で追加した樹木は、リストと図面から消す
   ・台帳（点検データ）の樹木は、リストと図面から外す（DEL に残すので、点検データを取り込み直しても外したまま。あとで戻せる） */
function setDeleting(on){
  if(on){ if(fixing) setFixing(false); if(addMode) setAdding(false); if(mvMode) setMoving(false); }
  delMode = on;
  document.body.classList.toggle("zDeleting", on);
  $z("zDelBtn").classList.toggle("on", on);
  updateBar(); schedule();
}
async function deleteTree(i){
  const st = listState(); if(!st) return;
  const it = st.items[i]; if(!it) return;
  const key = routeKey(), no = it.no, lbl = treeLabel(it, false);
  const rec = routeRecords().find(r => r.no === no) || routeRecords().find(r => r.listNo === no);
  const pno = rec ? rec.no : no;
  const nPh = (typeof photosFor === "function" && pdb) ? photosFor(key, pno).length : 0;
  const what = [rec ? "点検結果（" + (rec.sp || "") + (rec.girth ? " " + rec.girth + "cm" : "") + "）" : "", nPh ? "写真 " + nPh + "枚" : ""].filter(Boolean).join("と");
  if(!confirm(lbl + " を削除しますか？\n\n" +
              (it.added ? "現場で追加した樹木なので、リストと図面から消します。" : "台帳の樹木なので、リストと図面から外します（あとで戻せます。点検データを取り込み直しても外したままです）。") +
              (what ? "\n" + what + "も消します。" : "\n（まだ点検結果・写真はありません）"))) return;
  if(what && !confirm("本当に " + lbl + " の" + what + "を消しますか？\n（取り消せません）")) return;
  if(rec || nPh) await revertCore(key, pno);
  try{ RC = RC.filter(e => !(e.key === key && (e.no === pno || e.no === no))); store("gj_recheck", RC); }catch(_){}
  const k = itemKey(it).k;
  if(it.added) removeAddedNo(no);
  else {
    const prev = st.items[i - 1];
    const d = DEL[rKey] || {};
    d[k] = {item: Object.assign({}, it), after: prev ? itemKey(prev).k : "", at: Date.now()};
    DEL[rKey] = d; store("gj_zdel", DEL);
    st.items.splice(i, 1);
    if(st.idx > i) st.idx--;
    if(st.idx >= st.items.length) st.idx = Math.max(0, st.items.length - 1);
    store("gj_imports", imports);
    buildIndex(); fillSel();
  }
  setDeleting(false);
  if(st.items.length) window.showListItem(st.idx, true);
  renderCnt(); renderSummary(); renderProgress(); updatePhotoButtons();
  schedule();
  toast(lbl + " を削除しました");
}
/* ================= 情報を移す（gj-v65）：元を選ぶ → 先を選ぶ → index.html の moveTreeInfo ================= */
function setMoving(on){
  if(on){ if(fixing) setFixing(false); if(addMode) setAdding(false); if(delMode) setDeleting(false); }
  mvMode = on; mvSel = null;
  document.body.classList.toggle("zMoving", on);
  $z("zMvBtn").classList.toggle("on", on);
  updateBar(); schedule();
}
async function mvPick(i){
  const st = listState(); if(!st) return;
  const it = st.items[i]; if(!it) return;
  if(!mvSel){
    if(!recOfItem(routeKey(), it)){ toast(treeLabel(it, false) + " には点検結果がありません。移す元を選んでください"); return; }
    mvSel = Object.assign({it, i}, itemKey(it)); updateBar(); schedule(); return;
  }
  if(itemKey(it).k === mvSel.k){ toast("別の樹木（移す先）の印をタップしてください"); return; }
  const ok = await moveTreeInfo(routeKey(), mvSel.it, it);
  mvSel = null;
  if(ok){ const j = listState().items.findIndex(x => x.no === it.no); if(j >= 0) window.showListItem(j, true); }
  updateBar(); schedule();
}
$z("zMvBtn").onclick = ()=>{
  if(!listState()){ toast("先に点検データを取り込んでください"); return; }
  setMoving(!mvMode);
};
/* 外した台帳の樹木を戻す（点検結果・写真は戻らない） */
function restoreDeleted(){
  const st = listState(), d = DEL[rKey] || {}, ks = Object.keys(d);
  if(!st || !ks.length) return;
  if(!confirm("外した台帳の樹木 " + ks.length + " 本（" + ks.slice(0, 8).map(k => treeLabel(d[k].item, false)).join("、") + (ks.length > 8 ? " ほか" : "") +
              "）をリストと図面に戻しますか？\n（消した点検結果・写真は戻りません。未点検になります）")) return;
  ks.forEach(k => {
    const e = d[k];
    if(idxOf.has(k)) return;
    const j = e.after ? st.items.findIndex(x => itemKey(x).k === e.after) : -1;
    const it = Object.assign({}, e.item);
    if(j >= 0) st.items.splice(j + 1, 0, it); else st.items.push(it);
    if(j >= 0 && st.idx > j) st.idx++;
    buildIndex();
  });
  delete DEL[rKey]; store("gj_zdel", DEL);
  store("gj_imports", imports);
  buildIndex(); fillSel(); updateBar(); schedule();
  renderProgress();
  toast(ks.length + " 本を戻しました");
}
$z("zDelBtn").onclick = ()=>{
  if(!listState()){ toast("先に点検データを取り込んでください"); return; }
  setDeleting(!delMode);
};

/* 現場で追加した樹木を番号でリストと図面から外す（桝の番号をずらしたあと、古い番号の印が残らないように） */
function removeAddedNo(no){
  const st = listState(); if(!st) return false;
  const i = st.items.findIndex(x => x.no === no && x.added); if(i < 0) return false;
  const k = itemKey(st.items[i]).k;
  st.items.splice(i, 1);
  if(st.idx > i) st.idx--;
  if(st.idx >= st.items.length) st.idx = st.items.length - 1;
  store("gj_imports", imports);
  const f = FIX[rKey] || {}; delete f[k]; FIX[rKey] = f; store("gj_zfix", FIX);
  const a = ADD[rKey] || {}; delete a[k]; ADD[rKey] = a; store("gj_zadd", ADD);
  buildIndex(); fillSel(); schedule();
  return true;
}
async function removeAdded(sel){
  const st = listState(); if(!st || !sel) return;
  const it = st.items[sel.i];
  const no = it && it.no, key = routeKey();
  const saved = routeRecords().some(r => r.no === no);
  const nPh = (typeof photosFor === "function" && no) ? photosFor(key, no).length : 0;
  if(!confirm(treeLabel(sel.it, false) + " の追加を取り消しますか？\n（図面の印とリストから消えます）")) return;
  // 間違えて追加した樹木の点検結果・写真が残ると、一覧・点検表に出てしまうので、一緒に消すか聞く
  if((saved || nPh) && confirm(treeLabel(sel.it, false) + " の" + (saved ? "点検結果" : "") + (saved && nPh ? "と" : "") +
                                (nPh ? "写真 " + nPh + "枚" : "") + "も消しますか？\n［OK］消す　［キャンセル］残す（取り消せません）")){
    records = records.filter(r => !((r.office + "|" + r.route) === key && r.no === no));
    store("gj_records", records);
    if(nPh && typeof deletePhotosOf === "function"){ try{ await deletePhotosOf(key, no); }catch(_){} }
    if(editingId && !records.some(r => r.id === editingId)) endEdit(true);
  }
  if(it && it.added){
    st.items.splice(sel.i, 1);
    if(st.idx > sel.i) st.idx--;
    if(st.idx >= st.items.length) st.idx = st.items.length - 1;
    store("gj_imports", imports);
  }
  const f = FIX[rKey] || {}; delete f[sel.k]; store("gj_zfix", FIX);
  const a = ADD[rKey] || {}; delete a[sel.k]; store("gj_zadd", ADD);
  fixSel = null; buildIndex(); updateBar(); schedule(); fillSel();
  if(st.items.length) showListItem(Math.max(0, Math.min(st.idx, st.items.length - 1)));
  if(typeof renderSummary === "function") renderSummary();
  toast("追加を取り消しました");
}
/* 入力中の樹木が［＋樹木］で追加した樹木なら、図面の上に［追加を取り消す］を出す */
function updDelAdd(){
  const st = listState(), it = st && st.items[st.idx];
  $z("zDelAdd").style.display = (it && it.added && !fixing && !addMode) ? "" : "none";
}
$z("zDelAdd").onclick = () => {
  const st = listState(), it = st && st.items[st.idx];
  if(!it || !it.added) return;
  removeAdded(Object.assign({it, i: st.idx}, itemKey(it)));
};

/* リストのその樹木を入力欄に出す */
function pick(i){
  if(getMode() !== "list"){ modes[routeKey()] = "list"; store("gj_modes", modes); updateModeUI(); }
  if(insertMode){ insertMode = false; $("insertBanner").style.display = "none"; }
  showListItem(i);
  const st = listState(), it = st && st.items[i];
  if(document.body.classList.contains("zNoInp")){
    if(it) toast(treeLabel(it, false) + "（" + (it.sp || "") + "）を選びました。［入力を表示］で入力できます");
  } else revealInput();
}
/* 入力欄の樹木番号が画面に見えるようにする（入力欄を下までスクロールしていた場合など） */
function revealInput(){
  const el = document.getElementById("listInfo") && document.getElementById("listInfo").classList.contains("show")
           ? document.getElementById("listInfo") : document.getElementById("tno");
  if(!el) return;
  const r = el.getBoundingClientRect();
  const top = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--zTop")) || 120;
  const wide = document.body.classList.contains("zWide");
  const minY = wide ? top + 8 : $z("zCard").getBoundingClientRect().bottom + 8;
  if(r.top < minY || r.bottom > window.innerHeight - 20) window.scrollBy({top: r.top - minY - 70, behavior: "smooth"});
  el.classList.remove("zFlash"); void el.offsetWidth; el.classList.add("zFlash");
}

/* 入力中の樹木が見えるように（別の図面なら切り替える） */
async function sync(force){
  // 入力中の樹木と図面をいつも合わせる（v61）：別の区間（路線）の樹木なら、その区間の図面を読み終えてから合わせる
  if(loadP){ try{ await loadP; }catch(_){} }
  if(rKey !== routeKey()){ try{ await loadRoute(); }catch(_){} }
  if(!R) return;
  if(!vsize().w) return;           // 一覧・集計を見ている間（図面が隠れている）は合わせられない。入力に戻ったときに setView から呼ぶ
  const it = curItem(); if(!it) { schedule(); return; }
  const b = it.base != null ? it.base : splitHojo(it.no).base;
  const p = allPos().find(x => x.k === keyOf(it.zumen, b, it.hojo || ""));
  if(!p){
    // 図面上の位置が分からない樹木：せめてその樹木の図面番号の図面を出す
    if(it.zumen && R.drawings.some(x => nz(x.zumen) === nz(it.zumen)) && nz(it.zumen) !== nz(dz)){
      await showDrawing(it.zumen, true);
      if(force) toast(treeLabel(it, false) + " は図面上の位置が分かりません（図面 " + it.zumen + " を出しています。［位置を直す］で置けます）");
    }
    schedule(); return;
  }
  if(nz(p.z) !== nz(dz)) await showDrawing(p.z, false);
  if(p.col){ schedule(); return; }        // 位置未確定（右の列）：図面は動かさない
  const q = toScreen(p.x, p.y), vs = vsize(), m = 50;
  if(force || q.x < m || q.y < m || q.x > vs.w - m || q.y > vs.h - m) centerOnPos(p, force ? 0.35 : null);   // 一覧などから開いたときは、樹木の番号が読める大きさまで拡大
  else schedule();
}

/* ================= 指の操作（1本指で移動、2本指で拡大、3本指で回す、タップで選択） ================= */
const view = $z("zView");
const ptrs = new Map();
let gest = null, lastTap = {t: 0, x: 0, y: 0};
/* ---- 3本指で回す（長野公園アプリと同じ操作）。画面の点 (sx, sy) を中心に d 度回す ---- */
function rotateAt(sx, sy, d){
  const a = d * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), x = V.tx - sx, y = V.ty - sy;
  V.tx = sx + x * c - y * s; V.ty = sy + x * s + y * c;
  V.rot = ((V.rot + d) % 360 + 360) % 360;
}
/* 指を離したとき、0°・90°・180°・270° の近く（±4°）なら、ぴったり合わせる */
function snapRot(){
  const near = Math.round(V.rot / 90) * 90, d = near - V.rot;
  if(Math.abs(d) < 1e-6 || Math.abs(d) > 4) return;
  const vs = vsize(); rotateAt(vs.w / 2, vs.h / 2, d); V.rot = ((near % 360) + 360) % 360;
}
const rotFree = ()=> Math.abs(V.rot - Math.round(V.rot / 90) * 90) > 0.01;
/* 指の数に合わせて操作を決め直す。1本＝動かす／2本＝拡大・縮小／3本＝回す。
   回したあとは指を全部離すまで何もしない（3本の指はばらばらに離れるので、図面が動かないように） */
function regest(){
  const was = gest && gest.mode, n = ptrs.size;
  if(was === "rot" && n < 3){ snapRot(); applyView(); }
  if(!n){ gest = null; return; }
  if(n >= 3){ gest = {mode: "rot", prev: new Map(ptrs), acc: 0, turning: false, multi: true, moved: true}; return; }
  if(was === "rot" || was === "idle"){ gest = {mode: "idle", multi: true, moved: true}; return; }
  if(n === 2){
    const [a, b] = [...ptrs.values()];
    gest = {mode: "pinch", d0: Math.hypot(a.x - b.x, a.y - b.y), s0: V.s, m0: {x: (a.x + b.x) / 2, y: (a.y + b.y) / 2}, t0x: V.tx, t0y: V.ty, multi: true, moved: true};
  } else {
    const p = [...ptrs.values()][0];
    gest = {mode: "pan", sx: p.x, sy: p.y, lx: p.x, ly: p.y, t0: Date.now(), moved: true, multi: true};
  }
}
function rotMove(){
  const cen = m => { let x = 0, y = 0; for(const p of m.values()){ x += p.x; y += p.y; } return {x: x / m.size, y: y / m.size}; };
  const c0 = cen(gest.prev), c1 = cen(ptrs);
  let da = 0, n = 0;
  for(const [id, p] of ptrs){
    const o = gest.prev.get(id); if(!o) continue;
    if(Math.hypot(p.x - c1.x, p.y - c1.y) < 12 || Math.hypot(o.x - c0.x, o.y - c0.y) < 12) continue;
    const d = Math.atan2(p.y - c1.y, p.x - c1.x) - Math.atan2(o.y - c0.y, o.x - c0.x);
    da += Math.atan2(Math.sin(d), Math.cos(d)); n++;
  }
  da = n ? da / n * 180 / Math.PI : 0;
  gest.prev = new Map(ptrs);
  V.tx += c1.x - c0.x; V.ty += c1.y - c0.y;
  if(!gest.turning){ gest.acc += da; da = 0; if(Math.abs(gest.acc) > 3) gest.turning = true; }   // 約3°ねじってから回り始める
  if(da) rotateAt(c1.x, c1.y, da);
  applyView();
}
/* ［回転］：90°ずつ回す。指で斜めに回してあるときは［向きを戻す］になり、元の向き（0°）に戻す */
function rotBtnTap(){
  if(rotFree()){ const vs = vsize(); rotateAt(vs.w / 2, vs.h / 2, -V.rot); V.rot = 0; applyView(); return; }
  V.rot = ((Math.round(V.rot / 90) * 90 + 90) % 360 + 360) % 360; fitView(); applyView();
}
function vpos(e){ const r = view.getBoundingClientRect(); return {x: e.clientX - r.left, y: e.clientY - r.top}; }
view.addEventListener("pointerdown", e => {
  if(e.target.closest("#zChoose,#issueBar")) return;
  if(e.isPrimary) ptrs.clear();           // 離した通知が抜けて残った指を消す
  try{ view.setPointerCapture(e.pointerId); }catch(_){}
  if(ptrs.size >= 3){ ptrs.clear(); gest = null; }   // 4本目が来たら数え直し
  ptrs.set(e.pointerId, vpos(e));
  if(ptrs.size === 1){
    const p = vpos(e);
    gest = {mode: "pan", sx: p.x, sy: p.y, lx: p.x, ly: p.y, moved: false, multi: false};
  } else if(ptrs.size === 2){
    const [a, b] = [...ptrs.values()];
    gest = {mode: "pinch", d0: Math.hypot(a.x - b.x, a.y - b.y), s0: V.s,
            m0: {x: (a.x + b.x) / 2, y: (a.y + b.y) / 2}, t0x: V.tx, t0y: V.ty, multi: true, moved: true};
  } else if(ptrs.size === 3) regest();       // 3本指＝図面を回す
});
view.addEventListener("pointermove", e => {
  if(!ptrs.has(e.pointerId) || !gest) return;
  ptrs.set(e.pointerId, vpos(e));
  if(gest.mode === "pan" && ptrs.size === 1){
    const p = vpos(e);
    if(!gest.moved && Math.hypot(p.x - gest.sx, p.y - gest.sy) > 8) gest.moved = true;
    if(gest.moved){ V.tx += p.x - gest.lx; V.ty += p.y - gest.ly; applyView(); }
    gest.lx = p.x; gest.ly = p.y;
  } else if(gest.mode === "pinch" && ptrs.size >= 2){
    const [a, b] = [...ptrs.values()];
    const d = Math.hypot(a.x - b.x, a.y - b.y), m = {x: (a.x + b.x) / 2, y: (a.y + b.y) / 2};
    const ns = Math.max(0.03, Math.min(4, gest.s0 * d / gest.d0));
    const px = (gest.m0.x - gest.t0x) / gest.s0, py = (gest.m0.y - gest.t0y) / gest.s0;
    V.s = ns; V.tx = m.x - ns * px; V.ty = m.y - ns * py;
    applyView();
  } else if(gest.mode === "rot" && ptrs.size === 3) rotMove();
});
function ptrEnd(e){
  if(!ptrs.has(e.pointerId)) return;
  ptrs.delete(e.pointerId);
  if(!gest) return;
  if(gest.mode === "pinch" || gest.mode === "rot" || gest.mode === "idle"){ regest(); return; }
  if(ptrs.size) return;
  const g = gest; gest = null;
  if(g.moved || g.multi || e.type === "pointercancel") return;
  const now = Date.now();
  if(now - lastTap.t < 300 && Math.hypot(g.sx - lastTap.x, g.sy - lastTap.y) < 30){ lastTap.t = 0; zoomAt(g.sx, g.sy, 2); return; }
  lastTap = {t: now, x: g.sx, y: g.sy};
  tapAt(g.sx, g.sy);
}
view.addEventListener("pointerup", ptrEnd);
view.addEventListener("pointercancel", ptrEnd);
view.addEventListener("lostpointercapture", ptrEnd);
let touchN = 0;
["touchstart", "touchend", "touchcancel"].forEach(t => document.addEventListener(t, e => {
  touchN = e.touches.length;
  if(t !== "touchstart" && !touchN) setTimeout(()=>{ if(!touchN && ptrs.size){ ptrs.clear(); gest = null; } }, 120);
}, {capture: true, passive: true}));
view.addEventListener("wheel", e => { e.preventDefault(); const p = vpos(e); zoomAt(p.x, p.y, Math.exp(-e.deltaY * 0.0015)); }, {passive: false});
// 3本指で触れたとき、iPad の「取り消す・コピー」などの3本指の操作が出にくいようにする
view.addEventListener("touchstart", e => { if(e.touches.length >= 3 && e.cancelable) e.preventDefault(); }, {passive: false});

/* ================= ボタン ================= */
$z("zSel").onchange = ()=> showDrawing($z("zSel").value, true);
function stepDrawing(k){
  if(!R) return;
  const i = R.drawings.findIndex(x => nz(x.zumen) === nz(pendingZ || dz));
  const j = Math.max(0, Math.min(R.drawings.length - 1, i + k));
  if(j !== i) showDrawing(R.drawings[j].zumen, true);
}
$z("zPrev").onclick = ()=> stepDrawing(-1);
$z("zNext").onclick = ()=> stepDrawing(1);
$z("zFit").onclick = ()=>{ fitView(); applyView(); };
$z("zRot").onclick = rotBtnTap;
$z("zFixBtn").onclick = ()=> setFixing(!fixing);
$z("zAddBtn").onclick = ()=>{
  if(!listState()){ toast("先に点検データを取り込んでください"); return; }
  setAdding(!addMode);
};
/* 右（縦向きは下）の入力を隠して図面を大きく見る */
function applyInp(){
  document.body.classList.toggle("zNoInp", !!opt.noInp);
  $z("zInpBtn").textContent = opt.noInp ? "入力を表示" : "入力を隠す";
  $z("zInpBtn").classList.toggle("on", !!opt.noInp);
}
$z("zInpBtn").onclick = ()=>{
  opt.noInp = !opt.noInp; store("gj_zopt", opt); applyInp();
  layoutTop();
  setTimeout(()=>{ fitView(); applyView(); sync(); if(!opt.noInp) revealInput(); }, 60);
};
applyInp();
/* 要確認の帯：図面を出しているときは図面の上部、図面が無い・隠したときは入力欄の上（元の場所） */
const issueHome = (()=>{ const b = document.getElementById("issueBar"); return b ? {parent: b.parentNode, next: b.nextSibling} : null; })();
function placeIssueBar(){
  const b = document.getElementById("issueBar"); if(!b || !issueHome) return;
  if(document.body.classList.contains("zOn")){ if(b.parentNode !== $z("zView")) $z("zView").appendChild(b); }
  else if(b.parentNode !== issueHome.parent) issueHome.parent.insertBefore(b, issueHome.next);
}
$z("zHide").onclick = ()=>{ opt.hide = true; store("gj_zopt", opt); document.body.classList.remove("zOn"); placeIssueBar(); };
showBtn.onclick = ()=>{ opt.hide = false; store("gj_zopt", opt); document.body.classList.add("zOn"); placeIssueBar(); layoutTop(); setTimeout(()=>{ fitView(); applyView(); sync(); }, 50); };

/* 入力欄を押したとき、図面（縦向き・狭い画面では上に固定）やヘッダーの下に隠れていたら見える所までスクロール。
   iPad が自分でスクロールした後や、テンキーが出た後に直す */
document.addEventListener("focusin", e => {
  const el = e.target;
  if(!document.body.classList.contains("zOn") || document.body.classList.contains("zNoInp")) return;
  if(!el.closest || !el.closest("#view-input") || el.closest("#zCard")) return;
  setTimeout(() => {
    const wide = document.body.classList.contains("zWide");
    const top = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--zTop")) || 120;
    const minY = wide ? top + 8 : $z("zCard").getBoundingClientRect().bottom + 10;
    const r = el.getBoundingClientRect();
    if(r.top < minY) window.scrollBy({top: r.top - minY, behavior: "smooth"});
  }, 380);
});

/* ヘッダーの下に図面を固定するため、ヘッダーの高さを測る */
/* 横向き（幅が高さより大きく、ある程度の幅がある）なら図面と入力を横に並べる。
   以前は「幅1000px以上かつ横向き」のメディアクエリだったが、横向きでも並ばないことがあったため、画面の実寸で判定する */
function applyWide(){
  const w = window.innerWidth, h = window.innerHeight;
  document.body.classList.toggle("zWide", w > h && w >= 760);
}
window.addEventListener("orientationchange", () => setTimeout(() => { applyWide(); layoutTop(); }, 300));
function layoutTop(){
  applyWide();
  const hd = document.querySelector("header");
  const bar = document.getElementById("sysBar");
  const h = (hd ? hd.getBoundingClientRect().height : 90) + (bar ? bar.getBoundingClientRect().height : 0);
  document.documentElement.style.setProperty("--zTop", Math.round(h) + "px");
}
let rsT = 0, lastW = window.innerWidth;
// iPad では文字入力のキーボードやスクロールでも resize が来る。幅が変わったとき（回転）だけ全体表示に戻す
window.addEventListener("resize", ()=>{ clearTimeout(rsT); rsT = setTimeout(()=>{
  layoutTop();
  if(Math.abs(window.innerWidth - lastW) > 40){ lastW = window.innerWidth; fitView(); }
  applyView();
}, 150); });

/* ================= 点検結果の図面（PDF）をPCに渡す ================= */
/* 台帳図面に点検結果（印の色・要伐採の札・要経過観察）を描いて、A3のPDFにする。
   PDFは写真ZIPと同じく OneDrive の「街路樹診断システム／iPadから」に保存すれば、
   PCのハブ［iPadから取り込んで点検表を作成］で 01_樹木点検\出力\点検図面 に入る */
const PDF_COL = {"": ["#E07B00", ""], ok: ["#3B6D11", "rgba(59,109,17,.45)"], warn: ["#B07A00", "rgba(240,190,40,.65)"],
  ng: ["#C62828", "rgba(198,40,40,.55)"], obs: ["#6A3D9A", "rgba(106,61,154,.45)"], none: ["#555", "rgba(80,80,80,.45)"]};
const PDF_NAME = {"": "未点検", ok: "良好", warn: "維持管理", ng: "要外観診断", obs: "要経過観察", none: "空桝等"};
async function blobImage(blob){
  const u = URL.createObjectURL(blob);
  try{
    const im = new Image(); im.src = u;
    await (im.decode ? im.decode() : new Promise((ok, ng) => { im.onload = ok; im.onerror = ng; }));
    return im;
  } finally { setTimeout(() => URL.revokeObjectURL(u), 2000); }
}
function pdfStamp(withSec){
  const d = new Date(), p = n => String(n).padStart(2, "0");
  return d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + (withSec ? "_" + p(d.getHours()) + p(d.getMinutes()) + p(d.getSeconds()) : "");
}
/* 路線（key＝事務所|路線）の図面・リスト・記録・位置をまとめる。図面が無ければ null */
async function routeCtx(key){
  const Rk = (key === rKey && R) ? R : await zget("routes", key).catch(() => null);
  if(!Rk || !Rk.drawings || !Rk.drawings.length) return null;
  const st = imports[key] || null, idx = new Map();
  ((st && st.items) || []).forEach((it, i) => {
    const b = it.base != null ? it.base : splitHojo(it.no).base;
    const h = it.base != null ? (it.hojo || "") : splitHojo(it.no).hojo;
    idx.set(keyOf(it.zumen, b, h), i);
  });
  const done = recMap(records.filter(r => (r.office + "|" + r.route) === key));
  // 位置（現場で直した位置・追加した樹木を含む。allPos と同じ）
  const fx = FIX[key] || {}, seen = new Set();
  const pos = (Rk.pos || []).map(p => {
    const k = keyOf(p.kz || p.z, p.m, p.h); seen.add(k);
    const f = fx[k];
    return f ? {z: f.z, m: p.m, h: p.h, x: f.x, y: f.y, k} : Object.assign({k}, p);
  });
  Object.keys(fx).forEach(k => { if(!seen.has(k)){ const f = fx[k]; pos.push({z: f.z, m: f.m, h: f.h, x: f.x, y: f.y, k}); } });   // u（位置未確定）は PDF では区別しない
  return {key, R: Rk, st, idx, done, pos};
}
function statusIn(C, i){
  const it = C.st && C.st.items[i], r = it && C.done.get(it.no);
  if(!r) return "";
  const j = judgeOf(r.items || [], r.sp, r.lv, r.bassai, r.hangare);
  if(isNoTree(r.sp)) return "none";
  if(j.indexOf("要経過観察") > -1) return "obs";
  if(j.indexOf("外観") > -1) return "ng";
  if(j.indexOf("維持") > -1) return "warn";
  return "ok";
}
/* 1枚の図面を描く。戻り値は描いた樹木の数（画像が無ければ -1） */
async function drawResultSheet(cv, d, C){
  const blob = await zget("imgs", C.key + "|" + d.zumen).catch(() => null);
  if(!blob) return -1;
  const im = await blobImage(blob);
  const MAXS = 4200;                                  // 長辺の上限（iPadのメモリ対策）
  const k = Math.min(1, MAXS / Math.max(im.naturalWidth, im.naturalHeight));
  const W = Math.round(im.naturalWidth * k), H = Math.round(im.naturalHeight * k);
  const sx = W / (d.w || im.naturalWidth), sy = H / (d.h || im.naturalHeight);
  const u = Math.max(W, H) / 1000;                    // 描く大きさの基準（長辺の1/1000）
  const hb = Math.round(u * 26);                      // 上の見出しの帯
  cv.width = W; cv.height = H + hb;
  const g = cv.getContext("2d");
  g.fillStyle = "#fff"; g.fillRect(0, 0, cv.width, cv.height);
  g.drawImage(im, 0, hb, W, H);
  // 見出し
  const [office, route] = C.key.split("|");
  g.fillStyle = "#1c1c1a"; g.textBaseline = "middle"; g.textAlign = "left";
  g.font = "700 " + Math.round(u * 13) + "px sans-serif";
  g.fillText("樹木点検結果図　" + route + "　" + (d.label || ("図" + d.zumen)), u * 8, hb / 2);
  g.font = Math.round(u * 10) + "px sans-serif"; g.textAlign = "right";
  const dt = new Date();
  g.fillText(office + "　" + dt.getFullYear() + "/" + (dt.getMonth() + 1) + "/" + dt.getDate() + " 現在", W - u * 8, hb / 2);
  g.strokeStyle = "#1c1c1a"; g.lineWidth = Math.max(1, u * 0.6);
  g.beginPath(); g.moveTo(0, hb - g.lineWidth / 2); g.lineTo(W, hb - g.lineWidth / 2); g.stroke();
  // 印
  const st = C.st, done = C.done;
  const cnt = {"": 0, ok: 0, warn: 0, ng: 0, obs: 0, none: 0, cut: 0};
  const r0 = u * 4.2, seen = new Map(), cuts = [], tags = [], marks = [];
  C.pos.filter(p => nz(p.z) === nz(d.zumen)).forEach(p => {
    const i = C.idx.get(p.k);
    if(i == null || !st) return;
    const s = statusIn(C, i), it = st.items[i], rec = done.get(it.no);
    cnt[s]++;
    const key = Math.round(p.x) + "," + Math.round(p.y), n = seen.get(key) || 0; seen.set(key, n + 1);
    const x = p.x * sx + n * r0 * 1.6, y = p.y * sy + hb;
    const [col, fill] = PDF_COL[s] || PDF_COL[""];
    g.beginPath(); g.arc(x, y, r0, 0, Math.PI * 2);
    if(fill){ g.fillStyle = fill; g.fill(); }
    g.lineWidth = u * 1.1; g.strokeStyle = col; g.stroke();
    marks.push({x, y, r: r0});
    // 番号：点検した木はすべて（良好＝緑も。2026-11-14 ユーザー指示）。良好以外の札を先に、印の近くに置く
    if(s || p.g) tags.push({x, y, t: labelOf(it, rec, false), col, self: marks.length - 1, pri: s && s !== "ok" ? 1 : 0});
    if(rec && rec.bassai){ cnt.cut++; cuts.push({x, y}); }
  });
  // 番号（未点検以外）：白い縁取りで図面の線と区別する
  // 重ならない所に置く（gj-v67）。要伐採の札（印の左上）は先に場所を取っておく
  g.textAlign = "left"; g.textBaseline = "top"; g.lineJoin = "round";
  const tfs = Math.round(u * 6.5);
  g.font = "700 " + Math.round(u * 8.5) + "px sans-serif";
  const cutW = g.measureText("要伐採").width + u * 6, cutH = Math.round(u * 8.5) + u * 4, cutL = u * 16;
  const cutBoxes = cuts.map(c => { const bx = c.x - r0 * 0.72 - cutL, by = c.y - r0 * 0.72 - cutL; return {x1: bx - cutW, y1: by - cutH, x2: bx, y2: by}; });
  g.font = "700 " + tfs + "px sans-serif";
  tags.forEach(t => { t.r = r0; t.w = g.measureText(t.t).width + u * 1.5; t.h = tfs * 1.12; });
  layoutTags(tags, marks, u * 0.8, cutBoxes);
  tags.forEach(t => {
    if(!t.lead) return;
    const L = leadLine(t);
    g.lineCap = "round";
    g.strokeStyle = "#fff"; g.lineWidth = u * 1.6; g.beginPath(); g.moveTo(L.x1, L.y1); g.lineTo(L.x2, L.y2); g.stroke();
    g.strokeStyle = t.col; g.lineWidth = u * 0.6; g.beginPath(); g.moveTo(L.x1, L.y1); g.lineTo(L.x2, L.y2); g.stroke();
  });
  tags.forEach(t => {
    const tx = t.lx + u * 0.75, ty = t.ly + tfs * 0.06;
    g.lineWidth = u * 2; g.strokeStyle = "#fff"; g.strokeText(t.t, tx, ty);
    g.fillStyle = t.col; g.fillText(t.t, tx, ty);
  });
  // 要伐採：左上に赤い札、引き出し線の矢印で印を指す
  const L = u * 16, fs = Math.round(u * 8.5);
  g.font = "700 " + fs + "px sans-serif"; g.textBaseline = "middle"; g.textAlign = "center";
  cuts.forEach(c => {
    const tx = c.x - r0 * 0.72, ty = c.y - r0 * 0.72, bx = tx - L, by = ty - L;
    g.lineCap = "round";
    g.strokeStyle = "#fff"; g.lineWidth = u * 2.8; g.beginPath(); g.moveTo(bx, by); g.lineTo(tx - u * 3, ty - u * 3); g.stroke();
    g.strokeStyle = "#C62828"; g.lineWidth = u * 1.3; g.beginPath(); g.moveTo(bx, by); g.lineTo(tx - u * 3, ty - u * 3); g.stroke();
    g.fillStyle = "#C62828"; g.strokeStyle = "#fff"; g.lineWidth = u * 0.5;
    g.beginPath(); g.moveTo(tx, ty); g.lineTo(tx - u * 6.5, ty - u * 2); g.lineTo(tx - u * 2, ty - u * 6.5); g.closePath(); g.fill(); g.stroke();
    const tw = g.measureText("要伐採").width + u * 6, th = fs + u * 4;
    g.fillStyle = "#C62828"; g.fillRect(bx - tw, by - th, tw, th);
    g.strokeStyle = "#fff"; g.lineWidth = u * 0.8; g.strokeRect(bx - tw, by - th, tw, th);
    g.fillStyle = "#fff"; g.fillText("要伐採", bx - tw / 2, by - th / 2);
  });
  // 凡例（左下）
  const items = ["", "ok", "warn", "ng", "obs", "none"].filter(s => s === "" || s === "ok" || cnt[s]);
  const lf = Math.round(u * 8), lh = lf * 1.6, pad = u * 5;
  g.font = lf + "px sans-serif"; g.textAlign = "left";
  const rows = items.map(s => PDF_NAME[s] + "　" + cnt[s] + "本");
  if(cnt.cut) rows.push("要伐採　" + cnt.cut + "本");
  const bw = Math.max(...rows.map(t => g.measureText(t).width)) + lf * 2.2 + pad * 2, bh = rows.length * lh + pad * 2;
  const lx = u * 6, ly = cv.height - bh - u * 6;
  g.fillStyle = "rgba(255,255,255,.92)"; g.fillRect(lx, ly, bw, bh);
  g.strokeStyle = "#555"; g.lineWidth = u * 0.5; g.strokeRect(lx, ly, bw, bh);
  rows.forEach((t, j) => {
    const cy = ly + pad + lh * (j + 0.5);
    if(j < items.length){
      const [col, fill] = PDF_COL[items[j]];
      g.beginPath(); g.arc(lx + pad + lf * 0.6, cy, lf * 0.45, 0, Math.PI * 2);
      if(fill){ g.fillStyle = fill; g.fill(); }
      g.lineWidth = u * 1; g.strokeStyle = col; g.stroke();
    } else {
      g.fillStyle = "#C62828"; g.fillRect(lx + pad, cy - lf * 0.45, lf * 1.2, lf * 0.9);
    }
    g.fillStyle = "#1c1c1a"; g.fillText(t, lx + pad + lf * 1.6, cy);
  });
  return Object.values(cnt).reduce((a, b) => a + b, 0) - cnt.cut;
}
function canvasJpeg(cv, q){
  return new Promise((ok, ng) => cv.toBlob(b => b ? ok(b) : ng(new Error("画像を作れませんでした（メモリ不足の可能性）")), "image/jpeg", q));
}
/* JPEG画像を1枚ずつ貼ったA3のPDFを組み立てる（事前調査アプリと同じ） */
function buildPdf(pages){
  const enc = new TextEncoder(), parts = [], offs = [];
  let size = 0;
  const put = x => { const u8 = typeof x === "string" ? enc.encode(x) : x; parts.push(u8); size += u8.length; };
  const obj = (n, body) => { offs[n] = size; put(n + " 0 obj\n"); body(); put("\nendobj\n"); };
  put("%PDF-1.4\n%\xE2\xE3\xCF\xD3\n");
  const nPages = pages.length, kids = [];
  for(let i = 0; i < nPages; i++) kids.push((3 + i * 3) + " 0 R");
  obj(1, () => put("<< /Type /Catalog /Pages 2 0 R >>"));
  obj(2, () => put("<< /Type /Pages /Kids [" + kids.join(" ") + "] /Count " + nPages + " >>"));
  pages.forEach((pg, i) => {
    const pn = 3 + i * 3, cn = pn + 1, iname = pn + 2;
    const land = pg.w >= pg.h, pw = land ? 1190.55 : 841.89, ph = land ? 841.89 : 1190.55;
    const sc = Math.min(pw / pg.w, ph / pg.h), dw = pg.w * sc, dh = pg.h * sc, dx = (pw - dw) / 2, dy = (ph - dh) / 2;
    obj(pn, () => put("<< /Type /Page /Parent 2 0 R /MediaBox [0 0 " + pw.toFixed(2) + " " + ph.toFixed(2) + "] " +
                      "/Resources << /XObject << /Im" + i + " " + iname + " 0 R >> >> /Contents " + cn + " 0 R >>"));
    const cs = "q " + dw.toFixed(2) + " 0 0 " + dh.toFixed(2) + " " + dx.toFixed(2) + " " + dy.toFixed(2) + " cm /Im" + i + " Do Q";
    obj(cn, () => put("<< /Length " + cs.length + " >>\nstream\n" + cs + "\nendstream"));
    obj(iname, () => {
      put("<< /Type /XObject /Subtype /Image /Width " + pg.w + " /Height " + pg.h +
          " /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length " + pg.jpg.length + " >>\nstream\n");
      put(pg.jpg); put("\nendstream");
    });
  });
  const nObj = 3 + nPages * 3, xref = size;
  let x = "xref\n0 " + nObj + "\n0000000000 65535 f \n";
  for(let n = 1; n < nObj; n++) x += String(offs[n]).padStart(10, "0") + " 00000 n \n";
  put(x + "trailer\n<< /Size " + nObj + " /Root 1 0 R >>\nstartxref\n" + xref + "\n%%EOF\n");
  return new Blob(parts, {type: "application/pdf"});
}
/* 保存の画面（iPadの共有は、ボタンを押した直後でないと開けないので、作り終えてから［保存する］を押してもらう） */
const pdfDlg = document.createElement("div");
pdfDlg.id = "zPdfDlg";
pdfDlg.innerHTML = '<div id="zPdfBox"><h3>点検結果の図面（PDF）</h3><p id="zPdfMsg"></p>' +
  '<p class="note">保存先は「ファイル」→ OneDrive の <b>街路樹診断システム／iPadから</b> にすると、PCのハブで［iPadから取り込んで点検表を作成］を押したときに ' +
  '<b>01_樹木点検＼出力＼点検図面</b> に入ります。（一覧・集計の［写真ZIP］の1個目のZIPにも、この路線の図面PDFが入ります）</p>' +
  '<div style="display:flex;gap:8px;margin-top:12px"><button type="button" id="zPdfSave">保存する</button><button type="button" id="zPdfClose">閉じる</button></div></div>';
document.body.appendChild(pdfDlg);
let pdfFile = null;
/* 路線 key の図面（zumens を指定すればその図面だけ）を点検結果図のPDFにする。図面が無ければ null */
async function makeRoutePdf(key, zumens, onStep){
  const C = await routeCtx(key);
  if(!C) return null;
  const list = zumens ? C.R.drawings.filter(x => zumens.some(z => nz(z) === nz(x.zumen))) : C.R.drawings.slice();
  const cv = document.createElement("canvas"), pages = [];
  for(let i = 0; i < list.length; i++){
    if(onStep) onStep(i + 1, list.length);
    if(await drawResultSheet(cv, list[i], C) < 0) continue;
    const jb = await canvasJpeg(cv, 0.8);
    pages.push({jpg: new Uint8Array(await jb.arrayBuffer()), w: cv.width, h: cv.height});
    await new Promise(r => setTimeout(r, 0));
  }
  cv.width = cv.height = 1;       // メモリを返す
  if(!pages.length) return null;
  const [office, route] = key.split("|");
  const name = ("点検図面_" + office + "_" + route + (zumens && list.length === 1 ? "_" + (list[0].label || list[0].zumen) : "") + "_" + pdfStamp(true) + ".pdf").replace(/[\\/:*?"<>|]/g, "");
  return new File([buildPdf(pages)], name, {type: "application/pdf"});
}
async function exportResultPdf(){
  if(!R || !R.drawings.length){ toast("この路線の図面がありません"); return; }
  const all = R.drawings.length > 1 && confirm("この路線の図面 " + R.drawings.length + "枚をすべてPDFにしますか？\n［キャンセル］で表示中の図面だけにします");
  const list = all ? R.drawings.slice() : R.drawings.filter(x => nz(x.zumen) === nz(dz));
  if(!list.length){ toast("表示中の図面がありません"); return; }
  const btn = $z("zPdfBtn"); btn.disabled = true;
  try{
    const f = await makeRoutePdf(rKey, all ? null : list.map(x => x.zumen), (i, n) => { btn.textContent = "PDF " + i + "/" + n; });
    if(!f){ toast("図面の画像がありません。点検データを取り込み直してください"); return; }
    pdfFile = f;
    $z("zPdfMsg").innerHTML = "<b>" + esc(f.name) + "</b><br>" + list.length + "枚（約" + Math.max(1, Math.round(f.size / 1048576)) + "MB）を作りました。［保存する］を押してください。";
    pdfDlg.classList.add("show");
  }catch(err){ alert("図面のPDFを作れませんでした\n" + err.message); }
  finally{ btn.disabled = false; btn.textContent = "PDF"; }
}
$z("zPdfSave").onclick = async ()=>{
  const f = pdfFile; if(!f) return;
  if(navigator.canShare && navigator.canShare({files: [f]})){
    try{ await navigator.share({files: [f]}); }
    catch(e){ if(e.name === "AbortError") return; pdfDownload(f); }
  } else pdfDownload(f);
  pdfDlg.classList.remove("show"); pdfFile = null;
  toast("図面のPDFを保存しました");
};
$z("zPdfClose").onclick = ()=>{ pdfDlg.classList.remove("show"); pdfFile = null; };
function pdfDownload(f){
  const a = document.createElement("a");
  a.href = URL.createObjectURL(f); a.download = f.name;
  document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 3000);
}
$z("zPdfBtn").onclick = exportResultPdf;

/* ================= 取込 ================= */
$z("zImpBtn").onclick = ()=> $z("zImpFile").click();
$z("zImpFile").addEventListener("change", async e => {
  const f = e.target.files[0]; e.target.value = "";
  if(!f) return;
  try{ await importPack(f); }catch(err){ alert("取り込めませんでした\n" + err.message); }
});
async function importPack(f){
  toast("読み込んでいます…");
  const data = JSON.parse(await f.text());
  if(data.type !== "gairoju-tenken-pack") throw new Error("樹木点検アプリ用の点検データではありません");
  const proj = (window.SysProject && SysProject.current()) || null;
  const office = (proj && proj.office) || data.office || $("office").value.trim();
  if(!office) throw new Error("点検事務所が分かりません。基本設定で点検事務所を入れてから取り込んでください");
  const n = data.routes.reduce((a, r) => a + r.items.length, 0);
  const nd = data.routes.reduce((a, r) => a + r.drawings.length, 0);
  const had = data.routes.filter(r => imports[office + "|" + r.name]).map(r => r.name);
  if(!confirm(data.name + "\n" + data.routes.length + "路線・" + n + "本の点検リストと、台帳図面 " + nd + "枚を取り込みます。" +
              (had.length ? "\n\n次の路線は点検リストを入れ替えます（保存済みの点検結果は消えません）：\n" + had.join("\n") : ""))) return;
  for(const r of data.routes){
    const key = office + "|" + r.name;
    // 点検リスト（Excel/CSVのリスト取込と同じ形にする）
    const items = r.items.map(o => {
      const base = String(o.masu || "").trim(), hojo = String(o.hojo || "").trim();
      return {no: hojo && !base.endsWith("-" + hojo) ? base + "-" + hojo : base, base, hojo,
              sp: o.sp || "", zumen: o.zumen || "", city: o.city || "", town: o.town || "",
              bikou: o.bikou || "", girth: o.girth || "", jg: o.jg || ""};
    });
    // 現場で追加した樹木は、取り込み直しても残す（リストに同じ番号が入っていれば、そちらを使う）
    const adds = ADD[key] || {};
    Object.keys(adds).forEach(k => {
      const a = adds[k], it0 = a.item;
      if(items.some(x => keyOf(x.zumen, x.base, x.hojo) === k)){ delete adds[k]; return; }
      const j = items.findIndex(x => keyOf(x.zumen, x.base, x.hojo) === a.after);
      const it = {no: "", base: it0.base, hojo: it0.hojo, sp: it0.sp, zumen: it0.zumen, city: it0.city, town: it0.town,
                  bikou: it0.bikou || "現場で追加", girth: "", added: true};
      if(j >= 0) items.splice(j + 1, 0, it); else items.push(it);
    });
    store("gj_zadd", ADD);
    // 図面で削除した台帳の樹木は、取り込み直しても外したまま（gj-v64）
    const dels = DEL[key] || {};
    for(let j = items.length - 1; j >= 0; j--){ if(dels[keyOf(items[j].zumen, items[j].base, items[j].hojo)]) items.splice(j, 1); }
    const zk = detectZumenKey(items);
    const cnt = {};
    items.forEach(it => { const b = it.base || it.no; cnt[b] = (cnt[b] || 0) + 1; });
    const addBase = new Set(items.filter(x => x.added).map(x => x.base));
    items.forEach(it => { it.no = composeNo(it.zumen, it.base, it.hojo, zk); it.solo = !it.added && !addBase.has(it.base) && !it.hojo && cnt[it.base || it.no] === 1; });
    imports[key] = {items, idx: 0, zumenKey: zk};
    modes[key] = "list";
    // 図面
    for(const d of r.drawings){
      const blob = await (await fetch(d.img)).blob();
      await zput("imgs", key + "|" + d.zumen, blob);
    }
    await zput("routes", key, {name: data.name, created: data.created, ver: ZVER,
      drawings: r.drawings.map(d => ({zumen: d.zumen, label: d.label, w: d.w, h: d.h})), pos: r.pos});
    if(recents.route.indexOf(r.name) < 0) recents.route.push(r.name);
  }
  store("gj_imports", imports); store("gj_modes", modes); store("gj_recents", recents);
  // 今の路線が取り込んだ中に無ければ、最初の路線にする
  const names = data.routes.map(r => r.name);
  $("office").value = office;
  if(names.indexOf($("route").value.trim()) < 0) $("route").value = names[0];
  routeChanged();
  toast(data.routes.length + "路線・" + n + "本を取り込みました。図面の樹木をタップして入力できます");
}

/* ================= 既存の処理につなぐ ================= */
const _show = window.showListItem;
window.showListItem = function(i, noGuard){ _show(i, noGuard); if(fixing) setFixing(false); sync(); };
const _edit = window.startEdit;
window.startEdit = function(id, quiet, lock){
  _edit(id, quiet, lock);      // lock＝見るだけで開く（gj-v83）
  const r = (typeof records !== "undefined") ? records.find(x => x.id === id) : null, st = listState();
  if(r && st && (r.office + "|" + r.route) === routeKey()){
    const i = st.items.findIndex(it => it.no === r.no || (r.listNo && it.no === r.listNo));
    if(i >= 0 && st.idx !== i){ st.idx = i; store("gj_imports", imports); }
  }
  if(fixing) setFixing(false);
  sync(!quiet);
};
const _save = window.saveAndMove;
window.saveAndMove = function(m){ _save(m); schedule(); };
const _route = window.routeChanged;
window.routeChanged = function(){
  _route(); loadRoute();
  // 案件ごとに最後に使った路線を覚える（案件を切り替えて戻ったときに使う）
  try{
    const p = window.SysProject && SysProject.current(), v = $("route").value.trim();
    if(p && v){ const lp = load("gj_last_p", {}); lp[p.id] = v; store("gj_last_p", lp); }
  }catch(e){}
};
const _import = window.applyImport;
window.applyImport = function(items){ _import(items); buildIndex(); schedule(); };

// 点検事務所・路線名の欄は元の routeChanged を直接呼ぶので、こちらでも変化を拾う
$("office").addEventListener("change", ()=> loadRoute());
$("route").addEventListener("change", ()=> loadRoute());

window.SysZumen = {VERSION: ZVER, reload: loadRoute, sync, routePdf: (key) => makeRoutePdf(key, null), addSaved, removeAddedNo, fixOf};
layoutTop();
loadRoute().then(()=> sync());
})();
