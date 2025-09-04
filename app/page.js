"use client";
import { useEffect, useRef, useState } from "react";

/* ---------- text → fun-facts (ranked, concise) ---------- */
const STOP = new Set([
  "the","a","an","and","or","but","of","to","in","for","on","by","with","as","at","from","that","this","these","those",
  "be","is","are","was","were","been","being","it","its","into","their","there","which","than","then","so","such","can",
  "may","might","should","would","could","will","shall","within","between","across","over","under","about","more","most",
  "many","much","some","any","each","every","other","another","also","we","you","they","he","she","i","them","his","her"
]);
function splitSentences(text){
  return (text||"").replace(/\s+/g," ")
    .split(/(?<=[.!?])\s+/)
    .map(s=>s.trim())
    .filter(s=>s.length>12 && s.split(" ").length>=5)
    .slice(0,200);
}
function cleanSentence(s){
  s = s.replace(/\[[^\]]*\]/g,"");
  s = s.replace(/\([^)]*\)/g,"");
  s = s.replace(/\s+/g," ").trim();
  s = s.replace(/\s*[:;].*$/, ""); // keep the main clause
  const parts = s.split(", ");
  if(parts.length>1 && parts[0].length>40) s = parts[0];
  return s.trim();
}
function termColonDefinition(s){
  const m = s.match(/^([A-Z][A-Za-z0-9\- ]{2,40})\s+(is|are|means|refers to)\s+(.*)$/);
  if(m){ const term = m[1].trim(); let def = m[3].trim().replace(/^[,:;\- ]+/, ""); return `${term}: ${def}`; }
  return null;
}
function tokens(text){
  const bag = new Map();
  for(const w of (text||"").toLowerCase().match(/[a-z][a-z\-]{3,}/g)||[]){
    if(STOP.has(w)) continue; bag.set(w,(bag.get(w)||0)+1);
  }
  return [...bag.entries()].sort((a,b)=>b[1]-a[1]).map(([k])=>k);
}
function scoreSentence(s){
  let score = 0;
  if(/\b(is|are|means|refers to)\b/.test(s)) score += 3;
  if(/\b(because|therefore|thus|so that|leads to|results in)\b/.test(s)) score += 2;
  if(/\d/.test(s)) score += 1;
  const len = Math.min(s.length, 180);
  score += Math.max(0, Math.min(5, (len-60)/18));
  return score;
}
function funFactsFrom(text, target=30){
  const sents = splitSentences(text).map(cleanSentence).filter(Boolean);
  const defs = [];
  for(const s of sents){ const tc = termColonDefinition(s); if(tc) defs.push(tc); }
  const claims = sents.filter(s=>!termColonDefinition(s)).sort((a,b)=>scoreSentence(b)-scoreSentence(a));
  const kws = tokens(text).slice(0, 12);
  const kwFacts = [];
  for(let i=0;i<kws.length;i++){
    const k=kws[i]; const buddy=kws[(i+1)%kws.length]||null;
    kwFacts.push(`${capitalize(k)} appears often—expect a definition.`);
    if(buddy && buddy!==k) kwFacts.push(`${capitalize(k)} ≠ ${capitalize(buddy)} — different roles.`);
  }
  const nums = [...new Set(((text||"").match(/\b\d+(\.\d+)?\b/g)||[]))].slice(0,6)
    .map(n=>`Remember ${n} with a concrete example.`);
  const pool = [...defs, ...claims, ...kwFacts, ...nums];
  const seen=new Set(), out=[];
  for(const f of pool){ const k=f.toLowerCase(); if(!k||seen.has(k)) continue; seen.add(k); out.push(f.trim()); if(out.length>=target) break; }
  if(out.length===0) out.push("Skim once, then fly: short notes > long confusion.");
  return out;
}
function wrapLines(ctx, text, maxWidth, maxLines=3){
  const words = text.split(" "); const lines=[]; let line="";
  for(const w of words){ const t=line?line+" "+w:w; if(ctx.measureText(t).width<=maxWidth){ line=t; } else { if(line) lines.push(line); line=w; } if(lines.length===maxLines) break; }
  if(lines.length<maxLines && line) lines.push(line); if(lines.length>maxLines) lines.length=maxLines; return lines;
}
function capitalize(s){ return s ? s[0].toUpperCase()+s.slice(1) : s; }

