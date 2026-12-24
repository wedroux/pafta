; Windows'un "Varsayılan uygulamalar" listesinde Pafta görünsün diye kayıt.
; Varsayılanı değiştirmez; onu yalnız kullanıcı Ayarlar'dan seçer.
!macro NSIS_HOOK_POSTINSTALL
  WriteRegStr SHCTX "Software\Pafta\Capabilities" "ApplicationName" "Pafta"
  WriteRegStr SHCTX "Software\Pafta\Capabilities" "ApplicationDescription" "Kişisel PDF aracı"
  WriteRegStr SHCTX "Software\Pafta\Capabilities\FileAssociations" ".pdf" "Pafta.Belge"
  WriteRegStr SHCTX "Software\RegisteredApplications" "Pafta" "Software\Pafta\Capabilities"
  WriteRegStr SHCTX "Software\Classes\.pdf\OpenWithProgids" "Pafta.Belge" ""
  ; PDF dosyaları uygulamanın değil, kendi belge simgesiyle görünür.
  WriteRegStr SHCTX "Software\Classes\Pafta.Belge\DefaultIcon" "" "$INSTDIR\belge.ico,0"
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, i 0, i 0)'
!macroend

!macro NSIS_HOOK_POSTUNINSTALL
  DeleteRegValue SHCTX "Software\RegisteredApplications" "Pafta"
  DeleteRegKey SHCTX "Software\Pafta\Capabilities"
  DeleteRegValue SHCTX "Software\Classes\.pdf\OpenWithProgids" "Pafta.Belge"
!macroend
