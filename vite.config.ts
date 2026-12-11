import { defineConfig, type Plugin } from 'vite';

// 构建产物必须去掉 type="module" 与 crossorigin。
// 否则从 GitHub 下载 zip 后双击 dist/index.html，模块脚本在 file:// 下被 CORS 拒绝，页面白屏。
// file:// 在 Chrome 中 isSecureContext=true 且 showDirectoryPicker 可用，因此输出 IIFE 即可直接双击使用。
// 注意：type="module" 自带 defer 语义，去掉它必须显式补 defer，
// 否则脚本在 <head> 里同步执行，此时 #root 尚未解析，createRoot 拿到 null，页面空白且不报错。
function fileProtocolCompat(): Plugin {
  return {
    name: 'file-protocol-compat',
    enforce: 'post',
    transformIndexHtml(html) {
      return html
        .replace(/\s+type="module"/g, '')
        .replace(/\s+crossorigin(="[^"]*")?/g, '')
        .replace(/<script\s+(?![^>]*\bdefer\b)(?=[^>]*\bsrc=)/g, '<script defer ');
    },
  };
}

export default defineConfig({
  // 相对路径，产物可放 GitHub Pages 任意子路径，也可从本地文件系统直接打开
  base: './',
  plugins: [fileProtocolCompat()],
  build: {
    target: 'es2020',
    cssCodeSplit: false,
    // 不生成 sourcemap，产物可逐字节审计
    sourcemap: false,
    // 无动态 import，关闭 modulepreload polyfill 以避免其内置 fetch
    modulePreload: false,
    rollupOptions: {
      output: {
        // 单一 IIFE 包，file:// 下可直接执行
        format: 'iife',
        inlineDynamicImports: true,
        entryFileNames: 'assets/app.[hash].js',
        assetFileNames: 'assets/[name].[hash][extname]',
      },
    },
  },
});