/* ---------- local leaderboard (best per name) ---------- */
function loadRuns(){
  try{ return JSON.parse(localStorage.getItem("studyplay.runs")||"[]"); } catch { return []; }
}
function saveRuns(runs){
  try{ localStorage.setItem("studyplay.runs", JSON.stringify(runs.slice(-300))); }catch{}
}
function saveRun(entry){
  const runs = loadRuns();
  runs.push(entry);
  runs.sort((a,b)=>b.date.localeCompare(a.date)); // keep newest last is fine; store anyway
  saveRuns(runs);
  return runs;
}
function top5FromRuns(runs){
  const best = new Map();
  for(const r of runs){
    const name = (r.name||"Player").slice(0,24);
    const prev = best.get(name);
    if(!prev || r.score > prev.score) best.set(name, r);
  }
  return [...best.values()].sort((a,b)=>b.score-a.score).slice(0,5);
}
function renameInRuns(oldName, newName){
  const runs = loadRuns();
  const out = runs.map(r => r.name===oldName ? { ...r, name:newName } : r);
  saveRuns(out);
  return out;
}

/* ---------- component ---------- */
export default function Page(){
  const [text, setText] = useState(
    "Paste 6–12 solid sentences. Example: The mitochondrion is the site of ATP production via oxidative phosphorylation. ATP synthase uses a proton gradient to power chemiosmosis. Enzymes regulate metabolism; feedback inhibition prevents waste."
  );
  const [playerName, setPlayerName] = useState("Player");
  const [applyRename, setApplyRename] = useState(true);

  // settings
  const [calmMode, setCalmMode] = useState(true);
  const [sillyMode, setSillyMode] = useState(true);
  const [cloudEvery, setCloudEvery] = useState(0); // 0 = try every pipe (very close)

  // state
  const [running, setRunning] = useState(false);
  const [won, setWon] = useState(false);
  const [score, setScore] = useState(0);
  const [bars, setBars] = useState(0);
  const [cloudsRead, setCloudsRead] = useState(0);
  const [streak, setStreak] = useState(0);
  const [mult, setMult] = useState(1);
  const [summary, setSummary] = useState(null);
  const [top5, setTop5] = useState([]);

  // fun-facts
  const notesRef = useRef([]), totalCloudsRef = useRef(0), noteIdxRef = useRef(0);

  // load name & leaderboard
  useEffect(()=>{
    try{
      const n = localStorage.getItem("studyplay.name"); if(n) setPlayerName(n);
      setTop5(top5FromRuns(loadRuns()));
    }catch{}
  },[]);

  function handleSaveName(){
    try{
      const prev = localStorage.getItem("studyplay.name") || "Player";
      localStorage.setItem("studyplay.name", playerName||"Player");
      if(applyRename && (playerName||"Player") !== prev){
        const runs = renameInRuns(prev, (playerName||"Player").slice(0,24));
        setTop5(top5FromRuns(runs));
      }
    }catch{}
  }

  useEffect(()=>{
    const facts = funFactsFrom(text, 30);
    notesRef.current = facts; totalCloudsRef.current = facts.length; noteIdxRef.current = 0;
  },[text]);

  // canvas + loop
  const canvasRef = useRef(null);
  const rafRef = useRef(null);
  const runRef = useRef(false);
  const startedFlyingRef = useRef(false);

  // world
  const LOGIC_W = 980, LOGIC_H = 600;
  const bird = useRef({ x:160, y:280, vy:0 });
  const world = useRef({ pipes:[], t:0, speed:0.44, gravity:0.10, flap:-4.2, width:LOGIC_W, height:LOGIC_H });
  const lastTopRef = useRef(null);

  // clouds (tight)
  const cloudsRef = useRef([]);                    // [{id,x,y,seed,text,read,hover,need}]
  const pipesSinceCloudRef = useRef(999);
  const MAX_ACTIVE_CLOUDS = 4;
  const MIN_CLOUD_SPACING = 160;

  // flair
  const popupsRef = useRef([]), confettiRef = useRef([]);

  // mobile tap
  useEffect(()=>{
    const el = canvasRef.current; if(!el) return;
    const onTouch = (e)=>{ e.preventDefault(); if(!runRef.current) return;
      if(calmMode && !startedFlyingRef.current) startedFlyingRef.current = true;
      bird.current.vy = world.current.flap;
    };
    el.addEventListener("touchstart", onTouch, { passive:false });
    return ()=> el.removeEventListener("touchstart", onTouch);
  },[calmMode]);

  // keyboard
  useEffect(()=>{
    function onKey(e){
      if(e.code==="Space"){
        e.preventDefault();
        if(!runRef.current) return;
        if(calmMode && !startedFlyingRef.current) startedFlyingRef.current = true;
        bird.current.vy = world.current.flap;
      }
      if(e.type==="keydown" && !runRef.current && e.key==="Enter") startGame();
      if(e.type==="keydown" && (won || !running) && e.key.toLowerCase()==="r") startGame();
    }
    window.addEventListener("keydown", onKey);
    window.addEventListener("keyup", onKey);
    return ()=>{ window.removeEventListener("keydown", onKey); window.removeEventListener("keyup", onKey); };
  },[calmMode, running, won]);

  useEffect(()=>{
    if(canvasRef.current){ canvasRef.current.setAttribute("tabindex","0"); canvasRef.current.focus(); }
    step();
  },[]);

  function nextNote(){ const list = notesRef.current; if(noteIdxRef.current >= list.length) return null; return list[noteIdxRef.current++]; }

  function startGame(){
    if(canvasRef.current) canvasRef.current.focus();
    setSummary(null); setScore(0); setBars(0); setCloudsRead(0); setStreak(0); setMult(1); setWon(false);
    runRef.current = true; setRunning(true);
    world.current = { ...world.current, pipes:[], t:0 };
    bird.current = { x:160, y:280, vy:0 };
    cloudsRef.current = []; pipesSinceCloudRef.current = 999;
    popupsRef.current = []; confettiRef.current = []; lastTopRef.current = null; startedFlyingRef.current = !calmMode;
    noteIdxRef.current = 0;
    spawnPipe(40); spawnPipe(110); // quick start + tight
  }

  function endGame(victory=false){
    runRef.current = false; setRunning(false);
    cancelAnimationFrame(rafRef.current);
    setWon(victory);
    const summaryObj = { time: Math.floor(world.current.t/60), score, bars, clouds: cloudsRead, totalClouds: totalCloudsRef.current, maxStreak: streak, victory };
    setSummary(summaryObj);

    // persist run; recompute top-5
    try{
      const entry = {
        name: (playerName||"Player").slice(0,24),
        score, bars, clouds: cloudsRead, time: summaryObj.time,
        date: new Date().toISOString()
      };
      const allRuns = saveRun(entry);
      setTop5(top5FromRuns(allRuns));
    }catch{}
  }

  function spawnPipe(offsetX=40){
    const H = world.current.height;
    const gap = 360;
    const maxDelta = 140;
    let baseTop = lastTopRef.current ?? (H/2 - gap/2);
    let top = baseTop + (Math.random()*2-1)*maxDelta;
    top = Math.max(60, Math.min(H - gap - 80, top));
    lastTopRef.current = top;
    const p = { x: world.current.width + offsetX, top, gap, passed:false };
    world.current.pipes.push(p);

    // CLOUD SPAWN
    const needBars = Math.max(0, parseInt(cloudEvery)||0);  // 0 => every pipe
    const canSpawnByBars = pipesSinceCloudRef.current >= needBars;
    const hasNotes = noteIdxRef.current < totalCloudsRef.current;
    const underLimit = cloudsRef.current.length < MAX_ACTIVE_CLOUDS;
    const lastActiveX = cloudsRef.current.length ? cloudsRef.current[cloudsRef.current.length-1].x : -Infinity;
    const spacedEnough = (p.x - lastActiveX) >= MIN_CLOUD_SPACING;

    if(canSpawnByBars && hasNotes && underLimit && spacedEnough){
      spawnCloudNear(p.x, p.top, p.gap);
      pipesSinceCloudRef.current = 0;
    }
    return p;
  }

  function spawnCloudNear(x, top, gap){
    const txt = nextNote(); if(!txt) return;
    const id = Math.random().toString(36).slice(2);
    const y = top + gap/2;
    const seed = Math.floor(Math.random()*1000);
    cloudsRef.current.push({ id, x: x+80, y, seed, text: txt, read:false, hover:0, need: 35 }); // ~0.58s dwell
  }

  function addPopup(x,y,text){ popupsRef.current.push({ x, y, vx:(Math.random()-0.5)*0.6, vy:-1.4, life:40, text }); }
  function confetti(x,y,count=16){ for(let i=0;i<count;i++){ confettiRef.current.push({ x, y, vx:(Math.random()-0.5)*2.0, vy:-Math.random()*2.0-0.4, life:28+Math.random()*12 }); } }

  function step(){
    const canvas = canvasRef.current; if(!canvas){ rafRef.current = requestAnimationFrame(step); return; }
    const ctx = canvas.getContext("2d");
    const W = world.current.width, H = world.current.height;
    rafRef.current = requestAnimationFrame(step);

    if(runRef.current){
      world.current.t++;
      const spawnEvery = 130; // denser pipes
      if(world.current.t % spawnEvery === 0) spawnPipe();

      const motion = (!calmMode || startedFlyingRef.current);
      if(motion){
        bird.current.vy += world.current.gravity; bird.current.y += bird.current.vy;
        for(const p of world.current.pipes) p.x -= world.current.speed;
        for(const c of cloudsRef.current) c.x -= world.current.speed;
        for(const pp of popupsRef.current){ pp.x += pp.vx; pp.y += pp.vy; pp.vy += 0.03; pp.life--; }
        popupsRef.current = popupsRef.current.filter(pp=>pp.life>0);
        confettiRef.current = confettiRef.current
          .map(c=>({ ...c, x:c.x+c.vx, y:c.y+c.vy, vy:c.vy+0.15, life:c.life-1 }))
          .filter(c=>c.life>0);
      }

      if(motion){
        for(const p of world.current.pipes){
          if(p.x<bird.current.x+22 && p.x+60>bird.current.x-22){
            if(bird.current.y < p.top || bird.current.y > p.top + p.gap){ endGame(false); return; }
          }
          if(!p.passed && p.x+60<bird.current.x-22){
            p.passed=true; pipesSinceCloudRef.current++;
            setBars(b=>b+1);
            setStreak(prev=>{
              const s = prev+1;
              const newMult = Math.min(5, 1 + Math.floor(s/3));
              setMult(m=> (m!==newMult ? newMult : m));
              const add = 50 * newMult;
              setScore(v=>v+add);
              addPopup(bird.current.x, Math.max(40,bird.current.y-24), "BAR +"+add+"  x"+newMult);
              if(newMult>1 && sillyMode) confetti(bird.current.x, bird.current.y, 10+newMult*3);
              return s;
            });
          }
        }
        if(bird.current.y>H-22 || bird.current.y<0){ endGame(false); return; }
      }

      // cloud reading
      for(const c of cloudsRef.current){
        const near = Math.abs(bird.current.x - c.x) < 110 && Math.abs(bird.current.y - c.y) < 90;
        c.hover = Math.max(0, Math.min(c.need, c.hover + (near?1:-1)));
        if(!c.read && c.hover>=c.need){
          c.read=true;
          setCloudsRead(n=>{
            const nn = n+1; setScore(s=>s+30); addPopup(c.x, c.y-12, "FACT +30");
            if(sillyMode) confetti(c.x, c.y-10, 12);
            if(nn >= totalCloudsRef.current) endGame(true);
            return nn;
          });
        }
      }

      // cleanup
      cloudsRef.current = cloudsRef.current.filter(c=>c.x>-320 || !c.read);
      world.current.pipes = world.current.pipes.filter(p=>p.x>-140);
    }

    /* ----- draw ----- */
    const grd = ctx.createLinearGradient(0,0,0,H); grd.addColorStop(0,"#e9f5ff"); grd.addColorStop(1,"#fff0fb");
    ctx.fillStyle = grd; ctx.fillRect(0,0,W,H);
    ctx.fillStyle = "rgba(255,255,255,0.65)";
    for(let i=0;i<5;i++){ const cx=((i*220+(world.current.t*0.2))%(W+260))-130; const cy=60+(i%2)*44; ctx.beginPath(); ctx.ellipse(cx,cy,64,24,0,0,Math.PI*2); ctx.fill(); }

    for(const p of world.current.pipes){
      if(sillyMode){
        ctx.fillStyle="#facc15"; ctx.fillRect(p.x, 0, 60, p.top-40); drawDonut(ctx, p.x+30, p.top-20, 18);
        ctx.fillRect(p.x, p.top+p.gap+40, 60, H-(p.top+p.gap+40)); drawDonut(ctx, p.x+30, p.top+p.gap+20, 18);
      }else{
        ctx.fillStyle="#c4d2ff"; ctx.fillRect(p.x, 0, 60, p.top);
        ctx.fillStyle="#c4d2ff"; ctx.fillRect(p.x, p.top+p.gap, 60, H-(p.top+p.gap));
      }
    }

    ctx.fillStyle="#eaeef6"; ctx.fillRect(0,H-22,W,22);

    ctx.fillStyle="#6d28d9"; ctx.beginPath(); ctx.ellipse(bird.current.x, bird.current.y, 16, 12, 0, 0, Math.PI*2); ctx.fill();
    ctx.fillStyle="#fff"; ctx.beginPath(); ctx.arc(bird.current.x-5, bird.current.y-4, 4, 0, Math.PI*2); ctx.arc(bird.current.x+5, bird.current.y-4, 4, 0, Math.PI*2); ctx.fill();
    ctx.fillStyle="#111"; ctx.beginPath(); ctx.arc(bird.current.x-5, bird.current.y-4, 1.8, 0, Math.PI*2); ctx.arc(bird.current.x+5, bird.current.y-4, 1.8, 0, Math.PI*2); ctx.fill();
    if(sillyMode){ ctx.fillStyle="#ef4444"; ctx.beginPath(); ctx.moveTo(bird.current.x, bird.current.y-18); ctx.lineTo(bird.current.x-8, bird.current.y-6); ctx.lineTo(bird.current.x+8, bird.current.y-6); ctx.closePath(); ctx.fill(); }

    for(const c of cloudsRef.current){ drawInfoCloud(ctx, c, world.current.t); }

    for(const pp of popupsRef.current){ ctx.globalAlpha=Math.max(0,Math.min(1,pp.life/40)); ctx.fillStyle="#111"; ctx.font="bold 14px ui-sans-serif, system-ui"; ctx.fillText(pp.text, pp.x, pp.y); ctx.globalAlpha=1; }
    for(const cf of confettiRef.current){ ctx.fillStyle=["#ef4444","#10b981","#3b82f6","#f59e0b"][Math.floor(Math.random()*4)]; ctx.fillRect(cf.x, cf.y, 3, 3); }

    ctx.fillStyle="rgba(17,24,39,0.88)"; ctx.fillRect(0,0,W,66);
    ctx.fillStyle="#fff"; ctx.font="14px ui-sans-serif, system-ui";
    ctx.fillText(`Player: ${playerName||"Player"}`, 12, 20);
    ctx.fillText("Score: "+score, 170, 20);
    ctx.fillText("Bars: "+bars, 260, 20);
    ctx.fillText(`Facts: ${cloudsRead}/${totalCloudsRef.current}`, 340, 20);
    ctx.fillText("x"+mult, 450, 20);
    ctx.strokeStyle="#fff"; ctx.strokeRect(480, 10, 120, 10); ctx.fillStyle="#22c55e"; ctx.fillRect(480, 10, Math.min(120, mult*24), 10);

    if(won){
      ctx.fillStyle="rgba(0,0,0,0.55)"; ctx.fillRect(0,0,W,H);
      const msg = "YOU READ ALL FACTS! 🎉  Press R to replay";
      ctx.fillStyle="#fff"; ctx.font="bold 24px ui-sans-serif, system-ui";
      const wMsg = ctx.measureText(msg).width; ctx.fillText(msg, (W-wMsg)/2, H/2);
    }
  }

  function drawDonut(ctx, x, y, r){
    ctx.beginPath(); ctx.arc(x,y,r,0,Math.PI*2); ctx.fillStyle="#facc15"; ctx.fill();
    ctx.fillStyle="#fff"; ctx.beginPath(); ctx.arc(x,y,r*0.5,0,Math.PI*2); ctx.fill();
    ctx.fillStyle="#f472b6"; for(let i=0;i<6;i++){ ctx.fillRect(x+Math.cos(i)*r*0.6, y+Math.sin(i*1.7)*r*0.6, 3, 1.5); }
  }

  function drawInfoCloud(ctx, c, t){
    const wob = Math.sin((t + c.seed)*0.06) * 5; const x=c.x, y=c.y+wob;
    ctx.save();
    ctx.font = "16px ui-sans-serif, system-ui";
    const maxW=360; const lines = wrapLines(ctx, c.text, maxW, 3);
    const padX=14, padY=12, lineH=21;
    const textW=Math.max(...lines.map(l=>ctx.measureText(l).width),80);
    const w=Math.min(maxW, textW+padX*2); const h=lines.length*lineH+padY*2;

    ctx.shadowColor="rgba(0,0,0,0.18)"; ctx.shadowBlur=12; ctx.shadowOffsetX=0; ctx.shadowOffsetY=6;
    const gx=ctx.createLinearGradient(0,y-h/2,0,y+h/2); gx.addColorStop(0,"#ffffff"); gx.addColorStop(1,"#eef4ff");
    ctx.fillStyle=gx; ctx.strokeStyle="#d1d5db"; ctx.lineWidth=1;
    roundRect(ctx, x-w/2, y-h/2, w, h, 14); ctx.fill(); ctx.stroke();

    ctx.beginPath(); ctx.moveTo(x-w/2+18, y+h/2); ctx.lineTo(x-w/2+34, y+h/2); ctx.lineTo(x-w/2+24, y+h/2+10); ctx.closePath();
    ctx.fillStyle="#ffffff"; ctx.fill(); ctx.stroke();

    ctx.shadowBlur=0; ctx.fillStyle="#111"; ctx.font="bold 12px ui-sans-serif, system-ui"; ctx.fillText("FACT", x-w/2+10, y-h/2+14);
    ctx.fillStyle = "#1f2937"; ctx.font = "16px ui-sans-serif, system-ui";
    for(let i=0;i<lines.length;i++){ ctx.fillText(lines[i], x-w/2+padX, y-h/2+padY+(i+1)*lineH-4); }

    const pct=c.hover/c.need, R=Math.max(w,h)*0.52; ctx.beginPath(); ctx.strokeStyle="rgba(34,197,94,0.85)"; ctx.lineWidth=3;
    ctx.arc(x,y,R,-Math.PI/2,-Math.PI*0.5+Math.PI*2*pct); ctx.stroke();
    ctx.restore();
  }

  function roundRect(ctx,x,y,w,h,r){
    ctx.beginPath(); ctx.moveTo(x+r,y); ctx.lineTo(x+w-r,y); ctx.quadraticCurveTo(x+w,y,x+w,y+r);
    ctx.lineTo(x+w,y+h-r); ctx.quadraticCurveTo(x+w,y+h,x+w-r,y+h);
    ctx.lineTo(x+r,y+h); ctx.quadraticCurveTo(x,y+h,x,y+h-r);
    ctx.lineTo(x,y+r); ctx.quadraticCurveTo(x,y,x+r,y); ctx.closePath();
  }

  // UI wrapper
  const wrapStyle = { maxWidth:1100, margin:"28px auto", padding:"0 16px", fontFamily:"ui-sans-serif, system-ui" };

  function resetAll(){ try{ localStorage.removeItem("studyplay.runs"); setTop5([]); }catch{} }

  return (
    <div style={wrapStyle}>
      <header style={{display:"flex", alignItems:"center", gap:12, marginBottom:10}}>
        <div style={{fontSize:22, fontWeight:800}}>Belto's Stupid Game</div>
        <div style={{marginLeft:"auto", fontSize:13, color:"#555"}}>
          Score: {score} • Bars: {bars} • Facts: {cloudsRead}/{totalCloudsRef.current} • x{mult}
        </div>
      </header>

      {!running && !won && (
        <>
          <div style={{display:"grid", gridTemplateColumns:"1fr", gap:10}}>
            <div style={{display:"flex", gap:8, alignItems:"center", flexWrap:"wrap"}}>
              <input value={playerName} onChange={e=>setPlayerName(e.target.value)} placeholder="Your name"
                style={{flex:"1 1 260px", padding:"10px 12px", border:"1px solid #e5e7eb", borderRadius:12, background:"#fff"}} />
              <label style={{display:"flex", gap:6, alignItems:"center", fontSize:12}}>
                <input type="checkbox" checked={applyRename} onChange={e=>setApplyRename(e.target.checked)} />
                <span>Apply to my past scores</span>
              </label>
              <button onClick={handleSaveName}
                style={{padding:"10px 12px", border:"1px solid #111", background:"#111", color:"#fff", borderRadius:10}}>Save Name</button>
            </div>

            <textarea value={text} onChange={e=>setText(e.target.value)} placeholder="Paste 6–12 strong sentences with punctuation."
              style={{width:"100%", minHeight:140, padding:12, border:"1px solid #e5e7eb", borderRadius:14, background:"#fff", fontSize:14}} />
            <div style={{display:"flex", gap:10, flexWrap:"wrap", alignItems:"center"}}>
              <label style={{display:"flex", gap:6, alignItems:"center"}}><input type="checkbox" checked={calmMode} onChange={e=>setCalmMode(e.target.checked)} /><span>Calm Start</span></label>
              <label style={{display:"flex", gap:6, alignItems:"center"}}><input type="checkbox" checked={sillyMode} onChange={e=>setSillyMode(e.target.checked)} /><span>Silly Mode</span></label>
              <label style={{display:"flex", gap:6, alignItems:"center"}}>
                <span>Fact every</span>
                <input type="number" min={0} max={1} value={cloudEvery}
                  onChange={e=>setCloudEvery(parseInt(e.target.value||"0"))}
                  style={{width:64, padding:"8px 10px", border:"1px solid #e5e7eb", borderRadius:10, background:"#fff"}} />
                <span>bar(s)</span>
              </label>
              <button onClick={startGame}
                style={{marginLeft:"auto", padding:"12px 16px", border:"1px solid #111", background:"#111", color:"#fff", borderRadius:12, fontSize:16}}>Start (Enter)</button>
              <button onClick={resetAll}
                style={{fontSize:12, border:"1px solid #fee2e2", background:"#fff1f2", borderRadius:8, padding:"6px 8px"}}>Reset Leaderboard</button>
            </div>

            {/* Leaderboard (Top 5 best per name) */}
            <div style={{marginTop:6, padding:12, border:"1px solid #e5e7eb", borderRadius:12, background:"#fff"}}>
              <div style={{fontWeight:700, marginBottom:6}}>Top 5 Players (Best Run)</div>
              {top5.length===0 && <div style={{fontSize:13, color:"#666"}}>No scores yet. Be the first.</div>}
              {top5.map((e,i)=>(
                <div key={i} style={{display:"grid", gridTemplateColumns:"40px 1fr 100px 80px 90px", gap:10, padding:"6px 0", borderTop:"1px dashed #eee"}}>
                  <div style={{opacity:0.7}}>#{i+1}</div>
                  <div style={{fontWeight:600}}>{e.name||"Player"}</div>
                  <div>Score: {e.score}</div>
                  <div>Bars: {e.bars}</div>
                  <div>Facts: {e.clouds}</div>
                </div>
              ))}
            </div>
          </div>
        </>
      )}

      <div style={{position:"relative", marginTop:12}}>
        <canvas ref={canvasRef} width={world.current.width} height={world.current.height}
          style={{width:"100%", maxWidth:"100%", border:"2px solid #eef2f7", borderRadius:18, background:"#f7f8fc", outline:"none"}} />
      </div>

      {!running && summary && (
        <div style={{marginTop:14, padding:14, border:"1px solid #e5e7eb", borderRadius:14, background:"#fff"}}>
          <div style={{fontWeight:700, marginBottom:6}}>{summary.victory ? "Victory 🏆" : "Run Summary"}</div>
          <div>Player: {playerName||"Player"}</div>
          <div>Time: {summary.time}s</div>
          <div>Score: {summary.score}</div>
          <div>Bars: {summary.bars}</div>
          <div>Facts: {summary.clouds}/{summary.totalClouds}</div>
          <div>Max Streak: {summary.maxStreak}</div>
          <div style={{marginTop:6, fontSize:13, color:"#666"}}>Press <b>R</b> to restart.</div>
        </div>
      )}

      <div style={{marginTop:10, fontSize:13, color:"#667085"}}>
        Controls: Enter to start • Space/Tap to flap • Hover near a fact (~0.6s) to read it. Leaderboard is per-browser (local).
      </div>
    </div>
  );
}
