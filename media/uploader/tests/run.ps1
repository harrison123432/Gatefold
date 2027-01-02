# Makes awkward videos, converts them, and checks the results, including with the library's own file check.
# Needs Node 24. Uses the FFmpeg that Matinee Uploader downloads, or the folder in MATINEE_FFMPEG.
param([string]$Shell = 'powershell.exe', [string]$Work = (Join-Path ([IO.Path]::GetTempPath()) "matinee test $PID"))
$ErrorActionPreference = 'Stop'
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$convert = Join-Path (Split-Path -Parent $here) 'convert.ps1'
$bin = if ($env:MATINEE_FFMPEG) { $env:MATINEE_FFMPEG } else { Join-Path $env:LOCALAPPDATA 'Matinee Uploader\ffmpeg-8.0-essentials_build\bin' }
$show = Join-Path $Work "It's a [Show] 100%"
$season = Join-Path $show 'Season 2'
New-Item -ItemType Directory -Force $season | Out-Null
$bad = 0
function Check($what, $ok) { if ($ok) { Write-Host "ok   $what" } else { Write-Host "FAIL $what"; $script:bad++ } }
$ff = Join-Path $bin 'ffmpeg'  # called directly: a PowerShell function would split options like -c:v
$quiet = '-v', 'error', '-nostdin', '-y'
function Probe($f) { & (Join-Path $bin 'ffprobe') -v error -of json -show_streams -show_format $f | Out-String | ConvertFrom-Json }
function Packets($f, $s) { & (Join-Path $bin 'ffmpeg') -v error -i $f -map $s -c copy -f md5 - }
function Run { & $Shell -NoProfile -ExecutionPolicy Bypass -File $convert -Quiet @args | Tee-Object -Variable said | Out-Host; $script:code = $LASTEXITCODE; $script:said = $said -join "`n" }

# The first run only fetches FFmpeg: a text file holds no videos.
Set-Content -LiteralPath (Join-Path $Work 'notes.txt') 'x'
Run (Join-Path $Work 'notes.txt'); Check 'says when there are no videos' ($code -eq 1)

$srt = Join-Path $Work 's.srt'; Set-Content -LiteralPath $srt "1`n00:00:00,000 --> 00:00:02,000`nHello"
$pic = 'testsrc2=s={0}:r=24:d={1}'; $tone = 'sine=440:d={0}'
# Already the right kind inside an MKV, and small: should only be moved across.
& $ff @quiet -f lavfi -i ($pic -f '854x480', 12) -f lavfi -i ($tone -f 12) -c:v libx264 -b:v 900k -pix_fmt yuv420p -c:a aac (Join-Path $show 'Show S01E01.mkv')
# The newer 10-bit kind, with Japanese and English surround sound, subtitles and an accent in the name.
$cafe = 'Caf' + [char]0xE9 + ' S01E02'
& $ff @quiet -f lavfi -i ($pic -f '1920x1080', 8) -f lavfi -i ($tone -f 8) -i $srt -map 0 -map 1 -map 1 -map 2 -c:v libx265 -x265-params log-level=error -pix_fmt yuv420p10le -c:a ac3 -ac 6 -c:s srt -metadata:s:a:0 language=jpn -metadata:s:a:1 language=eng -disposition:a:0 default (Join-Path $show "$cafe.mkv")
# Far bigger than it needs to be.
& $ff @quiet -f lavfi -i ($pic -f '1280x720', 8) -f lavfi -i ($tone -f 8) -c:v libx264 -qp 4 -pix_fmt yuv420p -c:a aac (Join-Path $season 'Show S02E01.mp4')
# 4K, an old AVI with an odd shape, and an interlaced recording.
& $ff @quiet -f lavfi -i ($pic -f '3840x2160', 3) -c:v libx264 -preset ultrafast -pix_fmt yuv420p (Join-Path $season 'Big S02E02.mkv')
& $ff @quiet -f lavfi -i ($pic -f '640x362', 6) -f lavfi -i ($tone -f 6) -c:v mpeg4 -q:v 4 -c:a libmp3lame (Join-Path $season 'Old S02E03.avi')
& $ff @quiet -f lavfi -i ($pic -f '720x576', 6) -f lavfi -i ($tone -f 6) -vf 'tinterlace=interleave_top,setfield=tff' -c:v mpeg2video -flags +ildct+ilme -b:v 6M -c:a mp2 (Join-Path $season 'Tape S02E04.mpg')
# Long enough to be tested in pieces. Neither has a high bitrate, but only the first has room to shrink.
& $ff @quiet -f lavfi -i ($pic -f '320x180', 100) -c:v libx264 -crf 8 -pix_fmt yuv420p (Join-Path $season 'Long S02E07.mkv')
& $ff @quiet -f lavfi -i ($pic -f '320x180', 100) -c:v libx264 -crf 32 -pix_fmt yuv420p (Join-Path $season 'Tight S02E08.mkv')
if ((Get-ChildItem -LiteralPath $show -Recurse -File).Count -ne 8) { throw 'could not make the test videos' }
# Broken, and two files that would end up with one name.
[IO.File]::WriteAllBytes((Join-Path $season 'Broken S02E05.mkv'), [byte[]](1..200))
Copy-Item -LiteralPath (Join-Path $show 'Show S01E01.mkv') -Destination (Join-Path $season 'Same S02E06.mkv')
Copy-Item -LiteralPath (Join-Path $season 'Old S02E03.avi') -Destination (Join-Path $season 'Same S02E06.avi')
$hashes = { Get-ChildItem -LiteralPath $show -Recurse -File | Where-Object FullName -notmatch 'Ready to upload' | Sort-Object FullName | ForEach-Object { (Get-FileHash -LiteralPath $_.FullName).Hash } }
$originals = (& $hashes) -join ','

