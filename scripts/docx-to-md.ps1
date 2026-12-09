<#
.SYNOPSIS
  YYC3 docx -> Markdown 转换器（可复现源文档的 md 化过程）
.DESCRIPTION
  不依赖 Word / Pandoc / LibreOffice：直接解压 docx，解析 word/document.xml，
  按 paragraph style 映射为 Markdown 标题、引用、列表、代码块与表格。
.PARAMETER DocxPath
  源 .docx 路径
.PARAMETER OutPath
  输出 .md 路径
.EXAMPLE
  pwsh -File scripts/docx-to-md.ps1 -DocxPath ".\a.docx" -OutPath ".\a.md"
#>
param(
  [Parameter(Mandatory=$true)][string]$DocxPath,
  [Parameter(Mandatory=$true)][string]$OutPath
)

$ErrorActionPreference = "Stop"
Add-Type -AssemblyName System.IO.Compression.FileSystem
$ns = "http://schemas.openxmlformats.org/wordprocessingml/2006/main"
$TAB = [char]9
$NL = [char]10
$CR = [char]13
$BT = [string][char]96
$FENCE = $BT + $BT + $BT

$DocxPath = (Resolve-Path $DocxPath).Path
$tmp = Join-Path ([System.IO.Path]::GetTempPath()) ("docx2md_" + [guid]::NewGuid().ToString("N"))
New-Item -ItemType Directory -Path $tmp | Out-Null
[System.IO.Compression.ZipFile]::ExtractToDirectory($DocxPath, $tmp)

[xml]$doc = Get-Content (Join-Path $tmp "word\document.xml") -Encoding UTF8
$nsm = New-Object System.Xml.XmlNamespaceManager($doc.NameTable)
$nsm.AddNamespace("w", $ns)

function Get-InlineText($p, $nsm, $ns) {
  $sb = New-Object System.Text.StringBuilder
  foreach ($node in $p.ChildNodes) {
    if ($node.LocalName -eq "r") {
      $rs = $node.SelectSingleNode("./w:rPr/w:rStyle", $nsm)
      $isCode = $false
      if ($rs -and $rs.GetAttribute("val", $ns) -eq "13") { $isCode = $true }
      $chunk = New-Object System.Text.StringBuilder
      foreach ($c in $node.ChildNodes) {
        if ($c.LocalName -eq "t") { [void]$chunk.Append($c.InnerText) }
        elseif ($c.LocalName -eq "tab") { [void]$chunk.Append("    ") }
        elseif ($c.LocalName -eq "br") { [void]$chunk.Append(" ") }
      }
      $s = $chunk.ToString()
      if ($s -ne "") {
        $singleSymbol = ($s.Trim().Length -le 2) -and (-not ($s -match '[A-Za-z0-9\u4e00-\u9fff]'))
        if ($isCode -and (-not $singleSymbol)) {
          $lead = ""; $trail = ""
          if ($s -match "^\s+") { $lead = " " }
          if ($s -match "\s+$") { $trail = " " }
          [void]$sb.Append($lead + $BT + $s.Trim() + $BT + $trail)
        } else { [void]$sb.Append($s) }
      }
    }
    elseif ($node.LocalName -eq "hyperlink") {
      foreach ($c in $node.SelectNodes(".//w:t", $nsm)) { [void]$sb.Append($c.InnerText) }
    }
  }
  return $sb.ToString()
}

$out = New-Object System.Collections.Generic.List[string]
$body = $doc.SelectSingleNode("//w:body", $nsm)
$inCode = $false
$codeBuf = New-Object System.Collections.Generic.List[string]
$title = ""
$lastWasRule = $false

function Flush-Code {
  if ($script:inCode) {
    while ($script:codeBuf.Count -gt 0 -and $script:codeBuf[$script:codeBuf.Count-1].Trim() -eq "") { $script:codeBuf.RemoveAt($script:codeBuf.Count-1) }
    if ($script:out.Count -gt 0 -and $script:out[$script:out.Count-1] -ne "") { $script:out.Add("") }
    $script:out.Add($script:FENCE + "text")
    foreach ($cl in $script:codeBuf) { $script:out.Add($cl.TrimEnd()) }
    $script:out.Add($script:FENCE)
    $script:out.Add("")
    $script:codeBuf.Clear()
    $script:inCode = $false
  }
}

