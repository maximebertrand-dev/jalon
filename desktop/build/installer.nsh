; Custom uninstall step: offer to stop Jalon itself, not only the desktop app.
; Projects and tickets (the database volume) are always kept.
!macro customUnInstall
  ${ifNot} ${isUpdated}
    IfFileExists "$PROFILE\jalon\.jalon-setup.json" 0 jalon_un_done
      MessageBox MB_YESNO|MB_ICONQUESTION "Jalon is still installed on this computer ($PROFILE\jalon).$\r$\n$\r$\nAlso stop and remove it? Your projects and tickets are kept for a later reinstall." /SD IDNO IDNO jalon_un_done
      DetailPrint "Stopping Jalon containers..."
      nsExec::ExecToLog 'cmd /c cd /d "$PROFILE\jalon" && (docker compose down || podman compose down)'
      Delete "$PROFILE\jalon\.jalon-setup.json"
      Delete "$PROFILE\jalon\compose.yaml"
    jalon_un_done:
  ${endIf}
!macroend
