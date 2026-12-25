# C1/C2 驾考刷题（纯静态版）

科目一 2545 题 + 科目四 1833 题，高频核心题（科一 506 / 科四 406）优先刷，
配口诀解析、错题本知识点分析、模拟考试（科一 100 题 45 分钟 / 科四 50 题 30 分钟含 5 道多选）、搜题。

这是**纯静态网站**：没有后端、不用服务器、不用数据库。刷题进度和错题本存在
每个访客自己浏览器的 localStorage 里，互不干扰，也不用注册登录。

推荐用 **GitHub Pages 免费部署**（下面主线），也兼容 Cloudflare Pages（文末备选）。

---

## 部署到 GitHub Pages（主线，免费）

### 第 1 步：新建公开仓库

1. 登录 [github.com](https://github.com)，点右上角 **+** → **New repository**。
2. Repository name 随便起，比如 `jiakao`（它会出现在网址里）。
3. 选 **Public**（公开）。⚠️ GitHub Pages 免费版要求仓库必须公开，
   私有仓库部署 Pages 需要付费套餐。题库和代码公开没问题，里面没有任何个人数据。
4. 不要勾选 "Add a README file"（本项目自带 README），点 **Create repository**。

### 第 2 步：把文件上传到仓库

这个项目有 1400 多张题目配图，**强烈建议用 git 命令上传**（网页拖拽上传
文件多时容易失败；网页上传单文件上限 25MB，本项目最大文件不到 2MB，单文件没问题，
但一次拖 1400 个文件浏览器容易卡死）。

**方式 A：git 命令（推荐）**

先在电脑上装好 [Git](https://git-scm.com/downloads)，然后在解压出来的
`c1-c2-github-pages` 文件夹里打开终端（Windows 在文件夹空白处右键 → 打开终端），执行：

```bash
git init
git add .
git commit -m "驾考刷题网站"
git branch -M main
git remote add origin https://github.com/你的用户名/jiakao.git
git push -u origin main
```

把 `你的用户名/jiakao` 换成你自己的。第一次 push 会弹出 GitHub 登录窗口，登录授权即可。
图片多，第一次上传约 60MB，耐心等它传完。

**方式 B：网页上传（只适合小改动，不适合首传）**

在仓库页面点 **Add file → Upload files**，把文件拖进去，点 **Commit changes**。
首传 1400 多个文件不建议用这种方式；以后改一两个文件时用它很方便。

> `.nojekyll`、`.gitignore` 这类以点开头的文件是隐藏文件，git 命令方式会自动带上；
> 网页上传时注意别漏掉 `.nojekyll`（它能避免 GitHub Pages 的 Jekyll 处理干扰站点）。

### 第 3 步：开启 Pages

1. 打开仓库的 **Settings**（设置）→ 左侧 **Pages**。
2. **Build and deployment** 里 Source 选 **Deploy from a branch**。
3. Branch 选 **main**，文件夹选 **/ (root)**，点 **Save**。
4. 等 1–3 分钟，刷新这个页面，顶部会出现你的网址：

   ```
   https://你的用户名.github.io/jiakao/
   ```

打开就能刷题，把这个链接发给朋友即可。手机浏览器打开后可以「添加到主屏幕」，
用起来像 App。

### 以后更新

改了题库或代码后，重新 push 就自动更新（等 1–3 分钟生效）：

```bash
git add .
git commit -m "更新题库"
git push
```

---

## 国内访问说明（重要）

- `github.io` 在中国大陆**相对可达**（比 Cloudflare 的默认域名稳定），
  但速度不保证：不同地区、不同运营商（尤其移动网络）偶尔会慢或打不开，
  微信里打开也可能被拦截提示。朋友之间分享刷题一般够用。
- 想更稳，**绑一个自己的域名**：买个域名（.com / .cn，一年几十元），
  在仓库 Settings → Pages → Custom domain 里填上你的域名，
  再到域名服务商处按 GitHub 的提示加 DNS 记录（子域名加 CNAME 指向
  `你的用户名.github.io`），等生效后勾选 **Enforce HTTPS**。
  绑了自定义域名后国内打开通常会顺畅一些，但仍不是国内服务器的速度；
  如果以后要大规模推广，再考虑国内服务器 + ICP 备案。
- 站点大小约 60MB、约 1450 个文件，在 GitHub Pages 的软限制内
  （站点建议 < 1GB、每月带宽软限制 100GB、每小时构建软限制 10 次），
  个人和朋友使用绰绰有余。

---

## 备选：部署到 Cloudflare Pages

同一个仓库也可以部署到 Cloudflare Pages，步骤：

1. 先按上面第 1、2 步把文件推到 GitHub 仓库。
2. 登录 [Cloudflare 控制台](https://dash.cloudflare.com)，左侧
   **Workers & Pages** → **Create** → **Pages** → **Connect to Git**，
   授权并选择这个仓库。
3. 构建设置：Framework preset 选 **None**，Build command **留空**，
   Build output directory 填 **/**（根目录）。
4. 点 **Save and Deploy**，等部署完成拿到 `https://项目名.pages.dev` 地址。

⚠️ 注意：`*.pages.dev` 默认域名在国内访问很不稳定（经常超时或极慢），
用 Cloudflare 就**务必绑自定义域名**（项目 → Custom domains 里添加，
域名 DNS 托管在 Cloudflare 时会自动配好）。根目录里的 `_headers` 和
`_redirects` 是给 Cloudflare 用的缓存/回退配置，GitHub Pages 会自动忽略，不用删。

---

## 文件结构

```
index.html          首页（相对路径引用资源，子路径/根目录部署都能用）
assets/             前端产物 app.js / app.css（已预构建，部署不用装任何包）
data/meta.json      题库概览（首页先加载，很小）
data/bank-1.json    科目一题库 2545 题（点进科目一时才加载）
data/bank-4.json    科目四题库 1833 题（点进科目四时才加载）
images/             1428 张题目配图（本地文件，不依赖外部图源）
.nojekyll           告诉 GitHub Pages 不要用 Jekyll 处理本站
_headers/_redirects Cloudflare Pages 的缓存与 SPA 回退配置
source/             前端源码（可选保留；改界面时用，部署本身不需要）
```

## 常见问题

- **打开是 404**：刚开启 Pages 时等几分钟再刷新；确认 Settings → Pages 里
  分支选的是 main、文件夹是 / (root)；确认 `index.html` 在仓库根目录
  （不是套在子文件夹里）。
- **页面打开了但图片 404 / 题库加载失败**：多半是上传时漏了文件，
  尤其是 `images/` 和 `data/`。用 `git status` 检查，或重新 `git add .` 后 push。
- **进度/错题不见了**：进度存在浏览器 localStorage 里，换手机、换浏览器、
  清理浏览器数据、用无痕模式，都会算作新访客，进度不会同步。这是纯静态版的
  取舍，好处是不用注册、不用服务器。
- **想清空自己的进度**：首页底部有重置入口；或者清掉该站点的浏览器数据。
- **改界面**：源码在 `source/`，装好 [Bun](https://bun.sh) 后在该目录执行
  `bun install && bun run build.mjs`，新产物会写到根目录 `assets/`，再 push。
- **题库时效**：题库按近年法规整理，临考前请以公安部及当地车管所最新题库为准，
  地方特色题另行留意。
