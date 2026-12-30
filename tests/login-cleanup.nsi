Unicode true
; Exercise the exact uninstall macro against a new volatile test key only.
!include "..\scripts\login-cleanup.nsh"
Name "DeskScene login item regression"
RequestExecutionLevel user
OutFile "${OUTPUT}"
SilentInstall silent
AutoCloseWindow true
Section
  SetRegView 64
  SetErrorLevel 91
  System::Call 'kernel32::GetCurrentProcessId()i.r4'
  StrCpy $5 "Software\DeskScene.UninstallTest.$4"
  System::Call 'advapi32::RegCreateKeyExW(p 0x80000001, w r5, i 0, p 0, i 1, i 0x2011f, p 0, *p .r6, *i .r7)i.r8'
  StrCmp $8 0 0 done
  System::Call 'advapi32::RegCloseKey(p r6)'
  StrCmp $7 1 0 done
  StrCpy $INSTDIR "C:\Test Folder\桌面布置"
  SetErrorLevel 92
  WriteRegStr HKCU "$5" "Neighbor" "keep"
  !insertmacro ClearDeskSceneLogin "$5"
  ReadRegStr $3 HKCU "$5" "Neighbor"
  StrCmp $3 "keep" 0 clean
  SetErrorLevel 93
  StrCpy $2 '"$INSTDIR\DeskScene.exe" --login'
  WriteRegStr HKCU "$5" "DeskScene" $2
  ReadRegStr $3 HKCU "$5" "DeskScene"
  StrCmp $3 $2 0 clean
  !insertmacro ClearDeskSceneLogin "$5"
  ClearErrors
  ReadRegStr $3 HKCU "$5" "DeskScene"
  IfErrors +2
  Goto clean
  SetErrorLevel 94
  StrCpy $2 '"C:\Other Copy\DeskScene.exe" --login'
  WriteRegStr HKCU "$5" "DeskScene" $2
  !insertmacro ClearDeskSceneLogin "$5"
  ReadRegStr $3 HKCU "$5" "DeskScene"
  StrCmp $3 $2 0 clean
  SetErrorLevel 95
  StrCpy $2 '"$INSTDIR\DeskScene.exe" --login --extra'
  WriteRegStr HKCU "$5" "DeskScene" $2
  !insertmacro ClearDeskSceneLogin "$5"
  ReadRegStr $3 HKCU "$5" "DeskScene"
  StrCmp $3 $2 0 clean
  SetErrorLevel 96
  ReadRegStr $3 HKCU "$5" "Neighbor"
  StrCmp $3 "keep" 0 clean
  SetErrorLevel 0
  clean:
  DeleteRegValue HKCU "$5" "Neighbor"
  DeleteRegValue HKCU "$5" "DeskScene"
  ClearErrors
  DeleteRegKey /ifempty HKCU "$5"
  IfErrors 0 done
  SetErrorLevel 97
  done:
SectionEnd

