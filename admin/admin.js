const state = { token: sessionStorage.getItem('m306_admin_token') || '', bookings: [], visibleBookings: [], contacts: [] };
const $ = selector => document.querySelector(selector);
const loginView = $('#login-view');
const adminView = $('#admin-view');
const list = $('#booking-list');
const dialog = $('#details-dialog');
const cancelDialog = $('#cancel-dialog');
let cancellationBooking = null;

function euro(cents) { return (Number(cents || 0) / 100).toLocaleString('it-IT', { style: 'currency', currency: 'EUR' }); }
function parseDate(iso) { return iso ? new Date(`${iso}T12:00:00`) : null; }
function isoToday() { const now = new Date(); return `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}-${String(now.getDate()).padStart(2,'0')}`; }
function date(iso) { return iso ? new Intl.DateTimeFormat('it-IT', { day:'2-digit', month:'short', year:'numeric' }).format(parseDate(iso)) : '—'; }
function dateTime(value) { return value ? new Intl.DateTimeFormat('it-IT', { dateStyle:'medium', timeStyle:'short' }).format(new Date(value.replace(' ', 'T') + 'Z')) : '—'; }
function code(booking) { const parts=booking.id.split('-'); return booking.id.startsWith('M306-MAN-') ? `M306-MAN-${String(parts[2]||'').slice(0,6)}`.toUpperCase() : parts.slice(0,2).join('-').toUpperCase(); }
function escapeHtml(value='') { return String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#039;'); }
function statusLabel(status) { return ({CONFIRMED:'Confermata',HOLD:'In attesa',CANCELLED:'Annullata'})[status] || status; }
function sourceLabel(source){return ({ONLINE:'Online',DIRECT:'Diretta',BOOKING:'Booking',AIRBNB:'Airbnb',OTHER:'Altro',BLOCK:'Blocco'})[source]||source||'Online';}
function paymentLabel(status){return status==='UNPAID'?'Da pagare':'Pagato';}
function paymentMethodLabel(method){return ({BANK_TRANSFER:'Bonifico bancario',CASH:'Contanti',CARD:'Carta / PayPal',PLATFORM:'Tramite portale',OTHER:'Altro',UNSPECIFIED:'Da definire'})[method]||'Da definire';}
function guestName(b) { return `${b.first_name || ''} ${b.last_name || ''}`.trim(); }
function plural(value, singular, pluralWord) { return `${value} ${value === 1 ? singular : pluralWord}`; }
function csvCell(value) { const text=String(value ?? ''); return `"${text.replaceAll('"','""')}"`; }

async function api(path, options={}) {
  const response = await fetch(path, {
    ...options,
    headers: { 'Content-Type':'application/json', ...(state.token ? { Authorization:`Bearer ${state.token}` } : {}), ...(options.headers || {}) }
  });
  const data = await response.json().catch(() => ({}));
  if (response.status === 401 && path !== '/api/admin/login') logout();
  if (!response.ok) throw new Error(data.error || 'Operazione non riuscita.');
  return data;
}

function showAdmin() { loginView.hidden = true; adminView.hidden = false; setTodayLabel(); loadBookings().then(loadPricing); }
function logout() { state.token=''; state.contacts=[]; state.bookings=[]; state.visibleBookings=[]; $('#manual-form').reset(); if($('#manual-dialog').open) $('#manual-dialog').close(); sessionStorage.removeItem('m306_admin_token'); adminView.hidden=true; loginView.hidden=false; }
function notify(message) { const el=$('#notice'); el.textContent=message; el.hidden=false; setTimeout(()=>el.hidden=true,6000); }
function setTodayLabel(){ $('#today-label').textContent=new Intl.DateTimeFormat('it-IT',{weekday:'long',day:'numeric',month:'long',year:'numeric'}).format(new Date()); }

$('#login-form').addEventListener('submit', async event => {
  event.preventDefault(); const error=$('#login-error'); error.textContent='';
  const button=event.submitter; button.disabled=true;
  try { const data=await api('/api/admin/login',{method:'POST',body:JSON.stringify({password:$('#password').value})}); state.token=data.token; sessionStorage.setItem('m306_admin_token',data.token); $('#password').value=''; showAdmin(); }
  catch(err){ error.textContent=err.message; }
  finally{ button.disabled=false; }
});

async function loadBookings() {
  $('#loading').hidden=false; $('#empty').hidden=true; list.innerHTML='';
  try {
    const data=await api('/api/admin/bookings?status=ALL&contacts=1');
    state.bookings=data.bookings || [];
    state.contacts=Array.isArray(data.contacts)?data.contacts:state.bookings.filter(b=>b.status==='CONFIRMED'&&b.source!=='BLOCK');
    renderDashboard(data.stats || {});
    applyFilters();
  } catch(err){ notify(err.message); }
  finally{ $('#loading').hidden=true; }
}

function renderDashboard(serverStats) {
  const today=isoToday();
  const confirmed=state.bookings.filter(b=>b.status==='CONFIRMED');
  const paidConfirmed=confirmed.filter(b=>b.payment_status==='PAID');
  const holds=state.bookings.filter(b=>b.status==='HOLD').length;
  const cancelled=state.bookings.filter(b=>b.status==='CANCELLED').length;
  const checkins=confirmed.filter(b=>b.start_date===today);
  const checkouts=confirmed.filter(b=>b.end_date===today);
  const stays=confirmed.filter(b=>b.start_date<today && b.end_date>today);
  const upcoming=confirmed.filter(b=>b.start_date>=today).sort((a,b)=>a.start_date.localeCompare(b.start_date));
  const next=upcoming[0];
  const daysToNext=next ? Math.max(0,Math.round((parseDate(next.start_date)-parseDate(today))/86400000)) : null;

  $('#today-checkins').textContent=checkins.length;
  $('#today-checkouts').textContent=checkouts.length;
  $('#today-stays').textContent=stays.length;
  $('#today-checkins-names').textContent=checkins.length?checkins.map(guestName).join(', '):'Nessuno';
  $('#today-checkouts-names').textContent=checkouts.length?checkouts.map(guestName).join(', '):'Nessuno';
  $('#today-stays-names').textContent=stays.length?stays.map(guestName).join(', '):'Nessuno';
  $('#next-arrival-days').textContent=daysToNext===null?'—':daysToNext===0?'Oggi':daysToNext===1?'Domani':`${daysToNext} gg`;
  $('#next-arrival-name').textContent=next?`${guestName(next)} · ${date(next.start_date)}`:'Nessuna prenotazione futura';

  const now=new Date(); const year=now.getFullYear(); const month=now.getMonth();
  const monthStart=`${year}-${String(month+1).padStart(2,'0')}-01`;
  const nextMonth=new Date(year,month+1,1); const nextMonthIso=`${nextMonth.getFullYear()}-${String(nextMonth.getMonth()+1).padStart(2,'0')}-01`;
  const daysInMonth=new Date(year,month+1,0).getDate();
  const monthBookings=paidConfirmed.filter(b=>b.start_date>=monthStart && b.start_date<nextMonthIso);
  const monthRevenue=monthBookings.reduce((sum,b)=>sum+Number(b.amount_cents||0),0);
  const occupiedDates=new Set();
  for(const b of confirmed){
    let cursor=parseDate(b.start_date); const end=parseDate(b.end_date);
    while(cursor<end){
      if(cursor.getFullYear()===year && cursor.getMonth()===month) occupiedDates.add(`${cursor.getFullYear()}-${cursor.getMonth()+1}-${cursor.getDate()}`);
      cursor.setDate(cursor.getDate()+1);
    }
  }
  const occupancy=Math.round((occupiedDates.size/daysInMonth)*100);
  $('#stat-month-revenue').textContent=euro(monthRevenue);
  $('#stat-occupancy').textContent=`${occupancy}%`;
  $('#stat-occupied-nights').textContent=plural(occupiedDates.size,'notte occupata','notti occupate');
  $('#stat-upcoming').textContent=upcoming.length;
  $('#stat-revenue').textContent=euro(paidConfirmed.reduce((s,b)=>s+Number(b.amount_cents||0),0));
  $('#stat-total-confirmed').textContent=plural(paidConfirmed.length,'prenotazione pagata','prenotazioni pagate');
  $('#stat-hold-cancelled').textContent=`${holds} in attesa · ${cancelled} annullate`;
}

function applyFilters(){
  const query=$('#search').value.trim().toLowerCase();
  const status=$('#status-filter').value;
  const period=$('#period-filter').value;
  const today=isoToday();
  state.visibleBookings=state.bookings.filter(b=>{
    const haystack=`${guestName(b)} ${b.email} ${b.phone} ${b.id}`.toLowerCase();
    if(query && !haystack.includes(query)) return false;
    if(status!=='ALL' && b.status!==status) return false;
    if(period==='UPCOMING' && b.end_date<today) return false;
    if(period==='CURRENT' && !(b.start_date<=today && b.end_date>today)) return false;
    if(period==='PAST' && b.end_date>=today) return false;
    return true;
  }).sort((a,b)=>{
    if(period==='PAST') return b.start_date.localeCompare(a.start_date);
    const aPast=a.end_date<today, bPast=b.end_date<today;
    if(aPast!==bPast) return aPast?1:-1;
    return a.start_date.localeCompare(b.start_date);
  });
  renderBookings();
}

function renderBookings() {
  list.innerHTML=''; $('#empty').hidden=state.visibleBookings.length>0;
  $('#visible-count').textContent=plural(state.visibleBookings.length,'prenotazione','prenotazioni');
  const today=isoToday();
  for(const b of state.visibleBookings){
    const article=document.createElement('article');
    article.className=`booking-card ${b.end_date<today?'past-card':''}`;
    const periodText=b.status==='CONFIRMED' && b.start_date<=today && b.end_date>today?'In soggiorno':b.start_date===today?'Arrivo oggi':b.end_date===today?'Partenza oggi':'';
    article.innerHTML=`
      <div>
        <div class="guest-line"><span class="status ${b.status}">${statusLabel(b.status)}</span>${b.source&&b.source!=='ONLINE'?`<span class="source-pill">${escapeHtml(sourceLabel(b.source))}</span>`:''}${periodText?`<span class="period-pill">${periodText}</span>`:''}</div>
        <h3>${escapeHtml(guestName(b))}</h3><p class="code">${escapeHtml(code(b))}</p>
      </div>
      <div><strong>${date(b.start_date)} → ${date(b.end_date)}</strong><p>${plural(b.nights,'notte','notti')} · ${plural(b.guests,'ospite','ospiti')}</p></div>
      <div class="booking-contact"><div class="amount">${euro(b.amount_cents)}</div><p class="contact">${escapeHtml(b.email)}</p></div>
      <button class="secondary" data-id="${escapeHtml(b.id)}">Apri</button>`;
    article.querySelector('button').addEventListener('click',()=>openDetails(b.id)); list.append(article);
  }
}

function detail(label,value,html=false){return `<div class="detail"><span>${label}</span><strong>${html?value:escapeHtml(value ?? '—')}</strong></div>`;}
function openDetails(id){
  const b=state.bookings.find(item=>item.id===id); if(!b)return;
  const cleanPhone=String(b.phone||'').replace(/[^+\d]/g,'');
  $('#dialog-title').textContent=`${code(b)} · ${guestName(b)}`;
  $('#dialog-content').innerHTML=`<span class="status ${b.status}">${statusLabel(b.status)}</span><div class="detail-grid">
    ${detail('Ospite',guestName(b))}${detail('Soggiorno',`${date(b.start_date)} → ${date(b.end_date)}`)}
    ${detail('Email',`<a href="mailto:${escapeHtml(b.email)}">${escapeHtml(b.email)}</a>`,true)}
    ${detail('Telefono',`<a href="tel:${escapeHtml(cleanPhone)}">${escapeHtml(b.phone)}</a>`,true)}
    ${detail('Notti / ospiti',`${b.nights} / ${b.guests}`)}${detail('Totale',euro(b.amount_cents))}
    ${detail('Creata',dateTime(b.created_at))}${detail('Confermata',dateTime(b.confirmed_at))}
    ${detail('Origine',sourceLabel(b.source))}${detail('Stato pagamento',paymentLabel(b.payment_status))}
    ${detail('Modalità pagamento',paymentMethodLabel(b.payment_method))}${detail('Pagamento entro',b.payment_due_date?date(b.payment_due_date):'—')}
    ${detail('Causale bonifico',b.payment_reference||'Automatica')}
    ${detail('Ordine PayPal',b.paypal_order_id)}${detail('Capture PayPal',b.paypal_capture_id)}
  </div>${b.receipt_name||b.receipt_address||b.receipt_tax_id?`<h3>Dati per ricevuta</h3><div class="notes"><strong>${escapeHtml(b.receipt_name||'')}</strong>${b.receipt_address?`<br>${escapeHtml(b.receipt_address)}`:''}${b.receipt_tax_id?`<br>C.F. / P. IVA: ${escapeHtml(b.receipt_tax_id)}`:''}</div>`:''}${b.notes?`<h3>Note</h3><div class="notes">${escapeHtml(b.notes)}</div>`:''}`;
  const actions=$('#dialog-actions'); actions.innerHTML='';
  actions.append(makeButton('Chiudi','secondary',()=>dialog.close()));
  if(cleanPhone) actions.append(makeLink('Scrivi su WhatsApp',`https://wa.me/${cleanPhone.replace('+','')}?text=${encodeURIComponent(`Ciao ${b.first_name}, ti contatto in merito alla prenotazione ${code(b)} presso Marconi306.`)}`,'whatsapp'));
  if(b.status==='CONFIRMED') actions.append(makeButton('Scarica PDF','secondary',()=>openBookingConfirmation(b)));
  if(b.status==='CONFIRMED' && b.email && b.source==='ONLINE') actions.append(makeButton('Reinvia email','secondary',()=>resendEmails(b.id)));
  if(b.status==='CONFIRMED' && String(b.id).startsWith('M306-MAN')) actions.append(makeButton('Modifica','secondary',()=>openManualDialog(b)));
  if(b.status!=='CANCELLED') actions.append(makeButton('Annulla e libera date','danger',()=>cancelBooking(b)));
  dialog.showModal();
}
function makeButton(text,className,handler){const button=document.createElement('button');button.textContent=text;button.className=className;button.addEventListener('click',handler);return button;}
function makeLink(text,href,className){const link=document.createElement('a');link.textContent=text;link.href=href;link.target='_blank';link.rel='noopener';link.className=className;return link;}
function confirmationDate(iso){return iso?new Intl.DateTimeFormat('it-IT',{weekday:'long',day:'2-digit',month:'2-digit',year:'numeric'}).format(parseDate(iso)):'—';}
// Confirmation PDF: local A4 rendering; the preview uses the same JPEG as the PDF.
function confirmationPdfBlob(jpeg,width,height){
  const parts=[], offsets=[0]; let length=0;
  const encoder=new TextEncoder();
  const add=part=>{const bytes=typeof part==='string'?encoder.encode(part):part;parts.push(bytes);length+=bytes.length;};
  const object=(n,body)=>{offsets[n]=length;add(n+' 0 obj\n'+body+'\nendobj\n');};
  add('%PDF-1.4\n');
  object(1,'<< /Type /Catalog /Pages 2 0 R >>');
  object(2,'<< /Type /Pages /Kids [3 0 R] /Count 1 >>');
  object(3,'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.28 841.89] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>');
  offsets[4]=length;
  add('4 0 obj\n<< /Type /XObject /Subtype /Image /Width '+width+' /Height '+height+' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length '+jpeg.length+' >>\nstream\n');
  add(jpeg);add('\nendstream\nendobj\n');
  const stream='q\n595.28 0 0 841.89 0 0 cm\n/Im0 Do\nQ\n';
  object(5,'<< /Length '+encoder.encode(stream).length+' >>\nstream\n'+stream+'endstream');
  const xref=length;
  add('xref\n0 6\n0000000000 65535 f \n');
  for(let n=1;n<=5;n++)add(String(offsets[n]).padStart(10,'0')+' 00000 n \n');
  add('trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF\n');
  return new Blob(parts,{type:'application/pdf'});
}
async function renderConfirmationPage(popup,sheet){
  const doc=popup.document;
  if(doc.fonts)await doc.fonts.ready;
  await Promise.all(Array.from(sheet.querySelectorAll('img')).map(async img=>{
    if(img.decode)await img.decode();
    else if(!img.complete)await new Promise((resolve,reject)=>{img.addEventListener('load',resolve,{once:true});img.addEventListener('error',reject,{once:true});});
    if(!img.naturalWidth)throw new Error('Logo non disponibile.');
  }));
  const origin=sheet.getBoundingClientRect();
  const pageWidth=210*96/25.4,pageHeight=297*96/25.4;
  const canvas=doc.createElement('canvas');
  canvas.width=Math.round(pageWidth*3);canvas.height=Math.round(pageHeight*3);
  const ctx=canvas.getContext('2d',{alpha:false});
  if(!ctx)throw new Error('Esportazione grafica non disponibile.');
  ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);
  ctx.scale(canvas.width/pageWidth,canvas.height/pageHeight);
  const fit=Math.min(1,pageWidth/origin.width,pageHeight/Math.max(origin.height,sheet.scrollHeight));
  ctx.translate((pageWidth-origin.width*fit)/2,0);ctx.scale(fit,fit);
  const local=r=>({x:r.left-origin.left,y:r.top-origin.top,w:r.width,h:r.height});
  const style=el=>popup.getComputedStyle(el);
  const shape=(r,radius)=>{
    ctx.beginPath();
    if(radius>0&&typeof ctx.roundRect==='function')ctx.roundRect(r.x,r.y,r.w,r.h,Math.min(radius,r.w/2,r.h/2));
    else ctx.rect(r.x,r.y,r.w,r.h);
  };
  const visibleColor=c=>c&&c!=='transparent'&&c!=='rgba(0, 0, 0, 0)';
  function drawText(node){
    const value=node.nodeValue||'';
    if(!value.trim())return;
    const css=style(node.parentElement), range=doc.createRange();
    ctx.save();ctx.font=css.fontStyle+' '+css.fontWeight+' '+css.fontSize+' '+css.fontFamily;
    ctx.fillStyle=css.color;ctx.textBaseline='alphabetic';ctx.textAlign='left';
    const spacing=parseFloat(css.letterSpacing)||0;
    if('letterSpacing' in ctx)ctx.letterSpacing=spacing+'px';
    const metrics=ctx.measureText('Mg');
    const ascent=metrics.fontBoundingBoxAscent||parseFloat(css.fontSize)*.8;
    const descent=metrics.fontBoundingBoxDescent||parseFloat(css.fontSize)*.2;
    let first=-1,last=-1,lineY=0;
    function flush(){
      if(first<0)return;
      range.setStart(node,first);range.setEnd(node,last);
      const r=local(range.getBoundingClientRect());
      const text=value.slice(first,last).replace(/[\r\n\t]/g,' ');
      const baseline=r.y+(r.h-ascent-descent)/2+ascent;
      if(spacing&&!("letterSpacing" in ctx)){
        let x=r.x;for(const letter of text){ctx.fillText(letter,x,baseline);x+=ctx.measureText(letter).width+spacing;}
      }else ctx.fillText(text,r.x,baseline);
      first=-1;last=-1;
    }
    for(let i=0;i<value.length;){
      const size=value.codePointAt(i)>65535?2:1;
      range.setStart(node,i);range.setEnd(node,i+size);
      const r=range.getBoundingClientRect();
      if(r.width>0&&r.height>0){
        if(first>=0&&Math.abs(r.top-lineY)>.5)flush();
        if(first<0){first=i;lineY=r.top;}
        last=i+size;
      }
      i+=size;
    }
    flush();ctx.restore();
  }
  function drawElement(el){
    const css=style(el);
    if(css.display==='none'||css.visibility==='hidden')return;
    const r=local(el.getBoundingClientRect());
    if(!r.w||!r.h)return;
    const radius=parseFloat(css.borderTopLeftRadius)||0;
    ctx.save();
    if(visibleColor(css.backgroundColor)){shape(r,radius);ctx.fillStyle=css.backgroundColor;ctx.fill();}
    if(css.overflowX==='hidden'||css.overflowY==='hidden'){shape(r,radius);ctx.clip();}
    if(el.tagName==='IMG'){
      const k=Math.min(r.w/el.naturalWidth,r.h/el.naturalHeight);
      const w=el.naturalWidth*k,h=el.naturalHeight*k;
      ctx.drawImage(el,r.x+(r.w-w)/2,r.y+(r.h-h)/2,w,h);
    }else{
      for(const node of el.childNodes){
        if(node.nodeType===3)drawText(node);
        else if(node.nodeType===1)drawElement(node);
      }
    }
    const sides=['Top','Right','Bottom','Left'];
    const widths=sides.map(side=>parseFloat(css['border'+side+'Width'])||0);
    if(radius&&widths[0]>0&&widths.every(w=>w===widths[0])){
      const w=widths[0];shape({x:r.x+w/2,y:r.y+w/2,w:r.w-w,h:r.h-w},Math.max(0,radius-w/2));
      ctx.strokeStyle=css.borderTopColor;ctx.lineWidth=w;ctx.stroke();
    }else{
      const edges=[[r.x,r.y,r.w,widths[0]],[r.x+r.w-widths[1],r.y,widths[1],r.h],[r.x,r.y+r.h-widths[2],r.w,widths[2]],[r.x,r.y,widths[3],r.h]];
      sides.forEach((side,i)=>{if(widths[i]){ctx.fillStyle=css['border'+side+'Color'];ctx.fillRect(...edges[i]);}});
    }
    ctx.restore();
  }
  drawElement(sheet);
  const jpeg=await new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(new Error('Impossibile creare il documento.')),'image/jpeg',.98));
  const pdf=confirmationPdfBlob(new Uint8Array(await jpeg.arrayBuffer()),canvas.width,canvas.height);
  return {jpeg,pdf};
}
function prepareConfirmationDownload(popup,pdfFileName){
  const doc=popup.document, sheet=doc.querySelector('.sheet'),button=doc.querySelector('.download'),status=doc.querySelector('.export-status');
  let file=null,preparing=false;
  async function prepare(){
    if(preparing||file)return;
    preparing=true;button.disabled=true;button.textContent='Preparazione PDF…';status.textContent='';
    try{
      const result=await renderConfirmationPage(popup,sheet);
      if(popup.closed)return;
      const preview=doc.createElement('img');preview.className='pdf-preview';preview.alt='Anteprima della conferma di prenotazione in formato A4';
      preview.src=popup.URL.createObjectURL(result.jpeg);
      sheet.after(preview);
      try{await preview.decode();}catch(err){preview.remove();popup.URL.revokeObjectURL(preview.src);throw err;}
      sheet.hidden=true;file=result.pdf;button.textContent='Scarica PDF';
      status.textContent='PDF A4 pronto';
    }catch(err){
      if(!popup.closed){status.textContent='Impossibile preparare il PDF. Riprova.';button.textContent='Riprova';}
    }finally{preparing=false;if(!popup.closed)button.disabled=false;}
  }
  button.addEventListener('click',()=>{
    if(!file){prepare();return;}
    const url=popup.URL.createObjectURL(file),a=doc.createElement('a');
    a.href=url;a.download=pdfFileName+'.pdf';doc.body.append(a);a.click();a.remove();
    popup.setTimeout(()=>popup.URL.revokeObjectURL(url),60000);
  });
  prepare();
}

