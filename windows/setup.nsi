Unicode True
!include "MUI2.nsh"
Name "ExamPass"
OutFile "../release/ExamPass-${APP_VERSION}-windows-x64.exe"
InstallDir "$LOCALAPPDATA\Programs\ExamPass"
RequestExecutionLevel user
SetCompressor /SOLID lzma
!define MUI_ICON "..\build\logo.ico"
!define MUI_UNICON "..\build\logo.ico"
!define MUI_FINISHPAGE_RUN "$INSTDIR\ExamPass.exe"
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "SimpChinese"
!define UninstKey "Software\Microsoft\Windows\CurrentVersion\Uninstall\ExamPass"
Section
  SetOutPath "$INSTDIR"
  File "..\build\windows\ExamPass.exe"
  File "..\build\windows\Microsoft.Web.WebView2.Core.dll"
  File "..\build\windows\Microsoft.Web.WebView2.WinForms.dll"
  File "..\build\windows\WebView2Loader.dll"
  File "..\build\windows\LICENSE.txt"
  File "..\build\windows\NOTICE.txt"
  WriteUninstaller "$INSTDIR\Uninstall.exe"
  CreateShortcut "$DESKTOP\ExamPass.lnk" "$INSTDIR\ExamPass.exe"
  CreateShortcut "$SMPROGRAMS\ExamPass.lnk" "$INSTDIR\ExamPass.exe"
  WriteRegStr HKCU "${UninstKey}" "DisplayName" "ExamPass"
  WriteRegStr HKCU "${UninstKey}" "DisplayVersion" "${APP_VERSION}"
  WriteRegStr HKCU "${UninstKey}" "DisplayIcon" "$INSTDIR\ExamPass.exe"
  WriteRegStr HKCU "${UninstKey}" "UninstallString" '"$INSTDIR\Uninstall.exe"'
SectionEnd
Section "Uninstall"
  Delete "$DESKTOP\ExamPass.lnk"
  Delete "$SMPROGRAMS\ExamPass.lnk"
  Delete "$INSTDIR\ExamPass.exe"
  Delete "$INSTDIR\Microsoft.Web.WebView2.Core.dll"
  Delete "$INSTDIR\Microsoft.Web.WebView2.WinForms.dll"
  Delete "$INSTDIR\WebView2Loader.dll"
  Delete "$INSTDIR\LICENSE.txt"
  Delete "$INSTDIR\NOTICE.txt"
  Delete "$INSTDIR\Uninstall.exe"
  RMDir "$INSTDIR"
  DeleteRegKey HKCU "${UninstKey}"
  Delete "$LOCALAPPDATA\ExamPass\LocalData\credential.bin"
  Delete "$LOCALAPPDATA\ExamPass\LocalData\credential-*.bin"
SectionEnd
