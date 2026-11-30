/*
 * Survei IKM Bojonegoro — starter frontend
 * Isi URL dan anon/publishable key Supabase di bawah.
 * Jangan pernah memasukkan service_role key ke browser.
 */
const SUPABASE_URL = "https://uhdqfclyhqcfnnfmhjxe.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_rj7wRFva-4vavVqv7yodXA_ri1Wb6j0";
const supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

const $ = (id) => document.getElementById(id);
let currentUser = null, currentProfile = null, activeSurvey = null;
let welcomedUserId = null;
let capturedLocation = null, uploadedPhotos = [], photoPreviewUrls = [];
let adminSurveys = [], surveyorAvailableSurveys = [], dashboardResponses = [], dashboardProfiles = [];
const MAX_PHOTO_BYTES = 1024 * 1024;
const MAX_PHOTO_SOURCE_BYTES = 25 * 1024 * 1024;
const MAX_PHOTO_DIMENSION = 1600;
const MULTI_STAKEHOLDER_TITLE = "Multi-stakeholder";
const MULTI_STAKEHOLDER_ESSAY_KEY = "multistakeholder_essay";
const ESSAY_WORD_LIMIT = 500;
const IKM_ELEMENTS = [
  {id:"persyaratan",name:"Persyaratan pelayanan",question:"Kesesuaian persyaratan pelayanan dengan jenis pelayanannya"},
  {id:"prosedur",name:"Sistem, mekanisme, dan prosedur",question:"Kemudahan prosedur pelayanan"},
  {id:"waktu",name:"Waktu penyelesaian",question:"Kecepatan waktu penyelesaian pelayanan"},
  {id:"biaya",name:"Biaya/tarif",question:"Kewajaran biaya atau tarif pelayanan"},
  {id:"produk",name:"Produk spesifikasi jenis pelayanan",question:"Kesesuaian produk atau hasil pelayanan dengan ketentuan"},
  {id:"kompetensi",name:"Kompetensi pelaksana",question:"Kompetensi atau kemampuan petugas pelayanan"},
  {id:"perilaku",name:"Perilaku pelaksana",question:"Kesopanan dan keramahan petugas pelayanan"},
  {id:"pengaduan",name:"Penanganan pengaduan, saran, dan masukan",question:"Penanganan pengaduan, saran, dan masukan"},
  {id:"sarana",name:"Sarana dan prasarana",question:"Kualitas sarana dan prasarana pelayanan"},
];
const IKM_RATINGS = [
  {value:1,label:"Tidak baik"},
  {value:2,label:"Kurang baik"},
  {value:3,label:"Baik"},
  {value:4,label:"Sangat baik"},
];
const SURVEY_TYPES = [
  {title:MULTI_STAKEHOLDER_TITLE,containerId:"multistakeholder-question-set",inputId:"survey-questions-multistakeholder"},
  {title:"Penerima manfaat CSR",containerId:"csr-beneficiary-question-set",inputId:"survey-questions-csr-beneficiary"},
];

