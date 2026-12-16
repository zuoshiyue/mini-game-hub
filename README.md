# MINIGAME HUB

五款精选益智游戏，关卡全部由算法实时生成，桌面与移动端 H5 均可玩。纯静态站点，无构建步骤，无外部依赖。

## 五款游戏

| 游戏 | 难度策略 | 亮点 |
|---|---|---|
| 数独 | 4 档（回溯生成完整解 + 唯一解挖空 + 逻辑难度评级） | 笔记、提示、错误高亮、撤销 |
| 猫咪皇后 | 4 档 6×6 / 7×7 / 8×8 / 9×9（每档自动生成唯一解） | 行/列/颜色区域各一只且互不相邻；点击依次 空→✕→猫；选中猫咪后「一键打叉」标满同行/同列/周围 8 格；同行双猫、整行/列/区域全 ✕ 无猫均红色报错；提示/撤销/换题 |
| 扫雷 | 3 档（9×9 / 16×16 / 16×30） | 首击保护、长按插旗、数字和弦双击/双点展开（含空白连锁，旗数匹配高亮、不匹配抖动提示）、撤销展开 |
| 推箱子 | 3 档（2/3/4 箱，按最少推动数校准难度） | 逆向推演生成可解关卡 + 推动式 BFS 求解、方向键/WASD/滑动 |
| 2048 | 3 档（棋盘尺寸与目标值分档） | 滑动手势、合并动画、最佳分记录 |

战绩与最佳成绩保存在浏览器 localStorage。

## 算法与验证

五款游戏的生成/判定算法均为纯函数导出（`Hub.games[id].algo`），可用 `node tools/verify.js` 一键跑完 159 项自动化校验（算法差分测试 + 交互回归，无需安装依赖）：

- **数独**：位掩码 + MRV 回溯求解器（`countSolutions`）保证每局唯一解；挖空采用「多轮重排再挖 + 多次重试取最优」，稳定达到目标空格数（入门 40 / 进阶 48 / 挑战 54 / 大师 58）；入门与进阶额外保证「仅用唯一余数/隐性唯一即可解完」，挑战与大师则保证需要更高级推理或试数。
- **猫咪皇后（Queens）**：先随机生成满足「每行每列一只、互不斜邻」的答案并作为各区种子，再生长 4 连通区域；用记忆化状态计数（列/区域位掩码 + 上一行列号）判断唯一性，若不唯一就找出另一组解并把其中一格的区域改到相邻连通区域使其失效，反复直到唯一解；每步均保持答案合法。生成时带步数与时间预算，超时直接换生长树重试。
- **扫雷**：首击 3×3 安全区、迭代式泛洪展开、双击和弦（chording，鼠标双击与手机双点统一按 420ms 内两次点击识别：周围旗数等于数字才展开其余 8 格，空白格由泛洪继续连锁展开；旗数不匹配抖动 + 提示；整次只记一条撤销；满足条件时数字格青色高亮）、通关自动插旗；胜负判定按实际布雷数计算。
- **推箱子**：逆向拉箱子构造天然可解的关卡；`solvePushes` 以「一次推动」为边做 BFS（玩家可达区域归一化 + 整数格编号），实测最少推动数并据此选关（入门 2–4 / 进阶 4–8 / 高手 8–16 次推动）。
- **2048**：纯函数 `slide()` 实现「每块每次移动只合并一次」，与独立参考实现在 4×4/5×5 随机棋盘 3200 组用例上逐格比对一致；得分 = 合并产生的新方块之和。
- **交互回归**：延迟结算定时器在重开/切局/回首页时作废；扫雷长按插旗不被 Android 追加的 `contextmenu` 翻回；弹层打开时键盘不穿透棋盘；推箱子「重来本关」回到同一关、「换一关」才换题；猫咪皇后点击循环为「空 → ✕ → 猫咪」，选中猫咪后「一键打叉」覆盖同行、同列与周围 8 格（不覆盖其它猫、整步可撤销），同行/列/区域多猫、整行/列/区域全 ✕ 无猫均有文字错误提示与格子高亮。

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
│   │   └── games/*.js       五款游戏
│   └── README.md
├── tools/verify.js         算法自动化验证脚本（node tools/verify.js）
├── .github/workflows/deploy-pages.yml
└── deploy.sh
```

## 以后更新

修改 `website/` 下任意文件 → 提交并 push 到 `main` → Actions 自动重新部署。
