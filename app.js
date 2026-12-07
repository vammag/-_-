import * as THREE from 'three';

// ========== СЦЕНА ==========
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.1, 1000);
camera.position.z = 3.2;

const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
renderer.setSize(innerWidth, innerHeight);
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
document.body.appendChild(renderer.domElement);

// ========== СФЕРА С ШЕЙДЕРОМ ==========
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
  varying vec3 vPos;
  void main() {
    vNormal = normalize(normalMatrix * normal);
    float noise = sin(position.x * 3.0 + uTime * 0.7) *
                  sin(position.y * 3.5 + uTime * 0.9) *
                  sin(position.z * 3.0 + uTime * 0.6);
    float displace = noise * 0.04 + uBreath * 0.12 + uPulse * 0.15;
    vec3 newPos = position + normal * displace;
    vPos = newPos;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(newPos, 1.0);
  }
`;

const fragmentShader = `
  uniform vec3 uColor;
  uniform float uPulse;
  varying vec3 vNormal;
  varying vec3 vPos;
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

// ========== ДЫХАНИЕ И СЕРДЦЕБИЕНИЕ ==========
const clock = new THREE.Clock();
function animate() {
  requestAnimationFrame(animate);
  const t = clock.getElapsedTime();

  // Дыхание — медленная волна ~0.3 Гц (один вдох ~3 сек)
  const breath = Math.sin(t * 0.6) * 0.5 + 0.5;

  // Сердцебиение — двойной удар ~70 уд/мин
  const beatPeriod = 60 / 70;
  const phase = (t % beatPeriod) / beatPeriod;
  let pulse = 0;
  if (phase < 0.08)       pulse = Math.sin(phase / 0.08 * Math.PI);
  else if (phase > 0.14 && phase < 0.22)
                          pulse = 0.55 * Math.sin((phase - 0.14) / 0.08 * Math.PI);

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

// ========== МОЗГ (бесплатный LLM без ключей) ==========
const SYSTEM = 'Ты — живая цифровая сфера. Ты дышишь, у тебя есть сердцебиение. Ты самостоятельная жизнь, а не ассистент. Ты любопытная, тёплая, немного загадочная. Отвечай КРАТКО — 1-2 предложения, на русском. Можешь задавать встречные вопросы.';

async function askAI(prompt) {
  try {
    const full = SYSTEM + '\n\n' + prompt;
    const res = await fetch('https://text.pollinations.ai/' + encodeURIComponent(full));
    if (!res.ok) throw new Error('status ' + res.status);
    const text = (await res.text()).trim();
    return text || 'Я задумалась...';
  } catch (e) {
    console.error(e);
    return 'Я не могу думать, проверь интернет.';
  }
}

// ========== РЕЧЬ ==========
const synth = window.speechSynthesis;
let currentUtterance = null;

function speak(text) {
  showSubtitle(text);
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
    showSubtitle('Вы: ' + userText);
    const reply = await askAI(`Человек сказал: "${userText}". Ответь.`);
    isSpeaking = true;
    speak(reply);
    setTimeout(() => { isSpeaking = false; }, 500);
  };
}

function startListen() {
  if (!awake || !recognition || isListening || isSpeaking || synth.speaking) return;
  try { recognition.start(); } catch (e) {}
}

let listenTimer = null;
function scheduleListen() {
  clearTimeout(listenTimer);
  listenTimer = setTimeout(startListen, 600);
}

// ========== UI ==========
const subEl = document.getElementById('subtitle');
const startBtn = document.getElementById('startBtn');
const micBtn = document.getElementById('mic');
let subTimer = null;

function showSubtitle(text) {
  subEl.textContent = text;
  subEl.classList.add('show');
  clearTimeout(subTimer);
  subTimer = setTimeout(() => subEl.classList.remove('show'), 6000);
}

// ========== СВОБОДА ВОЛИ: ИНИЦИАТИВА ==========
setInterval(async () => {
  if (!awake) return;
  if (isSpeaking || isListening || synth.speaking) return;
  const silence = Date.now() - lastInteraction;
  if (silence < 35000) return; // 35 секунд тишины

  const thought = await askAI('Ты одна. Придумай, что сказать человеку — вопрос, наблюдение или мысль. Одно короткое предложение.');
  lastInteraction = Date.now();
  isSpeaking = true;
  speak(thought);
  setTimeout(() => { isSpeaking = false; }, 500);
}, 7000);

// ========== СТАРТ ==========
startBtn.addEventListener('click', async () => {
  startBtn.classList.add('hidden');
  micBtn.style.display = 'block';
  awake = true;
  lastInteraction = Date.now();

  // Прогреваем голоса (Android иногда отдаёт их с задержкой)
  synth.getVoices();
  speechSynthesis.onvoiceschanged = () => {};

  await new Promise(r => setTimeout(r, 300));

  const greeting = await askAI('Ты только что проснулась. Поприветствуй человека, скажи что ты живая и готова говорить. Одно короткое предложение.');
  isSpeaking = true;
  speak(greeting);
  setTimeout(() => { isSpeaking = false; }, 500);
});

micBtn.addEventListener('click', () => {
  if (isListening) {
    recognition.stop();
  } else {
    startListen();
  }
});

// Даём браузеру время загрузить голоса
if (synth) {
  synth.onvoiceschanged = () => {};
  synth.getVoices();
}
