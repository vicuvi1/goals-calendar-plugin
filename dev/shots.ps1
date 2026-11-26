param([string[]]$Only)
$t = Split-Path -Parent $MyInvocation.MyCommand.Path
$s = "$t\shots"
node "$t\harness.js" "C:\Users\victo\goals-calendar-plugin\index.html" "C:\Users\victo\src-ref\sp\src" $s
$u = "file:///" + ($s -replace '\\', '/')
$c = "C:\Program Files\Google\Chrome\Application\chrome.exe"
$all = @(
  @("today-light", "preview-light.html?tab=today", "1280,1000"),
  @("today-dark", "preview-dark.html?tab=today", "1280,1000"),
  @("goals-dark", "preview-dark.html?tab=goals", "1280,640"),
  @("goals-light", "preview-light.html?tab=goals", "1280,640"),
  @("cal-light", "preview-light.html?tab=calendar", "1280,900"),
  @("cal-dark", "preview-dark.html?tab=calendar", "1280,900"),
  @("detail-dark", "preview-dark.html?tab=goals&goal=es", "1280,1150"),
  @("detail-light", "preview-light.html?tab=goals&goal=es", "1280,1150"),
  @("year-dark", "preview-dark.html?tab=year", "1280,1250"),
  @("guide-dark", "preview-dark.html?tab=guide", "1280,1500"),
  @("review-light", "preview-light.html?tab=review", "1280,760"),
  @("newgoal-dark", "preview-dark.html?tab=goals&act=new-goal", "1280,860"),
  @("phone-today", "preview-dark.html?tab=today", "520,900"),
  @("phone-cal", "preview-light.html?tab=calendar", "520,900")
)
foreach ($x in $all) {
  if ($Only -and ($Only -notcontains $x[0])) { continue }
  Start-Process $c -ArgumentList "--headless=new", "--disable-gpu", "--hide-scrollbars", "--user-data-dir=$s\prof", "--window-size=$($x[2])", "--virtual-time-budget=4000", "--screenshot=$s\$($x[0]).png", "$u/$($x[1])" -Wait
}
Get-ChildItem $s -Filter *.png | Select-Object Name, Length
