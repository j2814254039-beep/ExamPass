#!/usr/bin/env bash
# Linux x64 cross-build toolchain. No system-wide installation required.
set -euo pipefail
tools="${EXAMPASS_WIN_TOOLS:-$PWD/build/windows-tools}"
mkdir -p "$tools"
cd "$tools"
download() {
  local file="$1" url="$2" digest="$3"
  if ! echo "$digest  $file" | sha256sum -c --status; then
    curl --proto '=https' --proto-redir '=https' -fsSL --retry 2 "$url" -o "$file"
  fi
  echo "$digest  $file" | sha256sum -c -
}
nuget() {
  download "$1.zip" "https://api.nuget.org/v3-flatcontainer/$1/$2/$1.$2.nupkg" "$3"
  unzip -qo "$1.zip" -d "$1"
}
nsis() {
  download "$1" "https://archive.ubuntu.com/ubuntu/pool/universe/n/nsis/$1" "$2"
  dpkg-deb -x "$1" .
}
download runtime.tgz https://builds.dotnet.microsoft.com/dotnet/Runtime/8.0.21/dotnet-runtime-8.0.21-linux-x64.tar.gz 1d7a338cada885183b54d43247604e05b8719a08861e47dd032e2a3b8171b3ce
tar xzf runtime.tgz
nuget microsoft.net.compilers.toolset 4.11.0 db165c75f0d0386d078d01448f96c93f8222320633e4fe828f5d1bf8c99b7d6f
nuget microsoft.netframework.referenceassemblies.net48 1.0.3 8a7e348538e7eb91351696911689f49e3d4f63f8bab517432bbe159b8b1104a2
nuget microsoft.web.webview2 1.0.3537.50 5ea526bbd728adda0da4d31219267e96460494a427e4894c4e09d9f320f4b9aa
nsis nsis_3.10-2ubuntu2_amd64.deb a467b73f6498fa77eb7f5e69dbb3a740bff67fb5a136b74e2d85d5f077478538
nsis nsis-common_3.10-2ubuntu2_all.deb 85235ccadf16de6ea9d9893f06e37e4767fba23c18030a0b6f29e484adb57bf8
