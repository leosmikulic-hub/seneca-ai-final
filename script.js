/* Seneca AI – GitHub Pages front-end + backend-ready client
   Runs immediately as a static app. Production features (secure auth, real file storage,
   OpenAI analysis, emails, GHL CRM) are wired through BACKEND_URL if configured. */

const CONFIG = {
  BACKEND_URL: '', // e.g. https://your-backend.onrender.com
  GHL_WEBHOOK_URL: '', // optional direct webhook fallback if CORS allows it
  ADVISOR_EMAIL: '',
  COMPANY_NAME: 'Pleroma a. s.'
};

const steps = [
  'Základné údaje', 'Spôsob', 'Cashflow', 'Majetok', 'Riziká', 'Zmluvy', 'Ciele', 'Dokumenty', 'Výsledok'
];

const notes = [
  'Začnime základnými informáciami. Po nich si môžete vybrať manuálne vyplnenie alebo hlasový rozhovor.',
  'Vyberte spôsob, ktorý je pre vás prirodzený. Hlas je najrýchlejší, manuálne polia sú najpresnejšie.',
  'Cashflow ukáže, či má domácnosť stabilný základ, rezervu a priestor na plánovanie.',
  'Majetok hodnotíme preto, aby sme odhalili podpoistenie, koncentráciu rizika a reálnu čistú hodnotu.',
  'Riziká určujú priority. Produkt nie je cieľ. Cieľ je ochrana života, príjmu, rodiny a majetku.',
  'Zmluvy porovnávame s objektívnou potrebou klienta. Najprv potreba, potom ideálne nastavenie, až potom produkt.',
  'Ciele dávajú finančnému plánu smer. Bez cieľa sú produkty len náhodné zmluvy.',
  'Dokumenty zlepšia presnosť výstupu. Produkčne ich bezpečne uloží backend.',
  'Výsledok je finančný plán: aktuálny stav, medzery, priority, odporúčania a ďalšie kroky.'
];

const storyLines = [
  'Bohatstvo nie je cieľ. Je to nástroj, ktorý má chrániť pokoj človeka a rodiny.',
  'Rozumné rozhodnutie nezačína produktom. Začína pochopením situácie.',
  'Najskôr chráňte to, čo živí domácnosť. Potom budujte to, čo vytvára slobodu.',
  'Finančný plán má byť mapa, nie zoznam náhodných zmlúv.',
  'Pokoj nie je v tom, že máte všetko. Pokoj je v tom, že viete, čo robiť ďalej.'
];

const voiceQuestions = [
  { key:'maritalStatus', q:'Aký je váš rodinný stav a koľko máte detí? Ak máte deti, povedzte aj ich vek.' },
  { key:'incomeSummary', q:'Aký je váš čistý mesačný príjem, typ príjmu a či je tento príjem stabilný?' },
  { key:'expensesSummary', q:'Aké sú približne vaše mesačné fixné a variabilné výdavky a akú máte finančnú rezervu?' },
  { key:'debtSummary', q:'Máte hypotéku, úvery alebo leasing? Povedzte zostatok, splátku, úrok a koniec fixácie, ak ich poznáte.' },
  { key:'assetSummary', q:'Aký majetok vlastníte? Bývanie, auto, investičné nehnuteľnosti, investície alebo podnikateľský majetok.' },
  { key:'insuranceSummary', q:'Aké zmluvy už máte? Životné poistenie, poistenie domácnosti, nehnuteľnosti, auta, zodpovednosti, PZP alebo havarijné poistenie.' },
  { key:'pensionSummary', q:'Máte druhý pilier, tretí pilier alebo vlastné investície? Povedzte fondy a mesačné príspevky, ak ich poznáte.' },
  { key:'riskSummary', q:'Máte zdravotné obmedzenia, rizikové povolanie, športy alebo finančné správanie, ktoré môže zvyšovať riziko?' },
  { key:'goalsSummary', q:'Aké sú vaše hlavné finančné ciele? Bývanie, dôchodok, renta, deti, investičná nehnuteľnosť alebo predčasné splatenie hypotéky.' }
];

let state = {
  currentStep: 0,
  mode: 'manual',
  user: null,
  data: {},
  files: [],
  voiceAnswers: {},
  voiceIndex: 0,
  report: null,
  reportHtml: ''
};

const $ = sel => document.querySelector(sel);
const $$ = sel => [...document.querySelectorAll(sel)];

function n(value){ return Number(value || 0) || 0; }
function euro(value){ return `${Math.round(n(value)).toLocaleString('sk-SK')} €`; }
function pct(value){ return `${Math.round(n(value))} %`; }
function clamp(v,min=0,max=100){ return Math.max(min, Math.min(max, v)); }
function monthsBetween(dateString){
  if(!dateString) return null;
  const d = new Date(dateString); if(Number.isNaN(d.getTime())) return null;
  const now = new Date();
  return (d.getFullYear()-now.getFullYear())*12 + d.getMonth()-now.getMonth();
}
function download(filename, content, type='application/json'){
  const blob = new Blob([content], {type});
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename; document.body.appendChild(a); a.click();
  setTimeout(()=>{URL.revokeObjectURL(url); a.remove();}, 100);
}
async function sha256(text){
  const buffer = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buffer)].map(b=>b.toString(16).padStart(2,'0')).join('');
}
function storageGet(key, fallback){ try{return JSON.parse(localStorage.getItem(key)) ?? fallback;}catch{return fallback;} }
function storageSet(key, value){ localStorage.setItem(key, JSON.stringify(value)); }
function users(){ return storageGet('seneca_users', []); }
function setUsers(v){ storageSet('seneca_users', v); }
function profileKey(id){ return `seneca_profile_${id}`; }
function uid(){ return `u_${Date.now()}_${Math.random().toString(16).slice(2)}`; }
function showMessage(message, type='error'){
  const el = $('#authMessage');
  el.hidden = false; el.textContent = message; el.classList.toggle('success', type==='success');
}
function hideMessage(){ $('#authMessage').hidden = true; }

function init(){
  renderSteps();
  bindEvents();
  restoreSession();
  updateUI();
  setInterval(rotateStory, 5000);
}

