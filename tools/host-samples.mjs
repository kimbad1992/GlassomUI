// Opt-in, whole-machine context for an A/B run. Sample in the Node runner,
// outside the page. These counters cannot attribute load to a particular tab.
import {cpus} from 'node:os';
import {spawn} from 'node:child_process';
import {createInterface} from 'node:readline';

function cpuTimes(){
  let idle=0,total=0;
  for(const {times} of cpus()){
    idle+=times.idle;
    for(const t of Object.values(times))total+=t;
  }
  return {idle,total};
}

export function observeHost(mode=process.env.HOST_STATS){
  if(!mode||mode==='0')return;
  if(!['cpu','nvidia'].includes(mode))throw Error('Expected HOST_STATS=cpu or nvidia');
  let gpu,active,unavailable;
  if(mode==='nvidia'){
    gpu=spawn('nvidia-smi',[
      '--query-gpu=index,utilization.gpu,temperature.gpu,memory.used,power.draw',
      '--format=csv,noheader,nounits','--loop=1'
    ],{stdio:['ignore','pipe','ignore'],windowsHide:true});
    gpu.on('error',e=>{unavailable=e.code});
    gpu.on('exit',code=>{unavailable='Exited with '+code});
    createInterface({input:gpu.stdout}).on('line',line=>{
      if(!active)return;
      const [device,busyPct,celsius,memoryMiB,watts]=line.split(',').map(Number);
      if(Number.isInteger(device)&&Number.isFinite(busyPct))
        active.push({utcMs:Date.now(),device,busyPct,celsius,memoryMiB,watts});
    });
  }
  const close=()=>{
    if(gpu&&!gpu.killed&&gpu.exitCode===null)gpu.kill();
    process.removeListener('exit',close);
  };
  if(gpu)process.once('exit',close);
  return {
    begin(){
      const before=cpuTimes(),startUtcMs=Date.now();
      if(gpu)active=[];
      return ()=>{
        const endUtcMs=Date.now(),after=cpuTimes();
        const elapsed=after.total-before.total;
        const cpuBusyPct=elapsed>0?100*(1-(after.idle-before.idle)/elapsed):null;
        const samples=active;
        active=null;
        return {startUtcMs,endUtcMs,cpuBusyPct,gpu:samples,unavailable};
      };
    },
    close
  };
}
