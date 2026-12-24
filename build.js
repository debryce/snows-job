// npm start   packs the game and plays it from the stage folder
// npm run build   also wraps it in an installer: dist/Snows-Job-Setup.exe
const fs = require('fs');
const path = require('path');
const esbuild = require('esbuild');

const HERE = __dirname;
const GAME = path.join(HERE, 'game');
const onlyStage = process.argv.includes('--stage'); // stop before making the installer
const STAGE = path.join(HERE, 'stage'), OUT = path.join(STAGE, 'game');
const { version } = JSON.parse(fs.readFileSync(path.join(HERE, 'package.json'), 'utf8'));
const electronVersion = JSON.parse(fs.readFileSync(path.join(HERE, 'node_modules/electron/package.json'), 'utf8')).version;

(async () => {
  fs.rmSync(STAGE, { recursive: true, force: true });
  fs.mkdirSync(path.join(OUT, 'files'), { recursive: true });

  // The game and three.js in one file. Names stay as they are: gfx.js tells materials apart by the name of their class.
  const three = path.join(HERE, 'node_modules/three');
  await esbuild.build({
    entryPoints: [path.join(GAME, 'main.js')], outfile: path.join(OUT, 'main.js'), bundle: true, format: 'esm', target: 'chrome140',
    minifySyntax: true, minifyWhitespace: true, legalComments: 'eof', logLevel: 'warning',
    alias: { 'three/addons': path.join(three, 'examples/jsm'), three: path.join(three, 'build/three.module.js') },
  });

  // The songs and the dialogue.
  const files = fs.readdirSync(path.join(GAME, 'files')).filter((f) => f.endsWith('.json'));
  for (const f of files) fs.copyFileSync(path.join(GAME, 'files', f), path.join(OUT, 'files', f));

  let html = fs.readFileSync(path.join(GAME, 'index.html'), 'utf8');
  const map = /<script type="importmap">[\s\S]*?<\/script>/;
  if (!map.test(html)) throw new Error('index.html has changed: no import map found');
  html = html.replace(map, `<script>window.__files = ${JSON.stringify(files)}</script>\n<script src="./host.js"></script>`);
  fs.writeFileSync(path.join(OUT, 'index.html'), html);
  fs.copyFileSync(path.join(GAME, 'game-icon.svg'), path.join(OUT, 'game-icon.svg'));
  for (const f of ['host.js']) fs.copyFileSync(path.join(HERE, 'app', f), path.join(OUT, f));
  for (const f of ['main.js', 'preload.js']) fs.copyFileSync(path.join(HERE, 'app', f), path.join(STAGE, f));
  fs.writeFileSync(path.join(STAGE, 'package.json'), JSON.stringify({
    name: 'snows-job', productName: 'Snows Job', version, description: "Snow's Job", author: 'debryce', main: 'main.js',
  }, null, 2));
  console.log(`Game packed: ${(fs.statSync(path.join(OUT, 'main.js')).size / 1e6).toFixed(1)} MB of code`);
  if (onlyStage) return;

  const { build, Platform } = require('electron-builder');
  const made = await build({
    projectDir: STAGE, targets: Platform.WINDOWS.createTarget('nsis'), publish: 'never',
    config: {
      appId: 'game.snowsjob', productName: 'Snows Job', electronVersion,
      directories: { output: path.join(HERE, 'dist') }, files: ['**/*'], asar: true, npmRebuild: false, electronLanguages: ['en-US'],
      win: { icon: path.join(HERE, 'icon.png') },
      nsis: { oneClick: true, perMachine: false, runAfterFinish: true, createDesktopShortcut: 'always', shortcutName: 'Snow’s Job',
        artifactName: 'Snows-Job-Setup.${ext}', deleteAppDataOnUninstall: false },
    },
  });
  for (const f of made.filter((x) => x.endsWith('.exe'))) console.log(`Installer: ${f} (${Math.round(fs.statSync(f).size / 1e6)} MB)`);
})().catch((e) => { console.error(e); process.exit(1); });