function bindEvents(){
  document.addEventListener('mousemove', e=>{
    const cursor = $('#senecaCursor');
    cursor.style.left = `${e.clientX}px`; cursor.style.top = `${e.clientY}px`;
  });
  document.addEventListener('mouseover', e=>{
    $('#senecaCursor').classList.toggle('hover', !!e.target.closest('button,a,input,select,textarea,summary,.upload-area'));
  });
  document.addEventListener('mouseout', e=>{
    if(e.target.closest('button,a,input,select,textarea,summary,.upload-area')) $('#senecaCursor').classList.remove('hover');
  });
  document.addEventListener('mousemove', e=>{
    const hero = $('#senecaHead'); if(!hero) return;
    const rect = hero.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width - .5) * 14;
    const y = ((e.clientY - rect.top) / rect.height - .5) * -14;
    hero.style.transform = `rotateY(${x}deg) rotateX(${y}deg)`;
  });
  $$('[data-scroll-to]').forEach(btn=>btn.addEventListener('click',()=>document.getElementById(btn.dataset.scrollTo).scrollIntoView({behavior:'smooth'})));
  $$('.auth-tab').forEach(btn=>btn.addEventListener('click',()=>setAuthMode(btn.dataset.auth)));
  $('#registerBtn').addEventListener('click', register);
  $('#loginBtn').addEventListener('click', login);
  $('#logoutBtn').addEventListener('click', logout);
  $('#saveProgressBtn').addEventListener('click', saveProgress);
  $('#prevBtn').addEventListener('click', ()=>goStep(state.currentStep-1));
  $('#nextBtn').addEventListener('click', nextStep);
  $$('.choice-card').forEach(btn=>btn.addEventListener('click',()=>setMode(btn.dataset.mode)));
  $('#loadDemoBtn').addEventListener('click', loadDemo);
  $('#generateReportBtn').addEventListener('click', generateReport);
  $('#printReportBtn').addEventListener('click', printReport);
  $('#exportJsonBtn').addEventListener('click', exportJson);
  $('#submitBackendBtn').addEventListener('click', submitToBackend);
  $('#documentsInput').addEventListener('change', handleFiles);
  $('#startVoiceBtn').addEventListener('click', startVoiceFlow);
  $('#recordAnswerBtn').addEventListener('click', recordVoiceAnswer);
  $('#saveVoiceAnswerBtn').addEventListener('click', saveVoiceAnswer);
  $('#skipVoiceBtn').addEventListener('click', skipVoiceQuestion);
  $$('[data-store]').forEach(input=>{
    input.addEventListener('input', readFormData);
    input.addEventListener('change', readFormData);
  });
}

