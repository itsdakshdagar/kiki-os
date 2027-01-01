// KIKI OS for Windows. Windows already contains the web engine, so this app is only the frame around it.
// What the app may do is decided in core.js and risk.js. This file only carries out small actions.
using System; using System.Collections.Generic; using System.Diagnostics; using System.Drawing; using System.Drawing.Imaging; using System.IO; using System.IO.Compression; using System.Linq; using System.Net; using System.Net.Sockets; using System.Reflection; using System.Runtime.InteropServices; using System.Text; using System.Text.RegularExpressions; using System.Threading; using System.Threading.Tasks; using System.Web.Script.Serialization; using System.Windows.Forms; using Microsoft.Web.WebView2.Core; using Microsoft.Win32;
[assembly: AssemblyTitle("KIKI OS")] [assembly: AssemblyProduct("KIKI OS")] [assembly: AssemblyVersion("1.0.0.0")] [assembly: AssemblyFileVersion("1.0.0.0")]

static class Program {
  public const string Name = "KIKI OS"; public static string Site = "__SITE__"; public static readonly string Home = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "KIKI OS"); static readonly string Installed = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Programs", "KIKI OS", "KIKI OS.exe"); const string Un = @"Software\Microsoft\Windows\CurrentVersion\Uninstall\KikiOS"; public const string Run = @"Software\Microsoft\Windows\CurrentVersion\Run";
  [DllImport("user32.dll")] static extern bool SetProcessDpiAwarenessContext(IntPtr v);
  public static byte[] Part(string name) { using (var s = Assembly.GetExecutingAssembly().GetManifestResourceStream(name)) { if (s == null) return null; using (var g = new DeflateStream(s, CompressionMode.Decompress)) using (var m = new MemoryStream()) { g.CopyTo(m); return m.ToArray(); } } }
  public static string Text(string name) { return Encoding.UTF8.GetString(Part(name)); }

  [STAThread] static void Main(string[] args) {
    SetProcessDpiAwarenessContext(new IntPtr(-4)); AppDomain.CurrentDomain.AssemblyResolve += (o, e) => e.Name.StartsWith("Microsoft.Web.WebView2.Core,") ? Assembly.Load(Part("core.dll")) : null; Application.EnableVisualStyles();
#if TEST
    Site = Environment.GetEnvironmentVariable("KIKI_APP_URL") ?? Site;
#else
    if (args.Contains("--uninstall")) { Remove(); return; } if (!string.Equals(Application.ExecutablePath, Installed, StringComparison.OrdinalIgnoreCase)) { Install(); return; }
#endif
    bool first; using (var one = new Mutex(true, "KikiOS.One", out first)) { var show = new EventWaitHandle(false, EventResetMode.AutoReset, "KikiOS.Show"); var quit = new EventWaitHandle(false, EventResetMode.AutoReset, "KikiOS.Quit"); if (!first) { show.Set(); return; } Start(show, quit, args.Contains("--quiet")); }
  }
  // Kept apart so that the web engine file is only looked for after it can be found.
  static void Start(EventWaitHandle show, EventWaitHandle quit, bool quiet) {
    var bin = Path.Combine(Home, "bin"); Directory.CreateDirectory(bin); var loader = Path.Combine(bin, "WebView2Loader.dll"); var fresh = Part("loader.dll"); if (!File.Exists(loader) || !File.ReadAllBytes(loader).SequenceEqual(fresh)) File.WriteAllBytes(loader, fresh); CoreWebView2Environment.SetLoaderDllFolderPath(bin);
    try { CoreWebView2Environment.GetAvailableBrowserVersionString(); } catch { if (MessageBox.Show("KIKI OS needs Microsoft's free WebView2 part, which this computer does not have yet. Open Microsoft's page to get it?", Name, MessageBoxButtons.OKCancel) == DialogResult.OK) Process.Start("https://developer.microsoft.com/microsoft-edge/webview2/consumer/"); return; }
    var app = new Shell(quiet); new Thread(() => { while (true) { show.WaitOne(); app.Post(() => app.Core("show", null)); } }) { IsBackground = true }.Start(); new Thread(() => { quit.WaitOne(); app.Post(app.Quit); }) { IsBackground = true }.Start(); Application.Run();
  }
  static dynamic Com(string id) { return Activator.CreateInstance(Type.GetTypeFromProgID(id)); }
  static string Link { get { return Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Programs), "KIKI OS.lnk"); } }
  static void EndOther() { EventWaitHandle q; if (EventWaitHandle.TryOpenExisting("KikiOS.Quit", out q)) { q.Set(); Thread.Sleep(1500); } }
  /// The download is the app: opening it once puts it in its place, with a Start menu entry and an uninstaller.
  static void Install() {
    try {
      EndOther(); Directory.CreateDirectory(Path.GetDirectoryName(Installed)); for (int i = 0; ; i++) { try { File.Copy(Application.ExecutablePath, Installed, true); break; } catch (IOException) { if (i > 8) throw; Thread.Sleep(500); } }
      dynamic l = Com("WScript.Shell").CreateShortcut(Link); l.TargetPath = Installed; l.Description = "Your personal assistant"; l.Save();
      using (var k = Registry.CurrentUser.CreateSubKey(Un)) { k.SetValue("DisplayName", Name); k.SetValue("DisplayVersion", "1.0.0"); k.SetValue("Publisher", Name); k.SetValue("DisplayIcon", Installed); k.SetValue("UninstallString", "\"" + Installed + "\" --uninstall"); k.SetValue("EstimatedSize", (int)(new FileInfo(Installed).Length / 1024), RegistryValueKind.DWord); k.SetValue("NoModify", 1); k.SetValue("NoRepair", 1); }
      Process.Start(Installed);
    } catch (Exception e) { MessageBox.Show("KIKI OS could not be installed. " + e.Message, Name); }
  }
  static void Remove() {
    if (MessageBox.Show("Remove KIKI OS from this computer? Your brain stays in your Google Drive.", Name, MessageBoxButtons.OKCancel) != DialogResult.OK) return; EndOther(); try { File.Delete(Link); Registry.CurrentUser.DeleteSubKey(Un, false); using (var k = Registry.CurrentUser.OpenSubKey(Run, true)) k.DeleteValue(Name, false); } catch { }
    try { Directory.Delete(Home, true); } catch { } Process.Start(new ProcessStartInfo("cmd.exe", "/c ping -n 3 127.0.0.1 >nul & del \"" + Installed + "\" & rmdir \"" + Path.GetDirectoryName(Installed) + "\"") { CreateNoWindow = true, UseShellExecute = false });
  }
}

