# Matinee Uploader: turns videos into MP4s that the Matinee library accepts. Originals are never changed.
# Keep this file plain ASCII: Windows PowerShell 5.1 misreads anything else.
param([switch]$Quiet, [switch]$Smaller, [Parameter(ValueFromRemainingArguments = $true)][string[]]$Paths)
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding $false

$Version = '8.0'
$Hash = '647e467caf82b9fa200a562769b5ff4d736aaf725804ed2c64ea9752106fa569'
$Videos = '.mkv', '.mp4', '.m4v', '.mov', '.avi', '.webm', '.ts', '.m2ts', '.mts', '.mpg', '.mpeg', '.wmv', '.flv', '.mpv', '.vob', '.ogv', '.3gp'
$OutNames = 'Ready to upload', 'Ready to upload 720p'
$Qualities = 23, 20, 17  # x264 settings to try in turn: lower is better quality and a bigger file
$Good = 93       # VMAF picture score out of 100 that a compressed video has to reach
$Worthwhile = 0.85  # a file that could be copied is only kept compressed if it is at least 15% smaller

function Say($text, $colour = 'Gray') { Write-Host $text -ForegroundColor $colour }
function Size($bytes) { if ($bytes -ge 1e9) { '{0:N2} GB' -f ($bytes / 1e9) } else { '{0:N0} MB' -f ($bytes / 1e6) } }

function Get-Tools {
    if ($env:MATINEE_FFMPEG) { return $env:MATINEE_FFMPEG }
    $home_ = Join-Path $env:LOCALAPPDATA 'Matinee Uploader'
    $bin = Join-Path $home_ "ffmpeg-$Version-essentials_build\bin"
    if (Test-Path -LiteralPath (Join-Path $bin 'ready')) { return $bin }
    Say 'First time only: downloading FFmpeg, the free converter this uses (about 106 MB)...' Cyan
    New-Item -ItemType Directory -Force $home_ | Out-Null
    $zip = Join-Path $home_ 'ffmpeg.zip'
    & curl.exe -fL --retry 3 -# -o $zip "https://github.com/GyanD/codexffmpeg/releases/download/$Version/ffmpeg-$Version-essentials_build.zip"
    if ($LASTEXITCODE) { throw 'FFmpeg could not be downloaded. Check your internet connection and try again.' }
    if ((Get-FileHash -LiteralPath $zip -Algorithm SHA256).Hash -ne $Hash) { Remove-Item -LiteralPath $zip; throw 'The FFmpeg download was not the expected file, so it was deleted. Please try again.' }
    Expand-Archive -LiteralPath $zip -DestinationPath $home_ -Force
    Remove-Item -LiteralPath $zip
    New-Item -ItemType File -Force (Join-Path $bin 'ready') | Out-Null
    $bin
}

function Get-Info($file) {
    $json = & $script:ffprobe -v error -of json -show_format -show_streams $file
    if ($LASTEXITCODE -or -not $json) { throw 'the file looks damaged, or it is not a video' }
    $info = ($json -join "`n") | ConvertFrom-Json
    $video = $info.streams | Where-Object { $_.codec_type -eq 'video' -and -not $_.disposition.attached_pic } | Select-Object -First 1
    if (-not $video) { throw 'it has no video in it' }
    $sounds = @($info.streams | Where-Object { $_.codec_type -eq 'audio' })
    # Subtitles are not carried over, so English sound comes first, then the file's own choice.
    $audio = @($sounds | Where-Object { $_.tags.language -match '^en' }) + @($sounds | Where-Object { $_.disposition.default }) + $sounds | Select-Object -First 1
    [pscustomobject]@{
        Video = $video; Audio = $audio; Sounds = $sounds.Count; Seconds = [double]$info.format.duration
        Subtitles = @($info.streams | Where-Object { $_.codec_type -eq 'subtitle' }).Count
    }
}

function Invoke-Ffmpeg([string[]]$arguments) {
    & $script:ffmpeg -hide_banner -v error -stats -nostdin -y @arguments
    $LASTEXITCODE -eq 0
}

