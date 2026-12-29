/* 단어 시험 출제. 화면(index.html)과 검사(tools/build-media-vocab.mjs)가 같이 쓴다. V = data.js의 단어 목록 */
const TYPES={m2w:'뜻 보고 단어',w2m:'단어 보고 뜻',syn:'비슷한 말',ant:'반대말'};
const stem=w=>w.replace(/하다$|다$/,'');
const kind=w=>/하다$/.test(w)?'하다':/다$/.test(w)?'다':w.length>2&&/적$/.test(w)?'적':'명사';
const verb=k=>k==='하다'||k==='다';
const alike=(a,b)=>kind(a)===kind(b)||verb(kind(a))&&verb(kind(b));
const shuffle=(a,r=Math.random)=>{a=[...a];for(let i=a.length;i>1;){const j=Math.floor(r()*i--);[a[i],a[j]]=[a[j],a[i]]}return a};

/* 비슷한 말 · 반대말로 이어진 단어끼리는 서로의 오답으로 쓰지 않는다(정답이 둘이 되는 것을 막음) */
const LINK=new Map(),link=(a,b)=>{for(const [x,y] of [[a,b],[b,a]])LINK.has(x)?LINK.get(x).add(y):LINK.set(x,new Set([y]))};
for(const v of V)for(const x of [...v.syn,...v.ant])link(stem(v.w),stem(x));
const near=a=>{const s=new Set([a]);for(const b of LINK.get(a)||[]){s.add(b);for(const c of LINK.get(b)||[])s.add(c)}return s};
const PAIRS=new Map(),pairs=m=>{if(!PAIRS.has(m)){const t=m.replace(/[^가-힣]/g,'');PAIRS.set(m,new Set([...t].slice(1).map((c,i)=>t[i]+c)))}return PAIRS.get(m)};
const overlap=(a,b)=>{const x=pairs(a),y=pairs(b);let n=0;for(const p of x)if(y.has(p))n++;return 2*n/(x.size+y.size||1)};
const SAME=.15;                                                 // 뜻풀이의 두 글자 조각이 이만큼 겹치면 비슷한 뜻으로 보고 오답에서 뺀다
const twin=(a,b)=>a.slice(0,2)===b.slice(0,2)||a.includes(b)||b.includes(a);

const answers=(v,type)=>(type==='syn'?v.syn:v.ant).filter(x=>alike(x,v.w));
const canAsk=(v,type)=>type==='m2w'||type==='w2m'||answers(v,type).length>0;

function wrongs(v,ans,n,r){const a=stem(v.w),b=stem(ans),ban=new Set([...near(a),...near(b)]),k=kind(ans),out=[];
  for(const c of shuffle(V,r).sort((x,y)=>Math.abs(x.lv-v.lv)-Math.abs(y.lv-v.lv))){const s=stem(c.w);
    if(kind(c.w)!==k||ban.has(s)||twin(s,a)||twin(s,b)||overlap(c.m,v.m)>=SAME||out.some(o=>twin(stem(o.w),s)))continue;
    out.push(c);if(out.length===n)break}
  return out}

function makeQ(v,type,r=Math.random){let opts;
  if(type==='m2w'||type==='w2m'){const f=type==='m2w'?c=>({t:c.w,ex:c.m}):c=>({t:c.m,ex:c.w});
    opts=[{...f(v),ok:1},...wrongs(v,v.w,3,r).map(f)]}
  else{const ans=shuffle(answers(v,type),r)[0],flip=type==='syn'?'ant':'syn';
    // 반대 관계인 말을 함정으로 하나 넣는다
    const trap=shuffle(answers(v,flip),r).find(x=>kind(x)===kind(ans)&&!(LINK.get(stem(ans))||new Set).has(stem(x)));
    opts=[{t:ans,ex:`‘${v.w}’의 ${TYPES[type]}`,ok:1},...(trap?[{t:trap,ex:`이건 ‘${v.w}’의 ${TYPES[flip]}이야`}]:[]),
      ...wrongs(v,ans,trap?4:3,r).filter(c=>c.w!==trap).slice(0,trap?2:3).map(c=>({t:c.w,ex:c.m}))]}
  return {v,type,opts:shuffle(opts,r)}}

/* 아직 못 맞힌 단어를 먼저 낸다. S[번호] = 1 맞힘 · -1 틀림 */
const pick=(pool,n,S,r)=>shuffle(pool,r).sort((a,b)=>(S[a.id]===1)-(S[b.id]===1)).slice(0,n);
