// js/script.js
// ----------------------------
// ESP32 Smart Doorbell Frontend Dashboard
// Purpose: This JS file connects the web dashboard to the Firebase RTDB, displays events,
// controls LED, mode, and audio, and keeps the ESP32 device and dashboard in sync.
// Industrial relevance: This simulates real IoT system dashboards used in smart offices,
// intercoms, or factory monitoring. Students learn full-stack IoT from sensors to web.
// ----------------------------

// ---------- IMPORTS ----------
// Firebase DB & Auth modules imported for database & authentication handling
import { db, auth } from './firebase.js'; // db = Realtime Database instance; auth = Firebase Authentication
import {
  ref, set, onValue, query, orderByKey, limitToLast, onChildAdded, update, serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js"; 
// Explanation: These methods allow setting values, reading updates, listening to child additions, and server-side timestamping

import { signOut, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js"; 
// signOut → logs out user; onAuthStateChanged → listens to auth state changes

// ---------- DOM REFERENCES ----------
// Cache references to HTML elements to avoid querying DOM repeatedly; improves performance
const tbody           = document.querySelector("#events tbody"); // Table body for event logs
const statusClient    = document.getElementById("status-client"); // Shows browser/PC online status
const statusFirebase  = document.getElementById("status-firebase"); // Shows Firebase connection
const statusEsp       = document.getElementById("status-esp"); // Shows ESP32 connection/heartbeat
const lastBootEl      = document.getElementById("last-boot"); // Last ESP boot timestamp
const countEl         = document.getElementById("count"); // Number of events shown
const searchEl        = document.getElementById("search"); // Search input to filter events
const ledOnBtn        = document.getElementById("btn-on"); // LED ON button
const ledOffBtn       = document.getElementById("btn-off"); // LED OFF button
const ledStateEl      = document.getElementById("led-state"); // Display current LED state
const chipAll         = document.querySelector('[data-chip="all"]'); // Filter chip: show all events
const chipBtn         = document.querySelector('[data-chip="button"]'); // Filter chip: show button events
const chipPir         = document.querySelector('[data-chip="pir"]'); // Filter chip: show PIR events
const chipSys         = document.querySelector('[data-chip="system"]'); // Filter chip: show system events
const exportBtn       = document.getElementById("btn-export"); // Export events CSV button
const avatarImg       = document.getElementById("avatar-img"); // Profile avatar image
const avatarInput     = document.getElementById("avatar-input"); // File input for avatar change
const nameEl          = document.getElementById("owner-name"); // Display profile name
const nameInput       = document.getElementById("name-input"); // Input for changing profile name
const changeAvatarBtn = document.getElementById("change-avatar-btn"); // Trigger avatar input click

// 🔥 NEW Auto/Manual + Audio buttons
const modeToggleEl = document.getElementById("modeToggle"); // Toggle input for auto/manual mode
const modeTextEl   = document.getElementById("modeText"); // Display current mode text
const btnC1        = document.getElementById("btnC1"); // Button to play Audio Track 1
const btnC2        = document.getElementById("btnC2"); // Button to play Audio Track 2
const btnC3        = document.getElementById("btnC3"); // Button to play Audio Track 3
const btnC4        = document.getElementById("btnC4"); // Button to play Audio Track 4

// ---------- STATE ----------
// Track dynamic variables for dashboard logic
let rowCount = 0; // Current number of event rows in table
const MAX_ROWS = 400; // Maximum events to keep in table for performance
let activeFilter = "all"; // Current event filter: all/button/pir/system

// ---------- PROFILE ----------
// Load profile info from local storage to persist between page reloads
const savedAvatar = localStorage.getItem('espdash.avatar'); // stored avatar base64 URL
if (savedAvatar) avatarImg.src = savedAvatar; // set avatar image
const savedName = localStorage.getItem('espdash.name') || 'LeejinBotics Technologies'; // stored profile name
nameEl.textContent = savedName; // display saved name
nameInput.value = savedName; // pre-fill input box

// Avatar change button triggers hidden file input
if (changeAvatarBtn) changeAvatarBtn.addEventListener('click', () => avatarInput?.click());

// Avatar file input event → read as base64 and store
avatarInput.addEventListener('change', async (e) => {
  const f = e.target.files?.[0]; if (!f) return; // abort if no file selected
  const url = await new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(r.result); // file read complete → resolve URL
    r.onerror = rej; // file read error → reject
    r.readAsDataURL(f); // read as base64 URL
  });
  avatarImg.src = url; // update dashboard avatar
  localStorage.setItem('espdash.avatar', url); // persist to local storage
});

// Profile name input updates UI and local storage live
nameInput.addEventListener('input', () => {
  const v = nameInput.value.trim() || 'LeejinBotics Technologies';
  nameEl.textContent = v;
  localStorage.setItem('espdash.name', v);
});

