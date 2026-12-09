# Plan · 期末备考手账

一个轻量、安静、纯静态的期末备考每日记录网站，无需后端服务器，支持直接通过 GitHub + Vercel 部署并绑定阿里云自定义域名。

## 核心功能

- **长期复习目标**：每门科目可设定目标分数与长期复习目标，配合考试时间与倒计时
- **每日复习目标**：每天手动输入目标，精确到几点几分到几点几分做什么，完成后打勾标记
- **数据备份**：基于浏览器 `localStorage` 持久化，支持一键导出 / 导入 JSON 备份文件

## 本地开发

```bash
npm install
npm run dev
```

## 部署到 Vercel（绑定阿里云域名）

1. 将本仓库代码推送到 GitHub。
2. 登录 [Vercel](https://vercel.com/)，点击 **Add New Project** 导入你的 GitHub 仓库（Framework Preset 自动识别为 `Vite`），直接点击 **Deploy**。
3. 部署成功后，进入 Vercel 项目 **Settings → Domains**，添加你在阿里云购买的域名。
4. 前往阿里云控制台 → **云解析 DNS**，按照 Vercel 页面提示添加对应的 `CNAME` 或 `A` 记录，等待几分钟生效即可通过你的域名访问。
