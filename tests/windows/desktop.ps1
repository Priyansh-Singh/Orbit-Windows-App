# A small helper for smoke.mjs: real mouse clicks, real key presses, window state and screenshots.
# Reads one JSON command per line on stdin and answers with one JSON line on stdout.
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
Add-Type -AssemblyName System.Windows.Forms
Add-Type -TypeDefinition @'
using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using System.Text;

public static class Desk {
  public delegate bool EnumProc(IntPtr h, IntPtr l);
  [StructLayout(LayoutKind.Sequential)] public struct RECT { public int L, T, R, B; }
  [StructLayout(LayoutKind.Sequential)] public struct POINT { public int X, Y; }
  [DllImport("user32.dll")] static extern bool EnumWindows(EnumProc p, IntPtr l);
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] static extern bool IsIconic(IntPtr h);
  [DllImport("user32.dll")] static extern bool IsZoomed(IntPtr h);
  [DllImport("user32.dll")] static extern bool GetClientRect(IntPtr h, out RECT r);
  [DllImport("user32.dll")] static extern bool ClientToScreen(IntPtr h, ref POINT p);
  [DllImport("user32.dll")] static extern bool SetProcessDPIAware();
  [DllImport("user32.dll")] static extern bool SetCursorPos(int x, int y);
  [DllImport("user32.dll")] static extern void mouse_event(uint f, uint x, uint y, uint d, UIntPtr e);
  [DllImport("user32.dll")] static extern void keybd_event(byte k, byte s, uint f, UIntPtr e);
  [DllImport("user32.dll")] static extern bool ShowWindow(IntPtr h, int c);
  [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr h);
  [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] static extern bool SetWindowPos(IntPtr h, IntPtr a, int x, int y, int w, int t, uint f);
  static Desk() { SetProcessDPIAware(); }

  public static List<Dictionary<string, object>> Windows(uint pid) {
    var list = new List<Dictionary<string, object>>();
    IntPtr front = GetForegroundWindow();
    EnumWindows((h, l) => {
      uint p; GetWindowThreadProcessId(h, out p);
      if (p != pid) return true;
      var s = new StringBuilder(256); GetWindowText(h, s, 256);
      if (s.Length == 0) return true;
      RECT r; GetClientRect(h, out r);
      var o = new POINT(); ClientToScreen(h, ref o);
      list.Add(new Dictionary<string, object> {
        { "handle", h.ToInt64() }, { "title", s.ToString() }, { "visible", IsWindowVisible(h) }, { "minimized", IsIconic(h) },
        { "maximized", IsZoomed(h) }, { "front", h == front }, { "x", o.X }, { "y", o.Y }, { "w", r.R }, { "h", r.B } });
      return true;
    }, IntPtr.Zero);
    return list;
  }
  public static void Click(int x, int y) {
    SetCursorPos(x - 3, y); System.Threading.Thread.Sleep(60);
    SetCursorPos(x, y); System.Threading.Thread.Sleep(120);
    mouse_event(2, 0, 0, 0, UIntPtr.Zero); System.Threading.Thread.Sleep(60);
    mouse_event(4, 0, 0, 0, UIntPtr.Zero);
  }
  public static void Keys(byte[] keys) {
    foreach (var k in keys) { keybd_event(k, 0, 0, UIntPtr.Zero); System.Threading.Thread.Sleep(30); }
    for (int i = keys.Length - 1; i >= 0; i--) { keybd_event(keys[i], 0, 2, UIntPtr.Zero); System.Threading.Thread.Sleep(30); }
  }
  public static void Show(long h, int c) { ShowWindow(new IntPtr(h), c); SetForegroundWindow(new IntPtr(h)); }
  public static void Move(long h, int x, int y, int w, int t) { SetWindowPos(new IntPtr(h), IntPtr.Zero, x, y, w, t, 0x4); }
}
'@

while ($null -ne ($line = [Console]::In.ReadLine())) {
  try {
    $c = $line | ConvertFrom-Json
    $out = @{ ok = $true }
    switch ($c.cmd) {
      'pids' { $out.pids = @(Get-Process -Name $c.name -ErrorAction SilentlyContinue | Sort-Object StartTime | ForEach-Object { $_.Id }) }
      'windows' { $out.windows = @([Desk]::Windows([uint32]$c.pid)) }
      'screen' {
        $a = [System.Windows.Forms.Screen]::PrimaryScreen.WorkingArea
        $out.x = $a.X; $out.y = $a.Y; $out.w = $a.Width; $out.h = $a.Height
      }
      'click' { [Desk]::Click([int]$c.x, [int]$c.y) }
      'keys' { [Desk]::Keys([byte[]]$c.keys) }
      'show' { [Desk]::Show([long]$c.handle, [int]$c.how) }
      'move' { [Desk]::Move([long]$c.handle, [int]$c.x, [int]$c.y, [int]$c.w, [int]$c.h) }
      'shot' {
        $b = [System.Windows.Forms.Screen]::PrimaryScreen.Bounds
        $bmp = New-Object System.Drawing.Bitmap $b.Width, $b.Height
        $g = [System.Drawing.Graphics]::FromImage($bmp)
        $g.CopyFromScreen($b.Location, [System.Drawing.Point]::Empty, $b.Size)
        $jpeg = [System.Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() | Where-Object { $_.MimeType -eq 'image/jpeg' }
        $quality = New-Object System.Drawing.Imaging.EncoderParameters 1
        $quality.Param[0] = New-Object System.Drawing.Imaging.EncoderParameter ([System.Drawing.Imaging.Encoder]::Quality), ([long]70)
        $bmp.Save($c.path, $jpeg, $quality)
        $g.Dispose(); $bmp.Dispose()
      }
      default { throw "unknown command $($c.cmd)" }
    }
  } catch {
    $out = @{ ok = $false; error = "$_" }
  }
  [Console]::Out.WriteLine(($out | ConvertTo-Json -Compress -Depth 5))
  [Console]::Out.Flush()
}