function setAuthMode(mode){
  $$('.auth-tab').forEach(b=>b.classList.toggle('active', b.dataset.auth===mode));
  $('#registerPanel').classList.toggle('hidden', mode!=='register');
  $('#loginPanel').classList.toggle('hidden', mode!=='login');
  hideMessage();
}
function setMode(mode){
  state.mode = mode;
  $$('.choice-card').forEach(b=>b.classList.toggle('active', b.dataset.mode===mode));
  $('#voiceBox').classList.toggle('hidden', mode!=='voice');
  saveProgress(false);
}
async function register(){
  hideMessage();
  readFormData();
  const d = state.data;
  const pass = document.querySelector('[name="password"]').value;
  const confirm = document.querySelector('[name="confirmPassword"]').value;
  if(!d.firstName || !d.lastName || !d.email || !d.phone || !d.city) return showMessage('Vyplňte meno, priezvisko, e-mail, telefón a mesto.');
  if(!pass || pass.length < 8) return showMessage('Heslo musí mať aspoň 8 znakov.');
  if(pass !== confirm) return showMessage('Heslá sa nezhodujú.');
  if(!d.gdprConsent) return showMessage('Pre pokračovanie je potrebný súhlas so spracovaním údajov.');
  const all = users();
  const duplicate = all.find(u => u.email.toLowerCase() === d.email.toLowerCase() || u.phone.replace(/\s/g,'') === d.phone.replace(/\s/g,''));
  if(duplicate) return showMessage('Tento e-mail alebo telefónne číslo sa už používa. Prosím, prihláste sa.');
  const user = { id: uid(), firstName:d.firstName, lastName:d.lastName, email:d.email, phone:d.phone, createdAt:new Date().toISOString(), passwordHash: await sha256(pass) };
  all.push(user); setUsers(all);
  state.user = {...user}; delete state.user.passwordHash;
  sessionStorage.setItem('seneca_current_user', user.id);
  saveProgress(false);
  showMessage('Účet bol vytvorený. Môžete pokračovať v analýze.', 'success');
  $('#logoutBtn').hidden = false;
}
async function login(){
  hideMessage();
  const identifier = $('#loginIdentifier').value.trim().toLowerCase();
  const pass = $('#loginPassword').value;
  const all = users();
  const hash = await sha256(pass || '');
  const user = all.find(u => (u.email.toLowerCase()===identifier || u.phone.replace(/\s/g,'')===identifier.replace(/\s/g,'')) && u.passwordHash===hash);
  if(!user) return showMessage('Prihlásenie sa nepodarilo. Skontrolujte e-mail/telefón a heslo.');
  state.user = {...user}; delete state.user.passwordHash;
  sessionStorage.setItem('seneca_current_user', user.id);
  const saved = storageGet(profileKey(user.id), null);
  if(saved){
    state.data = saved.data || {}; state.files = saved.files || []; state.voiceAnswers = saved.voiceAnswers || {}; state.report = saved.report || null; state.reportHtml = saved.reportHtml || '';
    fillForm(); renderFiles(); if(state.reportHtml){$('#reportMount').innerHTML=state.reportHtml; enableReportButtons(true);} 
  }
  showMessage('Prihlásenie úspešné. Načítali sme uložený profil.', 'success');
  $('#logoutBtn').hidden = false;
  updateUI();
}
function logout(){
  saveProgress(false); sessionStorage.removeItem('seneca_current_user'); state.user=null; $('#logoutBtn').hidden=true; showMessage('Boli ste odhlásený.', 'success');
}
function restoreSession(){
  const id = sessionStorage.getItem('seneca_current_user'); if(!id) return;
  const user = users().find(u=>u.id===id); if(!user) return;
  state.user = {...user}; delete state.user.passwordHash; $('#logoutBtn').hidden=false;
  const saved = storageGet(profileKey(id), null);
  if(saved){ state = {...state, ...saved, user:state.user}; fillForm(); renderFiles(); }
}
function readFormData(){
  $$('[data-store]').forEach(el=>{
    if(el.type === 'checkbox') state.data[el.dataset.store] = el.checked;
    else state.data[el.dataset.store] = el.value;
  });
}
function fillForm(){
  $$('[data-store]').forEach(el=>{
    const val = state.data[el.dataset.store];
    if(val === undefined) return;
    if(el.type === 'checkbox') el.checked = !!val;
    else el.value = val;
  });
}
function saveProgress(show=true){
  readFormData();
  if(state.user) storageSet(profileKey(state.user.id), {data:state.data, files:state.files, voiceAnswers:state.voiceAnswers, report:state.report, reportHtml:state.reportHtml, updatedAt:new Date().toISOString()});
  else storageSet('seneca_guest_profile', {data:state.data, files:state.files, voiceAnswers:state.voiceAnswers, report:state.report, reportHtml:state.reportHtml, updatedAt:new Date().toISOString()});
  if(show) alert('Priebeh bol uložený v tomto prehliadači. Produkčná verzia ho uloží bezpečne cez backend.');
}
function renderSteps(){
  const list = $('#stepList'); list.innerHTML = '';
  steps.forEach((label,i)=>{
    const li = document.createElement('li'); const btn = document.createElement('button'); btn.type='button'; btn.textContent = label; btn.addEventListener('click',()=>goStep(i)); li.appendChild(btn); list.appendChild(li);
  });
}
function goStep(i){
  if(i < 0 || i >= steps.length) return;
  readFormData(); state.currentStep = i; updateUI(); saveProgress(false);
}
function nextStep(){
  if(state.currentStep === 0 && !state.user){ showMessage('Najprv vytvorte účet alebo sa prihláste. Pre demo môžete pokračovať aj bez účtu, ale produkčne bude potrebný účet.'); }
  goStep(state.currentStep + 1);
}
function updateUI(){
  $$('.form-step').forEach(s=>s.classList.toggle('active', Number(s.dataset.step)===state.currentStep));
  $$('#stepList li').forEach((li,i)=>{ li.classList.toggle('active', i===state.currentStep); li.classList.toggle('done', i<state.currentStep); });
  const percent = Math.round((state.currentStep)/(steps.length-1)*100);
  $('#progressBar').style.width = `${percent}%`; $('#progressPercent').textContent = `${percent} %`;
  $('#assistantNote').textContent = notes[state.currentStep] || notes[0];
  $('#prevBtn').disabled = state.currentStep===0;
  $('#nextBtn').hidden = state.currentStep===steps.length-1;
  if(state.currentStep === 8) $('#nextBtn').hidden = true;
}
function rotateStory(){
  const el = $('#storyLine');
  const current = storyLines.indexOf(el.textContent);
  const next = storyLines[(current+1) % storyLines.length];
  el.style.opacity = 0;
  setTimeout(()=>{el.textContent = next; el.style.opacity = 1;}, 300);
}
function handleFiles(e){
  const files = [...e.target.files].map(f=>({id:uid(), name:f.name, size:f.size, type:f.type, uploadedAt:new Date().toISOString()}));
  state.files.push(...files); renderFiles(); saveProgress(false);
}
function renderFiles(){
  const list = $('#fileList'); list.innerHTML='';
  state.files.forEach(file=>{
    const li=document.createElement('li'); li.innerHTML=`<span><strong>${escapeHtml(file.name)}</strong><br><small>${Math.round(file.size/1024)} kB · ${escapeHtml(file.type||'dokument')}</small></span>`;
    const btn=document.createElement('button'); btn.type='button'; btn.className='ghost small'; btn.textContent='Odstrániť'; btn.onclick=()=>{state.files=state.files.filter(f=>f.id!==file.id); renderFiles(); saveProgress(false);};
    li.appendChild(btn); list.appendChild(li);
  });
}
function loadDemo(){
  state.data = {
    firstName:'Martin', lastName:'Novák', email:`demo${Date.now()}@seneca.ai`, phone:'0900 123 456', city:'Nitra', age:'36', gdprConsent:true,
    hasAdvisor:'sometimes', hasPlan:'partial', maritalStatus:'Ženatý/vydatá', children:'2', childrenAges:'4, 8', incomeType:'Zamestnanec', monthlyIncome:'2200', partnerIncome:'1100', fixedExpenses:'1700', variableExpenses:'600', reserve:'3500', planningBudget:'350',
    housing:'Vlastný byt/dom', propertyValue:'210000', householdValue:'28000', investmentPropertyValue:'0', hasCar:'yes', carValue:'22000', carDetails:'Škoda Octavia 2021', businessAssets:'0',
    health:'Bez vážnych ochorení, občasné problémy s chrbticou.', sports:'Lyžovanie rekreačne', jobRisk:'Nízka – kancelária', smoking:'Nefajčiar', riskBehavior:'Bez gamblingu, žiadne kreditné karty.', mainConcern:'Či by rodina zvládla hypotéku pri výpadku príjmu.',
    lifeInsurance:'Áno', lifePremium:'45', lifePriority:'Hypotéka', investmentLife:'Nie', propertyInsurance:'Áno', propertyInsuranceSum:'140000', homeInsurance:'Áno', homeInsuranceSum:'15000', carInsurance:'PZP', annualReview:'Nie',
    pillar2:'Áno', pillar2Fund:'50 % garantovaný, 50 % indexový', pillar3:'Nie', pillar3Contribution:'0', investing:'Chcem začať', monthlyInvestment:'0',
    hasMortgage:'Áno', mortgageBalance:'165000', mortgagePayment:'780', mortgageYears:'25', mortgageRate:'4.2', otherDebts:'6000', otherDebtPayments:'180',
    homeGoal:'už mám', retirementAge:'62', rentAge:'55', desiredRent:'1200', earlyMortgagePayoff:'Áno', childrenGoal:'30000', riskProfile:'Vyvážený', dropTolerance:'20–30 %', secondPropertyGoal:'Možno', goalsNotes:'Chcem zabezpečiť rodinu a začať dlhodobo investovať.'
  };
  fillForm(); saveProgress(false); alert('Ukážkové dáta boli doplnené.');
}

