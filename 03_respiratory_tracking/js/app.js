import {PoseLandmarker,FilesetResolver} from "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/+esm";
const $=id=>document.getElementById(id),cv=$("v"),cx=cv.getContext("2d"),gc=$("g"),gx=gc.getContext("2d");
const W=320,H=240,sm=document.createElement("canvas");sm.width=W;sm.height=H;
const sx=sm.getContext("2d",{willReadFrequently:true}),vid=document.createElement("video");vid.playsInline=true;vid.muted=true;
let method="A",pose=null,poseLoading=false,prev=null,cum=0,T=[],Y=[],roi={x:48,y:130,w:224,h:70},bpm=null,hist=[],disp=[],lastPose=null;
const FS=10,WIN=30,MINS=20,FFTW=20,TRIM=5; // TRIM: detik awal hasil filter dibuang (transien filter)
// ROI dengan seret mouse (koordinat kecil 320x240)
let drag=null;const pt=e=>{const r=cv.getBoundingClientRect();return[(e.clientX-r.left)/r.width*W,(e.clientY-r.top)/r.height*H]};
cv.onpointerdown=e=>{drag=pt(e)};cv.onpointermove=e=>{if(!drag)return;const[a,b]=pt(e);roi={x:Math.min(a,drag[0]),y:Math.min(b,drag[1]),w:Math.abs(a-drag[0]),h:Math.abs(b-drag[1])}};
cv.onpointerup=()=>{if(drag){reset();drag=null}};
function reset(){T=[];Y=[];cum=0;prev=null;bpm=null;hist=[];disp=[];$("bpm").textContent="--"}
function setM(m){method=m;$("mA").classList.toggle("on",m=="A");$("mB").classList.toggle("on",m=="B");reset();if(m=="B"&&!pose)loadPose()}
$("mA").onclick=()=>setM("A");$("mB").onclick=()=>setM("B");$("pp").onchange=reset;
async function loadPose(){if(poseLoading)return;poseLoading=true;$("st").textContent="Memuat model pose...";
try{const f=await FilesetResolver.forVisionTasks("https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm");
pose=await PoseLandmarker.createFromOptions(f,{baseOptions:{modelAssetPath:"https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task"},runningMode:"VIDEO",numPoses:1})}
catch(e){$("st").textContent="Model pose gagal dimuat. Cek koneksi internet lalu muat ulang."}poseLoading=false}
$("go").onclick=async()=>{try{vid.srcObject=await navigator.mediaDevices.getUserMedia({video:{width:640,height:480}});await vid.play();$("go").disabled=true;requestAnimationFrame(loop);setInterval(analyze,250)}
catch(e){$("st").textContent="Izin kamera ditolak atau kamera tidak ditemukan. Izinkan kamera lalu coba lagi."}};
// Lucas-Kanade: tiap titik grid dihitung (u,v) dari jendela 13x13, ambil median v
function lk(a,b){const vs=[],hw=6,r=roi,x0=Math.max(hw+1,Math.round(r.x)),x1=Math.min(W-hw-2,Math.round(r.x+r.w)),y0=Math.max(hw+1,Math.round(r.y)),y1=Math.min(H-hw-2,Math.round(r.y+r.h));
for(let y=y0;y<y1;y+=6)for(let x=x0;x<x1;x+=6){let xx=0,yy=0,xy=0,xt=0,yt=0;
for(let j=-hw;j<=hw;j++)for(let i=-hw;i<=hw;i++){const k=(y+j)*W+x+i,ix=(a[k+1]-a[k-1]+b[k+1]-b[k-1])/4,iy=(a[k+W]-a[k-W]+b[k+W]-b[k-W])/4,it=b[k]-a[k];xx+=ix*ix;yy+=iy*iy;xy+=ix*iy;xt+=ix*it;yt+=iy*it}
const tr=xx+yy,d=xx*yy-xy*xy,l=tr/2-Math.sqrt(Math.max(0,tr*tr/4-d));if(l<1500||d<1e-6)continue;
const v=(xy*xt-xx*yt)/d;if(Math.abs(v)<3)vs.push(v)}
if(vs.length<5)return null;vs.sort((p,q)=>p-q);return vs[vs.length>>1]}
function loop(){cx.drawImage(vid,0,0,640,480);sx.drawImage(vid,0,0,W,H);const d=sx.getImageData(0,0,W,H).data,g=new Float32Array(W*H);
for(let i=0;i<W*H;i++)g[i]=.299*d[i*4]+.587*d[i*4+1]+.114*d[i*4+2];
const t=performance.now()/1000,k=640/W;
if(method=="A"){if(prev){const v=lk(prev,g);if(v!==null){cum-=Math.max(-1,Math.min(1,v));T.push(t);Y.push(cum/roi.w)}}prev=g;
cx.strokeStyle="#d1495b";cx.lineWidth=2;cx.strokeRect(roi.x*k,roi.y*k,roi.w*k,roi.h*k)}
else if(pose){const r=pose.detectForVideo(vid,performance.now()),p=r.landmarks[0];
if(p&&p[11].visibility>.5&&p[12].visibility>.5){const w=Math.abs(p[11].x-p[12].x)*640;if(w>20){T.push(t);Y.push((p[11].y+p[12].y)/2*480/w)}
cx.fillStyle="#d1495b";[11,12].forEach(i=>{cx.beginPath();cx.arc(p[i].x*640,p[i].y*480,8,0,7);cx.fill()})}}
while(T.length&&T[0]<t-WIN-2){T.shift();Y.shift()}
requestAnimationFrame(loop)}
// Preprocessing
function resample(){const te=T[T.length-1],n=Math.min(WIN,te-T[0])*FS|0,o=[];let j=0;for(let i=0;i<n;i++){const tt=te-(n-1-i)/FS;while(j<T.length-2&&T[j+1]<tt)j++;const f=(tt-T[j])/(T[j+1]-T[j]||1);o.push(Y[j]+(Y[j+1]-Y[j])*Math.min(1,Math.max(0,f)))}return o}
function detrend(s){const n=s.length;let sx=0,sy=0,sxy=0,sxx=0;s.forEach((v,i)=>{sx+=i;sy+=v;sxy+=i*v;sxx+=i*i});const b=(n*sxy-sx*sy)/(n*sxx-sx*sx||1),a=(sy-b*sx)/n;return s.map((v,i)=>v-a-b*i)}
function bq(s,f,hp){const w=2*Math.PI*f/FS,c=Math.cos(w),al=Math.sin(w)/1.4142,a0=1+al,b=hp?[(1+c)/2,-(1+c),(1+c)/2]:[(1-c)/2,1-c,(1-c)/2],a1=-2*c/a0,a2=(1-al)/a0;let x1=0,x2=0,y1=0,y2=0;
return s.map(x=>{const y=(b[0]*x+b[1]*x1+b[2]*x2)/a0-a1*y1-a2*y2;x2=x1;x1=x;y2=y1;y1=y;return y})}
function analyze(){if(T.length<20){$("st").textContent=$("go").disabled?(method=="B"&&!pose?"Memuat model pose...":"Mengumpulkan data... pastikan bahu terlihat."):"";return}
let s=resample();if(s.length<MINS*FS){$("st").textContent="Data belum cukup: butuh "+MINS+" detik, sekarang "+(s.length/FS|0)+" detik.";disp=s;draw();return}
if($("pp").checked){s=detrend(s);s=bq(s,.1,true);s=bq(bq(s,.7,false),.7,false);s=s.slice(TRIM*FS);const sd=Math.sqrt(s.reduce((x,y)=>x+y*y,0)/s.length);s=s.map(v=>Math.max(-2.5*sd,Math.min(2.5*sd,v)))}else{const m=s.reduce((a,b)=>a+b)/s.length;s=s.map(v=>v-m)}
disp=s;draw();const seg=s.slice(-FFTW*FS),n=seg.length;let best=0,bf=0,tot=0,cnt=0;
for(let f=.1;f<=.7;f+=.005){let re=0,im=0;for(let i=0;i<n;i++){const h=.5-.5*Math.cos(2*Math.PI*i/(n-1)),a=2*Math.PI*f*i/FS;re+=seg[i]*h*Math.cos(a);im-=seg[i]*h*Math.sin(a)}const p=re*re+im*im;tot+=p;cnt++;if(p>best){best=p;bf=f}}
const q=best/(tot/cnt);if(q<4){$("bpm").textContent="--";hist=[];$("st").textContent="Sinyal napas belum jelas. Tahan badan, perbaiki cahaya, pastikan bahu terlihat.";return}
hist.push(bf*60);if(hist.length>5)hist.shift();const m=[...hist].sort((a,b)=>a-b)[hist.length>>1];bpm=m;$("bpm").textContent=m.toFixed(1);$("st").textContent="Estimasi dari jendela "+(n/FS|0)+" detik. Kualitas sinyal: "+q.toFixed(0)+"x"}
function draw(){const w=gc.width,h=gc.height;gx.clearRect(0,0,w,h);if(disp.length<2)return;const m=Math.max(...disp.map(Math.abs))||1;
gx.strokeStyle=getComputedStyle(document.body).getPropertyValue("--acc");gx.lineWidth=2;gx.beginPath();
disp.forEach((v,i)=>{const x=i/(WIN*FS)*w+(w-disp.length/(WIN*FS)*w),y=h/2-v/m*(h/2-12);i?gx.lineTo(x,y):gx.moveTo(x,y)});gx.stroke()}