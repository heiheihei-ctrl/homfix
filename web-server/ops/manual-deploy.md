# 宝塔手动发布

## 离线发布

本机在项目根目录用 PowerShell 生成发布包，核对 origin/main 提交号。

```powershell
git fetch origin main
if ($LASTEXITCODE) { throw "更新失败" }
$sha = git rev-parse origin/main
git archive --format=tar.gz --prefix="homfix-$sha/" -o "$env:TEMP\homfix-main.tar.gz" $sha web-server/backend web-server/frontend
if ($LASTEXITCODE) { throw "打包失败" }
Get-FileHash "$env:TEMP\homfix-main.tar.gz"
```

通过宝塔上传至 /opt/homfix/web-server，只使用可信发布包，并核对摘要与本机一致。

```bash
cd /opt/homfix/web-server
sha256sum homfix-main.tar.gz
homfix-deploy --archive homfix-main.tar.gz --check
```

预检通过后执行 `homfix-deploy --archive homfix-main.tar.gz` 发布固定版本。离线模式不比较远端最新版本。

## 直连发布（需要服务器有 GitHub 仓库读取权限）

在宝塔 root 终端执行 `homfix-deploy --check` 可构建 GitHub main 的后台与管理端、检查 Prisma 迁移状态并探测当前线上服务。预检不会启动候选版本。日志中的 Manual main 是本次提交号。

确认 main 可发布后执行 `homfix-deploy`。它会重新读取 main，跳过 Actions 审批，构建期间若 main 变化则终止。已发布的提交会跳过。命令与自动发布使用同一把锁，返回 75 表示稍后重试。

若迁移检查失败，先核查数据库，命令不会主动执行迁移。切换后会重载 Nginx，检查首页和 /api/health。失败时尝试恢复原镜像，不回退数据库。出现 ROLLBACK FAILED 时检查提示的 rollback.yml 和容器日志。

## 安装或更新

将同目录 deploy-approved-main.sh 以 LF 换行上传到服务器，在上传目录执行

```bash
bash -n deploy-approved-main.sh && install -m 750 deploy-approved-main.sh /usr/local/bin/homfix-deploy
homfix-deploy --help
```

只有安装名 homfix-deploy 启用手动模式。保留原定时任务的 deploy.sh 文件名和路径。

