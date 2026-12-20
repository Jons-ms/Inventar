// Запуск Firebase Emulator Suite зі збереженням даних між запусками (.emulator-data).
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';

const dataDir = '.emulator-data';
const args = ['firebase', 'emulators:start', '--project', 'demo-inventar', `--export-on-exit=${dataDir}`];
if (existsSync(`${dataDir}/firebase-export-metadata.json`)) args.push(`--import=${dataDir}`);

const child = spawn('npx', args, { stdio: 'inherit', shell: process.platform === 'win32' });
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => child.kill(sig));
child.on('exit', (code) => process.exit(code ?? 0));
