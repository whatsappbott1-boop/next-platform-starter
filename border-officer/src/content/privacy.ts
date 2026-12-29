/** The privacy policy. One source for the screen in the game and for the page on the web. */
export interface PolicySection {
  readonly title: string;
  readonly text: readonly string[];
}

export interface Policy {
  readonly title: string;
  readonly developer: string;
  readonly contact: string;
  readonly updated: string;
  /** Shown in place of a detail that has not been filled in yet. */
  readonly missing: string;
  readonly sections: readonly PolicySection[];
}

export const privacy: Readonly<Record<'tr' | 'en', Policy>> = {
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
        title: 'Children',
        text: ['For players who tell us they are under 16, the ad service is never started and no ads are shown.'],
      },
      {
        title: 'Questions',
        text: ['If you have any question about this text or about your information, write to the address below.'],
      },
    ],
  },
};
