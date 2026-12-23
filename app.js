(function(){
"use strict";

const N=2048,FS=256;
let raw=[],reference=[],filtered=[],hasFilter=false,monitoring=false;
let monitorTimer=null,monitorStartedAt=0,liveSampleIndex=N;
const LIVE_CHUNK=32,LIVE_INTERVAL=250;
const $=id=>document.getElementById(id);

const titles={
dashboard:"대시보드",analysis:"신호 분석",filter:"디지털 필터",
performance:"성능 평가",system:"시스템 정보"
};

function go(page){
if(!titles[page])return;
document.querySelectorAll(".page").forEach(el=>el.classList.toggle("active",el.id===page));
document.querySelectorAll(".nav").forEach(el=>el.classList.toggle("active",el.dataset.page===page));
$("pageTitle").textContent=titles[page];
requestAnimationFrame(()=>{drawAll();});
}

document.querySelectorAll(".nav").forEach(button=>{
button.addEventListener("click",()=>go(button.dataset.page));
});
document.querySelectorAll("[data-go]").forEach(button=>{
button.addEventListener("click",()=>go(button.dataset.go));
});

function generateData(){
stopMonitoring(false);
raw=[];reference=[];filtered=[];hasFilter=false;
liveSampleIndex=0;
for(let i=0;i<N;i++){
const t=i/FS;
const brain=.75*Math.sin(2*Math.PI*10*t)+.35*Math.sin(2*Math.PI*6*t)+.18*Math.sin(2*Math.PI*2*t);
const noise=.45*(Math.random()*2-1)+.35*Math.sin(2*Math.PI*50*t)+.15*Math.sin(2*Math.PI*75*t);
reference.push(brain);
raw.push(brain+noise);
}
filtered=raw.slice();
liveSampleIndex=N;
$("sampleCount").textContent=N.toLocaleString();
$("filterState").textContent="대기 중";
$("beforeRMSE").textContent="-";
$("afterRMSE").textContent="-";
$("errorRate").textContent="-";
$("evaluationState").textContent="대기";
$("performanceReport").textContent="필터를 적용하면 평가 결과가 표시됩니다.";
$("analysisResult").textContent="필터 적용 후 분석을 실행하세요.";
$("filterResult").textContent="새 데이터가 생성되었습니다. 필터 설정에서 필터를 선택한 뒤 적용 버튼을 누르세요.";
if($("monitorStatus"))$("monitorStatus").textContent="새 가상 뇌파 데이터가 생성되었습니다. 측정을 시작하거나 필터를 적용할 수 있습니다.";
if($("sampleCount"))$("sampleCount").textContent=N.toLocaleString();
drawAll();
}

function movingAverage(data,size){
const out=new Array(data.length),half=Math.floor(size/2);
for(let i=0;i<data.length;i++){
let sum=0,count=0;
for(let j=Math.max(0,i-half);j<=Math.min(data.length-1,i+half);j++){sum+=data[j];count++;}
out[i]=sum/count;
}
return out;
}

function notchFilter(data,freq){
let s=0,c=0;
for(let i=0;i<data.length;i++){
const a=2*Math.PI*freq*i/FS;
s+=data[i]*Math.sin(a);c+=data[i]*Math.cos(a);
}
const sa=2*s/data.length,ca=2*c/data.length;
return data.map((v,i)=>{
const a=2*Math.PI*freq*i/FS;
return v-sa*Math.sin(a)-ca*Math.cos(a);
});
}

function processSignal(){
const mode=$("filterMode").value;
const freq=Number($("powerFreq").value);
const scale=Number($("noiseLevel").value)/50;
let data=raw.map((v,i)=>reference[i]+(v-reference[i])*scale);

if(mode==="low")data=movingAverage(data,11);
if(mode==="high"){
const low=movingAverage(data,41);
data=data.map((v,i)=>v-low[i]);
}
if(mode==="notch")data=notchFilter(data,freq);
if(mode==="band"||mode==="both"){
data=movingAverage(data,11);
const baseline=movingAverage(data,101);
data=data.map((v,i)=>v-baseline[i]);
}
if(mode==="both")data=notchFilter(data,freq);
return data;
}

function rmse(a,b){
let sum=0;
for(let i=0;i<a.length;i++){const d=a[i]-b[i];sum+=d*d;}
return Math.sqrt(sum/a.length);
}

function applyFilter(){
filtered=processSignal();
hasFilter=true;
const before=rmse(raw,reference),after=rmse(filtered,reference);
const rate=(before-after)/before*100;
$("filterState").textContent="적용 완료";
$("beforeRMSE").textContent=before.toFixed(4);
$("afterRMSE").textContent=after.toFixed(4);
$("errorRate").textContent=rate.toFixed(1)+"%";
$("evaluationState").textContent="완료";
$("filterResult").innerHTML=
"필터 적용 완료<br>선택 알고리즘: "+$("filterMode").selectedOptions[0].text+
"<br>전원 잡음: "+$("powerFreq").value+"Hz"+
"<br>잡음 강도: "+$("noiseLevel").value+"%"+
"<br>필터링 전 RMSE: "+before.toFixed(4)+
"<br>필터링 후 RMSE: "+after.toFixed(4);
$("performanceReport").innerHTML=
"필터링 전 RMSE: "+before.toFixed(4)+
"<br>필터링 후 RMSE: "+after.toFixed(4)+
"<br>오차 변화율: "+rate.toFixed(2)+"%"+
"<br><br>"+(rate>0?"기준 신호와 비교했을 때 오차가 감소했습니다.":"이번 설정에서는 오차가 감소하지 않았습니다. 다른 필터를 적용해 비교할 수 있습니다.");
drawAll();
}

function drawChart(id,series){
const canvas=$(id);
if(!canvas||canvas.clientWidth===0)return;
const width=canvas.clientWidth,height=190,dpr=window.devicePixelRatio||1;
canvas.width=Math.round(width*dpr);
canvas.height=Math.round(height*dpr);
const ctx=canvas.getContext("2d");
ctx.setTransform(dpr,0,0,dpr,0,0);
ctx.clearRect(0,0,width,height);
ctx.strokeStyle="#24364d";
for(let j=1;j<5;j++){
const y=height*j/5;
ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(width,y);ctx.stroke();
}
const colors=["#55d9ff","#f4a65b","#47dba5"];
series.forEach((data,index)=>{
if(!data||!data.length)return;
ctx.beginPath();ctx.strokeStyle=colors[index];ctx.lineWidth=1.5;
const step=Math.max(1,Math.floor(data.length/(width*1.5)));
let first=true;
for(let i=0;i<data.length;i+=step){
const x=i/(data.length-1)*width,y=height/2-data[i]*35;
if(first){ctx.moveTo(x,y);first=false;}else ctx.lineTo(x,y);
}
ctx.stroke();
});
ctx.fillStyle="#8ba1be";ctx.font="10px Arial";
ctx.fillText("0 sec",8,14);ctx.fillText("8 sec",width-42,14);
}

// FFT를 이용해 시간 영역 신호를 주파수 영역으로 변환
function getSpectrum(data){
 const n=data.length;
 const real=new Array(n),imag=new Array(n).fill(0);
 let windowSum=0;
 for(let i=0;i<n;i++){
  const w=0.5-0.5*Math.cos(2*Math.PI*i/(n-1));
  real[i]=data[i]*w;
  windowSum+=w;
 }
 let j=0;
 for(let i=1;i<n;i++){
  let bit=n>>1;
  while(j&bit){j^=bit;bit>>=1;}
  j^=bit;
  if(i<j){
   [real[i],real[j]]=[real[j],real[i]];
   [imag[i],imag[j]]=[imag[j],imag[i]];
  }
 }
 for(let size=2;size<=n;size*=2){
  const half=size/2,angle=-2*Math.PI/size;
  for(let start=0;start<n;start+=size){
   for(let k=0;k<half;k++){
    const wr=Math.cos(angle*k),wi=Math.sin(angle*k);
    const even=start+k,odd=even+half;
    const tr=wr*real[odd]-wi*imag[odd];
    const ti=wr*imag[odd]+wi*real[odd];
    real[odd]=real[even]-tr;
    imag[odd]=imag[even]-ti;
    real[even]+=tr;
    imag[even]+=ti;
   }
  }
 }
 const result=[];
 for(let k=0;k<=n/2;k++){
  let amplitude=Math.hypot(real[k],imag[k])/windowSum;
  if(k!==0&&k!==n/2)amplitude*=2;
  result.push({frequency:k*FS/n,amplitude});
 }
 return result;
}

function drawSpectrumChart(id,series){
 const canvas=$(id);
 if(!canvas||canvas.clientWidth===0)return;
 const width=canvas.clientWidth,height=210,dpr=window.devicePixelRatio||1;
 canvas.width=Math.round(width*dpr);
 canvas.height=Math.round(height*dpr);
 const ctx=canvas.getContext("2d");
 ctx.setTransform(dpr,0,0,dpr,0,0);
 ctx.clearRect(0,0,width,height);
 const left=45,right=12,top=14,bottom=30;
 const plotW=width-left-right,plotH=height-top-bottom,maxFreq=80;
 const spectra=series.map(data=>data&&data.length?getSpectrum(data):[]);
 let maxAmp=0;
 spectra.forEach(spec=>spec.forEach(p=>{
  if(p.frequency<=maxFreq)maxAmp=Math.max(maxAmp,p.amplitude);
 }));
 if(maxAmp===0)maxAmp=1;
 maxAmp*=1.12;
 ctx.font="10px Arial";
 ctx.textAlign="right";
 ctx.textBaseline="middle";
 ctx.strokeStyle="#24364d";
 ctx.fillStyle="#8ba1be";
 for(let i=0;i<=4;i++){
  const y=top+plotH*i/4;
  ctx.beginPath();ctx.moveTo(left,y);ctx.lineTo(width-right,y);ctx.stroke();
  ctx.fillText((maxAmp*(1-i/4)).toFixed(2),left-7,y);
 }
 ctx.textAlign="center";
 ctx.textBaseline="top";
 for(let f=0;f<=maxFreq;f+=20){
  const x=left+plotW*f/maxFreq;
  ctx.beginPath();ctx.moveTo(x,top);ctx.lineTo(x,top+plotH);ctx.stroke();
  ctx.fillText(f+" Hz",x,height-bottom+7);
 }
 const colors=["#55d9ff","#f4a65b","#47dba5"];
 spectra.forEach((spec,index)=>{
  if(!spec.length)return;
  ctx.beginPath();ctx.strokeStyle=colors[index];ctx.lineWidth=1.6;
  let started=false;
  spec.forEach(point=>{
   if(point.frequency>maxFreq)return;
   const x=left+plotW*point.frequency/maxFreq;
   const y=top+plotH-(point.amplitude/maxAmp)*plotH;
   if(!started){ctx.moveTo(x,y);started=true;}
   else ctx.lineTo(x,y);
  });
  ctx.stroke();
 });
 ctx.fillStyle="#8ba1be";
 ctx.textAlign="left";
 ctx.fillText("Amplitude",left,2);
}

function drawAll(){
drawChart("rawChart",[raw]);
drawChart("cleanChart",[hasFilter?filtered:raw]);
drawChart("compareChart",[raw,reference,hasFilter?filtered:reference]);
drawChart("filterChart",[raw,hasFilter?filtered:raw]);
drawSpectrumChart("rawSpectrum",[raw]);
drawSpectrumChart("cleanSpectrum",[hasFilter?filtered:raw]);
drawSpectrumChart("compareSpectrum",[raw,reference,hasFilter?filtered:reference]);
drawSpectrumChart("filterSpectrum",[raw,hasFilter?filtered:raw]);
}

$("newData").addEventListener("click",()=>{
generateData();go("dashboard");
});

function appendLiveSamples(){
  // 새 가상 샘플을 추가하고 최근 8초 분량만 유지
  for(let n=0;n<LIVE_CHUNK;n++){
    const t=liveSampleIndex/FS;
    const brain=.75*Math.sin(2*Math.PI*10*t)+.35*Math.sin(2*Math.PI*6*t)+.18*Math.sin(2*Math.PI*2*t);
    const noise=.45*(Math.random()*2-1)+.35*Math.sin(2*Math.PI*50*t)+.15*Math.sin(2*Math.PI*75*t);
    reference.push(brain);
    raw.push(brain+noise);
    liveSampleIndex++;
  }
  raw.splice(0,LIVE_CHUNK);
  reference.splice(0,LIVE_CHUNK);
  filtered=hasFilter?processSignal():raw.slice();
  if(hasFilter){
    const before=rmse(raw,reference),after=rmse(filtered,reference);
    const rate=before===0?0:(before-after)/before*100;
    $("beforeRMSE").textContent=before.toFixed(4);
    $("afterRMSE").textContent=after.toFixed(4);
    $("errorRate").textContent=rate.toFixed(1)+"%";
  }
  const elapsed=((Date.now()-monitorStartedAt)/1000).toFixed(1);
  $("monitorStatus").textContent="실시간 가상 뇌파 수집 중 · 경과 시간 "+elapsed+"초 · 최근 8초 신호 표시";
  drawAll();
}

function startMonitoring(){
  if(monitoring)return;
  monitoring=true;
  monitorStartedAt=Date.now();
  $("startMonitor").disabled=true;
  $("stopMonitor").disabled=false;
  $("connection").textContent="● MONITORING";
  $("monitorStatus").textContent="실시간 가상 뇌파 수집을 시작했습니다.";
  monitorTimer=setInterval(appendLiveSamples,LIVE_INTERVAL);
}

function stopMonitoring(showMessage=true){
  if(monitorTimer!==null){clearInterval(monitorTimer);monitorTimer=null;}
  const wasMonitoring=monitoring;
  monitoring=false;
  const startButton=$("startMonitor"),stopButton=$("stopMonitor");
  if(startButton)startButton.disabled=false;
  if(stopButton)stopButton.disabled=true;
  if($("connection"))$("connection").textContent="● SYSTEM ONLINE";
  if(showMessage&&wasMonitoring){
    $("monitorStatus").textContent="모니터링이 중지되었습니다. 마지막으로 수집된 신호를 확인할 수 있습니다.";
  }
}

$("startMonitor").addEventListener("click",startMonitoring);
$("stopMonitor").addEventListener("click",()=>stopMonitoring(true));
$("stopMonitor").disabled=true;

$("noiseLevel").addEventListener("input",()=>{
$("noiseText").textContent=$("noiseLevel").value+"%";
$("filterResult").textContent="잡음 강도가 "+$("noiseLevel").value+"%로 변경되었습니다. 변경된 설정을 적용하려면 ‘필터 적용하기’를 누르세요.";
});

$("filterMode").addEventListener("change",()=>{
$("filterResult").textContent="필터가 ‘"+$("filterMode").selectedOptions[0].text+"’로 선택되었습니다. ‘필터 적용하기’를 눌러 결과를 확인하세요.";
});
$("powerFreq").addEventListener("change",()=>{
$("filterResult").textContent="전원 잡음 주파수가 "+$("powerFreq").value+"Hz로 변경되었습니다. ‘필터 적용하기’를 눌러 결과를 확인하세요.";
});

$("applyFilter").addEventListener("click",applyFilter);

$("resetFilter").addEventListener("click",()=>{
$("filterMode").value="band";
$("powerFreq").value="50";
$("noiseLevel").value="50";
$("noiseText").textContent="50%";
filtered=raw.slice();hasFilter=false;
$("filterState").textContent="대기 중";
$("beforeRMSE").textContent="-";
$("afterRMSE").textContent="-";
$("errorRate").textContent="-";
$("evaluationState").textContent="대기";
$("performanceReport").textContent="필터를 적용하면 평가 결과가 표시됩니다.";
$("analysisResult").textContent="필터 적용 후 분석을 실행하세요.";
$("filterResult").textContent="필터 설정이 초기화되었습니다.";
drawAll();
});

$("runAnalysis").addEventListener("click",()=>{
if(!hasFilter){
$("analysisResult").textContent="분석할 필터링 결과가 없습니다. 먼저 디지털 필터 메뉴에서 필터를 선택하고 ‘필터 적용하기’를 눌러주세요.";
go("filter");
return;
}
const before=rmse(raw,reference),after=rmse(filtered,reference);
const rate=(before-after)/before*100;
$("analysisResult").innerHTML=
"신호 분석 완료<br>원본 신호 RMSE: "+before.toFixed(4)+
"<br>필터링 신호 RMSE: "+after.toFixed(4)+
"<br>오차 변화율: "+rate.toFixed(2)+"%"+
"<br>분석 데이터: "+N.toLocaleString()+"개";
drawAll();
});

$("downloadCSV").addEventListener("click",()=>{
const rows=["Time(s),Reference EEG,Raw EEG,Filtered EEG"];
for(let i=0;i<N;i++){
rows.push([(i/FS).toFixed(5),reference[i].toFixed(6),raw[i].toFixed(6),(hasFilter?filtered[i]:raw[i]).toFixed(6)].join(","));
}
const blob=new Blob(["\uFEFF"+rows.join("\n")],{type:"text/csv;charset=utf-8;"});
const url=URL.createObjectURL(blob);
const link=document.createElement("a");
link.href=url;link.download="NeuroClean_EEG_Data.csv";
document.body.appendChild(link);link.click();link.remove();
if($("filterResult"))$("filterResult").textContent="CSV 파일 다운로드를 요청했습니다. 브라우저의 다운로드 폴더를 확인하세요.";
setTimeout(()=>URL.revokeObjectURL(url),1000);
});

window.addEventListener("resize",drawAll);
generateData();
if($("monitorStatus"))$("monitorStatus").textContent="가상 데이터 대기 중 · 실제 웨어러블 장치와 연결된 상태는 아닙니다.";
})();
