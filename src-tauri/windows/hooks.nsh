; 0.7.2'ye kadar uygulamanın adı "Pafta" idi. O kurulum varsa aynı klasörde sürer: açık pencere denetimi,
; dosya ilişkisi ve sabitlenmiş kısayollar bozulmaz; yalnız görünen ad değişir. Ayarlar zaten kimliğe bağlıdır.
!define ESKI_AD "Pafta"
!define ESKI_KAYIT "Software\Microsoft\Windows\CurrentVersion\Uninstall\${ESKI_AD}"
Var EskiKlasor

!macro ESKI_KISAYOL klasor
  !insertmacro IsShortcutTarget "${klasor}\${ESKI_AD}.lnk" "$INSTDIR\${MAINBINARYNAME}.exe"
  Pop $0
  ${If} $0 = 1
    Delete "${klasor}\${PRODUCTNAME}.lnk"
    Rename "${klasor}\${ESKI_AD}.lnk" "${klasor}\${PRODUCTNAME}.lnk"
  ${EndIf}
!macroend

!macro NSIS_HOOK_PREINSTALL
  ReadRegStr $EskiKlasor SHCTX "${ESKI_KAYIT}" "UninstallString"
  ${If} $EskiKlasor != ""
    StrCpy $EskiKlasor $EskiKlasor -1 1
    ${GetParent} $EskiKlasor $EskiKlasor
    ${If} $CmdLineInstallDir == ""
    ${AndIf} ${FileExists} "$EskiKlasor\${MAINBINARYNAME}.exe"
      StrCpy $0 $INSTDIR
      StrCpy $INSTDIR $EskiKlasor
      SetOutPath $INSTDIR
      ${If} $0 != $INSTDIR
        RMDir $0 ; yalnız boşsa silinir
      ${EndIf}
      !insertmacro ESKI_KISAYOL "$SMPROGRAMS"
      !insertmacro ESKI_KISAYOL "$DESKTOP"
    ${Else}
      StrCpy $EskiKlasor ""
    ${EndIf}
  ${EndIf}
!macroend

!macro NSIS_HOOK_POSTINSTALL
  WriteRegStr SHCTX "Software\Pafta\Capabilities" "ApplicationName" "${PRODUCTNAME}"
  WriteRegStr SHCTX "Software\Pafta\Capabilities" "ApplicationDescription" "Kişisel PDF aracı"
  WriteRegStr SHCTX "Software\Pafta\Capabilities\FileAssociations" ".pdf" "Pafta.Belge"
  WriteRegStr SHCTX "Software\RegisteredApplications" "Pafta" "Software\Pafta\Capabilities"
  WriteRegStr SHCTX "Software\Classes\.pdf\OpenWithProgids" "Pafta.Belge" ""
  ; Eski adın kaydı kalkar; yoksa Windows iki ayrı uygulama gösterir.
  ${If} $EskiKlasor != ""
    DeleteRegKey SHCTX "${ESKI_KAYIT}"
    DeleteRegKey SHCTX "${MANUKEY}\${ESKI_AD}"
  ${EndIf}
  ; "Birlikte aç" listesinin sakladığı ad.
  DeleteRegValue HKCU "Software\Classes\Local Settings\Software\Microsoft\Windows\Shell\MuiCache" "$INSTDIR\${MAINBINARYNAME}.exe.FriendlyAppName"
  ; PDF dosyaları uygulamanın değil, kendi belge simgesiyle görünür.
  WriteRegStr SHCTX "Software\Classes\Pafta.Belge\DefaultIcon" "" "$INSTDIR\belge.ico,0"
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, i 0, i 0)'
!macroend

!macro NSIS_HOOK_POSTUNINSTALL
  DeleteRegValue SHCTX "Software\RegisteredApplications" "Pafta"
  DeleteRegKey SHCTX "Software\Pafta\Capabilities"
  DeleteRegValue SHCTX "Software\Classes\.pdf\OpenWithProgids" "Pafta.Belge"
!macroend
