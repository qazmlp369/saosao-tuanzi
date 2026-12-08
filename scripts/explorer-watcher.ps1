param(
    [int]$AppPid = 0,
    [string]$InitialTarget = "shell:MyComputerFolder",
    [int]$PollMs = 65,
    [switch]$NoLaunch
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'SilentlyContinue'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
[Console]::InputEncoding = [System.Text.Encoding]::UTF8

$win32Code = @"
using System;
using System.Collections.Concurrent;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;

public static class ExplorerWin32
{
    [StructLayout(LayoutKind.Sequential)]
    public struct RECT
    {
        public int Left;
        public int Top;
        public int Right;
        public int Bottom;
    }

    public delegate bool EnumWindowsProc(IntPtr hWnd, IntPtr lParam);

    [DllImport("user32.dll")]
    public static extern bool EnumWindows(EnumWindowsProc lpEnumFunc, IntPtr lParam);

    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    public static extern int GetClassName(IntPtr hWnd, StringBuilder lpClassName, int nMaxCount);

    [DllImport("user32.dll")]
    public static extern bool IsWindow(IntPtr hWnd);

    [DllImport("user32.dll")]
    public static extern bool IsWindowVisible(IntPtr hWnd);

    [DllImport("user32.dll")]
    public static extern bool IsIconic(IntPtr hWnd);

    [DllImport("user32.dll")]
    public static extern IntPtr GetForegroundWindow();

    [DllImport("user32.dll")]
    public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint lpdwProcessId);

    [DllImport("user32.dll")]
    public static extern bool GetWindowRect(IntPtr hWnd, out RECT lpRect);

    [DllImport("dwmapi.dll")]
    public static extern int DwmGetWindowAttribute(IntPtr hwnd, int dwAttribute, out RECT pvAttribute, int cbAttribute);

    [DllImport("user32.dll")]
    public static extern bool SetForegroundWindow(IntPtr hWnd);

    [DllImport("user32.dll")]
    public static extern bool BringWindowToTop(IntPtr hWnd);

    [DllImport("user32.dll")]
    public static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);

    [DllImport("user32.dll")]
    public static extern uint GetCurrentThreadId();

    [DllImport("user32.dll")]
    public static extern bool AttachThreadInput(uint idAttach, uint idAttachTo, bool fAttach);

    public static void BringToFrontSafe(IntPtr hWnd)
    {
        if (hWnd == IntPtr.Zero || !IsWindow(hWnd)) return;
        if (IsIconic(hWnd)) ShowWindow(hWnd, 9);
        IntPtr fg = GetForegroundWindow();
        uint fgThread = 0;
        if (fg != IntPtr.Zero)
        {
            uint dummy;
            fgThread = GetWindowThreadProcessId(fg, out dummy);
        }
        uint curThread = GetCurrentThreadId();
        uint dummy2;
        uint targetThread = GetWindowThreadProcessId(hWnd, out dummy2);
        bool attachedFg = false;
        bool attachedTarget = false;
        try
        {
            if (fgThread != 0 && fgThread != curThread)
                attachedFg = AttachThreadInput(curThread, fgThread, true);
            if (targetThread != 0 && targetThread != curThread)
                attachedTarget = AttachThreadInput(curThread, targetThread, true);
            BringWindowToTop(hWnd);
            SetForegroundWindow(hWnd);
        }
        catch { }
        finally
        {
            if (attachedTarget) AttachThreadInput(curThread, targetThread, false);
            if (attachedFg) AttachThreadInput(curThread, fgThread, false);
        }
    }

    private static readonly ConcurrentQueue<string> CmdQueue = new ConcurrentQueue<string>();
    private static volatile bool StdinClosed = false;

    public static void StartStdinReader()
    {
        var t = new Thread(() =>
        {
            try
            {
                string line;
                while ((line = Console.In.ReadLine()) != null)
                {
                    CmdQueue.Enqueue(line);
                }
            }
            catch { }
            finally
            {
                StdinClosed = true;
            }
        });
        t.IsBackground = true;
        t.Start();
    }

    public static string TryDequeueCommand()
    {
        string cmd;
        if (CmdQueue.TryDequeue(out cmd)) return cmd;
        return null;
    }

    public static bool IsStdinClosed()
    {
        return StdinClosed && CmdQueue.IsEmpty;
    }

    public static List<IntPtr> ListExplorerWindows()
    {
        var list = new List<IntPtr>();
        var sb = new StringBuilder(64);
        EnumWindows((hWnd, lParam) =>
        {
            if (!IsWindowVisible(hWnd)) return true;
            sb.Clear();
            GetClassName(hWnd, sb, sb.Capacity);
            if (sb.ToString() == "CabinetWClass")
            {
                list.Add(hWnd);
            }
            return true;
        }, IntPtr.Zero);
        return list;
    }

    public static int[] GetVisibleRect(IntPtr hWnd)
    {
        RECT rect;
        int hr = DwmGetWindowAttribute(hWnd, 9, out rect, Marshal.SizeOf(typeof(RECT)));
        if (hr != 0 || (rect.Right - rect.Left) <= 80 || (rect.Bottom - rect.Top) <= 80)
        {
            if (!GetWindowRect(hWnd, out rect))
            {
                return null;
            }
        }
        if ((rect.Right - rect.Left) <= 80 || (rect.Bottom - rect.Top) <= 80)
        {
            return null;
        }
        return new int[] { rect.Left, rect.Top, rect.Right, rect.Bottom };
    }

    public static uint GetProcessIdForWindow(IntPtr hWnd)
    {
        uint pid = 0;
        GetWindowThreadProcessId(hWnd, out pid);
        return pid;
    }
}
"@

