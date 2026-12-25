# Nginx 下载次数（可选）
不需要数据库、账号、第三方服务或日活统计。只记录下载页面的按钮点击次数，不等于独立用户数或下载完成数；重复点击会增加次数。统计服务故障时下载按钮仍可正常使用。

## 部署一次（Ubuntu / Debian）
以下例子假设域名的 `/exampass/` 对应目录 `/var/www/exampass`。实际目录不同，请替换命令及 systemd 文件中的两处路径。先解压正式下载页 ZIP 到该目录（里面有 `index.html` 和 `count.js`）。不要覆盖已有 `downloads.txt`，更不要清空目录来更新。

在仓库根目录执行：

```bash
sudo install -d -m 0755 /opt/exampass-counter
sudo install -m 0644 scripts/download-counter/counter.py /opt/exampass-counter/counter.py
sudo install -m 0644 scripts/download-counter/exampass-counter.service /etc/systemd/system/exampass-counter.service
# 计数器需要在该目录创建数字文件和原子替换用的临时文件。
# 只对专用下载目录授予组写权限，不递归改安装包权限。
sudo chgrp www-data /var/www/exampass
sudo chmod g+w /var/www/exampass
sudo systemctl daemon-reload
sudo systemctl enable --now exampass-counter
```

将 `scripts/download-counter/nginx.conf` 中两个 location 放入现有域名的 `server {}`，不要替换原来的静态站点配置。若现有静态 location 使用 `^~` 前缀而跳过正则匹配，应将拒绝内部临时文件的规则放入那个 location 内。然后：

```bash
sudo nginx -t && sudo systemctl reload nginx
curl -fsS http://127.0.0.1:8765/count
```

刷新下载页，应看到累计下载次数。点击任一下载按钮，再刷新，应增加 1。服务只在本机监听 8765，不必开公网端口。
以后覆盖上传下一版下载包即可，ZIP 不包含 `downloads.txt` 或锁文件，故不会重置历史统计。数字文件可以备份；如需手工修正，先停服务，修改同目录的 `downloads.txt` 为非负整数，再启动。