// Voice flow
let recognition = null;
function speechSupported(){ return 'webkitSpeechRecognition' in window || 'SpeechRecognition' in window; }
function setupRecognition(){
  if(!speechSupported()) return null;
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  const r = new SR(); r.lang='sk-SK'; r.interimResults=false; r.maxAlternatives=1; return r;
}
function startVoiceFlow(){
  if(!state.data.voiceConsent){ alert('Pre hlasový režim je potrebný súhlas so spracovaním hlasových odpovedí v prvej sekcii.'); return; }
  state.voiceIndex = 0; $('#recordAnswerBtn').disabled=false; $('#skipVoiceBtn').disabled=false; $('#saveVoiceAnswerBtn').disabled=true; showVoiceQuestion();
}
function showVoiceQuestion(){
  const item = voiceQuestions[state.voiceIndex];
  if(!item){
    $('#voiceQuestion').textContent='Hlasový rozhovor je dokončený. Môžete pokračovať na dokumenty alebo vytvoriť výstup.';
    $('#recordAnswerBtn').disabled=true; $('#skipVoiceBtn').disabled=true; $('#saveVoiceAnswerBtn').disabled=true;
    state.mode = 'voice'; return;
  }
  $('#voiceQuestion').textContent = item.q; $('#voiceTranscript').value=''; $('#saveVoiceAnswerBtn').disabled=true;
}
function recordVoiceAnswer(){
  const item = voiceQuestions[state.voiceIndex]; if(!item) return;
  if(!speechSupported()){
    alert('Tento prehliadač nepodporuje rozpoznávanie reči. Odpoveď môžete napísať ručne do poľa a uložiť.');
    $('#saveVoiceAnswerBtn').disabled=false; return;
  }
  recognition = setupRecognition();
  recognition.onstart=()=>$('#voicePulse').classList.add('active');
  recognition.onend=()=>$('#voicePulse').classList.remove('active');
  recognition.onerror=()=>{ $('#voicePulse').classList.remove('active'); alert('Rozpoznávanie reči sa nepodarilo. Skúste to znovu alebo odpoveď napíšte.'); $('#saveVoiceAnswerBtn').disabled=false; };
  recognition.onresult=(e)=>{ $('#voiceTranscript').value = e.results[0][0].transcript; $('#saveVoiceAnswerBtn').disabled=false; };
  recognition.start();
}
function saveVoiceAnswer(){
  const item = voiceQuestions[state.voiceIndex]; if(!item) return;
  const answer = $('#voiceTranscript').value.trim();
  state.voiceAnswers[item.key] = { question:item.q, answer, at:new Date().toISOString() };
  addVoiceLog(item.q, answer || '(bez odpovede)');
  applyVoiceHeuristics(item.key, answer);
  state.voiceIndex++; saveProgress(false); showVoiceQuestion();
}
function skipVoiceQuestion(){
  const item = voiceQuestions[state.voiceIndex]; if(item) addVoiceLog(item.q, 'Preskočené');
  state.voiceIndex++; showVoiceQuestion();
}
function addVoiceLog(q,a){
  const div=document.createElement('div'); div.className='voice-log-item'; div.innerHTML=`<strong>${escapeHtml(q)}</strong><br>${escapeHtml(a)}`; $('#voiceLog').appendChild(div);
}
function applyVoiceHeuristics(key, answer){
  // Voice mode is backend-ready. Front-end heuristic captures rough numbers for report.
  state.data[key] = answer;
  const nums = (answer.match(/\d+[\s\d]*(?:[,.]\d+)?/g)||[]).map(x=>Number(x.replace(/\s/g,'').replace(',','.')));
  if(key==='incomeSummary' && nums[0] && !state.data.monthlyIncome) state.data.monthlyIncome = String(nums[0]);
  if(key==='expensesSummary'){
    if(nums[0] && !state.data.fixedExpenses) state.data.fixedExpenses=String(nums[0]);
    if(nums[1] && !state.data.reserve) state.data.reserve=String(nums[1]);
  }
  if(key==='debtSummary'){
    if(nums[0] && !state.data.mortgageBalance) state.data.mortgageBalance=String(nums[0]);
    if(nums[1] && !state.data.mortgagePayment) state.data.mortgagePayment=String(nums[1]);
  }
  fillForm();
}

function analyze(){
  readFormData();
  const d = state.data;
  const income = n(d.monthlyIncome) + n(d.partnerIncome);
  const ownIncome = n(d.monthlyIncome);
  const expenses = n(d.fixedExpenses) + n(d.variableExpenses) + n(d.mortgagePayment) + n(d.otherDebtPayments);
  const reserve = n(d.reserve);
  const monthlyFree = income - expenses;
  const reserveMonths = expenses ? reserve / expenses : 0;
  const totalDebt = n(d.mortgageBalance) + n(d.otherDebts);
  const annualIncome = income * 12;
  const dti = annualIncome ? totalDebt / annualIncome : 0;
  const dsti = income ? (n(d.mortgagePayment)+n(d.otherDebtPayments))/income : 0;
  const ltv = n(d.propertyValue) ? n(d.mortgageBalance)/n(d.propertyValue) : 0;
  const children = n(d.children);
  const hasDependents = children > 0 || /ženatý|vydatá|partner/i.test(d.maritalStatus||'');
  const age = n(d.age);
  const yearsToRetirement = Math.max(0, n(d.retirementAge || 65) - (age || 35));
  const fixationMonths = monthsBetween(d.fixationEnd);

  const deathNeed = Math.max(0, n(d.mortgageBalance) + (hasDependents ? ownIncome * (children ? 36 : 18) : ownIncome * 6));
  const invalid40 = ownIncome * 12 * (hasDependents ? 4 : 3);
  const invalid70 = ownIncome * 12 * (hasDependents ? 7 : 5);
  const critical = Math.max(ownIncome * 18, hasDependents ? 30000 : 18000);
  const pnDaily = Math.max(0, Math.round((ownIncome * .55)/30));
  const tnu = Math.max(40000, ownIncome*24);
  const emergencyTarget = expenses * (n(d.incomeType)==='Podnikateľ' || /SZČO|Podnikateľ|Freelancer/i.test(d.incomeType||'') ? 6 : 4);
  const retirementGapCapital = n(d.desiredRent) ? n(d.desiredRent)*12*20 : 0;
  const suggestedMonthlyInvestment = yearsToRetirement ? Math.round(retirementGapCapital / Math.max(1, yearsToRetirement*12) / 2) : 0;

  const scores = scoreAll({d,income,expenses,reserveMonths,dti,dsti,ltv,children,monthlyFree,emergencyTarget,fixationMonths,yearsToRetirement});
  const needs = buildNeeds({d,income,expenses,reserveMonths,dti,dsti,ltv,children,monthlyFree,deathNeed,invalid40,invalid70,critical,pnDaily,tnu,emergencyTarget,fixationMonths,yearsToRetirement});
  const allocation = allocateMonthly({d, monthlyFree, emergencyGap: Math.max(0, emergencyTarget-reserve), needs});
  const clientPath = getClientPath({d, children, totalDebt, age});
  const productPossibilities = matchProducts({d, needs, yearsToRetirement});
  const scenarios = buildScenarios({d, income, expenses, reserve, reserveMonths, deathNeed, invalid70});

  return { income, ownIncome, expenses, reserve, monthlyFree, reserveMonths, totalDebt, dti, dsti, ltv, fixationMonths, yearsToRetirement, deathNeed, invalid40, invalid70, critical, pnDaily, tnu, emergencyTarget, retirementGapCapital, suggestedMonthlyInvestment, scores, needs, allocation, clientPath, productPossibilities, scenarios };
}

