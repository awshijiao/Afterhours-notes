import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));

const ALLOWED_DEPENDENCIES = new Set(['react', 'react-dom']);
const ALLOWED_DEV_DEPENDENCIES = new Set([
  '@types/react',
  '@types/react-dom',
  'typescript',
  'vite',
]);

const NETWORK_PATTERNS = [
  { name: 'fetch', re: /\bfetch\s*\(/ },
  { name: 'XMLHttpRequest', re: /\bXMLHttpRequest\b/ },
  { name: 'WebSocket', re: /\bWebSocket\b/ },
  { name: 'EventSource', re: /\bEventSource\b/ },
  { name: 'sendBeacon', re: /\bsendBeacon\s*\(/ },
  { name: 'navigator.connection', re: /\bnavigator\.connection\b/ },
  { name: 'ServiceWorker', re: /\bserviceWorker\b/ },
  { name: 'importScripts', re: /\bimportScripts\s*\(/ },
  { name: 'remote URL', re: /https?:\/\// },
  { name: 'protocol-relative URL', re: /\/\/[a-z0-9.-]+\.[a-z]{2,}/i },
];

const SCAN_EXTENSIONS = new Set(['.ts', '.tsx', '.js', '.jsx']);
const failures = [];

function collectFiles(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) {
      if (name === 'node_modules' || name === 'dist' || name === '.git') continue;
      collectFiles(full, out);
    } else if (SCAN_EXTENSIONS.has(name.slice(name.lastIndexOf('.')))) {
      out.push(full);
    }
  }
  return out;
}

// 1. 依赖白名单
const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'));
for (const [field, allowed] of [
  ['dependencies', ALLOWED_DEPENDENCIES],
  ['devDependencies', ALLOWED_DEV_DEPENDENCIES],
]) {
  for (const name of Object.keys(pkg[field] ?? {})) {
    if (!allowed.has(name)) failures.push(`依赖白名单违规：${field} 中出现 ${name}`);
  }
}

// 2. 运行时源码网络调用扫描
const files = collectFiles(join(ROOT, 'src'));
for (const file of files) {
  const lines = readFileSync(file, 'utf8').split(/\r?\n/);
  lines.forEach((line, index) => {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('//') || trimmed.startsWith('*') || trimmed.startsWith('/*')) return;
    for (const { name, re } of NETWORK_PATTERNS) {
      if (re.test(trimmed)) {
        failures.push(`${relative(ROOT, file)}:${index + 1} 命中 ${name}`);
      }
    }
  });
}

// 3. HTML 外链扫描
const html = readFileSync(join(ROOT, 'index.html'), 'utf8');
if (/https?:\/\//.test(html)) failures.push('index.html 含外链 URL');
if (/<script[^>]+src=["']\/\//.test(html)) failures.push('index.html 含协议相对脚本');

// 4. 构建产物检查
// React 打包会带入 XML 命名空间常量与错误文档 URL 字符串，二者都不发起请求。
// 因此产物只扫描真正会触发加载/请求的形式：外链资源属性、CSS url()、网络 API。
const DIST_REQUEST_PATTERNS = [
  { name: '外链资源属性', re: /(?:src|href)\s*=\s*["']https?:\/\//i },
  { name: 'CSS url() 外链', re: /url\(\s*["']?https?:\/\//i },
  { name: 'fetch 调用', re: /\bfetch\s*\(/ },
  { name: 'XHR', re: /\bXMLHttpRequest\b/ },
  { name: 'WebSocket', re: /\bWebSocket\b/ },
  { name: 'sendBeacon', re: /\bsendBeacon\s*\(/ },
  { name: 'EventSource', re: /\bEventSource\b/ },
];
let distChecked = false;
try {
  const distFiles = collectFiles(join(ROOT, 'dist'));
  for (const file of distFiles) {
    const body = readFileSync(file, 'utf8');
    for (const { name, re } of DIST_REQUEST_PATTERNS) {
      if (re.test(body)) failures.push(`${relative(ROOT, file)} 构建产物含 ${name}`);
    }
  }
  distChecked = distFiles.length > 0;
} catch {
  // dist 不存在时跳过
}

if (failures.length > 0) {
  console.error('离线检查失败：');
  for (const line of failures) console.error(`  - ${line}`);
  process.exit(1);
}

console.log(`离线检查通过。扫描 ${files.length} 个源文件${distChecked ? '，并已检查构建产物' : ''}。`);
