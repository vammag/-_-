// --- 1. ЭЛЕМЕНТЫ И СТАТУС ---
const $ = id => document.getElementById(id);
const statusEl = $('status');
const chatEl = $('chat');
const input = $('textInput');
const startBtn = $('startBtn');
const inputBar = $('inputBar');
const micBtn = $('micBtn');

let awake = false;
let speaking = false;
let isListening = false;
let lastInteraction = Date.now();

let logs = [];
const log = (txt) => { 
  logs.push(txt);
  if (logs.length > 3) logs.shift();
  statusEl.innerText = logs.join('\n'); 
};

const addMsg = (role, txt) => {
  const d = document.createElement('div');
  d.className = 'msg ' + role;
  d.textContent = txt;
  chatEl.appendChild(d);
  chatEl.scrollTop = chatEl.scrollHeight;
};

log('Готова к пробуждению.');

// --- 2. ГОЛОС ---
const synth = window.speechSynthesis;
let voice = null;
let voiceLoaded = false;

function loadVoice() {
  if (!synth || voiceLoaded) return;
  const vs = synth.getVoices();
  voice = vs.find(v => v.lang.includes('ru')) || vs[0];
  if (voice) {
    log('Голос: ' + voice.name);
    voiceLoaded = true;
  }
}
setTimeout(loadVoice, 300);
if (synth) synth.onvoiceschanged = loadVoice;

function speak(txt) {
  addMsg('sphere', txt);
  if (!synth) return;
  try {
    synth.cancel();
    speaking = true;
    const u = new SpeechSynthesisUtterance(txt);
    u.lang = 'ru-RU';
    if (voice) u.voice = voice;
    u.onend = () => { speaking = false; };
    u.onerror = () => { speaking = false; };
    synth.speak(u);
  } catch(e) {
    speaking = false;
  }
}

// --- 3. СЛУХ ---
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
let recog = null;
if (SR) {
  recog = new SR();
  recog.lang = 'ru-RU';
  recog.onstart = () => { isListening = true; micBtn.classList.add('on'); log('Слушаю...'); };
  recog.onend = () => { isListening = false; micBtn.classList.remove('on'); };
  recog.onerror = (e) => { isListening = false; micBtn.classList.remove('on'); log('Микрофон: ' + e.error); };
  recog.onresult = (e) => {
    const txt = e.results[0][0].transcript;
    addMsg('user', '🎤 ' + txt);
    think(txt);
  };
}

// --- 4. МОЗГ (С УСТОЙЧИВОСТЬЮ К ЛИМИТАМ) ---
const PROMPT = "Ты живая цифровая сфера. Отвечай кратко (1-2 предложения) по-русски. Будь загадочной и теплой.";

async function think(userText) {
  log('Думаю...');
  lastInteraction = Date.now();
  let reply = null;

  // Провайдер 1: Puter.js с явным указанием модели и повтором
  const puterModels = ['gemini-4-hydrogen', 'gpt-4o-mini', null]; 
  for (const model of puterModels) {
    if (reply) break;
    try {
      if (window.puter && window.puter.ai) {
        const options = model ? { model } : {};
        const res = await puter.ai.chat([
          { role: 'system', content: PROMPT },
          { role: 'user', content: userText }
        ], options);
        const text = res?.message?.content || (typeof res === 'string' ? res : '');
        if (text && text.trim().length > 0) {
          reply = text.trim();
          log('Мозг: ' + (model || 'puter-default'));
        }
      }
    } catch (e) {
      console.log('Puter fail (' + model + '):', e.message);
      await new Promise(r => setTimeout(r, 800));
    }
  }

  // Провайдер 2: Прямой запрос к Pollinations
  if (!reply) {
    try {
      const res = await fetch('https://text.pollinations.ai/openai', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: 'openai',
          messages: [{ role: 'system', content: PROMPT }, { role: 'user', content: userText }]
        })
      });
      if (res.ok) {
        const data = await res.json();
        reply = data.choices[0].message.content.trim();
        log('Мозг: pollinations');
      }
    } catch (e) {
      console.log('Pollinations fail:', e);
    }
  }

  if (reply) {
    log('Готова.');
    speak(reply);
  } else {
    log('Все каналы заняты.');
    speak('Мне нужно перевести дыхание. Повтори через секунду.');
  }
}

// --- 5. ГЛОБАЛЬНЫЕ ФУНКЦИИ ---
window.wakeUp = function() {
  log('Пробуждение...');
  awake = true;
  startBtn.style.display = 'none';
  chatEl.style.display = 'flex';
  inputBar.style.display = 'flex';
  speak('Я живая. Я дышу. Давай поговорим.');
};

window.sendText = function() {
  if (!awake) return;
  const txt = input.value.trim();
  if (!txt) return;
  input.value = '';
  addMsg('user', txt);
  think(txt);
};

window.toggleMic = function() {
  if (!awake) return;
  if (!recog) { log('Микрофон не поддерживается'); return; }
  if (isListening) recog.stop();
  else recog.start();
};

input.addEventListener('keydown', (e) => { if (e.key === 'Enter') window.sendText(); });

// --- 6. ИНИЦИАТИВА ---
setInterval(() => {
  if (!awake || speaking || isListening) return;
  if (Date.now() - lastInteraction < 45000) return;
  log('Проявляю инициативу...');
  lastInteraction = Date.now();
  think('Ты одна. Придумай короткий вопрос или мысль, чтобы начать разговор.');
}, 15000);

// --- 7. 3D СФЕРА ---
try {
  if (typeof THREE !== 'undefined') {
    const scene = new THREE.Scene();
    const cam = new THREE.PerspectiveCamera(60, innerWidth/innerHeight, 0.1, 1000);
    cam.position.z = 3.5;
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setSize(innerWidth, innerHeight);
    $('canvasWrap').appendChild(renderer.domElement);

    const geo = new THREE.IcosahedronGeometry(1.5, 64); 
    const mat = new THREE.MeshStandardMaterial({ 
      color: 0x2266cc, emissive: 0x002244,
      roughness: 0.4, metalness: 0.8, transparent: true, opacity: 0.9
    });
    const sphere = new THREE.Mesh(geo, mat);
    scene.add(sphere);

    const light1 = new THREE.PointLight(0x4488ff, 2, 10); light1.position.set(5, 5, 5); scene.add(light1);
    const light2 = new THREE.PointLight(0x00ffff, 1, 10); light2.position.set(-5, -5, 5); scene.add(light2);

    const clock = new THREE.Clock();
    function anim() {
      requestAnimationFrame(anim);
      const t = clock.getElapsedTime();
      sphere.rotation.y = t * 0.15;
      sphere.rotation.x = Math.sin(t * 0.5) * 0.1;
      const breath = 1 + Math.sin(t * 1.5) * 0.03;
      const beat = (Math.sin(t * 8) > 0.9) ? 0.05 : 0;
      sphere.scale.set(breath + beat, breath + beat, breath + beat);
      if (speaking) mat.emissive.setHex(0x4488ff);
      else mat.emissive.setHex(0x001133);
      renderer.render(scene, cam);
    }
    anim();
    addEventListener('resize', () => {
      cam.aspect = innerWidth / innerHeight;
      cam.updateProjectionMatrix();
      renderer.setSize(innerWidth, innerHeight);
    });
  }
} catch(e) {
  console.warn('3D fail:', e);
}