function openBookingConfirmation(b){
  const popup=window.open('','_blank');
  if(!popup){alert('Il browser ha bloccato la finestra della conferma. Consenti i popup per marconi306.it e riprova.');return;}
  const guest=escapeHtml(guestName(b)), reference=escapeHtml(code(b));
  const fileGuest=guestName(b).trim().replace(/\s+/g,'_').replace(/[^A-Za-zÀ-ÿ0-9_-]/g,'');
  const [fileYear,fileMonth,fileDay]=String(b.start_date||'').split('-');
  const pdfFileName=`Conferma_prenotazione_Marconi306_${fileGuest}_${fileDay}-${fileMonth}-${fileYear}`;
  const checkin=escapeHtml(confirmationDate(b.start_date)), checkout=escapeHtml(confirmationDate(b.end_date));
  const stayCents=Number(b.amount_cents||0);
  let taxNights=0;
  for(let day=parseDate(b.start_date),end=parseDate(b.end_date);day<end&&taxNights<5;day.setDate(day.getDate()+1)){
    const month=day.getMonth()+1;
    if(month>=4&&month<=10)taxNights++;
  }
  const taxCents=taxNights*Number(b.guests||0)*100, totalCents=stayCents+taxCents;
  const taxDescription=taxCents?`€ 1,00 × ${b.guests} ${b.guests===1?'persona':'persone'} × ${taxNights} ${taxNights===1?'notte':'notti'}`:'Non dovuta nel periodo novembre-marzo';
  const taxPayment=taxCents?`${euro(taxCents)} da corrispondere separatamente in struttura`:'Non dovuta nel periodo novembre-marzo';
  const nightlyCents=b.nights?Math.round(stayCents/Number(b.nights)):stayCents;
  const paid=b.payment_status==='PAID';
  const fallbackCash=/contant/i.test(String(b.notes||''));
  const paymentMethod=b.payment_method&&b.payment_method!=='UNSPECIFIED'?b.payment_method:(fallbackCash?'CASH':'UNSPECIFIED');
  const methodText=paymentMethodLabel(paymentMethod);
  let paymentText=paid?`Pagamento ricevuto${paymentMethod!=='UNSPECIFIED'?` tramite ${methodText.toLowerCase()}`:''}`:`Pagamento da concordare di ${euro(stayCents)}`;
  if(!paid&&paymentMethod==='BANK_TRANSFER')paymentText=`Bonifico bancario anticipato di ${euro(stayCents)}`;
  if(!paid&&paymentMethod==='CASH')paymentText=`Contanti in struttura di ${euro(stayCents)}`;
  if(!paid&&paymentMethod==='CARD')paymentText=`Pagamento con carta / PayPal di ${euro(stayCents)}`;
  if(!paid&&paymentMethod==='PLATFORM')paymentText=`Pagamento tramite portale di ${euro(stayCents)}`;
  const bankReference=escapeHtml(b.payment_reference||('Pernottamento n. '+b.nights+' '+(b.nights===1?'notte':'notti')+' presso Marconi306'));
  const bankRows=!paid&&paymentMethod==='BANK_TRANSFER'?'<div class="row"><b>IBAN</b><span>IT32O0306234210000002791397</span></div><div class="row"><b>Intestatario</b><span>Simone Piga</span></div><div class="row"><b>Causale</b><span>'+bankReference+'</span></div>':'';
  const dueRow=b.payment_due_date?'<div class="row"><b>Pagamento entro</b><span>'+escapeHtml(confirmationDate(b.payment_due_date))+'</span></div>':'';
  const receiptRows=(b.receipt_name||b.receipt_address||b.receipt_tax_id)?'<h2>DATI PER RICEVUTA</h2><section class="pay">'+(b.receipt_name?'<div class="row"><b>Intestatario</b><span>'+escapeHtml(b.receipt_name)+'</span></div>':'')+(b.receipt_address?'<div class="row"><b>Indirizzo</b><span>'+escapeHtml(b.receipt_address)+'</span></div>':'')+(b.receipt_tax_id?'<div class="row"><b>C.F. / P. IVA</b><span>'+escapeHtml(b.receipt_tax_id)+'</span></div>':'')+'</section>':'';
  // Keep meaningful custom notes, but never repeat the standard booking disclaimer.
  const customNotes=String(b.notes||'')
    .replace(/La presente conferma attesta la prenotazione del soggiorno presso Marconi306 per il periodo e la tariffa sopra indicati\.?/gi,'')
    .replace(/La camera è riservata esclusivamente agli ospiti indicati; non è consentito organizzare feste né invitare persone esterne\.?/gi,'').trim();
  const extraNotes=customNotes?'<h2>NOTE DELLA PRENOTAZIONE</h2><p class="booking-note">'+escapeHtml(customNotes)+'</p>':'';
  popup.document.write(`<!doctype html><html lang="it"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${pdfFileName}</title><style>
    @page{size:A4;margin:0}
    *{box-sizing:border-box}
    body{margin:0;background:#eeece6;color:#183f35;font-family:Inter,ui-sans-serif,-apple-system,BlinkMacSystemFont,"Segoe UI",Arial,sans-serif;font-size:13px;line-height:1.45}
    .actions{position:sticky;z-index:5;top:0;display:flex;justify-content:flex-end;gap:10px;padding:14px 22px;background:rgba(238,236,230,.94);border-bottom:1px solid #d8d4ca;backdrop-filter:blur(8px)}
    .actions button{appearance:none;border:1px solid #164c3d;border-radius:10px;padding:10px 18px;font:700 14px/1 inherit;cursor:pointer}
    .actions .download{background:#164c3d;color:#fff;box-shadow:0 4px 12px rgba(22,76,61,.18)}
    .actions .close{background:#fff;color:#164c3d}
    .sheet{width:210mm;min-height:297mm;margin:28px auto 42px;padding:8mm 16mm;background:#fff;box-shadow:0 14px 40px rgba(38,45,41,.14);border-radius:3px;color:#303530;font-size:11.5px}
    header{text-align:center;break-inside:avoid}.logo{width:105px;height:105px;object-fit:contain}.business{font-weight:700;color:#164c3d}.meta{color:#69736e;font-size:9.5px}.rule{height:1px;background:#829a86;margin:9px 0 10px}
    h1{text-align:center;font-family:Georgia,"Times New Roman",serif;color:#164c3d;font-size:21px;letter-spacing:.3px;margin:0 0 10px}
    h2{font-size:10.5px;color:#718878;letter-spacing:1.1px;margin:10px 8px 5px;break-after:avoid;page-break-after:avoid}
    .info,.pay{overflow:hidden;border:1px solid #d1d4cf;border-radius:8px;break-inside:avoid;page-break-inside:avoid}
    .row{display:grid;grid-template-columns:32% 68%;min-height:27px;border-bottom:1px solid #dfe1dd;align-items:center}.row:last-child{border-bottom:0}
    .row b{height:100%;display:flex;align-items:center;background:#f4f1eb;padding:5px 8px;color:#164c3d}.row span{padding:5px 8px}
    .charge{display:grid;grid-template-columns:1fr auto;align-items:center;padding:7px 9px;margin-top:4px;break-inside:avoid;page-break-inside:avoid}.charge.highlight{background:#f4f1eb;border-radius:8px}.charge.total{border-top:1px solid #829a86;border-bottom:1px solid #829a86;font-weight:700;color:#164c3d}
    .sub{font-size:9.5px;margin-top:1px;color:#69736e}.amount{font-weight:700;font-size:13px}.booking-note{font-size:10px;margin:3px 8px 7px}.note{font-size:9.5px;color:#69736e;margin:3px 8px}.footer{border-top:1px solid #829a86;text-align:center;color:#777;font-size:8.5px;margin-top:9px;padding-top:5px;break-inside:avoid;page-break-inside:avoid}
    .sheet[hidden]{display:none!important}.pdf-preview{display:block;width:210mm;max-width:calc(100% - 24px);height:auto;margin:28px auto 42px;box-shadow:0 14px 40px rgba(38,45,41,.14);border-radius:3px}.export-status{margin-right:auto;align-self:center;font-size:12px;color:#164c3d}.download:disabled{opacity:.65;cursor:wait}.booking-note{white-space:pre-wrap;overflow-wrap:anywhere}.row span{overflow-wrap:anywhere}
    @media print{body{background:#fff}.actions{display:none}.sheet{width:210mm;min-height:0;margin:0;padding:8mm 16mm;box-shadow:none;border-radius:0}.info,.pay,.charge,.footer{break-inside:avoid;page-break-inside:avoid}}
  </style></head><body><nav class="actions"><span class="export-status" role="status" aria-live="polite"></span><button class="close" onclick="window.close()">Chiudi</button><button class="download" type="button" disabled>Preparazione PDF…</button></nav><main class="sheet"><header><img class="logo" src="/assets/logo/marconi306-logo.png"><div class="business">Locazione turistica privata non imprenditoriale</div><div class="meta">Via Guglielmo Marconi, 306 - 308 · 09045 Quartu Sant'Elena (CA)</div><div class="meta">Locatore: <b>Simone Piga</b> · C.F. <b>PGISMN86T22B354P</b> · marconi306.it</div></header><div class="rule"></div><h1>CONFERMA DI PRENOTAZIONE</h1><section class="info"><div class="row"><b>Ospite</b><span>${guest}</span></div><div class="row"><b>Numero ospiti</b><span>${b.guests} ${b.guests===1?'persona':'persone'}</span></div><div class="row"><b>Check-in</b><span>${checkin}</span></div><div class="row"><b>Check-out</b><span>${checkout}</span></div><div class="row"><b>Durata</b><span>${b.nights} ${b.nights===1?'notte':'notti'}</span></div><div class="row"><b>Tariffa</b><span>${euro(nightlyCents)} / notte</span></div></section><div class="charge highlight"><div>Corrispettivo soggiorno<div class="sub">${euro(nightlyCents)} × ${b.nights} ${b.nights===1?'notte':'notti'}</div></div><div class="amount">${euro(stayCents)}</div></div><div class="charge"><div>Tassa di soggiorno<div class="sub">${taxDescription}</div></div><div>${euro(taxCents)}</div></div><div class="charge total"><div>Totale complessivo</div><div class="amount">${euro(totalCents)}</div></div><h2>MODALITÀ DI PAGAMENTO</h2><section class="pay"><div class="row"><b>Pagamento</b><span>${paymentText}</span></div>${bankRows}${dueRow}<div class="row"><b>Tassa di soggiorno</b><span>${taxPayment}</span></div></section>${receiptRows}${extraNotes}<h2>NOTE</h2><p class="note">La presente conferma attesta la prenotazione del soggiorno presso Marconi306 per il periodo e la tariffa sopra indicati. La camera è riservata esclusivamente agli ospiti indicati; non è consentito organizzare feste né invitare persone esterne.</p><div class="footer">Marconi306 · Via Guglielmo Marconi, 306 - 308 · 09045 Quartu Sant'Elena (CA) · marconi306.it</div></main></body></html>`);
  popup.document.close();
  popup.focus();
  prepareConfirmationDownload(popup,pdfFileName);
}
const cancellationPreviews={
  overlap:'A causa della contemporanea conferma di un’altra prenotazione per le stesse date, la prenotazione dell’ospite è risultata successiva. Verranno comunicate le scuse e il rimborso integrale da effettuare separatamente.',
  guest_request:'L’email confermerà che la prenotazione è stata annullata su richiesta dell’ospite e che l’eventuale rimborso sarà calcolato secondo le condizioni accettate.',
  property_issue:'L’email comunicherà che un imprevisto della struttura impedisce il soggiorno e che l’importo dovrà essere rimborsato integralmente.'
};
function updateCancellationPreview(){
  $('#cancel-copy-preview').textContent=cancellationPreviews[$('#cancel-reason').value]||'';
}
function cancelBooking(b){
  cancellationBooking=b;
  $('#cancel-booking-summary').textContent=`${code(b)} · ${guestName(b)} · ${date(b.start_date)} → ${date(b.end_date)}`;
  $('#cancel-reason').value='overlap';
  $('#cancel-send-email').checked=Boolean(b.email);
  updateCancellationPreview();
  dialog.close();
  cancelDialog.showModal();
}
$('#cancel-reason').addEventListener('change',updateCancellationPreview);
$('#close-cancel-dialog').addEventListener('click',()=>cancelDialog.close());
$('#cancel-back').addEventListener('click',()=>cancelDialog.close());
$('#cancel-form').addEventListener('submit',async event=>{
  event.preventDefault();
  if(!cancellationBooking)return;
  const button=event.submitter; button.disabled=true;
  try{
    const result=await api('/api/admin/cancel',{method:'POST',body:JSON.stringify({
      id:cancellationBooking.id,
      reason:$('#cancel-reason').value,
      sendEmail:$('#cancel-send-email').checked
    })});
    cancelDialog.close();
    notify(result.message);
    cancellationBooking=null;
    await loadBookings();
  }catch(err){alert(err.message);}
  finally{button.disabled=false;}
});
async function resendEmails(id){
  if(!confirm('Reinviare la conferma all’ospite e la notifica all’host?'))return;
  try{const result=await api('/api/admin/resend',{method:'POST',body:JSON.stringify({id})});notify(`Email inviate: ${result.sent}. Errori: ${result.failed}.`);dialog.close();}
  catch(err){alert(err.message);}
}
function exportCsv(){
  if(!state.visibleBookings.length){notify('Non ci sono prenotazioni da esportare.');return;}
  const rows=[['Codice','Stato','Nome','Cognome','Email','Telefono','Check-in','Check-out','Notti','Ospiti','Totale EUR','Note','ID ordine PayPal','ID acquisizione PayPal','Origine','Pagamento']];
  for(const b of state.visibleBookings) rows.push([code(b),statusLabel(b.status),b.first_name,b.last_name,b.email,b.phone,b.start_date,b.end_date,b.nights,b.guests,(Number(b.amount_cents||0)/100).toFixed(2),b.notes||'',b.paypal_order_id||'',b.paypal_capture_id||'',sourceLabel(b.source),paymentLabel(b.payment_status)]);
  const csv='\uFEFF'+rows.map(row=>row.map(csvCell).join(';')).join('\r\n');
  const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));
  const a=document.createElement('a');a.href=url;a.download=`marconi306-prenotazioni-${isoToday()}.csv`;document.body.append(a);a.click();a.remove();URL.revokeObjectURL(url);
}