// ---------- FILTERS ----------
// Filter displayed events by type or search query
function applyFilters() {
  const q = (searchEl.value || '').toLowerCase().trim(); // lowercase search query
  let visible = 0; // counter for visible rows
  for (const tr of tbody.querySelectorAll('tr')) { // loop through all event rows
    const typeMatches = (activeFilter === 'all') || (tr.dataset.type === activeFilter); // filter by activeFilter
    const hay = `${tr.dataset.type} ${tr.dataset.msg} ${tr.dataset.origin}`; // text to search
    const searchMatches = hay.includes(q); // does row match query?
    const show = typeMatches && searchMatches; // final show/hide decision
    tr.style.display = show ? '' : 'none'; // hide or show row
    if (show) visible++;
  }
  countEl.textContent = `Showing ${visible} of ${rowCount} events`; // update count display
}

// Activate filter chip UI & update activeFilter variable
function setChipActive(which) {
  activeFilter = which;
  [chipAll, chipBtn, chipPir, chipSys].forEach(c => c?.setAttribute('data-active', 'false')); // reset all chips
  ({ all: chipAll, button: chipBtn, pir: chipPir, system: chipSys }[which])?.setAttribute('data-active', 'true'); // activate selected chip
  applyFilters(); // refresh filtered view
}

// Add input & click listeners for filtering
searchEl.addEventListener('input', applyFilters);
chipAll.addEventListener('click', () => setChipActive('all'));
chipBtn.addEventListener('click', () => setChipActive('button'));
chipPir.addEventListener('click', () => setChipActive('pir'));
chipSys.addEventListener('click', () => setChipActive('system'));

// ---------- CONNECTIVITY ----------
// Refresh browser client online status
function refreshClient() {
  const online = navigator.onLine; // browser navigator API
  statusClient.innerHTML = online
    ? `<span class="status-dot ok"></span> Client: Online`
    : `<span class="status-dot bad"></span> Client: Offline`;
}
window.addEventListener('online', refreshClient); // detect browser back online
window.addEventListener('offline', refreshClient); // detect browser offline
refreshClient(); // initial check

// Firebase connection status listener
onValue(ref(db, '.info/connected'), snap => {
  statusFirebase.innerHTML = snap.val()
    ? `<span class="status-dot ok"></span> RTDB: Connected`
    : `<span class="status-dot bad"></span> RTDB: Disconnected`;
});

// Last boot timestamp listener → shows ESP boot time from RTDB
onValue(ref(db, '/health/last_boot'), snap => {
  const d = new Date(snap.val() || '');
  lastBootEl.textContent = isNaN(d) ? '—' : d.toLocaleString();
});

// Heartbeat listener → shows ESP32 online/offline based on last timestamp
onValue(ref(db, '/health/heartbeat'), snap => {
  const ts = Number(snap.val());
  const online = ts && (Date.now() - ts < 60000); // consider online if <1min old
  statusEsp.innerHTML = online
    ? `<span class="status-dot ok"></span> Conductor: Online`
    : `<span class="status-dot bad"></span> Conductor: Offline`;
});

// ---------- EVENT STREAM ----------
// Query last MAX_ROWS events from Firebase
const eventsQuery = query(ref(db, '/events'), orderByKey(), limitToLast(MAX_ROWS));

// Listen for new child events added → automatically update table
onChildAdded(eventsQuery, snap => {
  const ev = snap.val();
  addRow({
    key: snap.key,
    rawType: (ev.sensor || 'event').toLowerCase(),
    displayType: ev.sensor || 'event',
    message: ev.event || '',
    timeStr: ev.time || '',
    origin: ev.sensor || 'system'
  });
});

// // Add a row to the events table
// function addRow(ev) {
//   const tr = document.createElement('tr');
//   tr.dataset.type = ev.rawType; // filter type
//   tr.dataset.msg = (ev.message || '').toLowerCase(); // search data
//   tr.dataset.origin = ev.origin; // origin sensor/system
//   const time = new Date(ev.timeStr);
//   tr.innerHTML = `
//     <td>${isNaN(time) ? ev.timeStr : time.toLocaleString()}</td>
//     <td><span class="badge">${ev.displayType}</span></td>
//     <td>${ev.message}</td>
//     <td>${ev.origin}</td>
//     <td>Info</td>
//     <td>${ev.key}</td>
//   `;
//   tbody.prepend(tr); // insert newest events at top
//   rowCount++;
//   if (rowCount > MAX_ROWS) {
//     tbody.removeChild(tbody.lastElementChild); // remove oldest
//     rowCount--;
//   }
//   applyFilters(); // reapply active filter
// }




