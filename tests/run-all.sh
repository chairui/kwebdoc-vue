#!/usr/bin/env bash
# 全量专项回归：自动收集本目录下所有 test-*.mjs。依赖 demo-vue dev server 运行于 5180。
set -u
cd "$(dirname "$0")"
pass=0; fail=0; failed=""
for f in test-*.mjs; do
  out=$(node "$f" 2>&1)
  rc=$?
  if [ $rc -eq 0 ] && ! echo "$out" | grep -qE '^FAIL'; then
    pass=$((pass+1))
  else
    fail=$((fail+1)); failed="$failed $f"
    echo "FAIL $f (rc=$rc)"; echo "$out" | grep -E '^FAIL|Error' | head -3
  fi
done
echo "===== 汇总: $pass 通过 / $fail 失败 ====="
[ -n "$failed" ] && echo "失败:$failed"
exit $fail
