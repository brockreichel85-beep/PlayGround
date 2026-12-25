import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.161.0/build/three.module.js';

const container = document.querySelector('#world');
const scene = new THREE.Scene();
scene.background = new THREE.Color('#c6e8ed');
scene.fog = new THREE.Fog('#c6e8ed', 25, 68);
const camera = new THREE.PerspectiveCamera(68, innerWidth / innerHeight, .1, 100);
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.6));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;
container.appendChild(renderer.domElement);

scene.add(new THREE.HemisphereLight('#f0fff2', '#78947e', 2.1));
const sun = new THREE.DirectionalLight('#fff0cb', 3.1);
sun.position.set(-12, 22, 10); sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024);
sun.shadow.camera.left = -22; sun.shadow.camera.right = 22;
sun.shadow.camera.top = 22; sun.shadow.camera.bottom = -22;
sun.shadow.bias = -.0005;
scene.add(sun);
const cubeGeo = new THREE.BoxGeometry(1, 1, 1);
const palette = {
  grass: [new THREE.MeshStandardMaterial({ color: '#70b968', roughness: 1 }), new THREE.MeshStandardMaterial({ color: '#609f58', roughness: 1 }), new THREE.MeshStandardMaterial({ color: '#91d36d', roughness: 1 }), new THREE.MeshStandardMaterial({ color: '#956e4c', roughness: 1 }), new THREE.MeshStandardMaterial({ color: '#6aa95c', roughness: 1 }), new THREE.MeshStandardMaterial({ color: '#619c56', roughness: 1 })],
  stone: [new THREE.MeshStandardMaterial({ color: '#aeb8aa', roughness: 1 }), new THREE.MeshStandardMaterial({ color: '#9da99c', roughness: 1 }), new THREE.MeshStandardMaterial({ color: '#c4c9b9', roughness: 1 }), new THREE.MeshStandardMaterial({ color: '#849187', roughness: 1 }), new THREE.MeshStandardMaterial({ color: '#aab4a5', roughness: 1 }), new THREE.MeshStandardMaterial({ color: '#9ca89b', roughness: 1 })],
  wood: [new THREE.MeshStandardMaterial({ color: '#ad794e', roughness: 1 }), new THREE.MeshStandardMaterial({ color: '#a27049', roughness: 1 }), new THREE.MeshStandardMaterial({ color: '#d8b27b', roughness: 1 }), new THREE.MeshStandardMaterial({ color: '#c89b68', roughness: 1 }), new THREE.MeshStandardMaterial({ color: '#b57d50', roughness: 1 }), new THREE.MeshStandardMaterial({ color: '#aa744a', roughness: 1 })]
};
const blocks = new Map();
const blockMeshes = [];
const keyOf = (x,y,z) => `${x},${y},${z}`;
const blocksById = { grass: 24, stone: 18, wood: 18 };
let builtCount = 0;
let toastTimer;
let currentTarget = null;
let selected = 'grass';
let soundOn = true;
let audioContext;
const clamp = (v, min, max) => Math.max(min, Math.min(max, v));