function addRow(ev) {
  const tr = document.createElement('tr');
  tr.dataset.type = ev.rawType;
  tr.dataset.msg = (ev.message || '').toLowerCase();
  tr.dataset.origin = ev.origin;
  const time = new Date(ev.timeStr);
  tr.innerHTML = `
    <td>${isNaN(time) ? ev.timeStr : time.toLocaleString()}</td>
    <td><span class="badge">${ev.displayType}</span></td>
    <td>${ev.message}</td>
    <td>${ev.origin}</td>
    <td>Info</td>

    <!-- <td>${ev.key}</td>  // ❌ Removed ID column -->
  `;
  tbody.prepend(tr);
  rowCount++;
  if (rowCount > MAX_ROWS) {
    tbody.removeChild(tbody.lastElementChild);
    rowCount--;
  }
  applyFilters();
}



// ---------- LED CONTROL ----------
// Set LED in Firebase → ESP polls /commands/led and executes
function setLed(state) { set(ref(db, '/commands/led'), state); }
ledOnBtn.addEventListener('click', () => setLed('ON'));
ledOffBtn.addEventListener('click', () => setLed('OFF'));

// Listen to LED changes in RTDB → update dashboard LED state
onValue(ref(db, '/commands/led'), snap => {
  const v = (snap.val() || '').toUpperCase();
  ledStateEl.textContent = `B: ${v || '(unknown)'}`;
  ledStateEl.style.color = (v === 'ON' ? '#2ad38b' : v === 'OFF' ? '#e53935' : '#777');
});

