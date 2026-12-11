import { defineConfig } from 'vite';

export default defineConfig({
  // 相对路径，构建产物可直接放 GitHub Pages 任意子路径
  base: './',
  build: {
    target: 'es2022',
    cssCodeSplit: false,
    // 不生成 sourcemap，产物可逐字节审计
    sourcemap: false,
    // 无动态 import，关闭 modulepreload polyfill 以避免其内置 fetch
    modulePreload: false,
  },
});