function addBlock(x, y, z, type, playerPlaced = false) {
  const key = keyOf(x,y,z);
  if (blocks.has(key)) return null;
  const mesh = new THREE.Mesh(cubeGeo, palette[type]);
  mesh.position.set(x + .5, y + .5, z + .5);
  mesh.castShadow = true; mesh.receiveShadow = true;
  mesh.userData = { x, y, z, type, playerPlaced };
  scene.add(mesh); blocks.set(key, mesh); blockMeshes.push(mesh);
  return mesh;
}
function removeBlock(mesh) {
  const { x,y,z } = mesh.userData;
  scene.remove(mesh); blocks.delete(keyOf(x,y,z));
  const i = blockMeshes.indexOf(mesh); if (i !== -1) blockMeshes.splice(i,1);
  return mesh.userData;
}
function terrainHeight(x,z) {
  const rolling = Math.sin(x * .43 + z * .23) * .45 + Math.cos(z * .38 - x * .17) * .34;
  return (rolling > .42 ? 1 : 0);
}
// Soft rolling island, with a quiet stone layer beneath the meadow.
for (let x = -14; x < 14; x++) for (let z = -14; z < 14; z++) {
  const top = terrainHeight(x,z);
  addBlock(x, top, z, 'grass');
  addBlock(x, top - 1, z, 'stone');
  if ((x * 7 + z * 11) % 4 === 0) addBlock(x, top - 2, z, 'stone');
}
function tree(x,z,scale=1) {
  const base = terrainHeight(x,z) + 1;
  const height = Math.round(3 * scale);
  for (let y=0; y<height; y++) addBlock(x,base+y,z,'wood');
  const crownY = base + height - 1;
  for (let dx=-2; dx<=2; dx++) for (let dz=-2; dz<=2; dz++) for (let dy=0; dy<=2; dy++) {
    if (Math.abs(dx) + Math.abs(dz) + Math.max(0,dy-1) <= 3 && !(dx===0 && dz===0 && dy<1)) addBlock(x+dx,crownY+dy,z+dz,'grass');
  }
}
tree(-5,-4,1.2); tree(5,-6,1.1); tree(8,1,.95); tree(-9,2,1.1); tree(3,5,.9);
// Smooth pebble formations frame the clearing without crowding the build area.
function boulder(x,z,rx,rz) {
  const base=terrainHeight(x,z)+1;
  for(let dx=-rx;dx<=rx;dx++) for(let dz=-rz;dz<=rz;dz++) {
    if(dx*dx/(rx*rx+.5)+dz*dz/(rz*rz+.5)<1.15) addBlock(x+dx,base,z+dz,'stone');
  }
}
boulder(-10,-8,2,1); boulder(10,-10,2,2); boulder(-11,8,2,2);
// Tiny floating cloud puffs add a little depth to the horizon.
const cloudMat = new THREE.MeshStandardMaterial({ color:'#f7fff0', roughness:1, transparent:true, opacity:.72 });
for (const [x,y,z,s] of [[-13,11,-19,1.4],[8,13,-24,1.8],[17,9,-12,1.1],[-20,14,-4,1.7]]) {
  const cloud = new THREE.Group();
  for(let i=0;i<4;i++){const puff=new THREE.Mesh(new THREE.BoxGeometry(2.4*s, .75*s, 1.1*s),cloudMat);puff.position.set((i-1.5)*1.25*s, i%2*.25*s, 0);cloud.add(puff)}
  cloud.position.set(x,y,z);scene.add(cloud);
}

const player = { x: .5, z: 1.5, feet: terrainHeight(0,1)+1, vy: 0, yaw: -.22, pitch: -.08, grounded: true };
const keys = new Set();
const moveInput = { x: 0, y: 0 };
const raycaster = new THREE.Raycaster();
raycaster.far = 6;
let lastTime = performance.now();
const isMobile = matchMedia('(pointer:coarse)').matches || innerWidth < 700;

