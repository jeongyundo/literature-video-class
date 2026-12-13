/* 문제풀이 페이지(film1~3-test, 2-2-test) 공용 칠판. 각 index.html의 본 스크립트 뒤에서 읽는다.
   선은 그린 칸(#left 문제 · #mid 선지/해설 · #wordsP 단어)의 '내용 좌표'로 저장해서 칸을 스크롤하면 같이 움직인다.
   문항마다 따로 기억한다: 문제·단어 칸은 문항 번호, 가운데 칸은 문항+단계(선지 화면과 해설 화면이 다름).
   선은 메모리에만 있다(새로 고치면 지워짐). 페이지의 cur · step · draw()를 그대로 쓴다. */
(()=>{
const PANES=['left','mid','wordsP'],W={pen:3,hl:22},$=id=>document.getElementById(id);
document.head.insertAdjacentHTML('beforeend',`<style>
footer #bBoard{flex:none}
#bBoard[aria-pressed="true"]{background:var(--hot);border-color:var(--hot);color:var(--accent-ink)}
#board{position:fixed;z-index:40;touch-action:none;cursor:crosshair}
.boardbar{display:flex;flex-wrap:wrap;justify-content:center;align-items:center;gap:6px;padding:8px;border:1px solid var(--line);border-radius:12px;background:var(--surface)}
.boardbar button{border:1px solid var(--line);background:var(--bg);border-radius:9px;padding:7px 11px;font-size:14px;font-weight:600}
.boardbar button[aria-pressed="true"]{background:var(--ink);color:var(--bg);border-color:var(--ink)}
.boardbar .sw{display:flex;gap:6px;padding:0 4px}
.boardbar .sw button{width:30px;height:30px;padding:0;border-radius:50%;background:var(--c);border:2px solid var(--line)}
.boardbar .sw button[aria-pressed="true"]{border-color:var(--ink);outline:3px solid var(--accent);outline-offset:2px}
@media (max-width:700px){.boardbar{position:sticky;bottom:92px;z-index:41}}
</style>`);
document.querySelector('footer').insertAdjacentHTML('afterbegin','<button id="bBoard" type="button" aria-pressed="false">칠판 켜기</button>');
document.querySelector('footer').insertAdjacentHTML('beforebegin',`<div class="boardbar" id="boardBar" role="toolbar" aria-label="칠판 도구" hidden>
 <button type="button" data-tool="hand">손(스크롤·누르기)</button><button type="button" data-tool="pen">펜</button><button type="button" data-tool="hl">형광펜</button><button type="button" data-tool="eraser">지우개</button>
 <span class="sw">${[['pen','#e5484d','빨강'],['pen','#2a61d6','파랑'],['pen','#141a2d','검정'],['pen','#ffffff','흰색'],['hl','#ffe14d','노랑'],['hl','#7cf08a','연두'],['hl','#ff8fc7','분홍']]
   .map(([t,c,n])=>`<button type="button" data-col="${t}|${c}" aria-label="${n}" style="--c:${c}"></button>`).join('')}</span>
 <button type="button" id="bUndo">되돌리기</button><button type="button" id="bClear">이 화면 지우기</button><button type="button" id="bBoardOff">칠판 끄기</button></div>`);
document.body.insertAdjacentHTML('beforeend','<canvas id="board" hidden></canvas>');

const cv=$('board'),ctx=cv.getContext('2d'),bar=$('boardBar'),main=document.querySelector('main');
let on=false,tool='pen',col={pen:'#e5484d',hl:'#ffe14d'},strokes=[],hist=[],live=null,box={x:0,y:0,w:0,h:0},raf=0;
const key=p=>p==='mid'?cur+':'+step:''+cur;                       // 지금 화면에 보일 선의 열쇠
const shown=()=>strokes.filter(s=>s.k===key(s.p));
const rect=p=>$(p).getBoundingClientRect();
/* 화면 점(clientX/Y) ↔ 칸 내용 좌표 */
const toPane=(p,x,y)=>{const r=rect(p),e=$(p);return [x-r.left+e.scrollLeft,y-r.top+e.scrollTop]};
const toView=(p,x,y)=>{const r=rect(p),e=$(p);return [x+r.left-e.scrollLeft,y+r.top-e.scrollTop]};
function paneAt(x,y){let best='left',d=1e9;for(const p of PANES){const r=rect(p);if(!r.width)continue;
  const dx=Math.max(r.left-x,0,x-r.right),dy=Math.max(r.top-y,0,y-r.bottom),q=dx*dx+dy*dy;if(q<d){d=q;best=p}}return best}

/* 판은 <main>이 화면에 보이는 부분만 덮는다: 머리말 · 다음 버튼 · 도구 막대는 칠판을 켜도 누를 수 있다 */
function place(){const r=main.getBoundingClientRect(),x=Math.max(0,r.left),y=Math.max(0,r.top),w=Math.min(innerWidth,r.right)-x,h=Math.min(innerHeight,r.bottom)-y,dpr=Math.min(2,devicePixelRatio||1);
  box={x,y,w:Math.max(0,w),h:Math.max(0,h)};Object.assign(cv.style,{left:x+'px',top:y+'px',width:box.w+'px',height:box.h+'px'});
  cv.width=Math.round(box.w*dpr);cv.height=Math.round(box.h*dpr);ctx.setTransform(dpr,0,0,dpr,-x*dpr,-y*dpr);paint()}
function line(s,P){ctx.globalAlpha=s.t==='hl'?.38:1;ctx.strokeStyle=s.c;ctx.lineWidth=W[s.t];ctx.lineCap=ctx.lineJoin='round';ctx.beginPath();
  P.forEach(([x,y],j)=>j?ctx.lineTo(x,y):ctx.moveTo(x,y));if(P.length===1)ctx.lineTo(P[0][0]+.1,P[0][1]);ctx.stroke()}
function paint(){if(!on)return;ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,cv.width,cv.height);ctx.restore();
  const list=live?[...shown(),live]:shown();
  for(const s of list){const r=rect(s.p);ctx.save();ctx.beginPath();ctx.rect(r.left,r.top,r.width,r.height);ctx.clip();   // 칸 밖으로 스크롤된 선은 가린다
    line(s,s.pts.map(([x,y])=>toView(s.p,x,y)));ctx.restore()}ctx.globalAlpha=1}
const redraw=()=>{if(on){cancelAnimationFrame(raf);raf=requestAnimationFrame(paint)}};

function erase(x,y){const hit=shown().filter(s=>s.pts.some(([a,b])=>{const [vx,vy]=toView(s.p,a,b);return Math.hypot(vx-x,vy-y)<14+W[s.t]/2}));
  if(hit.length){strokes=strokes.filter(s=>!hit.includes(s));hist.push({back:hit});paint()}}
cv.addEventListener('pointerdown',e=>{if(tool==='hand')return;e.preventDefault();cv.setPointerCapture(e.pointerId);
  if(tool==='eraser'){live={eraser:1};erase(e.clientX,e.clientY);return}
  const p=paneAt(e.clientX,e.clientY);live={p,k:key(p),t:tool,c:col[tool],pts:[toPane(p,e.clientX,e.clientY)]};paint()});
cv.addEventListener('pointermove',e=>{if(!live)return;if(live.eraser){erase(e.clientX,e.clientY);return}
  const q=toPane(live.p,e.clientX,e.clientY),l=live.pts[live.pts.length-1];if(Math.hypot(q[0]-l[0],q[1]-l[1])>=1.5){live.pts.push(q);paint()}});
const end=()=>{const s=live;live=null;if(s&&!s.eraser){strokes.push(s);hist.push({add:s})}paint()};
cv.addEventListener('pointerup',end);cv.addEventListener('pointercancel',end);
/* 펜을 든 채로도 마우스 휠 · 트랙패드로 아래 칸을 스크롤한다 */
cv.addEventListener('wheel',e=>{const p=paneAt(e.clientX,e.clientY),el=$(p);
  if(el.scrollHeight>el.clientHeight)el.scrollBy(e.deltaX,e.deltaY);else scrollBy(e.deltaX,e.deltaY);e.preventDefault()},{passive:false});

function undo(){const h=hist.pop();if(!h)return;if(h.add)strokes=strokes.filter(s=>s!==h.add);else strokes=strokes.concat(h.back);paint()}
function clear(){const v=shown();if(v.length){strokes=strokes.filter(s=>!v.includes(s));hist.push({back:v});paint()}}
function sync(){$('bBoard').textContent=on?'칠판 끄기':'칠판 켜기';$('bBoard').setAttribute('aria-pressed',on);
  cv.style.pointerEvents=tool==='hand'?'none':'auto';
  bar.querySelectorAll('[data-tool]').forEach(x=>x.setAttribute('aria-pressed',x.dataset.tool===tool));
  bar.querySelectorAll('[data-col]').forEach(x=>{const [t,c]=x.dataset.col.split('|');x.hidden=t!==tool;x.setAttribute('aria-pressed',col[t]===c)})}
function toggle(){on=!on;cv.hidden=bar.hidden=!on;sync();if(on)requestAnimationFrame(place)}   // 막대가 생기면 <main>이 줄어드니 다음 그림에서 잰다
$('bBoard').onclick=$('bBoardOff').onclick=toggle;$('bUndo').onclick=undo;$('bClear').onclick=clear;
bar.querySelectorAll('[data-tool]').forEach(x=>x.onclick=()=>{tool=x.dataset.tool;sync()});
bar.querySelectorAll('[data-col]').forEach(x=>x.onclick=()=>{const [t,c]=x.dataset.col.split('|');col[t]=c;sync()});

addEventListener('scroll',e=>{if(on)e.target===document?place():redraw()},{capture:true,passive:true});   // 칸 스크롤(캡처로 받음) · 휴대폰의 페이지 스크롤
addEventListener('resize',()=>{if(on)place()});
new ResizeObserver(redraw).observe(main);PANES.forEach(p=>new ResizeObserver(redraw).observe($(p)));
if(document.fonts)document.fonts.ready.then(redraw);
const pageDraw=window.draw;window.draw=function(){pageDraw.apply(this,arguments);redraw()};   // 문항 · 단계가 바뀌면 그 화면의 선으로
sync();
})();
