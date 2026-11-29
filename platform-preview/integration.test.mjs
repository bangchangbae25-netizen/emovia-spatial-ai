import test from "node:test";
import assert from "node:assert/strict";
import {SERVICES,CONTROL,resolveSelection,validateInput,simulateSubmission,productionPreflight} from "./core.mjs";
import {SCENARIO_MATRIX} from "./scenario-matrix.mjs";
const route=(s)=>({service_id:s.id,entry_mode:"ALL_SERVICES",catalog_version:CONTROL.catalog_version,selection_confirmed:true});
const input=(s)=>Object.fromEntries([["goal","기존 연구에 따라 고객 서비스 구조를 검토합니다."],...s.fields.map(f=>[f.key,f.options?.[0]||"검토 입력"])]);
test("all services preserve domain owner gate",()=>{
  assert.equal(SERVICES.length,11);
  for(const s of SERVICES){
    const r=resolveSelection(route(s));
    assert.equal(r.ok,!!s.domain_id);
    if(!s.domain_id)assert.equal(r.code,"DOMAIN_OWNER_MISSING");
    assert.equal(productionPreflight({service_id:s.id}).ok,false);
  }
});
test("all assigned services validate only input form, not domain",()=>{
  for(const s of SERVICES.filter(x=>x.domain_id)){
    const r=validateInput(s.id,input(s));
    assert.equal(r.ok,true,s.id);
    assert.equal(r.domain_validation,"NOT_PERFORMED");
  }
});
test("all assigned services permit simulation without real CASE",()=>{
  for(const s of SERVICES.filter(x=>x.domain_id)){
    const r=simulateSubmission({...route(s),mode:"DESIGN_SIMULATION",input:input(s),review_confirmed:true,simulation_acknowledged:true,input_revision:1,submission_revision:1,idempotency_key:"REQ_"+s.id});
    assert.equal(r.ok,true,s.id);assert.equal(r.case_created,false);assert.equal(r.ai_executed,false);
  }
});
test("same idempotency key same payload returns same simulation",()=>{
  const s=SERVICES[0],cache=new Map();
  const req={...route(s),mode:"DESIGN_SIMULATION",input:input(s),review_confirmed:true,simulation_acknowledged:true,input_revision:1,submission_revision:1,idempotency_key:"FIXED"};
  const a=simulateSubmission(req,cache),b=simulateSubmission(req,cache);
  assert.equal(a.synthetic_ref,b.synthetic_ref);assert.equal(b.replayed,true);
});
test("same idempotency key with changed input is blocked",()=>{
  const s=SERVICES[0],cache=new Map();
  const req={...route(s),mode:"DESIGN_SIMULATION",input:input(s),review_confirmed:true,simulation_acknowledged:true,input_revision:1,submission_revision:1,idempotency_key:"FIXED"};
  assert.equal(simulateSubmission(req,cache).ok,true);
  assert.equal(simulateSubmission({...req,input:{...req.input,goal:"기존 연구에 따른 별도의 고객 요청으로 변경합니다."}},cache).code,"IDEMPOTENCY_PAYLOAD_CONFLICT");
});
test("all 35 research cases remain non-production",()=>{
  assert.equal(SCENARIO_MATRIX.length,35);
  assert.ok(SCENARIO_MATRIX.every(x=>!x.production_approved));
  assert.equal(SCENARIO_MATRIX.find(x=>x.scenario_id==="SCN_33").domain_owner_id,"OWNER_UNRESOLVED");
});