Run $show
$out = Join-Path $show 'Ready to upload'; $two = Join-Path $out 'Season 2'
Check 'reports the broken file' ($code -eq 1 -and -not (Test-Path -LiteralPath (Join-Path $two 'Broken S02E05.mp4')))
Check 'scores every picture as a good match' ($said -match 'picture score' -and $said -notmatch 'please check')
Check 'leaves the originals alone' (((& $hashes) -join ',') -eq $originals)
Check 'leaves nothing half-finished' (-not (Get-ChildItem -LiteralPath $out -Recurse -Filter '*.part'))
$made = @(Get-ChildItem -LiteralPath $out -Recurse -File)
Check "makes 10 videos (made $($made.Count))" ($made.Count -eq 10)
$a = Join-Path $show 'Show S01E01.mkv'; $b = Join-Path $out 'Show S01E01.mp4'
Check 'moves the sound across unchanged' ((Packets $a '0:a') -eq (Packets $b '0:a'))
$frames = { & (Join-Path $bin 'ffmpeg') -v error -i $args[0] -map 0:v -f md5 - }
Check 'moves the picture across unchanged' ((& $frames $a) -eq (& $frames $b))
$p = Probe (Join-Path $out "$cafe.mp4")
Check 'keeps 1080p and the English surround sound' ($p.streams[0].height -eq 1080 -and $p.streams[1].channels -eq 6 -and $p.streams[1].tags.language -eq 'eng' -and $p.streams.Count -eq 2)
$big = (Get-Item -LiteralPath (Join-Path $season 'Show S02E01.mp4')).Length; $small = (Get-Item -LiteralPath (Join-Path $two 'Show S02E01.mp4')).Length
Check "shrinks the oversized one ($big to $small)" ($small -lt $big * 0.85)
$sizes = foreach ($n in 'Long S02E07', 'Tight S02E08') { (Get-Item -LiteralPath (Join-Path $season "$n.mkv")).Length; (Get-Item -LiteralPath (Join-Path $two "$n.mp4")).Length }
Check "shrinks an ordinary file that has room ($($sizes[0]) to $($sizes[1]))" ($sizes[1] -lt $sizes[0] * 0.85)
Check 'only copies one that has no room' ($said -match 'Tight S02E08.mkv: .*copied, no quality lost; could not')
Check 'brings 4K down to 1080p' ((Probe (Join-Path $two 'Big S02E02.mp4')).streams[0].height -eq 1080)
Check 'takes the lines out of the recording' ((Probe (Join-Path $two 'Tape S02E04.mp4')).streams[0].field_order -in $null, 'progressive')
& node (Join-Path $here 'accepted.ts') @($made.FullName) | Out-Host
Check 'the library accepts all of them' ($LASTEXITCODE -eq 0)
$times = ($made | ForEach-Object { $_.LastWriteTimeUtc.Ticks }) -join ','
Remove-Item -LiteralPath (Join-Path $season 'Broken S02E05.mkv')
Run $show
Check 'a second run skips finished ones and does not convert its own output' ($code -eq 0 -and ((Get-ChildItem -LiteralPath $out -Recurse -File | ForEach-Object { $_.LastWriteTimeUtc.Ticks }) -join ',') -eq $times)
Run -Smaller $show
$small = Join-Path $show 'Ready to upload 720p'
$p = Probe (Join-Path $small "$cafe.mp4")
Check '720p makes a 1080p video 1280x720 and keeps its sound' ($p.streams[0].width -eq 1280 -and $p.streams[0].height -eq 720 -and $p.streams[1].channels -eq 6)
Check '720p leaves smaller videos the same size' ((Probe (Join-Path $small 'Show S01E01.mp4')).streams[0].height -eq 480)
Check '720p goes in its own folder and ignores finished videos' (@(Get-ChildItem -LiteralPath $small -Recurse -File).Count -eq 10 -and @(Get-ChildItem -LiteralPath $out -Recurse -File).Count -eq 10)
Check '720p pictures score well' ($said -notmatch 'please check')
& node (Join-Path $here 'accepted.ts') @(Get-ChildItem -LiteralPath $small -Recurse -File | ForEach-Object FullName) | Out-Host
Check 'the library accepts the 720p ones' ($LASTEXITCODE -eq 0)
Remove-Item -Recurse -Force -LiteralPath $Work
exit $bad