Add-Type -TypeDefinition $win32Code

function Emit-Json($obj) {
    $line = ConvertTo-Json -InputObject $obj -Compress
    [Console]::Out.WriteLine($line)
    [Console]::Out.Flush()
}

function Get-ShellHwndSet() {
    $set = @{}
    try {
        $shell = New-Object -ComObject Shell.Application
        foreach ($win in @($shell.Windows())) {
            try {
                $h = [int64]$win.HWND
                if ($h -gt 0) { $set[$h] = $true }
            } catch {}
        }
    } catch {}
    return $set
}

function Navigate-ExplorerWindow([IntPtr]$hwnd, [string]$targetPath) {
    if ([string]::IsNullOrWhiteSpace($targetPath)) { return $false }
    $targetVal = $hwnd.ToInt64()
    for ($attempt = 0; $attempt -lt 6; $attempt++) {
        try {
            $shell = New-Object -ComObject Shell.Application
            $wins = @($shell.Windows())
            # 倒序遍历：Windows 11 多标签页模式下，同一 HWND 的最新激活标签页排在后面
            for ($i = $wins.Count - 1; $i -ge 0; $i--) {
                $win = $wins[$i]
                try {
                    if ([int64]$win.HWND -eq $targetVal) {
                        $win.Navigate2($targetPath)
                        return $true
                    }
                } catch {}
            }
        } catch {}
        Start-Sleep -Milliseconds 200
    }
    return $false
}

# 1. 快照启动前已存在的资源管理器句柄
$beforeShell = Get-ShellHwndSet
$beforeWin32 = @{}
foreach ($h in [ExplorerWin32]::ListExplorerWindows()) {
    $beforeWin32[$h.ToInt64()] = $true
}

# 2. 若未由前台主进程预先拉起，则由此处唤起资源管理器
if (-not $NoLaunch) {
    Start-Process -FilePath "explorer.exe" -ArgumentList $InitialTarget
}

# 3. 最多等待 5 秒锁定新打开的顶层资源管理器窗口句柄
$targetHwnd = [IntPtr]::Zero
$deadline = [DateTime]::UtcNow.AddMilliseconds(5000)

