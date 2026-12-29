/** The privacy policy. One source for the screen in the game and for the page on the web. */
export interface PolicySection {
  readonly title: string;
  readonly text: readonly string[];
  /** Part of the game that this section is about. It is left out while that part is switched off. */
  readonly only?: PolicyPart;
}

export type PolicyPart = 'shop' | 'report';
export type PolicyParts = Readonly<Record<PolicyPart, boolean>>;

/** The shop opens with a product id, the error report with an address to send it to. */
export const partsInUse = (contact: string, productIds: Readonly<Record<string, string>>): PolicyParts => ({
  shop: Object.values(productIds).some((id) => id !== ''),
  report: contact !== '',
});

export interface Policy {
  readonly title: string;
  readonly developer: string;
  readonly contact: string;
  readonly updated: string;
  /** Shown in place of a detail that has not been filled in yet. */
  readonly missing: string;
  readonly sections: readonly PolicySection[];
}

/** The policy as it is true for this build. */
export function policyFor(language: PolicyLanguage, parts: PolicyParts): Policy {
  const policy = privacy[language];
  return { ...policy, sections: policy.sections.filter(({ only }) => !only || parts[only]) };
}

export type PolicyLanguage = 'tr' | 'en' | 'de' | 'es';

export const privacy: Readonly<Record<PolicyLanguage, Policy>> = {
  tr: {
    title: 'Gizlilik politikası',
    developer: 'Geliştirici',
    contact: 'İletişim',
    updated: 'Son güncelleme',
    missing: 'Yayından önce yazılacak',
    sections: [
      {
        title: 'Kısaca',
        text: [
          'Hesap yok, bize ait bir sunucu yok. Oyun internet olmadan da çalışır.',
          'Geliştirici olarak kişisel bilgilerini toplamayız, görmeyiz ve satmayız. Reklamları Google gösterir ve bunun için bazı bilgileri kendisi işler.',
        ],
      },
      {
        title: 'Telefonunda duranlar',
        text: [
          'Oyundaki ilerlemen, ayarların ve yaş grubun (16 yaşından küçük ya da büyük) telefonunda saklanır. Doğum yılın saklanmaz.',
          'İlerlemeni Ayarlar’dan silebilirsin. Oyunu kaldırırsan telefondaki kaydın tamamı silinir.',
        ],
      },
      {
        title: 'Yedekleme',
        text: [
          'Telefonunda Google yedeklemesi açıksa Android, oyun kaydını senin Google hesabına yedekler ve yeni telefonuna taşır. Bu yedeğe biz erişemeyiz. Yedeklemeyi telefonunun ayarlarından kapatabilirsin.',
        ],
      },
      {
        title: 'Reklamlar',
        text: [
          'Reklam yalnızca sen istersen gösterilir. Reklamlar için Google AdMob kullanılır ve bu hizmet oyunun 3. gününden önce başlamaz.',
          'Google; reklam kimliğini, IP adresini, ondan çıkan yaklaşık konumu, cihaz bilgilerini, reklamla etkileşimini ve hata kayıtlarını işleyebilir. Ayrıntılar: policies.google.com/privacy',
          'Yasaların gerektirdiği ülkelerde Google önce iznini sorar. Kararını Ayarlar’daki reklam gizlilik seçeneklerinden değiştirebilirsin.',
        ],
      },
      {
        title: 'Satın alma',
        only: 'shop',
        text: [
          '“Reklamsız” sürümü Google Play ya da App Store satar ve ödemeyi onlar alır. Kart bilgini görmeyiz. Oyun yalnızca satın alıp almadığını öğrenir ve bunu telefonunda saklar.',
        ],
      },
      {
        title: 'Hata bildirimi',
        only: 'report',
        text: [
          'Oyun hiçbir hatayı kendiliğinden göndermez. Hata ekranındaki düğme, e-posta uygulamanda hazır bir metin açar: hata mesajı, oyunun ve telefonun sistem sürümü. Göndermeye sen karar verirsin. Gönderirsen e-posta adresini görürüz ve yalnızca hatayı çözmek için kullanırız.',
        ],
      },
      {
        title: 'Çocuklar',
        text: ['16 yaşından küçük olduğunu söyleyen oyuncular için reklam hizmeti hiç başlatılmaz ve reklam gösterilmez.'],
      },
      {
        title: 'Soruların için',
        text: ['Bu metinle ya da bilgilerinle ilgili her soru için aşağıdaki adrese yazabilirsin.'],
      },
    ],
  },
  en: {
    title: 'Privacy policy',
    developer: 'Developer',
    contact: 'Contact',
    updated: 'Last updated',
    missing: 'To be filled in before release',
    sections: [
      {
        title: 'The short version',
        text: [
          'There is no account and no server of ours. The game also works offline.',
          'As the developer, we don’t collect, see or sell your personal information. Google shows the ads and processes some information of its own to do so.',
        ],
      },
      {
        title: 'What stays on your phone',
        text: [
          'Your progress, your settings and your age group (under 16, or 16 and over) are stored on your phone. Your year of birth is not stored.',
          'You can delete your progress in Settings. If you uninstall the game, everything it stored on the phone is deleted.',
        ],
      },
      {
        title: 'Backup',
        text: [
          'If Google backup is on, Android copies your saved game to your own Google account and moves it to your new phone. We can’t access that backup. You can turn backup off in your phone’s settings.',
        ],
      },
      {
        title: 'Ads',
        text: [
          'You only see an ad when you ask for one. Ads come from Google AdMob, which doesn’t start before day 3 of the game.',
          'Google may process your advertising ID, your IP address and the approximate location it implies, information about your device, how you interact with ads, and crash data. Details: policies.google.com/privacy',
          'Where the law requires it, Google asks for your consent first. You can change your answer under ad privacy options in Settings.',
        ],
      },
      {
        title: 'Purchases',
        only: 'shop',
        text: [
          'The ad-free version is sold by Google Play or the App Store, and they take the payment. We never see your card details. The game only learns whether you own it, and stores that on your phone.',
        ],
      },
      {
        title: 'Error reports',
        only: 'report',
        text: [
          'The game never sends an error by itself. The button on the error screen opens a ready-made text in your mail app: the error message, the version of the game and the version of your phone’s system. You decide whether to send it. If you do, we see your e-mail address and use it only to fix the problem.',
        ],
      },
      {
        title: 'Children',
        text: ['For players who tell us they are under 16, the ad service is never started and no ads are shown.'],
      },
      {
        title: 'Questions',
        text: ['If you have any question about this text or about your information, write to the address below.'],
      },
    ],
  },
  de: {
    title: 'Datenschutzerklärung',
    developer: 'Entwickler',
    contact: 'Kontakt',
    updated: 'Letzte Änderung',
    missing: 'Wird vor der Veröffentlichung ergänzt',
    sections: [
      {
        title: 'Kurz gesagt',
        text: [
          'Es gibt kein Konto und keinen Server von uns. Das Spiel funktioniert auch offline.',
          'Als Entwickler erheben, sehen und verkaufen wir keine persönlichen Daten von dir. Die Werbung zeigt Google und verarbeitet dafür selbst einige Daten.',
        ],
      },
      {
        title: 'Was auf deinem Handy bleibt',
        text: [
          'Dein Fortschritt, deine Einstellungen und deine Altersgruppe (unter 16 oder ab 16) werden auf deinem Handy gespeichert. Dein Geburtsjahr wird nicht gespeichert.',
          'Den Fortschritt kannst du in den Einstellungen löschen. Wenn du das Spiel deinstallierst, wird alles gelöscht, was es auf dem Handy gespeichert hat.',
        ],
      },
      {
        title: 'Sicherung',
        text: [
          'Ist die Google-Sicherung eingeschaltet, sichert Android deinen Spielstand in deinem eigenen Google-Konto und überträgt ihn auf ein neues Handy. Wir haben darauf keinen Zugriff. In den Einstellungen deines Handys kannst du die Sicherung ausschalten.',
        ],
      },
      {
        title: 'Werbung',
        text: [
          'Werbung siehst du nur, wenn du sie selbst startest. Sie kommt von Google AdMob, und dieser Dienst startet nicht vor Tag 3 des Spiels.',
          'Google kann deine Werbe-ID, deine IP-Adresse und den daraus abgeleiteten ungefähren Standort, Angaben zu deinem Gerät, deinen Umgang mit der Werbung und Absturzdaten verarbeiten. Mehr dazu: policies.google.com/privacy',
          'Wo das Gesetz es verlangt, fragt Google dich vorher um deine Einwilligung. Du kannst sie in den Einstellungen unter „Datenschutz bei Werbung“ ändern.',
        ],
      },
      {
        title: 'Käufe',
        only: 'shop',
        text: [
          'Die werbefreie Version verkauft Google Play oder der App Store, und dort läuft auch die Zahlung. Deine Kartendaten sehen wir nie. Das Spiel erfährt nur, ob du sie gekauft hast, und speichert das auf deinem Handy.',
        ],
      },
      {
        title: 'Fehlerberichte',
        only: 'report',
        text: [
          'Das Spiel verschickt nie von selbst einen Fehler. Der Knopf auf der Fehlerseite öffnet in deiner Mail-App einen fertigen Text: die Fehlermeldung, die Version des Spiels und die Systemversion deines Handys. Ob du ihn abschickst, entscheidest du. Wenn ja, sehen wir deine E-Mail-Adresse und nutzen sie nur, um den Fehler zu beheben.',
        ],
      },
      {
        title: 'Kinder',
        text: ['Wer angibt, unter 16 zu sein, sieht keine Werbung. Der Werbedienst wird dann gar nicht erst gestartet.'],
      },
      {
        title: 'Fragen',
        text: ['Bei Fragen zu diesem Text oder zu deinen Daten schreib an die Adresse unten.'],
      },
    ],
  },
  es: {
    title: 'Política de privacidad',
    developer: 'Desarrollador',
    contact: 'Contacto',
    updated: 'Última actualización',
    missing: 'Se completará antes de la publicación',
    sections: [
      {
        title: 'En pocas palabras',
        text: [
          'No hay cuentas ni servidores nuestros. El juego también funciona sin conexión.',
          'Como desarrolladores, no recogemos, no vemos ni vendemos tus datos personales. Los anuncios los muestra Google, que para ello trata algunos datos por su cuenta.',
        ],
      },
      {
        title: 'Lo que se queda en tu teléfono',
        text: [
          'Tu progreso, tus ajustes y tu grupo de edad (menos de 16 años, o 16 o más) se guardan en tu teléfono. Tu año de nacimiento no se guarda.',
          'Puedes borrar tu progreso en Ajustes. Si desinstalas el juego, se borra todo lo que había guardado en el teléfono.',
        ],
      },
      {
        title: 'Copia de seguridad',
        text: [
          'Si tienes activada la copia de seguridad de Google, Android guarda tu partida en tu propia cuenta de Google y la pasa a tu teléfono nuevo. Nosotros no podemos acceder a esa copia. Puedes desactivarla en los ajustes de tu teléfono.',
        ],
      },
      {
        title: 'Anuncios',
        text: [
          'Solo ves un anuncio cuando tú lo pides. Los anuncios vienen de Google AdMob, un servicio que no se inicia antes del día 3 del juego.',
          'Google puede tratar tu identificador de publicidad, tu dirección IP y la ubicación aproximada que se deduce de ella, datos de tu dispositivo, cómo interactúas con los anuncios y datos de errores. Más información: policies.google.com/privacy',
          'Donde la ley lo exige, Google te pide antes tu consentimiento. Puedes cambiar tu respuesta en Ajustes, en «Privacidad de los anuncios».',
        ],
      },
      {
        title: 'Compras',
        only: 'shop',
        text: [
          'La versión sin anuncios la venden Google Play o el App Store, y son ellos quienes cobran. Nunca vemos los datos de tu tarjeta. El juego solo sabe si la has comprado y lo guarda en tu teléfono.',
        ],
      },
      {
        title: 'Informes de error',
        only: 'report',
        text: [
          'El juego nunca envía un error por su cuenta. El botón de la pantalla de error abre un texto ya preparado en tu aplicación de correo: el mensaje de error, la versión del juego y la versión del sistema de tu teléfono. Tú decides si lo envías. Si lo haces, veremos tu dirección de correo y la usaremos solo para arreglar el problema.',
        ],
      },
      {
        title: 'Menores',
        text: ['Si alguien nos dice que tiene menos de 16 años, el servicio de anuncios no se inicia y no se muestra ningún anuncio.'],
      },
      {
        title: 'Preguntas',
        text: ['Si tienes alguna pregunta sobre este texto o sobre tus datos, escribe a la dirección de abajo.'],
      },
    ],
  },
};
