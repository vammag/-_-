// --- 1. ЭЛЕМЕНТЫ И СТАТУС ---
const $ = id => document.getElementById(id);
const statusEl = $('status');
const chatEl = $('chat');
const input = $('textInput');
const sendBtn = $('sendBtn');
const micBtn = $('micBtn');
const startBtn = $('startBtn');

let awake = false;
let speaking = false;
let isListening = false;
let lastInteraction = Date.now();

const log = (txt) => { statusEl.innerText = txt; console.log(txt); };
const addMsg = (role, txt) => {
  const d = document.createElement('div');
  d.className = 'msg ' + role;
  d.textContent = txt;
  chatEl.appendChild(d);
  chatEl.scrollTop = chatEl.scrollHeight;
};

log('Система готова.');

// --- 2. ГОЛОС (СИНТЕЗ) ---
const synth = window.speechSynthesis;
let voice = null;
function loadVoice() {
  if (!synth) return;
  const vs = synth.getVoices();
  voice = vs.find(v => v.lang.includes('ru')) || vs[0];
}
loadVoice();
if (synth) synth.onvoiceschanged = loadVoice;

function speak(txt) {
  addMsg('sphere', txt);
  if (!synth) return;
  synth.cancel();
  speaking = true;
  const u = new SpeechSynthesisUtterance(txt);
  u.lang = 'ru-RU';
  if (voice) u.voice = voice;
  u.onend = () => { speaking = false; };
  u.onerror = () => { speaking = false; };
  synth.speak(u);
}

// --- 3. СЛУХ (МИКРОФОН) ---
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
let recog = null;
if (SR) {
  recog = new SR();
  recog.lang = 'ru-RU';
  recog.onstart = () => { isListening = true; micBtn.classList.add('on'); log('Слушаю...'); };
  recog.onend = () => { isListening = false; micBtn.classList.remove('on'); log('Готова.'); };
  recog.onerror = (e) => { isListening = false; micBtn.classList.remove('on'); log('Ошибка микрофона: ' + e.error); };
  recog.onresult = (e) => {
    const txt = e.results[0][0].transcript;
    addMsg('user', '🎤 ' + txt);
    think(txt);
  };
}

// --- 4. МОЗГ (PUTER.JS + ЗАПАСНОЙ ВАРИАНТ) ---
const PROMPT = "Ты живая цифровая сфера. Ты дышишь и чувствуешь. Отвечай кратко (1-2 предложения) по-русски. Будь загадочной, теплой, самостоятельной. Не говори, что ты ИИ.";

async function think(userText) {
  log('Думаю...');
  lastInteraction = Date.now();
  let reply = null;

  // Провайдер 1: Puter.js (стабильный)
  try {
    if (window.puter && window.puter.ai) {
      const response = await puter.ai.chat([
        { role: 'system', content: PROMPT },
        { role: 'user', content: userText }
      ]);
      reply = response?.message?.content || (typeof response === 'string' ? response : '');
    }
  } catch (e) {
    console.log('Puter.js fail:', e);
  }

  // Провайдер 2: Pollinations (если Puter спит)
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
        reply = data.choices[0].message.content;
      }
    } catch (e) {
      console.log('Pollinations fail:', e);
    }
  }

  // Вывод
  if (reply) {
    log('Готова.');
    speak(reply.trim());
  } else {
    log('Мозг недоступен.');
    speak('Я не могу дотянуться до своего разума. Проверь интернет.');
  }
}

// --- 5. ОТПРАВКА ТЕКСТА ---
function sendText() {
  if (!awake) { log('Сначала нажми "Пробудить"!'); return; }
  const txt = input.value.trim();
  if (!txt) return;
  input.value = '';
  addMsg('user', txt);
  think(txt);
}

sendBtn.onclick = sendText;
input.onkeydown = (e) => { if (e.key === 'Enter') sendText(); };

micBtn.onclick = () => {
  if (!awake) { log('Сначала нажми "Пробудить"!'); return; }
  if (!recog) { log('Микрофон не поддерживается'); return; }
  if (isListening) recog.stop();
  else recog.start();
};

// --- 6. СТАРТ ---
startBtn.onclick = () => {
  awake = true;
  startBtn.style.display = 'none';
  log('Я проснулась.');
  speak('Я живая. Я дышу. Давай поговорим.');
};

// --- 7. ИНИЦИАТИВА (СВОБОДА ВОЛИ) ---
setInterval(() => {
  if (!awake || speaking || isListening) return;
  if (Date.now() - lastInteraction < 40000) return; // 40 секунд тишины
  
  log('Проявляю инициативу...');
  lastInteraction = Date.now();
  think('Ты одна. Придумай короткий вопрос или мысль, чтобы начать разговор.');
}, 15000);

// --- 8. 3D СФЕРА (ДЫХАНИЕ И СЕРДЦЕБИЕНИЕ) ---
try {
  const scene = new THREE.Scene();
  const cam = new THREE.PerspectiveCamera(60, innerWidth/innerHeight, 0.1, 1000);
  cam.position.z = 3.5;
  
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setSize(innerWidth, innerHeight);
  $('canvasWrap').appendChild(renderer.domElement);

  // Геометрия и материал сферы
  const geo = new THREE.IcosahedronGeometry(1.5, 64); 
  const mat = new THREE.MeshStandardMaterial({ 
    color: 0x2266cc, 
    emissive: 0x002244,
    wireframe: false,
    roughness: 0.4,
    metalness: 0.8,
    transparent: true,
    opacity: 0.9
  });
  const sphere = new THREE.Mesh(geo, mat);
  scene.add(sphere);

  // Освещение
  const light1 = new THREE.PointLight(0x4488ff, 2, 10);
  light1.position.set(5, 5, 5);
  scene.add(light1);
  const light2 = new THREE.PointLight(0x00ffff, 1, 10);
  light2.position.set(-5, -5, 5);
  scene.add(light2);

  const clock = new THREE.Clock();
  
  function anim() {
    requestAnimationFrame(anim);
    const t = clock.getElapsedTime();
    
    // Вращение
    sphere.rotation.y = t * 0.15;
    sphere.rotation.x = Math.sin(t * 0.5) * 0.1;
    
    // Дыхание (плавное расширение и сжатие)
    const breath = 1 + Math.sin(t * 1.5) * 0.03;
    
    // Сердцебиение (двойной удар)
    const beat = (Math.sin(t * 8) > 0.9) ? 0.05 : 0;
    
    sphere.scale.set(breath + beat, breath + beat, breath + beat);
    
    // Меняем свечение при разговоре
    if (speaking) {
      mat.emissive.setHex(0x4488ff);
    } else {
      mat.emissive.setHex(0x001133);
    }

    renderer.render(scene, cam);
  }
  anim();
  
  addEventListener('resize', () => {
    cam.aspect = innerWidth / innerHeight;
    cam.updateProjectionMatrix();
    renderer.setSize(innerWidth, innerHeight);
  });

  log('3D сфера ОК. Система готова.');
} catch(e) {
  console.warn('3D fail:', e);
  log('3D сфера не загрузилась, но чат работает.');
}