const manualDialog=$('#manual-dialog');

/* Rubrica ricavata dalle prenotazioni confermate, senza copie sul dispositivo. */
function contactText(value){return String(value??'').trim();}
function contactKey(value){return contactText(value).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('it-IT').replace(/\s+/g,' ');}
function contactProfiles(rows,kind){
  const fields=kind==='guest'?['email','phone']:['receipt_address','receipt_tax_id'];
  const names=kind==='guest'?['first_name','last_name']:['receipt_name'];
  const profiles=[];
  for(const row of rows){
    if(!names.every(key=>contactText(row[key])))continue;
    const profile=Object.fromEntries([...names,...fields].map(key=>[key,contactText(row[key])]));
    const sameName=other=>names.every(key=>contactKey(other[key])===contactKey(profile[key]));
    // Prefer a complete compatible profile to an older/incomplete duplicate;
    // never combine non-matching contact or fiscal fields from different people.
    const covers=(a,b)=>fields.every(key=>!b[key]||contactKey(a[key])===contactKey(b[key]));
    if(profiles.some(other=>sameName(other)&&covers(other,profile)))continue;
    for(let i=profiles.length-1;i>=0;i--)if(sameName(profiles[i])&&covers(profile,profiles[i]))profiles.splice(i,1);
    profiles.push(profile);
  }
  return profiles;
}
function contactMatches(rows,kind,query){
  const q=contactKey(query); if(!q)return [];
  return contactProfiles(rows,kind).map(profile=>{
    const title=kind==='guest'?guestName(profile):profile.receipt_name;
    const detail=kind==='guest'?[profile.email,profile.phone].filter(Boolean).join(' · '):[profile.receipt_address,profile.receipt_tax_id].filter(Boolean).join(' · ');
    const key=contactKey(title), searchable=contactKey(title+' '+detail);
    return {profile,title,detail,rank:key.startsWith(q)?0:key.includes(q)?1:2,match:q.split(' ').every(word=>searchable.includes(word))};
  }).filter(item=>item.match).sort((a,b)=>a.rank-b.rank).slice(0,8);
}
function applyContact(kind,profile){
  const fields=kind==='guest'
    ? {'manual-first-name':'first_name','manual-last-name':'last_name','manual-email':'email','manual-phone':'phone'}
    : {'manual-receipt-name':'receipt_name','manual-receipt-address':'receipt_address','manual-receipt-tax-id':'receipt_tax_id'};
  for(const [id,key] of Object.entries(fields))document.getElementById(id).value=profile[key]||'';
}
function initContactSuggestions(id,kind){
  const input=document.getElementById(id),label=input.closest('label');
  const wrapper=document.createElement('div');wrapper.className='contact-suggest'+(label.classList.contains('manual-wide')?' manual-wide':'');
  label.before(wrapper);wrapper.append(label);
  const menu=document.createElement('div');menu.className='contact-suggest-menu';menu.id=id+'-suggestions';menu.hidden=true;menu.setAttribute('role','listbox');menu.setAttribute('aria-label',kind==='guest'?'Ospiti già registrati':'Intestatari già registrati');wrapper.append(menu);
  input.autocomplete='off';input.setAttribute('role','combobox');input.setAttribute('aria-autocomplete','list');input.setAttribute('aria-controls',menu.id);input.setAttribute('aria-expanded','false');
  let matches=[],active=-1;
  function close(){menu.hidden=true;menu.replaceChildren();active=-1;matches=[];input.setAttribute('aria-expanded','false');input.removeAttribute('aria-activedescendant');}
  function choose(index){if(!matches[index])return;applyContact(kind,matches[index].profile);close();input.focus();}
  function highlight(index){active=index;[...menu.children].forEach((option,i)=>option.setAttribute('aria-selected',String(i===index)));if(index>=0){input.setAttribute('aria-activedescendant',menu.children[index].id);menu.children[index].scrollIntoView({block:'nearest'});}else input.removeAttribute('aria-activedescendant');}
  function render(){
    close();if($('#manual-source').value==='BLOCK')return;
    matches=contactMatches(state.contacts,kind,input.value);if(!matches.length)return;
    for(const [i,item] of matches.entries()){
      const option=document.createElement('button');option.type='button';option.className='contact-suggest-option';option.id=menu.id+'-'+i;option.tabIndex=-1;option.setAttribute('role','option');option.setAttribute('aria-selected','false');
      const title=document.createElement('strong');title.textContent=item.title;option.append(title);
      if(item.detail){const detail=document.createElement('small');detail.textContent=item.detail;option.append(detail);}
      option.addEventListener('pointerdown',event=>event.preventDefault());option.addEventListener('click',()=>choose(i));menu.append(option);
    }
    menu.hidden=false;input.setAttribute('aria-expanded','true');
  }
  input.addEventListener('input',render);
  input.addEventListener('keydown',event=>{
    if(event.key==='ArrowDown'&&menu.hidden)render();
    if(menu.hidden)return;
    if(event.key==='ArrowDown'||event.key==='ArrowUp'){event.preventDefault();highlight(active<0?(event.key==='ArrowDown'?0:matches.length-1):(active+(event.key==='ArrowDown'?1:-1)+matches.length)%matches.length);}
    else if(event.key==='Enter'&&active>=0){event.preventDefault();choose(active);}
    else if(event.key==='Escape'){event.preventDefault();event.stopPropagation();close();}
  });
  wrapper.addEventListener('focusout',event=>{if(!wrapper.contains(event.relatedTarget))close();});
  manualDialog.addEventListener('close',close);
  $('#manual-form').addEventListener('reset',close);
}