function terrainTopAt(x,z) {
  const cx = Math.floor(x), cz = Math.floor(z);
  let highest = -100;
  for (let y=8; y>=-3; y--) if (blocks.has(keyOf(cx,y,cz))) { highest=y+1; break; }
  return highest;
}
function findTarget() {
  camera.updateMatrixWorld();
  raycaster.setFromCamera(new THREE.Vector2(0,0),camera);
  const hit = raycaster.intersectObjects(blockMeshes,false)[0];
  if (!hit) { currentTarget=null; document.querySelector('#targetLabel').classList.remove('show'); return; }
  currentTarget = hit;
  const {type}=hit.object.userData;
  document.querySelector('#targetLabel').textContent = `${type[0].toUpperCase()+type.slice(1)} block`;
  document.querySelector('#targetLabel').classList.add('show');
}
function sound(frequency=440, duration=.07, shape='sine') {
  if (!soundOn) return;
  try {
    audioContext ||= new AudioContext();
    const osc=audioContext.createOscillator(), gain=audioContext.createGain();
    osc.type=shape; osc.frequency.value=frequency;
    gain.gain.setValueAtTime(.035,audioContext.currentTime);
    gain.gain.exponentialRampToValueAtTime(.001,audioContext.currentTime+duration);
    osc.connect(gain);gain.connect(audioContext.destination);osc.start();osc.stop(audioContext.currentTime+duration);
  } catch {}
}
function showToast(message) {
  const el=document.querySelector('#toast');el.textContent=message;el.classList.add('show');
  clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.classList.remove('show'),1500);
}
function updateInventory() {
  for (const id of ['grass','stone','wood']) document.querySelector(`#count-${id}`).textContent=blocksById[id];
  document.querySelector('#builtCount').textContent=builtCount;
}
function breakTarget() {
  if (!currentTarget) { showToast('Aim at a block first'); return; }
  const data=removeBlock(currentTarget.object);
  blocksById[data.type]=Math.min(99,blocksById[data.type]+1);
  if(data.playerPlaced) builtCount=Math.max(0,builtCount-1);
  currentTarget=null;updateInventory();sound(190,.11,'triangle');
  showToast(`+1 ${data.type} block`);
}
function placeTarget() {
  if (!currentTarget) { showToast('Aim at a block face to build'); return; }
  if (blocksById[selected] < 1) { showToast(`Out of ${selected} blocks`); return; }
  const hit=currentTarget;
  const normal=hit.face.normal.clone().transformDirection(hit.object.matrixWorld);
  const point=hit.point.clone().addScaledVector(normal,.02);
  const x=Math.floor(point.x),y=Math.floor(point.y),z=Math.floor(point.z);
  if(blocks.has(keyOf(x,y,z))) return;
  if(Math.abs(x-player.x)<.65 && Math.abs(z-player.z)<.65 && y < player.feet+1.8) {showToast('Too close to place there');return;}
  addBlock(x,y,z,selected,true);blocksById[selected]--;builtCount++;
  updateInventory();sound(560,.07,'sine');showToast(`${selected[0].toUpperCase()+selected.slice(1)} placed`);
}
function jump() { if(player.grounded){player.vy=7.1;player.grounded=false;sound(340,.08,'sine')} }
function setSelected(name) {
  selected=name;
  document.querySelectorAll('.block-card').forEach(button=>{
    const active=button.dataset.block===name;
    button.classList.toggle('selected',active);button.setAttribute('aria-pressed',String(active));
  });
  sound(430,.04);
}

// Initial view: face into the open meadow and the grove.
camera.position.set(player.x,player.feet+1.58,player.z);
camera.rotation.order='YXZ';
camera.rotation.set(player.pitch,player.yaw,0);

function update(dt) {
  let ix=moveInput.x, iz=moveInput.y;
  if(keys.has('KeyA')||keys.has('ArrowLeft'))ix-=1;
  if(keys.has('KeyD')||keys.has('ArrowRight'))ix+=1;
  if(keys.has('KeyW')||keys.has('ArrowUp'))iz-=1;
  if(keys.has('KeyS')||keys.has('ArrowDown'))iz+=1;
  const length=Math.hypot(ix,iz);
  if(length>1){ix/=length;iz/=length;}
  const forwardX=-Math.sin(player.yaw), forwardZ=-Math.cos(player.yaw);
  const rightX=Math.cos(player.yaw),rightZ=-Math.sin(player.yaw);
  const speed=4.8*dt;
  const nextX=player.x+(rightX*ix+forwardX*(-iz))*speed;
  const nextZ=player.z+(rightZ*ix+forwardZ*(-iz))*speed;
  const nextFloor=terrainTopAt(nextX,nextZ);
  if(nextFloor>-50 && (nextFloor<=player.feet+.58 || !player.grounded)) {player.x=nextX;player.z=nextZ;}
  player.x=clamp(player.x,-13.1,13.1);player.z=clamp(player.z,-13.1,13.1);
  player.vy-=19*dt;player.feet+=player.vy*dt;
  const floor=terrainTopAt(player.x,player.z);
  if(player.feet<=floor){player.feet=floor;player.vy=0;player.grounded=true;}
  camera.position.set(player.x,player.feet+1.58,player.z);
  camera.rotation.set(player.pitch,player.yaw,0,'YXZ');
  document.querySelector('#coords').textContent=`${Math.floor(player.x)}, ${Math.floor(player.z)}`;
  findTarget();
}
function frame(now) {
  requestAnimationFrame(frame);
  const dt=Math.min(.045,(now-lastTime)/1000);lastTime=now;
  update(dt);renderer.render(scene,camera);
}
requestAnimationFrame(frame);

