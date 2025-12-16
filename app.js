
const LS_PIN = "rd_pin_hash_v1";
const LS_SALT = "rd_pin_salt_v1";
const LS_STATE = "rd_state_v1";

const $ = (id) => document.getElementById(id);
const nowISO = () => new Date().toISOString();
const pad = (n)=> String(n).padStart(2,"0");
const ymdToday = ()=>{ const d=new Date(); return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`; };
const uid = ()=> Math.random().toString(16).slice(2) + "-" + Date.now().toString(16);

async function sha256(str){
  const enc = new TextEncoder().encode(str);
  const buf = await crypto.subtle.digest("SHA-256", enc);
  return Array.from(new Uint8Array(buf)).map(b=>b.toString(16).padStart(2,"0")).join("");
}

function setSubtitle(text){ $("subtitle").textContent = text; }
function toast(msg){
  const el = $("lockError");
  el.style.display = "block";
  el.textContent = msg;
  setTimeout(()=>{ el.style.display = "none"; }, 2200);
}

function loadState(){
  const raw = localStorage.getItem(LS_STATE);
  if(raw){ try{ return JSON.parse(raw); }catch{} }
  return {
    version: 1,
    createdAt: nowISO(),
    profiles: {
      A: { name: "Amiga A", diary: [], kisses: [] },
      B: { name: "Amiga B", diary: [], kisses: [] }
    }
  };
}
function saveState(){ localStorage.setItem(LS_STATE, JSON.stringify(state)); }

function ensureSalt(){
  let s = localStorage.getItem(LS_SALT);
  if(!s){ s = uid(); localStorage.setItem(LS_SALT, s); }
  return s;
}
async function setPin(pin4){
  const salt = ensureSalt();
  const h = await sha256(`${salt}:${pin4}`);
  localStorage.setItem(LS_PIN, h);
}
async function verifyPin(pin4){
  const salt = localStorage.getItem(LS_SALT);
  const hStored = localStorage.getItem(LS_PIN);
  if(!salt || !hStored) return false;
  const h = await sha256(`${salt}:${pin4}`);
  return h === hStored;
}
const hasPin = ()=> !!localStorage.getItem(LS_PIN);

function showApp(){
  $("lockCard").style.display = "none";
  $("appCard").style.display = "block";
  $("topActions").style.display = "flex";
  setSubtitle("Desbloqueado");
  renderAll();
}
function showLock(){
  $("lockCard").style.display = "block";
  $("appCard").style.display = "none";
  $("topActions").style.display = "none";
  setSubtitle("Bloqueado");
  $("pinInput").value = "";
}

function normalizeTags(tagsStr){
  return (tagsStr||"").split(",").map(t=>t.trim()).filter(Boolean).slice(0,12);
}
function escapeHtml(str){
  return String(str)
    .replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;")
    .replaceAll('"',"&quot;").replaceAll("'","&#039;");
}

function activeProfileKey(){ return $("profileSelect").value; }
function activeProfile(){ return state.profiles[activeProfileKey()]; }

function renderProfile(){
  const key = activeProfileKey();
  const prof = state.profiles[key];
  $("profileName").value = prof.name || (key==="A"?"Amiga A":"Amiga B");
  setSubtitle(`Perfil: ${prof.name || (key==="A"?"Amiga A":"Amiga B")}`);
}

function renderDiary(){
  const prof = activeProfile();
  const q = ($("dSearch").value||"").trim().toLowerCase();
  const list = $("diaryList"); list.innerHTML = "";
  const items = [...prof.diary].sort((a,b)=> (b.date||"").localeCompare(a.date||"") || (b.ts||"").localeCompare(a.ts||""));
  const filtered = q ? items.filter(it=>{
    const hay=(it.text||"").toLowerCase();
    const tags=(it.tags||[]).join(" ").toLowerCase();
    const mood=(it.mood||"").toLowerCase();
    return hay.includes(q)||tags.includes(q)||mood.includes(q);
  }) : items;

  if(filtered.length===0){
    list.innerHTML = `<div class="item"><div class="muted">No hay entradas aún.</div></div>`;
    return;
  }
  for(const it of filtered){
    const el=document.createElement("div");
    el.className="item";
    el.innerHTML = `
      <div class="item__top">
        <div>
          <div class="item__title">${it.mood ? escapeHtml(it.mood) + " • " : ""}${escapeHtml(it.date||"")}</div>
          <div class="item__meta">${new Date(it.ts).toLocaleString()}</div>
        </div>
        <div>
          <button class="iconbtn" data-action="edit" data-id="${it.id}">✏️</button>
          <button class="iconbtn" data-action="del" data-id="${it.id}">🗑️</button>
        </div>
      </div>
      <div class="item__text">${escapeHtml(it.text||"")}</div>
      <div class="item__tags">${(it.tags||[]).map(t=>`<span class="tag">#${escapeHtml(t)}</span>`).join("")}</div>
    `;
    list.appendChild(el);
  }
  list.querySelectorAll("button[data-action]").forEach(btn=>{
    btn.addEventListener("click", ()=>{
      const id=btn.getAttribute("data-id");
      const a=btn.getAttribute("data-action");
      if(a==="del") deleteDiary(id);
      if(a==="edit") editDiary(id);
    });
  });
}

function renderKisses(){
  const prof = activeProfile();
  const q = ($("kSearch").value||"").trim().toLowerCase();
  const list = $("kissList"); list.innerHTML="";
  const items = [...prof.kisses].sort((a,b)=> (b.date||"").localeCompare(a.date||"") || (b.ts||"").localeCompare(a.ts||""));
  const filtered = q ? items.filter(it=>{
    return (it.person||"").toLowerCase().includes(q) ||
           (it.note||"").toLowerCase().includes(q) ||
           (it.context||"").toLowerCase().includes(q);
  }) : items;

  if(filtered.length===0){
    list.innerHTML = `<div class="item"><div class="muted">No hay registros aún.</div></div>`;
    return;
  }
  for(const it of filtered){
    const el=document.createElement("div");
    el.className="item";
    el.innerHTML = `
      <div class="item__top">
        <div>
          <div class="item__title">${escapeHtml(it.person||"—")} • ${escapeHtml(it.date||"")}</div>
          <div class="item__meta">${it.context ? escapeHtml(it.context) : "—"}${it.note ? " • " + escapeHtml(it.note) : ""}</div>
        </div>
        <div>
          <button class="iconbtn" data-action="edit" data-id="${it.id}">✏️</button>
          <button class="iconbtn" data-action="del" data-id="${it.id}">🗑️</button>
        </div>
      </div>
    `;
    list.appendChild(el);
  }
  list.querySelectorAll("button[data-action]").forEach(btn=>{
    btn.addEventListener("click", ()=>{
      const id=btn.getAttribute("data-id");
      const a=btn.getAttribute("data-action");
      if(a==="del") deleteKiss(id);
      if(a==="edit") editKiss(id);
    });
  });
}

function renderStats(){
  const prof = activeProfile();
  $("statDiary").textContent = prof.diary.length;
  $("statKisses").textContent = prof.kisses.length;
  const lastTs = Math.max(
    ...prof.diary.map(x=>new Date(x.ts).getTime()),
    ...prof.kisses.map(x=>new Date(x.ts).getTime()),
    0
  );
  $("statLast").textContent = lastTs ? new Date(lastTs).toLocaleString() : "—";

  const counts = {};
  for(const k of prof.kisses){
    const c = (k.context||"Sin contexto").trim() || "Sin contexto";
    counts[c] = (counts[c]||0)+1;
  }
  const entries = Object.entries(counts).sort((a,b)=>b[1]-a[1]).slice(0,12);
  $("statContexts").innerHTML = entries.length
    ? entries.map(([c,n])=>`<div class="item"><div class="item__top"><div class="item__title">${escapeHtml(c)}</div><div class="item__meta">${n}</div></div></div>`).join("")
    : `<div class="item"><div class="muted">Aún no hay contextos.</div></div>`;
}

function renderAll(){ renderProfile(); renderDiary(); renderKisses(); renderStats(); }

function addDiary(){
  const date = $("dDate").value || ymdToday();
  const mood = $("dMood").value || "";
  const tags = normalizeTags($("dTags").value);
  const text = ($("dText").value||"").trim();
  if(!text){ toast("Escribe algo en el texto."); return; }
  const prof = activeProfile();
  prof.diary.push({ id: uid(), date, mood, tags, text, ts: nowISO() });
  saveState();
  $("dText").value=""; $("dTags").value=""; $("dMood").value=""; $("dDate").value=ymdToday();
  renderAll();
}
function editDiary(id){
  const prof=activeProfile();
  const it=prof.diary.find(x=>x.id===id); if(!it) return;
  const text=prompt("Editar texto:", it.text||""); if(text===null) return;
  it.text=text.trim();
  const tags=prompt("Editar tags (coma):", (it.tags||[]).join(", ")); if(tags!==null) it.tags=normalizeTags(tags);
  const mood=prompt("Editar mood:", it.mood||""); if(mood!==null) it.mood=mood.trim();
  saveState(); renderAll();
}
function deleteDiary(id){
  if(!confirm("¿Borrar esta entrada?")) return;
  const prof=activeProfile();
  prof.diary = prof.diary.filter(x=>x.id!==id);
  saveState(); renderAll();
}

function addKiss(){
  const date=$("kDate").value||ymdToday();
  const person=($("kPerson").value||"").trim();
  const context=($("kContext").value||"").trim();
  const note=($("kNote").value||"").trim();
  if(!person){ toast("Escribe un nombre o apodo."); return; }
  const prof=activeProfile();
  prof.kisses.push({ id:uid(), date, person, context, note, ts: nowISO() });
  saveState();
  $("kPerson").value=""; $("kContext").value=""; $("kNote").value=""; $("kDate").value=ymdToday();
  renderAll();
}
function editKiss(id){
  const prof=activeProfile();
  const it=prof.kisses.find(x=>x.id===id); if(!it) return;
  const person=prompt("Editar persona:", it.person||""); if(person===null) return;
  it.person=person.trim();
  const date=prompt("Editar fecha (YYYY-MM-DD):", it.date||""); if(date!==null) it.date=date.trim();
  const context=prompt("Editar contexto:", it.context||""); if(context!==null) it.context=context.trim();
  const note=prompt("Editar nota:", it.note||""); if(note!==null) it.note=note.trim();
  saveState(); renderAll();
}
function deleteKiss(id){
  if(!confirm("¿Borrar este registro?")) return;
  const prof=activeProfile();
  prof.kisses = prof.kisses.filter(x=>x.id!==id);
  saveState(); renderAll();
}

function exportJSON(){
  const blob=new Blob([JSON.stringify(state,null,2)],{type:"application/json"});
  const url=URL.createObjectURL(blob);
  const a=document.createElement("a");
  a.href=url; a.download=`red-diary-backup-${new Date().toISOString().slice(0,10)}.json`;
  document.body.appendChild(a); a.click(); a.remove();
  URL.revokeObjectURL(url);
}
function importJSON(file){
  const r=new FileReader();
  r.onload=()=>{
    try{
      const parsed=JSON.parse(r.result);
      if(!parsed || !parsed.profiles) throw new Error("Formato inválido");
      state=parsed; saveState(); renderAll(); alert("Importado ✅");
    }catch(e){ alert("No pude importar: "+e.message); }
  };
  r.readAsText(file);
}

async function changePin(){
  const a=($("pinNew").value||"").trim();
  const b=($("pinNew2").value||"").trim();
  const msg=$("pinChangeMsg"); msg.style.display="block";
  if(!/^\d{4}$/.test(a) || !/^\d{4}$/.test(b)){ msg.textContent="El PIN debe ser 4 dígitos."; return; }
  if(a!==b){ msg.textContent="Los PIN no coinciden."; return; }
  await setPin(a);
  msg.textContent="PIN cambiado ✅";
  setTimeout(()=>msg.style.display="none",1800);
  $("pinNew").value=""; $("pinNew2").value="";
}

function resetAll(){
  if(!confirm("Esto borra TODO (incluye PIN). ¿Seguro?")) return;
  localStorage.removeItem(LS_STATE);
  localStorage.removeItem(LS_PIN);
  localStorage.removeItem(LS_SALT);
  state = loadState();
  initLockUI(); showLock();
  alert("Borrado ✅");
}

function setTab(tab){
  document.querySelectorAll(".tab").forEach(b=>b.classList.toggle("active", b.dataset.tab===tab));
  document.querySelectorAll(".tabpane").forEach(p=>p.style.display="none");
  $("tab-"+tab).style.display="block";
}

function initLockUI(){
  const has=hasPin();
  $("lockTitle").textContent = has ? "Ingresar PIN" : "Crear PIN";
  $("lockHint").textContent  = has ? "PIN de 4 dígitos para abrir el diario." : "Primera vez: crea tu PIN (4 dígitos).";
  $("setPinRow").style.display = has ? "none" : "block";
  $("lockError").style.display = "none";
}

async function onEnterPin(){
  const pin=($("pinInput").value||"").trim();
  if(!/^\d{4}$/.test(pin)){ toast("PIN inválido (4 dígitos)."); return; }
  const ok = await verifyPin(pin);
  if(!ok){ toast("PIN incorrecto."); return; }
  showApp();
}
async function onSetPin(){
  const a=($("pinSet").value||"").trim();
  const b=($("pinSet2").value||"").trim();
  if(!/^\d{4}$/.test(a) || !/^\d{4}$/.test(b)){ toast("El PIN debe ser 4 dígitos."); return; }
  if(a!==b){ toast("Los PIN no coinciden."); return; }
  await setPin(a);
  initLockUI();
  $("pinInput").value=a;
  await onEnterPin();
}

/* Init */
let state = loadState();

function wire(){
  $("dDate").value=ymdToday();
  $("kDate").value=ymdToday();

  $("btnAddDiary").addEventListener("click", addDiary);
  $("btnAddKiss").addEventListener("click", addKiss);

  $("dSearch").addEventListener("input", renderDiary);
  $("kSearch").addEventListener("input", renderKisses);
  $("btnClearSearch").addEventListener("click", ()=>{ $("dSearch").value=""; renderDiary(); });
  $("btnClearKSearch").addEventListener("click", ()=>{ $("kSearch").value=""; renderKisses(); });

  $("profileSelect").addEventListener("change", renderAll);
  $("profileName").addEventListener("input", ()=>{
    const prof=activeProfile();
    prof.name = ($("profileName").value||"").trim() || (activeProfileKey()==="A"?"Amiga A":"Amiga B");
    saveState(); renderProfile();
  });

  document.querySelectorAll(".tab").forEach(btn=> btn.addEventListener("click", ()=>setTab(btn.dataset.tab)));

  $("btnExport").addEventListener("click", exportJSON);
  $("fileImport").addEventListener("change", (e)=>{ const f=e.target.files && e.target.files[0]; if(f) importJSON(f); e.target.value=""; });

  $("btnLock").addEventListener("click", showLock);

  $("btnReset").addEventListener("click", resetAll);
  $("btnChangePin").addEventListener("click", changePin);

  $("btnPin").addEventListener("click", onEnterPin);
  $("pinInput").addEventListener("keydown", (e)=>{ if(e.key==="Enter") onEnterPin(); });
  $("btnSetPin").addEventListener("click", onSetPin);

  setTab("diary");
}

wire();
initLockUI();
