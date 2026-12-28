#!/usr/bin/env bash
set -euo pipefail

image=${1:?Pass the locally built service image}
# Never pair a device during tests. Only loopback and an empty tmpfs are available.
cid=$(docker run --detach --network none --read-only --tmpfs /tmp:rw,nosuid,noexec,size=16m \
  --cap-drop ALL --security-opt no-new-privileges \
  -e WA_ENABLED=0 -e CHAT_DIR=/tmp/nawla -e PORT=8080 -e ADMIN_PASSWORD=local-fixture \
  "$image")
trap 'docker rm -f "$cid" >/dev/null' EXIT
docker exec -i "$cid" node --input-type=module <<'JS'
import assert from "node:assert/strict"
import { accessSync, constants, readFileSync } from "node:fs"
import { setTimeout as wait } from "node:timers/promises"
const base="http://127.0.0.1:8080"
accessSync("/usr/local/bin/nawla-whatsapp",constants.X_OK)
let health
for(let attempt=0;attempt<30;attempt++){
  health=await fetch(base+"/health").catch(()=>null)
  if(health?.ok)break
  await wait(300)
}
assert.equal(health?.status,200)
assert.equal(health.headers.get("x-nawla-release"),readFileSync("release.txt","utf8").trim())
assert.equal((await fetch(base+"/admin")).status,200)
assert.equal((await fetch(base+"/admin.js")).status,200)
for(const asset of ["dashboard.js","wa.js","admin.css","admin-media.css"]){
  assert.equal((await fetch(base+"/"+asset)).status,200)
}
assert.equal((await fetch(base+"/api/admin/demo")).status,401)
const demo=await fetch(base+"/api/admin/demo",{headers:{Authorization:"Bearer local-fixture"}})
assert.equal(demo.status,200)
assert.equal((await demo.json()).orders.length,96)
assert.equal((await fetch(base+"/api/admin/orders")).status,401)
const {store}=JSON.parse(readFileSync(".cache/manifest.json","utf8"))
const item=store.products[0]
const purchase=await fetch(base+"/api/orders",{
  method:"POST", headers:{Origin:"https://nawla.up.railway.app","Content-Type":"application/json"},
  body:JSON.stringify({name:"Container test",phone:"0000000000",city:"",note:"",
    items:[{code:item.code,size:item.variants[0].size,count:1,mode:"retail"}]})
})
assert.equal(purchase.status,201)
assert.equal((await purchase.json()).id,1)
console.log("Isolated container passed health, admin access, catalog and order checks.")
JS
