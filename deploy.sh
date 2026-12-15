#!/usr/bin/env bash
# ============================================================
# MINIGAME HUB — 一键部署到 GitHub Pages
# 用法: bash deploy.sh [你的GitHub用户名]
# 需要: gh CLI 已登录，或设置环境变量 GITHUB_TOKEN
# ============================================================
set -euo pipefail

REPO="mini-game-hub"
OWNER="${1:-}"
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
cd "$SCRIPT_DIR"

echo "==> 检测 GitHub 凭证..."

if command -v gh >/dev/null 2>&1 && gh auth status >/dev/null 2>&1; then
  echo "    使用 gh CLI（已登录）"
  if [ -z "$OWNER" ]; then OWNER="$(gh api user -q .login)"; fi
  CREATE() { gh api -X POST user/repos -f name="$REPO" -f private=false -f description="四款自动生成关卡的益智游戏 · GitHub Pages" 2>/dev/null || true; }
elif [ -n "${GITHUB_TOKEN:-}" ]; then
  echo "    使用 GITHUB_TOKEN 环境变量"
  if [ -z "$OWNER" ]; then
    OWNER="$(curl -s -H "Authorization: Bearer $GITHUB_TOKEN" https://api.github.com/user | grep -m1 '"login"' | cut -d'"' -f4)"
  fi
  CREATE() { curl -s -X POST -H "Authorization: Bearer $GITHUB_TOKEN" https://api.github.com/user/repos \
      -d "{\"name\":\"$REPO\",\"private\":false,\"description\":\"四款自动生成关卡的益智游戏\"}" >/dev/null 2>&1 || true; }
else
  echo
  echo "✗ 未找到可用凭证。二选一："
  echo "  1) 安装并登录 gh:  brew install gh && gh auth login"
  echo "  2) 设置 token:      export GITHUB_TOKEN=你的PersonalAccessToken"
  echo "     (PAT 需勾选 repo 和 workflow 权限: https://github.com/settings/tokens)"
  exit 1
fi

echo "    账号: $OWNER"
echo "==> 创建仓库（已存在则跳过）..."
CREATE

echo "==> 初始化本地 git 并推送..."
rm -rf .git
git init -q
git config user.name "$OWNER"
git config user.email "$OWNER@users.noreply.github.com"
git add .
git commit -q -m "Initial commit: MINIGAME HUB (4 auto-generated puzzle games)"
git branch -M main

if command -v gh >/dev/null 2>&1 && gh auth status >/dev/null 2>&1; then
  git remote add origin "https://github.com/$OWNER/$REPO.git"
  gh auth setup-git >/dev/null 2>&1 || true
else
  git remote add origin "https://x-access-token:${GITHUB_TOKEN}@github.com/$OWNER/$REPO.git"
fi
git push -q -u origin main

echo "==> 尝试用 API 启用 Pages（GitHub Actions 作为 source）..."
if command -v gh >/dev/null 2>&1 && gh auth status >/dev/null 2>&1; then
  gh api -X POST -H "Accept: application/vnd.github+json" \
    "repos/$OWNER/$REPO/pages" \
    -f 'build_type=workflow' >/dev/null 2>&1 \
    && echo "    Pages 已启用" \
    || echo "    API 启用失败，请手动: Settings > Pages > Source = GitHub Actions"
elif [ -n "${GITHUB_TOKEN:-}" ]; then
  curl -s -X POST -H "Authorization: Bearer $GITHUB_TOKEN" -H "Accept: application/vnd.github+json" \
    "https://api.github.com/repos/$OWNER/$REPO/pages" \
    -d '{"build_type":"workflow"}' >/dev/null 2>&1 \
    && echo "    Pages 已启用" \
    || echo "    API 启用失败，请手动: Settings > Pages > Source = GitHub Actions"
fi

echo
echo "✓ 部署完成！"
echo "  仓库:   https://github.com/$OWNER/$REPO"
echo "  网站:   https://$OWNER.github.io/$REPO/"
echo "  Actions: https://github.com/$OWNER/$REPO/actions （可查看部署进度）"
echo
echo "  若网站 404：进入仓库 Settings > Pages，把 Source 设为 GitHub Actions 后保存。"
echo "  以后每次 push 到 main 的 website/ 改动都会自动重新部署。"
