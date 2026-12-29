using System;
using System.Collections.Concurrent;
using System.IO;
using System.Drawing;
using System.Reflection;
using System.Net.Http;
using System.Security.Cryptography;
using System.Text;
using System.Threading;
using System.Windows.Forms;
using System.Web.Script.Serialization;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

[assembly: AssemblyTitle("ExamPass")]
[assembly: AssemblyVersion("0.5.21.0")]

internal sealed class ExamPass : Form {
    const string Home = "https://exampass.invalid/index.html";
    const string DownloadPage = "https://orzzz.ltd/exampass/";
    static bool IsInstaller(string url) {
        return url.StartsWith(DownloadPage, StringComparison.Ordinal) &&
            System.Text.RegularExpressions.Regex.IsMatch(url.Substring(DownloadPage.Length),
                @"\AExamPass-(?:0|[1-9][0-9]{0,5})(?:\.(?:0|[1-9][0-9]{0,5})){2}-windows-x64\.exe\z");
    }
    const string GitHubRepository = "https://github.com/j2814254039-beep/ExamPass";
    const string GiteeRepository = "https://gitee.com/itMy_go/exam-pass";
    const string Endpoint = "https://api.deepseek.com/chat/completions";
    static readonly string DataDir = Path.Combine(
        Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "ExamPass", "LocalData");
    static readonly string KeyFile = Path.Combine(DataDir, "credential.bin");
    readonly WebView2 browser = new WebView2 { Dock = DockStyle.Fill, DefaultBackgroundColor = Color.White };
    readonly HttpClient http = new HttpClient(new HttpClientHandler {
        AllowAutoRedirect = false, UseCookies = false
    }) { Timeout = TimeSpan.FromSeconds(110), MaxResponseContentBufferSize = 2097152 };
    readonly ConcurrentDictionary<int, CancellationTokenSource> activeRequests = new ConcurrentDictionary<int, CancellationTokenSource>();