function Test-Output($file, $info) {
    if (-not (Test-Path -LiteralPath $file)) { return $false }
    try { $made = Get-Info $file } catch { return $false }
    $made.Video.codec_name -eq 'h264' -and (-not $info.Audio -or $made.Audio.codec_name -eq 'aac') -and
        [math]::Abs($made.Seconds - $info.Seconds) -le [math]::Max(2, $info.Seconds * 0.01)
}

# Compares the new picture with the original, every 5th frame. 100 means identical.
function Get-Score($made, $original, $index, $filter) {
    $work = Join-Path ([IO.Path]::GetTempPath()) ('matinee-' + [guid]::NewGuid())
    New-Item -ItemType Directory $work | Out-Null
    Push-Location -LiteralPath $work
    try {
        $same = 'format=yuv420p,settb=AVTB,setpts=PTS-STARTPTS'
        # MKV rounds frame times to the millisecond, so the new video runs 5 ms late here to be sure of meeting the same frame.
        $graph = "[0:v:0]$same+5000[a];[1:$index]$filter,$same[b];[a][b]libvmaf=log_fmt=json:log_path=score.json:n_subsample=5:n_threads=$([Environment]::ProcessorCount)"
        if (-not (Invoke-Ffmpeg @('-i', $made, '-i', $original, '-filter_complex', $graph, '-an', '-f', 'null', '-'))) { return $null }
        [double](Get-Content -Raw score.json | ConvertFrom-Json).pooled_metrics.vmaf.mean
    } finally { Pop-Location; Remove-Item -Recurse -Force -LiteralPath $work }
}

# Compresses five short pieces to estimate the finished size as a share of the original. Takes seconds instead of a full attempt.
function Get-Share($file, $info, $sound) {
    if ($info.Seconds -lt 90) { return 0 }
    $piece = [IO.Path]::GetTempFileName(); $bytes = 0
    try {
        foreach ($at in 0.1, 0.3, 0.5, 0.7, 0.9) {
            $start = ($info.Seconds * $at).ToString('0.0', [Globalization.CultureInfo]::InvariantCulture)
            if (-not (Invoke-Ffmpeg (@('-ss', $start, '-t', '8', '-i', $file, '-map', "0:$($info.Video.index)") + $sound + @('-c:v', 'libx264', '-preset', 'medium', '-crf', $Qualities[0], '-sn', '-dn', '-map_chapters', '-1', '-f', 'mp4', $piece)))) { return 0 }
            $bytes += (Get-Item -LiteralPath $piece).Length
        }
    } finally { Remove-Item -LiteralPath $piece }
    $bytes / 40 * $info.Seconds / (Get-Item -LiteralPath $file).Length
}

