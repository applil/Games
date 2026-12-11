'use strict';
/* rules.js の solve(見積もりと詰み判定つきの A*)が、素の幅優先と同じ答えを出すかを確かめる。
 *
 *   node tools/check-solver.js            全パックの記録手数と照合し、速さを比べる
 *   FUZZ=20 node tools/check-solver.js    さらに、各面の駒を乱数で置き直した盤を
 *                                         1面あたり20個作り、幅優先と答え(手数・解けるか)を突き合わせる
 *
 * 見積もりが本当の手数を超えると最短を見逃し、詰み判定が生きている局面を殺すと
 * 「解けない」と言ってしまう。どちらも、ここで食い違いとして出る。
 * ルールの見積もりや詰み判定を触ったら、必ず FUZZ 付きで回すこと。
 */
const path=require('path');
const fs=require('fs');
const {RULES, solve, solveBFS}=require(path.join(__dirname,'..','warehouse','rules.js'));

const PACKS={mark:'marks', spring:'duo', summer:'water', ant:'ants', squirrel:'holes', ice:'slide', roll:'roll'};
const FUZZ=+(process.env.FUZZ||0);
const ONLY=process.argv[2];

function mulberry32(a){ return function(){ a|=0; a=a+0x6D2B79F5|0;
  let t=Math.imul(a^a>>>15,1|a); t=t+Math.imul(t^t>>>7,61|t)^t;
  return ((t^t>>>14)>>>0)/4294967296; }; }
const rng=mulberry32(12345);

/* 駒(荷物・自機・蟻・印つきの荷物)を、空いている床に置き直す。壁・置き場・水はそのまま。
   置き場の上の駒(* + など)は置き場ごと残す */
function shuffle(b){
  const rows=b.split('/').map(r=>r.split(''));
  const piece=[], spot=[];
  rows.forEach((r,y)=>r.forEach((c,x)=>{
    if(c==='$'||c==='@'||c==='&'||'123456789'.includes(c)){ piece.push(c); spot.push([y,x]); r[x]=' '; }
    else if(c===' ') spot.push([y,x]);
  }));
  for(let i=spot.length-1;i>0;i--){ const j=Math.floor(rng()*(i+1)); [spot[i],spot[j]]=[spot[j],spot[i]]; }
  piece.forEach((c,i)=>{ const [y,x]=spot[i]; rows[y][x]=c; });
  return rows.map(r=>r.join('')).join('/');
}

let bad=0;
for(const [pack, ruleName] of Object.entries(PACKS)){
  if(ONLY && ONLY!==pack) continue;
  const rule=RULES[ruleName];
  const levels=JSON.parse(fs.readFileSync(path.join(__dirname,'..','warehouse','packs',pack+'.json'),'utf8')).levels;
  let tA=0, tB=0, nA=0, nB=0, worstA=0, worstB=0, fz=0, fzOk=0, fzBad=0;
  for(const lv of levels){
    let t=Date.now(); const a=solve(rule, rule.parse(lv.b)); const da=Date.now()-t;
    t=Date.now(); const b=solveBFS(rule, rule.parse(lv.b)); const db=Date.now()-t;
    tA+=da; tB+=db; worstA=Math.max(worstA,da); worstB=Math.max(worstB,db);
    nA+=a?a.states:0; nB+=b?b.states:0;
    if(!a || a.d!==lv.p || !b || b.d!==lv.p){
      console.log(`  ❌ ${pack} ${lv.id}: 記録${lv.p} A*=${a&&a.d} 幅優先=${b&&b.d}`); bad++;
    }
    for(let k=0;k<FUZZ;k++){
      const s=shuffle(lv.b);
      let p; try{ p=rule.parse(s); }catch(e){ continue; }
      const y=solveBFS(rule, rule.parse(s), {cap:300000});
      if(y===undefined) continue;                 // 大きすぎて幅優先が答えを出せない盤は比べない
      const x=solve(rule, p);
      fz++; if(y) fzOk++;
      const dx=x?x.d:null, dy=y?y.d:null;
      if(dx!==dy){ fzBad++; bad++; console.log(`  ❌ ${pack} 乱数の盤 ${s}: A*=${dx} 幅優先=${dy}`); }
    }
  }
  console.log(`${pack}(${ruleName}) ${levels.length}面: A* 計${(tA/1000).toFixed(1)}秒 最大${(worstA/1000).toFixed(2)}秒 ${nA}局面`
    +` / 幅優先 計${(tB/1000).toFixed(1)}秒 最大${(worstB/1000).toFixed(2)}秒 ${nB}局面`
    +(FUZZ?` / 乱数の盤 ${fz}個(うち解ける${fzOk}) 食い違い${fzBad}`:''));
}
console.log(bad ? `❌ ${bad}件の食い違い` : '✅ 食い違いなし');
process.exit(bad?1:0);