function scoreAll(ctx){
  const d=ctx.d;
  const stability = clamp((ctx.reserveMonths/6)*45 + (ctx.monthlyFree>0?25:0) + (ctx.dsti<.35?20:ctx.dsti<.5?10:0) + (/Zamestnanec|Pasívne/i.test(d.incomeType||'')?10:5));
  const protection = clamp((/Áno/i.test(d.lifeInsurance||'')?20:0) + (n(d.propertyInsuranceSum)>=n(d.propertyValue)*.85?18:0) + (n(d.homeInsuranceSum)>=n(d.householdValue)*.65?14:0) + (/PZP \+ havarijné/i.test(d.carInsurance||'') || n(d.carValue)<10000?12:0) + (/Áno/i.test(d.annualReview||'')?12:0) + (ctx.reserveMonths>=3?12:0) + (n(d.lifePremium)>0?12:0));
  const future = clamp((/Áno/i.test(d.pillar2||'')?18:0) + (/index|akci/i.test(d.pillar2Fund||'')?16:0) + (/Áno/i.test(d.pillar3||'')?12:0) + (n(d.monthlyInvestment)>0?22:0) + (n(d.desiredRent)>0?12:0) + (d.riskProfile?10:0) + (d.goalsNotes?10:0));
  const liquidity = clamp((ctx.reserveMonths/6)*60 + (ctx.dsti<.4?20:ctx.dsti<.55?10:0) + (ctx.monthlyFree>0?20:0));
  const riskBehavior = clamp(100 - (/gambling|stávk|krypto|trading|kredit/i.test(d.riskBehavior||'')?35:0) - (ctx.dsti>.55?25:0) - (ctx.reserveMonths<1?20:0) - (ctx.dti>8?20:0));
  const overall = Math.round(stability*.22 + protection*.25 + future*.22 + liquidity*.16 + riskBehavior*.15);
  return {overall, stability:Math.round(stability), protection:Math.round(protection), future:Math.round(future), liquidity:Math.round(liquidity), riskBehavior:Math.round(riskBehavior)};
}
function priority(level){ return level==='high'?3:level==='medium'?2:1; }
function buildNeeds(ctx){
  const d=ctx.d; const list=[];
  const add=(level,title,need,reason,ideal,next,area)=>list.push({level,title,need,reason,ideal,next,area});
  if(ctx.reserveMonths < 3) add('high','Finančná rezerva','Vytvoriť bezpečnostnú rezervu.','Rezerva je nižšia než 3 mesiace výdavkov. Pri výpadku príjmu by domácnosť musela použiť úver alebo predať investície.',`Cieľová rezerva aspoň ${euro(ctx.emergencyTarget)}.`, 'Nastaviť samostatný účet alebo konzervatívne likvidné riešenie a pravidelný mesačný príkaz.', 'Rezerva');
  if(ctx.dsti > .45) add('high','Splátkové zaťaženie','Znížiť alebo stabilizovať tlak splátok.','Splátky tvoria vysokú časť príjmu. To znižuje schopnosť tvoriť rezervu a investovať.',`Cieľ DSTI ideálne pod 35–40 %, aktuálne približne ${pct(ctx.dsti*100)}.`, 'Preveriť refinancovanie, konsolidáciu alebo zmenu rozpočtu.', 'Dlhy');
  if(n(d.mortgageBalance)>0) add('high','Ochrana hypotéky a rodiny','Kryť smrť, invaliditu a vážne choroby.','Hypotéka je dlhodobý záväzok. Najväčším rizikom nie je malý úraz, ale strata schopnosti zarábať.',`Smrť aspoň ${euro(ctx.deathNeed)}, invalidita 40 % približne ${euro(ctx.invalid40)}, invalidita 70 % približne ${euro(ctx.invalid70)}.`, 'Porovnať vhodné rizikové životné poistenie v UNIQA / Generali / Allianz podľa prijatia, výluk a ceny.', 'Ochrana');
  if(!/Áno/i.test(d.lifeInsurance||'') && (n(d.monthlyIncome)>0 || n(d.mortgageBalance)>0)) add('high','Chýbajúce životné poistenie','Nastaviť základnú ochranu príjmu.','Klient má príjem alebo záväzky, ale nemá potvrdené životné poistenie.',`Priorita: invalidita, smrť podľa záväzkov, kritické choroby ${euro(ctx.critical)}, PN cca ${euro(ctx.pnDaily)} denne.`, 'Najprv zdravotný pre-check, potom porovnanie poisťovní.', 'Ochrana');
  if(n(d.propertyValue)>0 && n(d.propertyInsuranceSum) < n(d.propertyValue)*.85) add('medium','Riziko podpoistenia nehnuteľnosti','Preveriť poistnú sumu stavby/bytu.','Poistná suma môže byť nižšia než reálna hodnota majetku.',`Poistná suma by mala približne zodpovedať obnovovacej / poistnej hodnote nehnuteľnosti.`, 'Skontrolovať poistnú sumu, indexáciu, povodeň, zodpovednosť a asistenčné služby.', 'Majetok');
  if(n(d.householdValue)>0 && n(d.homeInsuranceSum) < n(d.householdValue)*.65) add('medium','Riziko podpoistenia domácnosti','Preveriť poistnú sumu domácnosti.','Hodnota vybavenia môže byť vyššia než poistná suma v zmluve.',`Poistná suma domácnosti by mala zodpovedať reálnej hodnote vybavenia.`, 'Urobiť jednoduchý inventár domácnosti a porovnať ho so zmluvou.', 'Majetok');
  if(n(d.carValue)>15000 && !/havarijné/i.test(d.carInsurance||'')) add('medium','Auto bez havarijného krytia','Preveriť KASKO, GAP, sklá a asistenciu.','Hodnotnejšie auto alebo leasing predstavuje významné majetkové riziko.',`Pri aute za ${euro(d.carValue)} má zmysel preveriť havarijné poistenie a spoluúčasť.`, 'Porovnať PZP + KASKO podľa hodnoty auta, účelu používania a parkovania.', 'Auto');
  if(!/Áno/i.test(d.pillar2||'')) add('medium','Druhý pilier','Preveriť vstup alebo stav II. piliera.','II. pilier je dôležitá časť dôchodkovej stratégie.', 'Ak je klient vhodný podľa veku a pravidiel, preveriť vstup alebo fondy.', 'Overiť DSS, fond a pomer garantovaný/negarantovaný.', 'Dôchodok');
  if(/garant/i.test(d.pillar2Fund||'') && !/index|akci/i.test(d.pillar2Fund||'') && ctx.yearsToRetirement>15) add('medium','Príliš konzervatívny II. pilier','Preveriť fondy v II. pilieri.','Pri dlhom horizonte môže príliš konzervatívny fond znižovať rastový potenciál.', 'Pre mladšieho klienta zvyčajne dáva zmysel vyššia dynamická / indexová zložka.', 'Skontrolovať vek, horizont a nastavenie fondov.', 'Dôchodok');
  if(n(d.monthlyInvestment)<=0 && ctx.reserveMonths>=3) add('medium','Budovanie kapitálu','Nastaviť dlhodobé investovanie.','Rezerva sama o sebe nebojuje s infláciou. Dlhodobé ciele potrebujú kapitál.', `Modelovo začať aspoň s časťou voľného cashflow, napr. ${euro(Math.max(30, Math.min(ctx.monthlyFree*.25, 300)))} mesačne.`, 'Rozdeliť ciele podľa horizontu a rizikového profilu.', 'Investície');
  if(n(d.desiredRent)>0) add('low','Renta a dôchodkový gap','Modelovať budúcu rentu.','Klient má predstavu o rente, treba vypočítať potrebný kapitál.', `Pre rentu ${euro(d.desiredRent)} môže byť potrebný kapitál približne ${euro(ctx.retirementGapCapital)} podľa dĺžky výplaty.`, 'Doplniť presný vek, horizont, rizikový profil a aktuálne investície.', 'Dôchodok');
  if(/Áno/i.test(d.investmentLife||'')) add('medium','Investičné životné poistenie','Oddeliť ochranu a investovanie.','Pri životnom poistení má byť primárny účel ochrana rizík. Investovanie sa má porovnať samostatne.', 'Preveriť poplatky, poistné sumy, odkupnú hodnotu a alternatívu čistého rizikového poistenia + samostatnej investície.', 'Nerušiť starú zmluvu pred prijatím novej a kontrolou čakacích dôb.', 'Ochrana');
  if(ctx.fixationMonths !== null && ctx.fixationMonths <= 24 && ctx.fixationMonths >= 0) add('medium','Koniec fixácie hypotéky','Pripraviť sa na refixáciu/refinancovanie.','Koniec fixácie je dôležitý moment na zníženie budúcich nákladov.', `Fixácia končí približne o ${ctx.fixationMonths} mesiacov.`, 'Porovnať banky, sadzby, poplatky a možnú zmenu splátky.', 'Hypotéka');
  list.sort((a,b)=>priority(b.level)-priority(a.level));
  return list;
}
function allocateMonthly({d, monthlyFree, emergencyGap, needs}){
  const available = Math.max(0, n(d.planningBudget) || Math.min(Math.max(monthlyFree, 0), 500));
  const hasHighReserveNeed = emergencyGap > 0;
  const parts = [];
  if(!available) return {available:0, parts:[{name:'Nie je priestor', amount:0, reason:'Najprv treba stabilizovať cashflow alebo znížiť výdavky.'}]};
  const reserve = hasHighReserveNeed ? available*.45 : available*.15;
  const protection = needs.some(x=>x.area==='Ochrana') ? available*.30 : available*.15;
  const debt = needs.some(x=>x.area==='Dlhy') ? available*.15 : 0;
  const future = Math.max(0, available - reserve - protection - debt);
  parts.push({name:'Rezerva', amount:Math.round(reserve), reason:'Bez rezervy je aj dobrá investícia zraniteľná.'});
  parts.push({name:'Ochrana príjmu a rodiny', amount:Math.round(protection), reason:'Najprv chránime príjem, záväzky a závislé osoby.'});
  if(debt) parts.push({name:'Stabilizácia dlhov', amount:Math.round(debt), reason:'Vysoké splátky obmedzujú budovanie majetku.'});
  parts.push({name:'Dôchodok a kapitál', amount:Math.round(future), reason:'Dlhodobé ciele potrebujú pravidelný systém.'});
  return {available:Math.round(available), parts};
}
function getClientPath({d, children, totalDebt, age}){
  if(/SZČO|Podnikateľ|Freelancer|Konateľ/i.test(d.incomeType||'')) return 'Podnikateľ / samostatný profesionál';
  if(children>0 && totalDebt>0) return 'Ochranca rodiny s hypotékou';
  if(totalDebt>0) return 'Klient riešiaci bývanie a záväzky';
  if(age && age>50) return 'Klient pred dôchodkovou prípravou';
  if(n(d.monthlyInvestment)>0 || /invest/i.test(d.goalsNotes||'')) return 'Budovateľ kapitálu';
  return 'Začínam budovať finančný systém';
}
function matchProducts({d, needs, yearsToRetirement}){
  const out=[];
  const areas = new Set(needs.map(n=>n.area));
  if(areas.has('Rezerva')) out.push({area:'Rezerva', option:'Sporiaci účet / termínovaný vklad / depozitný fond', note:'Nízke riziko a vysoká likvidita. Nie dlhodobé ETF.'});
  if(areas.has('Ochrana')) out.push({area:'Životné poistenie', option:'Porovnať UNIQA / Generali / Allianz', note:'Výber až po ideálnych poistných sumách a zdravotnom prijatí.'});
  if(areas.has('Majetok')) out.push({area:'Majetkové poistenie', option:'Porovnať balíky bývania a zodpovednosti', note:'Dôraz na poistné sumy, indexáciu, zodpovednosť a podpoistenie.'});
  if(areas.has('Auto')) out.push({area:'Auto', option:'PZP + KASKO / GAP podľa hodnoty auta', note:'Pri drahšom aute nestačí iba PZP.'});
  if(areas.has('Dôchodok')) out.push({area:'Dôchodok', option:'II. pilier / III. pilier / vlastné investície', note: yearsToRetirement>15?'Dlhý horizont umožňuje dynamickejšiu zložku.':'Treba znižovať riziko pred dôchodkom.'});
  if(areas.has('Investície')) out.push({area:'Investície', option:'ETF / podielové fondy / realitná zložka podľa cieľa', note:'Rozhoduje horizont, rizikový profil, likvidita a poplatky.'});
  if(areas.has('Hypotéka') || areas.has('Dlhy')) out.push({area:'Hypotéka a úvery', option:'Refinancovanie / konsolidácia / splátková optimalizácia', note:'Najprv preveriť celkové splátkové zaťaženie.'});
  return out;
}
function buildScenarios({d, income, expenses, reserve, reserveMonths, deathNeed, invalid70}){
  return [
    {title:'Výpadok príjmu na 6 mesiacov', text:`Mesačné výdavky domácnosti sú približne ${euro(expenses)}. Aktuálna rezerva pokryje približne ${reserveMonths.toFixed(1)} mesiaca. Cieľom je, aby domácnosť zvládla aspoň 3–6 mesiacov bez núdzového úveru.`},
    {title:'Smrť hlavného živiteľa', text:`Ak je domácnosť závislá od príjmu klienta, orientačná potreba krytia smrti je približne ${euro(deathNeed)}. Táto suma má riešiť záväzky a čas na stabilizáciu rodiny.`},
    {title:'Invalidita / dlhodobá strata schopnosti pracovať', text:`Pri vážnej invalidite je orientačná potreba jednorazového krytia alebo kombinácie renty približne ${euro(invalid70)}. Toto riziko býva finančne vážnejšie než samotná smrť.`},
    {title:'Inflácia a peniaze na účte', text:'Peniaze na účte sú dôležité ako rezerva, ale dlhodobo strácajú kúpnu silu. Preto má zmysel oddeliť rezervu od dlhodobého kapitálu.'}
  ];
}
function generateReport(){
  const a = analyze();
  state.report = a;
  const d = state.data;
  const high = a.needs.filter(x=>x.level==='high');
  const med = a.needs.filter(x=>x.level==='medium');
  const low = a.needs.filter(x=>x.level==='low');

  const scoreCards = [
    ['Celkové skóre', a.scores.overall], ['Stabilita', a.scores.stability], ['Ochrana', a.scores.protection], ['Budúcnosť', a.scores.future], ['Likvidita', a.scores.liquidity], ['Rizikové správanie', a.scores.riskBehavior]
  ].map(([label,val])=>`<div class="score-card"><strong>${val}</strong><span>${label}</span></div>`).join('');

  const needsHtml = a.needs.map(item=>`<div class="advice-card ${item.level}"><span class="badge">${item.level==='high'?'Vysoká priorita':item.level==='medium'?'Stredná priorita':'Doplnková priorita'}</span><strong>${escapeHtml(item.title)}</strong><p><b>Potreba:</b> ${escapeHtml(item.need)}</p><p><b>Dôvod:</b> ${escapeHtml(item.reason)}</p><p><b>Ideálne nastavenie:</b> ${escapeHtml(item.ideal)}</p><p><b>Ďalší krok:</b> ${escapeHtml(item.next)}</p></div>`).join('') || '<p>Nie je identifikovaná výrazná medzera. Napriek tomu odporúčame pravidelný ročný servis.</p>';

  const allocationRows = a.allocation.parts.map(p=>`<tr><td>${escapeHtml(p.name)}</td><td>${euro(p.amount)}</td><td>${escapeHtml(p.reason)}</td></tr>`).join('');
  const productRows = a.productPossibilities.map(p=>`<tr><td>${escapeHtml(p.area)}</td><td>${escapeHtml(p.option)}</td><td>${escapeHtml(p.note)}</td></tr>`).join('');
  const scenarioHtml = a.scenarios.map(s=>`<div class="advice-card"><strong>${escapeHtml(s.title)}</strong><p>${escapeHtml(s.text)}</p></div>`).join('');

  const crm = buildCrmNote(a);
  const clientName = `${d.firstName||''} ${d.lastName||''}`.trim() || 'Klient';

  const html = `
    <article class="report" id="senecaReport">
      <h2>Finančný plán Seneca AI pre ${escapeHtml(clientName)}</h2>
      <p><strong>Metodika:</strong> Seneca AI nezačína produktom. Najprv hodnotí objektívnu potrebu klienta, potom ideálne nastavenie a až následne možné produktové riešenie.</p>

      <h3>1. Manažérske zhrnutie</h3>
      <p>Klientský profil: <strong>${escapeHtml(a.clientPath)}</strong>. Celkové Seneca skóre je <strong>${a.scores.overall}/100</strong>. Najväčšie priority: ${escapeHtml(high.slice(0,3).map(x=>x.title).join(', ') || med.slice(0,3).map(x=>x.title).join(', ') || 'ročný servis a optimalizácia')}.</p>
      <div class="score-grid">${scoreCards}</div>

      <h3>2. Finančný prehľad domácnosti</h3>
      <table class="mini-table"><tbody>
        <tr><th>Čistý mesačný príjem domácnosti</th><td>${euro(a.income)}</td></tr>
        <tr><th>Odhad mesačných výdavkov a splátok</th><td>${euro(a.expenses)}</td></tr>
        <tr><th>Voľný mesačný priestor</th><td>${euro(a.monthlyFree)}</td></tr>
        <tr><th>Finančná rezerva</th><td>${euro(a.reserve)} · približne ${a.reserveMonths.toFixed(1)} mes.</td></tr>
        <tr><th>DTI / DSTI / LTV</th><td>${a.dti.toFixed(1)}× / ${pct(a.dsti*100)} / ${pct(a.ltv*100)}</td></tr>
      </tbody></table>

      <h3>3. Objektívne potreby a medzery</h3>
      <div class="section-list">${needsHtml}</div>

      <h3>4. Ideálne poistné a finančné parametre</h3>
      <table class="mini-table"><thead><tr><th>Oblasť</th><th>Orientačné nastavenie</th><th>Dôvod</th></tr></thead><tbody>
        <tr><td>Smrť</td><td>${euro(a.deathNeed)}</td><td>Záväzky + ochrana rodiny</td></tr>
        <tr><td>Invalidita 40 %</td><td>${euro(a.invalid40)}</td><td>Strata časti schopnosti pracovať</td></tr>
        <tr><td>Invalidita 70 %</td><td>${euro(a.invalid70)}</td><td>Dlhodobé existenčné riziko</td></tr>
        <tr><td>Kritické choroby</td><td>${euro(a.critical)}</td><td>Liečba, výpadok príjmu, adaptácia</td></tr>
        <tr><td>PN denná dávka</td><td>${euro(a.pnDaily)} / deň</td><td>Výpadok príjmu pri dlhšej PN</td></tr>
        <tr><td>Trvalé následky úrazu</td><td>${euro(a.tnu)}</td><td>Doplnkové krytie vážnych úrazov</td></tr>
        <tr><td>Cieľová rezerva</td><td>${euro(a.emergencyTarget)}</td><td>3–6 mesiacov výdavkov podľa stability príjmu</td></tr>
      </tbody></table>

      <h3>5. Mesačné rozdelenie rozpočtu</h3>
      <p>Odporúčané rozdelenie berie do úvahy najprv rezervu, ochranu príjmu a až potom budovanie kapitálu.</p>
      <table class="mini-table"><thead><tr><th>Oblasť</th><th>Suma</th><th>Prečo</th></tr></thead><tbody>${allocationRows}</tbody></table>

      <h3>6. Možné produktové riešenia</h3>
      <p>Nižšie sú iba možné nástroje. Finálne riešenie musí poradca overiť podľa ceny, podmienok, výluk, prijatia a dostupnosti na trhu.</p>
      <table class="mini-table"><thead><tr><th>Oblasť</th><th>Možné riešenie</th><th>Poznámka</th></tr></thead><tbody>${productRows || '<tr><td colspan="3">Bez produktového návrhu. Najprv treba doplniť údaje.</td></tr>'}</tbody></table>

      <h3>7. Kýbliková metóda</h3>
      <p><strong>1. Bežný účet:</strong> peniaze na mesačný život. <strong>2. Rezerva:</strong> bezpečnostný vankúš na 3–6 mesiacov. <strong>3. Kapitál:</strong> dlhodobé investície na dôchodok, deti, rentu a väčšie ciele.</p>

      <h3>8. What-if simulácie</h3>
      <div class="section-list">${scenarioHtml}</div>

      <h3>9. Finančný GPS plán</h3>
      <ol>${a.needs.slice(0,5).map((x,i)=>`<li><strong>${i+1}. ${escapeHtml(x.title)}:</strong> ${escapeHtml(x.next)}</li>`).join('') || '<li>Naplánovať ročný servis a aktualizovať údaje.</li>'}</ol>

      <h3>10. Ročný servisný checklist</h3>
      <ul>
        <li>Prepočítať príjem, výdavky, rezervu a záväzky.</li>
        <li>Skontrolovať poistné sumy životného a majetkového poistenia.</li>
        <li>Skontrolovať výročia zmlúv, koniec fixácie hypotéky a možnosti refinancovania.</li>
        <li>Skontrolovať II. pilier, III. pilier a investičné portfólio.</li>
        <li>Aktualizovať ciele pri zmene práce, príjmu, narodení dieťaťa, kúpe auta alebo nehnuteľnosti.</li>
      </ul>

      <h3>11. Interná CRM poznámka pre poradcu</h3>
      <div class="crm-note">${escapeHtml(crm)}</div>

      <p><small>Upozornenie: Výstup je orientačný a slúži ako podklad pre odbornú kontrolu finančným poradcom. Nejde o finálne finančné odporúčanie bez overenia dokumentov, cien, zdravotného prijatia, výluk a aktuálnych podmienok poskytovateľov.</small></p>
    </article>`;

  $('#reportMount').innerHTML = html;
  state.reportHtml = html;
  enableReportButtons(true);
  saveProgress(false);
}
function buildCrmNote(a){
  const d=state.data;
  const name=`${d.firstName||''} ${d.lastName||''}`.trim();
  return `Klient: ${name || 'neuvedené'} | ${d.city || 'mesto neuvedené'} | ${d.email || ''} | ${d.phone || ''}
Seneca skóre: ${a.scores.overall}/100. Profil: ${a.clientPath}.
Príjem domácnosti: ${euro(a.income)}, výdavky a splátky: ${euro(a.expenses)}, rezerva: ${euro(a.reserve)} (${a.reserveMonths.toFixed(1)} mes.).
Záväzky: ${euro(a.totalDebt)}, DSTI: ${pct(a.dsti*100)}, LTV: ${pct(a.ltv*100)}.
Hlavné priority: ${a.needs.slice(0,4).map(x=>x.title).join('; ') || 'ročný servis'}.
Orientačné životné krytia: smrť ${euro(a.deathNeed)}, invalidita 40 % ${euro(a.invalid40)}, invalidita 70 % ${euro(a.invalid70)}, kritické choroby ${euro(a.critical)}, PN ${euro(a.pnDaily)}/deň.
Ďalší krok: doplniť a overiť nahrané zmluvy, potvrdiť zdravotný stav, pripraviť porovnanie podľa objektívnych potrieb klienta. Produkt odporúčať až po ideálnom nastavení.`;
}
function enableReportButtons(enable){
  $('#printReportBtn').disabled = !enable; $('#exportJsonBtn').disabled = !enable; $('#submitBackendBtn').disabled = !enable;
}
function printReport(){
  if(!state.reportHtml) return;
  window.print();
}
function exportJson(){
  readFormData();
  download(`seneca-ai-${(state.data.lastName||'klient').toLowerCase()}-${Date.now()}.json`, JSON.stringify({user:state.user, data:state.data, files:state.files, voiceAnswers:state.voiceAnswers, report:state.report}, null, 2));
}
async function submitToBackend(){
  readFormData();
  const payload = {user:state.user, data:state.data, files:state.files, voiceAnswers:state.voiceAnswers, report:state.report, reportHtml:state.reportHtml, source:'seneca-ai-github-pages'};
  try{
    if(CONFIG.BACKEND_URL){
      const res = await fetch(`${CONFIG.BACKEND_URL.replace(/\/$/,'')}/api/analysis`, {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(payload)});
      if(!res.ok) throw new Error(await res.text());
      alert('Analýza bola odoslaná do backendu / CRM workflow.');
    } else if(CONFIG.GHL_WEBHOOK_URL){
      const res = await fetch(CONFIG.GHL_WEBHOOK_URL, {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(payload)});
      if(!res.ok) throw new Error(await res.text());
      alert('Analýza bola odoslaná na webhook.');
    } else {
      alert('Nie je nastavený BACKEND_URL ani GHL_WEBHOOK_URL. V GitHub Pages režime je výstup uložený lokálne.');
    }
  } catch(err){
    alert(`Odoslanie sa nepodarilo: ${err.message}`);
  }
}
function escapeHtml(str){ return String(str ?? '').replace(/[&<>'"]/g, c=>({ '&':'&amp;','<':'&lt;','>':'&gt;',"'":'&#39;','"':'&quot;' }[c])); }

init();