function Convert-One($file, $target) {
    $info = Get-Info $file
    if (-not ($info.Seconds -gt 0)) { throw 'its length could not be read, so it may be damaged' }
    $v = $info.Video; $a = $info.Audio; $notes = @()
    $before = (Get-Item -LiteralPath $file).Length
    $interlaced = $v.field_order -and $v.field_order -notin 'progressive', 'unknown'
    $tooBig = $v.width -gt $maxWidth -or $v.height -gt $maxHeight
    $copyable = $v.codec_name -eq 'h264' -and $v.pix_fmt -in 'yuv420p', 'yuvj420p' -and $v.profile -in 'Constrained Baseline', 'Baseline', 'Main', 'High' -and -not $interlaced -and -not $tooBig
    $shrink = -not $copyable

    $sound = @('-an')
    if ($a) {
        $sound = @('-map', "0:$($a.index)")
        if ($a.codec_name -eq 'aac' -and $a.channels -le 6) { $sound += '-c:a', 'copy' }
        elseif ($a.channels -gt 2) { $sound += '-c:a', 'aac', '-ac', '6', '-b:a', '384k' }
        else { $sound += '-c:a', 'aac', '-b:a', '192k' }
    }
    if ($info.Sounds -gt 1) { $notes += "kept 1 of $($info.Sounds) soundtracks" + $(if ($a.tags.language) { " ($($a.tags.language))" }) }
    if ($tooBig) { $notes += "made smaller, from $($v.width)x$($v.height)" }
    if ($info.Subtitles) { $notes += 'subtitles left out' }
    if ($v.color_transfer -in 'smpte2084', 'arib-std-b67') { $notes += 'this was HDR, so colours may look pale' }

    $in = @('-fflags', '+genpts', '-i', $file, '-map', "0:$($v.index)") + $sound
    $out = @('-sn', '-dn', '-map_chapters', '-1', '-movflags', '+faststart', '-f', 'mp4')
    $copied = "$target.copy.part"; $small = "$target.small.part"
    try {
        $how = $null; $keep = $null
        if ($copyable) {
            Say '  Moving it into an MP4 (no quality lost)'
            if ((Invoke-Ffmpeg ($in + @('-c:v', 'copy') + $out + $copied)) -and (Test-Output $copied $info)) { $keep = $copied; $how = 'copied, no quality lost' }
            if (-not $keep) { $shrink = $true }
            else {
                Say '  Testing short pieces to see if it can be made smaller'
                $share = Get-Share $file $info $sound
                if ($share -le $Worthwhile) { $shrink = $true }
            }
        }
        if ($shrink) {
            $filters = @()
            if ($interlaced) { $filters += 'bwdif=mode=send_frame' }
            if ($tooBig) { $filters += "scale=w='min($maxWidth,iw)':h='min($maxHeight,ih)':force_original_aspect_ratio=decrease:force_divisible_by=2" }
            else { $filters += 'crop=trunc(iw/2)*2:trunc(ih/2)*2:0:0' }
            $filter = $filters -join ','
            foreach ($crf in $Qualities) {
                Say $(if ($crf -eq $Qualities[0]) { '  Compressing (this is the slow part)' } else { '  Trying again at a higher quality' })
                if (-not (Invoke-Ffmpeg ($in + @('-vf', "$filter,format=yuv420p", '-c:v', 'libx264', '-preset', 'medium', '-crf', $crf, '-profile:v', 'high') + $out + $small)) -or -not (Test-Output $small $info)) {
                    if ($keep) { break }
                    throw 'it could not be converted'
                }
                # No room to shrink at this quality means none at a higher one.
                if ($keep -and (Get-Item -LiteralPath $small).Length -gt (Get-Item -LiteralPath $keep).Length * $Worthwhile) { break }
                Say '  Checking the picture against the original'
                $score = Get-Score $small $file $v.index $filter
                if ($null -ne $score -and $score -ge $Good) { $keep = $small; $how = 'picture score {0:N0} out of 100' -f $score; break }
                if ($crf -eq $Qualities[-1] -and -not $keep) {
                    $keep = $small
                    $how = if ($null -eq $score) { 'picture could not be scored, please check it' } else { 'picture score only {0:N0} out of 100, please check it' -f $score }
                }
            }
        }
        if ($keep -eq $copied) { $how += '; could not be made much smaller without it showing' }
        Move-Item -LiteralPath $keep -Destination $target
    } finally { foreach ($f in $copied, $small) { if (Test-Path -LiteralPath $f) { Remove-Item -LiteralPath $f } } }
    [pscustomobject]@{ Before = $before; After = (Get-Item -LiteralPath $target).Length; Note = (@($how) + $notes) -join '; ' }
}

