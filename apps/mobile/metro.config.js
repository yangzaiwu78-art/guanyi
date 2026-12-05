// 单仓库配置：让 Metro 能解析 packages/engine、packages/client、packages/core 的 TypeScript 源码
const { getDefaultConfig } = require('expo/metro-config');
const path = require('path');
const projectRoot = __dirname;
const workspaceRoot = path.resolve(projectRoot, '../..');
const config = getDefaultConfig(projectRoot);
config.watchFolders = [workspaceRoot];
config.resolver.nodeModulesPaths = [path.resolve(projectRoot, 'node_modules'), path.resolve(workspaceRoot, 'node_modules')];
config.resolver.disableHierarchicalLookup = true;
config.resolver.extraNodeModules = {
  '@yijing/engine': path.resolve(workspaceRoot, 'packages/engine'),
  '@yijing/client': path.resolve(workspaceRoot, 'packages/client'),
  '@yijing/core': path.resolve(workspaceRoot, 'packages/core'),
};
// 典籍正文作为资源文件随 App 发布，用到时才读取（不打进 JS 包，启动不变慢）
config.resolver.assetExts.push('yjb');
module.exports = config;
