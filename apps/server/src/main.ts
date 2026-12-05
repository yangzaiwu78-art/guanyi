import { config } from './config';
import { createApp } from './app';

const server = createApp();
server.listen(config.port, config.host, () => {
  console.log(`易经命理服务已启动：http://localhost:${config.port}（区域：${config.region}，数据目录：${config.dataDir}）`);
});
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => { server.close(); process.exit(0); });
