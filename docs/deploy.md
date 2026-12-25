# ExamPass 一键部署（腾讯云 Ubuntu / Nginx）

现在的下载页放在服务器 `/home/ubuntu/ExamPass`。只需要已签名的发布 ZIP、已有 SSH（22 或你的 SSH 配置端口）和 Python 3 标准库。没有额外后端服务或监听端口，不需数据库，不需重启 Nginx。

## 1. 本地 Ubuntu 首次配置 SSH

测试已有 SSH 连接（把地址换成腾讯云公网 IP，已有 SSH alias 也可以）：

```bash
ssh ubuntu@服务器公网IP
```

首次连接时核对服务器 SSH 主机指纹。脚本会复用一次 SSH 验证，单次部署只需输入一次密码。也可配置 SSH 密钥免密码；不要提交私钥、安装包签名密钥或密码到 Git。若你已有 SSH 配置，无需修改。服务器下载目录需要对部署账户可写。

## 2. 以后发布

先用本地原有签名环境生成正式发布包、手机验收。验收通过后，在项目根目录执行：

```bash
npm run deploy -- --host ubuntu@服务器公网IP
```

默认自动读取 package.json 的版本并上传 `release/ExamPass-版本-download-page.zip`，校验上传哈希、两个安装包在下载页上的 SHA-256，逐个部署，最后更新 `version.json`。支持指定现成 ZIP：

```bash
npm run deploy -- release/ExamPass-0.5.2-download-page.zip --host ubuntu@服务器公网IP
```

如果已经验收了当前代码，想一次命令完成测试、签名打包、部署：

```bash
npm run deploy -- --host ubuntu@服务器公网IP --build
```

`--build` 沿用原来的 `npm run release`，任何构建/测试失败都不会上传。不要在尚未验收的代码上执行这个选项。正式 APK 的签名仍由原有本地密钥决定，部署脚本不会重新签名。

## 3. 如果只使用腾讯云网页终端

也可以把 ZIP 和 `scripts/deploy-download.py` 上传到服务器 home 目录，然后在网页终端直接执行：

```bash
python3 ~/deploy-download.py ~/ExamPass-0.5.2-download-page.zip
```

不用安装服务，不用修改防火墙。

## 保护现有站点

仅更新 ZIP 内校验通过的版本化安装包、`count.js`、`index.html` 和 `version.json`；不清理旧版本，不覆盖 `downloads.txt`，不会操作其他项目或 Nginx。下载次数需要此前的 Nginx + cron 配置，首次尚未配置时会显示暂不可用，部署脚本不擅自修改 Nginx 配置。

发布失败时会退出并打印错误，ZIP 校验失败时不会修改网页；旧安装包保留，能以原来的链接下载。旧版本 ZIP 默认拒绝覆盖新版本。