try {
    $bin = Get-Tools
    $suffix = if ($env:OS -eq 'Windows_NT') { '.exe' } else { '' }
    $ffmpeg = Join-Path $bin "ffmpeg$suffix"; $ffprobe = Join-Path $bin "ffprobe$suffix"

    if (-not $Paths) {
        Add-Type -AssemblyName System.Windows.Forms
        $pick = New-Object System.Windows.Forms.FolderBrowserDialog
        $pick.Description = 'Choose the folder with your episodes or films'
        $front = New-Object System.Windows.Forms.Form -Property @{ TopMost = $true }
        if ($pick.ShowDialog($front) -ne 'OK') { Say 'No folder chosen.'; exit 0 }
        $Paths = @($pick.SelectedPath)
    }

    if (-not $Quiet -and -not $Smaller) {
        Say "`nWhat picture size do you want?" White
        Say "  1 = Keep it the same (up to 1080p)`n  2 = 720p: smaller files, slightly less sharp"
        do { $answer = (Read-Host 'Type 1 or 2, then press Enter').Trim() } until ($answer -in '1', '2')
        $Smaller = $answer -eq '2'
    }
    if ($Smaller) { $maxWidth = 1280; $maxHeight = 720 } else { $maxWidth = 1920; $maxHeight = 1080 }
    $OutName = $OutNames[[int][bool]$Smaller]

    $jobs = @(); $missing = 0
    foreach ($path in $Paths) {
        if (-not (Test-Path -LiteralPath $path)) { $missing++; Say "Could not find $path. If its name has an & in it, open Matinee Uploader without dropping anything and choose the folder instead." Yellow; continue }
        $item = Get-Item -LiteralPath $path
        $root = if ($item.PSIsContainer) { $item.FullName.TrimEnd('\', '/') } else { $item.DirectoryName.TrimEnd('\', '/') }
        $found = if ($item.PSIsContainer) { Get-ChildItem -LiteralPath $item.FullName -Recurse -File | Where-Object { -not ($_.DirectoryName -split '[\\/]' | Where-Object { $OutNames -contains $_ }) } } else { $item }
        foreach ($f in @($found | Where-Object { $Videos -contains $_.Extension } | Sort-Object FullName)) {
            $folder = Join-Path $root $OutName
            $inside = $f.DirectoryName.Substring([math]::Min($root.Length, $f.DirectoryName.Length)).TrimStart('\', '/')
            if ($inside) { $folder = Join-Path $folder $inside }
            $target = Join-Path $folder ($f.BaseName + '.mp4')
            if ($jobs | Where-Object { $_.Target -eq $target }) { $target = Join-Path $folder ($f.BaseName + ' (' + $f.Extension.TrimStart('.') + ').mp4') }
            $jobs += [pscustomobject]@{ File = $f; Target = $target; Folder = $folder; Open = Join-Path $root $OutName }
        }
    }
    if (-not $jobs) { Say 'No videos found there.' Yellow; exit 1 }

    if ($env:OS -eq 'Windows_NT') {
        # Stay out of the way of other programs, and do not let the laptop go to sleep halfway.
        (Get-Process -Id $PID).PriorityClass = 'BelowNormal'
        Add-Type -Namespace Matinee -Name Power -MemberDefinition '[DllImport("kernel32.dll")] public static extern uint SetThreadExecutionState(uint flags);'
        [void][Matinee.Power]::SetThreadExecutionState([uint32]2147483649)
    }

    $n = 0; $failed = 0; $before = 0; $after = 0; $lines = @()
    foreach ($job in $jobs) {
        $n++
        Say "`n[$n of $($jobs.Count)] $($job.File.Name)" White
        if (Test-Path -LiteralPath $job.Target) { Say '  Already done. Delete the finished copy if you want it made again.'; $lines += , @("$($job.File.Name): already done", 'Gray'); continue }
        try {
            New-Item -ItemType Directory -Force $job.Folder | Out-Null
            $r = Convert-One $job.File.FullName $job.Target
            $before += $r.Before; $after += $r.After
            $lines += , @("$($job.File.Name): $(Size $r.Before) -> $(Size $r.After) ($($r.Note))", 'Green')
        } catch { $failed++; $lines += , @("$($job.File.Name): NOT DONE, $($_.Exception.Message)", 'Red') }
        Say "  $($lines[-1][0])" $lines[-1][1]
    }

    Say "`nFinished. Your originals are untouched." White
    foreach ($l in $lines) { Say "  $($l[0])" $l[1] }
    if ($before) { Say "Total: $(Size $before) -> $(Size $after)" White }
    $open = $jobs[0].Open
    if (Test-Path -LiteralPath $open) {
        Say "The finished videos are in: $open`nAdd them on your Matinee website." Cyan
        if (-not $Quiet) { Invoke-Item -LiteralPath $open }
    }
    exit [int]($failed + $missing -gt 0)
} catch { Say "`n$($_.Exception.Message)" Red; exit 1 }
