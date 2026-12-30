Unicode true
!include "MUI2.nsh"
!include "WinVer.nsh"
!include "x64.nsh"
!include "login-cleanup.nsh"
!define DSID "Software\Microsoft\Windows\CurrentVersion\Uninstall\DeskScene"
!define WV2 "Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}"
!ifndef ARCH
!define ARCH "x64"
!endif
!ifndef VERSION
!define VERSION "1.4.1"
!endif
Name "DeskScene"
OutFile "${OUTPUT}"
InstallDir "$LOCALAPPDATA\Programs\DeskScene"
InstallDirRegKey HKCU "${DSID}" "InstallLocation"
RequestExecutionLevel user
ManifestDPIAware true
ShowInstDetails show
SetCompressor /SOLID lzma
VIProductVersion "${VERSION}.0"
VIAddVersionKey "ProductName" "DeskScene"
VIAddVersionKey "FileVersion" "${VERSION}"
VIAddVersionKey "ProductVersion" "${VERSION}"
VIAddVersionKey "LegalCopyright" "DeskScene contributors"
VIAddVersionKey "FileDescription" "DeskScene Desktop Installer"
!define MUI_ICON "..\src-tauri\icons\icon.ico"
!define MUI_UNICON "..\src-tauri\icons\icon.ico"
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES
!define MUI_FINISHPAGE_RUN "$INSTDIR\DeskScene.exe"
!define MUI_FINISHPAGE_RUN_NOTCHECKED
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "SimpChinese"
!insertmacro MUI_LANGUAGE "English"

LangString NeedsArm ${LANG_SIMPCHINESE} "此安装包仅适用于 ARM64 设备。Intel 或 AMD 设备请使用 x64 安装包。"
LangString NeedsArm ${LANG_ENGLISH} "This installer requires Windows on ARM64. Use the x64 installer on Intel or AMD systems."
LangString NeedsRuntime ${LANG_SIMPCHINESE} "没有检测到 WebView2 运行时。选择确定前往微软官网下载，安装运行时后重新打开此安装程序。"
LangString NeedsRuntime ${LANG_ENGLISH} "WebView2 Runtime was not detected. Choose OK to go to Microsoft, install the runtime, then run this installer again."
LangString NeedsWindows ${LANG_SIMPCHINESE} "此版本需要 64 位 Windows 10 或更高版本。"
LangString NeedsWindows ${LANG_ENGLISH} "DeskScene requires a 64-bit edition of Windows 10 or later."
LangString CloseRunning ${LANG_SIMPCHINESE} "请从系统托盘退出正在运行的 DeskScene 后重试。"
LangString CloseRunning ${LANG_ENGLISH} "Quit DeskScene from the system tray and try again."

LangString RetryUninstall ${LANG_SIMPCHINESE} "部分程序文件仍被占用或无法删除。请关闭占用文件的程序，再从系统设置中重试卸载。工作区和桌面备份已保留。"
LangString RetryUninstall ${LANG_ENGLISH} "Some program files could not be removed. Close any programs using the files, then retry from Installed apps. Your workspace and desktop backup have been kept."

Function .onInit
  SetShellVarContext current
  !if "${ARCH}" == "arm64"
    ${IfNot} ${IsNativeARM64}
      MessageBox MB_OK|MB_ICONSTOP "$(NeedsArm)" /SD IDOK
      Abort
    ${EndIf}
  !endif
  ${IfNot} ${RunningX64}
  ${OrIfNot} ${AtLeastWin10}
    MessageBox MB_OK|MB_ICONSTOP "$(NeedsWindows)" /SD IDOK
    Abort
  ${EndIf}
  SetRegView 64
  ReadRegStr $0 HKLM "SOFTWARE\WOW6432Node\${WV2}" "pv"
  ${If} $0 == ""
  ${OrIf} $0 == "0.0.0.0"
    ReadRegStr $0 HKCU "Software\${WV2}" "pv"
  ${EndIf}
  ${If} $0 == ""
  ${OrIf} $0 == "0.0.0.0"
    MessageBox MB_OKCANCEL|MB_ICONEXCLAMATION "$(NeedsRuntime)" /SD IDCANCEL IDCANCEL noRuntime
    ExecShell "open" "https://developer.microsoft.com/microsoft-edge/webview2/"
    noRuntime:
    Abort
  ${EndIf}
FunctionEnd