foreach ($node in $body.ChildNodes) {
  if ($node.LocalName -eq "p") {
    $styleNode = $node.SelectSingleNode("./w:pPr/w:pStyle", $nsm)
    $style = ""
    if ($styleNode) { $style = $styleNode.GetAttribute("val", $ns) }
    $numNode = $node.SelectSingleNode("./w:pPr/w:numPr", $nsm)
    $ilvl = -1
    if ($numNode) { $lv = $numNode.SelectSingleNode("./w:ilvl", $nsm); if ($lv) { $ilvl = [int]$lv.GetAttribute("val", $ns) } }
    $text = Get-InlineText $node $nsm $ns
    if ($style -eq "15") { $inCode = $true; $codeBuf.Add($text); $lastWasRule = $false; continue }
    Flush-Code
    $trim = $text.Trim()
    if ($style -eq "2") { $title = $trim; continue }
    if ($style -eq "17") {
      if ($out.Count -gt 0 -and $out[$out.Count-1] -ne "") { $out.Add("") }
      if (-not $lastWasRule) { $out.Add("---"); $out.Add("") }
      $lastWasRule = $true
      continue
    }
    if ($trim -eq "") { if ($out.Count -gt 0 -and $out[$out.Count-1] -ne "") { $out.Add("") }; $lastWasRule = $false; continue }
    $lastWasRule = $false
    if ($out.Count -gt 0 -and $out[$out.Count-1] -ne "") { $out.Add("") }
    if ($style -eq "3") { $out.Add("# " + $trim); $out.Add(""); continue }
    if ($style -eq "4") { $out.Add("## " + $trim); $out.Add(""); continue }
    if ($style -eq "5") { $out.Add("### " + $trim); $out.Add(""); continue }
    if ($style -eq "12") { $out.Add("> " + $trim); $out.Add(""); continue }
    if ($ilvl -ge 0) {
      $indent = ""
      for ($k = 0; $k -lt $ilvl; $k++) { $indent += "  " }
      $out.Add($indent + "- " + $trim)
      continue
    }
    $out.Add($trim)
    $out.Add("")
  }
  elseif ($node.LocalName -eq "tbl") {
    Flush-Code
    $lastWasRule = $false
    $rows = @()
    foreach ($tr in $node.SelectNodes("./w:tr", $nsm)) {
      $cells = @()
      foreach ($tc in $tr.SelectNodes("./w:tc", $nsm)) {
        $parts = @()
        foreach ($p in $tc.SelectNodes(".//w:p", $nsm)) {
          $pt = (Get-InlineText $p $nsm $ns).Trim()
          if ($pt -ne "") { $parts += $pt }
        }
        $cells += (($parts -join " / ") -replace "\|", "\|")
      }
      if ($cells.Count -gt 0) { $rows += ,$cells }
    }
    if ($rows.Count -gt 0) {
      $maxc = 0
      foreach ($r in $rows) { if ($r.Count -gt $maxc) { $maxc = $r.Count } }
      $hc = @()
      for ($i = 0; $i -lt $maxc; $i++) { if ($i -lt $rows[0].Count) { $hc += $rows[0][$i] } else { $hc += "" } }
      $out.Add("| " + ($hc -join " | ") + " |")
      $sep = @(); for ($i = 0; $i -lt $maxc; $i++) { $sep += "---" }
      $out.Add("| " + ($sep -join " | ") + " |")
      for ($ri = 1; $ri -lt $rows.Count; $ri++) {
        $rc = @()
        for ($i = 0; $i -lt $maxc; $i++) { if ($i -lt $rows[$ri].Count) { $rc += $rows[$ri][$i] } else { $rc += "" } }
        $out.Add("| " + ($rc -join " | ") + " |")
      }
      $out.Add("")
    }
  }
}
Flush-Code

$head = New-Object System.Collections.Generic.List[string]
$head.Add("---")
$head.Add("title: " + $title)
$head.Add("source: " + [System.IO.Path]::GetFileName($DocxPath))
$head.Add("converted: " + (Get-Date -Format "yyyy-MM-dd"))
$head.Add("format: markdown")
$head.Add("language: zh-CN")
$head.Add("---")
$head.Add("")
if ($title -ne "") { $head.Add("# " + $title); $head.Add("") }

$final = $head + $out

# 紧凑化：删除两个连续列表项之间的空行（保持 GFM 紧凑列表）
$compact = New-Object System.Collections.Generic.List[string]
for ($i = 0; $i -lt $final.Count; $i++) {
  $cur = $final[$i]
  if ($cur -eq "" -and $compact.Count -gt 0 -and $compact[$compact.Count-1] -match '^\s*- ') {
    $next = if (($i + 1) -lt $final.Count) { $final[$i + 1] } else { "" }
    if ($next -match '^\s*- ') { continue }
  }
  $compact.Add($cur)
}
$final = $compact

$enc = New-Object System.Text.UTF8Encoding($false)
[System.IO.File]::WriteAllLines((Join-Path (Get-Location).Path $OutPath), $final, $enc)
Remove-Item $tmp -Recurse -Force
Write-Output ("written: " + $OutPath + " (" + $final.Count + " lines)")