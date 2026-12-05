# 从备份恢复

1. 停止服务：`docker compose stop app`
2. 用备份目录里的 `yijing.db`、`.app_secret`、`uploads/` 覆盖 `deploy/data/` 下的同名文件。
   `.app_secret` 用于解密模型 Key，必须和数据库一起恢复，否则已保存的 Key 需要重新填写。
3. 启动服务：`docker compose start app`
