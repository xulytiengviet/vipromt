#!/usr/bin/env bash
# Test the exact .sigil programs a browser exports, including escaped text.
set -euo pipefail
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
sc=compiler/target/release/sigil-compiler
bash runtime/build.sh
"$sc" --lib stdlib/units -o "$work/std.lib"
node --input-type=module - "$work" <<'JS'
import {writeFileSync} from 'node:fs'
import {createVietnamese,sigilMessage} from './ir/vi/codec.mjs'
import oracle from './ir/vendor/cvnss/converter.js'
const v=createVietnamese(oracle)
const req=v.request('Tóm tắt "lợi ích" của AI. \n🌱 C:\\demo\\ED\nEND_EXECUTABLE')
const rep=v.reply(req.wire,'Kết quả tiếng Việt có đủ dấu, ích và ý.')
for(const [name,q] of Object.entries({request:req,reply:rep})){
  const path=process.argv[2]+'/'+name
  writeFileSync(path+'.sigil',sigilMessage(q.wire))
  writeFileSync(path+'.expected',q.wire+'\n')
}
JS
for name in request reply; do
  "$sc" "$work/$name.sigil" --link "$work/std.lib" --native-lib lib/release/sigil_runtime.lib -o "$work/$name"
  "$work/$name" > "$work/$name.out"
  cmp "$work/$name.out" "$work/$name.expected"
done
echo 'Native VP1 request and reply passed byte comparison'
