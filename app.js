if (location.protocol === "file:") {
  document.addEventListener("DOMContentLoaded", () => {
    const hint = document.getElementById("connectionHint");
    const button = document.getElementById("connectBtn");
    if (hint) hint.textContent = "The page design is loaded. To use chat, start run_windows.bat and open http://127.0.0.1:8000 in your browser.";
    if (button) {
      button.addEventListener("click", (event) => {
        event.preventDefault();
        alert("Please start GhostChain using run_windows.bat, then open http://127.0.0.1:8000. Live messaging needs the Python server.");
      }, { once: true });
    }
  });
}
const $ = id => document.getElementById(id);
let socket = null, cryptoKey = null, deviceId = null, connected = false;
let expirySweep = null;
const seenReadOnce = new Set();

function b64(bytes) {
  let s = ""; new Uint8Array(bytes).forEach(b => s += String.fromCharCode(b));
  return btoa(s);
}
function unb64(value) {
  return Uint8Array.from(atob(value), c => c.charCodeAt(0));
}
async function deriveKey(passphrase, room) {
  const enc = new TextEncoder();
  const material = await crypto.subtle.importKey("raw", enc.encode(passphrase), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey({name:"PBKDF2", salt:enc.encode("GhostChain-demo:"+room), iterations:250000, hash:"SHA-256"},
    material, {name:"AES-GCM", length:256}, false, ["encrypt","decrypt"]);
}
async function encrypt(text) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const cipher = await crypto.subtle.encrypt({name:"AES-GCM",iv}, cryptoKey, new TextEncoder().encode(text));
  return {iv:b64(iv), ciphertext:b64(cipher)};
}
async function decrypt(packet) {
  const plain = await crypto.subtle.decrypt({name:"AES-GCM",iv:unb64(packet.iv)},cryptoKey,unb64(packet.ciphertext));
  return new TextDecoder().decode(plain);
}

function animateRoute() {
  const state = $("routeState");
  const hops = [$("hop1"), $("hop2"), $("hop3")];
  hops.forEach(h => h.classList.remove("active", "done"));
  state.textContent = "TRAVELLING";
  hops.forEach((hop, index) => {
    setTimeout(() => {
      hops.forEach((h, i) => { if (i < index) { h.classList.remove("active"); h.classList.add("done"); } });
      hop.classList.add("active");
      if (index === 2) setTimeout(() => {
        hop.classList.remove("active"); hop.classList.add("done");
        state.textContent = "ROUTE COMPLETE";
      }, 250);
    }, index * 300);
  });
}