// ---------- CSV EXPORT ----------
// Export currently filtered events to CSV for offline logging/analysis
exportBtn.addEventListener('click', () => {
  // const rows = [['Time','Type','Message','Origin','Severity','ID']];
  const rows = [['Time','Type','Message','Origin','Severity']];
  for (const tr of tbody.querySelectorAll('tr')) {
    if (tr.style.display === 'none') continue; // skip hidden rows
    rows.push([...tr.children].map(td => td.innerText.replaceAll('\n',' ').trim()));
  }
  const csv = rows.map(r => r.map(s => `"${s.replaceAll('"','""')}"`).join(',')).join('\n');
  const blob = new Blob([csv], { type: 'text/csv' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a'); a.href = url; a.download = 'events.csv'; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 600);
});

// ---------- AUTHENTICATION ----------
// Redirect if user not signed in; show email if signed in
onAuthStateChanged(auth, user => {
  if (!user) window.location.href = 'auth.html'; // not logged in → redirect
  else document.getElementById('welcome').innerText = 'Welcome, ' + user.email;
});

// Logout button → sign out & redirect
const logoutBtn = document.getElementById('logoutBtn');
logoutBtn.addEventListener('click', () => {
  signOut(auth)
    .then(() => window.location.href = 'auth.html')
    .catch(console.error);
});

// ---------- 🔥 MODE + AUDIO COMMANDS ----------
// Sync mode from RTDB → update UI toggle
onValue(ref(db, 'commands/mode'), snap => {
  const mode = snap.val();
  const isAuto = mode === 'auto';
  modeToggleEl.checked = isAuto; // checkbox reflects ESP mode
  modeTextEl.textContent = isAuto ? 'auto' : 'manual'; // text update
});

// Update mode in Firebase when toggle is clicked
modeToggleEl.addEventListener('change', async () => {
  const mode = modeToggleEl.checked ? 'auto' : 'manual';
  await set(ref(db, 'commands/mode'), mode); // set mode
  await update(ref(db, 'commands'), { modeAt: serverTimestamp() }); // log timestamp
});

// Map C1–C4 buttons → send audio track commands to ESP via Firebase
const btnMap = [
  { el: btnC1, cmd: 'C1', track: 1 },
  { el: btnC2, cmd: 'C2', track: 2 },
  { el: btnC3, cmd: 'C3', track: 3 },
  { el: btnC4, cmd: 'C4', track: 4 },
];
btnMap.forEach(({ el, cmd, track }) => {
  el.addEventListener('click', async () => {
    const randomSuffix = Math.floor(Math.random() * 1000); // ensures unique timestamp
    await update(ref(db, 'commands/audio'), {
      cmd,          // button name
      track,        // track number ESP should play
      at: Date.now() + randomSuffix, // unique timestamp to force ESP recognition
      by: 'web'     // origin info
    });
  });
});



























// // Firebase v9 (modular SDK)
// import { 
//   initializeApp 
// } from "https://www.gstatic.com/firebasejs/9.23.0/firebase-app.js";

// import { 
//   getDatabase, ref, set, onValue, query, orderByKey, limitToLast, onChildAdded 
// } from "https://www.gstatic.com/firebasejs/9.23.0/firebase-database.js";

// // ---------- CONFIG ----------
// const firebaseConfig = {
//   apiKey: "AIzaSyCjtLwMkP0uh9Vsw454W9aO5CejbzA87yg",
//   authDomain: "doorbell-test-6e9a5.firebaseapp.com",
//   databaseURL: "https://doorbell-test-6e9a5-default-rtdb.firebaseio.com",
//   projectId: "doorbell-test-6e9a5",
//   storageBucket: "doorbell-test-6e9a5.appspot.com",
//   messagingSenderId: "456911624750",
//   appId: "1:456911624750:web:085340dfd060107bbc1dbf" 
// };

// const app = initializeApp(firebaseConfig);
// const db  = getDatabase(app);

// // ---------- DOM refs ----------
// const container       = document.getElementById('events');
// const tbody           = document.querySelector("#events tbody");
// const statusClient    = document.getElementById("status-client");
// const statusFirebase  = document.getElementById("status-firebase");
// const statusEsp       = document.getElementById("status-esp");
// const lastBootEl      = document.getElementById("last-boot");
// const countEl         = document.getElementById("count");
// const searchEl        = document.getElementById("search");
// const ledOnBtn        = document.getElementById("btn-on");
// const ledOffBtn       = document.getElementById("btn-off");
// const ledStateEl      = document.getElementById("led-state");
// const chipAll         = document.querySelector('[data-chip="all"]');
// const chipBtn         = document.querySelector('[data-chip="button"]');
// const chipPir         = document.querySelector('[data-chip="pir"]');
// const chipSys         = document.querySelector('[data-chip="system"]');
// const exportBtn       = document.getElementById("btn-export");
// const avatarImg       = document.getElementById("avatar-img");
// const avatarInput     = document.getElementById("avatar-input");
// const nameEl          = document.getElementById("owner-name");
// const nameInput       = document.getElementById("name-input");
// const changeAvatarBtn = document.getElementById("change-avatar-btn");

// // ---------- state ----------
// let rowCount = 0;
// const MAX_ROWS = 400;
// let activeFilter = "all";

// // ---------- helpers ----------
// function parseDoorbellTime(t){
//   if(!t || typeof t !== "string") return null;
//   const m = t.match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2}):(\d{2})$/);
//   if(!m) return null;
//   const [,Y,M,D,h,m2,s] = m;
//   return new Date(Number(Y), Number(M)-1, Number(D), Number(h), Number(m2), Number(s));
// }

// function displayTypeFor(rawType){
//   if(rawType === 'pir') return 'D-0001';
//   if(rawType === 'button') return 'D-0002';
//   if(rawType === 'system') return 'System';
//   return rawType;
// }

// function badgeClassFor(rawType){
//   if(rawType === 'button') return 'badge button';
//   if(rawType === 'pir')    return 'badge pir';
//   if(rawType === 'system') return 'badge system';
//   return 'badge';
// }

// function severityTagFor(rawType, msg){
//   return (rawType === 'pir' && msg === 'presence_detected') 
//     ? '<span class="badge warn">warn</span>' 
//     : '<span class="badge">info</span>';
// }

// function normalizeEvent(raw, key){
//   const rawType = (raw?.sensor ?? 'event').toString().toLowerCase();
//   const message = (raw?.event ?? '').toString();
//   const timeStr = raw?.time ?? '';
//   const origin  = rawType === 'button' ? 'Vision_2' : rawType === 'pir' ? 'sensor' : 'system';
//   const displayType = displayTypeFor(rawType);
//   return { key, rawType, displayType, message, timeStr, origin };
// }

// // ---------- profile (localStorage) ----------
// const savedAvatar = localStorage.getItem('espdash.avatar');
// if(savedAvatar) avatarImg.src = savedAvatar;
// const savedName = localStorage.getItem('espdash.name') || 'LeejinBotics Technologies';
// nameEl.textContent = savedName;
// nameInput.value = savedName;

// if(changeAvatarBtn){
//   changeAvatarBtn.addEventListener('click', ()=> avatarInput?.click());
// }
// avatarInput.addEventListener('change', async (e)=>{
//   const f = e.target.files?.[0]; if(!f) return;
//   const url = await new Promise((res, rej)=>{
//     const r = new FileReader();
//     r.onload = ()=> res(r.result);
//     r.onerror = rej;
//     r.readAsDataURL(f);
//   });
//   avatarImg.src = url; localStorage.setItem('espdash.avatar', url);
// });
// nameInput.addEventListener('input', ()=>{
//   const v = nameInput.value.trim() || 'LeejinBotics Technologies';
//   nameEl.textContent = v; localStorage.setItem('espdash.name', v);
// });

// // ---------- filters / search ----------
// function applyFilters(){
//   const q = (searchEl.value || '').toLowerCase().trim();
//   let visible = 0;
//   for(const tr of tbody.querySelectorAll('tr')){
//     const typeMatches = (activeFilter === 'all') || (tr.dataset.type === activeFilter);
//     const hay = `${tr.dataset.type} ${tr.dataset.msg} ${tr.dataset.origin}`;
//     const searchMatches = hay.includes(q);
//     const show = typeMatches && searchMatches;
//     tr.style.display = show ? '' : 'none';
//     if(show) visible++;
//   }
//   countEl.textContent = `Showing ${visible} of ${rowCount} events`;
// }

// function setChipActive(which){
//   activeFilter = which;
//   [chipAll, chipBtn, chipPir, chipSys].forEach(c => c?.setAttribute('data-active', 'false'));
//   ({ all: chipAll, button: chipBtn, pir: chipPir, system: chipSys }[which])?.setAttribute('data-active', 'true');
//   applyFilters();
// }

// searchEl.addEventListener('input', applyFilters);
// chipAll.addEventListener('click', ()=> setChipActive('all'));
// chipBtn.addEventListener('click', ()=> setChipActive('button'));
// chipPir.addEventListener('click', ()=> setChipActive('pir'));
// chipSys.addEventListener('click', ()=> setChipActive('system'));

// // ---------- connectivity / status ----------
// function refreshClient(){
//   const online = navigator.onLine;
//   statusClient.innerHTML = online 
//     ? `<span class="status-dot ok"></span> Client: Online` 
//     : `<span class="status-dot bad"></span> Client: Offline`;
// }
// window.addEventListener('online', refreshClient);
// window.addEventListener('offline', refreshClient);
// refreshClient();

// onValue(ref(db, '.info/connected'), snap=>{
//   const ok = !!snap.val();
//   statusFirebase.innerHTML = ok 
//     ? `<span class="status-dot ok"></span> RTDB: Connected` 
//     : `<span class="status-dot bad"></span> RTDB: Disconnected`;
// }, err => {
//   console.warn('RTDB .info/connected error', err);
//   statusFirebase.innerHTML = `<span class="status-dot bad"></span> RTDB: Error`;
// });

// onValue(ref(db, '/health/last_boot'), snap=>{
//   const raw = snap.val();
//   const d = parseDoorbellTime(raw);
//   lastBootEl.textContent = d ? d.toLocaleString() : (raw || '—');
// }, err => {
//   console.warn('last_boot error', err);
//   lastBootEl.textContent = '—';
// });

// onValue(ref(db, '/health/heartbeat'), snap=>{
//   const ts = Number(snap.val());
//   const age = Date.now() - (isNaN(ts)?0:ts);
//   const online = ts && age < 60000;
//   statusEsp.innerHTML = online 
//     ? `<span class="status-dot ok"></span> Conductor: Online` 
//     : `<span class="status-dot bad"></span> Conductor: Offline`;
// }, err => {
//   console.warn('heartbeat error', err);
//   statusEsp.innerHTML = `<span class="status-dot bad"></span> Conductor: Error`;
// });

// // ---------- events stream ----------
// const eventsQuery = query(ref(db, '/events'), orderByKey(), limitToLast(MAX_ROWS));
// onChildAdded(eventsQuery, snap => {
//   const ev = normalizeEvent(snap.val(), snap.key);
//   addRow(ev);
//   console.log('[event]', ev);
// });

// // function addRow(ev){
// //   const prevScrollHeight = container.scrollHeight;
// //   const prevScrollTop    = container.scrollTop;

// //   const d = parseDoorbellTime(ev.timeStr);
// //   const tr = document.createElement('tr');
// //   tr.dataset.type   = ev.rawType;
// //   tr.dataset.msg    = (ev.message || '').toLowerCase();
// //   tr.dataset.origin = ev.origin;

// //   tr.innerHTML = `
// //     <td style="white-space:nowrap">${d ? d.toLocaleString() : (ev.timeStr || 'unknown')}</td>
// //     <td><span class="${badgeClassFor(ev.rawType)}">${ev.displayType}</span></td>
// //     <td>${escapeHtml(ev.message)}</td>
// //     <td>${escapeHtml(ev.origin)}</td>
// //     <td>${severityTagFor(ev.rawType, ev.message)}</td>
// //     <td>${escapeHtml(ev.key)}</td>
// //   `;

// //   tbody.prepend(tr);
// //   rowCount++;
// //   if(rowCount > MAX_ROWS){
// //     tbody.removeChild(tbody.lastElementChild);
// //     rowCount--;
// //   }

// //   const newScrollHeight = container.scrollHeight;
// //   container.scrollTop = prevScrollTop + (newScrollHeight - prevScrollHeight);

// //   applyFilters();
// // }

// function addRow(ev){
//   const prevScrollHeight = container.scrollHeight;
//   const prevScrollTop    = container.scrollTop;

//   const d = parseDoorbellTime(ev.timeStr);
//   const tr = document.createElement('tr');
//   tr.dataset.type   = ev.rawType;
//   tr.dataset.msg    = (ev.message || '').toLowerCase();
//   tr.dataset.origin = ev.origin;

//   tr.innerHTML = `
//     <td style="white-space:nowrap">${d ? d.toLocaleString() : (ev.timeStr || 'unknown')}</td>
//     <td><span class="${badgeClassFor(ev.rawType)}">${ev.displayType}</span></td>

//     <!-- ✅ Modified: highlight motion detected/ended -->
//     <td class="${
//       ev.message.toLowerCase().includes('detected') ? 'event-detected' :
//       ev.message.toLowerCase().includes('ended')    ? 'event-ended'    : ''
//     }">
//       ${escapeHtml(ev.message)}
//     </td>

//     <td>${escapeHtml(ev.origin)}</td>
//     <td>${severityTagFor(ev.rawType, ev.message)}</td>
//     <td>${escapeHtml(ev.key)}</td>
//   `;

//   tbody.prepend(tr);
//   rowCount++;
//   if(rowCount > MAX_ROWS){
//     tbody.removeChild(tbody.lastElementChild);
//     rowCount--;
//   }

//   const newScrollHeight = container.scrollHeight;
//   container.scrollTop = prevScrollTop + (newScrollHeight - prevScrollHeight);

//   applyFilters();
// }


// // ---------- LED control ----------
// function setLed(state){ set(ref(db, '/commands/led'), state); }
// ledOnBtn.addEventListener('click', ()=> { setLed('ON'); console.log('[led] ON'); });
// ledOffBtn.addEventListener('click', ()=> { setLed('OFF'); console.log('[led] OFF'); });

// onValue(ref(db, '/commands/led'), snap => {
//   const v = (snap.val() || '').toString().toUpperCase();
//   ledStateEl.textContent = `LED: ${v || '(unknown)'}`;
//   ledStateEl.style.color = (v === 'ON' ? '#2ad38b' : (v === 'OFF' ? '#e53935' : '#777'));
// });

// // ---------- CSV export ----------
// exportBtn.addEventListener('click', ()=>{
//   const rows = [['Time','Type','Message','Origin','Severity','ID']];
//   for(const tr of tbody.querySelectorAll('tr')){
//     if(tr.style.display === 'none') continue;
//     rows.push([...tr.children].map(td => td.innerText.replaceAll('\n',' ').trim()));
//   }
//   const csv = rows.map(r => r.map(s => `"${s.replaceAll('"','""')}"`).join(',')).join('\n');
//   const blob = new Blob([csv], { type: 'text/csv' });
//   const url = URL.createObjectURL(blob);
//   const a = document.createElement('a');
//   a.href = url; a.download = 'events.csv'; a.click();
//   setTimeout(()=> URL.revokeObjectURL(url), 600);
//   console.log('[export] rows:', rows.length);
// });

// // ---------- utility ----------
// function escapeHtml(s){ 
//   return (s ?? '').toString()
//     .replaceAll('&','&amp;')
//     .replaceAll('<','&lt;')
//     .replaceAll('>','&gt;'); 
// }

// // ---------- init ----------
// setChipActive('all');






// // Firebase v9 (modular SDK)
// import { 
//   initializeApp 
// } from "https://www.gstatic.com/firebasejs/9.23.0/firebase-app.js";

// import { 
//   getDatabase, ref, set, onValue, query, orderByKey, limitToLast, onChildAdded 
// } from "https://www.gstatic.com/firebasejs/9.23.0/firebase-database.js";

// // ---------- CONFIG ----------
// const firebaseConfig = {
//   apiKey: "AIzaSyCjtLwMkP0uh9Vsw454W9aO5CejbzA87yg",
//   authDomain: "doorbell-test-6e9a5.firebaseapp.com",
//   databaseURL: "https://doorbell-test-6e9a5-default-rtdb.firebaseio.com",
//   projectId: "doorbell-test-6e9a5",
//   storageBucket: "doorbell-test-6e9a5.appspot.com",
//   messagingSenderId: "456911624750",
//   appId: "1:456911624750:web:085340dfd060107bbc1dbf"
// };

// const app = initializeApp(firebaseConfig);
// const db  = getDatabase(app);

// // ---------- DOM refs ----------
// const container       = document.getElementById('events');
// const tbody           = document.querySelector("#events tbody");
// const statusClient    = document.getElementById("status-client");
// const statusFirebase  = document.getElementById("status-firebase");
// const statusEsp       = document.getElementById("status-esp");
// const lastBootEl      = document.getElementById("last-boot");
// const countEl         = document.getElementById("count");
// const searchEl        = document.getElementById("search");
// const ledOnBtn        = document.getElementById("btn-on");
// const ledOffBtn       = document.getElementById("btn-off");
// const ledStateEl      = document.getElementById("led-state");
// const chipAll         = document.querySelector('[data-chip="all"]');
// const chipBtn         = document.querySelector('[data-chip="button"]');
// const chipPir         = document.querySelector('[data-chip="pir"]');
// const chipSys         = document.querySelector('[data-chip="system"]');
// const exportBtn       = document.getElementById("btn-export");
// const avatarImg       = document.getElementById("avatar-img");
// const avatarInput     = document.getElementById("avatar-input");
// const nameEl          = document.getElementById("owner-name");
// const nameInput       = document.getElementById("name-input");
// const changeAvatarBtn = document.getElementById("change-avatar-btn");

// // ---------- state ----------
// let rowCount = 0;
// const MAX_ROWS = 400;
// let activeFilter = "all";

// // ---------- helpers ----------
// function parseDoorbellTime(t){
//   if(!t || typeof t !== "string") return null;
//   const m = t.match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2}):(\d{2})$/);
//   if(!m) return null;
//   const [,Y,M,D,h,m2,s] = m;
//   return new Date(Number(Y), Number(M)-1, Number(D), Number(h), Number(m2), Number(s));
// }

// function displayTypeFor(rawType){
//   if(rawType === 'pir') return 'D-0001';
//   if(rawType === 'button') return 'D-0002';
//   if(rawType === 'system') return 'System';
//   return rawType;
// }

// function badgeClassFor(rawType){
//   if(rawType === 'button') return 'badge button';
//   if(rawType === 'pir')    return 'badge pir';
//   if(rawType === 'system') return 'badge system';
//   return 'badge';
// }

// function severityTagFor(rawType, msg){
//   return (rawType === 'pir' && msg === 'presence_detected') 
//     ? '<span class="badge warn">warn</span>' 
//     : '<span class="badge">info</span>';
// }

// function normalizeEvent(raw, key){
//   const rawType = (raw?.sensor ?? 'event').toString().toLowerCase();
//   const message = (raw?.event ?? '').toString();
//   const timeStr = raw?.time ?? '';
//   const origin  = rawType === 'button' ? 'Vision_2' : rawType === 'pir' ? 'sensor' : 'system';
//   const displayType = displayTypeFor(rawType);
//   return { key, rawType, displayType, message, timeStr, origin };
// }

// // ---------- profile (localStorage) ----------
// const savedAvatar = localStorage.getItem('espdash.avatar');
// if(savedAvatar) avatarImg.src = savedAvatar;
// const savedName = localStorage.getItem('espdash.name') || 'LeejinBotics Technologies';
// nameEl.textContent = savedName;
// nameInput.value = savedName;

// if(changeAvatarBtn){
//   changeAvatarBtn.addEventListener('click', ()=> avatarInput?.click());
// }
// avatarInput.addEventListener('change', async (e)=>{
//   const f = e.target.files?.[0]; if(!f) return;
//   const url = await new Promise((res, rej)=>{
//     const r = new FileReader();
//     r.onload = ()=> res(r.result);
//     r.onerror = rej;
//     r.readAsDataURL(f);
//   });
//   avatarImg.src = url; localStorage.setItem('espdash.avatar', url);
// });
// nameInput.addEventListener('input', ()=>{
//   const v = nameInput.value.trim() || 'LeejinBotics Technologies';
//   nameEl.textContent = v; localStorage.setItem('espdash.name', v);
// });

// // ---------- filters / search ----------
// function applyFilters(){
//   const q = (searchEl.value || '').toLowerCase().trim();
//   let visible = 0;
//   for(const tr of tbody.querySelectorAll('tr')){
//     const typeMatches = (activeFilter === 'all') || (tr.dataset.type === activeFilter);
//     const hay = `${tr.dataset.type} ${tr.dataset.msg} ${tr.dataset.origin}`;
//     const searchMatches = hay.includes(q);
//     const show = typeMatches && searchMatches;
//     tr.style.display = show ? '' : 'none';
//     if(show) visible++;
//   }
//   countEl.textContent = `Showing ${visible} of ${rowCount} events`;
// }

// function setChipActive(which){
//   activeFilter = which;
//   [chipAll, chipBtn, chipPir, chipSys].forEach(c => c?.setAttribute('data-active', 'false'));
//   ({ all: chipAll, button: chipBtn, pir: chipPir, system: chipSys }[which])?.setAttribute('data-active', 'true');
//   applyFilters();
// }

// searchEl.addEventListener('input', applyFilters);
// chipAll.addEventListener('click', ()=> setChipActive('all'));
// chipBtn.addEventListener('click', ()=> setChipActive('button'));
// chipPir.addEventListener('click', ()=> setChipActive('pir'));
// chipSys.addEventListener('click', ()=> setChipActive('system'));

// // ---------- connectivity / status ----------
// function refreshClient(){
//   const online = navigator.onLine;
//   statusClient.innerHTML = online 
//     ? `<span class="status-dot ok"></span> Client: Online` 
//     : `<span class="status-dot bad"></span> Client: Offline`;
// }
// window.addEventListener('online', refreshClient);
// window.addEventListener('offline', refreshClient);
// refreshClient();

// onValue(ref(db, '.info/connected'), snap=>{
//   const ok = !!snap.val();
//   statusFirebase.innerHTML = ok 
//     ? `<span class="status-dot ok"></span> RTDB: Connected` 
//     : `<span class="status-dot bad"></span> RTDB: Disconnected`;
// }, err => {
//   console.warn('RTDB .info/connected error', err);
//   statusFirebase.innerHTML = `<span class="status-dot bad"></span> RTDB: Error`;
// });

// onValue(ref(db, '/health/last_boot'), snap=>{
//   const raw = snap.val();
//   const d = parseDoorbellTime(raw);
//   lastBootEl.textContent = d ? d.toLocaleString() : (raw || '—');
// }, err => {
//   console.warn('last_boot error', err);
//   lastBootEl.textContent = '—';
// });

// onValue(ref(db, '/health/heartbeat'), snap=>{
//   const ts = Number(snap.val());
//   const age = Date.now() - (isNaN(ts)?0:ts);
//   const online = ts && age < 60000;
//   statusEsp.innerHTML = online 
//     ? `<span class="status-dot ok"></span> Conductor: Online` 
//     : `<span class="status-dot bad"></span> Conductor: Offline`;
// }, err => {
//   console.warn('heartbeat error', err);
//   statusEsp.innerHTML = `<span class="status-dot bad"></span> Conductor: Error`;
// });

// // ---------- events stream ----------
// const eventsQuery = query(ref(db, '/events'), orderByKey(), limitToLast(MAX_ROWS));
// onChildAdded(eventsQuery, snap => {
//   const ev = normalizeEvent(snap.val(), snap.key);
//   addRow(ev);  // NEW: Appends to bottom, professional scrolling
//   console.log('[event]', ev);
// });

// // ---------- addRow professional version ----------
// function addRow(ev){
//   const d = parseDoorbellTime(ev.timeStr);
//   const tr = document.createElement('tr');
//   tr.dataset.type   = ev.rawType;
//   tr.dataset.msg    = (ev.message || '').toLowerCase();
//   tr.dataset.origin = ev.origin;

//   tr.innerHTML = `
//     <td style="white-space:nowrap">${d ? d.toLocaleString() : (ev.timeStr || 'unknown')}</td>
//     <td><span class="${badgeClassFor(ev.rawType)}">${ev.displayType}</span></td>
//     <td>${escapeHtml(ev.message)}</td>
//     <td>${escapeHtml(ev.origin)}</td>
//     <td>${severityTagFor(ev.rawType, ev.message)}</td>
//     <td>${escapeHtml(ev.key)}</td>
//   `;

//   // ---------- PREVIOUS CODE (commented) ----------
//   // tbody.prepend(tr);
//   // const prevScrollHeight = container.scrollHeight;
//   // const prevScrollTop    = container.scrollTop;
//   // rowCount++;
//   // if(rowCount > MAX_ROWS){
//   //   tbody.removeChild(tbody.lastElementChild);
//   //   rowCount--;
//   // }
//   // const newScrollHeight = container.scrollHeight;
//   // container.scrollTop = prevScrollTop + (newScrollHeight - prevScrollHeight);

//   // ---------- PROFESSIONAL: append at bottom ----------
//   tbody.appendChild(tr);
//   rowCount++;
//   if(rowCount > MAX_ROWS){
//     tbody.removeChild(tbody.firstElementChild); // remove oldest
//     rowCount--;
//   }

//   // Auto-scroll only if user is at the bottom
//   const isAtBottom = container.scrollHeight - container.scrollTop === container.clientHeight;
//   if(isAtBottom){
//     container.scrollTop = container.scrollHeight;
//   }

//   applyFilters();
// }

// // ---------- LED control ----------
// function setLed(state){ set(ref(db, '/commands/led'), state); }
// ledOnBtn.addEventListener('click', ()=> { setLed('ON'); console.log('[led] ON'); });
// ledOffBtn.addEventListener('click', ()=> { setLed('OFF'); console.log('[led] OFF'); });

// onValue(ref(db, '/commands/led'), snap => {
//   const v = (snap.val() || '').toString().toUpperCase();
//   ledStateEl.textContent = `LED: ${v || '(unknown)'}`;
//   ledStateEl.style.color = (v === 'ON' ? '#2ad38b' : (v === 'OFF' ? '#e53935' : '#777'));
// });

// // ---------- CSV export ----------
// exportBtn.addEventListener('click', ()=>{
//   const rows = [['Time','Type','Message','Origin','Severity','ID']];
//   for(const tr of tbody.querySelectorAll('tr')){
//     if(tr.style.display === 'none') continue;
//     rows.push([...tr.children].map(td => td.innerText.replaceAll('\n',' ').trim()));
//   }
//   const csv = rows.map(r => r.map(s => `"${s.replaceAll('"','""')}"`).join(',')).join('\n');
//   const blob = new Blob([csv], { type: 'text/csv' });
//   const url = URL.createObjectURL(blob);
//   const a = document.createElement('a');
//   a.href = url; a.download = 'events.csv'; a.click();
//   setTimeout(()=> URL.revokeObjectURL(url), 600);
//   console.log('[export] rows:', rows.length);
// });

// // ---------- utility ----------
// function escapeHtml(s){ 
//   return (s ?? '').toString()
//     .replaceAll('&','&amp;')
//     .replaceAll('<','&lt;')
//     .replaceAll('>','&gt;'); 
// }

// // ---------- init ----------
// setChipActive('all');

