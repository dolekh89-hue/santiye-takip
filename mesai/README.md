# Mesai Takip

iOS ve Android'de çalışan (ana ekrana eklenen PWA) basit mesai takip uygulaması. Şantiye Takip ile aynı yapıda: tek sayfa, Firebase ile canlı eşitleme, internet yokken cihazda saklama.

## Özellikler
- **Takvim**: Aylık takvimde her günün toplam saati ve fazla mesaisi. Güne dokun, kayıtları gör, "+ Mesai" ile ekle.
- **Mesai girişi**: Lokasyon, çalışan, tarih, başlangıç/bitiş, mola, Pazar/tatil işareti, not. Toplam, normal ve fazla mesai anında hesaplanır. Gece vardiyası (bitiş < başlangıç) desteklenir. "Ertesi güne kopyala" ile hızlı giriş.
- **Lokasyonlar**: Şantiye/lokasyonları admin tanımlar; pasif yapılabilir.
- **Mesai tablosu**: Lokasyon bazlı aylık tablo (çalışan × gün), normal/fazla/toplam saat ve günlük toplamlar. kişi bazlı liste (tarih, lokasyon, giriş, çıkış, normal, fazla). Gerçek Excel (.xlsx) dosyası: Özet, Tümü ve kişi başına sayfa. Yazdır/PDF.
- **Grup ve yetki**: Admin grup kurar, davet kodu/linki paylaşır. Kullanıcılar yalnızca kendi mesailerini girer ve görür; admin herkesi görür, herkes adına girebilir, düzenleyebilir.
- **Çevrimdışı**: Kayıtlar önce cihaza yazılır; internet gelince otomatik gönderilir (üstte "Çevrimdışı · cihazda" / "Eşitlendi" göstergesi).
- **Ayarlar**: İş başı–iş bitiş saati (varsayılan 08.30–18.00; iş bitişinden sonrası fazla mesai), Pazarları otomatik tatil işaretleme, JSON yedek al/yükle.

## Kurulum (bir kez)
1. **Firebase kuralları**: Firebase Console → santiye-takip-d9960 projesi → Firestore Database → Rules. `firestore.rules` dosyasının tamamını yapıştırıp **Publish**. (Dosya, Şantiye Takip'in mevcut kurallarını aynen içerir; altına Mesai Takip bölümü eklendi. Şantiye Takip etkilenmez.)
2. **Yayın adresi**: https://dolekh89-hue.github.io/santiye-takip/mesai/ (santiye-takip reposunun `mesai/` klasöründen GitHub Pages ile yayınlanır).
3. **Telefona ekleme**: iPhone'da Safari ile adresi açıp Paylaş → "Ana Ekrana Ekle". Android'de Chrome → menü → "Ana ekrana ekle / Uygulamayı yükle".

## Kullanım
1. Admin: Ayarlar → adınızı yazın → **Grup kur** → Lokasyon ekleyin → **Davet linki paylaş**.
2. Çalışan: linke tıklar (veya Ayarlar → Gruba katıl → kodu yapıştırır), adını yazar.
3. Herkes Takvim'den mesai girer; admin Tablo'dan lokasyon bazlı tabloyu görür ve dışa aktarır.

Veriler Firestore'da `mesaiGroups` altında, Şantiye Takip verilerinden ayrı tutulur.