function setStatus(online, label) {
  $("status").classList.toggle("online", online);
  $("status").innerHTML = `<i></i> ${label}`;
}
function addMessage(text, mine, timestamp, expiresAt, id, readOnce=false) {
  const empty = document.querySelector(".empty-state"); if (empty) empty.remove();
  const node = document.createElement("div"); node.className = "message" + (mine ? " mine" : "");
  node.dataset.id = id; node.dataset.expires = expiresAt || "";
  const body = document.createElement("div"); body.className = "body"; body.textContent = text;
  const meta = document.createElement("div"); meta.className = "meta";
  const time = new Date(timestamp).toLocaleTimeString([], {hour:"2-digit",minute:"2-digit"});
  meta.textContent = `${mine ? "You" : "Device"} · ${time}${readOnce ? " · Read once" : ""}`;
  node.append(body,meta); $("messages").append(node); $("messages").scrollTop = $("messages").scrollHeight;
  if (readOnce && !mine) {
    seenReadOnce.add(id);
    setTimeout(() => { if (node.isConnected) { node.replaceChildren(); node.className="expired"; node.textContent="Read-once message removed"; } }, 4500);
  }
}
function sweepExpired() {
  const now = Date.now();
  document.querySelectorAll(".message[data-expires]").forEach(node => {
    const expiry = Number(node.dataset.expires);
    if (expiry && expiry <= now) { node.replaceChildren(); node.className="expired"; node.textContent="Message expired and removed"; }
  });
}
async function connect() {
  const room = $("room").value.trim(), pass = $("passphrase").value;
  if (!room || pass.length < 8) { alert("Enter a room code and a passphrase of at least 8 characters."); return; }
  if (!window.crypto?.subtle) { alert("Web Crypto is unavailable. Use localhost or configure HTTPS for LAN devices."); return; }
  try { cryptoKey = await deriveKey(pass, room); }
  catch(e) { alert("Could not initialize browser encryption: "+e.message); return; }
  if (socket) socket.close();
  deviceId = sessionStorage.getItem("ghostchain_device_id");
  if (!deviceId) { deviceId = crypto.randomUUID(); sessionStorage.setItem("ghostchain_device_id",deviceId); }
  const device = $("device").value;
  const scheme = location.protocol === "https:" ? "wss" : "ws";
  socket = new WebSocket(`${scheme}://${location.host}/ws/${encodeURIComponent(room)}/${deviceId}`);
  setStatus(false,"Connecting…");
  socket.onopen = () => {
    connected = true; setStatus(true,`Connected · ${device === "A" ? "My Device" : "Other Device"}`);
    $("sendBtn").disabled = false; $("messageInput").disabled = false;
    $("roomLabel").textContent = "ROOM: "+room.toUpperCase();
    $("connectionHint").textContent = `This browser is ${device === "A" ? "My Device" : "Other Device"}. Open another tab and choose the other device.`;
    socket.send(JSON.stringify({type:"ledger_event",event:"session_key_ready",commitment:"PBKDF2/AES-GCM demo session"}));
  };
  socket.onmessage = async event => {
    try {
      const packet = JSON.parse(event.data);
      if (packet.type !== "message" || packet.id && seenReadOnce.has(packet.id)) return;
      const text = await decrypt(packet);
      animateRoute();
      addMessage(text,false,packet.timestamp,packet.expires_at,packet.id,packet.read_once);
      if (packet.read_once) seenReadOnce.add(packet.id);
    } catch(e) { console.warn("Message authentication/decryption failed.",e); }
  };
  socket.onclose = () => { connected=false; setStatus(false,"Disconnected"); $("sendBtn").disabled=true; $("messageInput").disabled=true; };
  socket.onerror = () => setStatus(false,"Connection error");
  clearInterval(expirySweep); expirySweep=setInterval(sweepExpired,1000);
}
async function sendMessage(event) {
  event.preventDefault();
  const text = $("messageInput").value.trim();
  if (!text || !connected || !cryptoKey) return;
  try {
    const encrypted = await encrypt(text);
    const ttl = Number($("ttl").value), timestamp=Date.now();
    const packet = {type:"message",id:crypto.randomUUID(),...encrypted,timestamp,
      expires_at:ttl ? timestamp+ttl*1000 : 0,read_once:$("readOnce").checked};
    socket.send(JSON.stringify(packet));
    animateRoute();
    addMessage(text,true,timestamp,packet.expires_at,packet.id,packet.read_once);
    // Send only a digest commitment to the demo event log, never plaintext.
    const digest = await crypto.subtle.digest("SHA-256",new TextEncoder().encode(encrypted.ciphertext));
    socket.send(JSON.stringify({type:"ledger_event",event:"message_integrity_commitment",commitment:b64(digest)}));
    $("messageInput").value="";
  } catch(e) { alert("Message could not be encrypted or sent: "+e.message); }
}
$("connectBtn").addEventListener("click",connect);
$("sendForm").addEventListener("submit",sendMessage);
$("messageInput").addEventListener("keydown",e=>{if(e.key==="Enter"&&!e.shiftKey){e.preventDefault();$("sendForm").requestSubmit();}});
window.addEventListener("beforeunload",()=>{if(socket)socket.close();});
