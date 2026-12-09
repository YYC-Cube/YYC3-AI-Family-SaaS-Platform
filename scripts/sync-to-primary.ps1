<#
.SYNOPSIS
  将本仓库镜像同步到主控节点 yyc3-22（测试设备 → 主控创作节点）
.DESCRIPTION
  单向：本机 → yyc3-22。镜像语义：本地删除的文件，远端也会被删除。
  排除 node_modules / .openapi / *.tsbuildinfo / .git / *.log / .DS_Store。
  实现：本地 tar → scp → 上传解包脚本 → ssh 执行（不把路径拼进 ssh 命令行，
  因为 PowerShell 到 ssh 的参数转义会静默丢字符，已踩坑）。
  注：仓库已于 2026-12-10 git 化（github.com/YYC-Cube/YYC3-AI-Family-SaaS-Platform），
  同步方式升级为 git pull；本脚本保留仅作应急通道。
.EXAMPLE
  pwsh -File scripts/sync-to-primary.ps1
  pwsh -File scripts/sync-to-primary.ps1 -DryRun
#>
param(
  [string]$Remote = "yyc3-22",
  # 2026-12-10 修正：原值 "/Users/yanyu/YY-Cube/..." 少写一个 C，导致 v2/v3 同步落到拼错路径（见 docs/10-附录/06-会话压缩与交接.md §6）
  [string]$RemotePath = "/Users/yanyu/YYC-Cube/personal/YYC3-AI-Family-SaaS-Platform",
  [switch]$DryRun
)

$ErrorActionPreference = "Stop"
$repoRoot = Split-Path -Parent $PSScriptRoot
Set-Location $repoRoot

$tarName = "yyc3-platform-sync.tgz"
$tarLocal = Join-Path ([System.IO.Path]::GetTempPath()) $tarName
$remoteTmp = "/tmp/" + $tarName
$shLocal = Join-Path ([System.IO.Path]::GetTempPath()) "yyc3-extract.sh"
$shRemote = "/tmp/yyc3-extract.sh"

Write-Host "[1/4] 打包（排除 node_modules / .openapi / *.tsbuildinfo）"
if (Test-Path $tarLocal) { Remove-Item $tarLocal -Force }
tar -czf $tarLocal --exclude=node_modules --exclude=.openapi --exclude=*.tsbuildinfo --exclude=.git --exclude=*.log --exclude=.DS_Store .
if ($LASTEXITCODE -ne 0) { throw "打包失败" }
$localCount = (tar -tzf $tarLocal | Where-Object { $_ -notmatch "/$" }).Count
Write-Host ("     包大小: " + [math]::Round((Get-Item $tarLocal).Length / 1MB, 2) + " MB, 文件数: " + $localCount)

if ($DryRun) {
  Write-Host "[DryRun] 跳过上传与解包；包已生成: $tarLocal"
  return
}

Write-Host "[2/4] 上传包与解包脚本到 $Remote"
scp -q $tarLocal ($Remote + ":" + $remoteTmp)
if ($LASTEXITCODE -ne 0) { throw "上传包失败" }

$shTemplate = @'
#!/bin/sh
set -e
TARGET='__TARGET__'
TARBALL='__TARBALL__'
NEW="$TARGET.new"
mkdir -p "$TARGET"
rm -rf "$NEW"
mkdir -p "$NEW"
tar -xzf "$TARBALL" -C "$NEW"
find "$NEW" -name '.DS_Store' -delete || true
cd "$TARGET"
find . -type f | sed 's|^./||' | while IFS= read -r rel; do [ -e "$NEW/$rel" ] || rm -f "$rel"; done
cd "$NEW"
tar -cf - . | ( cd "$TARGET" && tar -xf - )
cd "$TARGET"
rm -rf "$NEW"
rm -f "$TARBALL"
echo EXTRACT_OK
echo "remote_files=$(find . -type f | wc -l | tr -d ' ')"
echo "remote_kb=$(du -sk . | cut -f1 | tr -d ' ')"
'@
$sh = $shTemplate.Replace('__TARGET__', $RemotePath).Replace('__TARBALL__', $remoteTmp)
[System.IO.File]::WriteAllText($shLocal, $sh, (New-Object System.Text.UTF8Encoding($false)))
scp -q $shLocal ($Remote + ":" + $shRemote)
if ($LASTEXITCODE -ne 0) { throw "上传解包脚本失败" }

Write-Host "[3/4] 远端镜像同步"
$verifyOut = ssh $Remote ("sh " + $shRemote)
if ($LASTEXITCODE -ne 0) { throw "远端解包失败" }
$verifyOut | ForEach-Object { Write-Host $_ }

Write-Host "[4/4] 校验"
$remoteCount = 0
foreach ($line in $verifyOut) { if ($line -match "remote_files=(\d+)") { $remoteCount = [int]$matches[1] } }

Remove-Item $tarLocal, $shLocal -Force -ErrorAction SilentlyContinue

if ($remoteCount -ne $localCount) {
  throw ("同步不一致：包内 " + $localCount + " 个文件，远端 " + $remoteCount + " 个。")
}
Write-Host ("镜像同步完成且一致：" + $remoteCount + " 个文件 -> " + $Remote + ":" + $RemotePath)
