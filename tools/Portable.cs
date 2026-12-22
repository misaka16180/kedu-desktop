// A short-lived, windowless launcher. Never use system Python or a shell.
using System;
using System.Diagnostics;
using System.IO;
using System.Reflection;
using System.Windows.Forms;

[assembly: AssemblyTitle("ChatContinue")]
[assembly: AssemblyProduct("ChatContinue")]
[assembly: AssemblyVersion("8.9.0.0")]
[assembly: AssemblyCopyright("Copyright (c) 2026 KEDU contributors")]

internal static class Portable {
    [STAThread]
    private static int Main(string[] args) {
        bool check = args.Length == 1 && args[0] == "--self-check";
        bool tray = args.Length == 1 && args[0] == "--tray";
        if (args.Length > 0 && !check && !tray) return 2;
        try {
            string root = AppDomain.CurrentDomain.BaseDirectory;
            string app = Path.Combine(root,"Codex Bridge");
            string runtime = Path.Combine(root,"runtime");
            foreach (string name in new [] {"python.exe","pythonw.exe","python314.dll","python314.zip","python314._pth"})
                if (!File.Exists(Path.Combine(runtime,name))) throw new FileNotFoundException();
            foreach (string name in new [] {"Bridge.pyw",@"desktop\BridgeDesk.exe",@"desktop\Bridge.ico",
                @"desktop\Microsoft.Web.WebView2.Core.dll",@"desktop\Microsoft.Web.WebView2.WinForms.dll",
                @"desktop\WebView2Loader.dll",@"workbench\index.html",@"workbench\app.js",@"workbench\app.css"})
                if (!File.Exists(Path.Combine(app,name))) throw new FileNotFoundException();
            ProcessStartInfo info = new ProcessStartInfo();
            info.WorkingDirectory = root;
            info.FileName = Path.Combine(runtime,check ? "python.exe" : "pythonw.exe");
            info.UseShellExecute = false;
            info.CreateNoWindow = true;
            info.Arguments = "-I -B -X utf8 " + (check ? @"support\check.py" : "\"Codex Bridge\\Bridge.pyw\"" + (tray ? " --tray" : ""));
            foreach(string name in new [] {"CODEX_THREAD_ID","CODEX_TURN_ID","CODEX_BRIDGE_TOKEN","PYTHONHOME","PYTHONPATH"})
                info.EnvironmentVariables.Remove(name);
            using (Process child = Process.Start(info)) {
                if (check) { child.WaitForExit(); return child.ExitCode; }
                if (child.WaitForExit(1200) && child.ExitCode != 0) throw new InvalidOperationException();
            }
            return 0;
        } catch (Exception) {
            if(!check && !tray) MessageBox.Show("请先完整解压到本机文件夹，再双击 ChatContinue.exe。请保留 runtime 和 Codex Bridge 两个目录，并确认已安装 Microsoft Edge WebView2。","ChatContinue",MessageBoxButtons.OK,MessageBoxIcon.Error);
            return 1;
        }
    }
}
