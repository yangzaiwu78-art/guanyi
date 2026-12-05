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
module.exports = config;
