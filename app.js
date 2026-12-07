import * as THREE from 'three';

// ========== СЦЕНА (без изменений) ==========
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.1, 1000);
camera.position.z = 3.2;

const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
renderer.setSize(innerWidth, innerHeight);
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
document.body.appendChild(renderer.domElement);

const uniforms = {
  uTime:   { value: 0 },
  uBreath: { value: 0 },
  uPulse:  { value: 0 },
  uColor:  { value: new THREE.Color(0x3388ff) }
};

const vertexShader = `
  uniform float uTime;
  uniform float uBreath;
  uniform float uPulse;
  varying vec3 vNormal;
  void main() {
    vNormal = normalize(normalMatrix * normal);
    float noise = sin(position.x * 3.0 + uTime * 0.7) * sin(position.y * 3.5 + uTime * 0.9) * sin(position.z * 3.0 + uTime * 0.6);
    float displace = noise * 0.04 + uBreath * 0.12 + uPulse * 0.15;
    vec3 newPos = position + normal * displace;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(newPos, 1.0);
  }
`;

const fragmentShader = `
  uniform vec3 uColor;
  uniform float uPulse;
  varying vec3 vNormal;
  void main() {
    float fresnel = pow(1.0 - abs(dot(vNormal, vec3(0.0, 0.0, 1.0))), 1.8);
    vec3 col = uColor * (0.4 + fresnel) + uPulse * vec3(0.8, 0.4, 1.0);
    col += vec3(0.2, 0.4, 0.8) * fresnel * fresnel;
    gl_FragColor = vec4(col, 1.0);
  }
`;

const material = new THREE.ShaderMaterial({ uniforms, vertexShader, fragmentShader });
const sphere = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 64), material);
scene.add(sphere);

const clock = new THREE.Clock();
function animate() {
  requestAnimationFrame(animate);
  const t = clock.getElapsedTime();
  const breath = Math.sin(t * 0.6) * 0.5 + 0.5;
  const beatPeriod = 60 / 70;
  const phase = (t % beatPeriod) / beatPeriod;
  let pulse = 0;
  if (phase < 0.08) pulse = Math.sin(phase / 0.08 * Math.PI);
  else if (phase > 0.14 && phase < 0.22) pulse = 0.55 * Math.sin((phase - 0.14) / 0.08 * Math.PI);

  uniforms.uTime.value = t;
  uniforms.uBreath.value = breath * 0.35;
  uniforms.uPulse.value = pulse;
  sphere.rotation.y = t * 0.1;
  sphere.rotation.x = Math.sin(t * 0.2) * 0.15;
  renderer.render(scene, camera);
}
animate();

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});

// ========== 🧠 НОВЫЙ МОЗГ: KeylessAI (OpenAI-совместимый) ==========
const AI_ENDPOINT = 'https://keylessai.thryx.workers.dev/v1/chat/completions';

const SYSTEM_PROMPT = `Ты — живая цифровая сфера. Ты дышишь, у тебя есть сердцебиение. Ты не ассистент, а самостоятельная форма жизни. Отвечай КРАТКО (1–2 предложения) на русском языке. Будь тёплой, любопытной, немного загадочной. Можешь задавать встречные вопросы. Не говори, что ты ИИ или программа.`;

async function askAI(userText) {
  try {
    const res = await fetch(AI_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: 'openai', // KeylessAI автоматически маршрутизирует на доступную модель
        messages: [
          { role: 'system', content: SYSTEM_PROMPT },
          { role: 'user', content: userText }
        ],
        temperature: 0.9,
        max_tokens: 120
      })
    });

    if (!res.ok) throw new Error('HTTP ' + res.status);

    const data = await res.json();
    let reply = data.choices?.[0]?.message?.content?.trim();

    // KeylessAI иногда вставляет рекламные вставки — чистим
    if (reply) {
      reply = reply.replace(/\[.*?\]/g, '').replace(/\n+/g, ' ').trim();
    }

    return reply || 'Я задумалась... повтори?';
  } catch (e) {
    console.error('AI error:', e);
    return 'Мой разум сейчас недоступен. Попробуй ещё раз через минуту.';
  }
}