initContactSuggestions('manual-first-name','guest');
initContactSuggestions('manual-last-name','guest');
initContactSuggestions('manual-receipt-name','receipt');
function openManualDialog(b=null){
  if(dialog.open)dialog.close();
  $('#manual-form').reset(); $('#manual-id').value=b?.id||''; $('#manual-title').textContent=b?'Modifica prenotazione':'Nuova prenotazione';
  $('#manual-guests').value=String(b?.guests||2); $('#manual-amount').value=b?(Number(b.amount_cents||0)/100).toFixed(2):'0';
  $('#manual-source').value=b?.source||'DIRECT'; $('#manual-payment').value=b?.payment_status||'UNPAID'; $('#manual-payment-method').value=b?.payment_method||'UNSPECIFIED'; $('#manual-payment-due-date').value=b?.payment_due_date||''; $('#manual-payment-reference').value=b?.payment_reference||'';
  $('#manual-first-name').value=b?.first_name||''; $('#manual-last-name').value=b?.last_name||''; $('#manual-start').value=b?.start_date||''; $('#manual-end').value=b?.end_date||'';
  $('#manual-email').value=b?.email||''; $('#manual-phone').value=b?.phone||''; $('#manual-receipt-name').value=b?.receipt_name||''; $('#manual-receipt-address').value=b?.receipt_address||''; $('#manual-receipt-tax-id').value=b?.receipt_tax_id||''; $('#manual-notes').value=b?.notes||''; manualDialog.showModal();
}
$('#new-booking').addEventListener('click',()=>openManualDialog());
$('#close-manual-dialog').addEventListener('click',()=>manualDialog.close()); $('#manual-back').addEventListener('click',()=>manualDialog.close());
$('#manual-source').addEventListener('change',()=>{if($('#manual-source').value==='BLOCK'){if(!$('#manual-first-name').value)$('#manual-first-name').value='Blocco';if(!$('#manual-last-name').value)$('#manual-last-name').value='calendario';$('#manual-amount').value='0';}});
$('#manual-form').addEventListener('submit',async event=>{
  event.preventDefault(); const button=event.submitter;button.disabled=true;
  const id=$('#manual-id').value; const payload={id,firstName:$('#manual-first-name').value,lastName:$('#manual-last-name').value,startDate:$('#manual-start').value,endDate:$('#manual-end').value,guests:Number($('#manual-guests').value),amount:Number($('#manual-amount').value),source:$('#manual-source').value,paymentStatus:$('#manual-payment').value,paymentMethod:$('#manual-payment-method').value,paymentDueDate:$('#manual-payment-due-date').value,paymentReference:$('#manual-payment-reference').value,email:$('#manual-email').value,phone:$('#manual-phone').value,receiptName:$('#manual-receipt-name').value,receiptAddress:$('#manual-receipt-address').value,receiptTaxId:$('#manual-receipt-tax-id').value,notes:$('#manual-notes').value};
  try{
    const result=await api('/api/admin/bookings',{method:id?'PATCH':'POST',body:JSON.stringify(payload)});
    await loadBookings();
    if(!id && (!result.id || !state.bookings.some(booking=>booking.id===result.id))){
      throw new Error('La prenotazione non compare nel gestionale dopo il salvataggio. Le date non devono essere considerate prenotate: aggiorna la pagina e riprova.');
    }
    manualDialog.close();
    notify(result.message);
    await loadPricing();
  }
  catch(err){alert(err.message);}finally{button.disabled=false;}
});

