/* Offline regression tests for the actual n8n Code node. No API calls. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const workflow = JSON.parse(fs.readFileSync(path.join(__dirname, 'Tado.json'), 'utf8'));
const nodes = new Map(workflow.nodes.map(node => [node.name, node]));
const defaults = Object.fromEntries(nodes.get('Configuration Logement').parameters.assignments.assignments.map(({name,value}) => [name,value]));

for (const node of workflow.nodes) {
  if (node.type === 'n8n-nodes-base.code') {
    // n8n Code nodes can contain top-level return/await.
    const AsyncFunction = Object.getPrototypeOf(async function(){}).constructor;
    new AsyncFunction(node.parameters.jsCode);
  }
  assert.ok(!node.credentials && !node.webhookId, 'No credential/webhook references');
}

for (const [source, outputs] of Object.entries(workflow.connections)) {
  assert.ok(nodes.has(source), source);
  for (const output of outputs.main) {
    for (const connection of output) assert.ok(nodes.has(connection.node), connection.node);
  }
}
assert.equal(workflow.active, false);
assert.deepEqual(workflow.pinData, {});
assert.equal(workflow.staticData, undefined);
assert.equal(nodes.get('Schedule Trigger1').parameters.rule.interval[0].expression, '0 0,30 * * * *');

const run = new Function('$json', '$', '$getWorkflowStaticData', 'Date', nodes.get('Décision chauffage').parameters.jsCode);
function simulate({date='2026-12-15T23:30:00+01:00',out=5,forecast=null,inTemp=19,current=18,presence=true,window=false,power='ON',config={},store={},apiOk=true,stale=false}={}) {
  const now = new Date(date).getTime();
  class Clock extends Date { static now(){return now;} }
  const input = {
    zone_key:'TEST_ZONE', temp_interieure:inTemp, temp_exterieure:out,
    humidite_interieure:45, humidite_pourcent:70, consigne_actuelle:current,
    power_actuel:power, tado_api_ok:apiOk, presence,
    temperature_sample_ts:now, humidity_sample_ts:now, window_open_detected:window,
    previsions_meteo:forecast===null?[]:[1,4,7,10,13,16,19,22].map((h,i)=>({
      ts:now+h*3600000, temp:forecast[Math.min(i,forecast.length-1)]
    })),
    quality:{forecast_fetched_at:forecast===null?null:now-(stale?24*3600000:0),weather_is_forecast_estimate:true}
  };
  return run(input,()=>({first:()=>({json:{...defaults,...config}})}),()=>store,Clock)[0].json;
}
let count=0;
function check(name, params, expected) {
  const actual = simulate(params);
  for (const [key,value] of Object.entries(expected)) assert.equal(actual[key],value,name+' / '+key);
  count++;
  console.log('PASS', name);
}
for (const [out,cible] of [[15,19.5],[10,19.5],[5,20],[0,20.5],[-5,21],[-10,21],[null,20]]) {
  check('winter outdoor '+out,{out},{cible,action:'UPDATE'});
}
check('winter 22h',{date:'2026-12-15T22:30:00+01:00',out:0},{cible:21});
check('spring',{date:'2026-04-08T23:30:00+02:00',out:5},{cible:19});
check('summer',{date:'2026-07-08T23:30:00+02:00',out:15},{cible:18,action:'IGNORE'});
check('autumn',{date:'2026-10-08T23:30:00+02:00',out:0},{cible:20});
check('colder forecast',{out:6,forecast:[3,-3]},{cible:21});
check('stale forecast ignored',{out:6,forecast:[3,-3],stale:true},{cible:20});
check('forecast disabled',{out:6,forecast:[3,-3],config:{FORECAST_ENABLED:false}},{cible:20});
check('overheat respects night floor',{out:6,forecast:[3,-3],inTemp:24},{cible:21,target_mode:'OVERHEAT_ECO'});
check('window override',{window:true},{cible:6,target_mode:'WINDOW_OPEN_ECO'});
check('manual OFF respected',{power:'OFF'},{action:'IGNORE',target_mode:'EXTERNAL_OFF_RESPECTED'});
check('away target',{presence:false},{cible:17.5,target_mode:'AWAY'});
check('failed Tado measurement',{apiOk:false},{action:'IGNORE',target_mode:'DATA_UNAVAILABLE'});
check('night floor overrides deadband and cooldown',{
  current:19.5,config:{MIN_DELTA_SETPOINT:2,MIN_DELAY_MINUTES:180},
  store:{climate_v2:{TEST_ZONE:{lastApplied:{ts:new Date('2026-12-15T23:29:00+01:00').getTime()}}}}
},{cible:20,action:'UPDATE'});
check('daytime comfort unchanged',{date:'2026-12-15T12:30:00+01:00',out:5},{cible:21.5});
check('negative offset cannot lower seasonal floor',{out:0,config:{COMFORT_OFFSET_C:-3}},{cible:19.5});
console.log(count+' decision scenarios passed; syntax, links and public export checks passed.');
