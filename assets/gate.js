/* ===== access gate + AES-256-GCM payload decryption =====
   The shipment data is NOT in this repository in readable form. data/payload.enc holds an
   AES-GCM ciphertext whose key is derived from the password with PBKDF2-SHA256 (200k iterations).
   Anyone browsing the repo or the deployed page without the password gets ciphertext only. */
const b64d = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
let ENCBLOB = null;

async function loadBlob(){
  if(ENCBLOB) return ENCBLOB;
  const r = await fetch('data/payload.enc', {cache:'no-cache'});
  if(!r.ok) throw new Error('fetch-failed');
  ENCBLOB = await r.json();
  return ENCBLOB;
}
async function decryptPayload(pw){
  if(!(window.crypto && crypto.subtle && crypto.subtle.importKey)) throw new Error('insecure-context');
  const E = await loadBlob();
  const salt=b64d(E.s), iv=b64d(E.i), ct=b64d(E.c);
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(pw), 'PBKDF2', false, ['deriveKey']);
  const key  = await crypto.subtle.deriveKey(
    {name:'PBKDF2', salt, iterations:E.n, hash:'SHA-256'}, base,
    {name:'AES-GCM', length:256}, false, ['decrypt']);
  const plain = await crypto.subtle.decrypt({name:'AES-GCM', iv}, key, ct);
  // the plaintext is gzipped: 260 KB of JSON travels as ~35 KB
  const ds = new DecompressionStream('gzip');
  const out = new Response(new Blob([plain]).stream().pipeThrough(ds));
  return JSON.parse(await out.text());
}

(async function gateInit(){
  document.body.classList.add('locked');
  const err = document.getElementById('gerr');
  const open = async (pw, remember) => {
    err.textContent = 'Decrypting… 解密中…';
    let data;
    try { data = await decryptPayload(pw); }
    catch(e){
      const m = e && e.message;
      if(m === 'insecure-context'){
        err.innerHTML = 'Must be served over https (or http://localhost).<br>加密版需通过 https 打开。';
      } else if(m === 'fetch-failed'){
        err.innerHTML = 'Could not load data/payload.enc.<br>数据文件缺失或路径不对。';
      } else {
        err.textContent = 'Incorrect password · 密码错误';
        document.getElementById('gpw').value = '';
      }
      return false;
    }
    err.textContent = '';
    if(remember){ try{ localStorage.setItem('pn_gate', JSON.stringify({p:pw, exp:Date.now()+7*864e5})); }catch(_){ } }
    bindPayload(data);
    document.body.classList.remove('locked');
    document.body.classList.add('unlocked');
    document.getElementById('gate').style.display = 'none';
    boot();
    return true;
  };
  try{
    const v = localStorage.getItem('pn_gate');
    if(v){ const o = JSON.parse(v);
      if(o.exp > Date.now() && await open(o.p, false)) return;
      localStorage.removeItem('pn_gate'); }
  }catch(_){ }
  const submit = () => open(document.getElementById('gpw').value,
                            document.getElementById('grem').checked);
  document.getElementById('gbtn').addEventListener('click', submit);
  document.getElementById('gpw').addEventListener('keydown', e => { if(e.key==='Enter') submit(); });
  document.getElementById('gpw').focus();
})();
