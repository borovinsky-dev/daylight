$out = "$env:USERPROFILE\Desktop\prompts.md"
Get-ChildItem "$env:USERPROFILE\.claude\projects" -Recurse -Filter *.jsonl | ForEach-Object {
    "## $($_.Directory.Name) / $($_.Name)" | Add-Content $out -Encoding UTF8
    foreach ($line in Get-Content $_.FullName -Encoding UTF8) {
        try { $o = $line | ConvertFrom-Json } catch { continue }
        if ($o.type -ne 'user') { continue }
        $c = $o.message.content
        if ($c -is [array]) {
            $c = ($c | Where-Object { $_.type -eq 'text' } | ForEach-Object { $_.text }) -join "`n"
        }
        if ($c) { "- [$($o.timestamp)] $c" | Add-Content $out -Encoding UTF8 }
    }
}