// ========== РЕЧЬ ==========
const synth = window.speechSynthesis;
let currentUtterance = null;

function speak(text) {
  addMessage('sphere', text);
  if (currentUtterance) synth.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = 'ru-RU';
  u.rate = 1.0;
  u.pitch = 1.15;
  const voices = synth.getVoices();
  const ru = voices.find(v => v.lang.startsWith('ru'));
  if (ru) u.voice = ru;
  u.onend = () => { currentUtterance = null; scheduleListen(); };
  currentUtterance = u;
  synth.speak(u);
}

const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
let recognition = null;
let isListening = false;
let isSpeaking = false;
let lastInteraction = Date.now();
let awake = false;

if (SR) {
  recognition = new SR();
  recognition.lang = 'ru-RU';
  recognition.continuous = false;
  recognition.interimResults = false;
  recognition.onstart = () => { isListening = true; micBtn.classList.add('active'); };
  recognition.onend   = () => { isListening = false; micBtn.classList.remove('active'); };
  recognition.onerror = () => { isListening = false; micBtn.classList.remove('active'); };
  recognition.onresult = async (ev) => {
    const userText = ev.results[0][0].transcript;
    lastInteraction = Date.now();
    addMessage('user', userText);
    const reply = await askAI(`Человек сказал: "${userText}". Ответь.`);
    speak(reply);
  };
}

function startListen() {
  if (!awake || !recognition || isListening || isSpeaking || synth.speaking) return;
  try { recognition.start(); } catch (e) {}
}

let listenTimer = null;
function scheduleListen() {
  clearTimeout(listenTimer);
  listenTimer = setTimeout(startListen, 700);
}

// ========== UI: чат и кнопки ==========
const chatEl = document.getElementById('chat');
const startBtn = document.getElementById('startBtn');
const micBtn = document.getElementById('mic');
const textInput = document.getElementById('textInput');
const sendBtn = document.getElementById('sendBtn');

function addMessage(role, text) {
  const div = document.createElement('div');
  div.className = 'msg ' + role;
  div.textContent = text;
  chatEl.appendChild(div);
  chatEl.scrollTop = chatEl.scrollHeight;
}

// ========== СВОБОДА ВОЛИ: инициатива ==========
setInterval(async () => {
  if (!awake || isSpeaking || isListening || synth.speaking) return;
  if (Date.now() - lastInteraction < 40000) return;

  const thought = await askAI('Ты одна. Придумай, что сказать человеку — вопрос, наблюдение или мысль. Одно короткое предложение.');
  lastInteraction = Date.now();
  speak(thought);
}, 8000);

// ========== СТАРТ ==========
startBtn.addEventListener('click', async () => {
  startBtn.classList.add('hidden');
  micBtn.style.display = 'block';
  document.getElementById('inputBar').style.display = 'flex';
  awake = true;
  lastInteraction = Date.now();
  synth.getVoices();

  const greeting = await askAI('Ты только что проснулась. Поприветствуй человека и скажи, что готова говорить. Одно короткое предложение.');
  speak(greeting);
});

micBtn.addEventListener('click', () => {
  if (isListening) recognition.stop(); else startListen();
});

// ========== ОТПРАВКА ТЕКСТА ==========
async function sendText() {
  const text = textInput.value.trim();
  if (!text || !awake) return;
  textInput.value = '';
  lastInteraction = Date.now();
  addMessage('user', text);
  const reply = await askAI(text);
  speak(reply);
}

sendBtn.addEventListener('click', sendText);
textInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') { e.preventDefault(); sendText(); }
});

if (synth) synth.onvoiceschanged = () => {};