/// One window with a web page in it. Clear windows are drawn straight by the compositor, so the desktop shows through.
class Pane : Form {
  public CoreWebView2Controller C; public CoreWebView2 W { get { return C == null ? null : C.CoreWebView2; } } readonly bool clear; bool through = true; object device, target, visual; CoreWebView2CompositionController cc; public Action Hidden2, Gone; public bool Real; public Func<bool> Closing2;
  [DllImport("user32.dll")] static extern int GetWindowLong(IntPtr h, int i); [DllImport("user32.dll")] static extern int SetWindowLong(IntPtr h, int i, int v); [DllImport("user32.dll")] static extern bool SetLayeredWindowAttributes(IntPtr h, uint k, byte a, uint f); [DllImport("user32.dll")] static extern bool SetWindowDisplayAffinity(IntPtr h, uint a); [DllImport("user32.dll")] static extern bool SetWindowPos(IntPtr h, IntPtr after, int x, int y, int w, int t, uint f); [DllImport("dwmapi.dll")] static extern int DwmSetWindowAttribute(IntPtr h, int a, ref int v, int n);
  [DllImport("dcomp.dll")] static extern int DCompositionCreateDevice2(IntPtr r, [MarshalAs(UnmanagedType.LPStruct)] Guid iid, [MarshalAs(UnmanagedType.IUnknown)] out object d);
  [ComImport, Guid("C37EA93A-E7AA-450D-B16F-9746CB0407F3"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)] interface IDevice { void Commit(); void Wait(); void Stats(IntPtr p); void Target(IntPtr h, [MarshalAs(UnmanagedType.Bool)] bool top, out ITarget t); void Visual([MarshalAs(UnmanagedType.IUnknown)] out object v); }
  [ComImport, Guid("EACDD04C-117E-4E17-88F4-D1B12B0E3D89"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)] interface ITarget { void Root([MarshalAs(UnmanagedType.IUnknown)] object v); }
  public Pane(bool clearWindow) { clear = clearWindow; Text = Program.Name; BackColor = Color.Black; StartPosition = FormStartPosition.Manual; AutoScaleMode = AutoScaleMode.None; if (clear) { FormBorderStyle = FormBorderStyle.None; ShowInTaskbar = false; } }
  protected override bool ShowWithoutActivation { get { return clear; } }
  protected override CreateParams CreateParams { get { var p = base.CreateParams; if (clear) p.ExStyle |= 0x00200000 | 0x08000000 | 0x80 | 0x8 | 0x80000 | 0x20; return p; } } // no backing picture, no focus, tool window, on top, layered, clicks pass through
  protected override void OnPaintBackground(PaintEventArgs e) { if (!clear) base.OnPaintBackground(e); }
  protected override void OnHandleCreated(EventArgs e) { base.OnHandleCreated(e); if (clear) { SetLayeredWindowAttributes(Handle, 0, 255, 2); SetWindowDisplayAffinity(Handle, 0x11); } else { int on = 1, black = 0; DwmSetWindowAttribute(Handle, 20, ref on, 4); DwmSetWindowAttribute(Handle, 35, ref black, 4); } }
  public void Round() { int r = 2; DwmSetWindowAttribute(Handle, 33, ref r, 4); }
  public void Through(bool on) { if (through == on) return; through = on; int s = GetWindowLong(Handle, -20); SetWindowLong(Handle, -20, on ? s | 0x20 : s & ~0x20); }
  public void Appear(Rectangle r) { SetWindowPos(Handle, new IntPtr(-1), r.X, r.Y, r.Width, r.Height, 0x10 | 0x40); if (C != null) { C.Bounds = new Rectangle(0, 0, r.Width, r.Height); C.IsVisible = true; } } public void Vanish() { SetWindowPos(Handle, IntPtr.Zero, 0, 0, 0, 0, 0x80 | 0x10 | 0x3); }
  public async Task Open(CoreWebView2Environment env) {
    var h = Handle; if (clear) { Marshal.ThrowExceptionForHR(DCompositionCreateDevice2(IntPtr.Zero, typeof(IDevice).GUID, out device)); var d = (IDevice)device; ITarget t; d.Target(h, true, out t); target = t; d.Visual(out visual); t.Root(visual); cc = await env.CreateCoreWebView2CompositionControllerAsync(h); cc.RootVisualTarget = visual; d.Commit(); C = cc; } else C = await env.CreateCoreWebView2ControllerAsync(h);
    C.DefaultBackgroundColor = clear ? Color.Transparent : Color.Black; C.Bounds = ClientRectangle; C.IsVisible = true; var s = W.Settings; s.AreDevToolsEnabled = Shell.Testing; s.IsStatusBarEnabled = false; s.AreDefaultContextMenusEnabled = !clear; s.AreHostObjectsAllowed = false; s.IsPasswordAutosaveEnabled = false; s.IsGeneralAutofillEnabled = false; s.IsZoomControlEnabled = !clear; s.AreBrowserAcceleratorKeysEnabled = Shell.Testing || !clear;
  }
  protected override void OnResize(EventArgs e) { base.OnResize(e); if (!clear && C != null && WindowState != FormWindowState.Minimized) C.Bounds = ClientRectangle; if (Real && WindowState == FormWindowState.Minimized && Hidden2 != null) Hidden2(); }
  protected override void OnMove(EventArgs e) { base.OnMove(e); if (C != null) C.NotifyParentWindowPositionChanged(); }
  protected override void OnActivated(EventArgs e) { base.OnActivated(e); if (Real && C != null) C.MoveFocus(CoreWebView2MoveFocusReason.Programmatic); }
  protected override void OnFormClosing(FormClosingEventArgs e) { if (Real && e.CloseReason == CloseReason.UserClosing && Closing2 != null && Closing2()) e.Cancel = true; base.OnFormClosing(e); if (Real && !e.Cancel && Gone != null) Gone(); }
  protected override void WndProc(ref Message m) {
    if (m.Msg == 0x21 && clear) { m.Result = new IntPtr(3); return; } // a click never takes focus
    if (cc != null && m.Msg >= 0x200 && m.Msg <= 0x202) { int l = m.LParam.ToInt32(); cc.SendMouseInput((CoreWebView2MouseEventKind)m.Msg, (CoreWebView2MouseEventVirtualKeys)(m.WParam.ToInt32() & 0x7F), 0, new Point((short)(l & 0xFFFF), (short)(l >> 16))); return; }
    if (m.Msg == 0x312 && Shell.Me != null) Shell.Me.Core("wake", null); if (m.Msg == 0x2E0 && !clear) { var r = (Pane.Box)Marshal.PtrToStructure(m.LParam, typeof(Pane.Box)); SetWindowPos(Handle, IntPtr.Zero, r.L, r.T, r.R - r.L, r.B - r.T, 0x14); } base.WndProc(ref m);
  }
  [StructLayout(LayoutKind.Sequential)] struct Box { public int L, T, R, B; }
}

