# Nginx 下载计数：无后端、无新端口

直接使用已有的 Nginx 和 Linux cron。安装包下载请求只在特定日志中写一行 `1`（没有 IP、账号等信息）；每分钟数一下行数，写入和 `index.html` 同目录的 `downloads.txt`。网页只读取数字。它是请求次数的近似值，不是独立用户数或完成安装数；重试可能重复计数。非零起始的分段请求不重复计数。

## 一次性部署（Ubuntu / Debian）
假设网址前缀为 `/exampass/`，实际静态目录为 `/var/www/exampass`。如不同，替换下面路径、Nginx 匹配规则与脚本参数。先部署正常的新版下载页 ZIP（包含 `index.html`、`count.js`）。

1. 添加 Nginx 计数配置（仓库根目录执行）：

   ```bash
   sudo cp scripts/download-counter/nginx-http.conf /etc/nginx/conf.d/exampass-count.conf
   ```

   将 `nginx.conf` 里的第一条 `access_log` 加到原有 `/exampass/` 静态 location 内（与原有日志配置并列；如之前继承了默认访问日志且希望保留，另加原来的 access_log），将 `downloads.txt` 的精确 location 放到同一个 server 块中。不要用它替换整个站点配置。

   ```bash
   sudo nginx -t && sudo systemctl reload nginx
   ```

2. 安装更新脚本并执行一次：

   ```bash
   sudo install -m 0755 scripts/download-counter/update-count.sh /usr/local/bin/exampass-count
   sudo /usr/local/bin/exampass-count /var/log/exampass-download-count.log /var/www/exampass
   ```

3. 添加定时任务：

   ```bash
   sudo crontab -e
   ```

   增加一行：

   ```cron
   * * * * * /usr/local/bin/exampass-count /var/log/exampass-download-count.log /var/www/exampass
   ```

刷新下载页面即可看到累计下载次数，点击下载后最多等待一分钟。无需配置任何 Python、服务、反向代理或开放端口。

## 后续更新
- `downloads.txt` 只有一个数字；发布 ZIP 不包含它，覆盖发布不清零。
- 专用日志位于 `/var/log/exampass-download-count.log`，每次下载为 2 字节，100 万次约 2 MB。**不要将它纳入普通日志轮转或删除**，因为它是累计数字的来源。建议随服务器数据备份。如迁移服务器，复制该专用日志即可恢复累计数。
- 若以前没有部署 Python 版本，不需要卸载任何东西；若确实部署过，则先保留旧统计数据，再移除旧版服务及反代配置。
