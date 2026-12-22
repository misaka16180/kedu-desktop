using System;
using System.IO;
using System.Text;
using System.Threading.Tasks;
using System.Windows.Forms;
using System.Drawing;
using System.Runtime.InteropServices;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

sealed class Shell: Form {
    [DllImport("user32.dll")] static extern bool SetProcessDpiAwarenessContext(IntPtr value);
    [DllImport("dwmapi.dll")] static extern int DwmSetWindowAttribute(IntPtr w,int attr,ref int v,int size);
    readonly string[] routes={"home","auto","plan","jobs","usage","chat","agents","access","settings","restore","mini","requests","realtime","activity"};
    readonly WebView2 surface=new WebView2();
    readonly StreamWriter output=new StreamWriter(Console.OpenStandardOutput(),new UTF8Encoding(false)){AutoFlush=true};
    readonly StreamReader input=new StreamReader(Console.OpenStandardInput(),Encoding.UTF8);
    readonly string profile;
    readonly string origin="https://bridge.local.invalid/index.html";
    NotifyIcon icon;
    ContextMenuStrip menu;
    bool ready,quiet,finish,closingSent;
    int initial;
    public Shell(string directory,int start,bool hidden){
        profile=directory;initial=start;quiet=hidden;
        Text="ChatContinue";StartPosition=FormStartPosition.CenterScreen;
        BackColor=Color.FromArgb(22,25,26);
        Icon=new Icon(Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"Bridge.ico"),32,32);
        var rect=Screen.FromPoint(Cursor.Position).WorkingArea;
        using(var g=Graphics.FromHwnd(IntPtr.Zero)){
            float s=g.DpiX/96f;
            Size=new Size(Math.Min(rect.Width-24,(int)(1240*s)),Math.Min(rect.Height-24,(int)(828*s)));
        }
        MinimumSize=new Size(680,480);
        surface.DefaultBackgroundColor=BackColor;surface.Dock=DockStyle.Fill;Controls.Add(surface);
        if(quiet)Opacity=0;
        menu=new ContextMenuStrip();
        menu.Items.Add("打开 ChatContinue",null,(s,e)=>Jump(9));
        menu.Items.Add("续跑中心",null,(s,e)=>Jump(13));
        menu.Items.Add("自动续跑",null,(s,e)=>Jump(1));
        menu.Items.Add("任务记录",null,(s,e)=>Jump(3));
        menu.Items.Add("新建排班",null,(s,e)=>Jump(2));
        menu.Items.Add("额度预测",null,(s,e)=>Jump(4));
        menu.Items.Add("用量总览",null,(s,e)=>Jump(0));
        menu.Items.Add("实时用量",null,(s,e)=>Jump(12));
        menu.Items.Add("请求日志",null,(s,e)=>Jump(11));
        menu.Items.Add("迷你面板",null,(s,e)=>Jump(10));
        menu.Items.Add(new ToolStripSeparator());
        menu.Items.Add("退出工作台…",null,(s,e)=>{Jump(9);Event("quit");});
        icon=new NotifyIcon{Text="ChatContinue",Icon=new Icon(Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"Bridge.ico"),16,16),ContextMenuStrip=menu,Visible=true};
        icon.MouseClick+=(s,e)=>{if(e.Button==MouseButtons.Left)Jump(9);};
        Resize+=(s,e)=>{if(ready&&Visible&&WindowState==FormWindowState.Minimized)Event("hide");else if(ready&&Visible&&quiet==false)Event("visible");};
        Shown+=async(s,e)=>{try{await Run();}catch(Exception){if(!quiet&&!finish&&!IsDisposed)MessageBox.Show("无法打开工作台。请检查 WebView2 和程序文件。","ChatContinue");End();}};
    }
    bool mini;
    Rectangle normal;
    FormWindowState state;
    void Compact(bool enable){
        if(mini==enable)return;
        mini=enable;
        if(enable){
            state=WindowState;
            if(state!=FormWindowState.Normal)WindowState=FormWindowState.Normal;
            normal=Bounds;
            var rect=Screen.FromControl(this).WorkingArea;
            float scale;
            using(var g=CreateGraphics())scale=g.DpiX/96f;
            MinimumSize=new Size(382,420);
            int w=Math.Min(rect.Width,(int)(440*scale)),h=Math.Min(rect.Height-24,(int)(718*scale));
            Bounds=new Rectangle(Math.Max(rect.Left,rect.Right-w-14),rect.Top+12,w,h);
        }else{
            TopMost=false;
            MinimumSize=new Size(680,480);
            Bounds=normal;
            if(state==FormWindowState.Maximized)WindowState=state;
        }
    }
    void Event(string action){
        if(ready&&!IsDisposed&&surface.CoreWebView2!=null)surface.CoreWebView2.PostWebMessageAsJson("{\"navigation\":\""+action+"\"}");
    }
    void Jump(int index){
        if(index<0||index>=routes.Length)return;
        quiet=false;Opacity=1;Show();
        if(WindowState==FormWindowState.Minimized)WindowState=FormWindowState.Normal;
        BringToFront();Activate();surface.Focus();
        if(!ready)initial=index;else Event(routes[index]);
    }
    protected override void WndProc(ref Message msg){
        if(msg.Msg==0x10&&!finish&&icon!=null&&icon.Visible){quiet=true;Event("hide");Hide();return;}
        if(msg.Msg==0x8000+117){Jump(msg.WParam.ToInt32());return;}
        base.WndProc(ref msg);
    }
    protected override void OnFormClosing(FormClosingEventArgs args){
        if(!finish&&args.CloseReason==CloseReason.UserClosing&&icon.Visible){
            args.Cancel=true;quiet=true;Event("hide");Hide();return;
        }
        base.OnFormClosing(args);
        if(!args.Cancel&&ready&&!closingSent){
            closingSent=true;
            try{output.WriteLine("{\"id\":0,\"event\":\"closing\"}");}catch(IOException){}
        }
    }
    protected override void OnFormClosed(FormClosedEventArgs e){
        ready=false;icon.Visible=false;icon.Dispose();menu.Dispose();base.OnFormClosed(e);
    }
    void End(){if(!IsDisposed){finish=true;Close();}}
    async Task Run(){
        var environment=await CoreWebView2Environment.CreateAsync(null,profile,null);
        await surface.EnsureCoreWebView2Async(environment);
        var web=surface.CoreWebView2;
        web.Settings.AreDevToolsEnabled=false;web.Settings.AreHostObjectsAllowed=false;
        web.Settings.IsGeneralAutofillEnabled=false;web.Settings.IsPasswordAutosaveEnabled=false;
        web.Settings.IsStatusBarEnabled=false;web.Settings.AreDefaultContextMenusEnabled=false;
        web.Settings.AreBrowserAcceleratorKeysEnabled=false;
        web.SetVirtualHostNameToFolderMapping("bridge.local.invalid",Path.GetFullPath(Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"..","workbench")),CoreWebView2HostResourceAccessKind.Deny);
        web.NewWindowRequested+=(s,e)=>e.Handled=true;
        web.DownloadStarting+=(s,e)=>e.Cancel=true;
        web.PermissionRequested+=(s,e)=>e.State=CoreWebView2PermissionState.Deny;
        web.NavigationStarting+=(s,e)=>{if(e.Uri!=origin)e.Cancel=true;};
        web.NavigationCompleted+=(s,e)=>{if(!e.IsSuccess&&!ready)End();};
        web.WebMessageReceived+=(s,e)=>{
            if(e.Source!=origin)return;
            string message=e.WebMessageAsJson;
            if(message=="\"ready\""){
                ready=true;
                output.WriteLine("{\"id\":0,\"window\":"+Handle.ToInt64()+"}");
                if(quiet){Hide();Event("hide");}else Event(routes[initial]);
                return;
            }
            if(message=="\"hide\""){quiet=true;Event("hide");Hide();return;}
            if(message=="\"exit\""){End();return;}
            if(message=="\"light\""||message=="\"dark\""){
                int dark=message=="\"dark\""?1:0;DwmSetWindowAttribute(Handle,20,ref dark,4);
                int caption=dark==1?0x1a1916:0xffffff;
                DwmSetWindowAttribute(Handle,35,ref caption,4);return;
            }
            if(message=="\"mini\""||message=="\"full\""){Compact(message=="\"mini\"");return;}
            if(mini&&(message=="\"pin\""||message=="\"unpin\"")){TopMost=message=="\"pin\"";return;}
            if(message.StartsWith("{")&&message.Length<17000000&&!message.Contains("\r")&&!message.Contains("\n"))
                try{output.WriteLine(message);}catch(IOException){End();}
        };
        web.Navigate(origin);
        while(!IsDisposed){
            var line=await input.ReadLineAsync();
            if(line==null){End();return;}
            if(!finish&&!IsDisposed&&web.Source==origin)web.PostWebMessageAsJson(line);
        }
    }
    [STAThread] static void Main(string[] args){
        if(args.Length!=3)return;
        try{SetProcessDpiAwarenessContext(new IntPtr(-4));}catch{}
        Application.EnableVisualStyles();Application.SetCompatibleTextRenderingDefault(false);
        Application.Run(new Shell(args[0],int.Parse(args[1]),args[2]=="quiet"));
    }
}