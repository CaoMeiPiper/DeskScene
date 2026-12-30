; $1 is scratch. Never delete another copy's preference or a different command.
!macro ClearDeskSceneLogin KEY
  ClearErrors
  ReadRegStr $1 HKCU "${KEY}" "DeskScene"
  IfErrors +3
  StrCmp $1 '"$INSTDIR\DeskScene.exe" --login' 0 +2
  DeleteRegValue HKCU "${KEY}" "DeskScene"
  ClearErrors
!macroend

