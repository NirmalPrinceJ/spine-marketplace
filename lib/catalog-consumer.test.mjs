import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createCatalogConsumer } from "./catalog-consumer.mjs";
const load = p => JSON.parse(readFileSync(new URL("../marketplace/"+p+".json",import.meta.url),"utf8"));
const api = createCatalogConsumer({external:load("external/marketplace"),internal:load("internal/marketplace"),domainPacks:load("internal/domain-packs"),skills:load("internal/skills"),workflows:load("internal/workflows"),profiles:["developer","customer-zero","external-customer"].map(id=>load("profiles/"+id))});
test("resolves canonical and legacy IDs without mutating source",()=>{
  assert.equal(api.resolve("wb-people").id,"wb-humanresources");
  assert.equal(api.resolve("not-a-package"),null);
  const p = api.resolve("wb-people"); p.name="changed";
  assert.notEqual(api.resolve("wb-people").name,"changed");
});
test("only Gateway-available connector listings pass the available filter",()=>{
  const rows=api.search({availableOnly:true});
  assert.equal(rows.length,load("catalog").gateway.counts.available);
  assert(rows.every(p=>p.kind==="connector" && p.availability==="available" && p.source==="platform-gateway"));
});
test("domain projections exclude unrelated scoped skills and retain detail",()=>{
  const base=api.domain("customer-success");
  const technical=api.domain("customer-success",{surfaceSlug:"technical-account-success"});
  assert(base.skills.every(p=>!p.surfaceSlug));
  assert.equal(technical.skills.filter(p=>p.surfaceSlug==="technical-account-success").length,3);
  assert(technical.skills.every(p=>p.capabilityIds.length>0));
  assert(technical.workflows.every(p=>p.approval && p.verification));
  assert.throws(()=>api.domain("customer-success",{surfaceSlug:"engineering"}),/Unknown domain surface/);
  assert.equal(api.domain("missing"),null);
});
test("search supports domain and kind filters",()=>{
  const rows=api.search({market:"internal",kind:"skill",domainId:"sales"});
  assert(rows.length>0);
  assert(rows.every(p=>p.kind==="skill" && p.domainId==="sales"));
});
test("profile projections resolve rows and honour the declared restriction",()=>{
  const external=api.profile("external-customer");
  assert.equal(external.profile,"external-customer");
  assert.equal(external.packages.length,external.declared);
  assert(!external.packages.some(p=>p.id==="tenant-mcp-pool"));
  const infrastructure=api.profile("developer",{market:"internal",kind:"mcp"});
  assert(infrastructure.packages.some(p=>p.id==="tenant-mcp-pool"));
  assert(api.profile("external-customer",{market:"internal",kind:"mcp"}).packages.every(p=>p.id!=="tenant-mcp-pool"));
  assert.equal(api.profile("not-a-profile"),null);
  assert.throws(()=>api.search({profile:"not-a-profile"}),/Unknown consumption profile/);
});
test("profile filter narrows search without changing row detail",()=>{
  const all=api.search({market:"internal",kind:"mcp"});
  const customerOnly=api.search({market:"internal",kind:"mcp",profile:"external-customer"});
  assert.equal(all.length,customerOnly.length+1);
  assert(customerOnly.every(p=>p.profiles.includes("external-customer")));
  assert(!customerOnly.some(p=>p.id==="tenant-mcp-pool"));
});
