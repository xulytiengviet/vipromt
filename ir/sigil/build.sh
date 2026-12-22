#!/usr/bin/env bash
# Execute from the repository root with LLVM 18 on PATH.
set -euo pipefail
dest=${1:-ir/sigil/vipromt.wasm}
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
cargo build --locked --release --manifest-path compiler/Cargo.toml --bin sigil-compiler --example vp_ir
sc=compiler/target/release/sigil-compiler
"$sc" --lib ir/sigil/kernels -o "$work/agents.a"
for file in ir/sigil/kernels/*.beh; do
  compiler/target/release/examples/vp_ir "$file" > "$work/$(basename "$file" .beh).ll"
done
clang-18 --target=wasm32 -Oz -nostdlib -Wl,--no-entry -Wl,--strip-all \
  -Wl,--export-memory -Wl,--export=input_buffer -Wl,--export=output_buffer \
  -Wl,--export=vp_frame -Wl,--export=vp_step "$work"/*.ll ir/sigil/bridge.c -o "$dest"
node --input-type=module - "$dest" <<'JS'
import fs from 'node:fs'
import assert from 'node:assert/strict'
const {instance:{exports:e}}=await WebAssembly.instantiate(fs.readFileSync(process.argv[2]),{})
const payload=new TextEncoder().encode('["Vidf Nam 🌾"]')
new Uint8Array(e.memory.buffer,e.input_buffer(),payload.length).set(payload)
for(const c of ['?','!']) {
  const n=e.vp_frame(payload.length,c.charCodeAt(0))
  assert.equal(new TextDecoder().decode(new Uint8Array(e.memory.buffer,e.output_buffer(),n)),'VP1'+c+'["Vidf Nam 🌾"]')
}
assert.equal(e.vp_frame(65533,63),0)
assert.equal(e.vp_frame(65532,63),65536)
for(const [op,y] of [['+',3],['-',11],['*',-28],['m',-4],['M',7]])assert.equal(e.vp_step(op.charCodeAt(0),7,-4),y)
console.log('Sigil LLVM wasm32 bridge passed')
JS
sha256sum "$dest"
