#!/usr/bin/env bash
set -euo pipefail
tools="${EXAMPASS_WIN_TOOLS:-$PWD/build/windows-tools}"
web="$tools/microsoft.web.webview2"
work=build/windows
version=$(node -p "require('./package.json').version")
grep -Fq "AssemblyVersion(\"$version.0\")" windows/ExamPass.cs || { echo "Windows assembly version mismatch" >&2; exit 1; }
grep -Fq "assemblyIdentity version=\"$version.0\"" windows/ExamPass.manifest || { echo "Windows manifest version mismatch" >&2; exit 1; }
sdk="$tools/microsoft.netframework.referenceassemblies.net48/build/.NETFramework/v4.8"
mkdir -p "$work" release
node scripts/icon.mjs
cp "$web"/{LICENSE.txt,NOTICE.txt,runtimes/win-x64/native/WebView2Loader.dll,lib/net462/Microsoft.Web.WebView2.{Core,WinForms}.dll} "$work/"
"$tools/dotnet" "$tools/microsoft.net.compilers.toolset/tasks/netcore/bincore/csc.dll" \
  -nologo -noconfig -nostdlib -target:winexe -platform:x64 -deterministic -optimize \
  -lib:"$sdk","$work" -r:mscorlib.dll,System.dll,System.Core.dll,System.Security.dll,System.Net.Http.dll \
  -r:System.Windows.Forms.dll,System.Drawing.dll,System.Web.Extensions.dll \
  -r:Microsoft.Web.WebView2.Core.dll,Microsoft.Web.WebView2.WinForms.dll \
  -resource:dist/index.html,index.html -win32manifest:windows/ExamPass.manifest -win32icon:build/logo.ico \
  -out:"$work/ExamPass.exe" windows/ExamPass.cs
NSISDIR="$tools/usr/share/nsis" "$tools/usr/bin/makensis" -V2 "-DAPP_VERSION=$version" windows/setup.nsi
file "$work/ExamPass.exe" "release/ExamPass-$version-windows-x64.exe"
