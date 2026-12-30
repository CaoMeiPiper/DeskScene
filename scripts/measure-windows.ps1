# Read-only Windows resource sampler for one running DeskScene instance.
# Include DeskScene and its WebView2 descendants. No network, disk writes, or elevated privileges.
# Examples: .\measure-windows.ps1 -Seconds 90
#           .\measure-windows.ps1 -Seconds 90 -Interval 1 -Samples | Export-Csv data.csv -NoTypeInformation
[CmdletBinding()]
param(
  [ValidateRange(5,3600)][int]$Seconds = 60,
  [ValidateRange(1,5)][int]$Interval = 2,
  [switch]$Samples
)
$ErrorActionPreference = 'Stop'
$instances = @(Get-Process -Name DeskScene -ErrorAction SilentlyContinue)
if ($instances.Count -ne 1) { throw 'Open a single DeskScene instance first.' }
$root = [int]$instances[0].Id
$cpus = [Environment]::ProcessorCount
$version = $instances[0].MainModule.FileVersionInfo.ProductVersion
$clock = [Diagnostics.Stopwatch]::StartNew()
$rows = @()
$prev = $null
$rootStart = $null
$accepted = 0.0
$used = 0.0
$missed = 0
function Get-DeskSceneCounters {
  $all = @(Get-CimInstance -ClassName Win32_PerfRawData_PerfProc_Process -Property Name,IDProcess,CreatingProcessID,ElapsedTime,WorkingSetPrivate,PrivateBytes,PercentProcessorTime,Timestamp_Sys100NS)
  $one = @($all | Where-Object { [int]$_.IDProcess -eq $root -and $_.Name -match '^DeskScene(#\d+)?$' })
  if ($one.Count -ne 1) { throw 'DeskScene exited or restarted. Start a fresh run.' }
  $members = @{}
  $members[$root] = $one[0]
  do {
    $count = $members.Count
    foreach ($p in $all) {
      $owner = [int]$p.CreatingProcessID
      if ($members.ContainsKey($owner) -and $p.Name -match '^msedgewebview2(#\d+)?$' -and
          $p.ElapsedTime -ge $members[$owner].ElapsedTime) {
        $members[[int]$p.IDProcess] = $p
      }
    }
  } while ($members.Count -ne $count)
  $keys = @()
  $cpu = $ram = $bytes = 0.0
  foreach ($item in $members.Values) {
    $keys += ('{0}/{1}' -f $item.IDProcess,$item.ElapsedTime)
    $cpu += [double]$item.PercentProcessorTime
    $ram += [double]$item.WorkingSetPrivate
    $bytes += [double]$item.PrivateBytes
  }
  [pscustomobject]@{
    Token = $one[0].ElapsedTime
    Signature = (($keys | Sort-Object) -join ' ')
    Cpu = $cpu
    Ticks = [long]$one[0].Timestamp_Sys100NS
    Processes = $members.Count
    PrivateMiB = $ram / 1MB
    CommitMiB = $bytes / 1MB
  }
}
function Get-DeskSceneMedian([double[]]$Values) {
  $ordered = @($Values | Sort-Object)
  $mid = [int][math]::Floor($ordered.Length / 2)
  if ($ordered.Length % 2) { return $ordered[$mid] }
  return ($ordered[$mid - 1] + $ordered[$mid]) / 2
}
for ($i=0; $i -le [math]::Ceiling($Seconds / $Interval); $i++) {
  $wait = [math]::Min($Seconds, $i * $Interval) * 1000 - $clock.ElapsedMilliseconds
  if ($wait -gt 0) { Start-Sleep -Milliseconds $wait }
  $q = Get-DeskSceneCounters
  if ($null -eq $prev) { $rootStart = $q.Token; $start = $q.Ticks }
  if ($q.Token -ne $rootStart) { throw 'DeskScene restarted during the measurement.' }
  $percent = $null
  if ($null -ne $prev) {
    $duration = $q.Ticks - $prev.Ticks
    if ($q.Signature -eq $prev.Signature -and $duration -gt 0 -and $q.Cpu -ge $prev.Cpu) {
      $change = $q.Cpu - $prev.Cpu
      $accepted += $duration
      $used += $change
      $percent = [math]::Round(100 * $change / $duration / $cpus, 3)
    } else { $missed++ }
  }
  $row = [pscustomobject]@{
    Seconds = [math]::Round(($q.Ticks - $start) / 1e7, 3)
    Processes = $q.Processes
    CPUPercent = $percent
    PrivateMiB = [math]::Round($q.PrivateMiB, 2)
    CommitMiB = [math]::Round($q.CommitMiB, 2)
  }
  if ($Samples) { $row } else { $rows += $row }
  $prev = $q
}
if (!$Samples) {
  if (!$accepted) { throw 'No stable CPU interval. Try a longer run without switching scenes.' }
  [pscustomobject]@{
    Version = $version
    Processors = $cpus
    Samples = $rows.Count
    ExcludedIntervals = $missed
    ProcessesMin = ($rows | Measure-Object -Property Processes -Minimum).Minimum
    ProcessesMax = ($rows | Measure-Object -Property Processes -Maximum).Maximum
    MeasuredSeconds = [math]::Round($accepted / 1e7, 2)
    CPUPercentMean = [math]::Round(100 * $used / $accepted / $cpus, 3)
    CPUPercentPeak = ($rows | Measure-Object -Property CPUPercent -Maximum).Maximum
    PrivateMiBMedian = [math]::Round((Get-DeskSceneMedian $rows.PrivateMiB), 2)
    PrivateMiBMax = ($rows | Measure-Object -Property PrivateMiB -Maximum).Maximum
    CommitMiBMedian = [math]::Round((Get-DeskSceneMedian $rows.CommitMiB), 2)
  }
}