while ([DateTime]::UtcNow -lt $deadline) {
    $nowShell = Get-ShellHwndSet
    foreach ($k in $nowShell.Keys) {
        if (-not $beforeShell.ContainsKey($k)) {
            $candidate = [IntPtr]$k
            if ([ExplorerWin32]::IsWindow($candidate) -and $null -ne [ExplorerWin32]::GetVisibleRect($candidate)) {
                $targetHwnd = $candidate
                break
            }
        }
    }
    if ($targetHwnd -ne [IntPtr]::Zero) { break }

    $current = [ExplorerWin32]::ListExplorerWindows()
    foreach ($h in $current) {
        if (-not $beforeWin32.ContainsKey($h.ToInt64()) -and $null -ne [ExplorerWin32]::GetVisibleRect($h)) {
            $targetHwnd = $h
            break
        }
    }
    if ($targetHwnd -ne [IntPtr]::Zero) { break }

    if ([DateTime]::UtcNow -gt $deadline.AddMilliseconds(-3400)) {
        $fg = [ExplorerWin32]::GetForegroundWindow()
        if ($current.Contains($fg) -and $null -ne [ExplorerWin32]::GetVisibleRect($fg)) {
            $targetHwnd = $fg
            break
        }
    }
    Start-Sleep -Milliseconds 90
}

if ($targetHwnd -eq [IntPtr]::Zero) {
    $fallback = [ExplorerWin32]::ListExplorerWindows()
    if ($fallback.Count -gt 0) {
        $targetHwnd = $fallback[0]
    }
}

if ($targetHwnd -eq [IntPtr]::Zero) {
    Emit-Json @{ type = "error"; message = "未能锁定 Windows 文件资源管理器窗口" }
    exit 0
}

[ExplorerWin32]::BringToFrontSafe($targetHwnd)
Start-Sleep -Milliseconds 120
Emit-Json @{ type = "attached"; hwnd = $targetHwnd.ToInt64() }

# 4. 启动真正非阻塞后台线程读取 stdin 控制指令
[ExplorerWin32]::StartStdinReader()
$lastSignature = ""

while ($true) {
    $cmdLine = [ExplorerWin32]::TryDequeueCommand()
    while ($null -ne $cmdLine) {
        $trimmed = $cmdLine.Trim()
        if ($trimmed -eq "STOP") {
            exit 0
        } elseif ($trimmed -eq "FOCUS") {
            [ExplorerWin32]::BringToFrontSafe($targetHwnd)
        } elseif ($trimmed.StartsWith("NAV ")) {
            $navPath = $trimmed.Substring(4).Trim()
            $ok = Navigate-ExplorerWindow $targetHwnd $navPath
            Emit-Json @{ type = "navigated"; path = $navPath; ok = $ok }
        }
        $cmdLine = [ExplorerWin32]::TryDequeueCommand()
    }

    if ([ExplorerWin32]::IsStdinClosed()) {
        break
    }

    if (-not [ExplorerWin32]::IsWindow($targetHwnd)) {
        Emit-Json @{ type = "closed" }
        break
    }

    $isMinimized = [ExplorerWin32]::IsIconic($targetHwnd)
    $isVisible = [ExplorerWin32]::IsWindowVisible($targetHwnd)

    $fg = [ExplorerWin32]::GetForegroundWindow()
    # 仅当目标资源管理器自身位于前台时才显示悬浮桌宠；用户切回「扫扫团子」主窗口或其他软件时立即隐藏让路，绝不遮挡主窗口！
    $isForeground = ($fg -eq $targetHwnd)

    $r = $null
    if (-not $isMinimized -and $isVisible) {
        $r = [ExplorerWin32]::GetVisibleRect($targetHwnd)
    }

    $hasRect = ($null -ne $r -and $r.Length -eq 4)
    $payload = @{
        type = "bounds"
        hwnd = $targetHwnd.ToInt64()
        minimized = $isMinimized
        visible = ($isVisible -and (-not $isMinimized) -and $hasRect)
        isForeground = $isForeground
        left = if ($hasRect) { $r[0] } else { 0 }
        top = if ($hasRect) { $r[1] } else { 0 }
        right = if ($hasRect) { $r[2] } else { 0 }
        bottom = if ($hasRect) { $r[3] } else { 0 }
    }

    $sig = "$($payload.visible)|$($payload.minimized)|$($payload.isForeground)|$($payload.left)|$($payload.top)|$($payload.right)|$($payload.bottom)"
    if ($sig -ne $lastSignature) {
        $lastSignature = $sig
        Emit-Json $payload
    }

    Start-Sleep -Milliseconds $PollMs
}