const canvas=renderer.domElement;
canvas.addEventListener('contextmenu',e=>e.preventDefault());
canvas.addEventListener('pointerdown',e=>{
  if(e.pointerType==='mouse'){
    if(document.pointerLockElement!==canvas) canvas.requestPointerLock?.();
    if(e.button===0) breakTarget(); if(e.button===2) placeTarget();
  } else {
    canvas.setPointerCapture(e.pointerId);canvas.dataset.dragging='1';canvas.dataset.lastX=e.clientX;canvas.dataset.lastY=e.clientY;
  }
});
canvas.addEventListener('pointermove',e=>{
  if(e.pointerType==='mouse'&&document.pointerLockElement===canvas){player.yaw-=e.movementX*.0022;player.pitch=clamp(player.pitch-e.movementY*.0022,-1.15,.85);return;}
  if(e.pointerType!=='mouse'&&canvas.dataset.dragging==='1'){
    const dx=e.clientX-Number(canvas.dataset.lastX),dy=e.clientY-Number(canvas.dataset.lastY);
    player.yaw-=dx*.006;player.pitch=clamp(player.pitch-dy*.005,-1.15,.85);
    canvas.dataset.lastX=e.clientX;canvas.dataset.lastY=e.clientY;
  }
});
canvas.addEventListener('pointerup',()=>canvas.dataset.dragging='0');
canvas.addEventListener('pointercancel',()=>canvas.dataset.dragging='0');
addEventListener('keydown',e=>{
  if(['Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code))e.preventDefault();
  keys.add(e.code);
  if(e.code==='Space')jump();
  if(e.code==='Digit1')setSelected('grass');if(e.code==='Digit2')setSelected('stone');if(e.code==='Digit3')setSelected('wood');
  if(e.code==='KeyF')breakTarget();if(e.code==='KeyE')placeTarget();
});
addEventListener('keyup',e=>keys.delete(e.code));
addEventListener('blur',()=>keys.clear());

for(const button of document.querySelectorAll('.block-card'))button.addEventListener('click',()=>setSelected(button.dataset.block));
document.querySelector('#breakButton').addEventListener('pointerdown',e=>{e.preventDefault();breakTarget()});
document.querySelector('#placeButton').addEventListener('pointerdown',e=>{e.preventDefault();placeTarget()});
document.querySelector('#jumpButton').addEventListener('pointerdown',e=>{e.preventDefault();jump()});
document.querySelector('#questClose').addEventListener('click',()=>document.querySelector('.quest-card').classList.add('hidden'));
document.querySelector('#soundToggle').addEventListener('click',()=>{
  soundOn=!soundOn;document.querySelector('#soundIcon').textContent=soundOn?'♫':'♪';
  document.querySelector('#soundToggle').style.opacity=soundOn?'1':'.55';if(soundOn)sound(520,.07);
});
const joystick=document.querySelector('#joystick'),knob=joystick.querySelector('.joystick-knob');let joystickId=null;
function moveStick(e){const rect=joystick.getBoundingClientRect(),cx=rect.left+rect.width/2,cy=rect.top+rect.height/2;let dx=e.clientX-cx,dy=e.clientY-cy;const max=37,len=Math.hypot(dx,dy);if(len>max){dx=dx/len*max;dy=dy/len*max;}knob.style.transform=`translate(${dx}px, ${dy}px)`;moveInput.x=dx/max;moveInput.y=dy/max;}
joystick.addEventListener('pointerdown',e=>{e.preventDefault();joystickId=e.pointerId;joystick.setPointerCapture(e.pointerId);moveStick(e)});
joystick.addEventListener('pointermove',e=>{if(e.pointerId===joystickId)moveStick(e)});
function releaseStick(e){if(e.pointerId!==joystickId)return;joystickId=null;moveInput.x=0;moveInput.y=0;knob.style.transform='translate(0,0)';}
joystick.addEventListener('pointerup',releaseStick);joystick.addEventListener('pointercancel',releaseStick);

function resize(){camera.aspect=innerWidth/innerHeight;camera.fov=innerWidth<700?74:68;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);}
addEventListener('resize',resize);resize();
updateInventory();
setTimeout(()=>document.querySelector('#loading').classList.add('done'),450);
setTimeout(()=>document.querySelector('#loading').remove(),1000);
