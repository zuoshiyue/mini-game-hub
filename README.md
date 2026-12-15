# MINIGAME HUB

四款精选益智游戏，关卡全部由算法实时生成，桌面与移动端 H5 均可玩。纯静态站点，无构建步骤，无外部依赖。

## 四款游戏

| 游戏 | 难度策略 | 亮点 |
|---|---|---|
| 数独 | 4 档（回溯生成完整解 + 唯一解挖空） | 笔记、提示、错误高亮、撤销 |
| 扫雷 | 3 档（9×9 / 16×16 / 16×30） | 首击保护、长按插旗、双击展开 |
| 推箱子 | 3 档（2/3/4 箱） | 逆向推演生成可解关卡 + BFS 校验、方向键/WASD/滑动 |
| 2048 | 3 档（棋盘尺寸与目标值分档） | 滑动手势、合并动画、最佳分记录 |

战绩与最佳成绩保存在浏览器 localStorage。

## 本地运行

```bash
cd website
python3 -m http.server 8000
# 打开 http://localhost:8000
```

也可以直接双击 `website/index.html` 打开。

## 部署到 GitHub Pages

站点按"独立仓库 + GitHub Actions"配置，部署后地址为 `https://<用户名>.github.io/mini-game-hub/`。所有资源使用相对路径，子路径部署无需改代码。

### 方法一：一键脚本（推荐）

本机安装并登录 `gh` CLI 后运行：

```bash
brew install gh && gh auth login
bash deploy.sh
```

或设置 Personal Access Token（需勾选 `repo` 和 `workflow` 权限）：

```bash
export GITHUB_TOKEN=你的token
bash deploy.sh
```

脚本会自动创建公开仓库、推送代码、并尝试启用 Pages。

### 方法二：手动创建仓库 + 推送

1. 在 GitHub 网页创建一个名为 `mini-game-hub` 的**公开**仓库（不要勾选初始化 README）。
2. 本地执行：

```bash
git init
git config user.name "你的用户名"
git config user.email "你的邮箱"
git add . && git commit -m "init"
git branch -M main
git remote add origin https://github.com/<用户名>/mini-game-hub.git
git push -u origin main
```

3. 进入仓库 **Settings > Pages**，Source 选择 **GitHub Actions**。
4. 等待 `.github/workflows/deploy-pages.yml` 执行完成，网站即上线。

### 方法三：拖拽上传

在 GitHub 网页创建仓库后，把 `website/` 目录内的文件直接拖进上传框，提交到 `main` 分支。但这种方式不会带上 `.github/workflows/`，需要手动把该 workflow 文件也上传，才能启用 Actions 自动部署。

## 目录结构

```
mini-game-hub/
├── website/
│   ├── index.html
│   ├── css/style.css
│   ├── js/
│   │   ├── core.js          工具、存档、Toast、彩带
│   │   ├── app.js           路由、卡片、难度、弹层、主题
│   │   └── games/*.js       四款游戏
│   └── README.md
├── .github/workflows/deploy-pages.yml
└── deploy.sh
```

## 以后更新

修改 `website/` 下任意文件 → 提交并 push 到 `main` → Actions 自动重新部署。