class Shell {
  public static Shell Me;
#if TEST
  public const bool Testing = true;
#else
  public const bool Testing = false;
#endif
  const string Local = "https://kiki.local/"; static readonly JavaScriptSerializer J = new JavaScriptSerializer { MaxJsonLength = 40000000 }; readonly Pane main = new Pane(false) { Real = true, MinimumSize = new Size(400, 600) }, bar = new Pane(true), cursor = new Pane(true); CoreWebView2Environment env; readonly NotifyIcon tray = new NotifyIcon(); bool keep = true, locked, over, quiet; readonly System.Windows.Forms.Timer eyes = new System.Windows.Forms.Timer { Interval = 30 }; Point lastMouse; readonly List<object> early = new List<object>(); bool ready; readonly Hands hands; Ear ear, orders; TcpListener door; Rectangle cursorScreen;
  [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow(); [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr h); [DllImport("user32.dll")] static extern bool RegisterHotKey(IntPtr h, int id, uint m, uint k); [DllImport("user32.dll")] static extern bool UnregisterHotKey(IntPtr h, int id); [DllImport("kernel32.dll")] static extern uint SetThreadExecutionState(uint f); [DllImport("user32.dll")] static extern uint GetDpiForWindow(IntPtr h); [DllImport("user32.dll")] static extern IntPtr MonitorFromPoint(Point p, uint f); [DllImport("shcore.dll")] static extern int GetDpiForMonitor(IntPtr m, int t, out uint x, out uint y); [DllImport("user32.dll")] static extern void keybd_event(byte k, byte s, uint f, IntPtr x);
  static double Scale(Point p) { uint x, y; return GetDpiForMonitor(MonitorFromPoint(p, 2), 0, out x, out y) == 0 ? x / 96.0 : 1; }
  public Shell(bool startQuiet) {
    Me = this; quiet = startQuiet; var h = main.Handle; h = bar.Handle; h = cursor.Handle; hands = new Hands(why => Post(() => Core("stop", why))); var icon = new Icon(new MemoryStream(Program.Part("icon.ico"))); main.Icon = icon;
    var a = Screen.PrimaryScreen.WorkingArea; double k = Scale(a.Location); int w = Math.Min((int)(1280 * k), a.Width - 40), t = Math.Min((int)(840 * k), a.Height - 40); main.Bounds = new Rectangle(a.X + (a.Width - w) / 2, a.Y + (a.Height - t) / 2, w, t);
    main.Hidden2 = () => Core("away", null); main.Gone = Quit; main.Closing2 = () => { if (!keep) return false; main.Hide(); Core("away", null); return true; };
    tray.Icon = new Icon(icon, SystemInformation.SmallIconSize); tray.Text = Program.Name; tray.Visible = true; tray.MouseClick += (o, e) => { if (e.Button == MouseButtons.Left) Core("show", null); }; tray.ContextMenu = new ContextMenu(new[] { new MenuItem("Open", (o, e) => Core("show", null)), new MenuItem("Talk", (o, e) => Core("wake", null)), new MenuItem("-"), new MenuItem("Quit", (o, e) => Quit()) });
    SystemEvents.SessionSwitch += (o, e) => { if (e.Reason == SessionSwitchReason.SessionLock) locked = true; if (e.Reason == SessionSwitchReason.SessionUnlock) locked = false; };
    eyes.Tick += (o, e) => { var p = Cursor.Position; if (p == lastMouse) return; lastMouse = p; var r = bar.Bounds; double s = GetDpiForWindow(bar.Handle) / 96.0; Tell(bar, new { at = r.Contains(p) ? new[] { (p.X - r.X) / s, (p.Y - r.Y) / s } : new[] { -1.0, -1.0 } }); }; Begin();
  }
  public void Post(Action f) { try { main.BeginInvoke(f); } catch (InvalidOperationException) { } }
  bool ending; public void Quit() { if (ending) return; ending = true; tray.Visible = false; if (ear != null) ear.Dispose(); if (orders != null) orders.Dispose(); if (door != null) door.Stop(); SetThreadExecutionState(0x80000000); Application.Exit(); }
  static void Tell(Pane p, object m) { if (p.W != null) p.W.PostWebMessageAsJson(J.Serialize(m)); }
  public void Core(string name, object data) { var m = new { name, data }; if (ready) Tell(bar, m); else early.Add(m); }

  async void Begin() {
    try {
      var o = new CoreWebView2EnvironmentOptions("--force-webrtc-ip-handling-policy=disable_non_proxied_udp --autoplay-policy=no-user-gesture-required --disable-background-timer-throttling --disable-renderer-backgrounding --disable-backgrounding-occluded-windows" + (Testing ? " " + Environment.GetEnvironmentVariable("KIKI_ARGS") : "")); env = await CoreWebView2Environment.CreateAsync(null, Testing ? Environment.GetEnvironmentVariable("KIKI_DATA") : Path.Combine(Program.Home, "data"), o);
      await Task.WhenAll(OpenLocal(bar, "bar.html"), OpenLocal(cursor, "cursor.html"), main.Open(env)); var w = main.W; Serve(w); await w.AddScriptToExecuteOnDocumentCreatedAsync(Program.Text("page.js").Replace("__SITE__", Program.Site).Replace("__OS__", "win"));
      w.NavigationStarting += (s, e) => { if (Mine(e.Uri) || e.Uri == Local + "offline.html") return; e.Cancel = true; OpenUrl(e.Uri); }; w.NewWindowRequested += (s, e) => { e.Handled = true; OpenUrl(e.Uri); }; w.DownloadStarting += (s, e) => e.Handled = false;
      w.NavigationCompleted += (s, e) => { if (!e.IsSuccess && e.HttpStatusCode == 0 && e.WebErrorStatus != CoreWebView2WebErrorStatus.OperationCanceled && w.Source != Local + "offline.html") w.Navigate(Local + "offline.html"); };
      w.PermissionRequested += (s, e) => { e.State = Mine(e.Uri) && (e.PermissionKind == CoreWebView2PermissionKind.Microphone || e.PermissionKind == CoreWebView2PermissionKind.Notifications) ? CoreWebView2PermissionState.Allow : CoreWebView2PermissionState.Deny; e.Handled = true; };
      w.ProcessFailed += (s, e) => { if (e.ProcessFailedKind == CoreWebView2ProcessFailedKind.RenderProcessExited) { Core("crash", null); w.Navigate(Program.Site + "/app/"); } };
      w.WebMessageReceived += (s, e) => { if (Mine(e.Source)) Tell(bar, new { page = e.TryGetWebMessageAsString() }); else if (e.Source == Local + "offline.html") w.Navigate(Program.Site + "/app/"); };
      Key("CommandOrControl+Shift+Space"); w.Navigate(Program.Site + "/app/"); if (!quiet) { main.Show(); main.Activate(); }
    } catch (Exception e) { MessageBox.Show("KIKI OS could not start. " + e.Message, Program.Name); Quit(); }
  }
  static bool Mine(string url) { Uri u; return Uri.TryCreate(url, UriKind.Absolute, out u) && u.GetLeftPart(UriPartial.Authority) == Program.Site; }
  static readonly Dictionary<string, string> Kinds = new Dictionary<string, string> { { ".html", "text/html" }, { ".js", "text/javascript" }, { ".ttf", "font/ttf" } };
  /// The app's own small pages come from inside the app, never from the internet.
  void Serve(CoreWebView2 w) { w.AddWebResourceRequestedFilter(Local + "*", CoreWebView2WebResourceContext.All); w.WebResourceRequested += (s, e) => { var n = new Uri(e.Request.Uri).AbsolutePath.TrimStart('/'); var b = Regex.IsMatch(n, "^[a-z-]+\\.(html|js|ttf)$") ? Program.Part(n) : null; e.Response = b == null ? env.CreateWebResourceResponse(null, 404, "Not found", "") : env.CreateWebResourceResponse(new MemoryStream(b), 200, "OK", "Content-Type: " + Kinds[Path.GetExtension(n)] + (n.EndsWith(".ttf") ? "" : "; charset=utf-8")); }; }
  async Task OpenLocal(Pane p, string page) { await p.Open(env); var w = p.W; Serve(w); w.NavigationStarting += (s, e) => { if (!e.Uri.StartsWith(Local)) e.Cancel = true; }; w.NewWindowRequested += (s, e) => e.Handled = true; w.WebMessageReceived += (s, e) => { var m = (Dictionary<string, object>)J.DeserializeObject(e.TryGetWebMessageAsString()); object v; m.TryGetValue("v", out v); Said(p, (string)m["m"], v); }; w.Navigate(Local + page); }
  Action<Pane, string, object> question;
  void Said(Pane p, string m, object v) {
    if (p == cursor) { if (m == "there") Core("there", v); if (m == "cursor-ready") Core("cursor-ready", null); return; } if (p != bar) { if (question != null) question(p, m, v); return; }
    if (m == "ready") { ready = true; foreach (var x in early) Tell(bar, x); early.Clear(); } else if (m == "stop") Core("stop", "You pressed Stop."); else if (m == "open") Core("open", null); else if (m == "over") { over = (bool)v; bar.Through(!over); } else if (m == "reply") Tell(main, v); else if (m == "host") Host((Dictionary<string, object>)v);
  }
  async void Host(Dictionary<string, object> q) { var i = q["i"]; object value = null; string error = null; try { value = await Do((string)q["op"], q["args"] as Dictionary<string, object> ?? new Dictionary<string, object>()); } catch (Exception e) { while (e.InnerException != null) e = e.InnerException; error = e.Message; } Tell(bar, new { done = i, ok = error == null, value, error }); }
  static T Get<T>(Dictionary<string, object> d, string k) { object v; return d.TryGetValue(k, out v) && v != null ? (T)Convert.ChangeType(v, typeof(T)) : default(T); }

  async Task<object> Do(string op, Dictionary<string, object> a) {
    switch (op) {
      case "emit": Tell(main, new Dictionary<string, object> { { "event", a["event"] }, { "data", a.ContainsKey("data") ? a["data"] : null } }); return null;
      case "state": return new { here = main.Visible && main.WindowState != FormWindowState.Minimized && GetForegroundWindow() == main.Handle, locked, site = main.W != null && Mine(main.W.Source) };
      case "main": if (!Get<bool>(a, "show")) { main.Hide(); return null; } if (!main.Visible) main.Show(); if (main.WindowState == FormWindowState.Minimized) main.WindowState = FormWindowState.Normal; if (!SetForegroundWindow(main.Handle)) { keybd_event(0xE8, 0, 0, IntPtr.Zero); keybd_event(0xE8, 0, 2, IntPtr.Zero); SetForegroundWindow(main.Handle); } main.Activate(); return null;
      case "bar": if (Get<bool>(a, "show")) { var s = Screen.FromPoint(Cursor.Position).Bounds; double k = Scale(s.Location); int w = (int)(560 * k), t = (int)(260 * k); lastMouse = new Point(-9999, -9999); bar.Appear(new Rectangle(s.X + (s.Width - w) / 2, s.Y, w, t)); eyes.Start(); } else { eyes.Stop(); bar.Vanish(); bar.Through(true); } return null;
      case "cursor": { if (!Get<bool>(a, "show")) { cursor.Vanish(); cursorScreen = Rectangle.Empty; return null; } var p = new Point(Get<int>(a, "x"), Get<int>(a, "y")); var s = Screen.FromPoint(p).Bounds; double k = Scale(s.Location); object from = null; if (s != cursorScreen) { cursorScreen = s; from = new[] { s.Width / 2 / k, 0 }; cursor.Appear(s); } return new Dictionary<string, object> { { "from", from }, { "to", new[] { (p.X - s.X) / k, (p.Y - s.Y) / k } } }; }
      case "cursor-text": Tell(cursor, a); return null;
      case "ask": return await Ask(a);
      case "watch": hands.SetWatch(Get<bool>(a, "on")); return null;
      case "describe": return await Task.Run(() => hands.Describe(a));
      case "act": return await Task.Run(() => hands.Act(a));
      case "peek": return await Task.Run(() => Hands.Peek());
      case "teach": { bool on = Get<bool>(a, "on"); return await Task.Run(() => hands.Teach(on)); }
      case "load": return await Task.Run(() => Hands.Load());
      case "capture": return await Task.Run(() => Hands.Capture());
      case "open": OpenUrl((string)a["url"]); return null;
      case "key": return Key((string)a["key"]);
      case "keep": keep = Get<bool>(a, "on"); return null;
      case "awake": SetThreadExecutionState(Get<bool>(a, "on") ? 0x80000001 : 0x80000000); return null;
      case "startup": if (!Testing) using (var k = Registry.CurrentUser.CreateSubKey(Program.Run)) { if (Get<bool>(a, "on")) k.SetValue(Program.Name, "\"" + Application.ExecutablePath + "\" --quiet"); else k.DeleteValue(Program.Name, false); } return null;
      case "wake": if (ear != null) { ear.Dispose(); ear = null; } if (a["word"] != null) ear = new Ear((string)a["word"], () => Post(() => Core("wake", null)), why => Post(() => Core("wake-off", why))); return null;
      case "play": if (orders != null) { orders.Dispose(); orders = null; } if (a["phrases"] != null) orders = new Ear(((object[])a["phrases"]).Select(x => (string)x).ToArray(), 0.8f, t => Post(() => Core("heard", t)), why => Post(() => Core("deaf", why))); return null;
      case "signin": SignIn((string)a["challenge"], Get<bool>(a, "gmail")); return null;
    }
    throw new Exception("Unknown action.");
  }
  static void OpenUrl(string url) { Uri u; if (Uri.TryCreate(url, UriKind.Absolute, out u) && u.Scheme == "https" && u.UserInfo == "") Process.Start(new ProcessStartInfo(u.AbsoluteUri) { UseShellExecute = true }); }
  /// A question only this app can ask and only the person can answer.
  async Task<bool> Ask(Dictionary<string, object> q) {
    var before = GetForegroundWindow(); var end = new TaskCompletionSource<bool>(); var s = Screen.FromPoint(Cursor.Position).WorkingArea; double k = Scale(s.Location); var w = new Pane(false) { FormBorderStyle = FormBorderStyle.None, ShowInTaskbar = false, TopMost = true, Bounds = new Rectangle(s.X + s.Width / 2 - (int)(240 * k), s.Y + s.Height / 3, (int)(480 * k), (int)(300 * k)) }; var h = w.Handle; w.Round(); w.FormClosed += (o, e) => end.TrySetResult(false);
    question = (p, m, v) => { if (p != w) return; if (m == "ready") Tell(w, q); if (m == "size") { int t = (int)(Math.Max(180, Math.Min(640, Convert.ToInt32(v))) * k); w.Bounds = new Rectangle(w.Left, s.Y + (s.Height - t) / 2, w.Width, t); if (!w.Visible) { w.Show(); w.Activate(); keybd_event(0xE8, 0, 0, IntPtr.Zero); keybd_event(0xE8, 0, 2, IntPtr.Zero); SetForegroundWindow(w.Handle); w.C.MoveFocus(CoreWebView2MoveFocusReason.Programmatic); } } if (m == "answer") end.TrySetResult(v is bool && (bool)v); };
    await OpenLocal(w, "ask.html"); bool yes = await end.Task; question = null; w.C.Close(); w.Dispose(); SetForegroundWindow(before); await Task.Delay(150); return yes;
  }
  bool Key(string k) {
    if (k == null) { UnregisterHotKey(main.Handle, 1); return true; } uint m = 0x4000, v = 0; foreach (var x in k.Replace("++", "+Plus").Split('+')) { if (x == "Control" || x == "CommandOrControl") m |= 2; else if (x == "Alt") m |= 1; else if (x == "Shift") m |= 4; else if (x == "Super") m |= 8; else { const string S = "`-=[]\\;',./"; int[] c = { 0xC0, 0xBD, 0xBB, 0xDB, 0xDD, 0xDC, 0xBA, 0xDE, 0xBC, 0xBE, 0xBF }; int at = S.IndexOf(x, StringComparison.Ordinal); Keys key; if (x.Length == 1 && at >= 0) v = (uint)c[at]; else if (x.Length == 1) v = x[0]; else if (x == "Enter") v = 13; else if (Enum.TryParse(x, out key)) v = (uint)key; else return false; } }
    if (!RegisterHotKey(main.Handle, 2, m, v)) return false; UnregisterHotKey(main.Handle, 2); UnregisterHotKey(main.Handle, 1); return RegisterHotKey(main.Handle, 1, m, v);
  }
  /// Sign-in: opens the person's own browser and waits on this computer for a one-time code.
  void SignIn(string challenge, bool gmail) {
    if (door != null) door.Stop(); var d = door = new TcpListener(IPAddress.Loopback, 0); d.Start(); int port = ((IPEndPoint)d.LocalEndpoint).Port; Task.Delay(600000).ContinueWith(_ => { try { d.Stop(); } catch { } });
    Task.Run(() => { try { while (true) using (var c = d.AcceptTcpClient()) { c.ReceiveTimeout = 4000; string grant = null; bool good = false; try { var s = c.GetStream(); var b = new byte[16384]; int n = 0, r; while (n < b.Length && (r = s.Read(b, n, b.Length - n)) > 0) { n += r; if (Encoding.ASCII.GetString(b, 0, n).Contains("\r\n\r\n")) break; } var m = Regex.Match(Encoding.ASCII.GetString(b, 0, n), "^GET /done\\?(?:grant=([\\w-]{20,8192})|error=([a-z-]{3,20})) HTTP/1\\.[01]\r\n"); good = m.Groups[1].Success; grant = !m.Success ? null : good ? m.Groups[1].Value : m.Groups[2].Value; var body = grant == null ? "" : "<!doctype html><meta name=viewport content=\"width=device-width\"><title>KIKI OS</title><body style=\"font:16px/24px system-ui;background:#000;color:#f2f3f5;display:grid;place-items:center;height:100vh;margin:0\"><p>" + (good ? "You are signed in. KIKI OS is open, so you can close this tab." : "Sign-in did not finish. KIKI OS tells you why, so you can close this tab."); var o = Encoding.UTF8.GetBytes("HTTP/1.1 " + (grant == null ? "404 Not Found" : "200 OK") + "\r\nContent-Type: text/html; charset=utf-8\r\nContent-Security-Policy: default-src 'none'; style-src 'unsafe-inline'\r\nCache-Control: no-store\r\nContent-Length: " + Encoding.UTF8.GetByteCount(body) + "\r\nConnection: close\r\n\r\n" + body); s.Write(o, 0, o.Length); } catch (IOException) { } if (grant != null) { var g = grant; var k = good ? "grant" : "grant-failed"; Post(() => Core(k, g)); d.Stop(); return; } } } catch (SocketException) { } catch (ObjectDisposedException) { } catch (InvalidOperationException) { } });
    if (Testing) Tell(main, new Dictionary<string, object> { { "event", "test-port" }, { "data", port } }); else Process.Start(new ProcessStartInfo(Program.Site + "/api/auth/login?challenge=" + challenge + "&app=2&port=" + port + (gmail ? "&gmail=1" : "")) { UseShellExecute = true });
  }
}

/// Listens for "Hey <name>", or for the short orders of Play mode, with the speech engine built into Windows. Nothing is recorded or sent anywhere.
class Ear : IDisposable {
  readonly System.Speech.Recognition.SpeechRecognitionEngine e; bool over;
  public Ear(string name, Action heard, Action<string> off) : this(new[] { "hey " + name, "okay " + name, "hello " + name }, 0.72f, t => heard(), off) { }
  public Ear(string[] phrases, float sure, Action<string> heard, Action<string> off) {
    var who = System.Speech.Recognition.SpeechRecognitionEngine.InstalledRecognizers().FirstOrDefault(); if (who == null) throw new Exception("Windows has no speech engine on this computer. Add one under Settings, Time and language, Speech."); e = new System.Speech.Recognition.SpeechRecognitionEngine(who); var b = new System.Speech.Recognition.GrammarBuilder(new System.Speech.Recognition.Choices(phrases)) { Culture = who.Culture }; e.LoadGrammar(new System.Speech.Recognition.Grammar(b));
    var wav = Shell.Testing ? Environment.GetEnvironmentVariable("KIKI_WAV") : null; try { if (!string.IsNullOrEmpty(wav)) e.SetInputToWaveFile(wav); else e.SetInputToDefaultAudioDevice(); } catch { e.Dispose(); throw new Exception("No microphone was found."); }
    e.SpeechRecognized += (o, r) => { if (!over && r.Result.Confidence >= sure) heard(r.Result.Text); }; e.RecognizeCompleted += (o, r) => { if (!over && string.IsNullOrEmpty(wav)) { over = true; off(r.Error != null ? r.Error.Message : "The microphone went away."); } }; e.RecognizeAsync(System.Speech.Recognition.RecognizeMode.Multiple);
  }
  public void Dispose() { over = true; ThreadPool.QueueUserWorkItem(_ => { try { e.RecognizeAsyncCancel(); e.Dispose(); } catch { } }); }
}
