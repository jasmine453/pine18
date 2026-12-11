/* 批量验证六个结局都走得到：每种打法跑一遍自动通关，核对结局编号。
   用法：node tools/endings.js [并发数，默认 3]
   单个打法：node tools/play.js <good|clear|nopolice|media|doxx|smoke> */
const { spawn } = require('child_process');
const path = require('path');

const MODES = [
  ['good', 'E6', '认真取证，最后把方法教给下一个人'],
  ['clear', 'E1', '认真取证，但最后关掉手机'],
  ['nopolice', 'E2', '认真取证，但全程没报警'],
  ['media', 'E3', '第四天明确同意参加树洞运营的专访'],
  ['doxx', 'E4', '把阿树的真名发了出去'],
  ['smoke', 'E5', '什么都不做']
];
const CONC = Math.max(1, +(process.argv[2] || 3));
const PER_MODE_MS = 12 * 60 * 1000;

function run(mode) {
  return new Promise(res => {
    const out = [];
    const p = spawn(process.execPath, [path.join(__dirname, 'play.js'), mode], { cwd: path.join(__dirname, '..') });
    let done = false;
    const finish = (why, code) => {
      if (done) return; done = true;
      clearTimeout(tm);
      const text = out.join('');
      const r = /RESULT (\S+) ending=(\S+) expect=(\S+) (\S+)/.exec(text);
      const errs = (text.match(/^ERRORS (\d+)/m) || [])[1];
      const timeout = /TIMEOUT/.test(text);
      res({ mode, ending: r ? r[2] : null, expect: r ? r[3] : null, verdict: r ? r[4] : (why === 'timeout' || timeout ? 'TIMEOUT' : 'NO_RESULT'), errors: errs === undefined ? null : +errs, code: code === undefined ? null : code, text });
    };
    const tm = setTimeout(() => { try { p.kill('SIGKILL'); } catch (e) {} finish('timeout', null); }, PER_MODE_MS);
    p.stdout.on('data', d => out.push(d.toString()));
    p.stderr.on('data', d => out.push(d.toString()));
    p.on('close', (code) => finish('close', code));
  });
}

(async () => {
  const queue = MODES.slice();
  const results = [];
  const worker = async () => {
    while (queue.length) {
      const m = queue.shift();
      process.stdout.write('running ' + m[0] + ' ...\n');
      const r = await run(m[0]);
      r.expect = m[1]; r.desc = m[2];
      results.push(r);
      process.stdout.write('  ' + m[0] + ' -> ' + (r.ending || '-') + ' (期望 ' + m[1] + ') ' + r.verdict + (r.errors ? ' 页面报错 ' + r.errors : '') + (r.code !== 0 ? ' exit=' + r.code : '') + '\n');
    }
  };
  await Promise.all(Array.from({ length: CONC }, worker));
  results.sort((a, b) => MODES.findIndex(m => m[0] === a.mode) - MODES.findIndex(m => m[0] === b.mode));
  console.log('\n打法        结局  期望  结果      退出码  页面报错  说明');
  results.forEach(r => console.log(
    r.mode.padEnd(11) + (r.ending || '-').padEnd(6) + r.expect.padEnd(6) + r.verdict.padEnd(10) + String(r.code === null ? '-' : r.code).padEnd(8) + String(r.errors === null ? '-' : r.errors).padEnd(9) + r.desc));
  const bad = results.filter(r => r.verdict !== 'PASS' || r.errors || r.code !== 0);
  console.log('\n' + (bad.length ? 'FAILURES ' + bad.length : 'ALL 6 ENDINGS REACHABLE') + '  (并发 ' + CONC + ')');
  if (bad.length) {
    bad.forEach(r => { console.log('\n--- ' + r.mode + ' (exit=' + r.code + ') 输出尾部 ---\n' + r.text.split('\n').slice(-25).join('\n')); });
    process.exit(1);
  }
  process.exit(0);
})();