Section
  SetRegView 64
  SetOutPath "$INSTDIR"
  IfFileExists "$INSTDIR\DeskScene.exe" 0 copyFiles
  ClearErrors
  FileOpen $0 "$INSTDIR\DeskScene.exe" a
  IfErrors inUse
  FileClose $0
  Goto copyFiles
  inUse:
    MessageBox MB_OK|MB_ICONEXCLAMATION "$(CloseRunning)" /SD IDOK
    Abort
  copyFiles:
  File "${STAGE}/DeskScene.exe"
  File "${STAGE}/WebView2Loader.dll"
  File "${STAGE}/LICENSE.txt"
  File "${STAGE}/THIRD_PARTY_NOTICES.txt"
  File "${STAGE}/WebView2-LICENSE.txt"
  File "${STAGE}/ReadMe.txt"
  WriteUninstaller "$INSTDIR\Uninstall.exe"
  CreateShortcut "$SMPROGRAMS\DeskScene.lnk" "$INSTDIR\DeskScene.exe"
  WriteRegStr HKCU "${DSID}" "DisplayName" "DeskScene"
  WriteRegStr HKCU "${DSID}" "DisplayVersion" "${VERSION}"
  WriteRegStr HKCU "${DSID}" "Architecture" "${ARCH}"
  WriteRegStr HKCU "${DSID}" "Publisher" "DeskScene contributors"
  WriteRegStr HKCU "${DSID}" "DisplayIcon" "$INSTDIR\DeskScene.exe"
  WriteRegStr HKCU "${DSID}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${DSID}" "UninstallString" '"$INSTDIR\Uninstall.exe"'
  WriteRegDWORD HKCU "${DSID}" "NoModify" 1
  WriteRegDWORD HKCU "${DSID}" "NoRepair" 1
SectionEnd

; Only delete a named package file. In particular, the original Uninstall.exe
; may still be in use while NSIS is already running its copy from the temp dir.
; Keep the installation record on timeout, so the user can retry normally.
Function un.RemovePackageFile
  StrCpy $R1 0
  retryFile:
    IfFileExists "$R0" 0 removed
    ClearErrors
    Delete "$R0"
    IfErrors busy
    IfFileExists "$R0" busy removed
  busy:
    IntCmp $R1 50 blocked waitFile blocked
  waitFile:
    Sleep 100
    IntOp $R1 $R1 + 1
    Goto retryFile
  blocked:
    MessageBox MB_OK|MB_ICONEXCLAMATION "$(RetryUninstall)" /SD IDOK
    SetErrorLevel 2
    Abort
  removed:
    ClearErrors
FunctionEnd

!macro RemoveFileWithRetry Target
  StrCpy $R0 "${Target}"
  Call un.RemovePackageFile
!macroend

Section "Uninstall"
  SetShellVarContext current
  SetRegView 64
  ReadRegStr $0 HKCU "${DSID}" "InstallLocation"
  StrCmp $0 "$INSTDIR" valid
  Abort
  valid:
  SetOutPath "$TEMP"
  ; The executable can already be absent after an interrupted uninstall.
  IfFileExists "$INSTDIR\DeskScene.exe" 0 files
  ClearErrors
  Delete "$INSTDIR\DeskScene.exe"
  IfErrors 0 files
    MessageBox MB_OK|MB_ICONEXCLAMATION "$(CloseRunning)" /SD IDOK
    Abort
  files:
  ; Do not remove an entry from a different install or from a portable copy.
  !insertmacro ClearDeskSceneLogin "Software\Microsoft\Windows\CurrentVersion\Run"
  !insertmacro RemoveFileWithRetry "$SMPROGRAMS\DeskScene.lnk"
  !insertmacro RemoveFileWithRetry "$INSTDIR\WebView2Loader.dll"
  !insertmacro RemoveFileWithRetry "$INSTDIR\LICENSE.txt"
  !insertmacro RemoveFileWithRetry "$INSTDIR\THIRD_PARTY_NOTICES.txt"
  !insertmacro RemoveFileWithRetry "$INSTDIR\WebView2-LICENSE.txt"
  !insertmacro RemoveFileWithRetry "$INSTDIR\ReadMe.txt"
  !insertmacro RemoveFileWithRetry "$INSTDIR\Uninstall.exe"
  DeleteRegKey HKCU "${DSID}"
  ; Never recurse into the installation folder or delete user data.
  RMDir "$INSTDIR"
SectionEnd