    [STAThread] static void Main() {
        Application.EnableVisualStyles();
        Application.SetCompatibleTextRenderingDefault(false);
        Application.Run(new ExamPass());
    }
    ExamPass() {
        Text = "ExamPass";
        Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
        StartPosition = FormStartPosition.CenterScreen;
        MinimumSize = new Size(520, 480);
        Size display = Screen.PrimaryScreen.WorkingArea.Size;
        Size = new Size(Math.Min(display.Width, 1340), Math.Min(display.Height, 920));
        Controls.Add(browser);
        Shown += Start;
        FormClosed += (sender, args) => {
            foreach (var key in activeRequests.Keys) {
                CancellationTokenSource cts;
                if (activeRequests.TryRemove(key, out cts)) {
                    try { cts.Cancel(); } catch (ObjectDisposedException) {}
                }
            }
            http.Dispose();
        };
    }
    async void Start(object sender, EventArgs args) {
        try {
            Directory.CreateDirectory(DataDir);
            var options = new CoreWebView2EnvironmentOptions {
                AdditionalBrowserArguments = "--disable-background-networking --disable-component-update --disable-sync --no-first-run"
            };
            var env = await CoreWebView2Environment.CreateAsync(null,Path.Combine(DataDir,"WebView"),options);
            await browser.EnsureCoreWebView2Async(env);
            var core = browser.CoreWebView2;
            core.Settings.AreDevToolsEnabled = false;
            core.Settings.AreDefaultContextMenusEnabled = false;
            core.Settings.IsGeneralAutofillEnabled = false;
            core.Settings.IsPasswordAutosaveEnabled = false;
            core.Settings.AreHostObjectsAllowed = false;
            core.Settings.IsWebMessageEnabled = true;
            core.Settings.IsStatusBarEnabled = false;
            core.NavigationStarting += (s,e) => {
                if (e.Uri == Home) return;
                e.Cancel = true;
                const string KeysPage = "https://platform.deepseek.com/api_keys";
                if (e.IsUserInitiated && core.Source == Home && (e.Uri == KeysPage || e.Uri == "https://www.deepseek.com/" || e.Uri == DownloadPage || IsInstaller(e.Uri) || e.Uri == GitHubRepository || e.Uri == GiteeRepository)) {
                    try {
                        System.Diagnostics.Process.Start(new System.Diagnostics.ProcessStartInfo(e.Uri) {
                            UseShellExecute = true
                        });
                    } catch {
                        MessageBox.Show("请在浏览器打开 " + e.Uri, "ExamPass");
                    }
                }
            };
            core.NewWindowRequested += (s,e) => e.Handled = true;
            core.PermissionRequested += (s,e) => e.State = CoreWebView2PermissionState.Deny;
            core.DownloadStarting += (s,e) => e.Cancel = true;
            core.AddWebResourceRequestedFilter("*", CoreWebView2WebResourceContext.All);
            core.WebResourceRequested += (s,e) => {
                if (e.Request.Uri == Home && e.ResourceContext == CoreWebView2WebResourceContext.Document) {
                    var html = Assembly.GetExecutingAssembly().GetManifestResourceStream("index.html");
                    e.Response = env.CreateWebResourceResponse(html,200,"OK","Content-Type: text/html; charset=utf-8\r\nCache-Control: no-store");
                } else {
                    e.Response = env.CreateWebResourceResponse(null,403,"Blocked","Content-Type: text/plain");
                }
            };
            core.WebMessageReceived += Receive;
            core.Navigate(Home);
        } catch (WebView2RuntimeNotFoundException) {
            MessageBox.Show("请安装 Microsoft Edge WebView2 运行时后再打开 ExamPass。","ExamPass");
            Close();
        } catch {
            MessageBox.Show("无法启动本地界面。请检查 WebView2 版本和本地目录写入权限。","ExamPass");
            Close();
        }
    }
    static string KeyPath(string slot) {
        if (string.IsNullOrWhiteSpace(slot) || slot == "default") return KeyFile;
        var clean = new StringBuilder();
        foreach (char c in slot) if (char.IsLetterOrDigit(c) || c == '_' || c == '-') clean.Append(c);
        if (clean.Length != slot.Length) throw new ArgumentException("Invalid profile");
        return Path.Combine(DataDir, "credential-" + clean + ".bin");
    }
    static string ReadKey(string slot = "") {
        var path = KeyPath(slot);
        if (!File.Exists(path)) return "";
        var bytes = ProtectedData.Unprotect(File.ReadAllBytes(path), null, DataProtectionScope.CurrentUser);
        return Encoding.UTF8.GetString(bytes);
    }
    static void StoreKey(string value, string slot = "") {
        var path = KeyPath(slot);
        if (value.Length == 0) { if (File.Exists(path)) File.Delete(path); return; }
        var bytes = ProtectedData.Protect(Encoding.UTF8.GetBytes(value),null,DataProtectionScope.CurrentUser);
        File.WriteAllBytes(path, bytes);
    }
    public sealed class MessageData {
        public int id {get;set;}
        public string action {get;set;}
        public string value {get;set;}
        public string url {get;set;}
        public string slot {get;set;}
        public string fileName {get;set;}
    }
    async void Receive(object sender,CoreWebView2WebMessageReceivedEventArgs args) {
        if (args.Source != Home) return;
        // A 15 MiB image needs 20 MiB of base64 plus the nested JSON message.
        var json = new JavaScriptSerializer { MaxJsonLength = 64 * 1024 * 1024 };
        int id=0, status=200;
        string body="";
        CancellationTokenSource requestCts = null;
        try {
            var m = json.Deserialize<MessageData>(args.TryGetWebMessageAsString());
            id=m.id;
            if (m.action == "cancel") {
                CancellationTokenSource existing;
                if (id > 0 && activeRequests.TryRemove(id, out existing)) {
                    try { existing.Cancel(); } catch (ObjectDisposedException) {}
                }
                return;
            }
            if (m.action == "request" || m.action == "models") {
                requestCts = new CancellationTokenSource();
                if (id <= 0 || !activeRequests.TryAdd(id, requestCts)) return;
            }
            switch (m.action) {
                case "version":
                    using (var client = new HttpClient(new HttpClientHandler {
                        AllowAutoRedirect = false, UseCookies = false
                    }) { Timeout = TimeSpan.FromSeconds(12), MaxResponseContentBufferSize = 1024 }) {
                        client.DefaultRequestHeaders.CacheControl = new System.Net.Http.Headers.CacheControlHeaderValue { NoCache = true };
                        using (var response = await client.GetAsync(DownloadPage + "version.json")) {
                            status=(int)response.StatusCode;
                            if (status==200) body=await response.Content.ReadAsStringAsync();
                        }
                    }
                    break;
                case "has": body=ReadKey(m.slot).Length>0 ? "true" : "false"; break;
                case "save": StoreKey(m.value, m.slot); break;
                case "export_backup":
                    if (m.value == null || Encoding.UTF8.GetByteCount(m.value)>32*1024*1024) {status=413;body="备份过大，无法保存。";break;}
                    using(var dialog = new SaveFileDialog()) {
                        dialog.Filter="JSON 备份文件 (*.json)|*.json";
                        dialog.DefaultExt="json";
                        dialog.AddExtension=true;
                        dialog.OverwritePrompt=true;
                        dialog.FileName = System.Text.RegularExpressions.Regex.IsMatch(m.fileName??"","^ExamPass-(?:backup|diagnostics)-[0-9]{8}-[0-9]{6}\\.json$") ? m.fileName : "ExamPass-backup.json";
                        if(dialog.ShowDialog(this)!=DialogResult.OK){status=499;break;}
                        File.WriteAllText(dialog.FileName,m.value,new UTF8Encoding(false));
                        body=Path.GetFileName(dialog.FileName);
                    }
                    break;
                case "request":
                    var key=ReadKey(m.slot);
                    if (key.Length==0) { status=401; break; }
                    var target = (!string.IsNullOrWhiteSpace(m.url) && (m.url.StartsWith("https://") || m.url.StartsWith("http://"))) ? m.url : Endpoint;
                    using(var request=new HttpRequestMessage(HttpMethod.Post,target)) {
                        request.Headers.Authorization=new System.Net.Http.Headers.AuthenticationHeaderValue("Bearer",key);
                        request.Content=new StringContent(m.value,Encoding.UTF8,"application/json");
                        using(var response=await http.SendAsync(request, requestCts.Token)) {
                            status=(int)response.StatusCode;
                            if (status==200) body=await response.Content.ReadAsStringAsync();
                        }
                    }
                    break;
                case "models":
                    var mkey=ReadKey(m.slot);
                    if (mkey.Length==0) { status=401; break; }
                    var mtarget = (!string.IsNullOrWhiteSpace(m.url) && (m.url.StartsWith("https://") || m.url.StartsWith("http://"))) ? m.url : Endpoint.Replace("/chat/completions","/models");
                    using(var request=new HttpRequestMessage(HttpMethod.Get,mtarget)) {
                        request.Headers.Authorization=new System.Net.Http.Headers.AuthenticationHeaderValue("Bearer",mkey);
                        using(var response=await http.SendAsync(request, requestCts.Token)) {
                            status=(int)response.StatusCode;
                            if (status==200) body=await response.Content.ReadAsStringAsync();
                        }
                    }
                    break;
                default: status=400; break;
            }
        } catch (OperationCanceledException) {
            if (requestCts != null && requestCts.IsCancellationRequested) return;
            status=500; body="";
        } catch { status=500; body=""; }
        finally {
            if (requestCts != null) {
                CancellationTokenSource current;
                if (id > 0 && activeRequests.TryGetValue(id, out current) && ReferenceEquals(current, requestCts)) {
                    activeRequests.TryRemove(id, out current);
                }
                requestCts.Dispose();
            }
        }
        if (!browser.IsDisposed && browser.CoreWebView2 != null && browser.CoreWebView2.Source == Home) {
            browser.CoreWebView2.PostWebMessageAsString(json.Serialize(new {id,status,body}));
        }
    }
}
