using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Linq;
using System.Reflection;
using System.Runtime.CompilerServices;
using System.Threading.Tasks;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

namespace Matinee;

static class Program
{
    public static readonly string Folder = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Matinee");

    [STAThread]
    static void Main()
    {
        AppDomain.CurrentDomain.AssemblyResolve += (_, e) =>
            Inside(new AssemblyName(e.Name).Name + ".dll") is { } bytes ? Assembly.Load(bytes) : null;
        Run();
    }

    // Kept apart from Main so that nothing from WebView2 is looked for before the lines above.
    [MethodImpl(MethodImplOptions.NoInlining)]
    static void Run()
    {
        Application.EnableVisualStyles();
        Application.SetCompatibleTextRenderingDefault(false);
        Directory.CreateDirectory(Folder);
        var address = Library.Find();
        if (address != null) Application.Run(new Player(address));
    }

    public static byte[] Inside(string name)
    {
        using var stream = Assembly.GetExecutingAssembly().GetManifestResourceStream(name);
        if (stream == null) return null;
        var bytes = new MemoryStream();
        stream.CopyTo(bytes);
        return bytes.ToArray();
    }
}

static class Library
{
    static readonly string File_ = Path.Combine(Program.Folder, "address.txt");

    public static Uri Find()
    {
        var built = Assembly.GetExecutingAssembly().GetCustomAttributes<AssemblyMetadataAttribute>().FirstOrDefault(a => a.Key == "Address")?.Value;
        return Read(Environment.GetEnvironmentVariable("MATINEE_ADDRESS")) ?? Read(built)
            ?? Read(File.Exists(File_) ? File.ReadAllText(File_) : null) ?? Ask();
    }

    /// <summary>https, unless it is this computer.</summary>
    static Uri Read(string text)
    {
        text = text?.Trim();
        if (string.IsNullOrEmpty(text)) return null;
        if (!text.Contains("://")) text = "https://" + text;
        return Uri.TryCreate(text, UriKind.Absolute, out var u) && (u.Scheme == "https" || (u.Scheme == "http" && u.IsLoopback)) && (u.IsLoopback || u.Host.Contains("."))
            ? new Uri(u.GetLeftPart(UriPartial.Authority)) : null;
    }

    static Uri Ask()
    {
        using var form = new Form { Text = "Matinee", ClientSize = new Size(440, 130), FormBorderStyle = FormBorderStyle.FixedDialog, MaximizeBox = false, MinimizeBox = false, StartPosition = FormStartPosition.CenterScreen, Font = new Font("Segoe UI", 10), AutoScaleMode = AutoScaleMode.Dpi, Icon = Player.AppIcon };
        var label = new Label { Text = "Your Matinee website's address, such as films.example.com", Location = new Point(16, 16), AutoSize = true };
        var box = new TextBox { Location = new Point(16, 44), Width = 408 };
        var open = new Button { Text = "Open", Location = new Point(324, 84), Size = new Size(100, 32), DialogResult = DialogResult.OK };
        form.Controls.AddRange(new Control[] { label, box, open });
        form.AcceptButton = open;
        while (form.ShowDialog() == DialogResult.OK)
        {
            if (Read(box.Text) is { } address) { File.WriteAllText(File_, address.ToString()); return address; }
            MessageBox.Show(form, "That doesn't look like a website address.", "Matinee");
        }
        return null;
    }

    public static void Forget() => File.Delete(File_);
}

sealed class Player : Form
{
    public static Icon AppIcon => Icon.ExtractAssociatedIcon(Assembly.GetExecutingAssembly().Location);
    static readonly Color Ink = Color.FromArgb(0x10, 0x14, 0x12);

    readonly Uri home;
    readonly WebView2 web = new() { Dock = DockStyle.Fill, DefaultBackgroundColor = Ink };
    FormWindowState before;

    public Player(Uri address)
    {
        home = address;
        Text = "Matinee";
        Icon = AppIcon;
        BackColor = Ink;
        var screen = Screen.PrimaryScreen.WorkingArea;
        ClientSize = new Size(screen.Width * 3 / 4, screen.Height * 3 / 4);
        MinimumSize = new Size(480, 360);
        StartPosition = FormStartPosition.CenterScreen;
        Controls.Add(web);
        Load += async (_, _) => await Start();
    }

    async Task Start()
    {
        try
        {
            var loader = Path.Combine(Program.Folder, "WebView2Loader.dll");
            var bytes = Program.Inside("WebView2Loader.dll");
            if (!File.Exists(loader) || !File.ReadAllBytes(loader).SequenceEqual(bytes)) File.WriteAllBytes(loader, bytes);
            CoreWebView2Environment.SetLoaderDllFolderPath(Program.Folder);
            // For test.mjs only, and only with a library on this computer.
            var options = new CoreWebView2EnvironmentOptions(home.IsLoopback ? Environment.GetEnvironmentVariable("MATINEE_TEST_ARGUMENTS") : null);
            await web.EnsureCoreWebView2Async(await CoreWebView2Environment.CreateAsync(null, Path.Combine(Program.Folder, "Browser"), options));
        }
        catch (WebView2RuntimeNotFoundException)
        {
            MessageBox.Show(this, "Matinee needs Microsoft Edge WebView2, which isn't on this computer. Microsoft's download page will open now. Install the Evergreen version, then open Matinee again.", "Matinee");
            Process.Start("https://developer.microsoft.com/microsoft-edge/webview2/");
            Close();
            return;
        }
        catch (Exception e)
        {
            MessageBox.Show(this, "Matinee couldn't start: " + e.Message, "Matinee");
            Close();
            return;
        }
        var core = web.CoreWebView2;
        core.Settings.IsStatusBarEnabled = false;
        core.ContainsFullScreenElementChanged += (_, _) => FullScreen(core.ContainsFullScreenElement);
        // This window only ever shows the library. Anything else opens in the ordinary browser.
        core.NavigationStarting += (_, e) => { if (Elsewhere(e.Uri)) { e.Cancel = true; Outside(e.Uri); } };
        core.NewWindowRequested += (_, e) => { e.Handled = true; if (Elsewhere(e.Uri)) Outside(e.Uri); else core.Navigate(e.Uri); };
        core.NavigationCompleted += (_, e) =>
        {
            if (e.IsSuccess || e.WebErrorStatus == CoreWebView2WebErrorStatus.OperationCanceled) return;
            var again = MessageBox.Show(this, $"Matinee can't reach {home.Host}. Check your internet connection, then try again.", "Matinee", MessageBoxButtons.RetryCancel);
            if (again == DialogResult.Retry) core.Navigate(home.ToString()); else { Library.Forget(); Close(); }
        };
        core.Navigate(home.ToString());
    }

    bool Elsewhere(string link) => !Uri.TryCreate(link, UriKind.Absolute, out var u) || (u.Scheme != "blob" && u.Scheme != "about" && u.GetLeftPart(UriPartial.Authority) != home.GetLeftPart(UriPartial.Authority));

    static void Outside(string link) { if (link.StartsWith("https://") || link.StartsWith("http://")) Process.Start(link); }

    void FullScreen(bool on)
    {
        if (on)
        {
            before = WindowState;
            // A maximised window would otherwise stop short of the taskbar.
            WindowState = FormWindowState.Normal;
            FormBorderStyle = FormBorderStyle.None;
            WindowState = FormWindowState.Maximized;
        }
        else
        {
            FormBorderStyle = FormBorderStyle.Sizable;
            WindowState = before;
        }
    }
}