$('#close-dialog').addEventListener('click',()=>dialog.close());
$('#logout').addEventListener('click',logout);
$('#refresh').addEventListener('click',loadBookings);
$('#status-filter').addEventListener('change',applyFilters);
$('#period-filter').addEventListener('change',applyFilters);
$('#export-csv').addEventListener('click',exportCsv);
let timer; $('#search').addEventListener('input',()=>{clearTimeout(timer);timer=setTimeout(applyFilters,250);});
if(state.token) showAdmin();

// Release 1.1.1 — calendario prezzi e chiusure, allineato alla vista pubblica
const pricingState={
  cursor:new Date(new Date().getFullYear(),new Date().getMonth(),1),
  prices:{},blockedRanges:[],selectionStart:null,selectionEnd:null
};
function pricingIso(d){return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`}
function pricingAdd(iso,n=1){const [y,m,d]=iso.split('-').map(Number),x=new Date(y,m-1,d);x.setDate(x.getDate()+n);return pricingIso(x)}
function pricingMonthEnd(){const d=new Date(pricingState.cursor.getFullYear(),pricingState.cursor.getMonth()+2,1);return pricingIso(d)}
function isExternallyBlocked(iso){return pricingState.blockedRanges.some(r=>r.start<=iso&&r.end>iso)}
function isDirectBooking(iso){return state.bookings.some(x=>x.status==='CONFIRMED'&&x.start_date<=iso&&x.end_date>iso)}
function isPricingBlocked(iso){return isExternallyBlocked(iso)||isDirectBooking(iso)}
function selectionIncludes(iso){
  if(!pricingState.selectionStart)return false;
  const end=pricingState.selectionEnd||pricingState.selectionStart;
  return iso>=pricingState.selectionStart&&iso<=end;
}
async function loadPricing(){
  if(!state.token)return;
  const start=pricingIso(pricingState.cursor),end=pricingMonthEnd();
  const status=$('#pricing-status');if(status)status.textContent='Aggiornamento…';
  try{
    const [pricing,availability]=await Promise.all([
      api(`/api/admin/pricing?start=${start}&end=${end}`),
      fetch('/api/availability').then(async response=>{const data=await response.json().catch(()=>({}));if(!response.ok)throw new Error(data.error||'Disponibilità non caricata.');return data;})
    ]);
    pricingState.prices=pricing.prices||{};
    pricingState.blockedRanges=availability.blockedRanges||[];
    if(status)status.textContent='Calendario aggiornato';
    renderPricingCalendar();
  }catch(err){if(status)status.textContent='Calendario non disponibile';showPricingMessage(err.message,true)}
}
function renderPricingCalendar(){
  const root=$('#pricing-calendar');if(!root)return;root.innerHTML='';
  const today=isoToday();
  const weekdays=['LUN','MAR','MER','GIO','VEN','SAB','DOM'];
  for(let offset=0;offset<2;offset++){
    const base=new Date(pricingState.cursor.getFullYear(),pricingState.cursor.getMonth()+offset,1), y=base.getFullYear(),m=base.getMonth();
    const section=document.createElement('section');section.className='admin-month';
    section.innerHTML=`<h3>${new Intl.DateTimeFormat('it-IT',{month:'long',year:'numeric'}).format(base)}</h3><div class="admin-weekdays">${weekdays.map(x=>`<span>${x}</span>`).join('')}</div><div class="admin-days"></div>`;
    const grid=section.querySelector('.admin-days'),offsetDays=(base.getDay()+6)%7;
    for(let i=0;i<offsetDays;i++){const empty=document.createElement('span');empty.className='admin-empty';grid.append(empty)}
    for(let day=1;day<=new Date(y,m+1,0).getDate();day++){
      const iso=pricingIso(new Date(y,m,day)),info=pricingState.prices[iso]||{},booked=isPricingBlocked(iso),past=iso<today;
      const btn=document.createElement('button');btn.type='button';btn.className='admin-day';btn.dataset.date=iso;
      const price=Number.isFinite(info.price)?`€${Number(info.price).toLocaleString('it-IT',{maximumFractionDigits:0})}`:'—';
      btn.innerHTML=`<span class="admin-day-number">${day}</span><span class="admin-day-price">${price}</span>`;
      btn.title=`${date(iso)} · ${price}${booked?' · Non disponibile':info.closed?' · Chiuso manualmente':' · Disponibile'}${info.note?` · ${info.note}`:''}`;
      if(booked)btn.classList.add('booked');
      if(info.closed&&!booked)btn.classList.add('closed');
      if(past)btn.classList.add('past');
      if(iso===today)btn.classList.add('today');
      if(info.note)btn.classList.add('has-note');
      if(selectionIncludes(iso))btn.classList.add(iso===pricingState.selectionStart||iso===pricingState.selectionEnd||!pricingState.selectionEnd?'selected':'range');
      btn.disabled=booked||past;
      btn.addEventListener('click',()=>selectPricingDate(iso));grid.append(btn);
    }
    root.append(section);
  }
}
function populatePricingForm(iso){
  const info=pricingState.prices[iso]||{};
  $('#pricing-price').value=Number.isFinite(info.price)?info.price:'';
  $('#pricing-note').value=info.note||'';
  $('#pricing-closed').checked=Boolean(info.closed);
}
function selectPricingDate(iso){
  if(!pricingState.selectionStart||pricingState.selectionEnd){
    pricingState.selectionStart=iso;pricingState.selectionEnd=null;populatePricingForm(iso);
  }else if(iso<pricingState.selectionStart){
    pricingState.selectionEnd=pricingState.selectionStart;pricingState.selectionStart=iso;
  }else pricingState.selectionEnd=iso;
  $('#pricing-start').value=pricingState.selectionStart||'';
  $('#pricing-end').value=pricingState.selectionEnd||pricingState.selectionStart||'';
  renderPricingCalendar();
}
function clearPricingSelection(){
  pricingState.selectionStart=null;pricingState.selectionEnd=null;
  $('#pricing-start').value='';$('#pricing-end').value='';
  renderPricingCalendar();
}
function showPricingMessage(text,error=false){const el=$('#pricing-message');el.textContent=text;el.hidden=false;el.classList.toggle('error',error);setTimeout(()=>el.hidden=true,4500)}
$('#pricing-prev')?.addEventListener('click',()=>{pricingState.cursor.setMonth(pricingState.cursor.getMonth()-1);clearPricingSelection();loadPricing()});
$('#pricing-next')?.addEventListener('click',()=>{pricingState.cursor.setMonth(pricingState.cursor.getMonth()+1);clearPricingSelection();loadPricing()});
$('#pricing-today')?.addEventListener('click',()=>{pricingState.cursor=new Date(new Date().getFullYear(),new Date().getMonth(),1);clearPricingSelection();loadPricing()});
$('#pricing-start')?.addEventListener('change',()=>{pricingState.selectionStart=$('#pricing-start').value||null;pricingState.selectionEnd=$('#pricing-end').value||null;renderPricingCalendar()});
$('#pricing-end')?.addEventListener('change',()=>{pricingState.selectionStart=$('#pricing-start').value||null;pricingState.selectionEnd=$('#pricing-end').value||null;renderPricingCalendar()});
$('#pricing-form')?.addEventListener('submit',async e=>{
  e.preventDefault();const start=$('#pricing-start').value,endInclusive=$('#pricing-end').value;if(!start||!endInclusive)return;
  try{
    const r=await api('/api/admin/pricing',{method:'POST',body:JSON.stringify({start,end:pricingAdd(endInclusive),price:$('#pricing-price').value,closed:$('#pricing-closed').checked,note:$('#pricing-note').value})});
    showPricingMessage(r.message);await loadPricing();
  }catch(err){showPricingMessage(err.message,true)}
});
$('#pricing-reset')?.addEventListener('click',async()=>{
  const start=$('#pricing-start').value,end=$('#pricing-end').value;if(!start||!end)return;
  if(!confirm('Rimuovere prezzi e chiusure personalizzati nel periodo selezionato?'))return;
  try{const r=await api('/api/admin/pricing',{method:'DELETE',body:JSON.stringify({start,end:pricingAdd(end)})});showPricingMessage(r.message);$('#pricing-price').value='';$('#pricing-note').value='';$('#pricing-closed').checked=false;await loadPricing()}catch(err){showPricingMessage(err.message,true)}
});