function message(text, error=false){ $("message").textContent=text; $("message").style.color=error?"#b42318":"#174d8c"; }
function show(el, yes=true){ el.classList.toggle("hidden", !yes); }
function safeText(value){ return String(value ?? "").replace(/[&<>"']/g, c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c])); }
function clearPhotoPreview(){
  photoPreviewUrls.forEach(url=>URL.revokeObjectURL(url));
  photoPreviewUrls=[];
  $("photo-preview").replaceChildren();
}
function loadPhotoImage(file){
  return new Promise((resolve,reject)=>{
    const image=new Image(),url=URL.createObjectURL(file);
    image.onload=()=>{URL.revokeObjectURL(url);resolve(image);};
    image.onerror=()=>{URL.revokeObjectURL(url);reject(new Error("Browser tidak dapat membaca file gambar."));};
    image.src=url;
  });
}
function canvasToJpegBlob(canvas,quality){
  return new Promise((resolve,reject)=>{
    canvas.toBlob(blob=>{
      if(!blob){reject(new Error("Browser gagal mengompres foto."));return;}
      resolve(blob);
    },"image/jpeg",quality);
  });
}
async function compressPhoto(file){
  if(!file.type.startsWith("image/"))throw new Error("File bukan gambar.");
  if(file.size>MAX_PHOTO_SOURCE_BYTES)throw new Error("Ukuran foto asal lebih dari 25 MB.");
  const image=await loadPhotoImage(file);
  if(!image.naturalWidth||!image.naturalHeight)throw new Error("Dimensi foto tidak valid.");
  let scale=Math.min(1,MAX_PHOTO_DIMENSION/Math.max(image.naturalWidth,image.naturalHeight));
  const canvas=document.createElement("canvas"),context=canvas.getContext("2d");
  if(!context)throw new Error("Browser tidak mendukung kompresi foto.");
  for(let attempt=0;attempt<8;attempt++){
    const width=Math.max(1,Math.round(image.naturalWidth*scale));
    const height=Math.max(1,Math.round(image.naturalHeight*scale));
    canvas.width=width;canvas.height=height;
    context.fillStyle="#fff";context.fillRect(0,0,width,height);context.drawImage(image,0,0,width,height);
    for(const quality of [0.85,0.75,0.65,0.55,0.45]){
      const blob=await canvasToJpegBlob(canvas,quality);
      if(blob.size<=MAX_PHOTO_BYTES){
        const name=(file.name.replace(/\.[^.]+$/,"")||"dokumentasi")+".jpg";
        return new File([blob],name,{type:"image/jpeg",lastModified:Date.now()});
      }
    }
    scale*=0.75;
  }
  throw new Error("Foto tidak dapat dikompres hingga maksimal 1 MB.");
}
const defaultIkmQuestions=IKM_ELEMENTS.map(element=>element.question).join("\n");
for(const surveyType of SURVEY_TYPES)$(surveyType.inputId).value=defaultIkmQuestions;
function updateSurveyQuestionSet(){
  const selectedTitle=$("survey-title").value;
  for(const surveyType of SURVEY_TYPES)show($(surveyType.containerId),surveyType.title===selectedTitle);
}
$("survey-title").addEventListener("change",updateSurveyQuestionSet);
updateSurveyQuestionSet();

async function getProfile(userId){
  const {data,error}=await supabaseClient.from("profiles").select("id,display_name,role").eq("id",userId).single();
  if(error) throw error;
  return data;
}
async function handleSession(session){
  currentUser=session?.user||null;
  if(!currentUser){welcomedUserId=null;show($("welcome-banner"),false);show($("login-panel"));show($("app-panel"),false);return;}
  try{
    currentProfile=await getProfile(currentUser.id);
    show($("login-panel"),false);show($("app-panel"));
    const displayName=currentProfile.display_name||currentUser.email;
    $("user-label").textContent=displayName;
    $("role-label").textContent=currentProfile.role;
    $("welcome-name").textContent=displayName;
    $("welcome-message").textContent=currentProfile.role==="admin"
      ?"Selamat datang kembali. Pantau survei dan kualitas pelayanan dengan lebih mudah."
      :"Selamat bertugas. Terima kasih telah membantu pengumpulan data IKM.";
    const welcomeBanner=$("welcome-banner");
    show(welcomeBanner);
    if(welcomedUserId!==currentUser.id){
      welcomedUserId=currentUser.id;
      welcomeBanner.classList.remove("welcome-enter");
      requestAnimationFrame(()=>welcomeBanner.classList.add("welcome-enter"));
    }
    show($("admin-tools"),currentProfile.role==="admin");
    show($("surveyor-tools"),currentProfile.role==="surveyor");
    if(currentProfile.role==="admin") await loadAdminSurveys();
    if(currentProfile.role==="surveyor") await loadSurveyorSurveys();
  }catch(e){message("Profil pengguna belum tersedia atau akses belum diatur. Hubungi administrator. "+e.message,true);}
}
$("login-btn").addEventListener("click",async()=>{
  message("Memproses login...");
  const {data,error}=await supabaseClient.auth.signInWithPassword({email:$("email").value.trim(),password:$("password").value});
  if(error){message("Login gagal: "+error.message,true);return;}
  await handleSession(data.session);
});
$("set-password-btn").addEventListener("click",async()=>{
  const password=$("new-password").value;
  if(password.length<8){message("Password harus terdiri dari minimal 8 karakter.",true);return;}
  const {error}=await supabaseClient.auth.updateUser({password});
  if(error){message("Password gagal diperbarui: "+error.message,true);return;}
  $("new-password").value="";message("Password berhasil disimpan.");
});
$("logout-btn").addEventListener("click",async()=>{await supabaseClient.auth.signOut();currentUser=null;currentProfile=null;handleSession(null);message("Anda telah keluar.");});
supabaseClient.auth.onAuthStateChange((_event,session)=>{handleSession(session);});

$("surveyor-registration-form").addEventListener("submit",async event=>{
  event.preventDefault();
  const displayName=$("surveyor-name").value.trim();
  const email=$("surveyor-email").value.trim().toLowerCase();
  const password=$("surveyor-password").value;
  if(!displayName||displayName.length>100){message("Masukkan nama surveyor (maksimal 100 karakter).",true);return;}
  if(email.length>254||! /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)){message("Periksa format alamat email surveyor.",true);return;}
  if(password.length<8||password.length>128){message("Password awal harus terdiri dari 8 sampai 128 karakter.",true);return;}
  const button=$("register-surveyor-btn");button.disabled=true;
  message("Mendaftarkan akun surveyor...");
  try{
    const {data,error}=await supabaseClient.functions.invoke("register-surveyor",{body:{display_name:displayName,email,password}});
    if(error){
      let detail=error.message||"Edge Function tidak dapat dihubungi.";
      if(error.name==="FunctionsFetchError"||/failed to send a request/i.test(detail)){
        detail="Fungsi register-surveyor belum dapat dijangkau. Pastikan fungsi sudah di-deploy ke project Supabase yang sama dengan aplikasi.";
      }else if(typeof error.context?.json==="function"){
        try{const responseBody=await error.context.json();if(responseBody?.error)detail=responseBody.error;}
        catch{detail+=" Detail respons dari server tidak dapat dibaca.";}
      }
      throw new Error(detail);
    }
    if(!data?.success)throw new Error(data?.error||"Akun surveyor tidak berhasil dibuat.");
    $("surveyor-registration-form").reset();
    if(data.passwordSet){
      message(`Akun ${email} berhasil didaftarkan. Sampaikan password awal kepada surveyor melalui jalur terpisah.`);
    }else{
      message(`Akun ${email} sudah aktif. Password lama tidak diubah; surveyor dapat login dengan password yang sudah dimiliki.`);
    }
  }catch(error){
    message("Pendaftaran gagal: "+(error.message||"Kesalahan tidak diketahui."),true);
  }finally{button.disabled=false;}
});

function parseQuestions(questionText){
  const prompts=questionText.split("\n").map(text=>text.trim());
  if(prompts.length!==IKM_ELEMENTS.length||prompts.some(text=>!text))return null;
  return prompts.map((text,i)=>({
    id:IKM_ELEMENTS[i].id,
    elementId:IKM_ELEMENTS[i].id,
    text,
    type:"ikm-rating",
    required:true,
    order:i+1
  }));
}
$("create-survey-btn").addEventListener("click",async()=>{
  const surveyType=SURVEY_TYPES.find(item=>item.title===$("survey-title").value);
  if(!surveyType){message("Pilih jenis survei.",true);return;}
  const title=surveyType.title, description=$("survey-description").value.trim();
  const questions=parseQuestions($(surveyType.inputId).value);
  if(!questions){message("Isi tepat 9 pertanyaan untuk "+title+", satu untuk tiap unsur IKM, tanpa baris kosong.",true);return;}
  const {error}=await supabaseClient.from("surveys").insert({title,description,questions,status:"published",created_by:currentUser.id});
  if(error){message("Gagal membuat survei: "+error.message,true);return;}
  message("Survei berhasil dibuat.");$("survey-description").value="";
  await loadAdminSurveys();
});
async function loadAdminSurveys(){
  const {data,error}=await supabaseClient.from("surveys").select("id,title,description,questions,status,created_at").order("created_at",{ascending:false});
  if(error){message(error.message,true);return;}
  adminSurveys=data||[];
  $("survey-list").innerHTML=adminSurveys.map(s=>{
    const status=s.status==="published"?"Aktif":s.status==="closed"?"Dibatalkan":"Draf";
    const cancelButton=s.status==="published"?`<button type="button" class="danger" data-cancel="${s.id}">Batalkan survei</button>`:"";
    return `<div class="survey-card"><strong>${safeText(s.title)}</strong><span class="tag">${status}</span><p>${safeText(s.description)}</p><button type="button" class="secondary" data-open="${s.id}">Preview / Isi</button> ${cancelButton}</div>`;
  }).join("")||"<p>Belum ada survei.</p>";
  $("survey-list").querySelectorAll("[data-open]").forEach(b=>b.addEventListener("click",()=>openSurvey(adminSurveys.find(s=>s.id===b.dataset.open))));
  $("survey-list").querySelectorAll("[data-cancel]").forEach(button=>button.addEventListener("click",()=>cancelSurvey(button.dataset.cancel,button)));
  updateDashboardSurveyOptions();
  await loadAdminDashboard();
}
async function cancelSurvey(surveyId,button){
  if(currentProfile?.role!=="admin"){message("Hanya admin yang dapat membatalkan survei.",true);return;}
  const survey=adminSurveys.find(item=>item.id===surveyId);
  if(!survey||survey.status!=="published"){message("Survei tidak ditemukan atau sudah tidak aktif. Muat ulang daftar survei.",true);return;}
  if(!confirm(`Batalkan survei "${survey.title}"? Surveyor tidak dapat mengirim jawaban baru. Jawaban yang sudah masuk tetap tersimpan.`))return;
  button.disabled=true;
  try{
    const {data,error}=await supabaseClient.from("surveys").update({status:"closed"}).eq("id",surveyId).eq("status","published").select("id").maybeSingle();
    if(error)throw error;
    if(!data){message("Survei sudah tidak aktif. Daftar survei akan diperbarui.",true);await loadAdminSurveys();return;}
    message("Survei dibatalkan. Jawaban yang sudah masuk tetap tersimpan.");
    await loadAdminSurveys();
  }catch(error){
    message("Gagal membatalkan survei: "+(error.message||"Kesalahan tidak diketahui."),true);
  }finally{button.disabled=false;}
}
function updateDashboardSurveyOptions(){
  const select=$("dashboard-survey-filter"), previous=select.value;
  select.replaceChildren();
  const allOption=document.createElement("option");allOption.value="";allOption.textContent="Semua survei";select.append(allOption);
  for(const surveyType of SURVEY_TYPES){
    const option=document.createElement("option");option.value=surveyType.title;option.textContent=surveyType.title;select.append(option);
  }
  select.disabled=false;
  select.value=SURVEY_TYPES.some(surveyType=>surveyType.title===previous)?previous:"";
}
async function fetchAllRows(table,columns,configureQuery){
  const rows=[];let offset=0;const pageSize=1000;
  while(true){
    const base=supabaseClient.from(table).select(columns);
    const configured=configureQuery?configureQuery(base):base;
    const {data,error}=await configured.order("created_at",{ascending:true}).order("id",{ascending:true}).range(offset,offset+pageSize-1);
    if(error)throw error;
    rows.push(...(data||[]));
    if(!data||data.length<pageSize)break;
    offset+=pageSize;
  }
  return rows;
}
function calculateIkm(answers){
  const scores=IKM_ELEMENTS.map(element=>Number(answers?.[element.id]));
  if(scores.some(score=>!Number.isInteger(score)||score<1||score>4))return null;
  return scores.reduce((sum,score)=>sum+score,0)/IKM_ELEMENTS.length*25;
}
function countWords(text){
  const trimmed=text.trim();
  return trimmed?trimmed.split(/\s+/u).length:0;
}
function ikmGrade(score){
  const rounded=Number(score.toFixed(2));
  if(rounded>=88.31)return "A — Sangat baik";
  if(rounded>=76.61)return "B — Baik";
  if(rounded>=65)return "C — Kurang baik";
  return "D — Tidak baik";
}
async function loadAdminDashboard(){
  const refresh=$("dashboard-refresh"), status=$("dashboard-status");
  refresh.disabled=true;status.textContent="Memuat data dashboard...";
  try{
    dashboardResponses=await fetchAllRows("survey_responses","id,survey_id,surveyor_id,respondent_name,respondent_address,answers,created_at");
    dashboardProfiles=await fetchAllRows("profiles","id,display_name,role,created_at");
    await renderAdminDashboard();
    return true;
  }catch(error){
    const detail=error.message||"Kesalahan tidak diketahui.";
    status.textContent="Dashboard gagal dimuat: "+detail;
    message("Dashboard gagal dimuat: "+detail,true);
    return false;
  }finally{refresh.disabled=false;}
}
async function renderAdminDashboard(){
  const selectedType=$("dashboard-survey-filter").value;
  const surveys=selectedType?adminSurveys.filter(survey=>survey.title===selectedType):adminSurveys;
  const surveyIds=new Set(surveys.map(survey=>survey.id));
  const responses=dashboardResponses.filter(response=>surveyIds.has(response.survey_id));
  const scored=responses.map(response=>({response,score:calculateIkm(response.answers)})).filter(item=>item.score!==null);
  const average=scored.length?scored.reduce((sum,item)=>sum+item.score,0)/scored.length:null;
  $("dashboard-response-count").textContent=String(responses.length);
  $("dashboard-valid-count").textContent=`${scored.length} jawaban lengkap dihitung dalam IKM`;
  $("dashboard-surveyor-count").textContent=String(new Set(responses.map(item=>item.surveyor_id)).size);
  $("dashboard-ikm-score").textContent=average===null?"—":average.toFixed(2);
  $("dashboard-ikm-grade").textContent=average===null?"Belum ada jawaban lengkap":ikmGrade(average);
  const selectedLabel=selectedType||"Semua survei";
  $("dashboard-status").textContent=surveys.length
    ?`Menampilkan ${selectedLabel}. Jawaban lama berbentuk teks tidak masuk perhitungan IKM.`
    :`Belum ada data untuk ${selectedLabel}.`;
  renderIkmElements(scored);
  renderIkmTrend(scored);
  renderSurveyorResults(responses);
  renderResponseManagement(responses);
  await renderResponsePhotos(responses.map(item=>item.id),"dashboard-photos","photos-empty","dashboard-photo-count",24);
}
function renderIkmElements(scored){
  const container=$("ikm-elements");container.replaceChildren();
  if(!scored.length){
    const empty=document.createElement("p");empty.className="muted";empty.textContent="Belum ada jawaban lengkap berskala 1–4.";container.append(empty);return;
  }
  for(const element of IKM_ELEMENTS){
    const average=scored.reduce((sum,item)=>sum+Number(item.response.answers[element.id]),0)/scored.length;
    const row=document.createElement("div");row.className="element-score";
    const name=document.createElement("span");name.textContent=element.name;
    const progress=document.createElement("progress");progress.max=4;progress.value=average;progress.setAttribute("aria-label",`Rata-rata ${element.name}`);
    const value=document.createElement("strong");value.textContent=average.toFixed(2);
    row.append(name,progress,value);container.append(row);
  }
}
function renderIkmTrend(scored){
  const svg=$("ikm-trend-chart"),empty=$("trend-empty");
  svg.replaceChildren();
  if(!scored.length){show(empty);return;}
  show(empty,false);
  const months=new Map();
  for(const item of scored){
    const month=String(item.response.created_at||"").slice(0,7);
    if(!/^\d{4}-\d{2}$/.test(month))continue;
    const current=months.get(month)||{sum:0,count:0};
    current.sum+=item.score;current.count++;months.set(month,current);
  }
  const points=[...months.entries()].sort(([a],[b])=>a.localeCompare(b)).slice(-12).map(([month,value])=>({month,score:value.sum/value.count,count:value.count}));
  if(!points.length){show(empty);return;}
  const width=760,height=280,left=50,right=20,top=20,bottom=52,plotWidth=width-left-right,plotHeight=height-top-bottom;
  const y=value=>top+(100-value)/75*plotHeight;
  const x=index=>points.length===1?left+plotWidth/2:left+index*plotWidth/(points.length-1);
  const grid=[25,50,75,100].map(value=>{
    const position=y(value);
    return `<line x1="${left}" y1="${position}" x2="${width-right}" y2="${position}" stroke="#dce4ef"/><text x="${left-8}" y="${position+4}" text-anchor="end" fill="#64748b" font-size="12">${value}</text>`;
  }).join("");
  const path=points.map((point,index)=>`${index?"L":"M"}${x(index)},${y(point.score)}`).join(" ");
  const plotted=points.map((point,index)=>{
    const label=new Intl.DateTimeFormat("id-ID",{month:"short",year:"2-digit"}).format(new Date(`${point.month}-01T00:00:00`));
    return `<circle cx="${x(index)}" cy="${y(point.score)}" r="5" fill="#1458a6"><title>${label}: ${point.score.toFixed(2)} (${point.count} jawaban)</title></circle><text x="${x(index)}" y="${height-18}" text-anchor="middle" fill="#475569" font-size="12">${label}</text>`;
  }).join("");
  svg.innerHTML=`<title>Tren nilai IKM per bulan</title>${grid}<path d="${path}" fill="none" stroke="#1458a6" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>${plotted}`;
}
function renderSurveyorResults(responses){
  const body=$("surveyor-results");body.replaceChildren();
  const empty=$("surveyor-empty");
  const groups=new Map();
  for(const response of responses){
    const group=groups.get(response.surveyor_id)||{count:0,scores:[]};
    group.count++;
    const score=calculateIkm(response.answers);if(score!==null)group.scores.push(score);
    groups.set(response.surveyor_id,group);
  }
  const profiles=new Map(dashboardProfiles.map(profile=>[profile.id,profile]));
  const rows=[...groups.entries()].map(([id,group])=>({id,group,profile:profiles.get(id)})).sort((a,b)=>b.group.count-a.group.count||(a.profile?.display_name||"").localeCompare(b.profile?.display_name||"","id"));
  show(empty,!rows.length);
  for(const {id,group,profile} of rows){
    const row=document.createElement("tr");
    const name=document.createElement("td");name.textContent=profile?.display_name||id;
    const count=document.createElement("td");count.textContent=String(group.count);
    const valid=document.createElement("td");valid.textContent=String(group.scores.length);
    const average=document.createElement("td");average.textContent=group.scores.length?(group.scores.reduce((sum,value)=>sum+value,0)/group.scores.length).toFixed(2):"—";
    row.append(name,count,valid,average);body.append(row);
  }
}
function renderResponseManagement(responses){
  const body=$("response-management-list");body.replaceChildren();
  show($("response-management-empty"),!responses.length);
  const profiles=new Map(dashboardProfiles.map(profile=>[profile.id,profile]));
  const surveyTitles=new Map(adminSurveys.map(survey=>[survey.id,survey.title]));
  const ordered=[...responses].sort((a,b)=>new Date(b.created_at)-new Date(a.created_at));
  for(const response of ordered){
    const row=document.createElement("tr");
    const survey=document.createElement("td");survey.textContent=surveyTitles.get(response.survey_id)||"Survei tidak tersedia";
    const essayAnswer=response.answers?.[MULTI_STAKEHOLDER_ESSAY_KEY];
    if(typeof essayAnswer==="string"&&essayAnswer.trim()){
      const details=document.createElement("details");
      const summary=document.createElement("summary");summary.textContent="Lihat masukan esai";
      const essay=document.createElement("p");essay.textContent=essayAnswer;
      details.append(summary,essay);survey.append(details);
    }
    const respondent=document.createElement("td");respondent.textContent=response.respondent_name||"Nama belum tercatat";
    const address=document.createElement("td");address.textContent=response.respondent_address||"Alamat belum tercatat";
    const surveyor=document.createElement("td");surveyor.textContent=profiles.get(response.surveyor_id)?.display_name||response.surveyor_id;
    const submitted=document.createElement("td");submitted.textContent=new Date(response.created_at).toLocaleString("id-ID");
    const score=document.createElement("td");const ikm=calculateIkm(response.answers);score.textContent=ikm===null?"Belum dihitung":ikm.toFixed(2);
    const actions=document.createElement("td");
    const deleteButton=document.createElement("button");deleteButton.type="button";deleteButton.className="danger";deleteButton.textContent="Hapus permanen";
    deleteButton.addEventListener("click",()=>deleteSurveyResponse(response.id,deleteButton));
    actions.append(deleteButton);row.append(survey,respondent,address,surveyor,submitted,score,actions);body.append(row);
  }
}
async function deleteSurveyResponse(responseId,button){
  if(currentProfile?.role!=="admin"){message("Hanya admin yang dapat menghapus kiriman.",true);return;}
  const response=dashboardResponses.find(item=>item.id===responseId);
  if(!response){message("Kiriman tidak ditemukan. Muat ulang dashboard sebelum mencoba lagi.",true);return;}
  const respondentName=response.respondent_name||"responden tanpa nama";
  if(!confirm(`Hapus permanen kiriman ${respondentName}? Jawaban, nama, alamat, dan seluruh foto dokumentasi terkait akan dihapus dan tidak dapat dipulihkan.`))return;
  button.disabled=true;message("Menghapus kiriman dan foto dokumentasi...");
  let removedPhotoCount=0;
  try{
    const {data:documents,error:documentsError}=await supabaseClient.from("survey_documentations").select("file_path").eq("survey_response_id",responseId);
    if(documentsError)throw new Error("Dokumentasi kiriman gagal diperiksa: "+documentsError.message);
    const filePaths=(documents||[]).map(document=>document.file_path);
    if(filePaths.length){
      const {error:storageError}=await supabaseClient.storage.from("ikm-documentation").remove(filePaths);
      if(storageError)throw new Error("Foto dokumentasi gagal dihapus; kiriman belum dihapus: "+storageError.message);
      removedPhotoCount=filePaths.length;
    }
    const {data:deletedResponse,error:deleteError}=await supabaseClient.from("survey_responses").delete().eq("id",responseId).select("id").maybeSingle();
    if(deleteError){
      const detail=removedPhotoCount?"Foto dokumentasi telah dihapus, tetapi kiriman belum berhasil dihapus. ":"";
      throw new Error(detail+deleteError.message);
    }
    if(!deletedResponse){
      const detail=removedPhotoCount?"Foto dokumentasi telah dihapus, tetapi kiriman tidak ditemukan. ":"";
      throw new Error(detail+"Kiriman tidak dapat dihapus.");
    }
    if(!await loadAdminDashboard()){
      message("Kiriman berhasil dihapus, tetapi dashboard gagal dimuat ulang. Klik Muat ulang.",true);return;
    }
    message(`Kiriman ${respondentName} berhasil dihapus permanen bersama ${removedPhotoCount} foto.`);
  }catch(error){
    message("Penghapusan gagal: "+(error.message||"Kesalahan tidak diketahui."),true);
  }finally{button.disabled=false;}
}
async function renderResponsePhotos(responseIds,containerId,emptyId,countId,photoLimit){
  const container=$(containerId),empty=$(emptyId);container.replaceChildren();
  const ids=[...new Set(responseIds)];
  if(!ids.length){$(countId).textContent="0";show(empty);return;}
  const documents=[];
  for(let offset=0;offset<ids.length;offset+=100){
    const {data,error}=await supabaseClient.from("survey_documentations").select("id,survey_response_id,file_path,caption,created_at").in("survey_response_id",ids.slice(offset,offset+100)).order("created_at",{ascending:false}).limit(photoLimit);
    if(error)throw error;
    documents.push(...(data||[]));
  }
  documents.sort((a,b)=>new Date(b.created_at)-new Date(a.created_at));
  const latest=documents.slice(0,photoLimit);
  $(countId).textContent=String(latest.length);
  show(empty,!latest.length);
  if(!latest.length)return;
  const {data:signedUrls,error}=await supabaseClient.storage.from("ikm-documentation").createSignedUrls(latest.map(item=>item.file_path),3600);
  if(error)throw error;
  latest.forEach((photo,index)=>{
    const url=signedUrls?.[index]?.signedUrl;
    if(!url)throw new Error(`Tautan foto ${photo.file_path} tidak berhasil dibuat.`);
    const card=document.createElement("article");card.className="photo-card";
    const link=document.createElement("a");link.href=url;link.target="_blank";link.rel="noopener noreferrer";link.setAttribute("aria-label","Buka foto dokumentasi");
    const image=document.createElement("img");image.src=url;image.alt=photo.caption||"Dokumentasi survei";image.loading="lazy";
    const caption=document.createElement("p");caption.textContent=photo.caption||new Date(photo.created_at).toLocaleDateString("id-ID");
    link.append(image);card.append(link,caption);container.append(card);
  });
}
async function loadSurveyorDashboard(surveys){
  const status=$("surveyor-dashboard-status");
  status.textContent="Memuat ringkasan akun...";
  try{
    const responses=await fetchAllRows("survey_responses","id,survey_id,answers,created_at",query=>query.eq("surveyor_id",currentUser.id));
    responses.sort((a,b)=>new Date(b.created_at)-new Date(a.created_at));
    const scored=responses.map(response=>({response,score:calculateIkm(response.answers)})).filter(item=>item.score!==null);
    $("surveyor-published-count").textContent=String(surveys.length);
    $("surveyor-response-count").textContent=String(responses.length);
    $("surveyor-valid-count").textContent=String(scored.length);
    $("surveyor-ikm-average").textContent=scored.length?(scored.reduce((sum,item)=>sum+item.score,0)/scored.length).toFixed(2):"—";
    status.textContent="Ringkasan ini hanya memuat survei aktif dan kiriman akun Anda.";
    const history=$("surveyor-history");history.replaceChildren();
    show($("surveyor-history-empty"),!responses.length);
    const surveyNames=new Map(surveys.map(survey=>[survey.id,survey.title]));
    for(const response of responses.slice(0,50)){
      const row=document.createElement("tr");
      const surveyCell=document.createElement("td");surveyCell.textContent=surveyNames.get(response.survey_id)||"Survei tidak aktif atau tidak tersedia";
      const dateCell=document.createElement("td");dateCell.textContent=new Date(response.created_at).toLocaleString("id-ID");
      const resultCell=document.createElement("td");
      const score=calculateIkm(response.answers);resultCell.textContent=score===null?"Jawaban tersimpan":score.toFixed(2);
      row.append(surveyCell,dateCell,resultCell);history.append(row);
    }
    await renderResponsePhotos(responses.map(item=>item.id),"surveyor-photos","surveyor-photos-empty","surveyor-photo-count",12);
  }catch(error){
    const detail=error.message||"Kesalahan tidak diketahui.";
    status.textContent="Dashboard surveyor gagal dimuat: "+detail;
    message("Dashboard surveyor gagal dimuat: "+detail,true);
  }
}
 $("dashboard-refresh").addEventListener("click",loadAdminDashboard);
 $("dashboard-survey-filter").addEventListener("change",()=>renderAdminDashboard().catch(error=>{
   const detail=error.message||"Kesalahan tidak diketahui.";
   $("dashboard-status").textContent="Dashboard gagal dimuat: "+detail;
   message("Dashboard gagal dimuat: "+detail,true);
 }));
 $("dashboard-print").addEventListener("click",()=>{
   if(currentProfile?.role!=="admin"){message("Hanya admin yang dapat mencetak laporan.",true);return;}
   const selectedType=$("dashboard-survey-filter").value;
   const surveys=selectedType?adminSurveys.filter(survey=>survey.title===selectedType):adminSurveys;
   const printedAt=new Intl.DateTimeFormat("id-ID",{dateStyle:"long",timeStyle:"short"}).format(new Date());
   $("dashboard-print-meta").textContent=`${selectedType||"Semua survei"} • Dicetak: ${printedAt}`;
   window.print();
 });
async function loadSurveyorSurveys(){
  const {data,error}=await supabaseClient.from("surveys").select("id,title,description,questions,status").eq("status","published").order("created_at",{ascending:false});
  if(error){message(error.message,true);$("surveyor-dashboard-status").textContent="Survei gagal dimuat: "+error.message;return;}
  surveyorAvailableSurveys=data||[];
  updateSurveyorSurveyTypeOptions();
  renderSurveyorSurveys();
  await loadSurveyorDashboard(surveyorAvailableSurveys);
}
function updateSurveyorSurveyTypeOptions(){
  const select=$("surveyor-survey-type-filter"),previous=select.value;
  select.replaceChildren();
  const allOption=document.createElement("option");allOption.value="";allOption.textContent="Semua survei";select.append(allOption);
  for(const surveyType of SURVEY_TYPES){
    const option=document.createElement("option");option.value=surveyType.title;option.textContent=surveyType.title;select.append(option);
  }
  select.value=SURVEY_TYPES.some(surveyType=>surveyType.title===previous)?previous:"";
}
function renderSurveyorSurveys(){
  const selectedType=$("surveyor-survey-type-filter").value;
  const surveys=selectedType
    ?surveyorAvailableSurveys.filter(survey=>survey.title===selectedType)
    :surveyorAvailableSurveys;
  const container=$("surveyor-surveys");
  container.innerHTML=surveys.map(s=>`<div class="survey-card"><strong>${safeText(s.title)}</strong><p>${safeText(s.description)}</p><button type="button" data-open="${s.id}">Mulai Survei</button></div>`).join("")||`<p>${selectedType?`Belum ada survei aktif untuk ${safeText(selectedType)}.`:"Belum ada survei aktif."}</p>`;
  container.querySelectorAll("[data-open]").forEach(button=>button.addEventListener("click",()=>openSurvey(surveys.find(survey=>survey.id===button.dataset.open))));
}
$("surveyor-survey-type-filter").addEventListener("change",renderSurveyorSurveys);
function openSurvey(survey){
  activeSurvey=survey;capturedLocation=null;uploadedPhotos=[];
  $("form-title").textContent=survey.title;$("form-description").textContent=survey.description||"";
  const form=$("survey-form");form.innerHTML="";
  const respondentNameField=document.createElement("div");respondentNameField.className="question";
  const respondentNameLabel=document.createElement("label");respondentNameLabel.htmlFor="respondent-name";respondentNameLabel.textContent="Nama responden";
  const respondentName=document.createElement("input");respondentName.id="respondent-name";respondentName.type="text";respondentName.maxLength=150;respondentName.autocomplete="name";respondentName.required=true;
  respondentNameField.append(respondentNameLabel,respondentName);
  const respondentAddressField=document.createElement("div");respondentAddressField.className="question";
  const respondentAddressLabel=document.createElement("label");respondentAddressLabel.htmlFor="respondent-address";respondentAddressLabel.textContent="Alamat responden";
  const respondentAddress=document.createElement("textarea");respondentAddress.id="respondent-address";respondentAddress.rows=2;respondentAddress.maxLength=500;respondentAddress.autocomplete="street-address";respondentAddress.required=true;respondentAddress.placeholder="Masukkan alamat responden...";
  const respondentNote=document.createElement("p");respondentNote.className="muted";respondentNote.textContent="Nama dan alamat digunakan untuk pendataan survei. Pastikan responden mengetahui dan menyetujui pencatatan data ini.";
  respondentAddressField.append(respondentAddressLabel,respondentAddress,respondentNote);
  form.append(respondentNameField,respondentAddressField);
  (survey.questions||[]).forEach((q,i)=>{
    const div=document.createElement("div");div.className="question";
    const element=IKM_ELEMENTS.find(item=>item.id===q.elementId);
    const label=document.createElement("label");label.className="question-title";label.textContent=`${i+1}. ${element?element.name+": ":""}${q.text}${q.required?" *":""}`;
    div.append(label);
    if(q.type==="ikm-rating"&&element){
      const options=document.createElement("div");options.className="rating-options";
      IKM_RATINGS.forEach(rating=>{
        const optionLabel=document.createElement("label");optionLabel.className="rating-option";
        const input=document.createElement("input");input.type="radio";input.name=`${survey.id}-${element.id}`;input.value=String(rating.value);input.dataset.question=element.id;input.required=!!q.required;input.id=`rating-${survey.id}-${element.id}-${rating.value}`;
        const text=document.createElement("span");text.textContent=`${rating.value} — ${rating.label}`;
        optionLabel.htmlFor=input.id;optionLabel.append(input,text);options.append(optionLabel);
      });
      div.append(options);
    }else{
      const input=document.createElement("textarea");input.rows=2;input.name=q.id;input.dataset.question=q.id;input.required=!!q.required;input.placeholder="Tuliskan jawaban...";
      div.append(input);
    }
    form.append(div);
  });
  if(survey.title===MULTI_STAKEHOLDER_TITLE){
    const div=document.createElement("div");div.className="question";
    const label=document.createElement("label");label.className="question-title";label.htmlFor=MULTI_STAKEHOLDER_ESSAY_KEY;
    label.textContent="10. Apa masukan atau saran Anda terkait program/layanan yang disurvei?";
    const input=document.createElement("textarea");input.id=MULTI_STAKEHOLDER_ESSAY_KEY;input.name=MULTI_STAKEHOLDER_ESSAY_KEY;input.dataset.question=MULTI_STAKEHOLDER_ESSAY_KEY;input.rows=5;input.placeholder="Tuliskan masukan atau saran (opsional)...";
    const counter=document.createElement("p");counter.className="muted";counter.id=`${MULTI_STAKEHOLDER_ESSAY_KEY}-counter`;counter.textContent=`0/${ESSAY_WORD_LIMIT} kata (opsional)`;
    input.setAttribute("aria-describedby",counter.id);
    input.addEventListener("input",()=>{
      const words=countWords(input.value);
      counter.textContent=`${words}/${ESSAY_WORD_LIMIT} kata (opsional)`;
      input.setCustomValidity(words>ESSAY_WORD_LIMIT?`Jawaban maksimal ${ESSAY_WORD_LIMIT} kata.`:"");
    });
    div.append(label,input,counter);form.append(div);
  }
  clearPhotoPreview();$("photo-input").value="";$("location-status").textContent="Lokasi belum direkam.";
  show($("survey-form-wrap"));window.scrollTo({top:$("survey-form-wrap").offsetTop,behavior:"smooth"});
}
$("photo-btn").addEventListener("click",()=>$("photo-input").click());
$("photo-input").addEventListener("change",async()=>{
  const files=[...$("photo-input").files];
  if(!files.length)return;
  const photoButton=$("photo-btn"),failures=[];
  photoButton.disabled=true;
  message("Mengompres foto...");
  try{
    for(const file of files){
      try{
        const compressed=await compressPhoto(file);
        uploadedPhotos.push(compressed);
        const url=URL.createObjectURL(compressed);photoPreviewUrls.push(url);
        const img=document.createElement("img");img.src=url;img.alt="Preview dokumentasi";img.loading="lazy";$("photo-preview").append(img);
      }catch(error){
        failures.push(`${file.name}: ${error.message||"Foto gagal diproses."}`);
      }
    }
  }finally{
    photoButton.disabled=false;$("photo-input").value="";
  }
  const details=failures.slice(0,3).join(" | ");
  const extra=failures.length>3?` dan ${failures.length-3} lainnya`:"";
  message(`${uploadedPhotos.length} foto siap diunggah.${failures.length?` Gagal memproses ${failures.length} foto: ${details}${extra}`:""}`,failures.length>0);
});
$("gps-btn").addEventListener("click",()=>{
  if(!navigator.geolocation){message("Browser tidak mendukung GPS.",true);return;}
  message("Meminta izin lokasi...");
  navigator.geolocation.getCurrentPosition(pos=>{
    capturedLocation={latitude:pos.coords.latitude,longitude:pos.coords.longitude,accuracy:pos.coords.accuracy,source:"gps",captured_at:new Date().toISOString()};
    $("location-status").textContent=`Lokasi direkam: ${capturedLocation.latitude.toFixed(6)}, ${capturedLocation.longitude.toFixed(6)} (akurasi ±${Math.round(capturedLocation.accuracy)} m)`;
    message("Lokasi berhasil direkam.");
  },err=>message("Lokasi gagal diperoleh. Periksa izin lokasi dan koneksi HTTPS. "+err.message,true),{enableHighAccuracy:true,timeout:15000,maximumAge:0});
});
$("map-btn").addEventListener("click",()=>{
  if(!capturedLocation){message("Rekam lokasi GPS terlebih dahulu.",true);return;}
  const {latitude,longitude}=capturedLocation;
  window.open(`https://www.google.com/maps?q=${latitude},${longitude}`,"_blank","noopener");
});
$("submit-survey-btn").addEventListener("click",async()=>{
  if(!activeSurvey){message("Pilih survei terlebih dahulu.",true);return;}
  const form=$("survey-form");
  const essay=form.querySelector(`[data-question="${MULTI_STAKEHOLDER_ESSAY_KEY}"]`);
  if(essay)essay.setCustomValidity(countWords(essay.value)>ESSAY_WORD_LIMIT?`Jawaban maksimal ${ESSAY_WORD_LIMIT} kata.`:"");
  if(!form.reportValidity())return;
  if(!confirm("Kirim survei ini? Setelah dikirim, data akan tersimpan."))return;
  message("Menyimpan survei...");
  const respondentName=$("respondent-name").value.trim();
  const respondentAddress=$("respondent-address").value.trim();
  const answers={};form.querySelectorAll("[data-question]").forEach(el=>{
    if(el.type==="radio"){if(el.checked)answers[el.dataset.question]=Number(el.value);}
    else answers[el.dataset.question]=el.value.trim();
  });
  const {data:response,error}=await supabaseClient.from("survey_responses").insert({
    survey_id:activeSurvey.id,surveyor_id:currentUser.id,respondent_name:respondentName,respondent_address:respondentAddress,answers,
    latitude:capturedLocation?.latitude??null,longitude:capturedLocation?.longitude??null,
    location_accuracy:capturedLocation?.accuracy??null,location_source:capturedLocation?.source??null
  }).select("id").single();
  if(error){message("Gagal menyimpan survei: "+error.message,true);return;}
  for(const file of uploadedPhotos){
    const ext=(file.name.split(".").pop()||"jpg").replace(/[^a-z0-9]/gi,"").toLowerCase();
    const path=`${currentUser.id}/${response.id}/${crypto.randomUUID()}.${ext}`;
    const {error:uploadError}=await supabaseClient.storage.from("ikm-documentation").upload(path,file,{contentType:file.type,upsert:false});
    if(uploadError){message("Jawaban tersimpan, tetapi upload foto gagal: "+uploadError.message,true);return;}
    const {error:metaError}=await supabaseClient.from("survey_documentations").insert({survey_response_id:response.id,file_path:path,caption:"Dokumentasi survei"});
    if(metaError){message("Jawaban tersimpan, metadata foto gagal: "+metaError.message,true);return;}
  }
  message("Survei berhasil dikirim dan disimpan.");
  uploadedPhotos=[];clearPhotoPreview();$("photo-input").value="";
  show($("survey-form-wrap"),false);
  if(currentProfile.role==="surveyor")await loadSurveyorSurveys();
});
(async()=>{const {data}=await supabaseClient.auth.getSession();await handleSession(data.session);})();

const installButton=$("install-app-btn");
const installHelp=$("install-help");
let pendingInstallPrompt=null;
const appIsInstalled=window.matchMedia("(display-mode: standalone)").matches||navigator.standalone===true;

if(appIsInstalled){
  show(installButton,false);
}
window.addEventListener("beforeinstallprompt",event=>{
  event.preventDefault();
  pendingInstallPrompt=event;
  if(!appIsInstalled)show(installButton);
});
installButton.addEventListener("click",async()=>{
  if(!pendingInstallPrompt){
    const isAppleMobile=/iPhone|iPad|iPod/i.test(navigator.userAgent)||(navigator.platform==="MacIntel"&&navigator.maxTouchPoints>1);
    const isAndroid=/Android/i.test(navigator.userAgent);
    installHelp.textContent=isAppleMobile
      ?"Untuk memasang di iPhone/iPad: buka situs ini di Safari, ketuk Bagikan, lalu pilih Tambahkan ke Layar Utama."
      :isAndroid
        ?"Untuk memasang di Android: buka situs ini di Chrome, ketuk menu ⋮, lalu pilih Install app atau Tambahkan ke layar utama."
        :"Gunakan menu browser dan pilih Install app atau Tambahkan ke layar utama.";
    show(installHelp);
    return;
  }
  show(installHelp,false);
  installButton.disabled=true;
  try{
    await pendingInstallPrompt.prompt();
    const choice=await pendingInstallPrompt.userChoice;
    if(choice.outcome==="accepted")message("Aplikasi berhasil dipasang.");
    pendingInstallPrompt=null;
    show(installButton,false);
  }catch(error){
    console.error("Gagal membuka proses pemasangan aplikasi:",error);
    message("Pemasangan belum berhasil. Coba lagi melalui menu browser.",true);
  }finally{
    installButton.disabled=false;
  }
});
window.addEventListener("appinstalled",()=>{
  pendingInstallPrompt=null;
  show(installButton,false);
  show(installHelp,false);
  message("Aplikasi berhasil dipasang.");
});

if("serviceWorker" in navigator&&location.protocol!=="file:"){
  window.addEventListener("load",()=>{
    navigator.serviceWorker.register("./service-worker.js").catch(error=>{
      console.error("Gagal mendaftarkan service worker PWA:",error);
    });
  });
}
/*
 * Survei IKM Bojonegoro — starter frontend
 * Isi URL dan anon/publishable key Supabase di bawah.
 * Jangan pernah memasukkan service_role key ke browser.
 */
const SUPABASE_URL = "https://uhdqfclyhqcfnnfmhjxe.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_rj7wRFva-4vavVqv7yodXA_ri1Wb6j0";
const supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

const $ = (id) => document.getElementById(id);
let currentUser = null, currentProfile = null, activeSurvey = null;
let welcomedUserId = null;
let capturedLocation = null, uploadedPhotos = [], photoPreviewUrls = [];
let adminSurveys = [], surveyorAvailableSurveys = [], dashboardResponses = [], dashboardProfiles = [];
const MAX_PHOTO_BYTES = 1024 * 1024;
const MAX_PHOTO_SOURCE_BYTES = 25 * 1024 * 1024;
const MAX_PHOTO_DIMENSION = 1600;
const IKM_ELEMENTS = [
  {id:"persyaratan",name:"Persyaratan pelayanan",question:"Kesesuaian persyaratan pelayanan dengan jenis pelayanannya"},
  {id:"prosedur",name:"Sistem, mekanisme, dan prosedur",question:"Kemudahan prosedur pelayanan"},
  {id:"waktu",name:"Waktu penyelesaian",question:"Kecepatan waktu penyelesaian pelayanan"},
  {id:"biaya",name:"Biaya/tarif",question:"Kewajaran biaya atau tarif pelayanan"},
  {id:"produk",name:"Produk spesifikasi jenis pelayanan",question:"Kesesuaian produk atau hasil pelayanan dengan ketentuan"},
  {id:"kompetensi",name:"Kompetensi pelaksana",question:"Kompetensi atau kemampuan petugas pelayanan"},
  {id:"perilaku",name:"Perilaku pelaksana",question:"Kesopanan dan keramahan petugas pelayanan"},
  {id:"pengaduan",name:"Penanganan pengaduan, saran, dan masukan",question:"Penanganan pengaduan, saran, dan masukan"},
  {id:"sarana",name:"Sarana dan prasarana",question:"Kualitas sarana dan prasarana pelayanan"},
];
const IKM_RATINGS = [
  {value:1,label:"Tidak baik"},
  {value:2,label:"Kurang baik"},
  {value:3,label:"Baik"},
  {value:4,label:"Sangat baik"},
];
const SURVEY_TYPES = [
  {title:"Multi-stakeholder",containerId:"multistakeholder-question-set",inputId:"survey-questions-multistakeholder"},
  {title:"Penerima manfaat CSR",containerId:"csr-beneficiary-question-set",inputId:"survey-questions-csr-beneficiary"},
];

function message(text, error=false){ $("message").textContent=text; $("message").style.color=error?"#b42318":"#174d8c"; }
function show(el, yes=true){ el.classList.toggle("hidden", !yes); }
function safeText(value){ return String(value ?? "").replace(/[&<>"']/g, c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c])); }
function clearPhotoPreview(){
  photoPreviewUrls.forEach(url=>URL.revokeObjectURL(url));
  photoPreviewUrls=[];
  $("photo-preview").replaceChildren();
}
function loadPhotoImage(file){
  return new Promise((resolve,reject)=>{
    const image=new Image(),url=URL.createObjectURL(file);
    image.onload=()=>{URL.revokeObjectURL(url);resolve(image);};
    image.onerror=()=>{URL.revokeObjectURL(url);reject(new Error("Browser tidak dapat membaca file gambar."));};
    image.src=url;
  });
}
function canvasToJpegBlob(canvas,quality){
  return new Promise((resolve,reject)=>{
    canvas.toBlob(blob=>{
      if(!blob){reject(new Error("Browser gagal mengompres foto."));return;}
      resolve(blob);
    },"image/jpeg",quality);
  });
}
async function compressPhoto(file){
  if(!file.type.startsWith("image/"))throw new Error("File bukan gambar.");
  if(file.size>MAX_PHOTO_SOURCE_BYTES)throw new Error("Ukuran foto asal lebih dari 25 MB.");
  const image=await loadPhotoImage(file);
  if(!image.naturalWidth||!image.naturalHeight)throw new Error("Dimensi foto tidak valid.");
  let scale=Math.min(1,MAX_PHOTO_DIMENSION/Math.max(image.naturalWidth,image.naturalHeight));
  const canvas=document.createElement("canvas"),context=canvas.getContext("2d");
  if(!context)throw new Error("Browser tidak mendukung kompresi foto.");
  for(let attempt=0;attempt<8;attempt++){
    const width=Math.max(1,Math.round(image.naturalWidth*scale));
    const height=Math.max(1,Math.round(image.naturalHeight*scale));
    canvas.width=width;canvas.height=height;
    context.fillStyle="#fff";context.fillRect(0,0,width,height);context.drawImage(image,0,0,width,height);
    for(const quality of [0.85,0.75,0.65,0.55,0.45]){
      const blob=await canvasToJpegBlob(canvas,quality);
      if(blob.size<=MAX_PHOTO_BYTES){
        const name=(file.name.replace(/\.[^.]+$/,"")||"dokumentasi")+".jpg";
        return new File([blob],name,{type:"image/jpeg",lastModified:Date.now()});
      }
    }
    scale*=0.75;
  }
  throw new Error("Foto tidak dapat dikompres hingga maksimal 1 MB.");
}
const defaultIkmQuestions=IKM_ELEMENTS.map(element=>element.question).join("\n");
for(const surveyType of SURVEY_TYPES)$(surveyType.inputId).value=defaultIkmQuestions;
function updateSurveyQuestionSet(){
  const selectedTitle=$("survey-title").value;
  for(const surveyType of SURVEY_TYPES)show($(surveyType.containerId),surveyType.title===selectedTitle);
}
$("survey-title").addEventListener("change",updateSurveyQuestionSet);
updateSurveyQuestionSet();

async function getProfile(userId){
  const {data,error}=await supabaseClient.from("profiles").select("id,display_name,role").eq("id",userId).single();
  if(error) throw error;
  return data;
}
async function handleSession(session){
  currentUser=session?.user||null;
  if(!currentUser){welcomedUserId=null;show($("welcome-banner"),false);show($("login-panel"));show($("app-panel"),false);return;}
  try{
    currentProfile=await getProfile(currentUser.id);
    show($("login-panel"),false);show($("app-panel"));
    const displayName=currentProfile.display_name||currentUser.email;
    $("user-label").textContent=displayName;
    $("role-label").textContent=currentProfile.role;
    $("welcome-name").textContent=displayName;
    $("welcome-message").textContent=currentProfile.role==="admin"
      ?"Selamat datang kembali. Pantau survei dan kualitas pelayanan dengan lebih mudah."
      :"Selamat bertugas. Terima kasih telah membantu pengumpulan data IKM.";
    const welcomeBanner=$("welcome-banner");
    show(welcomeBanner);
    if(welcomedUserId!==currentUser.id){
      welcomedUserId=currentUser.id;
      welcomeBanner.classList.remove("welcome-enter");
      requestAnimationFrame(()=>welcomeBanner.classList.add("welcome-enter"));
    }
    show($("admin-tools"),currentProfile.role==="admin");
    show($("surveyor-tools"),currentProfile.role==="surveyor");
    if(currentProfile.role==="admin") await loadAdminSurveys();
    if(currentProfile.role==="surveyor") await loadSurveyorSurveys();
  }catch(e){message("Profil pengguna belum tersedia atau akses belum diatur. Hubungi administrator. "+e.message,true);}
}
$("login-btn").addEventListener("click",async()=>{
  message("Memproses login...");
  const {data,error}=await supabaseClient.auth.signInWithPassword({email:$("email").value.trim(),password:$("password").value});
  if(error){message("Login gagal: "+error.message,true);return;}
  await handleSession(data.session);
});
$("set-password-btn").addEventListener("click",async()=>{
  const password=$("new-password").value;
  if(password.length<8){message("Password harus terdiri dari minimal 8 karakter.",true);return;}
  const {error}=await supabaseClient.auth.updateUser({password});
  if(error){message("Password gagal diperbarui: "+error.message,true);return;}
  $("new-password").value="";message("Password berhasil disimpan.");
});
$("logout-btn").addEventListener("click",async()=>{await supabaseClient.auth.signOut();currentUser=null;currentProfile=null;handleSession(null);message("Anda telah keluar.");});
supabaseClient.auth.onAuthStateChange((_event,session)=>{handleSession(session);});

$("surveyor-registration-form").addEventListener("submit",async event=>{
  event.preventDefault();
  const displayName=$("surveyor-name").value.trim();
  const email=$("surveyor-email").value.trim().toLowerCase();
  const password=$("surveyor-password").value;
  if(!displayName||displayName.length>100){message("Masukkan nama surveyor (maksimal 100 karakter).",true);return;}
  if(email.length>254||! /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)){message("Periksa format alamat email surveyor.",true);return;}
  if(password.length<8||password.length>128){message("Password awal harus terdiri dari 8 sampai 128 karakter.",true);return;}
  const button=$("register-surveyor-btn");button.disabled=true;
  message("Mendaftarkan akun surveyor...");
  try{
    const {data,error}=await supabaseClient.functions.invoke("register-surveyor",{body:{display_name:displayName,email,password}});
    if(error){
      let detail=error.message||"Edge Function tidak dapat dihubungi.";
      if(error.name==="FunctionsFetchError"||/failed to send a request/i.test(detail)){
        detail="Fungsi register-surveyor belum dapat dijangkau. Pastikan fungsi sudah di-deploy ke project Supabase yang sama dengan aplikasi.";
      }else if(typeof error.context?.json==="function"){
        try{const responseBody=await error.context.json();if(responseBody?.error)detail=responseBody.error;}
        catch{detail+=" Detail respons dari server tidak dapat dibaca.";}
      }
      throw new Error(detail);
    }
    if(!data?.success)throw new Error(data?.error||"Akun surveyor tidak berhasil dibuat.");
    $("surveyor-registration-form").reset();
    if(data.passwordSet){
      message(`Akun ${email} berhasil didaftarkan. Sampaikan password awal kepada surveyor melalui jalur terpisah.`);
    }else{
      message(`Akun ${email} sudah aktif. Password lama tidak diubah; surveyor dapat login dengan password yang sudah dimiliki.`);
    }
  }catch(error){
    message("Pendaftaran gagal: "+(error.message||"Kesalahan tidak diketahui."),true);
  }finally{button.disabled=false;}
});

function parseQuestions(questionText){
  const prompts=questionText.split("\n").map(text=>text.trim());
  if(prompts.length!==IKM_ELEMENTS.length||prompts.some(text=>!text))return null;
  return prompts.map((text,i)=>({
    id:IKM_ELEMENTS[i].id,
    elementId:IKM_ELEMENTS[i].id,
    text,
    type:"ikm-rating",
    required:true,
    order:i+1
  }));
}
$("create-survey-btn").addEventListener("click",async()=>{
  const surveyType=SURVEY_TYPES.find(item=>item.title===$("survey-title").value);
  if(!surveyType){message("Pilih jenis survei.",true);return;}
  const title=surveyType.title, description=$("survey-description").value.trim();
  const questions=parseQuestions($(surveyType.inputId).value);
  if(!questions){message("Isi tepat 9 pertanyaan untuk "+title+", satu untuk tiap unsur IKM, tanpa baris kosong.",true);return;}
  const {error}=await supabaseClient.from("surveys").insert({title,description,questions,status:"published",created_by:currentUser.id});
  if(error){message("Gagal membuat survei: "+error.message,true);return;}
  message("Survei berhasil dibuat.");$("survey-description").value="";
  await loadAdminSurveys();
});
async function loadAdminSurveys(){
  const {data,error}=await supabaseClient.from("surveys").select("id,title,description,questions,status,created_at").order("created_at",{ascending:false});
  if(error){message(error.message,true);return;}
  adminSurveys=data||[];
  $("survey-list").innerHTML=adminSurveys.map(s=>{
    const status=s.status==="published"?"Aktif":s.status==="closed"?"Dibatalkan":"Draf";
    const cancelButton=s.status==="published"?`<button type="button" class="danger" data-cancel="${s.id}">Batalkan survei</button>`:"";
    return `<div class="survey-card"><strong>${safeText(s.title)}</strong><span class="tag">${status}</span><p>${safeText(s.description)}</p><button type="button" class="secondary" data-open="${s.id}">Preview / Isi</button> ${cancelButton}</div>`;
  }).join("")||"<p>Belum ada survei.</p>";
  $("survey-list").querySelectorAll("[data-open]").forEach(b=>b.addEventListener("click",()=>openSurvey(adminSurveys.find(s=>s.id===b.dataset.open))));
  $("survey-list").querySelectorAll("[data-cancel]").forEach(button=>button.addEventListener("click",()=>cancelSurvey(button.dataset.cancel,button)));
  updateDashboardSurveyOptions();
  await loadAdminDashboard();
}
async function cancelSurvey(surveyId,button){
  if(currentProfile?.role!=="admin"){message("Hanya admin yang dapat membatalkan survei.",true);return;}
  const survey=adminSurveys.find(item=>item.id===surveyId);
  if(!survey||survey.status!=="published"){message("Survei tidak ditemukan atau sudah tidak aktif. Muat ulang daftar survei.",true);return;}
  if(!confirm(`Batalkan survei "${survey.title}"? Surveyor tidak dapat mengirim jawaban baru. Jawaban yang sudah masuk tetap tersimpan.`))return;
  button.disabled=true;
  try{
    const {data,error}=await supabaseClient.from("surveys").update({status:"closed"}).eq("id",surveyId).eq("status","published").select("id").maybeSingle();
    if(error)throw error;
    if(!data){message("Survei sudah tidak aktif. Daftar survei akan diperbarui.",true);await loadAdminSurveys();return;}
    message("Survei dibatalkan. Jawaban yang sudah masuk tetap tersimpan.");
    await loadAdminSurveys();
  }catch(error){
    message("Gagal membatalkan survei: "+(error.message||"Kesalahan tidak diketahui."),true);
  }finally{button.disabled=false;}
}
function updateDashboardSurveyOptions(){
  const select=$("dashboard-survey-filter"), previous=select.value;
  select.replaceChildren();
  const allOption=document.createElement("option");allOption.value="";allOption.textContent="Semua survei";select.append(allOption);
  for(const surveyType of SURVEY_TYPES){
    const option=document.createElement("option");option.value=surveyType.title;option.textContent=surveyType.title;select.append(option);
  }
  select.disabled=false;
  select.value=SURVEY_TYPES.some(surveyType=>surveyType.title===previous)?previous:"";
}
async function fetchAllRows(table,columns,configureQuery){
  const rows=[];let offset=0;const pageSize=1000;
  while(true){
    const base=supabaseClient.from(table).select(columns);
    const configured=configureQuery?configureQuery(base):base;
    const {data,error}=await configured.order("created_at",{ascending:true}).order("id",{ascending:true}).range(offset,offset+pageSize-1);
    if(error)throw error;
    rows.push(...(data||[]));
    if(!data||data.length<pageSize)break;
    offset+=pageSize;
  }
  return rows;
}
function calculateIkm(answers){
  const scores=IKM_ELEMENTS.map(element=>Number(answers?.[element.id]));
  if(scores.some(score=>!Number.isInteger(score)||score<1||score>4))return null;
  return scores.reduce((sum,score)=>sum+score,0)/IKM_ELEMENTS.length*25;
}
function ikmGrade(score){
  const rounded=Number(score.toFixed(2));
  if(rounded>=88.31)return "A — Sangat baik";
  if(rounded>=76.61)return "B — Baik";
  if(rounded>=65)return "C — Kurang baik";
  return "D — Tidak baik";
}
async function loadAdminDashboard(){
  const refresh=$("dashboard-refresh"), status=$("dashboard-status");
  refresh.disabled=true;status.textContent="Memuat data dashboard...";
  try{
    dashboardResponses=await fetchAllRows("survey_responses","id,survey_id,surveyor_id,respondent_name,respondent_address,answers,created_at");
    dashboardProfiles=await fetchAllRows("profiles","id,display_name,role,created_at");
    await renderAdminDashboard();
    return true;
  }catch(error){
    const detail=error.message||"Kesalahan tidak diketahui.";
    status.textContent="Dashboard gagal dimuat: "+detail;
    message("Dashboard gagal dimuat: "+detail,true);
    return false;
  }finally{refresh.disabled=false;}
}
async function renderAdminDashboard(){
  const selectedType=$("dashboard-survey-filter").value;
  const surveys=selectedType?adminSurveys.filter(survey=>survey.title===selectedType):adminSurveys;
  const surveyIds=new Set(surveys.map(survey=>survey.id));
  const responses=dashboardResponses.filter(response=>surveyIds.has(response.survey_id));
  const scored=responses.map(response=>({response,score:calculateIkm(response.answers)})).filter(item=>item.score!==null);
  const average=scored.length?scored.reduce((sum,item)=>sum+item.score,0)/scored.length:null;
  $("dashboard-response-count").textContent=String(responses.length);
  $("dashboard-valid-count").textContent=`${scored.length} jawaban lengkap dihitung dalam IKM`;
  $("dashboard-surveyor-count").textContent=String(new Set(responses.map(item=>item.surveyor_id)).size);
  $("dashboard-ikm-score").textContent=average===null?"—":average.toFixed(2);
  $("dashboard-ikm-grade").textContent=average===null?"Belum ada jawaban lengkap":ikmGrade(average);
  const selectedLabel=selectedType||"Semua survei";
  $("dashboard-status").textContent=surveys.length
    ?`Menampilkan ${selectedLabel}. Jawaban lama berbentuk teks tidak masuk perhitungan IKM.`
    :`Belum ada data untuk ${selectedLabel}.`;
  renderIkmElements(scored);
  renderIkmTrend(scored);
  renderSurveyorResults(responses);
  renderResponseManagement(responses);
  await renderResponsePhotos(responses.map(item=>item.id),"dashboard-photos","photos-empty","dashboard-photo-count",24);
}
function renderIkmElements(scored){
  const container=$("ikm-elements");container.replaceChildren();
  if(!scored.length){
    const empty=document.createElement("p");empty.className="muted";empty.textContent="Belum ada jawaban lengkap berskala 1–4.";container.append(empty);return;
  }
  for(const element of IKM_ELEMENTS){
    const average=scored.reduce((sum,item)=>sum+Number(item.response.answers[element.id]),0)/scored.length;
    const row=document.createElement("div");row.className="element-score";
    const name=document.createElement("span");name.textContent=element.name;
    const progress=document.createElement("progress");progress.max=4;progress.value=average;progress.setAttribute("aria-label",`Rata-rata ${element.name}`);
    const value=document.createElement("strong");value.textContent=average.toFixed(2);
    row.append(name,progress,value);container.append(row);
  }
}
function renderIkmTrend(scored){
  const svg=$("ikm-trend-chart"),empty=$("trend-empty");
  svg.replaceChildren();
  if(!scored.length){show(empty);return;}
  show(empty,false);
  const months=new Map();
  for(const item of scored){
    const month=String(item.response.created_at||"").slice(0,7);
    if(!/^\d{4}-\d{2}$/.test(month))continue;
    const current=months.get(month)||{sum:0,count:0};
    current.sum+=item.score;current.count++;months.set(month,current);
  }
  const points=[...months.entries()].sort(([a],[b])=>a.localeCompare(b)).slice(-12).map(([month,value])=>({month,score:value.sum/value.count,count:value.count}));
  if(!points.length){show(empty);return;}
  const width=760,height=280,left=50,right=20,top=20,bottom=52,plotWidth=width-left-right,plotHeight=height-top-bottom;
  const y=value=>top+(100-value)/75*plotHeight;
  const x=index=>points.length===1?left+plotWidth/2:left+index*plotWidth/(points.length-1);
  const grid=[25,50,75,100].map(value=>{
    const position=y(value);
    return `<line x1="${left}" y1="${position}" x2="${width-right}" y2="${position}" stroke="#dce4ef"/><text x="${left-8}" y="${position+4}" text-anchor="end" fill="#64748b" font-size="12">${value}</text>`;
  }).join("");
  const path=points.map((point,index)=>`${index?"L":"M"}${x(index)},${y(point.score)}`).join(" ");
  const plotted=points.map((point,index)=>{
    const label=new Intl.DateTimeFormat("id-ID",{month:"short",year:"2-digit"}).format(new Date(`${point.month}-01T00:00:00`));
    return `<circle cx="${x(index)}" cy="${y(point.score)}" r="5" fill="#1458a6"><title>${label}: ${point.score.toFixed(2)} (${point.count} jawaban)</title></circle><text x="${x(index)}" y="${height-18}" text-anchor="middle" fill="#475569" font-size="12">${label}</text>`;
  }).join("");
  svg.innerHTML=`<title>Tren nilai IKM per bulan</title>${grid}<path d="${path}" fill="none" stroke="#1458a6" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>${plotted}`;
}
function renderSurveyorResults(responses){
  const body=$("surveyor-results");body.replaceChildren();
  const empty=$("surveyor-empty");
  const groups=new Map();
  for(const response of responses){
    const group=groups.get(response.surveyor_id)||{count:0,scores:[]};
    group.count++;
    const score=calculateIkm(response.answers);if(score!==null)group.scores.push(score);
    groups.set(response.surveyor_id,group);
  }
  const profiles=new Map(dashboardProfiles.map(profile=>[profile.id,profile]));
  const rows=[...groups.entries()].map(([id,group])=>({id,group,profile:profiles.get(id)})).sort((a,b)=>b.group.count-a.group.count||(a.profile?.display_name||"").localeCompare(b.profile?.display_name||"","id"));
  show(empty,!rows.length);
  for(const {id,group,profile} of rows){
    const row=document.createElement("tr");
    const name=document.createElement("td");name.textContent=profile?.display_name||id;
    const count=document.createElement("td");count.textContent=String(group.count);
    const valid=document.createElement("td");valid.textContent=String(group.scores.length);
    const average=document.createElement("td");average.textContent=group.scores.length?(group.scores.reduce((sum,value)=>sum+value,0)/group.scores.length).toFixed(2):"—";
    row.append(name,count,valid,average);body.append(row);
  }
}
function renderResponseManagement(responses){
  const body=$("response-management-list");body.replaceChildren();
  show($("response-management-empty"),!responses.length);
  const profiles=new Map(dashboardProfiles.map(profile=>[profile.id,profile]));
  const surveyTitles=new Map(adminSurveys.map(survey=>[survey.id,survey.title]));
  const ordered=[...responses].sort((a,b)=>new Date(b.created_at)-new Date(a.created_at));
  for(const response of ordered){
    const row=document.createElement("tr");
    const survey=document.createElement("td");survey.textContent=surveyTitles.get(response.survey_id)||"Survei tidak tersedia";
    const respondent=document.createElement("td");respondent.textContent=response.respondent_name||"Nama belum tercatat";
    const address=document.createElement("td");address.textContent=response.respondent_address||"Alamat belum tercatat";
    const surveyor=document.createElement("td");surveyor.textContent=profiles.get(response.surveyor_id)?.display_name||response.surveyor_id;
    const submitted=document.createElement("td");submitted.textContent=new Date(response.created_at).toLocaleString("id-ID");
    const score=document.createElement("td");const ikm=calculateIkm(response.answers);score.textContent=ikm===null?"Belum dihitung":ikm.toFixed(2);
    const actions=document.createElement("td");
    const deleteButton=document.createElement("button");deleteButton.type="button";deleteButton.className="danger";deleteButton.textContent="Hapus permanen";
    deleteButton.addEventListener("click",()=>deleteSurveyResponse(response.id,deleteButton));
    actions.append(deleteButton);row.append(survey,respondent,address,surveyor,submitted,score,actions);body.append(row);
  }
}
async function deleteSurveyResponse(responseId,button){
  if(currentProfile?.role!=="admin"){message("Hanya admin yang dapat menghapus kiriman.",true);return;}
  const response=dashboardResponses.find(item=>item.id===responseId);
  if(!response){message("Kiriman tidak ditemukan. Muat ulang dashboard sebelum mencoba lagi.",true);return;}
  const respondentName=response.respondent_name||"responden tanpa nama";
  if(!confirm(`Hapus permanen kiriman ${respondentName}? Jawaban, nama, alamat, dan seluruh foto dokumentasi terkait akan dihapus dan tidak dapat dipulihkan.`))return;
  button.disabled=true;message("Menghapus kiriman dan foto dokumentasi...");
  let removedPhotoCount=0;
  try{
    const {data:documents,error:documentsError}=await supabaseClient.from("survey_documentations").select("file_path").eq("survey_response_id",responseId);
    if(documentsError)throw new Error("Dokumentasi kiriman gagal diperiksa: "+documentsError.message);
    const filePaths=(documents||[]).map(document=>document.file_path);
    if(filePaths.length){
      const {error:storageError}=await supabaseClient.storage.from("ikm-documentation").remove(filePaths);
      if(storageError)throw new Error("Foto dokumentasi gagal dihapus; kiriman belum dihapus: "+storageError.message);
      removedPhotoCount=filePaths.length;
    }
    const {data:deletedResponse,error:deleteError}=await supabaseClient.from("survey_responses").delete().eq("id",responseId).select("id").maybeSingle();
    if(deleteError){
      const detail=removedPhotoCount?"Foto dokumentasi telah dihapus, tetapi kiriman belum berhasil dihapus. ":"";
      throw new Error(detail+deleteError.message);
    }
    if(!deletedResponse){
      const detail=removedPhotoCount?"Foto dokumentasi telah dihapus, tetapi kiriman tidak ditemukan. ":"";
      throw new Error(detail+"Kiriman tidak dapat dihapus.");
    }
    if(!await loadAdminDashboard()){
      message("Kiriman berhasil dihapus, tetapi dashboard gagal dimuat ulang. Klik Muat ulang.",true);return;
    }
    message(`Kiriman ${respondentName} berhasil dihapus permanen bersama ${removedPhotoCount} foto.`);
  }catch(error){
    message("Penghapusan gagal: "+(error.message||"Kesalahan tidak diketahui."),true);
  }finally{button.disabled=false;}
}
async function renderResponsePhotos(responseIds,containerId,emptyId,countId,photoLimit){
  const container=$(containerId),empty=$(emptyId);container.replaceChildren();
  const ids=[...new Set(responseIds)];
  if(!ids.length){$(countId).textContent="0";show(empty);return;}
  const documents=[];
  for(let offset=0;offset<ids.length;offset+=100){
    const {data,error}=await supabaseClient.from("survey_documentations").select("id,survey_response_id,file_path,caption,created_at").in("survey_response_id",ids.slice(offset,offset+100)).order("created_at",{ascending:false}).limit(photoLimit);
    if(error)throw error;
    documents.push(...(data||[]));
  }
  documents.sort((a,b)=>new Date(b.created_at)-new Date(a.created_at));
  const latest=documents.slice(0,photoLimit);
  $(countId).textContent=String(latest.length);
  show(empty,!latest.length);
  if(!latest.length)return;
  const {data:signedUrls,error}=await supabaseClient.storage.from("ikm-documentation").createSignedUrls(latest.map(item=>item.file_path),3600);
  if(error)throw error;
  latest.forEach((photo,index)=>{
    const url=signedUrls?.[index]?.signedUrl;
    if(!url)throw new Error(`Tautan foto ${photo.file_path} tidak berhasil dibuat.`);
    const card=document.createElement("article");card.className="photo-card";
    const link=document.createElement("a");link.href=url;link.target="_blank";link.rel="noopener noreferrer";link.setAttribute("aria-label","Buka foto dokumentasi");
    const image=document.createElement("img");image.src=url;image.alt=photo.caption||"Dokumentasi survei";image.loading="lazy";
    const caption=document.createElement("p");caption.textContent=photo.caption||new Date(photo.created_at).toLocaleDateString("id-ID");
    link.append(image);card.append(link,caption);container.append(card);
  });
}
async function loadSurveyorDashboard(surveys){
  const status=$("surveyor-dashboard-status");
  status.textContent="Memuat ringkasan akun...";
  try{
    const responses=await fetchAllRows("survey_responses","id,survey_id,answers,created_at",query=>query.eq("surveyor_id",currentUser.id));
    responses.sort((a,b)=>new Date(b.created_at)-new Date(a.created_at));
    const scored=responses.map(response=>({response,score:calculateIkm(response.answers)})).filter(item=>item.score!==null);
    $("surveyor-published-count").textContent=String(surveys.length);
    $("surveyor-response-count").textContent=String(responses.length);
    $("surveyor-valid-count").textContent=String(scored.length);
    $("surveyor-ikm-average").textContent=scored.length?(scored.reduce((sum,item)=>sum+item.score,0)/scored.length).toFixed(2):"—";
    status.textContent="Ringkasan ini hanya memuat survei aktif dan kiriman akun Anda.";
    const history=$("surveyor-history");history.replaceChildren();
    show($("surveyor-history-empty"),!responses.length);
    const surveyNames=new Map(surveys.map(survey=>[survey.id,survey.title]));
    for(const response of responses.slice(0,50)){
      const row=document.createElement("tr");
      const surveyCell=document.createElement("td");surveyCell.textContent=surveyNames.get(response.survey_id)||"Survei tidak aktif atau tidak tersedia";
      const dateCell=document.createElement("td");dateCell.textContent=new Date(response.created_at).toLocaleString("id-ID");
      const resultCell=document.createElement("td");
      const score=calculateIkm(response.answers);resultCell.textContent=score===null?"Jawaban tersimpan":score.toFixed(2);
      row.append(surveyCell,dateCell,resultCell);history.append(row);
    }
    await renderResponsePhotos(responses.map(item=>item.id),"surveyor-photos","surveyor-photos-empty","surveyor-photo-count",12);
  }catch(error){
    const detail=error.message||"Kesalahan tidak diketahui.";
    status.textContent="Dashboard surveyor gagal dimuat: "+detail;
    message("Dashboard surveyor gagal dimuat: "+detail,true);
  }
}
 $("dashboard-refresh").addEventListener("click",loadAdminDashboard);
 $("dashboard-survey-filter").addEventListener("change",()=>renderAdminDashboard().catch(error=>{
   const detail=error.message||"Kesalahan tidak diketahui.";
   $("dashboard-status").textContent="Dashboard gagal dimuat: "+detail;
   message("Dashboard gagal dimuat: "+detail,true);
 }));
 $("dashboard-print").addEventListener("click",()=>{
   if(currentProfile?.role!=="admin"){message("Hanya admin yang dapat mencetak laporan.",true);return;}
   const selectedType=$("dashboard-survey-filter").value;
   const surveys=selectedType?adminSurveys.filter(survey=>survey.title===selectedType):adminSurveys;
   const printedAt=new Intl.DateTimeFormat("id-ID",{dateStyle:"long",timeStyle:"short"}).format(new Date());
   $("dashboard-print-meta").textContent=`${selectedType||"Semua survei"} • Dicetak: ${printedAt}`;
   window.print();
 });
async function loadSurveyorSurveys(){
  const {data,error}=await supabaseClient.from("surveys").select("id,title,description,questions,status").eq("status","published").order("created_at",{ascending:false});
  if(error){message(error.message,true);$("surveyor-dashboard-status").textContent="Survei gagal dimuat: "+error.message;return;}
  surveyorAvailableSurveys=data||[];
  updateSurveyorSurveyTypeOptions();
  renderSurveyorSurveys();
  await loadSurveyorDashboard(surveyorAvailableSurveys);
}
function updateSurveyorSurveyTypeOptions(){
  const select=$("surveyor-survey-type-filter"),previous=select.value;
  select.replaceChildren();
  const allOption=document.createElement("option");allOption.value="";allOption.textContent="Semua survei";select.append(allOption);
  for(const surveyType of SURVEY_TYPES){
    const option=document.createElement("option");option.value=surveyType.title;option.textContent=surveyType.title;select.append(option);
  }
  select.value=SURVEY_TYPES.some(surveyType=>surveyType.title===previous)?previous:"";
}
function renderSurveyorSurveys(){
  const selectedType=$("surveyor-survey-type-filter").value;
  const surveys=selectedType
    ?surveyorAvailableSurveys.filter(survey=>survey.title===selectedType)
    :surveyorAvailableSurveys;
  const container=$("surveyor-surveys");
  container.innerHTML=surveys.map(s=>`<div class="survey-card"><strong>${safeText(s.title)}</strong><p>${safeText(s.description)}</p><button type="button" data-open="${s.id}">Mulai Survei</button></div>`).join("")||`<p>${selectedType?`Belum ada survei aktif untuk ${safeText(selectedType)}.`:"Belum ada survei aktif."}</p>`;
  container.querySelectorAll("[data-open]").forEach(button=>button.addEventListener("click",()=>openSurvey(surveys.find(survey=>survey.id===button.dataset.open))));
}
$("surveyor-survey-type-filter").addEventListener("change",renderSurveyorSurveys);
function openSurvey(survey){
  activeSurvey=survey;capturedLocation=null;uploadedPhotos=[];
  $("form-title").textContent=survey.title;$("form-description").textContent=survey.description||"";
  const form=$("survey-form");form.innerHTML="";
  const respondentNameField=document.createElement("div");respondentNameField.className="question";
  const respondentNameLabel=document.createElement("label");respondentNameLabel.htmlFor="respondent-name";respondentNameLabel.textContent="Nama responden";
  const respondentName=document.createElement("input");respondentName.id="respondent-name";respondentName.type="text";respondentName.maxLength=150;respondentName.autocomplete="name";respondentName.required=true;
  respondentNameField.append(respondentNameLabel,respondentName);
  const respondentAddressField=document.createElement("div");respondentAddressField.className="question";
  const respondentAddressLabel=document.createElement("label");respondentAddressLabel.htmlFor="respondent-address";respondentAddressLabel.textContent="Alamat responden";
  const respondentAddress=document.createElement("textarea");respondentAddress.id="respondent-address";respondentAddress.rows=2;respondentAddress.maxLength=500;respondentAddress.autocomplete="street-address";respondentAddress.required=true;respondentAddress.placeholder="Masukkan alamat responden...";
  const respondentNote=document.createElement("p");respondentNote.className="muted";respondentNote.textContent="Nama dan alamat digunakan untuk pendataan survei. Pastikan responden mengetahui dan menyetujui pencatatan data ini.";
  respondentAddressField.append(respondentAddressLabel,respondentAddress,respondentNote);
  form.append(respondentNameField,respondentAddressField);
  (survey.questions||[]).forEach((q,i)=>{
    const div=document.createElement("div");div.className="question";
    const element=IKM_ELEMENTS.find(item=>item.id===q.elementId);
    const label=document.createElement("label");label.className="question-title";label.textContent=`${i+1}. ${element?element.name+": ":""}${q.text}${q.required?" *":""}`;
    div.append(label);
    if(q.type==="ikm-rating"&&element){
      const options=document.createElement("div");options.className="rating-options";
      IKM_RATINGS.forEach(rating=>{
        const optionLabel=document.createElement("label");optionLabel.className="rating-option";
        const input=document.createElement("input");input.type="radio";input.name=`${survey.id}-${element.id}`;input.value=String(rating.value);input.dataset.question=element.id;input.required=!!q.required;input.id=`rating-${survey.id}-${element.id}-${rating.value}`;
        const text=document.createElement("span");text.textContent=`${rating.value} — ${rating.label}`;
        optionLabel.htmlFor=input.id;optionLabel.append(input,text);options.append(optionLabel);
      });
      div.append(options);
    }else{
      const input=document.createElement("textarea");input.rows=2;input.name=q.id;input.dataset.question=q.id;input.required=!!q.required;input.placeholder="Tuliskan jawaban...";
      div.append(input);
    }
    form.append(div);
  });
  clearPhotoPreview();$("photo-input").value="";$("location-status").textContent="Lokasi belum direkam.";
  show($("survey-form-wrap"));window.scrollTo({top:$("survey-form-wrap").offsetTop,behavior:"smooth"});
}
$("photo-btn").addEventListener("click",()=>$("photo-input").click());
$("photo-input").addEventListener("change",async()=>{
  const files=[...$("photo-input").files];
  if(!files.length)return;
  const photoButton=$("photo-btn"),failures=[];
  photoButton.disabled=true;
  message("Mengompres foto...");
  try{
    for(const file of files){
      try{
        const compressed=await compressPhoto(file);
        uploadedPhotos.push(compressed);
        const url=URL.createObjectURL(compressed);photoPreviewUrls.push(url);
        const img=document.createElement("img");img.src=url;img.alt="Preview dokumentasi";img.loading="lazy";$("photo-preview").append(img);
      }catch(error){
        failures.push(`${file.name}: ${error.message||"Foto gagal diproses."}`);
      }
    }
  }finally{
    photoButton.disabled=false;$("photo-input").value="";
  }
  const details=failures.slice(0,3).join(" | ");
  const extra=failures.length>3?` dan ${failures.length-3} lainnya`:"";
  message(`${uploadedPhotos.length} foto siap diunggah.${failures.length?` Gagal memproses ${failures.length} foto: ${details}${extra}`:""}`,failures.length>0);
});
$("gps-btn").addEventListener("click",()=>{
  if(!navigator.geolocation){message("Browser tidak mendukung GPS.",true);return;}
  message("Meminta izin lokasi...");
  navigator.geolocation.getCurrentPosition(pos=>{
    capturedLocation={latitude:pos.coords.latitude,longitude:pos.coords.longitude,accuracy:pos.coords.accuracy,source:"gps",captured_at:new Date().toISOString()};
    $("location-status").textContent=`Lokasi direkam: ${capturedLocation.latitude.toFixed(6)}, ${capturedLocation.longitude.toFixed(6)} (akurasi ±${Math.round(capturedLocation.accuracy)} m)`;
    message("Lokasi berhasil direkam.");
  },err=>message("Lokasi gagal diperoleh. Periksa izin lokasi dan koneksi HTTPS. "+err.message,true),{enableHighAccuracy:true,timeout:15000,maximumAge:0});
});
$("map-btn").addEventListener("click",()=>{
  if(!capturedLocation){message("Rekam lokasi GPS terlebih dahulu.",true);return;}
  const {latitude,longitude}=capturedLocation;
  window.open(`https://www.google.com/maps?q=${latitude},${longitude}`,"_blank","noopener");
});
$("submit-survey-btn").addEventListener("click",async()=>{
  if(!activeSurvey){message("Pilih survei terlebih dahulu.",true);return;}
  const form=$("survey-form");if(!form.reportValidity())return;
  if(!confirm("Kirim survei ini? Setelah dikirim, data akan tersimpan."))return;
  message("Menyimpan survei...");
  const respondentName=$("respondent-name").value.trim();
  const respondentAddress=$("respondent-address").value.trim();
  const answers={};form.querySelectorAll("[data-question]").forEach(el=>{
    if(el.type==="radio"){if(el.checked)answers[el.dataset.question]=Number(el.value);}
    else answers[el.dataset.question]=el.value.trim();
  });
  const {data:response,error}=await supabaseClient.from("survey_responses").insert({
    survey_id:activeSurvey.id,surveyor_id:currentUser.id,respondent_name:respondentName,respondent_address:respondentAddress,answers,
    latitude:capturedLocation?.latitude??null,longitude:capturedLocation?.longitude??null,
    location_accuracy:capturedLocation?.accuracy??null,location_source:capturedLocation?.source??null
  }).select("id").single();
  if(error){message("Gagal menyimpan survei: "+error.message,true);return;}
  for(const file of uploadedPhotos){
    const ext=(file.name.split(".").pop()||"jpg").replace(/[^a-z0-9]/gi,"").toLowerCase();
    const path=`${currentUser.id}/${response.id}/${crypto.randomUUID()}.${ext}`;
    const {error:uploadError}=await supabaseClient.storage.from("ikm-documentation").upload(path,file,{contentType:file.type,upsert:false});
    if(uploadError){message("Jawaban tersimpan, tetapi upload foto gagal: "+uploadError.message,true);return;}
    const {error:metaError}=await supabaseClient.from("survey_documentations").insert({survey_response_id:response.id,file_path:path,caption:"Dokumentasi survei"});
    if(metaError){message("Jawaban tersimpan, metadata foto gagal: "+metaError.message,true);return;}
  }
  message("Survei berhasil dikirim dan disimpan.");
  uploadedPhotos=[];clearPhotoPreview();$("photo-input").value="";
  show($("survey-form-wrap"),false);
  if(currentProfile.role==="surveyor")await loadSurveyorSurveys();
});
(async()=>{const {data}=await supabaseClient.auth.getSession();await handleSession(data.session);})();

const installButton=$("install-app-btn");
const installHelp=$("install-help");
let pendingInstallPrompt=null;
const appIsInstalled=window.matchMedia("(display-mode: standalone)").matches||navigator.standalone===true;

if(appIsInstalled){
  show(installButton,false);
}
window.addEventListener("beforeinstallprompt",event=>{
  event.preventDefault();
  pendingInstallPrompt=event;
  if(!appIsInstalled)show(installButton);
});
installButton.addEventListener("click",async()=>{
  if(!pendingInstallPrompt){
    const isAppleMobile=/iPhone|iPad|iPod/i.test(navigator.userAgent)||(navigator.platform==="MacIntel"&&navigator.maxTouchPoints>1);
    const isAndroid=/Android/i.test(navigator.userAgent);
    installHelp.textContent=isAppleMobile
      ?"Untuk memasang di iPhone/iPad: buka situs ini di Safari, ketuk Bagikan, lalu pilih Tambahkan ke Layar Utama."
      :isAndroid
        ?"Untuk memasang di Android: buka situs ini di Chrome, ketuk menu ⋮, lalu pilih Install app atau Tambahkan ke layar utama."
        :"Gunakan menu browser dan pilih Install app atau Tambahkan ke layar utama.";
    show(installHelp);
    return;
  }
  show(installHelp,false);
  installButton.disabled=true;
  try{
    await pendingInstallPrompt.prompt();
    const choice=await pendingInstallPrompt.userChoice;
    if(choice.outcome==="accepted")message("Aplikasi berhasil dipasang.");
    pendingInstallPrompt=null;
    show(installButton,false);
  }catch(error){
    console.error("Gagal membuka proses pemasangan aplikasi:",error);
    message("Pemasangan belum berhasil. Coba lagi melalui menu browser.",true);
  }finally{
    installButton.disabled=false;
  }
});
window.addEventListener("appinstalled",()=>{
  pendingInstallPrompt=null;
  show(installButton,false);
  show(installHelp,false);
  message("Aplikasi berhasil dipasang.");
});

if("serviceWorker" in navigator&&location.protocol!=="file:"){
  window.addEventListener("load",()=>{
    navigator.serviceWorker.register("./service-worker.js").catch(error=>{
      console.error("Gagal mendaftarkan service worker PWA:",error);
    });
  });
}
