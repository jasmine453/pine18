/* 把 src/media 下的视频和配音内联成 JS 常量，交给 build.sh 拼进 <script>。
   素材不存在时输出空常量，游戏会自动退回静态图 / 静音，所以缺素材不会导致构建失败。 */
const fs = require('fs'), path = require('path');
const root = path.resolve(__dirname, '..');
const out = [];

const vid = path.join(root, 'src', 'media', 'video', 'marketing.mp4');
if (fs.existsSync(vid)) out.push('const VIDEO_SRC = "data:video/mp4;base64,' + fs.readFileSync(vid).toString('base64') + '";');
else out.push('const VIDEO_SRC = "";');

const mf = path.join(root, 'src', 'media', 'voice', 'manifest.json');
if (fs.existsSync(mf)) {
  const list = JSON.parse(fs.readFileSync(mf, 'utf8'));
  const parts = [];
  list.forEach(it => {
    const f = path.join(root, 'src', 'media', 'voice', it.file);
    if (!fs.existsSync(f)) { console.error('缺少配音文件：' + it.file); process.exit(1); }
    parts.push(JSON.stringify(it.speaker + '|' + it.text) + ':' + JSON.stringify('data:audio/mpeg;base64,' + fs.readFileSync(f).toString('base64')));
  });
  out.push('const VOICE = {\n' + parts.join(',\n') + '\n};');
} else out.push('const VOICE = null;');

process.stdout.write(out.join('\n') + '\n');
